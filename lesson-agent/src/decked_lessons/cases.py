"""Builds the case files, so the three answer checks and the two writers face the same questions."""

from __future__ import annotations

import json
from typing import Any

from decked_lessons import EVALS, bridge

CHECKS = ("decked", "second-model", "second-model-calculator")
WRITERS = ("decked", "agent")


def _altered(lesson: dict[str, Any], half: int) -> dict[str, int]:
    """Every second question gets a wrong key. The two halves together alter each question once."""
    return {q["id"]: (q["correct"] + 1 + i // 2 % 3) % 4 for i, q in enumerate(lesson["questions"]) if i % 2 == half}


async def build() -> dict[str, str]:
    """File name to contents, for every generated case file."""
    files: dict[str, list[dict[str, Any]]] = {}
    starters = await bridge.call("starters")
    mistakes = sorted(p.name for p in (EVALS / "mistakes").glob("*.json"))
    for check in CHECKS:
        rows = files.setdefault(f"answers-{check}.jsonl", [])
        for starter in starters:
            for lesson in starter["lessons"]:
                ref = f"{starter['plan']['id']}/{lesson['concept']}"
                rows += [
                    {
                        "id": f"{ref}/{'ab'[half]}",
                        "input": f"Check the answer key of {ref}",
                        "data": {
                            "kind": "answers",
                            "check": check,
                            "lesson": f"starter:{ref}",
                            "altered": _altered(lesson, half),
                        },
                    }
                    for half in (0, 1)
                ]
        rows += [
            {
                "id": f"mistake/{name.removesuffix('.json')}",
                "input": f"Check the answer key of the real mistake {name}",
                "data": {"kind": "answers", "check": check, "lesson": f"mistake:{name}"},
            }
            for name in mistakes
        ]
    for writer in WRITERS:
        rows = files.setdefault(f"lessons-{writer}.jsonl", [])
        for path in sorted((EVALS / "plans").glob("*.json")):
            plan = json.loads(path.read_text(encoding="utf-8"))
            titles = {c["id"]: c["title"] for c in plan["concepts"]}
            for concept in plan["concepts"]:
                known = ", ".join(titles[p] for p in concept["prerequisites"]) or "only general school knowledge"
                goals = "\n".join(f"{i}: {o}" for i, o in enumerate(concept["objectives"]))
                rows.append(
                    {
                        "id": f"{plan['id']}/{concept['id']}",
                        "input": f"Course: {plan['title']}\nStep: {concept['title']} ({concept['summary']})\n"
                        f"The learner already understands: {known}.\nObjectives:\n{goals}",
                        "tags": [plan["subject"]],
                        "data": {"kind": "lesson", "writer": writer, "plan": path.stem, "concept": concept["id"]},
                    }
                )
    return {name: "".join(json.dumps(r, ensure_ascii=False) + "\n" for r in rows) for name, rows in files.items()}
