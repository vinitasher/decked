/* Adaptive learning path.

   Places every concept on the learner's path using the prerequisite graph
   (TOPIC_CATALOG[topic].prerequisites) and their mastery (profile.topicScores),
   then decides how a practice session mixes new concepts, concepts still being
   learned, and revision of known ones.

   Path states:
   - known: mastered (same rule as APP.isTopicMastered).
   - learning: practiced at least once, not yet known.
   - ready: never practiced, and every prerequisite is understood.
   - later: never practiced, and at least one prerequisite is not understood
     yet. Later concepts stay playable from the map; the path only stops
     auto-sessions from introducing them before their foundations.

   Pure functions with no DOM access, so they can be tested in Node. */

const LEARNING_PATH = Object.freeze({
  // A prerequisite counts as understood once it is known, or practiced on at
  // least PREREQ_CARDS distinct cards with mastery at or above PREREQ_SCORE.
  PREREQ_SCORE: 0.6,
  PREREQ_CARDS: 2,
  // Mirrors APP.isTopicMastered.
  KNOWN_SCORE: 0.7,
  KNOWN_CARDS: 3,
  KNOWN_DAYS: 2,
  // New concepts introduced by one auto-session, and the smaller number used
  // while the learner is struggling with a concept they are still learning.
  NEW_PER_SESSION: 2,
  NEW_WHEN_STRUGGLING: 1,
  STRUGGLING_ACCURACY: 0.6,
  // Due reviews may fill at most this share of a session, so a review backlog
  // never stalls new learning. Overflow stays due for the next session.
  REVIEW_SHARE_MAX: 0.5,
  // Sessions of at least this size with no due review get one refresher card
  // from a known concept, so known material is revisited now and then.
  REFRESHER_MIN_SESSION: 6,
  // Concepts behind a card (its Know first list, which includes every
  // option's prerequisites) that the learner has not met yet. An auto-session
  // only serves a card with at most this many; cards with more wait until the
  // learner has met those concepts, unless nothing else can fill the session.
  NEW_CONCEPTS_PER_CARD: 2
});

function _pathScore(score) {
  if (!score || typeof score !== 'object') return null;
  return {
    raw: Number.isFinite(score.raw) ? score.raw : 0.5,
    cards: Number.isFinite(score.cardsReviewed) ? score.cardsReviewed : 0,
    days: Array.isArray(score.daysSpanned) ? score.daysSpanned.length : 0
  };
}

function isPathTopicKnown(score) {
  const s = _pathScore(score);
  return !!s && s.raw >= LEARNING_PATH.KNOWN_SCORE
    && s.cards >= LEARNING_PATH.KNOWN_CARDS && s.days >= LEARNING_PATH.KNOWN_DAYS;
}

function isPrerequisiteUnderstood(score) {
  const s = _pathScore(score);
  if (!s) return false;
  return isPathTopicKnown(score)
    || (s.cards >= LEARNING_PATH.PREREQ_CARDS && s.raw >= LEARNING_PATH.PREREQ_SCORE);
}

/* Classify topics. `topics` is the graph (an array of topic ids),
   `prerequisitesFor(topic)` returns its prerequisite ids and `scoreFor(topic)`
   returns its topicScores entry or undefined when never practiced.
   Prerequisites outside the graph are ignored. Returns
   { [topic]: { state, missing: [prerequisites not yet understood] } }. */
function classifyLearningPath(topics = [], prerequisitesFor = () => [], scoreFor = () => undefined) {
  const graph = new Set(topics);
  const result = {};
  for (const topic of topics) {
    const score = scoreFor(topic);
    const missing = (prerequisitesFor(topic) || [])
      .filter(prerequisite => prerequisite !== topic && graph.has(prerequisite)
        && !isPrerequisiteUnderstood(scoreFor(prerequisite)));
    let state;
    if (_pathScore(score)) state = isPathTopicKnown(score) ? 'known' : 'learning';
    else state = missing.length ? 'later' : 'ready';
    result[topic] = { state, missing };
  }
  return result;
}

/* How many new concepts the next session may introduce. */
function newConceptQuota(struggling = false) {
  return struggling ? LEARNING_PATH.NEW_WHEN_STRUGGLING : LEARNING_PATH.NEW_PER_SESSION;
}

/* The most due reviews a session of `requested` cards may hold. */
function reviewSlotCap(requested) {
  const size = Math.max(0, Math.floor(Number(requested) || 0));
  if (size === 0) return 0;
  return Math.max(1, Math.floor(size * LEARNING_PATH.REVIEW_SHARE_MAX));
}

/* Whether a session should include one refresher from a known concept. */
function wantsRefresher(requested, dueCount, knownCount) {
  return dueCount === 0 && knownCount > 0 && requested >= LEARNING_PATH.REFRESHER_MIN_SESSION;
}

/* Split adaptively ranked items ({ topic, ... }, best first) into the path's
   serving groups:
   - introduce: the first `quota` ready concepts, foundations first;
   - learning: concepts in progress, in adaptive rank order;
   - ready: remaining ready concepts, foundations first;
   - known: known concepts, in adaptive rank order (stretch practice);
   - later: concepts whose foundations are missing, fewest missing first.
   `topoRank(topic)` orders foundations before the concepts that build on them. */
function groupByLearningPath(ranked = [], classification = {}, topoRank = () => 0, quota = LEARNING_PATH.NEW_PER_SESSION) {
  const byState = { learning: [], ready: [], known: [], later: [] };
  for (const item of ranked) {
    const state = classification[item.topic]?.state || 'ready';
    byState[state].push(item);
  }
  const byFoundation = (a, b) => topoRank(a.topic) - topoRank(b.topic);
  byState.ready.sort(byFoundation);
  byState.later.sort((a, b) =>
    (classification[a.topic]?.missing.length || 0) - (classification[b.topic]?.missing.length || 0)
    || byFoundation(a, b));
  const take = Math.max(0, Math.floor(quota));
  return {
    introduce: byState.ready.slice(0, take),
    learning: byState.learning,
    ready: byState.ready.slice(take),
    known: byState.known,
    later: byState.later
  };
}

/* Counts per state and the next concepts the path will introduce. */
function learningPathSummary(classification = {}, topoRank = () => 0, limit = 3) {
  const counts = { known: 0, learning: 0, ready: 0, later: 0 };
  const ready = [];
  for (const [topic, entry] of Object.entries(classification)) {
    counts[entry.state] = (counts[entry.state] || 0) + 1;
    if (entry.state === 'ready') ready.push(topic);
  }
  ready.sort((a, b) => topoRank(a) - topoRank(b));
  return { counts, upNext: ready.slice(0, limit) };
}

/* Concepts behind a card that the learner has not met. `concepts` is the
   card's aggregated Know first list (card-level prerequisiteTopics, which
   already holds every option's prerequisites); the card's own topic is never a
   gap. `isMet(concept)` decides whether one concept is met. */
function cardConceptGaps(card, isMet = () => false) {
  const concepts = Array.isArray(card?.prerequisiteTopics) ? card.prerequisiteTopics : [];
  return [...new Set(concepts)].filter(concept => concept && concept !== card.topic && !isMet(concept));
}

/* Whether an auto-session may serve a card with this many unmet concepts. */
function isCardWithinReach(gapCount) {
  return gapCount <= LEARNING_PATH.NEW_CONCEPTS_PER_CARD;
}
