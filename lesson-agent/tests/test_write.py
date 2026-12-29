from __future__ import annotations

import json
from pathlib import Path
from typing import Any

import httpx
import pytest

from decked_lessons import cli

from .conftest import PLAN, FakeOpenCode, kind, opencode, raw_lesson, solve_all


@pytest.fixture
def library(tmp_path: Path, monkeypatch: pytest.MonkeyPatch) -> Path:
    monkeypatch.setattr(cli, "LIBRARY", tmp_path / "library")
    monkeypatch.setattr(cli, "DISPUTED", tmp_path / "disputed")
    cli.write_json(tmp_path / "library" / "ohms-law" / "plan.json", PLAN)
    return tmp_path


def reply(model: str, body: dict[str, Any]) -> Any:
    match kind(body):
        case "write":
            text = body["messages"][0]["content"]
            return raw_lesson(next(c for c in PLAN["concepts"] if f'This step: "{c["title"]}"' in text))
        case "solve":
            return solve_all(body)
        case _:
            return {"reason": "a term | is not explained", "score": 0.5}


async def test_lessons_are_saved_one_by_one_and_a_second_run_continues(library: Path) -> None:
    first = await cli.write_lessons("ohms-law", 1, opencode(FakeOpenCode(reply)))
    assert [(r["concept"], r["status"]) for r in first] == [("charge-and-current", "written")]
    second = await cli.write_lessons("ohms-law", 9, opencode(FakeOpenCode(reply)))
    assert [r["concept"] for r in second] == [c["id"] for c in PLAN["concepts"][1:]]
    assert cli.missing("ohms-law") == []
    lesson = json.loads((library / "library/ohms-law/lessons/charge-and-current.json").read_text())
    assert lesson["checked"] is True
    text = cli.summary("ohms-law", first, 0.02)
    assert "| `charge-and-current` | written | 6 |" in text
    assert "0.5: a term \\| is not explained" in text


async def test_the_cost_cap_stops_the_run_and_keeps_what_is_done(library: Path) -> None:
    rows = await cli.write_lessons("ohms-law", 9, opencode(FakeOpenCode(reply), max_usd=0.0125))
    assert [r["status"] for r in rows][-1] == "stopped"
    assert len(cli.missing("ohms-law")) == 4 - [r["status"] for r in rows].count("written")


async def test_a_disputed_lesson_is_kept_for_a_person_and_not_tried_again(library: Path) -> None:
    def disagree(model: str, body: dict[str, Any]) -> Any:
        if kind(body) == "solve":
            return {"answers": [{"id": q, "answer": 3} for q in [f"{o}-{n}" for o in range(2) for n in range(3)]]}
        return "no" if kind(body) == "repair" else reply(model, body)

    (row,) = await cli.write_lessons("ohms-law", 1, opencode(FakeOpenCode(disagree)))
    assert (row["status"], row["set_aside"]) == ("set aside", 6)
    saved = json.loads((library / "disputed/ohms-law/charge-and-current.json").read_text())
    assert saved["lesson_blocked"] is True
    assert "charge-and-current" not in cli.missing("ohms-law")


async def test_a_plan_is_imported_unchanged_and_can_never_change(library: Path) -> None:
    live = {**PLAN, "written": ["charge-and-current"]}

    def client() -> httpx.AsyncClient:
        return httpx.AsyncClient(transport=httpx.MockTransport(lambda _: httpx.Response(200, json=live)))

    await cli.import_plan("Ohm’s law", client())
    assert cli.missing("ohms-law")[0] == "voltage-and-resistance"
    live["concepts"] = [{**c, "objectives": c["objectives"][::-1]} for c in PLAN["concepts"]]
    with pytest.raises(SystemExit, match="must never change"):
        await cli.import_plan("Ohm’s law", client())


async def test_a_path_that_is_not_in_the_library_is_explained(library: Path) -> None:
    client = httpx.AsyncClient(transport=httpx.MockTransport(lambda _: httpx.Response(403)))
    with pytest.raises(SystemExit, match="Open it once in Decked"):
        await cli.import_plan("Chess", client)


def test_a_goal_cannot_leave_the_library() -> None:
    for goal in ("../evals", "a/b", ""):
        with pytest.raises(SystemExit):
            cli.goal_dir(goal)


async def test_probe_reports_each_model(capsys: pytest.CaptureFixture[str]) -> None:
    fake = FakeOpenCode(lambda model, _: 400 if model == "kimi-k3.1-pro" else "ok")
    assert await cli.probe(opencode(fake)) == 1
    out = capsys.readouterr().out
    assert out.count(": ok") == 2
    assert "::error::opencode:kimi-k3.1-pro" in out
