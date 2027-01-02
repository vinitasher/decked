# Learn Any Concept

Status: Implemented

Plan: [learn-any-concept-plan.md](learn-any-concept-plan.md)

Charter jobs ([docs/CHARTER.md](../docs/CHARTER.md)): Educate and Revise. Its questions and
explanations are also what Test uses.

## Problem

Decked teaches a fixed catalog of system design topics. A learner cannot name a
concept from any subject, see what it depends on, and be taken through it until
they know all of it. Add a concept writes one system design explanation, with no
dependencies and no definition of done.

Vinit asked to use Decked to learn any concept: revise what is already known
with spaced repetition, break the concept into its dependencies, and teach
systematically until everything about it is known.

## Functionality

1. **Break down.** The learner names a concept. Decked writes a path of 6-14
   concepts, from general school knowledge up to the concept as a whole. Each
   has direct prerequisites and 2-6 testable objectives.
2. **Skip what is known.** A concept counts as known when a quick check (one
   question per objective, no lesson) is passed, when it was learned for another
   goal, or, in software paths, when the learner understands the matching drill
   topic.
3. **Teach.** One action continues the goal. It opens a concept in progress
   first, then the next one whose prerequisites are learned. Each objective is
   explained with an example and tested at once; a recap then tests them all
   again. A missed objective returns up to twice in the session with another
   question.
4. **Revise.** Due reviews warm up each lesson (up to 4), and can be done
   across every goal from the dashboard (up to 12).
5. **Finish.** The goal is mastered when every objective is. Deeper levels
   (2 and 3) cover what the earlier ones left out, and any concept on a path
   can be broken down as a goal of its own.

| Term | Rule |
| --- | --- |
| Passed | 2 correct answers in a row, or 1 in a quick check. |
| Mastered | Passed, then recalled in 2 due reviews, with a correct first attempt on at least one question at any stage. |
| Slipped | Any wrong answer. The objective must be passed and recalled again. |
| Percent mastered | A passed objective counts half, a mastered one whole. |

Repeating a question early never lengthens its schedule.

## Use cases

- "Photosynthesis" starts with light and the chloroplast, not the Calvin cycle.
- A learner who knows algebra passes its quick check in two minutes, and only
  sees it again as revision.
- A learner returning after a week starts with the ideas most at risk, then
  continues where they stopped.

## Decisions

- Evidence is per objective. An average would let one weak part hide.
- Nothing is locked, as in the gamified learning loop PRD. Later concepts can be
  started anyway.
- Goals do not change rank or drill difficulty, which measure system design
  practice. They do count for XP, quests, the streak and the daily allowance.
- Plans and lessons are shared and never expire: progress refers to the
  objectives of one exact plan, and each is paid for once.
- Writing content needs Pro, like cards and wiki entries.

## Limits

- Content is AI-written. Structure is checked, and each question is solved again
  without its answer key; questions with two different answers are dropped.
  The explanation shown comes from that second solve and is not checked again.
  The solver can miss a wrong key: in the live evals of 31 December 2026 it
  caught three of four flawed questions that the model once wrote.
  Facts in the lesson text are not checked. Every lesson step has Report a
  mistake.
- **Learn** withholds generated lessons until the answer check succeeds.
  **Revise** offers a written answer and explanation before showing options.
  The learner compares their reasoning with feedback. **Test** still scores
  choices only. A repeated question can maintain recall but cannot supply
  missing first-attempt evidence.
- Scored questions are multiple choice. A skill has up to three for its lesson, and
  gains up to three more once it is revised, if a learner with Pro revises it.
  After that, reviews repeat the question asked longest ago.

## Follow-ups

- Explain it back in your own words, graded by AI, as stronger evidence.
