from __future__ import annotations

import json
from typing import Any

import pytest

from decked_lessons.flow import RunError, WriteJob, Written, make_agent, run_job
from decked_lessons.models import SOLVER, WRITER

from .conftest import CONCEPT, PLAN, FakeOpenCode, Reply, asked, kind, opencode, question, raw_lesson, solve_all

BAD = "Objective 0, question 0?"


async def write(reply: Reply, max_usd: float = 5.0) -> tuple[Written, FakeOpenCode]:
    fake = FakeOpenCode(reply)
    agent = make_agent(opencode(fake, max_usd).provider)
    said, _ = await run_job(agent, WriteJob(plan=PLAN, concept=CONCEPT["id"]), "decked-test", 60)
    return Written.model_validate(said), fake


def script(wrong: dict[str, int] | None = None, repairs: list[Any] | None = None) -> Reply:
    fixes = list(repairs or [])

    def reply(model: str, body: dict[str, Any]) -> Any:
        match kind(body):
            case "write":
                return raw_lesson()
            case "solve":
                return solve_all(body, wrong)
            case _:
                return fixes.pop(0)

    return reply


async def test_a_good_lesson_is_solved_by_another_company_without_the_key() -> None:
    out, fake = await write(script())
    assert out.first_try
    assert out.lesson is not None
    assert out.lesson["checked"] is True
    assert out.lesson["concept"] == CONCEPT["id"]
    assert len(out.lesson["questions"]) == 6
    assert [(k, f"opencode:{m}") for k, m, _ in fake.calls] == [("write", WRITER), ("solve", SOLVER)]
    solver = fake.calls[1][2]
    assert [t["function"]["name"] for t in solver["tools"]] == ["calculate"]
    assert all(set(q) == {"id", "prompt", "options"} for q in asked(solver))
    assert solver["thinking"] == {"type": "disabled"}
    writer = fake.calls[0][2]
    assert (writer["reasoning_effort"], "thinking" in writer) == ("low", False)
    assert fake.headers[0]["user-agent"] == "decked/1.0"
    assert fake.headers[0]["x-opencode-session"] == "decked-test"


async def test_only_the_disputed_question_is_repaired_and_solved_again() -> None:
    out, fake = await write(script({BAD: 2}, [{"questions": [question("A clearer question about charge?")]}]))
    assert out.lesson is not None
    prompts = [q["prompt"] for q in out.lesson["questions"]]
    assert BAD not in prompts
    assert "A clearer question about charge?" in prompts
    assert (len(prompts), out.repairs, len(out.disputes), out.set_aside, out.first_try) == (6, 1, 1, [], False)
    assert fake.kinds() == ["write", "solve", "repair", "solve"]
    assert len(asked(fake.calls[3][2])) == 1
    repair = fake.calls[2][2]["messages"][0]["content"]
    assert "answered: wrong two" in repair
    assert "Marked right: right" in repair


async def test_a_question_still_disputed_after_two_repairs_is_set_aside_and_never_ships() -> None:
    wrong = {BAD: 2, "Second try, still odd?": 1, "Third try, still odd?": -1}
    repairs = [{"questions": [question(p)]} for p in ("Second try, still odd?", "Third try, still odd?")]
    out, _ = await write(script(wrong, repairs))
    assert out.lesson is not None
    assert {q["prompt"] for q in out.lesson["questions"]}.isdisjoint(wrong)
    assert len(out.lesson["questions"]) == 5
    assert [d.question["prompt"] for d in out.set_aside] == ["Third try, still odd?"]
    assert (out.repairs, len(out.disputes)) == (2, 3)


async def test_no_lesson_when_an_objective_loses_too_many_questions() -> None:
    wrong = {f"Objective 0, question {i}?": 3 for i in range(3)}
    out, _ = await write(script(wrong, ["I give up"]))
    assert out.lesson is None
    assert "Too few usable questions for objective 0" in out.problem
    assert len(out.set_aside) == 3


async def test_an_invalid_draft_is_written_again() -> None:
    drafts = ["not json", {"intro": "too short"}]

    def reply(model: str, body: dict[str, Any]) -> Any:
        return drafts.pop(0) if kind(body) == "write" and drafts else script()(model, body)

    out, fake = await write(reply)
    assert out.lesson is not None
    assert (out.writes, out.first_try, out.problem) == (3, False, "")
    assert fake.kinds() == ["write", "write", "write", "solve"]


async def test_without_an_answer_check_there_is_no_lesson() -> None:
    out, fake = await write(lambda m, b: raw_lesson() if kind(b) == "write" else {"answers": []})
    assert out.lesson is None
    assert out.problem == "the answer check could not run"
    assert fake.kinds() == ["write", "solve", "solve"]


async def test_the_solver_can_use_the_calculator() -> None:
    def reply(model: str, body: dict[str, Any]) -> Any:
        if kind(body) == "solve" and len(body["messages"]) == 1:
            return {"tool": "calculate", "args": {"expression": "3*2"}}
        return script()(model, body)

    out, fake = await write(reply)
    assert out.first_try
    result = fake.calls[2][2]["messages"][-1]
    assert result["role"] == "tool"
    assert "6" in result["content"]


async def test_the_cost_cap_stops_the_lesson_before_the_call() -> None:
    with pytest.raises(RunError) as e:
        await write(script(), max_usd=0.0105)  # room for the draft, not for the check
    assert e.value.error_class == "BudgetExceeded"


def test_the_saved_result_is_plain_json() -> None:
    assert json.loads(Written().model_dump_json())["lesson"] is None
