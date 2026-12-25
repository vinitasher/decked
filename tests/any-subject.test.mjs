/* Decked behaves the same whatever the learner studies: the next step, quests,
   totals and own cards do not assume system design. */
import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import test from 'node:test';

import { buildPlanPrompt, validateLesson, validatePlan } from '../functions/shared/learn.js';
import { rawLesson, rawPlan } from './helpers/learn-content.mjs';

const read = path => readFile(new URL(path, import.meta.url), 'utf8');
const sources = await Promise.all(['cards', 'srs', 'game', 'learning-path', 'mastery', 'app', 'learn']
  .map(name => read(`../js/${name}.js`)));
const [html, manifest] = await Promise.all([read('../index.html'), read('../manifest.json')]);
const plan = validatePlan({ ...rawPlan(), subject: 'Biology' }, { id: 'photosynthesis', name: 'photosynthesis' });

function createApp(store = new Map()) {
  const elements = new Map();
  const element = id => {
    if (!elements.has(id)) {
      const classes = new Set();
      elements.set(id, {
        id, textContent: '', innerHTML: '', value: '', style: {}, focus() { this.focused = true; },
        appendChild() {}, setAttribute() {}, querySelectorAll: () => [],
        classList: { add: v => classes.add(v), remove: v => classes.delete(v), contains: v => classes.has(v), toggle() {} }
      });
    }
    return elements.get(id);
  };
  const context = vm.createContext({
    window: { location: { hostname: 'example.com', hash: '' }, confirm: () => true },
    document: {
      addEventListener() {}, getElementById: element, querySelector: () => null, querySelectorAll: () => [],
      createElement: () => element(`new-${Math.random()}`)
    },
    localStorage: {
      getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k),
      key: i => [...store.keys()][i] ?? null, get length() { return store.size; }
    },
    URLSearchParams, console, setTimeout: () => 0, clearTimeout() {}, setInterval: () => 0, clearInterval() {}, WIKI: {},
    fetch: async url => {
      const { pathname, searchParams } = new URL(url, 'https://example.com');
      const concept = plan.concepts.find(item => item.id === searchParams.get('concept'));
      const body = pathname === '/api/learn/plan' ? plan
        : pathname === '/api/learn/lesson' ? validateLesson(rawLesson(concept), concept) : null;
      return { ok: Boolean(body), status: body ? 200 : 503, json: async () => JSON.parse(JSON.stringify(body || {})) };
    }
  });
  vm.runInContext(`${sources.join('\n')}\nObject.assign(globalThis, { APP, SEED_CARDS, isObjectivePassed });`, context);
  const app = context.APP;
  app.profile = app._emptyProfile('dev:test');
  app.renderDeckStats = () => {};
  return { app, element, context, store };
}

async function learnFirstConcept(app) {
  await app.startGoal('photosynthesis');
  await app.continueLearnGoal('photosynthesis');
  for (let n = 0; n < 40 && app._learnSession.steps[app._learnSession.index]; n++) {
    const step = app._learnSession.steps[app._learnSession.index];
    if (step.type === 'question') app.answerLearnQuestion(step.question.correct);
    app.nextLearnStep();
  }
}

const makeDue = app => {
  for (const { results } of Object.values(app._learning().concepts)) results.forEach(result => { if (result) result.nextReviewAt = 1; });
};
const practiceSystemDesign = app => {
  app.profile.topicScores.caching = { raw: 0.4, cardsReviewed: 1, daysSpanned: ['2020-01-01'] };
};

test('Continue asks a new learner what to learn, then follows their goal', async () => {
  const { app, element } = createApp();
  assert.equal(app._nextUp().label, 'Pick something to learn');
  app.play();
  assert.equal(element('learn-input').focused, true);
  await app.startGoal('photosynthesis');
  assert.equal(app._nextUp().label, 'Learn Light as energy for Photosynthesis');
  await app.play();
  assert.equal(app._learnSession.conceptId, 'light-energy');
});

test('Continue puts revision first, and a card backlog cannot hold a goal back', async () => {
  const { app } = createApp();
  await learnFirstConcept(app);
  makeDue(app);
  assert.equal(app._nextUp().label, 'Revise 2 ideas from your goals');
  app._learning().concepts['light-energy'].results.forEach(result => { result.nextReviewAt = Date.now() + 1e9; });
  practiceSystemDesign(app);
  app._dueReviewCount = () => 40;
  assert.equal(app._nextUp().label, 'Revise 40 practice cards');
  app.profile.topicScores.caching.daysSpanned.push(new Date().toISOString().slice(0, 10));
  assert.match(app._nextUp().label, /^Learn Inside the chloroplast/);
});

test('system design practice stays the next step for a learner without goals', () => {
  const { app } = createApp();
  practiceSystemDesign(app);
  app._dailyQuests = () => ({ items: [{ id: 'finish-session', done: false }] });
  assert.equal(app._nextUp().label, 'Practice system design');
});

test('quests only ask for what the learner is studying', async () => {
  const { app, context } = createApp();
  const pool = () => new Set(Array.from({ length: 60 }, (_, day) =>
    vm.runInContext('dailyQuestIds', context)(`day-${day}`, 'seed', app._questNeeds())).flat());
  assert.deepEqual([...pool()].sort(), ['combo-3', 'correct-5', 'finish-session']);
  await app.startGoal('photosynthesis');
  assert.deepEqual([...pool()].sort(), ['combo-3', 'correct-5', 'finish-session', 'learn-concept']);
  practiceSystemDesign(app);
  assert.equal(pool().size, 7);
});

test('a lesson counts for quests, achievements, history and totals, but not for rank', async () => {
  const { app, store } = createApp();
  const events = [];
  const quest = app._gameQuest;
  app._gameQuest = function (type, ...rest) { events.push(type); return quest.call(this, type, ...rest); };
  await learnFirstConcept(app);
  for (const type of ['combo3', 'conceptLearned', 'session']) assert.equal(events.filter(item => item === type).length, 1, type);
  assert.ok(app.profile.achievements.includes('first-card'));
  assert.ok(app.profile.achievements.includes('quick-learner'));
  assert.equal(JSON.parse(store.get('sdf_sessions'))[0].title, 'Light as energy (Photosynthesis)');
  assert.deepEqual({ ...app._learnTotals() }, { answered: 4, correct: 4, learned: 1, mastered: 0, due: 0 });
  assert.equal(app.profile.totalAnswered, 0);
});

test('goals are grouped by subject, and older plans without one still show', async () => {
  const { app, element, context } = createApp();
  await app.startGoal('photosynthesis');
  const state = app._learning();
  state.goals.push(
    { ...state.goals[0], id: 'cells', subject: 'biology' },
    { ...state.goals[0], id: 'old', subject: '' },
    { ...state.goals[0], id: 'sharding', domain: 'software-systems', subject: 'Computing' }
  );
  const groups = vm.runInContext('goalsBySubject', context)(state.goals);
  assert.deepEqual(Array.from(groups, group => [group.subject, group.goals.length].join()),
    ['Biology,2', 'Other subjects,1', 'System design,1']);
  app.renderLearnHome();
  assert.match(element('learn-goals').innerHTML, /<h3>Biology<\/h3>/);
  app.renderLearnStats();
  assert.match(element('learn-stats').innerHTML, /Other subjects/);
});

test('a plan names its subject, and a missing one is not an error', () => {
  assert.equal(plan.subject, 'Biology');
  assert.equal(validatePlan(rawPlan(), { id: 'photosynthesis', name: 'photosynthesis' }).subject, '');
  assert.match(buildPlanPrompt('photosynthesis'), /- subject: /);
});

test('a card on any subject can be written, survives a reload, and is reviewed without touching rank', () => {
  const store = new Map();
  const { app, element } = createApp(store);
  const fields = { topic: 'Biología celular', scenario: 'Where is ATP made?', answer: 'Mitochondria', wrong1: 'Nucleus', explanation: 'It holds the respiratory chain.' };
  for (const [name, value] of Object.entries(fields)) element(`create-${name}`).value = value;
  app.saveCreatedCard();
  const stored = JSON.parse(store.get('sdf_custom_cards'))[0];
  assert.equal(stored.topic, 'biología-celular');
  assert.equal(stored.options.find(option => option.id === stored.correct).label, 'Mitochondria');

  const { app: reloaded } = createApp(store);
  reloaded._loadCustomCards();
  assert.equal(reloaded._myCards().length, 1);
  assert.ok(reloaded._existingPracticeCards().every(card => card.id !== stored.id), 'own cards stay out of system design sessions');
  reloaded.showCard = reloaded.showScreen = reloaded._startTimer = () => {};
  assert.equal(reloaded.startMyCards(), true);
  reloaded.currentCard = reloaded.sessionCards[0];
  reloaded._selectedId = stored.correct;
  reloaded._cardCorrect = true;
  reloaded.prefetchNext = async () => {};
  reloaded.rateConfidence(3);
  const record = reloaded.profile.cardHistory[stored.id];
  assert.equal(record.timesReviewed, 1);
  assert.equal(record.card.diagram, false);
  assert.ok(reloaded._resolveCardContent(stored.id));
  assert.equal(reloaded.profile.totalAnswered, 0);
  assert.deepEqual(Object.keys(reloaded.profile.topicScores), []);
  assert.equal(reloaded._answeredTotal(), 1);
});

test('the letter of the right answer varies between own cards', () => {
  const { app, element, context } = createApp();
  const letters = new Set();
  for (const random of [0, 0.3, 0.6, 0.9]) {
    vm.runInContext(`Math.random = () => ${random}`, context);
    for (const [name, value] of Object.entries({ topic: 't', scenario: 'q?', answer: 'yes', wrong1: 'a', wrong2: 'b', wrong3: 'c', explanation: 'e' })) {
      element(`create-${name}`).value = value;
    }
    app.saveCreatedCard();
    letters.add(context.SEED_CARDS[0].correct);
  }
  assert.deepEqual([...letters], ['A', 'B', 'C', 'D']);
});

test('the app introduces itself as a platform for any subject', () => {
  assert.equal(JSON.parse(manifest).name, 'Decked');
  for (const source of [html, manifest]) assert.doesNotMatch(source, /System Design Flashcards|SysDesign|interview/i);
  assert.match(html, /<title>Decked — Learn Any Concept<\/title>/);
  // Learning goals come before the built-in subject.
  assert.ok(html.indexOf('id="learn-home"') < html.indexOf('id="system-design-home"'));
});
