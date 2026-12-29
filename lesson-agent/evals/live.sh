#!/usr/bin/env bash
# Runs the datasets named as arguments, or all of them, with real models and
# saves the outputs. Spends money: at
# most cost.max_usd in evals.yaml per dataset, and never past the approved
# total in cli.py. Run it from lesson-agent/ with OPENCODE_API_KEY set.
set -Eeuo pipefail

MAX_PER_DATASET=4.0
failed=0
mkdir -p evals/saved

datasets=("$@")
datasets=(answers-decked answers-second-model answers-second-model-calculator)

node --no-warnings evals/diagnose.mjs; uv run decked-lessons probe

for dataset in "${datasets[@]}"; do
  uv run decked-lessons budget "$MAX_PER_DATASET"
  suite=answers
  [[ "$dataset" == lessons-* ]] && suite=lessons-judged
  rm -rf evals/reports
  uv run tern-eval --config evals/evals.yaml run --dataset "$dataset" --suite "$suite" \
    --gate --no-store --save-records "evals/saved/$dataset.records.jsonl" || failed=1
  report=(evals/reports/"$dataset"-*/)
  cp "${report[0]}report.json" "evals/saved/$dataset.report.json"
  uv run decked-lessons record-spend "evals/saved/$dataset.report.json"
  if [[ -n "${GITHUB_STEP_SUMMARY:-}" ]]; then cat "${report[0]}report.md" >> "$GITHUB_STEP_SUMMARY"; fi
done

exit "$failed"
