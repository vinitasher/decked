"""Decked's lesson agent and its evals."""

from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
"""The lesson-agent directory. The package always runs from a checkout of the Decked repository."""
EVALS = ROOT / "evals"
LIBRARY = ROOT / "library"
DISPUTED = ROOT / "disputed"
