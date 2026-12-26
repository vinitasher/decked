import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import test from 'node:test';

import { validateLesson, validatePlan } from '../functions/shared/learn.js';
import { rawLesson, rawPlan } from './helpers/learn-content.mjs';

const read = path => readFile(new URL(path, import.meta.url), 'utf8');
const sources = await Promise.all(['cards', 'srs', 'game', 'learning-path', 'mastery', 'app', 'learn']
  .map(name => read(`../js/${name}.js`)));
const plan = validatePlan(rawPlan(), { id: 'photosynthesis', name: 'photosynthesis' });

function createApp({ planResponse = [200, plan] } = {}) {
  const elements = new Map();
  const element = id => {
    if (!elements.has(id)) {
      const classes = new Set();
      elements.set(id, {
        id, textContent: '', innerHTML: '', value: '', style: {}, focus() {},
        classList: { add: v => classes.add(v), remove: v => classes.delete(v), contains: v => classes.has(v), toggle() {} }
      });
    }
    return elements.get(id);
  };
  const store = new Map();
  const context = vm.createContext({
    window: { location: { hostname: 'example.com', hash: '' }, confirm: () => true },
    document: { addEventListener() {}, getElementById: element, querySelector: () => null, querySelectorAll: () => [] },
    localStorage: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) },
    URLSearchParams, console, setTimeout: () => 0, clearTimeout() {}, WIKI: {}, SEED_CARDS: undefined,
    fetch: async url => {
      const { pathname, searchParams } = new URL(url, 'https://example.com');
      let [status, body] = [503, {}];
      if (pathname === '/api/learn/plan') [status, body] = planResponse;
      if (pathname === '/api/learn/lesson') {
        const concept = plan.concepts.find(item => item.id === searchParams.get('concept'));
        [status, body] = [200, validateLesson(rawLesson(concept), concept)];
      }
      return { ok: status === 200, status, json: async () => JSON.parse(JSON.stringify(body)) };
    }
  });
  delete context.SEED_CARDS;
  vm.runInContext(`${sources.join('\n')}\nglobalThis.APP = APP;`, context);
  const app = context.APP;
  app.profile = app._emptyProfile('dev:test');
  app.renderDeckStats = () => {};
  const setPlan = name => vm.runInContext(`currentPlan = '${name}'; currentPlanKnown = true;`, context);
  return { app, element, store, setPlan };
}

/* Answer until the session ends; `answer(step, n)` returns whether to be right. */
function play(app, answer = () => true) {
  const seen = [];
  for (let n = 0; n < 60; n++) {
    const session = app._learnSession;
    const step = session.steps[session.index];
    if (!step) return seen;
    if (step.type === 'question') {
      const right = answer(step, seen.length);
      app.answerLearnQuestion(right ? step.question.correct : -1);
      seen.push([step.mode, step.question.id]);
    } else seen.push(['teach', step.objective]);
    app.nextLearnStep();
  }
  throw new Error('session never ends');
}

test('naming a concept opens its path, foundations first', async () => {
  const { app, element } = createApp();
  await app.startGoal('photosynthesis');
  const html = element('learn-content').innerHTML;
  assert.ok(html.indexOf('Light as energy') < html.indexOf('The light reactions'));
  assert.match(html, /Learn first: Light as energy, Inside the chloroplast/);
  assert.equal(app.profile.learning.goals[0].id, 'photosynthesis');
});

test('a lesson teaches each skill, then recaps; answers count for the streak but not for rank', async () => {
  const { app, element } = createApp();
  await app.startGoal('photosynthesis');
  await app.continueLearnGoal('photosynthesis');
  assert.deepEqual(play(app).map(item => item[0]), ['teach', 'learn', 'teach', 'learn', 'recap', 'recap']);
  assert.match(element('learn-session-content').innerHTML, /You learned: Light as energy/);
  assert.match(element('learn-session-content').innerHTML, /Learn Inside the chloroplast/);
  assert.equal(app.profile.streaks.current, 1);
  assert.equal(app._freeQuestionsUsed(), 4);
  assert.equal(app.profile.totalAnswered, 0);
});

test('a missed skill comes back with another question, but not forever', async () => {
  const { app, element } = createApp();
  await app.startGoal('photosynthesis');
  await app.continueLearnGoal('photosynthesis');
  const once = play(app, (step, n) => n !== 1).filter(([, id]) => String(id).startsWith('0-'));
  assert.deepEqual(once, [['learn', '0-0'], ['recap', '0-1'], ['retry', '0-2']]);
  assert.match(element('learn-session-content').innerHTML, /You learned/);
  await app.continueLearnGoal('photosynthesis');
  assert.equal(play(app, () => false).filter(([mode]) => mode === 'retry').length, 4);
  assert.match(element('learn-session-content').innerHTML, /Still to firm up/);
});

test('a failed quick check teaches only what was missed', async () => {
  const { app, element } = createApp();
  await app.startGoal('photosynthesis');
  await app.startLearnCheck('photosynthesis', 'light-energy');
  play(app, step => step.objective === 0);
  assert.match(element('learn-session-content').innerHTML, /Teach me the 1 I missed/);
  await app.startLearnConcept('photosynthesis', 'light-energy');
  assert.deepEqual(play(app).filter(([mode]) => mode === 'teach'), [['teach', 1]]);
});

test('Pro is asked for only when a path must be written, and nothing is added', async () => {
  const { app, element } = createApp({ planResponse: [403, { code: 'pro_required' }] });
  await app.startGoal('inflation');
  assert.match(element('learn-content').innerHTML, /writing it needs Pro/);
  assert.doesNotMatch(element('learn-content').innerHTML, /Try again/, 'trying again cannot help');
  assert.equal(app._learning().goals.length, 0);
});

test('text from a plan is escaped', async () => {
  const hostile = JSON.parse(JSON.stringify(plan));
  hostile.concepts[0].title = '<img src=x onerror=alert(1)>';
  const { app, element } = createApp({ planResponse: [200, hostile] });
  await app.startGoal('photosynthesis');
  assert.doesNotMatch(element('learn-content').innerHTML, /<img/);
});

test('software paths count drill topics the learner understands as known', async () => {
  const software = JSON.parse(JSON.stringify(plan).replaceAll('light-energy', 'caching'));
  for (const [domain, expected] of [['software-systems', 'known'], ['other', 'ready']]) {
    const { app } = createApp({ planResponse: [200, { ...software, domain }] });
    app.profile.topicScores.caching = { raw: 0.9, cardsReviewed: 5, daysSpanned: [] };
    const goal = await app.startGoal('photosynthesis');
    assert.equal(app._learnStep(goal).conceptId, domain === 'other' ? 'caching' : 'chloroplast-structure', expected);
  }
});

test('without Pro, a path only leads to lessons that exist', async () => {
  const { app, element, setPlan } = createApp({ planResponse: [200, { ...plan, written: ['light-energy'] }] });
  setPlan('free');
  const goal = await app.startGoal('photosynthesis');
  await app._loadWrittenLessons(goal);
  app.showLearnGoal('photosynthesis');
  assert.match(element('learn-content').innerHTML, /1 of 4 lessons are written and free/);
  assert.equal(app._learnStep(goal).conceptId, 'light-energy');
  await app.continueLearnGoal('photosynthesis');
  play(app);
  assert.equal(app._learnStep(goal).type, 'locked');
  assert.match(element('learn-session-content').innerHTML, /finished every lesson written so far/);
  assert.doesNotMatch(app._nextUp().label, /chloroplast/, 'Continue moves on to something that opens');
  setPlan('pro');
  assert.equal(app._learnStep(goal).conceptId, 'chloroplast-structure');
});

test('a saved lesson from before answers were checked is loaded again', async () => {
  const { app, store } = createApp();
  const key = 'sdf_lesson_photosynthesis:light-energy';
  const old = { concept: 'light-energy', questions: [], title: 'old copy' };
  store.set(key, JSON.stringify(old));
  assert.notEqual((await app._loadLesson('photosynthesis', 'light-energy')).title, 'old copy');
  store.set(key, JSON.stringify({ ...old, checked: true }));
  app._lessonRequests.clear();
  assert.equal((await app._loadLesson('photosynthesis', 'light-energy')).title, 'old copy');
});
