# Learn Any Concept Implementation Plan

PRD: [learn-any-concept.md](learn-any-concept.md)

## Server

- `functions/shared/learn.js`: name cleaning and goal ids, prompts, validation,
  and a provider call that retries within 90 seconds, because Cloudflare drops
  slower responses.
- `functions/api/learn/plan.js`: `GET ?name=&level=`. Level 2 and 3 prompts list
  everything earlier levels taught, and plans that reuse those ids are rejected.
- `functions/api/learn/lesson.js`: `GET ?goal=&concept=`. The concept comes from
  the stored plan, never from the request, so shared lessons cannot be written
  from arbitrary text.
- Validation rejects cycles, duplicate ids, a missing or non-final target, and
  objectives without a section or with fewer than two usable questions. Concepts
  nothing depends on are linked to the target.

## Client

- `js/mastery.js`: pure rules for state, status, next step, scheduling (on
  `js/srs.js`) and session steps. Every threshold is in `MASTERY`.
- `js/learn.js`: extends `APP` with content loading, the dashboard section, the
  goal page (`#/learn/<goal>`) and the study session (`#/learn-session`).
- `profile.learning` holds goals and per-concept results, and syncs with the
  profile. Lessons are cached in localStorage under `sdf_lesson_`.

Library ids in `LIBRARY_CONCEPT_IDS` must match `TOPIC_CATALOG`; a test checks.

## Tests

`tests/api-learn.test.mjs`, `tests/mastery.test.mjs`, `tests/learn-ui.test.mjs`.
