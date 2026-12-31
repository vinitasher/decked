"""A scripted OpenCode: the whole agent runs, down to the HTTP body, without a network or a key."""

from __future__ import annotations

import json
from collections.abc import Callable
from typing import Any

import httpx
import pytest
from tern.providers import CostMeter

from decked_lessons import EVALS
from decked_lessons.cli import config
from decked_lessons.models import KEY, OpenCode

PLAN = json.loads((EVALS / "plans" / "ohms-law.json").read_text(encoding="utf-8"))
CONCEPT = PLAN["concepts"][0]

Reply = Callable[[str, dict[str, Any]], Any]
"""(model, request body) to an HTTP status, a reply text, or an object sent as JSON."""


def raw_lesson(concept: dict[str, Any] = CONCEPT) -> dict[str, Any]:
    n = range(len(concept["objectives"]))
    body = "This paragraph teaches the idea from first principles and defines every new term when it first appears."
    return {
        "intro": "This step answers one question and builds on what you know.",
        "sections": [
            {"objective": o, "heading": f"Part {o}", "body": body, "example": "Three amperes for two seconds move 6 C."}
            for o in n
        ],
        "misconceptions": ["Current is not used up along the way."],
        "recap": "Current counts the charge that passes each second.",
        "questions": [question(f"Objective {o}, question {i}?", o) for o in n for i in range(3)],
    }


def question(prompt: str, objective: int = 0, correct: int = 0) -> dict[str, Any]:
    return {
        "objective": objective,
        "prompt": prompt,
        "options": ["right", "wrong one", "wrong two", "wrong three"],
        "correct": correct,
        "explanation": "It follows directly from the definition in this part.",
    }


def asked(body: dict[str, Any]) -> list[dict[str, Any]]:
    """The questions in an answer-check prompt."""
    text = body["messages"][0]["content"]
    rows, _ = json.JSONDecoder().raw_decode(text[text.index("Questions:\n") + len("Questions:\n") :])
    return rows  # type: ignore[no-any-return]


def solve_all(body: dict[str, Any], wrong: dict[str, int] | None = None) -> dict[str, Any]:
    """Picks the option that says "right", or for a prompt in ``wrong`` the option given there."""
    chosen = wrong or {}
    return {
        "answers": [
            {
                "id": q["id"],
                "working": "worked out",
                "answer": chosen.get(q["prompt"], q["options"].index("right")),
                "explanation": "It follows directly from the definition in this part.",
            }
            for q in asked(body)
        ]
    }


def kind(body: dict[str, Any]) -> str:
    text = body["messages"][0]["content"]
    for start, name in (("You are teaching", "write"), ("You are checking", "solve"), ("You wrote", "repair")):
        if text.startswith(start):
            return name
    return "other"


class FakeOpenCode(httpx.AsyncBaseTransport):
    def __init__(self, reply: Reply) -> None:
        self.reply = reply
        self.calls: list[tuple[str, str, dict[str, Any]]] = []
        """(kind of prompt, model, body)"""
        self.headers: list[httpx.Headers] = []

    async def handle_async_request(self, request: httpx.Request) -> httpx.Response:
        body = json.loads(await request.aread())
        self.calls.append((kind(body), body["model"], body))
        self.headers.append(request.headers)
        reply = self.reply(body["model"], body)
        if isinstance(reply, int):
            return httpx.Response(reply, text="no")
        usage = {"prompt_tokens": 1000, "completion_tokens": 500}
        text = reply if isinstance(reply, str) else json.dumps(reply)
        if not body.get("stream"):
            return httpx.Response(200, json={"choices": [{"message": {"content": text}}], "usage": usage})
        delta = {"content": text}
        reason = "stop"
        if isinstance(reply, dict) and "tool" in reply:
            fn = {"name": reply["tool"], "arguments": json.dumps(reply["args"])}
            delta = {"tool_calls": [{"index": 0, "id": f"c{len(self.calls)}", "function": fn}]}
            reason = "tool_calls"
        events = [{"choices": [{"delta": delta, "finish_reason": reason}]}, {"choices": [], "usage": usage}]
        return httpx.Response(200, text="".join(f"data: {json.dumps(e)}\n\n" for e in events) + "data: [DONE]\n\n")

    def kinds(self) -> list[str]:
        return [k for k, _, _ in self.calls]


@pytest.fixture(autouse=True)
def key(monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setenv(KEY, "test-key")
    monkeypatch.delenv("TERN_JUDGE_MODEL", raising=False)


def opencode(fake: FakeOpenCode, max_usd: float = 5.0) -> OpenCode:
    cost = config().config.cost
    assert cost is not None
    return OpenCode(CostMeter(cost.prices, max_usd), fake)
