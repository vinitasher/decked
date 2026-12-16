import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import test from 'node:test';

const cardsSource = await readFile(new URL('../js/cards.js', import.meta.url), 'utf8');
const freeCardsSource = await readFile(new URL('../js/free-cards.js', import.meta.url), 'utf8');
const srsSource = await readFile(new URL('../js/srs.js', import.meta.url), 'utf8');
const learningPathSource = await readFile(new URL('../js/learning-path.js', import.meta.url), 'utf8');
const appSource = await readFile(new URL('../js/app.js', import.meta.url), 'utf8');
const indexHtml = await readFile(new URL('../index.html', import.meta.url), 'utf8');
const serviceWorker = await readFile(new URL('../sw.js', import.meta.url), 'utf8');

function createContext(plan = 'pro') {
  const elements = new Map();
  const element = id => {
    if (!elements.has(id)) {
      elements.set(id, {
        id, textContent: '', innerHTML: '', style: {}, classList: { add() {}, remove() {}, contains() { return false; } },
        setAttribute() {}, appendChild() {}, querySelectorAll() { return []; }
      });
    }
    return elements.get(id);
  };
  const context = {
    window: { location: { hostname: 'example.com' }, confirm() { return false; } },
    URLSearchParams,
    document: {
      addEventListener() {},
      getElementById: element,
      querySelector() { return null; },
      querySelectorAll() { return []; }
    },
    localStorage: {
      values: new Map(),
      get length() { return this.values.size; },
      key(index) { return [...this.values.keys()][index] ?? null; },
      getItem(key) { return this.values.get(key) ?? null; },
      setItem(key, value) { this.values.set(key, value); },
      removeItem(key) { this.values.delete(key); }
    },
    fetch() { throw new Error('network should not be called'); },
    console,
    setTimeout() {},
    clearTimeout() {}
  };
  vm.createContext(context);
  vm.runInContext(`${cardsSource}
${freeCardsSource}
${srsSource}
${learningPathSource}
${appSource}
globalThis.TOPIC_CATALOG = TOPIC_CATALOG;
globalThis.LEARNING_PATH = LEARNING_PATH;
globalThis.classifyLearningPath = classifyLearningPath;
globalThis.groupByLearningPath = groupByLearningPath;
globalThis.reviewSlotCap = reviewSlotCap;
globalThis.wantsRefresher = wantsRefresher;
globalThis.learningPathSummary = learningPathSummary;
globalThis.cardConceptGaps = cardConceptGaps;
globalThis.isCardWithinReach = isCardWithinReach;
globalThis.normalizeProfileDataForTest = normalizeProfileData;
globalThis.appForTest = APP; currentPlan = '${plan}';
Math.random = () => 0;`, context);
  return context;
}

const context = createContext();

function freshApp(ctx = context) {
  const app = Object.create(ctx.appForTest);
  app.profile = ctx.normalizeProfileDataForTest({
    userId: 'tester', topicScores: {}, cardHistory: {},
    streaks: { current: 0, best: 0, lastDate: null },
    totalSessions: 0, totalAnswered: 0, totalCorrect: 0,
    _topicCardSeen: {}, seenScenarioFingerprints: []
  });
  app.sessionCards = [];
  app._cardCache = {};
  app.saveProfile = () => {};
  return app;
}

const known = { raw: 0.9, cardsReviewed: 4, daysSpanned: ['2026-12-01', '2026-12-02'] };
const solid = { raw: 0.65, cardsReviewed: 2, daysSpanned: ['2026-12-01'] };
const shaky = { raw: 0.3, cardsReviewed: 2, daysSpanned: ['2026-12-01'] };

function card(id, topic, difficulty, scenario = `Scenario ${id}`) {
  const flows = [{ from: 'Client', to: 'API', verb: 'requests', kind: 'sync' }];
  return {
    id, topic, difficulty, scenario, prerequisiteTopics: [], nodes: ['Client', 'API'], flows,
    options: [{ id: 'A', label: 'Option A', prerequisiteTopics: [], flows }], correct: 'A', explanation: 'Why'
  };
}

function generator() {
  let calls = 0;
  return async (topic, difficulty) => {
    calls++;
    return card(`gen-${calls}`, topic, difficulty, `Generated ${topic} ${difficulty} ${calls}`);
  };
}

test('classification places concepts as known, learning, ready or later', () => {
  const graph = { a: [], b: ['a'], c: ['b'], d: ['a', 'x'] };
  const scores = { a: known, b: shaky };
  const result = context.classifyLearningPath(['a', 'b', 'c', 'd'], topic => graph[topic], topic => scores[topic]);
  assert.equal(result.a.state, 'known');
  assert.equal(result.b.state, 'learning');
  assert.equal(result.c.state, 'later');
  assert.deepEqual([...result.c.missing], ['b']);
  // Prerequisites outside the graph are ignored.
  assert.equal(result.d.state, 'ready');
});

test('a prerequisite is understood once practiced on two cards at 60% mastery', () => {
  const graph = { a: [], b: ['a'] };
  const ready = context.classifyLearningPath(['a', 'b'], t => graph[t], t => ({ a: solid })[t]);
  assert.equal(ready.b.state, 'ready');
  const oneCard = context.classifyLearningPath(['a', 'b'], t => graph[t], t => ({ a: { raw: 0.9, cardsReviewed: 1 } })[t]);
  assert.equal(oneCard.b.state, 'later');
});

test('review slots are capped at half a session and refreshers need known concepts', () => {
  assert.equal(context.reviewSlotCap(8), 4);
  assert.equal(context.reviewSlotCap(15), 7);
  assert.equal(context.reviewSlotCap(1), 1);
  assert.equal(context.reviewSlotCap(0), 0);
  assert.equal(context.wantsRefresher(8, 0, 1), true);
  assert.equal(context.wantsRefresher(8, 2, 1), false);
  assert.equal(context.wantsRefresher(8, 0, 0), false);
  assert.equal(context.wantsRefresher(4, 0, 3), false);
});

test('a new learner is introduced to foundations, never to concepts that build on them', () => {
  const app = freshApp();
  const plan = app._buildSessionPlan(8);
  const roots = Object.keys(context.TOPIC_CATALOG).filter(topic => !context.TOPIC_CATALOG[topic].prerequisites.length);
  assert.deepEqual([...plan.slice(0, roots.length).map(item => item.topic)].sort(), [...roots].sort());
  assert.equal(plan[0].role, 'new');
  assert.ok(plan.every(item => item.difficulty === 1));
});

test('understanding a prerequisite makes its dependents the next new concepts', () => {
  const app = freshApp();
  for (const topic of ['api-design', 'dns', 'client-server', 'ip-address']) app.profile.topicScores[topic] = { ...known };
  const plan = app._buildSessionPlan(8);
  const newTopics = plan.filter(item => item.role === 'new').map(item => item.topic);
  assert.ok(newTopics.length >= 2);
  for (const topic of newTopics) {
    const missing = context.TOPIC_CATALOG[topic].prerequisites.filter(pre => !app.profile.topicScores[pre]);
    assert.equal(missing.length, 0, `${topic} was introduced before its foundations`);
  }
  // consensus needs databases and storage, which are not started yet.
  assert.equal(plan.some(item => item.topic === 'consensus' && item.role === 'new'), false);
});

test('concepts in progress come right after at most two new concepts', () => {
  const app = freshApp();
  app.profile.topicScores['api-design'] = { ...known };
  app.profile.topicScores.dns = { ...shaky };
  app.profile.topicScores['client-server'] = { ...shaky };
  const plan = app._buildSessionPlan(8);
  assert.deepEqual([...plan.slice(0, 2).map(item => item.role)], ['new', 'new']);
  assert.deepEqual([...plan.slice(2, 4).map(item => item.topic)].sort(), ['client-server', 'dns']);
  assert.equal(plan[2].role, 'learning');
});

test('struggling on a concept in progress halves the new concepts', () => {
  const app = freshApp();
  app.profile.topicScores['api-design'] = { ...known };
  app.profile.topicScores.dns = { ...shaky };
  app.profile.topicAccuracy = { dns: [{ correct: false }, { correct: false }, { correct: true }] };
  const plan = app._buildSessionPlan(8);
  assert.equal(plan[0].role, 'new');
  assert.equal(plan[1].topic, 'dns');
});

test('sessions tag new-concept cards and the counter says why each card is there', async () => {
  const app = freshApp();
  app.fetchCard = generator();
  const { cards } = await app._generateSessionCards(8);
  assert.ok(cards.some(item => item.pathRole === 'new'));
  assert.equal(app._sessionCardTag({ pathRole: 'new' }), ' · new concept');
  assert.equal(app._sessionCardTag({ review: true }), ' · review');
  assert.equal(app._sessionCardTag({ review: true, refresher: true }), ' · refresher');
  assert.equal(app._sessionCardTag({ retry: true, review: true }), ' · retry');
  assert.equal(app._sessionCardTag({}), '');
});

test('with nothing due, a session revisits one known concept as a refresher', async () => {
  const app = freshApp();
  app.profile.topicScores['api-design'] = { ...known };
  app.profile.topicScores.dns = { ...shaky };
  const now = Date.now();
  app.profile.cardHistory['old-api'] = {
    stability: 2, difficulty: 0.5, interval: 10, nextReviewAt: now + 5 * 86400000,
    timesReviewed: 3, timesCorrect: 3, confidenceSum: 9, lastConfidence: 3, card: card('old-api', 'api-design', 2)
  };
  app.profile.cardHistory['old-dns'] = {
    stability: 2, difficulty: 0.5, interval: 10, nextReviewAt: now + 5 * 86400000,
    timesReviewed: 1, timesCorrect: 0, confidenceSum: 1, lastConfidence: 1, card: card('old-dns', 'dns', 1)
  };
  app.fetchCard = generator();
  const { cards } = await app._generateSessionCards(8);
  assert.equal(cards.length, 8);
  assert.equal(cards[0].id, 'old-api');
  assert.equal(cards[0].refresher, true);
  assert.equal(cards.filter(item => item.review).length, 1, 'learning concepts are not refreshers');

  const short = await app._generateSessionCards(4);
  assert.equal(short.cards.some(item => item.refresher), false);
});

test('a due review replaces the refresher', async () => {
  const app = freshApp();
  app.profile.topicScores['api-design'] = { ...known };
  app.profile.cardHistory['due-api'] = {
    stability: 2, difficulty: 0.5, interval: 3, nextReviewAt: Date.now() - 1000,
    timesReviewed: 3, timesCorrect: 3, confidenceSum: 9, lastConfidence: 3, card: card('due-api', 'api-design', 2)
  };
  app.fetchCard = generator();
  const { cards } = await app._generateSessionCards(8);
  assert.equal(cards[0].id, 'due-api');
  assert.equal(cards.some(item => item.refresher), false);
});

test('free sessions follow the path with existing cards', async () => {
  const ctx = createContext('free');
  const app = freshApp(ctx);
  app.fetchCard = async () => assert.fail('free sessions must not generate');
  const { cards } = await app._generateSessionCards(8);
  assert.equal(cards.length, 8);
  const catalog = ctx.TOPIC_CATALOG;
  const first = cards[0];
  assert.deepEqual([...(catalog[first.topic]?.prerequisites || [])], [], 'a new free learner starts with a foundation');
  const perTopic = {};
  for (const item of cards) perTopic[item.topic] = (perTopic[item.topic] || 0) + 1;
  assert.ok(Object.values(perTopic).every(count => count <= 2), 'no concept repeats more than twice before others');
});

test('the Play home summarizes the path and names the next new concepts', () => {
  const app = freshApp();
  app.profile.topicScores['api-design'] = { ...known };
  app.profile.topicScores.dns = { ...shaky };
  const text = app.learningPathSummaryText();
  assert.match(text, /^Your path: 1\/\d+ known · 1 learning\. Next new: /);
  assert.match(text, /Client-Server/);
});

test('the learning path module ships with the app and the offline cache', () => {
  assert.match(indexHtml, /<script src="js\/learning-path\.js"><\/script>[\s\S]*<script src="js\/app\.js"><\/script>/);
  assert.match(indexHtml, /id="game-path-summary"/);
  assert.match(serviceWorker, /'\/js\/learning-path\.js'/);
});

function prereqCard(id, topic, concepts, scenario = `Scenario ${id}`) {
  return { ...card(id, topic, 1, scenario), prerequisiteTopics: concepts };
}

test('card gaps list the unmet concepts behind every option, never the card topic', () => {
  const gaps = context.cardConceptGaps(
    { topic: 'caching', prerequisiteTopics: ['caching', 'ttl-expiry', 'stale-reads', 'ttl-expiry'] },
    concept => concept === 'stale-reads'
  );
  assert.deepEqual([...gaps], ['ttl-expiry']);
  assert.equal(context.isCardWithinReach(2), true);
  assert.equal(context.isCardWithinReach(3), false);
});

test('concepts are met by reading them, by understood catalog topics, or by answered cards', () => {
  const app = freshApp();
  app.profile.topicScores['api-design'] = { ...solid };
  app.profile.game = { readTopics: ['ttl-expiry'] };
  app.profile.cardHistory.seen = {
    stability: 1, difficulty: 0.5, interval: 1, nextReviewAt: Date.now() + 86400000,
    timesReviewed: 1, timesCorrect: 1, confidenceSum: 3, lastConfidence: 3,
    card: prereqCard('seen', 'caching', ['stale-reads'])
  };
  const isMet = app._conceptMetPredicate();
  assert.equal(isMet('api-design'), true);
  assert.equal(isMet('ttl-expiry'), true);
  assert.equal(isMet('stale-reads'), true);
  assert.equal(isMet('caching'), true);
  assert.equal(isMet('in-memory-storage'), false);
  assert.equal(isMet('dns'), false);
});

test('a card that would introduce several unmet concepts is held back while others can fill the session', async () => {
  const app = freshApp();
  let calls = 0;
  app.fetchCard = async (topic, difficulty) => {
    calls++;
    if (calls === 1) {
      return prereqCard('too-far', topic, ['ttl-expiry', 'stale-reads', 'in-memory-storage', 'data-durability'], 'Feed caching');
    }
    return card(`gen-${calls}`, topic, difficulty, `Generated ${calls}`);
  };
  const { cards } = await app._generateSessionCards(8);
  assert.equal(cards.length, 8);
  assert.equal(cards.some(item => item.id === 'too-far'), false);
});

test('a held-back card still fills a session that cannot be completed otherwise', async () => {
  const app = freshApp();
  let calls = 0;
  app.fetchCard = async topic => {
    calls++;
    return prereqCard(`far-${calls}`, topic, ['a-one', 'a-two', `a-${calls}`], `Far scenario ${calls}`);
  };
  const { cards } = await app._generateSessionCards(4);
  assert.equal(cards.length, 4);
});

test('free sessions serve cards within reach before cards with several new concepts', () => {
  const app = freshApp();
  const ordered = app._orderPoolByLearningPath([
    prereqCard('far', 'api-design', ['ttl-expiry', 'stale-reads', 'in-memory-storage']),
    prereqCard('near', 'api-design', ['ttl-expiry'])
  ]);
  assert.deepEqual([...ordered.map(item => item.id)], ['near', 'far']);
});

test('the card marks which Know first concepts are new to the learner', () => {
  const app = freshApp();
  app.profile.game = { readTopics: ['ttl-expiry'] };
  app._wikiLink = topic => topic;
  app.sessionCards = [prereqCard('show', 'caching', ['ttl-expiry', 'stale-reads'])];
  app.sessionIndex = 0;
  app._canPractice = () => true;
  app._recordDisplayedScenario = () => {};
  app._optionRng = () => 0;
  try { app.showCard(); } catch { /* later DOM steps are not needed */ }
  const html = context.document.getElementById('card-prerequisites').innerHTML;
  assert.match(html, /Know first: [^<]*ttl-expiry/);
  assert.match(html, /New to you: [^<]*stale-reads/);
  assert.doesNotMatch(html, /New to you: [^<]*ttl-expiry/);
});
