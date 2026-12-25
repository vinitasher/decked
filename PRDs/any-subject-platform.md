# Any-Subject Platform

Status: Implemented

Plan: [any-subject-platform-plan.md](any-subject-platform-plan.md)

## Problem

Learning goals work for any subject, but the rest of Decked still behaves like a
system design app. The home screen, Play, daily quests, achievements,
statistics, own cards and the installed app's name all assume it. Someone
learning biology is sent to API design cards and asked to run sandboxes.

## Functionality

1. **Home.** Naming a concept comes first. System design is one ready-made
   subject below it, with its rank, map, decision guides and practice.
2. **Continue.** One action picks the next step across subjects: due ideas, due
   practice cards, the next lesson, then system design practice. Due cards take
   one session a day, so a backlog cannot hold a goal back.
3. **Subjects.** Every new plan names its subject. Goals and statistics are
   grouped by it. Software plans join System design. Plans written earlier have
   no subject and appear under Other subjects.
4. **Quests and achievements.** They count lessons, own cards and practice
   alike. Quests never ask for a subject the learner has not started.
5. **Own cards.** A question, a right answer, one to three wrong answers and an
   explanation, on any topic. No diagram is needed.
6. **World map.** It stays a system design map. A concept from another subject
   can be sent from its form to a learning goal.

## Decisions

- System design keeps its content, rank and progress. Nothing is migrated or
  reset.
- Rank measures system design only. Lessons and own cards do not change it.
- Pricing is unchanged: writing new content needs Pro.

## Limits

- Beyond the three ready-made paths, free learners can only open lessons that
  someone with Pro has already written. Paths show which ones those are.

## Follow-ups

- More ready-made paths. Photosynthesis, Bayes' theorem and musical scales ship
  with the app (`functions/shared/starters/`).
