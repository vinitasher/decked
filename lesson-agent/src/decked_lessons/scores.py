"""The scores behind the gate. Each reads only what a target wrote to the record."""

from __future__ import annotations

from collections.abc import Callable
from statistics import median
from typing import Any

from tern.evals import Case, Category, JudgeSpec, Method, RecordField, Reference, RunRecord, Score, not_applicable
from tern.evals.judges import score_field

from decked_lessons.settled import load_settled

ScoreFn = Callable[[dict[str, Any], RunRecord], Score]


class DataScore:
    """One score computed from ``record.data``, for one kind of case."""

    category = Category.CORRECTNESS
    reference = Reference.BASED
    method = Method.DETERMINISTIC
    requires = frozenset({RecordField.OUTCOME})

    def __init__(self, name: str, kind: str, description: str, fn: ScoreFn, pass_mark: float = 1.0) -> None:
        self.name = name
        self.kind = kind
        self.description = description
        self.pass_mark = pass_mark
        self._fn = fn

    def applies_to(self, case: Case) -> bool:
        return case.data.get("kind") == self.kind

    async def evaluate(self, record: RunRecord, case: Case) -> dict[str, Score]:
        if not self.applies_to(case):
            return {self.name: not_applicable(f"not a case about {self.kind}")}
        return {self.name: self._fn(record.data, record)}


def _share(key_wrong: bool, real: bool | None = None) -> ScoreFn:
    """Of the questions with a wrong (or right) key, how many the check dropped (or kept)."""

    def fn(data: dict[str, Any], _: RunRecord) -> Score:
        if real is not None and data["real"] is not real:
            return not_applicable("measured separately for real and altered mistakes")
        rows = [q for q in data["questions"] if q["key_wrong"] is key_wrong]
        if not rows:
            return not_applicable("no such question in this lesson")
        # A check that could not run caught nothing. It also dropped nothing.
        good = [q for q in rows if bool(q["dropped"]) is key_wrong]
        missed = [q["id"] for q in rows if q not in good]
        return Score.of(len(good) / len(rows), f"missed {missed}" if missed else "", questions=len(rows))

    return fn


def _keys_confirmed(data: dict[str, Any], _: RunRecord) -> Score:
    if data["lesson"] is None:
        return not_applicable("no lesson was written")
    if data["arbiter"] is None:
        return Score.of(0.0, "the arbiter gave no answers, so no key is confirmed")
    settled = load_settled()
    wrong = [r for r in data["arbiter"] if settled.get(r["key"], "right" if r["agrees"] else "open") != "right"]
    notes = [f"{r['key']}: '{r['prompt'][:80]}' marked '{r['marked']}', arbiter '{r['arbiter']}'" for r in wrong]
    return Score.of(0.0 if wrong else 1.0, "; ".join(notes), disputed=len(wrong))


def _questions_kept(data: dict[str, Any], _: RunRecord) -> Score:
    if data["lesson"] is None:
        return not_applicable("no lesson was written")
    return Score.of(min(1.0, len(data["lesson"]["questions"]) / (3 * data["objectives"])))


def _options_alike(data: dict[str, Any], _: RunRecord) -> Score:
    """A right option much longer or shorter than the wrong ones gives itself away."""
    if data["lesson"] is None:
        return not_applicable("no lesson was written")
    odd = []
    for q in data["lesson"]["questions"]:
        right = len(q["options"][q["correct"]])
        wrong = median(len(o) for i, o in enumerate(q["options"]) if i != q["correct"])
        if abs(right - wrong) >= 15 and max(right, wrong) >= 2 * min(right, wrong):
            odd.append(q["id"])
    total = len(data["lesson"]["questions"])
    return Score.of(1 - len(odd) / total, f"the right option stands out in {odd}" if odd else "", questions=total)


EVALUATORS = [
    DataScore("altered_key_caught", "answers", "Drops questions whose key was changed on purpose", _share(True, False)),
    DataScore("real_mistake_caught", "answers", "Drops questions a model really got wrong", _share(True, True)),
    DataScore("good_question_kept", "answers", "Keeps questions whose key is right", _share(False)),
    DataScore(
        "check_ran",
        "answers",
        "The check produced an answer for every question",
        lambda d, r: Score.passed(r.outcome == "answered"),
    ),
    DataScore(
        "lesson_written",
        "lesson",
        "Ends with a lesson Decked accepts",
        lambda d, r: Score.passed(d["lesson"] is not None, d["problem"]),
    ),
    DataScore(
        "first_try",
        "lesson",
        "Needed no rewrite and no repair",
        lambda d, r: Score.passed(d["first_try"], d["problem"]),
        pass_mark=0.0,  # a lesson that needed a repair is fine; the gate watches the mean
    ),
    DataScore("keys_confirmed", "lesson", "An independent model agrees with every answer key", _keys_confirmed),
    DataScore(
        "questions_kept", "lesson", "Questions left, of the three per objective asked for", _questions_kept, 0.66
    ),
    DataScore("options_alike", "lesson", "The right option is not the odd one out by length", _options_alike, 0.66),
]

TEACHING = JudgeSpec(
    "teaching",
    Category.QUALITY,
    Reference.FREE,
    frozenset({RecordField.FINAL_TEXT}),
    score_field("teaching"),
    lambda record, case: None if record.final_text else "no lesson was written",
    0.7,
    "Teaches each objective clearly to someone new to it",
)
