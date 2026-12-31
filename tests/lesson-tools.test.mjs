import assert from 'node:assert/strict';
import { spawn } from 'node:child_process';
import { mkdir, mkdtemp, writeFile } from 'node:fs/promises';
import { createInterface } from 'node:readline';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import test from 'node:test';
import { fileURLToPath, pathToFileURL } from 'node:url';

import { lessonKey, planKey, validateLesson, validatePlan } from '../functions/shared/learn.js';
import { kvStore, lessonStore, main, publish, readLibrary } from '../scripts/publish-lessons.mjs';
import { rawLesson, rawPlan } from './helpers/learn-content.mjs';

const TOOLS = fileURLToPath(new URL('../scripts/lesson-tools.mjs', import.meta.url));
const plan = validatePlan(rawPlan(), { id: 'leaf-energy', name: 'leaf energy' });
const concept = plan.concepts[0];

/* Run one operation, answering each provider request with `reply(body)`. */
async function tool(op, args = {}, reply = () => assert.fail('no provider call expected')) {
  const child = spawn(process.execPath, ['--no-warnings', TOOLS], { stdio: ['pipe', 'pipe', 'ignore'] });
  child.stdin.write(`${JSON.stringify({ op, args })}\n`);
  for await (const line of createInterface({ input: child.stdout })) {
    const message = JSON.parse(line);
    if (message.type !== 'fetch') return message;
    const answer = reply(message.body);
    const body = JSON.stringify({ choices: [{ message: { content: JSON.stringify(answer) } }] });
    child.stdin.write(`${JSON.stringify(typeof answer === 'number'
      ? { id: message.id, status: answer, body: '{}' } : { id: message.id, status: 200, body })}\n`);
  }
  throw new Error('no result');
}

test('lesson tools run Decked’s own writer, with every provider call going through the caller', async () => {
  const seen = [];
  const { value } = await tool('write', { plan, concept }, body => {
    seen.push(body.model);
    if (body.messages[0].content.startsWith('You are teaching')) return rawLesson(concept);
    const { questions } = validateLesson(rawLesson(concept), concept);
    return { answers: questions.map(({ id, correct }) => ({ id, answer: correct, explanation: 'Worked out again from the question itself.' })) };
  });
  assert.equal(value.error, null);
  assert.equal(value.lesson.checked, true);
  assert.equal(seen.length, 2);
});

test('lesson tools report the solver’s answers and pass provider failures on', async () => {
  const lesson = validateLesson(rawLesson(concept), concept);
  const answers = lesson.questions.map(({ id }, index) => ({ id, answer: index % 4, explanation: 'Worked out again from the question itself.' }));
  const solved = await tool('solve', { lesson }, () => ({ answers }));
  assert.deepEqual(solved.value.answers, Object.fromEntries(answers.map(({ id, answer }) => [id, answer])));
  const failed = await tool('solve', { lesson }, () => 503);
  assert.equal(failed.value.answers, null);
  assert.match(failed.value.error, /HTTP 503/);
});

test('lesson tools name invalid input', async () => {
  assert.match((await tool('validateLesson', { raw: {}, concept })).message, /Missing section/);
  assert.match((await tool('constructor')).message, /Unknown op/);
});

/* ——— Publishing ——— */

const checkedLesson = item => ({ ...validateLesson(rawLesson(item), item), checked: true });

async function library(lessons, stored = plan) {
  const root = await mkdtemp(join(tmpdir(), 'library-'));
  await mkdir(join(root, stored.id, 'lessons'), { recursive: true });
  await writeFile(join(root, stored.id, 'plan.json'), JSON.stringify(stored));
  for (const lesson of lessons) {
    await writeFile(join(root, stored.id, 'lessons', `${lesson.concept}.json`), JSON.stringify(lesson));
  }
  return pathToFileURL(`${root}/`);
}

function memory(entries = {}) {
  const data = new Map(Object.entries(entries));
  return { data, get: async key => data.get(key) ?? null, put: async (key, value) => { data.set(key, value); } };
}

const quiet = { log: () => {} };

test('publishing adds what is missing and never replaces a stored lesson', async () => {
  const paths = await readLibrary(await library(plan.concepts.slice(0, 2).map(checkedLesson)));
  const first = lessonKey(plan.id, concept.id);
  const store = memory({ [planKey(plan.id)]: JSON.stringify(plan), [first]: '"older"' });
  assert.equal(await publish(paths, store, quiet), 1);
  assert.equal(store.data.size, 2, 'a dry run writes nothing');
  assert.equal(await publish(paths, store, { ...quiet, write: true }), 1);
  assert.equal(store.data.get(first), '"older"');
  assert.equal(JSON.parse(store.data.get(lessonKey(plan.id, plan.concepts[1].id))).checked, true);
});

test('a path whose stored plan differs is skipped', async () => {
  const paths = await readLibrary(await library([checkedLesson(concept)]));
  const store = memory({ [planKey(plan.id)]: JSON.stringify({ ...plan, title: 'Other' }) });
  assert.equal(await publish(paths, store, { ...quiet, write: true }), 0);
  assert.equal(store.data.size, 1);
});

test('unchecked or edited lessons cannot be published', async () => {
  const lesson = checkedLesson(concept);
  await assert.rejects(readLibrary(await library([{ ...lesson, checked: false }])), /not checked/);
  await assert.rejects(readLibrary(await library([{ ...lesson, extra: 1 }])), /not valid/);
  await assert.rejects(readLibrary(await library([{ ...lesson, concept: 'elsewhere' }])), /no such concept/);
});

test('publishing is refused while previews share the production store', async () => {
  const toml = (id, preview) => `[[kv_namespaces]]\nbinding = "WIKI_CACHE"\nid = "${id}"\npreview_id = "${preview}"\n`;
  assert.deepEqual(lessonStore(toml('a', 'a')), { id: 'a', separate: false });
  assert.deepEqual(lessonStore(toml('a', 'b')), { id: 'a', separate: true });
  await assert.rejects(main(['--write'], {}), /share the production lesson store|required/);
});

test('a failed read of the live store stops publishing', async () => {
  const store = status => kvStore({
    account: 'a', namespace: 'n', token: 't', fetchImpl: async () => new Response('x', { status })
  });
  assert.equal(await store(404).get('k'), null);
  assert.equal(await store(200).get('k'), 'x');
  await assert.rejects(store(500).get('k'), /HTTP 500/);
});
