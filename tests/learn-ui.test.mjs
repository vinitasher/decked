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
    // Achievement messages on stdout can corrupt the test runner's own stream.
    console: { ...console, log() {} },
    window: { location: { hostname: 'example.com', hash: '' }, confirm: () => true },
    document: { addEventListener() {}, getElementById: element, querySelector: () => null, querySelectorAll: () => [] },
    localStorage: { getItem: k => store.get(k) ?? null, setItem: (k, v) => store.set(k, String(v)), removeItem: k => store.delete(k) },
    URLSearchParams, setTimeout: () => 0, clearTimeout() {}, WIKI: {}, SEED_CARDS: undefined,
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
  const session = new Map();
  context.sessionStorage = { getItem: k => session.get(k) ?? null, setItem: (k, v) => session.set(k, String(v)), removeItem: k => session.delete(k) };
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

test('a saved lesson from before answers and explanations were checked is loaded again', async () => {
  const { app, store } = createApp();
  const key = 'sdf_lesson_photosynthesis:light-energy';
  const old = { concept: 'light-energy', questions: [], title: 'old copy' };
  store.set(key, JSON.stringify(old));
  assert.notEqual((await app._loadLesson('photosynthesis', 'light-energy')).title, 'old copy');
  store.set(key, JSON.stringify({ ...old, checked: true }));
  app._lessonRequests.clear();
  assert.notEqual((await app._loadLesson('photosynthesis', 'light-energy')).title, 'old copy');
  store.set(key, JSON.stringify({ ...old, checked: true, explained: true }));
  app._lessonRequests.clear();
  assert.equal((await app._loadLesson('photosynthesis', 'light-energy')).title, 'old copy');
});

test('a reload in the middle of a lesson goes on with that lesson', async () => {
  const { app } = createApp();
  await app.startGoal('photosynthesis');
  await app.continueLearnGoal('photosynthesis');
  app.nextLearnStep();
  const step = app._learnSession.steps[1];
  app.answerLearnQuestion(step.question.correct);
  app._learnSession = null;
  app.resumeLearnSession();
  await new Promise(resolve => setImmediate(resolve));
  assert.equal(app._learnSession.conceptId, 'light-energy');
  assert.deepEqual([...app._learnSession.steps].map(item => item.type), ['teach', 'question', 'question', 'question'],
    'the skill already answered needs only its recap');
  app.leaveLearnSession();
  app.resumeLearnSession();
  assert.equal(app._learnSession, null, 'a lesson the learner left stays closed');
});

test('reaching the daily limit explains itself instead of closing the lesson', async () => {
  const { app, element, setPlan } = createApp();
  setPlan('free');
  await app.startGoal('photosynthesis');
  await app.continueLearnGoal('photosynthesis');
  app.nextLearnStep();
  app._freeQuestionsUsed = () => 100;
  app.answerLearnQuestion(0);
  assert.match(element('learn-session-content').innerHTML, /all 100 free questions for today/);
  assert.equal(app._learnSession.answers.length, 0);
  await app.startLearnConcept('photosynthesis', 'light-energy');
  assert.match(element('learn-session-content').innerHTML, /all 100 free questions for today/);
});

test('a revision ends with what slipped and what is next', async () => {
  const { app, element } = createApp();
  await app.startGoal('photosynthesis');
  await app.continueLearnGoal('photosynthesis');
  play(app);
  for (const result of app._learning().concepts['light-energy'].results) result.nextReviewAt = 0;
  await app.startLearnReview();
  play(app, (_, n) => n !== 0);
  const html = element('learn-session-content').innerHTML;
  assert.match(html, /Worth another look/);
  assert.match(html, /onclick="APP\.play\(\)"/);
});

test('a revision fetches fresh questions for the next one', async () => {
  const { app, store } = createApp();
  await app.startGoal('photosynthesis');
  await app.continueLearnGoal('photosynthesis');
  play(app);
  const asked = [];
  const fetchLesson = app._learnFetch;
  app._learnFetch = async function (path, params) {
    const lesson = await fetchLesson.call(this, path, params);
    if (params.more) { asked.push(params.concept); return { ...lesson, checked: true, extended: true }; }
    return lesson;
  };
  for (let round = 0; round < 2; round++) {
    for (const result of app._learning().concepts['light-energy'].results) result.nextReviewAt = 0;
    await app.startLearnReview();
    await new Promise(resolve => setImmediate(resolve));
    play(app);
  }
  assert.deepEqual(asked, ['light-energy'], 'asked for once');
  assert.equal(JSON.parse(store.get('sdf_lesson_photosynthesis:light-energy')).extended, true);
});

async function learnTwoConcepts(app) {
  await app.startGoal('photosynthesis');
  for (let n = 0; n < 2; n++) { await app.continueLearnGoal('photosynthesis'); play(app); }
}

test('a test covers what was learned, says nothing until the end, then marks every answer', async () => {
  const { app, element, store } = createApp();
  await learnTwoConcepts(app);
  await app.startLearnTest();
  const session = app._learnSession;
  const { answered } = app._learnTotals();
  assert.equal(session.steps.length, app._learnTotals().learned * 2);
  const missed = session.steps[0].conceptId;
  const html = () => element('learn-session-content').innerHTML;
  app.nextLearnStep();
  assert.equal(session.index, 0, 'a question cannot be skipped by accident');
  for (const [index, step] of session.steps.entries()) {
    app.answerLearnQuestion(-1);
    if (index) app.answerLearnQuestion(step.question.correct); // an answer can be changed
    assert.doesNotMatch(html(), /learn-feedback|correct"|explanation/);
    assert.equal(app._learnTotals().answered, answered, 'nothing is marked during the test');
    app.nextLearnStep();
  }
  assert.match(html(), /You scored 75%/);
  assert.match(html(), /Right answer: /);
  assert.match(html(), /Firm up /);
  assert.equal(app._learnTotals().answered, answered + 4);
  assert.equal(app._learnStep(app._learnGoal('photosynthesis')).conceptId, missed, 'the missed skill goes back into its lesson');
  assert.deepEqual({ ...app._learning().tests[0], at: 0 }, { at: 0, goalId: null, right: 3, total: 4 });
  assert.equal(JSON.parse(store.get('sdf_sessions'))[0].title, 'Test');

  await app.startLearnTest();
  play(app);
  assert.match(html(), /You scored 100%.*last time 75%/s);
});

test('an unfinished test is not marked, and the daily limit shortens a test', async () => {
  const { app } = createApp();
  await learnTwoConcepts(app);
  const { answered } = app._learnTotals();
  await app.startLearnTest('photosynthesis');
  app.answerLearnQuestion(-1);
  app.leaveLearnSession();
  assert.equal(app._learnTotals().answered, answered);
  assert.equal(app._learning().tests.length, 0);
  app._freeQuestionsRemaining = () => 3;
  await app.startLearnTest('photosynthesis');
  assert.equal(app._learnSession.steps.length, 3);
});

test('the home screen offers learning, revision and a test, each when there is something to do', async () => {
  const { app, element } = createApp();
  app.renderLearnHome();
  assert.equal(element('gym-learn-btn').textContent, 'Pick a concept');
  assert.equal(element('gym-revise-btn').disabled, true);
  assert.equal(element('gym-test-btn').disabled, true);
  await learnTwoConcepts(app);
  app.renderLearnHome();
  assert.match(element('gym-revise-note').textContent, /Nothing is due. The next idea comes back in/);
  assert.match(element('gym-test-note').textContent, /^4 questions on what you have learned/);
  Object.values(app._learning().concepts)[0].results[0].nextReviewAt = 1;
  app.renderLearnHome();
  assert.match(element('gym-revise-note').textContent, /^1 idea due now/);
  await app.openGymStation('revise');
  assert.equal(app._learnSession.mode, 'review');
  const content = element('learn-session-content');
  assert.match(content.innerHTML, /learn-recall/);
  assert.doesNotMatch(content.innerHTML, /learn-option/);
  app._saveRecall('My reasoning');
  app._showChoices();
  assert.match(content.innerHTML, /My reasoning/);
  assert.match(content.innerHTML, /learn-option/);
  await app.openGymStation('test');
  assert.equal(app._learnSession.mode, 'test');
});

const ownCard = (n, topic = 'spanish') => ({
  id: `custom-${n}`, topic, difficulty: 1, diagram: false, scenario: `What does word ${n} mean?`,
  options: ['A', 'B'].map(id => ({ id, label: `${id} meaning ${n}` })), correct: 'B', explanation: `Because ${n}`
});
const DAY = 86400000;

/* Two own cards nobody practiced, and two system design cards: one due now and
   one not due yet. Returns the system design cards. */
function addCards(app, store) {
  store.set('sdf_custom_cards', JSON.stringify([ownCard(1), ownCard(2)]));
  app._loadCustomCards();
  const [due, early] = app._bundledPracticeCards().filter(card => card.nodes);
  for (const [card, nextReviewAt] of [[due, Date.now() - DAY], [early, Date.now() + DAY]]) {
    app._recordCardAnswer(card, true, { grade: 0.67 });
    app.profile.cardHistory[card.id].nextReviewAt = nextReviewAt;
  }
  return { due, early };
}

test('a test draws on lessons, system design cards and own cards; a goal’s test only on the goal', async () => {
  const { app, element, store } = createApp();
  await learnTwoConcepts(app);
  addCards(app, store);
  await app.startLearnTest();
  assert.deepEqual([...app._testItems().map(item => item.source)].sort(),
    ['lesson', 'lesson', 'lesson', 'lesson', 'own', 'own', 'system-design', 'system-design']);
  assert.equal(app._learnSession.steps.length, 8);
  for (const step of app._learnSession.steps) {
    assert.doesNotMatch(element('learn-session-content').innerHTML, /Know first|spanish|Because/, 'no topic, hint or explanation');
    app.answerLearnQuestion(step.question.correct);
    app.nextLearnStep();
  }
  assert.match(element('learn-session-content').innerHTML, /You scored 100%/);
  await app.startLearnTest('photosynthesis');
  assert.ok(app._learnSession.steps.every(step => !step.card));
});

test('a card answered right in a test counts as recalled only when it was due; a miss comes back', async () => {
  const { app, element, store } = createApp();
  const { due, early } = addCards(app, store);
  const before = JSON.parse(JSON.stringify(app.profile));
  await app.startLearnTest();
  play(app, step => step.card.id !== 'custom-1');
  const { cardHistory, topicScores, totalAnswered } = app.profile;
  assert.ok(cardHistory[due.id].nextReviewAt > Date.now());
  assert.equal(cardHistory[early.id].nextReviewAt, before.cardHistory[early.id].nextReviewAt);
  assert.equal(cardHistory[early.id].timesCorrect, 2);
  assert.ok(topicScores[due.topic].raw > before.topicScores[due.topic].raw);
  assert.equal(topicScores[early.topic].raw, before.topicScores[early.topic].raw);
  assert.equal(totalAnswered, before.totalAnswered + 2, 'own cards stay out of rank');
  assert.equal(topicScores.spanish, undefined);
  assert.ok(cardHistory['custom-1'].nextReviewAt < Date.now() + DAY / 2);
  assert.deepEqual([...app._game().rematches.map(item => item.cardId)], ['custom-1']);

  const html = element('learn-session-content').innerHTML;
  assert.match(html, /You scored 75%/);
  assert.match(html, /goes back into your revision/);
  assert.match(html, /spanish: 1 of 2/);
  assert.match(html, new RegExp(`${due.correct}\\. `), 'letters, which the explanation refers to');
  assert.equal(app._testItems().some(item => item.card.id === 'custom-1'), false, 'a missed card is revised before it is tested again');
  let practiced;
  app._startPreparedSession = cards => { practiced = cards; };
  assert.equal(app.practiceMissedCards(), true);
  assert.deepEqual([...practiced.map(card => card.id)], ['custom-1']);
  app._freeQuestionsRemaining = () => 0;
  assert.equal(app.practiceMissedCards(), false);
  assert.match(element('learn-session-content').innerHTML, /free questions for today/);
});

test('someone with only cards is offered a test, and text they wrote is escaped', async () => {
  const { app, element, store } = createApp();
  store.set('sdf_custom_cards', JSON.stringify(Array.from({ length: 8 }, (_, n) => ownCard(n, '<img src=x>'))));
  app._loadCustomCards();
  app.renderLearnHome();
  assert.match(element('gym-test-note').textContent, /^8 questions/);
  assert.match(app._nextUp().label, /^Test yourself/);
  await app.play();
  play(app, () => false);
  assert.doesNotMatch(element('learn-session-content').innerHTML, /<img/);
  assert.doesNotMatch(app._nextUp().label, /^Test yourself/);
});
