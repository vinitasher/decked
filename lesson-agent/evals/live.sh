#!/usr/bin/env bash
# Runs the datasets named as arguments, or all of them, with real models and
# saves the outputs. Spends money: at most cost.max_usd in evals.yaml per
# dataset, and never past the approved total in cli.py. Run it from
# lesson-agent/ with OPENCODE_API_KEY set.
#
# Two extras cost more and never decide whether the run passes, so they are off:
#   TEACHING_JUDGE=true  score how well each lesson teaches
#   SIDE_BY_SIDE=true    a judge picks the better lesson, of the last run and this
#                        one, and of Decked's generator and the agent
set -Eeuo pipefail

MAX_PER_DATASET=4.0
MAX_PER_COMPARISON=0.5
COMPARED_CASES=8
failed=0
mkdir -p evals/saved

datasets=("$@")
(($#)) || datasets=(answers-decked answers-second-model answers-second-model-calculator lessons-decked lessons-agent)

previous="$(mktemp -d)"
trap 'rm -rf "$previous"' EXIT
cp evals/saved/lessons-*.records.jsonl "$previous" 2>/dev/null || true

side_by_side() {
  uv run decked-lessons budget "$MAX_PER_COMPARISON"
  rm -rf evals/reports
  uv run tern-eval --config evals/evals.yaml prefer "$1" "$2" \
    --limit "$COMPARED_CASES" --max-usd "$MAX_PER_COMPARISON" || echo "::warning::Nothing was compared for $1 and $2"
  local report=(evals/reports/preference-*/)
  uv run decked-lessons record-spend "${report[0]}report.json"
  if [[ -n "${GITHUB_STEP_SUMMARY:-}" ]]; then cat "${report[0]}report.md" >> "$GITHUB_STEP_SUMMARY"; fi
}

uv run decked-lessons probe

for dataset in "${datasets[@]}"; do
  uv run decked-lessons budget "$MAX_PER_DATASET"
  suite=answers
  if [[ "$dataset" == lessons-* ]]; then
    suite=lessons
    [[ "${TEACHING_JUDGE:-}" == true ]] && suite=lessons-judged
  fi
  rm -rf evals/reports
  uv run tern-eval --config evals/evals.yaml run --dataset "$dataset" --suite "$suite" \
    --gate --no-store --save-records "evals/saved/$dataset.records.jsonl" || failed=1
  report=(evals/reports/"$dataset"-*/)
  cp "${report[0]}report.json" "evals/saved/$dataset.report.json"
  uv run decked-lessons record-spend "evals/saved/$dataset.report.json"
  if [[ -n "${GITHUB_STEP_SUMMARY:-}" ]]; then cat "${report[0]}report.md" >> "$GITHUB_STEP_SUMMARY"; fi
done

if [[ "${SIDE_BY_SIDE:-}" == true ]]; then
  ran_lessons=false
  for dataset in "${datasets[@]}"; do
    [[ "$dataset" == lessons-* ]] || continue
    ran_lessons=true
    records="$dataset.records.jsonl"
    if [[ -f "$previous/$records" ]]; then side_by_side "$previous/$records" "evals/saved/$records"; fi
  done
  decked=evals/saved/lessons-decked.records.jsonl
  agent=evals/saved/lessons-agent.records.jsonl
  if [[ "$ran_lessons" == true && -f "$decked" && -f "$agent" ]]; then side_by_side "$decked" "$agent"; fi
fi

exit "$failed"
