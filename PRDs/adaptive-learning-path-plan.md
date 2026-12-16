# Adaptive Learning Path Implementation Plan

PRD: [adaptive-learning-path.md](adaptive-learning-path.md)

## Technical approach

Add `js/learning-path.js`, a pure module (no DOM) loaded before `js/app.js`:

- `classifyLearningPath(topics, prerequisitesFor, scoreFor)` returns each
  topic's state (known, learning, ready, later) and its missing prerequisites.
- `groupByLearningPath(ranked, classification, topoRank, quota)` splits the
  adaptively ranked topics into introduce, learning, ready, known and later.
- `newConceptQuota`, `reviewSlotCap`, `wantsRefresher` and
  `learningPathSummary` hold the session mix rules.
- `LEARNING_PATH` holds every threshold.

`APP` wiring in `js/app.js`:

- `_learningPath()` classifies `TOPIC_CATALOG` against `profile.topicScores`.
- `_buildSessionPlan` keeps `_rankedSessionTopics` (difficulty per topic,
  adaptive weight) but orders the plan by path group and tags each item with a
  role. The old full-catalog extension still runs last, so long sessions keep
  covering every topic.
- `_generateSessionCards` caps due reviews with `reviewSlotCap`, adds a
  refresher from `_refresherCard` when `wantsRefresher` says so, and marks
  new-concept cards with `pathRole: 'new'`. Free sessions order the existing
  card pool with `_orderPoolByLearningPath`.
- `_conceptMetPredicate` builds the met set from understood catalog topics,
  `game.readTopics`, and the Know first lists of answered cards in
  `cardHistory`. `cardConceptGaps` and `isCardWithinReach` decide whether a
  card is within reach; the Pro generation loop holds back cards out of reach
  and uses them only to fill a short session, and the free pool orders them
  last.
- `showCard` splits Know first into met concepts and "New to you".
- `_sessionCardTag` adds the reason to the card counter.
- `renderGameHud` writes `learningPathSummaryText()` into
  `#game-path-summary` on the Play home.

Every path call is skipped when the module is not loaded, so pages and tests
that load `app.js` alone keep the previous behavior.

## Data

No new stored state. Path states are derived from `profile.topicScores`,
`profile.topicAccuracy` and `profile.cardHistory` on every session build, so
synced profiles and old profiles work unchanged.

## Changed behavior

- Due reviews fill at most half a session (previously all of it). Tests for
  saturated and capped sessions are updated.
- Plan order now follows the path. The prerequisite-ordering test now checks
  that the plan still ranks a dependent before its prerequisite when both are
  in progress, and that the session reorders them.

## Tests

`tests/learning-path.test.mjs` covers classification, the understood rule,
review cap and refresher rules, new-learner foundations, frontier movement,
the new-concept quota and its struggling variant, refresher selection, free
sessions, the Play home summary, card counter tags, and asset wiring.
`npm run check` passes.

## Release

Bump the service worker cache to `sdf-v44` and add `/js/learning-path.js` to
its static list.
