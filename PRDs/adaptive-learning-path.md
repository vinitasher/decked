# Adaptive Learning Path

Status: Implemented

## Problem

Decked already has the pieces of a tutor: a prerequisite graph
(`TOPIC_CATALOG[topic].prerequisites`), per-topic mastery
(`profile.topicScores`), spaced repetition with due reviews, and a game loop.
But the session builder did not connect them:

- Auto-sessions ranked every catalog topic by `(1 - mastery) × challenge`.
  Never-practiced topics score 0, so a new learner could be served Consensus or
  API Gateway before Databases or HTTP. Prerequisite order was only applied
  inside the eight cards already picked.
- There was no notion of a knowledge frontier: nothing decided which concepts
  were ready to learn next, or how many new concepts one session should add.
- Due reviews filled the session first with no limit. A review backlog could
  turn every session into revision and stop new learning.
- When nothing was due, known concepts were never revisited until their SRS
  interval came round.

Vinit asked for an app that iteratively pushes the knowledge boundary, revises
known material now and then, and introduces new concepts in a structured way
that understands the dependencies and what the learner already knows.

## Functionality

Every catalog concept has a path state, derived from the graph and mastery:

| State | Rule |
| --- | --- |
| Known | Mastered: mastery 70%+, 3+ distinct cards, practiced on 2+ days (same rule as `isTopicMastered`). |
| Learning | Practiced at least once, not yet known. |
| Ready | Never practiced, and every prerequisite is understood. |
| Later | Never practiced, and at least one prerequisite is not understood. |

A prerequisite is understood when it is known, or practiced on 2+ cards with
mastery 60%+. The bar is lower than mastery so the frontier keeps moving.

Each auto-session (Play, 8 questions, Quick Review) is built in this order:

1. Due reviews, most at risk of being forgotten first, capped at half the
   session. Overflow stays due for the next session.
2. If nothing is due and the session has 6+ cards, one refresher: the card from
   a known concept with the lowest predicted recall.
3. Up to 2 new concepts from the ready set, foundations first. Only 1 while the
   learner is struggling (recent accuracy under 60% on a concept in progress).
4. Concepts in progress at their adaptive difficulty, then one level easier to
   consolidate.
5. Fill: other ready concepts, known concepts (stretch practice), and last the
   later concepts with the fewest missing prerequisites.

The existing rules still apply on top: difficulty ramps easy to hard within a
session, foundations come before dependents within a difficulty tier, the
earned-level ceiling caps fresh difficulty, and accuracy pacing aims for 60-80%.

Free sessions (existing cards only) use the same order, with at most two cards
per concept before any concept repeats.

Cards are checked too, not only their topic. A card's Know first list holds
the prerequisites of every option (for example TTL expiry, stale reads and
in-memory storage on a feed caching card). A concept is met when the learner:
understands it as a catalog topic (the rule above), has read its explanation or
concept page, or has answered a card that relied on it (the explanation
introduced it). An auto-session serves a card only if it brings at most 2 unmet
concepts. Cards with more are held back and only fill a session that cannot be
completed otherwise, fewest unmet concepts first. Due reviews are never held
back, because the learner has seen them.

Vinit reported the case that prompted this: a feed caching card whose options
relied on Memcached TTLs and a Hazelcast data grid was shown before they had
covered either.

The learner can see the path:

- The Play home shows "Your path: N/29 known · N learning. Next new: …".
- The card counter tags why a card is there: new concept, review, refresher,
  or retry.
- The Know first line splits into concepts already met and "New to you"
  concepts, each linking to its explanation.

## Use cases

- A new learner starts with API Design, DNS, Client-Server and IP Address at
  difficulty 1, not with Consensus.
- Once API Design is understood, Caching, Queues, Databases and the other
  concepts that build on it become ready and are introduced two at a time.
- A learner who returns after a week with 20 due reviews still meets new
  material in every session.
- A learner with nothing due still revisits one known concept per session.

## Non-goals

- Locking concepts. The gamified learning loop PRD decided that nothing is
  locked and prerequisites stay advisory. Later concepts stay playable from the
  world map, topic sessions, and Add a concept; the path only decides what
  auto-sessions introduce.
- A second level system. Rank (the 5 challenge levels) stays the only one.
- Path states for custom concepts (My Concepts have no prerequisite graph yet).

## Defaults chosen (open to change)

| Setting | Default | Constant |
| --- | --- | --- |
| New concepts per session | 2 (1 when struggling) | `NEW_PER_SESSION`, `NEW_WHEN_STRUGGLING` |
| Struggling threshold | under 60% recent accuracy | `STRUGGLING_ACCURACY` |
| Most of a session that due reviews may fill | 50% | `REVIEW_SHARE_MAX` |
| Refresher when nothing is due | 1 card, sessions of 6+ | `REFRESHER_MIN_SESSION` |
| Prerequisite understood | 2+ cards at 60%+ mastery, or known | `PREREQ_CARDS`, `PREREQ_SCORE` |
| Unmet concepts one card may bring | 2 | `NEW_CONCEPTS_PER_CARD` |

All live in `LEARNING_PATH` in `js/learning-path.js`.

## Follow-ups

- Show path states (known, learning, ready, later) on the world map Learning
  path view once PR #22 merges.
- Let the learner pick a pace (gentle, steady, push) that sets the new-concept
  quota.
