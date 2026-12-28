"""Runs Decked's own JavaScript lesson code (``scripts/lesson-tools.mjs``) from Python."""

from __future__ import annotations

import asyncio
import contextlib
import functools
import json
import os
import subprocess
from collections.abc import Awaitable, Callable
from typing import Any

from decked_lessons import ROOT

SCRIPT = ROOT.parent / "scripts" / "lesson-tools.mjs"
_MAX_LINE = 16 * 1024 * 1024

Fetch = Callable[[dict[str, Any]], Awaitable[tuple[int, str]]]
"""Answers one provider request made by Decked's code: request body in, (status, body) out."""


class LessonToolError(RuntimeError):
    """Decked's code rejected the input, for example a lesson that fails its validation."""


async def _no_fetch(_: dict[str, Any]) -> tuple[int, str]:
    raise RuntimeError("this operation must not call a model")


@functools.cache
def routing() -> dict[str, Any]:
    """Decked's provider URL, user agent and model order."""
    done = subprocess.run(
        ["node", "--no-warnings", str(SCRIPT)], input='{"op":"routing"}\n', capture_output=True, text=True, check=True
    )
    value: dict[str, Any] = json.loads(done.stdout)["value"]
    return value


async def call(op: str, *, fetch: Fetch = _no_fetch, **args: Any) -> Any:
    """Runs one operation in a fresh Node process. Cancelling it stops the process and its requests."""
    env = {k: v for k, v in os.environ.items() if k in ("PATH", "HOME", "SYSTEMROOT")}
    node = await asyncio.create_subprocess_exec(
        "node",
        "--no-warnings",
        str(SCRIPT),
        stdin=asyncio.subprocess.PIPE,
        stdout=asyncio.subprocess.PIPE,
        stderr=asyncio.subprocess.DEVNULL,
        limit=_MAX_LINE,
        env=env,
    )
    assert node.stdin and node.stdout
    stdin = node.stdin

    def send(message: dict[str, Any]) -> None:
        stdin.write((json.dumps(message) + "\n").encode())

    async def answer(request: dict[str, Any]) -> None:
        try:
            status, body = await fetch(request["body"])
            reply = {"id": request["id"], "status": status, "body": body}
        except Exception as e:
            reply = {"id": request["id"], "error": f"{type(e).__name__}: {e}"}
        if not stdin.is_closing():
            send(reply)

    tasks: set[asyncio.Task[None]] = set()
    try:
        send({"op": op, "args": args})
        async for line in node.stdout:
            message = json.loads(line)
            if message["type"] == "fetch":
                task = asyncio.create_task(answer(message))
                tasks.add(task)
                task.add_done_callback(tasks.discard)
            elif message["type"] == "error":
                raise LessonToolError(message["message"])
            else:
                return message["value"]
        raise RuntimeError(f"lesson-tools stopped without a result for '{op}'")
    finally:
        for task in tasks:
            task.cancel()
        with contextlib.suppress(ProcessLookupError):
            node.kill()
        await node.wait()
