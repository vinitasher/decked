#!/usr/bin/env bash
# Scores the saved outputs of the last live run again. Needs no key and costs nothing.
set -Eeuo pipefail

uv run decked-lessons check-saved
failed=0
shopt -s nullglob
for records in evals/saved/*.records.jsonl; do
  dataset="$(basename "$records" .records.jsonl)"
  uv run tern-eval --config evals/evals.yaml run --dataset "$dataset" --records "$records" --gate --no-store || failed=1
done
exit "$failed"
