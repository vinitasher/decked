import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import vm from 'node:vm';
import test from 'node:test';

import { onRequest as planRequest } from '../functions/api/learn/plan.js';
import { onRequest as lessonRequest } from '../functions/api/learn/lesson.js';
import {
  LIBRARY_CONCEPT_IDS, cleanConceptName, goalIdForName, validateLesson, validatePlan
} from '../functions/shared/learn.js';
import { STARTER_NAMES } from '../functions/shared/starter-library.js';
import { proContext } from './helpers/pro-context.mjs';
import { rawLesson, rawPlan } from './helpers/learn-content.mjs';

// Starter paths never reach the provider, so these tests use another name.
const meta = { id: 'leaf-energy', name: 'leaf energy' };

function kv(entries = {}) {
  const store = new Map(Object.entries(entries));
  return { store, get: async key => store.get(key) ?? null, put: async (key, value) => { store.set(key, value); } };
}

function call(handler, path, { cache = kv(), pro = true, method = 'GET' } = {}) {
  const context = {
    request: new Request(`https://example.com${path}`, { method }),
    env: { WIKI_CACHE: cache, CARD_CACHE: kv(), OPENCODE_API_KEY: 'key' }
  };
  const background = [];
  context.waitUntil = promise => { background.push(promise); };
  return Promise.resolve(pro ? proContext(context) : context).then(handler)
    .then(async response => { await Promise.all(background); return response; });
}

/* Replace the provider for one test; `replies` are message contents or HTTP codes. */
async function withProvider(replies, run) {
  const original = globalThis.fetch;
  const originalError = console.error;
  const calls = [];
  console.error = () => {};
  globalThis.fetch = async (url, init) => {
    calls.push({ url: String(url), headers: init.headers, body: JSON.parse(init.body) });
    const reply = replies[Math.min(calls.length - 1, replies.length - 1)];
    if (typeof reply === 'number') return new Response('{}', { status: reply });
    const content = typeof reply === 'string' ? reply : JSON.stringify(reply);
    return Response.json({ choices: [{ message: { content } }] });
  };
  try { return await run(calls); } finally { globalThis.fetch = original; console.error = originalError; }
}

/* A solver's answers: the key itself, except for the questions in `overrides`. */
const EXPLAINED = 'Worked out again from the question itself.';
const solved = (lesson, overrides = {}) => ({
  answers: lesson.questions.map(({ id, correct }) => ({ id, working: 'worked out', answer: overrides[id] ?? correct, explanation: EXPLAINED }))
});

test('concept names work in any subject and script without colliding', () => {
  assert.equal(cleanConceptName('  Bayes’   theorem '), 'Bayes’ theorem');
  assert.equal(goalIdForName(cleanConceptName('C++')), 'c-plus-plus');
  assert.equal(goalIdForName(cleanConceptName('C#')), 'c-sharp');
  assert.equal(goalIdForName(cleanConceptName('微积分')), '微积分');
  assert.equal(goalIdForName('Photosynthesis', 2), 'photosynthesis~2');
  assert.equal(cleanConceptName('"x"\n{ignore}<b>'), 'x ignore b');
  for (const bad of ['', '???', 'x'.repeat(81), null]) assert.equal(cleanConceptName(bad), '');
});

test('library ids match the drill topic catalog', async () => {
  const context = vm.createContext({});
  vm.runInContext(`${await readFile(new URL('../js/cards.js', import.meta.url), 'utf8')};globalThis.ids = Object.keys(TOPIC_CATALOG);`, context);
  assert.deepEqual([...LIBRARY_CONCEPT_IDS].sort(), [...context.ids].sort());
});

test('a plan is made safe: unknown prerequisites go, loose concepts lead to the target', () => {
  const raw = rawPlan();
  raw.concepts[2].prerequisites = ['light-energy', 'not-in-plan'];
  const plan = validatePlan(raw, meta);
  assert.deepEqual(plan.concepts[2].prerequisites, ['light-energy']);
  assert.deepEqual(plan.concepts[3].prerequisites, ['light-reactions', 'chloroplast-structure']);
});

test('plans that cannot be taught in order are rejected', () => {
  const broken = change => { const raw = rawPlan(); change(raw.concepts); return () => validatePlan(raw, meta); };
  assert.throws(broken(c => { c[0].prerequisites = ['light-reactions']; }), /cycle/);
  assert.throws(broken(c => { c[3].stage = 'core'; }), /one target/);
  assert.throws(broken(c => { c[0].prerequisites = ['photosynthesis-overview']; }), /depend on the target/);
  assert.throws(broken(c => { c[1].id = 'light-energy'; }), /concept id/);
  assert.throws(broken(c => { c[1].id = "x');alert(1"; }), /concept id/);
  assert.throws(broken(c => { c[1].objectives = ['Explain one thing']; }), /objectives/);
});

test('a lesson must teach and test every objective', () => {
  const concept = validatePlan(rawPlan(), meta).concepts[0];
  assert.equal(validateLesson(rawLesson(concept), concept).questions.length, 6);
  const noSection = rawLesson(concept);
  noSection.sections.pop();
  assert.throws(() => validateLesson(noSection, concept), /Missing section/);
  const badQuestions = rawLesson(concept);
  badQuestions.questions[3].correct = 4;
  badQuestions.questions[4].options[1] = 'right answer';
  assert.throws(() => validateLesson(badQuestions, concept), /objective 1/);
});

test('the answer a model gives is placed among the wrong ones, always in the same position', () => {
  const concept = validatePlan(rawPlan(), meta).concepts[0];
  const raw = rawLesson(concept);
  raw.questions = raw.questions.map(({ options, correct, ...rest }) => ({
    ...rest, working: 'solved first', answer: options[correct], wrong: options.filter((_, index) => index !== correct)
  }));
  const { questions } = validateLesson(raw, concept);
  assert.deepEqual(questions, validateLesson(raw, concept).questions);
  assert.equal(questions.length, 6);
  questions.forEach((question, index) => {
    assert.equal(question.options[question.correct], raw.questions[index].answer);
    assert.deepEqual(question.options.toSorted(), [raw.questions[index].answer, ...raw.questions[index].wrong].toSorted());
    assert.deepEqual(Object.keys(question).sort(), ['correct', 'explanation', 'id', 'objective', 'options', 'prompt']);
  });
  raw.questions[4].wrong.pop();
  raw.questions[5].wrong = 'not a list';
  assert.throws(() => validateLesson(raw, concept), /objective 1/);
});

test('a question with the same amount written twice is not used', () => {
  const concept = validatePlan(rawPlan(), meta).concepts[0];
  const raw = rawLesson(concept);
  raw.questions[0].options = ['$590', '$608', '$608.00', '$618'];
  raw.questions[1].options = ['0.5', '0.05', '5', '0.55'];
  assert.equal(validateLesson(raw, concept).questions.length, 5);
});

test('GET /api/learn/plan writes a plan once and then serves it free', async () => {
  const cache = kv();
  await withProvider([500, rawPlan()], async calls => {
    const response = await call(planRequest, '/api/learn/plan?name=Leaf%20energy', { cache });
    assert.equal(response.status, 200);
    assert.equal((await response.json()).id, 'leaf-energy');
    assert.equal(calls.length, 2);
    assert.match(calls[0].headers['x-opencode-session'], /^decked-/);
    assert.match(calls[0].body.messages[0].content, /"Leaf energy"/);
    const free = await call(planRequest, '/api/learn/plan?name=leaf%20energy', { cache, pro: false });
    assert.equal(free.status, 200);
    assert.equal(calls.length, 2);
  });
});

test('writing a new plan needs Pro, and failures are not cached', async () => {
  const cache = kv();
  await withProvider(['not json'], async calls => {
    const free = await call(planRequest, '/api/learn/plan?name=Inflation', { cache, pro: false });
    assert.equal(free.status, 403);
    assert.equal((await free.json()).code, 'pro_required');
    assert.equal(calls.length, 0);
    assert.equal((await call(planRequest, '/api/learn/plan?name=Inflation', { cache })).status, 503);
    assert.equal(cache.store.size, 0);
  });
  assert.equal((await call(planRequest, '/api/learn/plan?name=%3F')).status, 400);
  assert.equal((await call(planRequest, '/api/learn/plan?name=x&level=4')).status, 400);
  assert.equal((await call(planRequest, '/api/learn/plan?name=x', { method: 'POST' })).status, 405);
});

test('a deeper level continues from what the first one taught and repeats none of it', async () => {
  const first = validatePlan(rawPlan(), meta);
  const cache = kv({ 'learn:v1:plan:leaf-energy': JSON.stringify(first) });
  const deeper = rawPlan();
  deeper.concepts.forEach(concept => {
    concept.id = `${concept.id}-advanced`;
    concept.prerequisites = concept.prerequisites.map(id => `${id}-advanced`);
  });
  await withProvider([rawPlan(), deeper], async calls => {
    const response = await call(planRequest, '/api/learn/plan?name=leaf%20energy&level=2', { cache });
    assert.equal(response.status, 200);
    const plan = await response.json();
    assert.equal(plan.id, 'leaf-energy~2');
    assert.equal(calls.length, 2, 'the plan that repeated level 1 was rejected');
    assert.match(calls[0].body.messages[0].content, /Trace an electron from water to NADPH/);
  });
  assert.equal((await call(planRequest, '/api/learn/plan?name=other&level=2')).status, 409);
});

test('GET /api/learn/lesson only teaches concepts of a stored plan', async () => {
  const plan = validatePlan(rawPlan(), meta);
  const cache = kv({ 'learn:v1:plan:leaf-energy': JSON.stringify(plan) });
  const raw = rawLesson(plan.concepts[2]);
  await withProvider([raw, solved(validateLesson(raw, plan.concepts[2]))], async calls => {
    const path = '/api/learn/lesson?goal=leaf-energy&concept=light-reactions';
    assert.equal((await call(lessonRequest, path, { cache, pro: false })).status, 403);
    const response = await call(lessonRequest, path, { cache });
    assert.equal(response.status, 200);
    assert.equal((await response.json()).concept, 'light-reactions');
    assert.match(calls[0].body.messages[0].content, /already understands: Light as energy, Inside the chloroplast/);
    assert.equal((await call(lessonRequest, path, { cache, pro: false })).status, 200);
    assert.equal(calls.length, 2, 'written once and checked once');
    const missing = await call(lessonRequest, '/api/learn/lesson?goal=leaf-energy&concept=nope', { cache });
    assert.equal(missing.status, 404);
    assert.equal((await missing.json()).code, 'plan_missing');
    assert.equal((await call(lessonRequest, '/api/learn/lesson?goal=../x&concept=nope', { cache })).status, 400);
  });
});

test('a question whose answer key does not survive solving is dropped', async () => {
  const plan = validatePlan(rawPlan(), meta);
  const concept = plan.concepts[2];
  const stored = validateLesson(rawLesson(concept), concept);
  const cache = kv({ 'learn:v1:plan:leaf-energy': JSON.stringify(plan), 'learn:v1:lesson:leaf-energy:light-reactions': JSON.stringify(stored) });
  const path = '/api/learn/lesson?goal=leaf-energy&concept=light-reactions';
  const wrong = (stored.questions[1].correct + 1) % 4;
  await withProvider([solved(stored, { [stored.questions[1].id]: wrong })], async calls => {
    const lesson = await (await call(lessonRequest, path, { cache, pro: false })).json();
    assert.equal(lesson.checked, true);
    assert.deepEqual(lesson.questions.map(item => item.id), stored.questions.map(item => item.id).filter((_, index) => index !== 1));
    assert.ok(lesson.questions.every(item => item.explanation === EXPLAINED), 'learners get the explanation that was worked out');
    const prompt = calls[0].body.messages[0].content;
    assert.doesNotMatch(prompt, /"correct"|"explanation"/, 'the solver must not see the key');
    await call(lessonRequest, path, { cache, pro: false });
    assert.equal(calls.length, 1, 'a stored lesson is checked once');
  });
});

test('a stored lesson is withheld when its check fails, and is not retried on every visit', async () => {
  const plan = validatePlan(rawPlan(), meta);
  const stored = validateLesson(rawLesson(plan.concepts[2]), plan.concepts[2]);
  const cache = kv({ 'learn:v1:plan:leaf-energy': JSON.stringify(plan), 'learn:v1:lesson:leaf-energy:light-reactions': JSON.stringify(stored) });
  const path = '/api/learn/lesson?goal=leaf-energy&concept=light-reactions';
  await withProvider([500], async calls => {
    const response = await call(lessonRequest, path, { cache, pro: false });
    assert.equal(response.status, 503);
    assert.equal((await response.json()).code, 'verification_pending');
    const attempts = calls.length;
    assert.equal((await call(lessonRequest, path, { cache, pro: false })).status, 503);
    assert.equal(calls.length, attempts);
  });
});

test('a lesson checked before explanations were covered gets new ones without a wait or lost progress', async () => {
  const plan = validatePlan(rawPlan(), meta);
  const concept = plan.concepts[2];
  const base = validateLesson(rawLesson(concept), concept);
  const extra = base.questions.map(item => ({ ...item, id: item.id.replace(/\d$/, digit => Number(digit) + 3) }));
  const stored = { ...base, questions: [...base.questions, ...extra], checked: true, extended: true };
  const key = 'learn:v1:lesson:leaf-energy:light-reactions';
  const path = '/api/learn/lesson?goal=leaf-energy&concept=light-reactions';
  const cache = kv({ [key]: JSON.stringify(stored) });
  await withProvider([solved(stored, { '0-1': -1 })], async calls => {
    assert.deepEqual(await (await call(lessonRequest, path, { cache, pro: false })).json(), stored, 'answered at once');
    assert.equal(calls.length, 2, 'solved in two batches');
    const fresh = await (await call(lessonRequest, path, { cache, pro: false })).json();
    assert.equal(calls.length, 2);
    assert.equal(fresh.explained && fresh.extended, true);
    assert.deepEqual(fresh.questions, stored.questions.filter(item => item.id !== '0-1').map(item => ({ ...item, explanation: EXPLAINED })));
  });
  const disputed = Object.fromEntries(base.questions.filter(item => item.objective === 0).map(item => [item.id, -1]));
  const small = kv({ [key]: JSON.stringify({ ...base, checked: true }) });
  await withProvider([solved(base, disputed)], async () => {
    await call(lessonRequest, path, { cache: small, pro: false });
    assert.equal(JSON.parse(small.store.get(key)).questions.length, base.questions.length, 'an objective is never left without questions');
  });
  const failing = kv({ [key]: JSON.stringify(stored) });
  await withProvider([500], async calls => {
    await call(lessonRequest, path, { cache: failing });
    const attempts = calls.length;
    await call(lessonRequest, path, { cache: failing });
    assert.deepEqual([JSON.parse(failing.store.get(key)), calls.length], [stored, attempts]);
  });
});

test('a new lesson with too many wrong answers is written again', async () => {
  const plan = validatePlan(rawPlan(), meta);
  const raw = rawLesson(plan.concepts[2]);
  const lesson = validateLesson(raw, plan.concepts[2]);
  const allWrong = Object.fromEntries(lesson.questions.map(({ id }) => [id, -1]));
  const cache = kv({ 'learn:v1:plan:leaf-energy': JSON.stringify(plan) });
  await withProvider([raw, solved(lesson, allWrong), raw, solved(lesson)], async calls => {
    const response = await call(lessonRequest, '/api/learn/lesson?goal=leaf-energy&concept=light-reactions', { cache });
    assert.equal((await response.json()).checked, true);
    assert.equal(calls.length, 4);
  });
});

test('starter paths are complete, free and never call the provider', async () => {
  const html = await readFile(new URL('../index.html', import.meta.url), 'utf8');
  const offered = [...html.matchAll(/APP\.startExample\(this\)">([^<]+)</g)].map(match => match[1]);
  assert.deepEqual(offered.sort(), [...STARTER_NAMES].sort(), 'every example on the home screen is a starter path');
  await withProvider([500], async calls => {
    for (const name of STARTER_NAMES) {
      const plan = await (await call(planRequest, `/api/learn/plan?lessons=1&name=${encodeURIComponent(name)}`, { pro: false })).json();
      assert.ok(plan.subject);
      assert.deepEqual(plan.written, plan.concepts.map(concept => concept.id));
      for (const concept of plan.concepts) {
        const response = await call(lessonRequest, `/api/learn/lesson?goal=${plan.id}&concept=${concept.id}`, { pro: false });
        const lesson = await response.json();
        assert.equal(lesson.checked, true, concept.id);
        assert.equal(lesson.questions.length, concept.objectives.length * 6, `${concept.id} lost a question`);
      }
    }
    assert.equal(calls.length, 0);
  });
});

test('a library path says which of its lessons exist', async () => {
  const plan = validatePlan(rawPlan(), meta);
  const cache = kv({ 'learn:v1:plan:leaf-energy': JSON.stringify(plan), 'learn:v1:lesson:leaf-energy:light-energy': '{}' });
  const body = await (await call(planRequest, '/api/learn/plan?name=leaf%20energy&lessons=1', { cache, pro: false })).json();
  assert.deepEqual(body.written, ['light-energy']);
});

test('questions, other names and typing mistakes lead to a starter path', async () => {
  const ask = async name => (await call(planRequest, `/api/learn/plan?name=${encodeURIComponent(name)}`, { pro: false })).json();
  for (const [name, id] of [
    ['What is photosynthesis?', 'photosynthesis'], ['How does photosynthesis work?', 'photosynthesis'],
    ['bayes', 'bayes-theorem'], ['Introduction to musical scales', 'musical-scales']
  ]) assert.equal((await ask(name)).id, id, name);
  assert.deepEqual((await ask('Photosyntesis')).similar, ['Photosynthesis']);
  assert.deepEqual((await ask('The French Revolution')).similar, []);
  const plan = validatePlan(rawPlan(), { id: 'what-is-life', name: 'What is life' });
  const cache = kv({ 'learn:v1:plan:what-is-life': JSON.stringify(plan) });
  const stored = await call(planRequest, '/api/learn/plan?name=What%20is%20life', { cache, pro: false });
  assert.equal((await stored.json()).id, 'what-is-life', 'a path under the exact words still opens');
});

test('revision adds checked questions to a lesson once, written by Pro and free for everyone', async () => {
  const plan = validatePlan(rawPlan(), meta);
  const concept = plan.concepts[2];
  const lesson = { ...validateLesson(rawLesson(concept), concept), checked: true, explained: true };
  lesson.questions.splice(1, 1); // the check dropped question 0-1 earlier
  const key = 'learn:v1:lesson:leaf-energy:light-reactions';
  const cache = kv({ 'learn:v1:plan:leaf-energy': JSON.stringify(plan), [key]: JSON.stringify(lesson) });
  const path = '/api/learn/lesson?goal=leaf-energy&concept=light-reactions&more=1';
  const more = rawLesson(concept).questions.map(item => ({ ...item, prompt: `${item.prompt} In a new case?` }));
  const answers = ['0-3', '0-4', '0-5', '1-3', '1-4', '1-5'].map((id, index) => ({ id, answer: more[index].correct, explanation: EXPLAINED }));
  answers[4].answer = -1;
  await withProvider([{ questions: [...more, lesson.questions[0]] }, { answers }], async calls => {
    const before = await (await call(lessonRequest, path, { cache, pro: false })).json();
    assert.deepEqual([before, calls.length], [lesson, 0], 'without Pro nothing is written');
    const extended = await (await call(lessonRequest, path, { cache })).json();
    assert.deepEqual(extended.questions.map(item => item.id),
      ['0-0', '0-2', '1-0', '1-1', '1-2', '0-3', '0-4', '0-5', '1-3', '1-5'], 'ids go on and the unconfirmed one is gone');
    assert.match(calls[0].body.messages[0].content, /Questions they have seen/);
    assert.deepEqual(await (await call(lessonRequest, path, { cache, pro: false })).json(), extended);
    assert.equal(calls.length, 2);
  });
});

test('new questions that cannot be checked are not used', async () => {
  const plan = validatePlan(rawPlan(), meta);
  const concept = plan.concepts[2];
  const lesson = { ...validateLesson(rawLesson(concept), concept), checked: true, explained: true };
  const cache = kv({ 'learn:v1:plan:leaf-energy': JSON.stringify(plan), 'learn:v1:lesson:leaf-energy:light-reactions': JSON.stringify(lesson) });
  const more = rawLesson(concept).questions.map(item => ({ ...item, prompt: `${item.prompt} In a new case?` }));
  await withProvider([{ questions: more }, 500], async calls => {
    const path = '/api/learn/lesson?goal=leaf-energy&concept=light-reactions&more=1';
    assert.deepEqual(await (await call(lessonRequest, path, { cache })).json(), lesson);
    const attempts = calls.length;
    await call(lessonRequest, path, { cache });
    assert.equal(calls.length, attempts, 'not tried again on the next visit');
  });
});
