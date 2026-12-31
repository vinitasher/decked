#!/usr/bin/env node

/* Runs Decked's own lesson code for the Python lesson agent and its evals, so
 * neither keeps a second copy of the prompts or the validation.
 *
 * The first line on stdin is { "op": <name>, "args": {...} }. The last line on
 * stdout is { "type": "result", "value" } or { "type": "error", "message" }.
 *
 * This process holds no key and makes no network call. When Decked's code calls
 * fetch, the request goes to stdout as { "type": "fetch", "id", "url", "body" }
 * and the caller answers on stdin with { "id", "status", "body" }, or with
 * { "id", "error" }. The caller can so count the cost, enforce a cap, or script
 * the replies.
 */

import { createHash } from 'node:crypto';
import { createInterface } from 'node:readline';

import {
  buildAnswerCheckPrompt,
  buildLessonPrompt,
  checkAnswers,
  comparisonText,
  confirmedQuestions,
  generateValidJson,
  goalIdForName,
  placeAnswer,
  solveQuestions,
  usableQuestions,
  validateLesson,
  validatePlan,
  writeLesson
} from '../functions/shared/learn.js';
import {
  FALLBACK_MODEL,
  OPENCODE_CHAT_URL,
  OPENCODE_USER_AGENT,
  PRIMARY_MODEL,
  thinkingOptions
} from '../functions/shared/model-routing.js';
import { STARTER_NAMES, starterLesson, starterPlan } from '../functions/shared/starter-library.js';

/* The caller adds the real key. */
const ENV = { OPENCODE_API_KEY: 'added-by-the-caller' };

/* A fixed plan, only used to see whether the wording of a prompt changed. */
const SAMPLE_CONCEPT = {
  id: 'sample', title: 'Sample', summary: 'Sample summary', stage: 'target', prerequisites: [],
  objectives: ['First objective', 'Second objective']
};

const OPS = {
  routing: () => ({
    url: OPENCODE_CHAT_URL, userAgent: OPENCODE_USER_AGENT, models: [PRIMARY_MODEL, FALLBACK_MODEL],
    thinking: { [PRIMARY_MODEL]: thinkingOptions(PRIMARY_MODEL), other: thinkingOptions('') }
  }),
  starters: () => STARTER_NAMES.map(name => {
    const plan = starterPlan(goalIdForName(name));
    return { plan, lessons: plan.concepts.map(concept => starterLesson(plan.id, concept.id)) };
  }),
  validatePlan: ({ raw, id, name, level }) => validatePlan(raw, { id, name, level }),
  lessonPrompt: ({ plan, concept }) => buildLessonPrompt(plan, concept),
  checkPrompt: ({ lesson }) => buildAnswerCheckPrompt(lesson),
  validateLesson: ({ raw, concept }) => validateLesson(raw, concept),
  solve: async ({ lesson }) => {
    const { value, error } = await solveQuestions(ENV, lesson);
    return { answers: value ? Object.fromEntries([...value].map(([id, { answer }]) => [id, answer])) : null, error: error ?? null };
  },
  write: async ({ plan, concept }) => {
    const { value, error } = await writeLesson(ENV, plan, concept);
    return { lesson: value ?? null, error: error ?? null };
  },
  /* Changes when the way Decked writes or checks a lesson changes, and not when
     something else in learn.js does. */
  fingerprint: () => createHash('sha256').update(JSON.stringify([
    PRIMARY_MODEL, FALLBACK_MODEL, thinkingOptions(PRIMARY_MODEL), thinkingOptions(FALLBACK_MODEL),
    buildLessonPrompt({ title: 'Sample', concepts: [SAMPLE_CONCEPT] }, SAMPLE_CONCEPT),
    buildAnswerCheckPrompt({ sections: [{ heading: 'H', body: 'B' }], questions: [] }),
    ...[validateLesson, usableQuestions, placeAnswer, comparisonText, generateValidJson, solveQuestions, confirmedQuestions, checkAnswers, writeLesson].map(String)
  ])).digest('hex').slice(0, 16)
};

const send = message => process.stdout.write(`${JSON.stringify(message)}\n`);

function bridgeFetch(pending) {
  let next = 0;
  return (url, { body, signal } = {}) => new Promise((resolve, reject) => {
    const id = next++;
    pending.set(id, ({ status, body: text, error }) => {
      if (error) reject(new Error(error));
      else resolve(new Response(text, { status }));
    });
    signal?.addEventListener('abort', () => {
      pending.delete(id);
      reject(signal.reason);
    });
    send({ type: 'fetch', id, url: String(url), body: JSON.parse(body) });
  });
}

async function main() {
  const pending = new Map();
  globalThis.fetch = bridgeFetch(pending);
  const lines = createInterface({ input: process.stdin });
  const request = await new Promise(resolve => {
    lines.once('line', first => {
      lines.on('line', line => {
        const reply = JSON.parse(line);
        pending.get(reply.id)?.(reply);
        pending.delete(reply.id);
      });
      resolve(JSON.parse(first));
    });
  });
  try {
    if (!Object.hasOwn(OPS, request.op)) throw new Error(`Unknown op: ${request.op}`);
    send({ type: 'result', value: await OPS[request.op](request.args || {}) ?? null });
  } catch (failure) {
    send({ type: 'error', message: failure?.message || String(failure) });
  }
  lines.close();
  process.stdin.destroy();
}

await main();
