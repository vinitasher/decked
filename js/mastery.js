/* Learning goals: take one concept, in any subject, from its dependencies to
   mastery.

   A goal holds a plan: concepts with prerequisites, each split into testable
   objectives. Evidence is kept per objective, because "knows the concept"
   means every objective, not a good average. State lives in profile.learning:

   - goals: the plans the learner is following.
   - concepts: { [conceptId]: { goalId, title, objectives, results } }. Keyed by
     concept, not by goal, so a concept learned for one goal counts in the next.
     goalId names the plan whose lesson and questions the results refer to.
   - tests: marked tests, oldest first: { at, goalId, right, total }. goalId is
     null for a test across every goal.

   Concept status:
   - mastered: every objective was recalled again after spaced gaps.
   - learned: every objective is passed; spaced review is under way.
   - learning: started, or an objective slipped in a review.
   - ready: not started, and every prerequisite is learned.
   - later: not started, and a prerequisite is missing.
   - known: already understood from Decked's own practice cards.

   Pure functions with no DOM access, so they can be tested in Node. Needs
   js/srs.js. */

const MASTERY = Object.freeze({
  // Correct answers in a row, on different questions, that pass an objective.
  PASS_STREAK: 2,
  // Correct answers given when a review was due that make it mastered.
  SPACED_RECALLS: 2,
  // SRS grade for a correct answer, and the stability (days) a passed check
  // starts from: material the learner already knew needs reviewing less often.
  GRADE: 0.67,
  MIN_STABILITY: 0.4,
  CHECK_STABILITY: 2,
  // Due reviews that warm up a session with new material, and the most in a
  // session that is only review.
  WARMUP_REVIEWS: 4,
  REVIEW_SESSION: 12,
  // A test: its most questions, the fewest learned skills or cards worth
  // testing, and how many of them and days since the last test at which Continue offers one.
  TEST_QUESTIONS: 10,
  // Questions per skill that only tests ask, once lessons and revision have
  // enough of their own.
  TEST_ONLY_QUESTIONS: 2,
  PRACTICE_QUESTIONS: 3,
  TEST_MIN: 2,
  TEST_OFFER_SKILLS: 8,
  TEST_OFFER_DAYS: 7,
  TESTS_KEPT: 30,
  // Reviews a day or more away come due this much earlier in the day, so that
  // someone who studies at the same hour finds them together, not one by one.
  EARLY_REVIEW_MS: 3 * 3600000,
  // Times one session repeats a missed objective before leaving it for later.
  MAX_RETRIES: 2,
  MAX_GOALS: 30
});

const _CONCEPT_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const _GOAL_ID = /^[\p{L}\p{N}\p{M}]+(?:-[\p{L}\p{N}\p{M}]+)*(?:~[23])?$/u;

function _isObject(value) {
  return value !== null && typeof value === 'object' && !Array.isArray(value);
}

function _count(value) {
  return Number.isFinite(value) && value > 0 ? Math.floor(value) : 0;
}

function _strings(value) {
  return Array.isArray(value) ? value.filter(item => typeof item === 'string' && item) : [];
}

/* ——— State ——— */

function _normalizeResult(value) {
  if (!_isObject(value) || !Number.isFinite(value.nextReviewAt)) return null;
  return {
    streak: _count(value.streak),
    spaced: _count(value.spaced),
    right: _count(value.right),
    wrong: _count(value.wrong),
    stability: Number.isFinite(value.stability) ? Math.max(0.1, value.stability) : 0.1,
    difficulty: Number.isFinite(value.difficulty) ? value.difficulty : 0.5,
    nextReviewAt: value.nextReviewAt,
    asked: _strings(value.asked).slice(-8)
  };
}

const OTHER_SUBJECTS = 'Other subjects';

/* The subject a plan is filed under. Software plans always share Decked's
   built-in subject; plans written before subjects existed have none. */
function planSubject(plan) {
  if (plan.domain === 'software-systems') return 'System design';
  const subject = typeof plan.subject === 'string' ? plan.subject.trim().slice(0, 40) : '';
  return subject || OTHER_SUBJECTS;
}

/* Goals by subject, in the order the learner last added to each. Spelling
   variants such as "biology" and "Biology" are one subject. */
function goalsBySubject(goals) {
  const groups = new Map();
  for (const goal of goals) {
    const subject = planSubject(goal);
    const key = subject.toLowerCase();
    if (!groups.has(key)) groups.set(key, { subject, goals: [] });
    groups.get(key).goals.push(goal);
  }
  return [...groups.values()];
}

/* Coerce a stored or freshly fetched plan, or return null when unusable. */
function normalizePlan(value) {
  if (!_isObject(value) || typeof value.id !== 'string' || !_GOAL_ID.test(value.id)
      || !Array.isArray(value.concepts)) return null;
  const concepts = value.concepts
    .filter(item => _isObject(item) && typeof item.id === 'string' && _CONCEPT_ID.test(item.id)
      && _strings(item.objectives).length)
    .map(item => ({
      id: item.id,
      title: String(item.title || item.id),
      summary: String(item.summary || ''),
      stage: ['foundation', 'core', 'advanced', 'target'].includes(item.stage) ? item.stage : 'core',
      prerequisites: _strings(item.prerequisites),
      objectives: _strings(item.objectives)
    }));
  if (!concepts.length) return null;
  const ids = new Set(concepts.map(item => item.id));
  concepts.forEach(item => {
    item.prerequisites = item.prerequisites.filter(id => id !== item.id && ids.has(id));
  });
  return {
    id: value.id,
    name: String(value.name || value.title || value.id),
    level: [2, 3].includes(value.level) ? value.level : 1,
    title: String(value.title || value.name || value.id),
    summary: String(value.summary || ''),
    domain: value.domain === 'software-systems' ? 'software-systems' : 'other',
    subject: typeof value.subject === 'string' ? value.subject.trim().slice(0, 40) : '',
    concepts
  };
}

function normalizeLearningState(value) {
  const state = { goals: [], concepts: {}, tests: [] };
  if (!_isObject(value)) return state;
  for (const item of Array.isArray(value.goals) ? value.goals : []) {
    const plan = normalizePlan(item);
    if (!plan || state.goals.some(goal => goal.id === plan.id)) continue;
    state.goals.push({
      ...plan,
      startedAt: Number.isFinite(item.startedAt) ? item.startedAt : 0,
      masteredAt: Number.isFinite(item.masteredAt) ? item.masteredAt : null
    });
  }
  state.goals = state.goals.slice(0, MASTERY.MAX_GOALS);
  for (const [id, entry] of Object.entries(_isObject(value.concepts) ? value.concepts : {})) {
    const objectives = _strings(entry?.objectives);
    if (!_CONCEPT_ID.test(id) || !objectives.length || !_GOAL_ID.test(String(entry.goalId))) continue;
    state.concepts[id] = {
      goalId: entry.goalId,
      title: String(entry.title || id),
      objectives,
      results: objectives.map((_, index) => _normalizeResult(entry.results?.[index]))
    };
  }
  state.tests = (Array.isArray(value.tests) ? value.tests : [])
    .filter(item => _isObject(item) && Number.isFinite(item.at) && _count(item.total) && _count(item.right) <= _count(item.total))
    .map(item => ({
      at: item.at,
      goalId: _GOAL_ID.test(String(item.goalId)) && item.goalId !== null ? String(item.goalId) : null,
      right: _count(item.right),
      total: _count(item.total)
    }))
    .slice(-MASTERY.TESTS_KEPT);
  return state;
}

/* Follow a plan. The newest goal comes first. Returns the goal, or null when
   the plan is unusable or the learner already follows the maximum. */
function addGoal(state, rawPlan, now = Date.now()) {
  const plan = normalizePlan(rawPlan);
  if (!plan) return null;
  const existing = state.goals.find(goal => goal.id === plan.id);
  if (existing) return existing;
  if (state.goals.length >= MASTERY.MAX_GOALS) return null;
  const goal = { ...plan, startedAt: now, masteredAt: null };
  state.goals.unshift(goal);
  return goal;
}

/* Stop following a goal. What was learned stays, for goals that share it. */
function removeGoal(state, goalId) {
  state.goals = state.goals.filter(goal => goal.id !== goalId);
}

/* Progress for a concept, created on first use. */
function ensureConcept(state, goal, conceptId) {
  if (Object.prototype.hasOwnProperty.call(state.concepts, conceptId)) return state.concepts[conceptId];
  const concept = goal.concepts.find(item => item.id === conceptId);
  if (!concept) return null;
  state.concepts[conceptId] = {
    goalId: goal.id,
    title: concept.title,
    objectives: [...concept.objectives],
    results: concept.objectives.map(() => null)
  };
  return state.concepts[conceptId];
}

/* ——— Status ——— */

function isObjectivePassed(result) {
  return Boolean(result) && result.streak >= MASTERY.PASS_STREAK;
}

function isObjectiveMastered(result) {
  return isObjectivePassed(result) && result.spaced >= MASTERY.SPACED_RECALLS;
}

/* Objectives of a concept that still have to be taught or firmed up. */
function pendingObjectives(entry) {
  return entry.results.map((_, index) => index).filter(index => !isObjectivePassed(entry.results[index]));
}

/* Concepts in teaching order: prerequisites first, otherwise plan order. */
function orderConcepts(concepts) {
  const ordered = [];
  const placed = new Set();
  let waiting = [...concepts];
  while (waiting.length) {
    const next = waiting.find(item => item.prerequisites.every(id => placed.has(id))) || waiting[0];
    ordered.push(next);
    placed.add(next.id);
    waiting = waiting.filter(item => item !== next);
  }
  return ordered;
}

/* Status of every concept in a goal, in teaching order. `isKnown(id)` says
   whether Decked's own practice already shows the learner understands a
   concept. It never applies to the target: that is what they came to learn. */
function classifyGoal(goal, state, isKnown = () => false) {
  const status = {};
  const ordered = orderConcepts(goal.concepts);
  for (const concept of ordered) {
    const entry = state.concepts[concept.id];
    if (entry) {
      if (entry.results.every(isObjectiveMastered)) status[concept.id] = 'mastered';
      else if (entry.results.every(isObjectivePassed)) status[concept.id] = 'learned';
      else status[concept.id] = 'learning';
    } else if (concept.stage !== 'target' && isKnown(concept.id)) {
      status[concept.id] = 'known';
    }
  }
  const understood = id => ['known', 'learned', 'mastered'].includes(status[id]);
  return ordered.map(concept => {
    const missing = concept.prerequisites.filter(id => !understood(id));
    return {
      concept,
      entry: state.concepts[concept.id] || null,
      status: status[concept.id] || (missing.length ? 'later' : 'ready'),
      missing
    };
  });
}

/* Objective counts for a goal. Percent counts a passed objective as half and
   a mastered one as whole, so 100% means everything was recalled over time. */
function goalProgress(classified) {
  const total = { objectives: 0, passed: 0, mastered: 0, concepts: classified.length, learnedConcepts: 0 };
  for (const { concept, entry, status } of classified) {
    const count = entry ? entry.results.length : concept.objectives.length;
    total.objectives += count;
    if (status === 'known') {
      total.passed += count;
      total.mastered += count;
    } else if (entry) {
      total.passed += entry.results.filter(isObjectivePassed).length;
      total.mastered += entry.results.filter(isObjectiveMastered).length;
    }
    if (['known', 'learned', 'mastered'].includes(status)) total.learnedConcepts++;
  }
  total.percent = total.objectives
    ? Math.floor(100 * (total.passed + total.mastered) / (2 * total.objectives)) : 0;
  return total;
}

/* ——— Spaced repetition ——— */

/* Record one answer on one objective. `check` marks a test-out answer: the
   learner answered without a lesson, so one correct answer passes it. An early
   repeat never lengthens the schedule; only recall when due does. */
function recordObjectiveAnswer(entry, objective, { correct, questionId, check = false, now = Date.now() }) {
  const before = entry.results[objective];
  const result = before || {
    streak: 0, spaced: 0, right: 0, wrong: 0, stability: 0.1, difficulty: 0.5, nextReviewAt: now, asked: []
  };
  const due = !before || result.nextReviewAt <= now;
  if (questionId) result.asked = [...result.asked.filter(id => id !== questionId), questionId].slice(-8);
  if (correct) {
    const recalled = isObjectivePassed(result) && due;
    result.right++;
    result.streak++;
    if (recalled) result.spaced++;
    if (check) result.streak = Math.max(result.streak, MASTERY.PASS_STREAK);
    if (due || check) {
      const next = SRS.nextState(MASTERY.GRADE, result.stability, result.difficulty);
      result.stability = Math.max(check ? MASTERY.CHECK_STABILITY : MASTERY.MIN_STABILITY, next.stability);
      result.difficulty = next.difficulty;
      const wait = SRS.nextInterval(MASTERY.GRADE, result.stability, result.difficulty) * 86400000;
      result.nextReviewAt = now + (wait >= 86400000 ? wait - MASTERY.EARLY_REVIEW_MS : wait);
    }
  } else {
    result.wrong++;
    result.streak = 0;
    result.spaced = 0;
    const next = SRS.nextState(0, result.stability, result.difficulty);
    result.stability = next.stability;
    result.difficulty = next.difficulty;
    result.nextReviewAt = now + SRS.nextInterval(0, result.stability, result.difficulty) * 86400000;
  }
  entry.results[objective] = result;
  return result;
}

/* Passed objectives whose review has arrived, most overdue for their
   stability first. Only concepts in a followed goal are reviewed. */
function dueObjectives(state, goals = state.goals, now = Date.now()) {
  const due = [];
  const ids = new Set(goals.flatMap(goal => goal.concepts.map(concept => concept.id)));
  for (const id of ids) {
    const entry = state.concepts[id];
    if (!entry) continue;
    entry.results.forEach((result, objective) => {
      if (!isObjectivePassed(result) || result.nextReviewAt > now) return;
      due.push({ conceptId: id, objective, risk: (now - result.nextReviewAt) / 86400000 / result.stability });
    });
  }
  return due.sort((a, b) => b.risk - a.risk);
}

/* ——— Tests ——— */

/* Every learned skill in the followed goals, due or not, counting a concept
   that several goals share once. */
function testableObjectives(state, goals = state.goals) {
  const ids = new Set(goals.flatMap(goal => goal.concepts.map(concept => concept.id)));
  return [...ids].flatMap(conceptId => (state.concepts[conceptId]?.results || [])
    .map((result, objective) => ({ conceptId, objective, passed: isObjectivePassed(result) }))
    .filter(item => item.passed)
    .map(({ objective }) => ({ source: 'lesson', conceptId, objective })));
}

/* A random test from everything testable. The sources (lessons, system design
   cards, own cards) take turns, so that a big one cannot crowd out the others.
   Each source covers as many concepts as it can: one question from each before
   a second from any. */
function buildTest(items, count = MASTERY.TEST_QUESTIONS, rng = Math.random) {
  const inTurns = (list, keyOf) => {
    const seen = new Map();
    return list
      .map(item => {
        const turn = (seen.get(keyOf(item)) || 0) + 1;
        seen.set(keyOf(item), turn);
        return { item, turn };
      })
      .sort((a, b) => a.turn - b.turn)
      .map(({ item }) => item);
  };
  const shuffled = items
    .map(item => ({ item, order: rng() })).sort((a, b) => a.order - b.order).map(({ item }) => item);
  const varied = inTurns(shuffled, item => `${item.source}:${item.conceptId}`);
  return inTurns(varied, item => item.source).slice(0, count);
}

/* Keep a marked test. Returns the previous one with the same scope, or null. */
function recordTest(state, { goalId = null, right, total, now = Date.now() }) {
  const previous = state.tests.filter(item => item.goalId === goalId).pop() || null;
  state.tests = [...state.tests, { at: now, goalId, right, total }].slice(-MASTERY.TESTS_KEPT);
  return previous;
}

/* Whether enough was learned, and enough time has passed, to offer a test.
   `skills` is how many learned skills and cards a test could ask about. */
function isTestDue(state, skills, now = Date.now()) {
  const last = state.tests[state.tests.length - 1];
  return skills >= MASTERY.TEST_OFFER_SKILLS
    && (!last || now - last.at >= MASTERY.TEST_OFFER_DAYS * 86400000);
}

/* When the next review of a goal arrives, or null. */
function nextReviewTime(goal, state) {
  const times = goal.concepts.flatMap(concept => (state.concepts[concept.id]?.results || [])
    .filter(isObjectivePassed).map(result => result.nextReviewAt));
  return times.length ? Math.min(...times) : null;
}

/* What to do next for a goal: firm up a concept in progress before opening a
   new one, warmed up by the reviews most at risk.
   { type: 'learn', conceptId, reviews } | { type: 'review', reviews }
   | { type: 'wait', until } | { type: 'locked', conceptId } | { type: 'done' }
   `canOpen` says whether this learner can open a concept's lesson; 'locked'
   means that only lessons they cannot open are left. */
function nextStep(goal, state, isKnown, now = Date.now(), canOpen = () => true) {
  const classified = classifyGoal(goal, state, isKnown);
  const due = dueObjectives(state, [goal], now);
  const ready = classified.filter(item => item.status === 'ready');
  const next = classified.find(item => item.status === 'learning')
    || ready.find(item => canOpen(item.concept.id));
  if (next) {
    return {
      type: 'learn',
      conceptId: next.concept.id,
      reviews: due.filter(item => item.conceptId !== next.concept.id).slice(0, MASTERY.WARMUP_REVIEWS)
    };
  }
  if (classified.every(item => ['mastered', 'known'].includes(item.status)) && !due.length) return { type: 'done' };
  if (due.length) return { type: 'review', reviews: due.slice(0, MASTERY.REVIEW_SESSION) };
  if (ready.length) return { type: 'locked', conceptId: ready[0].concept.id };
  return { type: 'wait', until: nextReviewTime(goal, state) };
}

/* ——— Sessions ——— */

/* The steps that teach a concept: each pending objective is explained and
   tried at once, then every one is tested again in a mixed recap. An objective
   answered correctly once only needs its recap. */
function lessonSteps(entry, conceptId) {
  const steps = [];
  const pending = pendingObjectives(entry);
  for (const objective of pending) {
    if ((entry.results[objective]?.streak || 0) > 0) continue;
    steps.push({ type: 'teach', conceptId, objective });
    steps.push({ type: 'question', conceptId, objective, mode: 'learn' });
  }
  for (const objective of pending) steps.push({ type: 'question', conceptId, objective, mode: 'recap' });
  return steps;
}

/* Pick the question for an objective that was asked least recently. The last ones
   are kept for tests, so that a score shows understanding and not a remembered
   answer. A skill without spare questions is tested with the others. */
function pickQuestion(lesson, objective, asked = [], forTest = false) {
  const all = lesson.questions.filter(question => question.objective === objective);
  const kept = Math.max(0, Math.min(MASTERY.TEST_ONLY_QUESTIONS, all.length - MASTERY.PRACTICE_QUESTIONS));
  const practice = all.length - kept;
  const questions = forTest && kept ? all.slice(practice) : all.slice(0, forTest ? all.length : practice);
  return [...questions].sort((a, b) => asked.indexOf(a.id) - asked.indexOf(b.id))[0] || null;
}
