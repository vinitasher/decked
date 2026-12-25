# Any-Subject Platform Implementation Plan

PRD: [any-subject-platform.md](any-subject-platform.md)

- `functions/shared/learn.js`: plans carry an optional `subject`. A missing one
  never rejects a plan, and cached plans stay valid.
- `js/mastery.js`: `planSubject` and `goalsBySubject`.
- `js/game.js`: quests declare `needs`; `dailyQuestIds` filters by what the
  learner has. Today's stored quests are kept.
- `js/app.js`: `_nextUp` chooses the next step for `play`. `_answeredTotal` and
  `_masteredTotal` feed achievements, whose checks now receive the app: as arrow
  functions reading `this`, they failed in the browser and never unlocked.
- `js/cards.js`: `isPlainCard` (`diagram: false`) marks a learner's own card.
  Wiring checks let it through; they used to drop most own cards on reload.
- `js/learn.js`: goals by subject, totals, statistics, session history.

Tests: `tests/any-subject.test.mjs`.
