import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import test from 'node:test';

import { validatePlan } from '../functions/shared/learn.js';
import { rawPlan } from './helpers/learn-content.mjs';

const read = path => readFile(new URL(path, import.meta.url), 'utf8');
const context = vm.createContext({});
vm.runInContext(`${await read('../js/srs.js')}\n${await read('../js/mastery.js')}
globalThis.m = { isObjectiveMastered, MASTERY, normalizeLearningState, addGoal, removeGoal, ensureConcept, classifyGoal, goalProgress,
  recordObjectiveAnswer, dueObjectives, nextStep, lessonSteps, pickQuestion, pendingObjectives,
  testableObjectives, buildTest, recordTest, isTestDue };`, context);
const { m } = context;
const plain = value => JSON.parse(JSON.stringify(value));

const DAY = 86400000;
const T0 = Date.UTC(2026, 11, 25);
const plan = validatePlan(rawPlan(), { id: 'photosynthesis', name: 'photosynthesis' });

function start() {
  const state = m.normalizeLearningState(null);
  return { state, goal: m.addGoal(state, plan, T0) };
}
function learn(state, goal, id, now = T0) {
  const entry = m.ensureConcept(state, goal, id);
  entry.results.forEach((_, objective) => {
    m.recordObjectiveAnswer(entry, objective, { correct: true, questionId: String(now), now });
    m.recordObjectiveAnswer(entry, objective, { correct: true, questionId: String(now), now });
  });
  return entry;
}
const statuses = (goal, state, known) => Object.fromEntries(
  m.classifyGoal(goal, state, known).map(item => [item.concept.id, item.status]));

test('the path opens concepts only after what they depend on is learned', () => {
  const { state, goal } = start();
  assert.deepEqual(statuses(goal, state), {
    'light-energy': 'ready', 'chloroplast-structure': 'ready', 'light-reactions': 'later', 'photosynthesis-overview': 'later'
  });
  learn(state, goal, 'light-energy');
  assert.equal(statuses(goal, state)['light-reactions'], 'later');
  learn(state, goal, 'chloroplast-structure');
  assert.equal(statuses(goal, state)['light-reactions'], 'ready');
  assert.equal(m.nextStep(goal, state, undefined, T0).conceptId, 'light-reactions');
});

test('known concepts are skipped, except the one the learner came for', () => {
  const { state, goal } = start();
  const result = statuses(goal, state, () => true);
  assert.equal(result['light-reactions'], 'known');
  assert.equal(result['photosynthesis-overview'], 'ready');
});

test('an objective passes after two right answers in a row, and one wrong answer reopens it', () => {
  const { state, goal } = start();
  const entry = m.ensureConcept(state, goal, 'light-energy');
  m.recordObjectiveAnswer(entry, 0, { correct: true, now: T0 });
  assert.deepEqual(plain(m.pendingObjectives(entry)), [0, 1]);
  m.recordObjectiveAnswer(entry, 0, { correct: true, now: T0 });
  assert.deepEqual(plain(m.pendingObjectives(entry)), [1]);
  m.recordObjectiveAnswer(entry, 0, { correct: false, now: T0 + DAY });
  assert.deepEqual(plain(m.pendingObjectives(entry)), [0, 1]);
  assert.equal(entry.results[0].nextReviewAt - (T0 + DAY), DAY / 4);
});

test('answering early never lengthens the schedule; recall when due does', () => {
  const { state, goal } = start();
  const entry = learn(state, goal, 'light-energy');
  const first = entry.results[0].nextReviewAt;
  m.recordObjectiveAnswer(entry, 0, { correct: true, now: T0 + 1000 });
  assert.equal(entry.results[0].nextReviewAt, first);
  assert.equal(entry.results[0].spaced, 0);
  m.recordObjectiveAnswer(entry, 0, { correct: true, now: first });
  assert.equal(entry.results[0].spaced, 1);
  assert.ok(entry.results[0].nextReviewAt - first > first - T0, 'gaps grow');
});

test('a goal is done only when every objective was recalled after spaced gaps', () => {
  const { state, goal } = start();
  let now = T0;
  goal.concepts.forEach(concept => learn(state, goal, concept.id, now));
  assert.equal(m.goalProgress(m.classifyGoal(goal, state)).percent, 50);
  assert.equal(m.nextStep(goal, state, undefined, now).type, 'wait');
  let sessions = 0;
  for (; m.nextStep(goal, state, undefined, now).type !== 'done'; sessions++) {
    assert.ok(sessions < 10);
    const step = m.nextStep(goal, state, undefined, now);
    if (step.type === 'wait') { now = step.until; continue; }
    assert.equal(step.type, 'review');
    for (const { conceptId, objective } of step.reviews) {
      m.recordObjectiveAnswer(state.concepts[conceptId], objective, { correct: true, questionId: String(now), now });
    }
  }
  assert.equal(m.goalProgress(m.classifyGoal(goal, state)).percent, 100);
  assert.ok(now - T0 > DAY, 'mastery takes more than one day');
  // Mastered material still comes back for revision, and forgetting reopens it.
  now += 30 * DAY;
  const review = m.nextStep(goal, state, undefined, now);
  assert.equal(review.type, 'review');
  const { conceptId, objective } = review.reviews[0];
  m.recordObjectiveAnswer(state.concepts[conceptId], objective, { correct: false, now });
  assert.equal(m.nextStep(goal, state, undefined, now).conceptId, conceptId);
});

test('new material is warmed up by a few due reviews, most at risk first', () => {
  const { state, goal } = start();
  learn(state, goal, 'light-energy', T0 - 3 * DAY);
  learn(state, goal, 'chloroplast-structure', T0 - 9 * DAY);
  const step = m.nextStep(goal, state, undefined, T0);
  assert.equal(step.type, 'learn');
  assert.equal(step.conceptId, 'light-reactions');
  assert.equal(step.reviews.length, 4);
  assert.equal(step.reviews[0].conceptId, 'chloroplast-structure');
});

test('a passed quick check counts at once and is reviewed later than a new lesson', () => {
  const { state, goal } = start();
  const entry = m.ensureConcept(state, goal, 'light-energy');
  m.recordObjectiveAnswer(entry, 0, { correct: true, check: true, now: T0 });
  m.recordObjectiveAnswer(entry, 1, { correct: false, check: true, now: T0 });
  assert.deepEqual(plain(m.pendingObjectives(entry)), [1]);
  assert.ok(entry.results[0].nextReviewAt > T0 + 2 * DAY);
  assert.deepEqual(plain(m.lessonSteps(entry, 'light-energy')).map(step => [step.type, step.objective, step.mode]),
    [['teach', 1, undefined], ['question', 1, 'learn'], ['question', 1, 'recap']]);
});

test('questions rotate, least recently asked first', () => {
  const lesson = { questions: ['0-0', '0-1', '0-2', '1-0'].map(id => ({ id, objective: Number(id[0]) })) };
  assert.equal(m.pickQuestion(lesson, 0, []).id, '0-0');
  assert.equal(m.pickQuestion(lesson, 0, ['0-0', '0-1']).id, '0-2');
  assert.equal(m.pickQuestion(lesson, 0, ['0-1', '0-2', '0-0']).id, '0-1');
});

test('a concept learned for one goal counts in the next and outlives the first', () => {
  const { state, goal } = start();
  learn(state, goal, 'light-energy');
  const other = m.addGoal(state, { ...plan, id: 'solar-cells', title: 'Solar cells' }, T0);
  m.removeGoal(state, goal.id);
  assert.equal(statuses(other, state)['light-energy'], 'learned');
  assert.equal(state.concepts['light-energy'].goalId, 'photosynthesis');
  assert.equal(m.dueObjectives(state, state.goals, T0 + 9 * DAY).length, 2);
});

test('stored state survives a round trip and corrupt state is dropped', () => {
  const { state, goal } = start();
  learn(state, goal, 'light-energy');
  m.ensureConcept(state, goal, 'light-reactions');
  assert.deepEqual(plain(m.normalizeLearningState(plain(state))), plain(state));
  const bad = m.normalizeLearningState({
    goals: [{ id: "x');alert(1", concepts: plan.concepts }, { id: 'ok', concepts: [] }, null],
    concepts: { "a'b": state.concepts['light-energy'], good: { goalId: 'g', objectives: ['x'], results: 'no' } }
  });
  assert.deepEqual(plain(bad), { goals: [], tests: [], concepts: { good: { goalId: 'g', title: 'good', objectives: ['x'], results: [null] } } });
});

test('someone who studies at the same hour finds yesterday’s reviews due', () => {
  const { state, goal } = start();
  const entry = m.ensureConcept(state, goal, plan.concepts[0].id);
  // Just over a day away: due a little early rather than an hour too late.
  entry.results[0] = { streak: 2, spaced: 0, right: 2, wrong: 0, stability: 0.44, difficulty: 0.5, nextReviewAt: T0, asked: [] };
  m.recordObjectiveAnswer(entry, 0, { correct: true, now: T0 });
  assert.ok(entry.results[0].nextReviewAt < T0 + DAY);
  assert.ok(entry.results[0].nextReviewAt > T0 + DAY - m.MASTERY.EARLY_REVIEW_MS - 1);
});

test('a test asks one skill from every learned concept before a second from any', () => {
  const { state, goal } = start();
  assert.equal(m.buildTest(m.testableObjectives(state)).length, 0);
  learn(state, goal, 'light-energy');
  learn(state, goal, 'chloroplast-structure');
  m.ensureConcept(state, goal, 'light-reactions');
  for (const random of [0, 0.4, 0.9]) {
    const picked = m.buildTest(m.testableObjectives(state, [goal]), 3, () => random);
    assert.equal(picked.length, 3);
    assert.equal(new Set(picked.slice(0, 2).map(item => item.conceptId)).size, 2);
    assert.ok(picked.every(item => item.conceptId !== 'light-reactions'), 'only learned skills are tested');
  }
});

test('lessons, system design cards and own cards take turns in a test', () => {
  const pool = (source, count) => Array.from({ length: count }, (_, n) => ({ source, conceptId: `${source}-${n % 5}` }));
  const picked = m.buildTest([...pool('system-design', 90), ...pool('lesson', 9), ...pool('own', 2)], 10);
  const count = source => picked.filter(item => item.source === source).length;
  assert.deepEqual([count('system-design'), count('lesson'), count('own')], [4, 4, 2]);
  assert.equal(new Set(picked.filter(item => item.source === 'lesson').map(item => item.conceptId)).size, 4);
});

test('marked tests are kept, compared by scope, and offered weekly', () => {
  const { state, goal } = start();
  goal.concepts.forEach(concept => learn(state, goal, concept.id));
  const enough = m.MASTERY.TEST_OFFER_SKILLS;
  assert.equal(m.isTestDue(state, enough - 1, T0), false);
  assert.equal(m.isTestDue(state, enough, T0), true);
  assert.equal(m.recordTest(state, { right: 7, total: 10, now: T0 }), null);
  assert.equal(m.recordTest(state, { goalId: goal.id, right: 4, total: 4, now: T0 }), null);
  assert.equal(m.recordTest(state, { right: 9, total: 10, now: T0 }).right, 7);
  assert.equal(m.isTestDue(state, enough, T0 + 6 * DAY), false);
  assert.equal(m.isTestDue(state, enough, T0 + 7 * DAY), true);
  assert.deepEqual(plain(m.normalizeLearningState(plain(state))), plain(state));
  assert.deepEqual(plain(m.normalizeLearningState({ tests: [null, { at: 1, right: 3, total: 2 }, { at: 1, right: 0, total: 0 }] }).tests), []);
});

test('spaced repeats alone cannot earn mastery, even across a save', () => {
  const { state, goal } = start();
  const entry = m.ensureConcept(state, goal, 'light-energy');
  m.recordObjectiveAnswer(entry, 0, { correct: false, questionId: 'a', now: T0 });
  for (let i = 0; i < 4; i++) {
    m.recordObjectiveAnswer(entry, 0, { correct: true, questionId: 'a', now: entry.results[0].nextReviewAt });
  }
  const saved = m.normalizeLearningState(plain(state)).concepts['light-energy'];
  assert.equal(saved.results[0].spaced, 2);
  assert.equal(m.isObjectiveMastered(saved.results[0]), false);
  m.recordObjectiveAnswer(saved, 0, { correct: true, questionId: 'b', now: saved.results[0].nextReviewAt });
  assert.equal(m.isObjectiveMastered(saved.results[0]), true);
});
