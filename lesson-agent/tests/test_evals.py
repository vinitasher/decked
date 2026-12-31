from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import pytest
from tern.evals import EvalRun, EvalRunner, RunRecord, load_cases

from decked_lessons import EVALS, cases, cli, settled
from decked_lessons.models import SOLVER
from decked_lessons.scores import EVALUATORS
from decked_lessons.targets import DeckedTarget

from .conftest import FakeOpenCode, Reply, kind, opencode, raw_lesson, solve_all


async def evaluate(dataset: str, reply: Reply, n: int = 2) -> tuple[EvalRun, FakeOpenCode]:
    fake = FakeOpenCode(reply)
    oc = opencode(fake)
    cfg = cli.config()
    ds = cfg.dataset(dataset)
    runner = EvalRunner(DeckedTarget(oc.meter, fake), cfg.build_evaluators(ds.suite), 2, 60, meter=oc.meter)
    return await runner.run(cfg.cases(dataset)[:n], dataset, ds.thresholds), fake


def test_the_config_is_valid() -> None:
    assert cli.config().check() == ([], [])


async def test_the_case_files_are_up_to_date_and_alter_every_question_once() -> None:
    assert await cli.build_cases(check=True) == 0
    rows = load_cases(EVALS / "answers-decked.jsonl")
    altered = [(c.data["lesson"], q) for c in rows for q in c.data.get("altered", {})]
    assert len(altered) == len(set(altered)) == len(await right_answers())
    assert len(rows) == 26 + len(list((EVALS / "mistakes").glob("*.json")))
    assert set(cases.CHECKS) == {"decked", "second-model", "second-model-calculator"}


async def right_answers() -> dict[str, str]:
    from decked_lessons import bridge

    found: dict[str, str] = {}
    for s in await bridge.call("starters"):
        for lesson in s["lessons"]:
            found |= {q["prompt"]: q["options"][q["correct"]] for q in lesson["questions"]}
    return found


def solver(right: dict[str, str]) -> Reply:
    def reply(model: str, body: dict[str, Any]) -> Any:
        from .conftest import asked

        why = "It follows directly from the definition in this part."
        return {
            "answers": [
                {"id": q["id"], "answer": q["options"].index(right[q["prompt"]]), "explanation": why}
                for q in asked(body)
            ]
        }

    return reply


@pytest.mark.parametrize("check", cases.CHECKS)
async def test_a_perfect_solver_catches_every_altered_key_and_keeps_the_rest(check: str) -> None:
    run, fake = await evaluate(f"answers-{check}", solver(await right_answers()))
    assert run.metrics["altered_key_caught"].mean == 1.0
    assert run.metrics["good_question_kept"].mean == 1.0
    assert run.metrics["real_mistake_caught"].mean is None
    assert run.gate_passed
    assert ("tools" in fake.calls[0][2]) is (check == "second-model-calculator")
    assert (f"opencode:{fake.calls[0][1]}" == SOLVER) is (check != "decked")
    assert run.cost_usd is not None and run.cost_usd > 0


async def test_a_solver_that_always_picks_the_first_option_fails_the_gate() -> None:
    def first(model: str, body: dict[str, Any]) -> Any:
        from .conftest import asked

        return {"answers": [{"id": q["id"], "answer": 0} for q in asked(body)]}

    run, _ = await evaluate("answers-second-model-calculator", first)
    assert not run.gate_passed


async def test_a_check_that_cannot_run_catches_nothing() -> None:
    run, _ = await evaluate("answers-second-model-calculator", lambda m, b: "sorry", 1)
    assert run.metrics["check_ran"].mean == 0.0
    assert run.metrics["altered_key_caught"].mean == 0.0


def lessons(arbiter_wrong: dict[str, int]) -> Reply:
    def reply(model: str, body: dict[str, Any]) -> Any:
        if kind(body) == "write":
            from .conftest import PLAN

            text = body["messages"][0]["content"]
            plans = [json.loads(p.read_text(encoding="utf-8")) for p in (EVALS / "plans").glob("*.json")]
            assert PLAN in plans
            return raw_lesson(next(c for p in plans for c in p["concepts"] if f'This step: "{c["title"]}"' in text))
        return solve_all(body, arbiter_wrong if model == "kimi-k3.1-pro" else None)

    return reply


@pytest.mark.parametrize("writer", cases.WRITERS)
async def test_both_writers_are_marked_by_a_third_model(
    writer: str, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(settled, "EVALS", tmp_path)
    good, _ = await evaluate(f"lessons-{writer}", lessons({}))
    assert good.pass_rate == 1.0
    assert good.metrics["first_try"].mean == 1.0
    bad, fake = await evaluate(f"lessons-{writer}", lessons({"Objective 0, question 1?": 3}), 1)
    assert bad.metrics["keys_confirmed"].mean == 0.0
    assert fake.calls[-1][1] == "kimi-k3.1-pro"
    record = bad.cases[0].record
    assert record is not None
    (disputed,) = [r for r in record.data["arbiter"] if not r["agrees"]]
    # Vinit settles it: the marked answer was right after all.
    (tmp_path / "settled.json").write_text(json.dumps({disputed["key"]: "right"}))
    again, _ = await evaluate(f"lessons-{writer}", lessons({"Objective 0, question 1?": 3}), 1)
    assert again.metrics["keys_confirmed"].mean == 1.0


async def test_a_decked_lesson_that_needed_a_rewrite_is_not_a_first_try() -> None:
    drafts = ["nope"]

    def reply(model: str, body: dict[str, Any]) -> Any:
        return drafts.pop() if kind(body) == "write" and drafts else lessons({})(model, body)

    run, _ = await evaluate("lessons-decked", reply, 1)
    assert run.metrics["first_try"].mean == 0.0
    assert run.metrics["lesson_written"].mean == 1.0


async def test_saved_outputs_go_stale_with_the_lesson_code(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(cli, "SAVED", tmp_path)
    assert await cli.check_saved() == 0  # nothing saved yet: a warning, not a pass mark
    run, _ = await evaluate("lessons-agent", lessons({}), 1)
    record = run.cases[0].record
    assert record is not None
    path = tmp_path / "lessons-agent.records.jsonl"
    path.write_text(record.model_dump_json() + "\n")
    assert await cli.check_saved() == 0
    path.write_text(record.model_copy(update={"fingerprint": {"lesson_code": "old"}}).model_dump_json() + "\n")
    assert await cli.check_saved() == 1


def test_the_approved_total_is_enforced(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> None:
    monkeypatch.setattr(cli, "SPEND", tmp_path / "spend.jsonl")
    assert cli.budget(12.5) == 0
    report = tmp_path / "report.json"
    report.write_text(json.dumps({"dataset": "lessons-agent", "run_id": "r", "cost_usd": 13.0}))
    cli.record_spend(report)
    assert cli.budget(12.5) == 1


@pytest.mark.parametrize(
    ("agent", "decked", "passed", "code"),
    [(1.0, 0.9, True, 0), (1.0, 1.0, True, 1), (0.8, 0.9, True, 1), (1.0, 0.9, False, 1)],
)
async def test_the_agent_may_only_write_lessons_once_it_beat_decked(
    agent: float, decked: float, passed: bool, code: int, tmp_path: Path, monkeypatch: pytest.MonkeyPatch
) -> None:
    monkeypatch.setattr(cli, "SAVED", tmp_path)
    assert await cli.ready() == 1  # nothing was compared yet
    for writer, keys in (("agent", agent), ("decked", decked)):
        metrics = {m: {"mean": 0.9} for m in ("lesson_written", "questions_kept")} | {"keys_confirmed": {"mean": keys}}
        (tmp_path / f"lessons-{writer}.report.json").write_text(json.dumps({"passed": passed, "metrics": metrics}))
    assert await cli.ready() == code


def test_a_right_option_that_gives_itself_away_lowers_the_score() -> None:
    fair = {"id": "0-0", "options": ["9 years", "64 years", "16 years", "about 18 years"], "correct": 0}
    given_away = {
        "id": "0-1",
        "options": [
            "576 years, from multiplying 72 by 8",
            "9 years",
            "0.1 years, from dividing 8 by 72",
            "80 years, a sum",
        ],
        "correct": 1,
    }
    score = next(e for e in EVALUATORS if e.name == "options_alike")
    record = RunRecord(outcome="answered")
    assert score._fn({"lesson": {"questions": [fair]}}, record).value == 1.0
    mixed = score._fn({"lesson": {"questions": [fair, given_away]}}, record)
    assert (mixed.value, mixed.comment) == (0.5, "the right option stands out in ['0-1']")
