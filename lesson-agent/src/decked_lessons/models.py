"""Every model call, through Decked's OpenCode account and one cost meter."""

from __future__ import annotations

import json
import os
import uuid
from collections.abc import AsyncIterator
from typing import Any

import httpx
from tern.core.context import RunContext
from tern.core.model import ModelChunk, ModelProvider, ModelRequest, ModelRouter, Usage
from tern.providers import CostMeter, MeteredProvider, OpenAiProvider, ResilientProvider, SseClient

from decked_lessons import bridge

# Three companies, so that no model checks its own work.
WRITER = "opencode:gpt-5.6-luna"
SOLVER = "opencode:deepseek-v4.1-flash"
ARBITER = "opencode:kimi-k3.1-pro"
"""Only used by the evals, to judge the finished lessons of both generators."""

KEY = "OPENCODE_API_KEY"
_CHAT = "/chat/completions"


def gateway(http: httpx.AsyncClient) -> ModelRouter:
    """OpenCode with nothing counted. Only for a caller that adds its own meter, as Tern Evals does."""
    routing = bridge.routing()
    if not routing["url"].endswith(_CHAT):
        raise ValueError(f"expected a chat completions URL, got {routing['url']}")

    def provider(extra_body: dict[str, Any]) -> OpenAiProvider:
        return OpenAiProvider(
            os.environ.get(KEY, ""),
            routing["url"].removesuffix(_CHAT),
            SseClient(http),
            key_env=KEY,
            headers={"user-agent": routing["userAgent"]},
            session_header="x-opencode-session",
            max_tokens_field="max_tokens",
            extra_body=extra_body,
        )

    # As Decked sends it. DeepSeek also wants its reasoning back during tool calls, which Tern drops.
    return ModelRouter([_ByModel({model: provider(fields) for model, fields in routing["thinking"].items()})])


class _ByModel:
    """The field that limits thinking differs per model, and OpenCode refuses the wrong one."""

    name = "opencode"

    def __init__(self, providers: dict[str, OpenAiProvider]) -> None:
        self._providers = providers

    def stream(self, ctx: RunContext, request: ModelRequest) -> AsyncIterator[ModelChunk]:
        return self._providers.get(request.model, self._providers["other"]).stream(ctx, request)


def make_judge() -> ModelProvider:
    return ResilientProvider(gateway(http_client()))


def http_client(transport: httpx.AsyncBaseTransport | None = None) -> httpx.AsyncClient:
    return httpx.AsyncClient(transport=transport, timeout=httpx.Timeout(connect=10.0, read=None, write=30.0, pool=None))


class OpenCode:
    """``provider`` is for the agent. ``fetch`` forwards a request Decked's own code made, unchanged.

    ``transport`` replaces the network in tests.
    """

    def __init__(self, meter: CostMeter, transport: httpx.AsyncBaseTransport | None = None) -> None:
        self.meter = meter
        self._http = http_client(transport)
        # No fallback model: a fallback could make one company check its own answers.
        self.provider: ModelProvider = ResilientProvider(MeteredProvider(gateway(self._http), meter))

    async def fetch(self, body: dict[str, Any], session: str, used: list[Usage]) -> tuple[int, str]:
        key = os.environ.get(KEY)
        if not key:
            raise RuntimeError(f"{KEY} is not set")
        routing = bridge.routing()
        text = json.dumps(body)
        held = self.meter.reserve(f"opencode:{body['model']}", len(text.encode()), body["max_tokens"])
        headers = {
            "authorization": f"Bearer {key}",
            "content-type": "application/json",
            "user-agent": routing["userAgent"],
            "x-opencode-session": session,
        }
        try:
            r = await self._http.post(routing["url"], content=text, headers=headers)
            if r.is_success:
                u = r.json().get("usage") or {}
                usage = Usage(input_tokens=u.get("prompt_tokens") or 0, output_tokens=u.get("completion_tokens") or 0)
                used.append(usage.model_copy(update={"cost_usd": held.settle(usage)}))
            else:
                held.release()
            return r.status_code, r.text
        except (httpx.ConnectError, httpx.ConnectTimeout):
            held.release()
            raise
        finally:
            held.settle(None)


def new_session() -> str:
    return f"decked-{uuid.uuid4()}"
