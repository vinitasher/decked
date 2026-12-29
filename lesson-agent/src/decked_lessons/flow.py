"""The lesson agent: a fixed Tern flow that writes one lesson and proves its answer key.

Write, validate with Decked's own rules, have another company's model solve every question without
the key, and repair only the questions where the two disagree. A question ships only after a solver
that never saw the key reached the same answer.
"""

from __future__ import annotations

import json
from typing import Any

from pydantic import BaseModel, ConfigDict, Field
from tern.core import (
    Agent,
    AgentProfile,
    CalculateTool,
    FlowScope,
    ModelProvider,
    Router,
    RunContext,
    ToolRegistry,
    static_prompt,
)
from tern.core.events import RunEvent, RunFailed, RunFinished

from decked_lessons import bridge
from decked_lessons.models import SOLVER, WRITER

MAX_WRITES = 3
MAX_REPAIRS = 2
MAX_SOLVES = 2
CALL_TIMEOUT = 240.0

CALCULATOR_NOTE = """

You have a calculate tool. Use it for every calculation, however small, before you give your answers. \
Work out each answer before you look at its options. If your result is not among them, answer -1: \
never pick the nearest one. Also answer -1 when two options mean the same. \
When you are done, reply with the JSON only."""


class _Strict(BaseModel):
    model_config = ConfigDict(extra="forbid")


class SolveJob(_Strict):
    """Solve a lesson's questions without seeing the key."""

    lesson: dict[str, Any]
    model: str = SOLVER
    calculator: bool = True


class WriteJob(_Strict):
    plan: dict[str, Any]
    concept: str


class Dispute(_Strict):
    """A question where the key and the independent answer differ."""

    question: dict[str, Any]
    answer: int
    """What the solver chose; -1 means that no option, or more than one, is right."""
    working: str = ""


class Written(_Strict):
    lesson: dict[str, Any] | None = None
    """Ready to publish. None when an objective was left with too few confirmed questions."""
    writes: int = 0
    repairs: int = 0
    disputes: list[Dispute] = Field(default_factory=list)
    """Every disagreement on the way, repaired or not."""
    set_aside: list[Dispute] = Field(default_factory=list)
    """Still disputed after the last repair. These need a person and are never in the lesson."""
    problem: str = ""

    @property
    def first_try(self) -> bool:
        return self.lesson is not None and self.writes == 1 and not self.disputes


def parse_object(text: str) -> dict[str, Any]:
    """The JSON object in a reply, found the way Decked finds it."""
    start, end = text.find("{"), text.rfind("}")
    if start == -1 or end <= start:
        raise ValueError("no JSON in the reply")
    value = json.loads(text[start : end + 1])
    if not isinstance(value, dict):
        raise ValueError("the reply is not a JSON object")
    return value


def repair_prompt(plan: dict[str, Any], lesson: dict[str, Any], wrong: list[Dispute], keep: list[str]) -> str:
    sections = {s["objective"]: s for s in lesson["sections"]}
    parts = []
    for d in wrong:
        q = d.question
        s = sections[q["objective"]]
        said = q["options"][d.answer] if d.answer >= 0 else "none of the options, or more than one, is right"
        parts.append(
            f"Lesson text: {s['heading']}\n{s['body']}\nExample: {s['example']}\n\n"
            f"Question: {q['prompt']}\nOptions: {json.dumps(q['options'], ensure_ascii=False)}\n"
            f"Marked right: {q['options'][q['correct']]}\nExplanation: {q['explanation']}\n"
            f"The independent solver answered: {said}\nIts working: {d.working or '(none)'}"
        )
    disputed = "\n\n---\n\n".join(f"{i}.\n{p}" for i, p in enumerate(parts))
    others = "\n".join(f"- {p}" for p in keep) or "(none)"
    return f"""You wrote multiple choice questions for the lesson "{lesson["title"]}" \
in a course on "{plan["title"]}". \
Someone solved them without seeing which option you marked right, and disagreed with you on the ones below.

Work each one out again from the start. Either side may be wrong, or the question may be unclear. \
Then write a corrected question that tests the same objective and has exactly one right option.

{disputed}

Do not repeat any of the lesson's other questions:
{others}

Return a JSON object with exactly one key:
- questions: one object per question above, in the same order, each with:
  - prompt: a self-contained question
  - options: 4 different answers of similar length and detail, never "all of the above" or "none of the above"
  - explanation: work the answer out first, then say in 1-3 sentences why it is right and what the tempting wrong \
option gets wrong. Refer to options by their content, never by letter or number.
  - correct: the 0-based index of the only option that matches the explanation

Plain text only: no markdown and no LaTeX. Write in the language of the lesson.
CRITICAL: Output ONLY the JSON. No markdown, no code fences, no surrounding text."""


async def solve(
    scope: FlowScope, lesson: dict[str, Any], model: str, calculator: bool
) -> dict[str, tuple[int, str]] | None:
    """Question id to (answer, working), or None when the model gave no complete answer twice."""
    prompt = await bridge.call("checkPrompt", lesson=lesson)
    if calculator:
        prompt += CALCULATOR_NOTE
    for _ in range(MAX_SOLVES):
        reply = await scope.ask_model(
            prompt,
            model=model,
            tools=["calculate"] if calculator else [],
            max_output_tokens=8192,
            timeout=CALL_TIMEOUT,
            max_calls=12,
        )
        try:
            rows = {str(a["id"]): a for a in parse_object(reply.text)["answers"]}
            return {q["id"]: _answer(rows[q["id"]]) for q in lesson["questions"]}
        except (ValueError, KeyError, TypeError):
            continue
    return None


def _answer(row: dict[str, Any]) -> tuple[int, str]:
    answer = row["answer"]
    if type(answer) is not int or not -1 <= answer < 4:
        raise ValueError(f"not an option: {answer}")
    return answer, str(row.get("working", ""))[:600]


class SolveFlow:
    name = "solve"
    description = "Solve a lesson's questions without the answer key"

    async def run(self, scope: FlowScope) -> None:
        job = SolveJob.model_validate_json(scope.input.partition(" ")[2])
        answers = await solve(scope, job.lesson, job.model, job.calculator)
        await scope.say(json.dumps(answers))


class WriteFlow:
    name = "write"
    description = "Write one lesson and prove its answer key"

    async def run(self, scope: FlowScope) -> None:
        job = WriteJob.model_validate_json(scope.input.partition(" ")[2])
        concept = next(c for c in job.plan["concepts"] if c["id"] == job.concept)
        await scope.say((await self._write(scope, job.plan, concept)).model_dump_json())

    async def _write(self, scope: FlowScope, plan: dict[str, Any], concept: dict[str, Any]) -> Written:
        out = Written()
        lesson = await self._draft(scope, plan, concept, out)
        if lesson is None:
            return out
        confirmed: list[dict[str, Any]] = []
        pending: list[dict[str, Any]] = lesson["questions"]
        while pending:
            answers = await solve(scope, {**lesson, "questions": pending}, SOLVER, calculator=True)
            if answers is None:
                out.problem = "the answer check could not run"
                return out
            confirmed += [q for q in pending if answers[q["id"]][0] == q["correct"]]
            wrong = [
                Dispute(question=q, answer=answers[q["id"]][0], working=answers[q["id"]][1])
                for q in pending
                if answers[q["id"]][0] != q["correct"]
            ]
            out.disputes += wrong
            if not wrong or out.repairs == MAX_REPAIRS:
                out.set_aside += wrong
                break
            out.repairs += 1
            pending, unusable = await self._repair(scope, plan, lesson, wrong, confirmed)
            out.set_aside += unusable
        try:
            questions = sorted(confirmed, key=lambda q: q["objective"])
            final = await bridge.call("validateLesson", raw={**lesson, "questions": questions}, concept=concept)
        except bridge.LessonToolError as e:
            out.problem = str(e)
            return out
        out.lesson = {**final, "checked": True}
        return out

    async def _draft(
        self, scope: FlowScope, plan: dict[str, Any], concept: dict[str, Any], out: Written
    ) -> dict[str, Any] | None:
        prompt = await bridge.call("lessonPrompt", plan=plan, concept=concept)
        while out.writes < MAX_WRITES:
            out.writes += 1
            reply = await scope.ask_model(prompt, model=WRITER, max_output_tokens=8192, timeout=CALL_TIMEOUT)
            try:
                lesson: dict[str, Any] = await bridge.call(
                    "validateLesson", raw=parse_object(reply.text), concept=concept
                )
                out.problem = ""
                return lesson
            except (ValueError, bridge.LessonToolError) as e:
                out.problem = str(e)
        return None

    async def _repair(
        self,
        scope: FlowScope,
        plan: dict[str, Any],
        lesson: dict[str, Any],
        wrong: list[Dispute],
        confirmed: list[dict[str, Any]],
    ) -> tuple[list[dict[str, Any]], list[Dispute]]:
        """The corrected questions, and the disputes the writer gave no usable question for."""
        prompt = repair_prompt(plan, lesson, wrong, [q["prompt"] for q in confirmed])
        reply = await scope.ask_model(prompt, model=WRITER, max_output_tokens=8192, timeout=CALL_TIMEOUT)
        try:
            raw = parse_object(reply.text)["questions"]
        except (ValueError, KeyError):
            raw = []
        rows = raw if isinstance(raw, list) and len(raw) == len(wrong) else [None] * len(wrong)
        taken = {q["prompt"] for q in confirmed}
        fixed, unusable = [], []
        for i, (dispute, row) in enumerate(zip(wrong, rows, strict=True)):
            question = _usable(row)
            if question is None or question["prompt"] in taken:
                unusable.append(dispute)
                continue
            taken.add(question["prompt"])
            fixed.append({**question, "id": f"fix{i}", "objective": dispute.question["objective"]})
        return fixed, unusable


def _usable(q: Any) -> dict[str, Any] | None:
    """Enough shape for the solver to read. Decked's validation of the whole lesson comes last."""
    if not isinstance(q, dict):
        return None
    options, correct = q.get("options"), q.get("correct")
    ok = (
        isinstance(q.get("prompt"), str)
        and isinstance(q.get("explanation"), str)
        and isinstance(options, list)
        and len(options) == 4
        and all(isinstance(o, str) for o in options)
        and type(correct) is int
        and 0 <= correct < 4
    )
    return {k: q[k] for k in ("prompt", "options", "correct", "explanation")} if ok else None


def make_agent(provider: ModelProvider) -> Agent:
    flows = [WriteFlow(), SolveFlow()]
    names = {f.name for f in flows}

    def by_job(data: Any) -> str | None:
        kind = str(data.text).partition(" ")[0]
        return kind if kind in names else None

    return Agent(
        AgentProfile("decked-lessons", "1", WRITER, static_prompt(""), tools=("calculate",)),
        provider,
        ToolRegistry([CalculateTool()]),
        router=Router(rules=[("job", by_job)]),
        flows=flows,
    )


class RunError(RuntimeError):
    def __init__(self, error_class: str, message: str) -> None:
        super().__init__(f"{error_class}: {message}")
        self.error_class = error_class


async def run_job(agent: Agent, job: SolveJob | WriteJob, session: str, timeout: float) -> tuple[Any, list[RunEvent]]:
    """Runs one job and returns what its flow said, with the events. Raises :class:`RunError` if it failed."""
    kind = "solve" if isinstance(job, SolveJob) else "write"
    ctx = RunContext.of("decked", "lesson-agent", session, timeout)
    events = await agent.collect(ctx, f"{kind} {job.model_dump_json()}")
    last = events[-1]
    if isinstance(last, RunFailed):
        raise RunError(last.error_class, last.message)
    assert isinstance(last, RunFinished)
    return json.loads(last.final_text), events
