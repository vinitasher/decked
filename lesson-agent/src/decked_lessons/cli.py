"""``decked-lessons``: writes lessons for a library path, and keeps the evals honest."""

from __future__ import annotations

import argparse
import asyncio
import datetime as dt
import json
import re
import sys
from collections.abc import Callable
from pathlib import Path
from typing import Any

import httpx
from tern.core import RunContext
from tern.core.model import ModelRequest, UserMessage
from tern.evals import Case, JudgeEvaluator, LoadedConfig, PromptAsset, RunRecord
from tern.providers import CostMeter

from decked_lessons import DISPUTED, EVALS, LIBRARY, bridge, cases
from decked_lessons.flow import RunError, WriteJob, Written, make_agent, run_job
from decked_lessons.models import ARBITER, SOLVER, WRITER, OpenCode, new_session
from decked_lessons.targets import code_fingerprint, readable

SITE = "https://decked.pages.dev"
TOTAL_USD = 25.0
"""What Vinit approved for all live eval runs together."""
SPEND = EVALS / "spend.jsonl"
SAVED = EVALS / "saved"
GOAL_ID = re.compile(r"[\w-]+(?:~[23])?")
LESSON_SECONDS = 1500.0


def config() -> LoadedConfig:
    return LoadedConfig(EVALS / "evals.yaml")


def meter(max_usd: float) -> CostMeter:
    cost = config().config.cost
    assert cost is not None
    return CostMeter(cost.prices, max_usd)


def write_json(path: Path, value: Any) -> None:
    path.parent.mkdir(parents=True, exist_ok=True)
    path.write_text(json.dumps(value, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")


# ---- writing lessons ----


def goal_dir(goal: str) -> Path:
    if not GOAL_ID.fullmatch(goal):
        raise SystemExit(f"not a goal id: {goal}")
    return LIBRARY / goal


async def import_plan(name: str, client: httpx.AsyncClient) -> dict[str, Any]:
    """Copies a path from the live library. The site writes nothing for a visitor without Pro."""
    r = await client.get(f"{SITE}/api/learn/plan", params={"name": name, "lessons": "1"})
    if r.status_code == 403:
        raise SystemExit(f"'{name}' is not in the library. Open it once in Decked with Pro, then import it.")
    r.raise_for_status()
    found: dict[str, Any] = r.json()
    written = found.pop("written")
    plan = await bridge.call("validatePlan", raw=found, id=found["id"], name=found["name"], level=found["level"])
    if plan != found:
        raise SystemExit("the stored plan does not pass today's validation unchanged, so it was not imported")
    folder = goal_dir(plan["id"])
    if (folder / "plan.json").exists() and json.loads((folder / "plan.json").read_text(encoding="utf-8")) != plan:
        raise SystemExit("the live plan differs from the one in this repository; a plan must never change")
    write_json(folder / "plan.json", plan)
    write_json(folder / "on-site.json", written)
    return plan


def missing(goal: str) -> list[str]:
    """Concepts with no lesson on the site or in this repository, in teaching order."""
    folder = goal_dir(goal)
    plan = json.loads((folder / "plan.json").read_text(encoding="utf-8"))
    on_site = folder / "on-site.json"
    done = set(json.loads(on_site.read_text(encoding="utf-8"))) if on_site.exists() else set()
    done |= {p.stem for p in (folder / "lessons").glob("*.json")}
    done |= {p.stem for p in (DISPUTED / goal).glob("*.json") if json.loads(p.read_text())["lesson_blocked"]}
    return [c["id"] for c in plan["concepts"] if c["id"] not in done]


async def write_lessons(
    goal: str, limit: int, opencode: OpenCode, say: Callable[[str], None] = print
) -> list[dict[str, Any]]:
    """Writes the missing lessons one by one. Each is saved as soon as it is done, so a stopped run
    continues where it ended."""
    plan = json.loads((goal_dir(goal) / "plan.json").read_text(encoding="utf-8"))
    agent = make_agent(opencode.provider)
    rows: list[dict[str, Any]] = []
    for concept in missing(goal)[:limit]:
        row: dict[str, Any] = {"concept": concept, "status": "", "note": ""}
        rows.append(row)
        spent = opencode.meter.spent
        try:
            job = WriteJob(plan=plan, concept=concept)
            said, _ = await run_job(agent, job, new_session(), LESSON_SECONDS)
        except RunError as e:
            row.update(status="stopped" if e.error_class == "BudgetExceeded" else "failed", note=str(e))
            row["cost"] = opencode.meter.spent - spent
            say(f"{concept}: {row['status']} ({e})")
            if row["status"] == "stopped":
                break
            continue
        out = Written.model_validate(said)
        row.update(repairs=out.repairs, disputes=len(out.disputes), set_aside=len(out.set_aside))
        if out.set_aside:
            record = {"lesson_blocked": out.lesson is None, "disputes": [d.model_dump() for d in out.set_aside]}
            write_json(DISPUTED / goal / f"{concept}.json", record)
        if out.lesson is None:
            row.update(status="set aside" if out.set_aside else "failed", note=out.problem)
        else:
            write_json(goal_dir(goal) / "lessons" / f"{concept}.json", out.lesson)
            row.update(status="written", questions=len(out.lesson["questions"]))
            row["teaching"] = await _teaching(opencode, plan, concept, out.lesson)
        row["cost"] = opencode.meter.spent - spent
        say(f"{concept}: {row['status']} {row['note']}".rstrip())
    return rows


async def _teaching(opencode: OpenCode, plan: dict[str, Any], concept: str, lesson: dict[str, Any]) -> str:
    """The teaching judge's score, as a hint for the reviewer. It never blocks a lesson."""
    cfg = config()
    judge = JudgeEvaluator(
        cfg.judges["teaching"],
        opencode.provider,
        cfg.config.judges.model,
        PromptAsset.load("teaching", cfg.judges_dir),
        timeout=cfg.config.judges.timeout,
        max_output_tokens=cfg.config.judges.max_output_tokens,
    )
    c = next(c for c in plan["concepts"] if c["id"] == concept)
    case = Case(id=concept, input=f"Course: {plan['title']}\nStep: {c['title']}\nObjectives: {c['objectives']}")
    try:
        score = (await judge.evaluate(RunRecord(final_text=readable(lesson)), case))["teaching"]
    except Exception as e:  # a hint is not worth losing a finished lesson for
        return f"not judged ({type(e).__name__})"
    return "not judged" if score.value is None else f"{score.value:.1f}: {score.comment}"


def summary(goal: str, rows: list[dict[str, Any]], spent: float) -> str:
    cell = lambda v: str(v).replace("|", "\\|").replace("\n", " ")  # noqa: E731
    lines = [
        f"Lessons for the path `{goal}`, written by the lesson agent for ${spent:.2f}.",
        "",
        "Every question here was solved by a second company's model that did not see the answer key, and both agree. "
        "Nobody has checked the facts in the lesson text yet, so please read it before merging.",
        "",
        "| Lesson | Result | Questions | Repairs | Set aside | Teaching (a hint) | Cost |",
        "|---|---|---|---|---|---|---|",
    ]
    for r in rows:
        note = f" ({cell(r['note'])})" if r["note"] else ""
        lines.append(
            f"| `{r['concept']}` | {r['status']}{note} | {r.get('questions', '')} | {r.get('repairs', '')} "
            f"| {r.get('set_aside', '')} | {cell(r.get('teaching', ''))} | ${r.get('cost', 0):.3f} |"
        )
    if any(r.get("set_aside") for r in rows):
        lines += ["", f"Questions set aside are in `lesson-agent/disputed/{goal}/`. They are not in any lesson."]
    return "\n".join(lines) + "\n"


# ---- keeping the evals honest ----


async def build_cases(check: bool) -> int:
    stale = []
    for name, text in (await cases.build()).items():
        path = EVALS / name
        if not path.exists() or path.read_text(encoding="utf-8") != text:
            stale.append(name)
            if not check:
                path.write_text(text, encoding="utf-8")
    if check and stale:
        print(f"out of date: {stale}. Run: uv run decked-lessons build-cases")
        return 1
    print("case files are up to date" if check else f"wrote {stale or 'nothing new'}")
    return 0


async def check_saved() -> int:
    """Fails when the lesson code changed after the saved live run, so old outputs can't pass the gate."""
    files = sorted(SAVED.glob("*.records.jsonl"))
    if not files:
        print("::warning::No live eval run has been saved yet, so lesson quality is not gated.")
        return 0
    now = await code_fingerprint()
    old = []
    for path in files:
        records = [RunRecord.model_validate_json(line) for line in path.read_text(encoding="utf-8").splitlines()]
        if any((r.fingerprint or {}).get("lesson_code") != now for r in records):
            old.append(path.name)
    if old:
        print(f"::error::Lesson code changed since the saved live run ({', '.join(old)}). Run the live evals again.")
        return 1
    print("saved outputs match the current lesson code")
    return 0


async def ready() -> int:
    """May the agent write lessons for learners? Only if it beat Decked's own generator on the same concepts."""
    reports = {w: SAVED / f"lessons-{w}.report.json" for w in cases.WRITERS}
    if not all(p.exists() for p in reports.values()):
        print("::error::The lesson agent has not been compared with Decked's generator yet. Run the live evals first.")
        return 1
    if await check_saved():
        return 1
    found = {w: json.loads(p.read_text(encoding="utf-8")) for w, p in reports.items()}
    better = worse = False
    for metric in ("lesson_written", "keys_confirmed", "questions_kept"):
        agent, decked = (found[w]["metrics"][metric]["mean"] or 0.0 for w in ("agent", "decked"))
        print(f"{metric}: agent {agent:.2f}, Decked {decked:.2f}")
        better, worse = better or agent > decked, worse or agent < decked
    if not found["agent"]["passed"] or worse or not better:
        print("::error::The lesson agent does not beat Decked's generator, so it may not write lessons yet.")
        return 1
    return 0


def spent_so_far() -> float:
    if not SPEND.exists():
        return 0.0
    return sum(json.loads(line)["usd"] for line in SPEND.read_text(encoding="utf-8").splitlines() if line.strip())


def budget(planned: float) -> int:
    spent = spent_so_far()
    print(f"${spent:.2f} of ${TOTAL_USD:.2f} spent on live evals; this run may add up to ${planned:.2f}")
    if spent + planned > TOTAL_USD:
        print("::error::This run could pass the approved total.")
        return 1
    return 0


def record_spend(report: Path) -> int:
    r = json.loads(report.read_text(encoding="utf-8"))
    row = {
        "at": dt.datetime.now(dt.UTC).date().isoformat(),
        "dataset": r["dataset"],
        "run": r["run_id"],
        "usd": round(r["cost_usd"] or 0.0, 4),
    }
    with SPEND.open("a", encoding="utf-8") as f:
        f.write(json.dumps(row) + "\n")
    print(f"{row['dataset']}: ${row['usd']}")
    return 0


async def probe(opencode: OpenCode) -> int:
    """One tiny call per model, before a run that costs real money."""
    failed = 0
    for model in (WRITER, SOLVER, ARBITER):
        request = ModelRequest(model, "", [UserMessage(text="Reply with the word ok.")], max_output_tokens=200)
        try:
            ctx = RunContext.of("decked", "probe", new_session(), 60)
            chunks = [c async for c in opencode.provider.stream(ctx, request)]
            usage = chunks[-1].usage  # type: ignore[union-attr]
            if not usage.total:
                raise RuntimeError("no token usage reported, so its cost cannot be counted")
            print(f"{model}: ok, {usage.input_tokens} in, {usage.output_tokens} out")
            name = model.removeprefix("opencode:")
            body = {"model": name, "messages": [{"role": "user", "content": "Reply with the word ok."}]}
            fields = bridge.routing()["thinking"]
            body |= {"max_tokens": 200, "temperature": 0.4, **fields.get(name, fields["other"])}
            status, text = await opencode.fetch(body, new_session(), [])
            if status != 200:
                raise RuntimeError(f"Decked's own request got HTTP {status}: {text[:300]}")
            spent = json.loads(text)["usage"].get("opencode") or {}
            if spent.get("list_cost"):
                factor = spent["allowance"] / spent["list_cost"]
                print(f"{model}: each dollar at list price uses ${factor:.2f} of the plan's allowance")
        except Exception as e:
            failed += 1
            print(f"::error::{model}: {type(e).__name__}: {str(e)[:300]}")
    return 1 if failed else 0


# ---- command line ----


def parser() -> argparse.ArgumentParser:
    p = argparse.ArgumentParser(prog="decked-lessons", description=__doc__)
    sub = p.add_subparsers(dest="command", required=True)
    i = sub.add_parser("import-plan", help="copy a path from the live library into library/")
    i.add_argument("name", help="the path's name, such as Inflation")
    i.add_argument("--id-file", type=Path, help="write the path's id to this file")
    w = sub.add_parser("write", help="write the missing lessons of an imported path")
    w.add_argument("goal", help="the path's id, such as inflation")
    w.add_argument("--limit", type=int, default=3)
    w.add_argument("--max-usd", type=float, default=1.0)
    w.add_argument("--summary", type=Path, help="write a Markdown summary here, for the pull request")
    b = sub.add_parser("build-cases", help="regenerate the eval case files")
    b.add_argument("--check", action="store_true", help="only report whether they are up to date")
    sub.add_parser("check-saved", help="fail if the saved eval outputs are older than the lesson code")
    sub.add_parser("ready", help="fail unless the agent beat Decked's generator in the saved live run")
    g = sub.add_parser("budget", help="fail if a live run could pass the approved total")
    g.add_argument("planned", type=float)
    s = sub.add_parser("record-spend", help="add a run's cost to evals/spend.jsonl")
    s.add_argument("report", type=Path)
    sub.add_parser("probe", help="check that each model answers and reports its usage")
    return p


async def run(args: argparse.Namespace) -> int:
    match args.command:
        case "import-plan":
            async with httpx.AsyncClient(timeout=30) as client:
                plan = await import_plan(args.name, client)
            if args.id_file:
                args.id_file.write_text(plan["id"], encoding="utf-8")
            print(f"{plan['id']}: {len(missing(plan['id']))} of {len(plan['concepts'])} lessons missing")
            return 0
        case "write":
            opencode = OpenCode(meter(args.max_usd))
            rows = await write_lessons(args.goal, args.limit, opencode)
            text = summary(args.goal, rows, opencode.meter.spent)
            print(text)
            if args.summary:
                args.summary.write_text(text, encoding="utf-8")
            return 0 if any(r["status"] == "written" for r in rows) or not rows else 1
        case "build-cases":
            return await build_cases(args.check)
        case "check-saved":
            return await check_saved()
        case "ready":
            return await ready()
        case "budget":
            return budget(args.planned)
        case "record-spend":
            return record_spend(args.report)
        case _:
            return await probe(OpenCode(meter(0.05)))


def main(argv: list[str] | None = None) -> int:

    return asyncio.run(run(parser().parse_args(argv)))


if __name__ == "__main__":
    sys.exit(main())
