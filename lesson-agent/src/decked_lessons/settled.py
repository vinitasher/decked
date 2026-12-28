"""Disputed answer keys a person has decided, in ``evals/settled.json``.

The file maps a question's key to ``"right"`` (the marked option was right after all) or
``"wrong"``. Until a dispute is in the file it counts as a wrong key.
"""

from __future__ import annotations

import hashlib
import json
from typing import Any

from decked_lessons import EVALS


def question_key(q: dict[str, Any]) -> str:
    """Names a question together with its marked answer, so a verdict never carries over to an edited one."""
    text = json.dumps([q["prompt"], q["options"], q["correct"]], ensure_ascii=False)
    return hashlib.sha256(text.encode()).hexdigest()[:12]


def load_settled() -> dict[str, str]:
    path = EVALS / "settled.json"
    rows: dict[str, str] = json.loads(path.read_text(encoding="utf-8")) if path.exists() else {}
    bad = {k: v for k, v in rows.items() if v not in ("right", "wrong")}
    if bad:
        raise ValueError(f"settled.json: use 'right' or 'wrong', not {bad}")
    return rows
