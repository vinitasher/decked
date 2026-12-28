"""What the evals run: three ways to check an answer key, and two ways to write a lesson."""

from __future__ import annotations

import asyncio
import functools
import hashlib
import json
import time
from pathlib import Path
from typing import Any, Literal

import httpx
from pydantic import BaseModel, ConfigDict, Field
from tern.core.model import Usage
from tern.evals import Case, RecordField, RecordUsage, RunRecord, record_from_events
from tern.evals.targets import echo
from tern.providers import CostMeter

from decked_lessons import EVALS, bridge, flow, models
from decked_lessons.flow import RunError, SolveJob, WriteJob, Written, make_agent, run_job
from decked_lessons.models import ARBITER, SOLVER, OpenCode, new_session
from decked_lessons.settled import question_key

Check = Literal["decked", "second-model", "second-model-calculator"]


class AnswersCase(BaseModel):
    """A lesson whose key is partly wrong. The check must disagree with those keys and no others."""

    model_config = ConfigDict(extra="forbid")
    kind: Literal["answers"]
    check: Check
    lesson: str
    """``starter:<goal>/<concept>``, or ``mistake:<file>`` for a real mistake in ``evals/mistakes``."""
    altered: dict[str, int] = Field(default_factory=dict)
    """Question id to the wrong option its key was changed to."""


class LessonCase(BaseModel):
    model_config = ConfigDict(extra="forbid")
    kind: Literal["lesson"]
    writer: Literal["decked", "agent"]
    plan: str
    concept: str


@functools.cache
def load_plan(name: str) -> dict[str, Any]:
    plan: dict[str, Any] = json.loads((EVALS / "plans" / f"{name}.json").read_text(encoding="utf-8"))
    return plan


class DeckedTarget:
    name = "decked"
    provides = frozenset({RecordField.FINAL_TEXT, RecordField.OUTCOME, RecordField.USAGE, RecordField.DURATION})

    def __init__(self, meter: CostMeter, transport: httpx.AsyncBaseTransport | None = None) -> None:
        self.opencode = OpenCode(meter, transport)
        self.agent = make_agent(self.opencode.provider)
        self._starters: dict[str, dict[str, Any]] | None = None
        self._lock = asyncio.Lock()

    async def run(self, case: Case, session: str, timeout: float) -> RunRecord:
        began = time.monotonic()
        async with asyncio.timeout(timeout):
            if case.data.get("kind") == "answers":
                record = await self._answers(AnswersCase.model_validate(case.data), timeout)
            else:
                record = await self._lesson(LessonCase.model_validate(case.data), timeout)
        ms = int((time.monotonic() - began) * 1000)
        fingerprint = {"lesson_code": await code_fingerprint()}
        return record.model_copy(update={"example": echo(case), "duration_millis": ms, "fingerprint": fingerprint})

    # ---- answer checks ----

    async def _answers(self, c: AnswersCase, timeout: float) -> RunRecord:
        lesson, wrong_ids = await self._load(c)
        if c.check == "decked":
            used: list[Usage] = []
            result = await bridge.call("solve", fetch=self._fetch(used), lesson=lesson)
            answers = result["answers"]
            usage = _usage(used)
        else:
            job = SolveJob(lesson=lesson, model=SOLVER, calculator=c.check == "second-model-calculator")
            solved, events = await run_job(self.agent, job, new_session(), timeout)
            answers = {k: v[0] for k, v in solved.items()} if solved else None
            usage = record_from_events(events).usage
        questions = [
            {
                "id": q["id"],
                "key_wrong": q["id"] in wrong_ids,
                # An answer of -1 (no option is right) disagrees with every key, as it does in Decked.
                "dropped": None if answers is None else answers[q["id"]] != q["correct"],
            }
            for q in lesson["questions"]
        ]
        return RunRecord(
            final_text=json.dumps(answers),
            outcome="failed" if answers is None else "answered",
            usage=usage,
            data={"real": c.lesson.startswith("mistake:"), "questions": questions},
        )

    async def _load(self, c: AnswersCase) -> tuple[dict[str, Any], set[str]]:
        source, _, ref = c.lesson.partition(":")
        if source == "mistake":
            saved = json.loads((EVALS / "mistakes" / ref).read_text(encoding="utf-8"))
            return saved["lesson"], set(saved["wrong"])
        async with self._lock:
            if self._starters is None:
                found = await bridge.call("starters")
                self._starters = {f"{s['plan']['id']}/{x['concept']}": x for s in found for x in s["lessons"]}
        lesson = self._starters[ref]
        questions = [{**q, "correct": c.altered.get(q["id"], q["correct"])} for q in lesson["questions"]]
        return {**lesson, "questions": questions}, set(c.altered)

    # ---- lessons ----

    async def _lesson(self, c: LessonCase, timeout: float) -> RunRecord:
        plan = load_plan(c.plan)
        concept = next(x for x in plan["concepts"] if x["id"] == c.concept)
        data: dict[str, Any]
        if c.writer == "decked":
            lesson, data, usage = await self._decked_lesson(plan, concept)
        else:
            said, events = await run_job(self.agent, WriteJob(plan=plan, concept=c.concept), new_session(), timeout)
            written = Written.model_validate(said)
            lesson = written.lesson
            usage = record_from_events(events).usage
            data = {
                "first_try": written.first_try,
                "problem": written.problem,
                "disputes": [d.model_dump() for d in written.disputes],
                "set_aside": len(written.set_aside),
            }
        data["objectives"] = len(concept["objectives"])
        data["lesson"] = lesson
        if lesson is not None:
            data["arbiter"], cost = await self._arbitrate(lesson, timeout)
            data["arbiter_cost_usd"] = cost
        return RunRecord(
            final_text=readable(lesson) if lesson else "",
            outcome="answered" if lesson else "failed",
            usage=usage,
            data=data,
        )

    async def _decked_lesson(
        self, plan: dict[str, Any], concept: dict[str, Any]
    ) -> tuple[dict[str, Any] | None, dict[str, Any], RecordUsage]:
        used: list[Usage] = []
        prompt = await bridge.call("lessonPrompt", plan=plan, concept=concept)
        writes: list[int] = []
        result = await bridge.call("write", fetch=self._fetch(used, prompt, writes), plan=plan, concept=concept)
        lesson = result["lesson"]
        data = {
            "first_try": lesson is not None and len(writes) == 1,
            "problem": result["error"] or "",
            "checked": bool(lesson and lesson.get("checked")),
        }
        return lesson, data, _usage(used)

    async def _arbitrate(self, lesson: dict[str, Any], timeout: float) -> tuple[list[dict[str, Any]] | None, float]:
        """A third company's model solves the finished lesson, so neither writer marks its own work."""
        try:
            job = SolveJob(lesson=lesson, model=ARBITER)
            solved, events = await run_job(self.agent, job, new_session(), timeout)
        except RunError as e:
            if e.error_class == "BudgetExceeded":
                raise
            return None, 0.0
        cost = record_from_events(events).usage.cost_usd or 0.0
        if solved is None:
            return None, cost
        rows = [
            {
                "key": question_key(q),
                "prompt": q["prompt"],
                "marked": q["options"][q["correct"]],
                "arbiter": q["options"][a] if (a := solved[q["id"]][0]) >= 0 else None,
                "working": solved[q["id"]][1],
                "agrees": a == q["correct"],
            }
            for q in lesson["questions"]
        ]
        return rows, cost

    def _fetch(self, used: list[Usage], prompt: str | None = None, writes: list[int] | None = None) -> bridge.Fetch:
        session = new_session()

        async def fetch(body: dict[str, Any]) -> tuple[int, str]:
            if writes is not None and body["messages"][0]["content"] == prompt:
                writes.append(1)
            return await self.opencode.fetch(body, session, used)

        return fetch


def _usage(used: list[Usage]) -> RecordUsage:
    total = sum(used, Usage())
    return RecordUsage(**total.model_dump(), model_calls=len(used))


def readable(lesson: dict[str, Any]) -> str:
    """The lesson as a learner reads it, for the teaching judge and for people who label it."""
    parts = [lesson["title"], lesson["intro"]]
    parts += [f"## {s['heading']}\n{s['body']}\n\nExample: {s['example']}" for s in lesson["sections"]]
    parts.append("Common mistakes:\n" + "\n".join(f"- {m}" for m in lesson["misconceptions"]))
    parts.append(f"Recap: {lesson['recap']}")
    for q in lesson["questions"]:
        options = "\n".join(f"  {'*' if i == q['correct'] else '-'} {o}" for i, o in enumerate(q["options"]))
        parts.append(f"Question (objective {q['objective']}): {q['prompt']}\n{options}\nWhy: {q['explanation']}")
    return "\n\n".join(parts)


async def code_fingerprint() -> str:
    """Changes when Decked's lesson code or this agent's changes, so saved outputs can go stale."""
    decked = await bridge.call("fingerprint")
    ours = [Path(str(m.__file__)).read_text(encoding="utf-8") for m in (flow, models)]
    return hashlib.sha256("\0".join([decked, *ours]).encode()).hexdigest()[:16]


def make_target(meter: CostMeter) -> DeckedTarget:
    return DeckedTarget(meter)
