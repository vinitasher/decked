#!/usr/bin/env node

/* Publishes reviewed lessons from lesson-agent/library to the shared lesson
 * library (WIKI_CACHE), after their pull request was merged.
 *
 * Usage:
 *   node scripts/publish-lessons.mjs            # dry run: show what would happen
 *   node scripts/publish-lessons.mjs --write    # publish
 *
 * It only ever adds. A plan or lesson that is already stored stays as it is,
 * because learners' progress refers to its objectives and questions, and a path
 * whose stored plan differs from the repository's is skipped as a whole.
 *
 * --write refuses to run while preview deployments share the production store:
 * until then, a preview of any branch can overwrite what learners see.
 */

import { readFile, readdir } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';

import { lessonKey, planKey, validateLesson, validatePlan } from '../functions/shared/learn.js';
import { starterPlan } from '../functions/shared/starter-library.js';

const LIBRARY = new URL('../lesson-agent/library/', import.meta.url);
const WRANGLER_TOML = new URL('../wrangler.toml', import.meta.url);

/* The production id of the lesson store and whether previews have their own. */
export function lessonStore(toml) {
  const block = toml.split('[[kv_namespaces]]').find(part => /^\s*binding\s*=\s*"WIKI_CACHE"/m.test(part)) || '';
  const id = block.match(/^\s*id\s*=\s*"([^"]+)"/m)?.[1];
  const previewId = block.match(/^\s*preview_id\s*=\s*"([^"]+)"/m)?.[1];
  if (!id) throw new Error('wrangler.toml has no WIKI_CACHE namespace');
  return { id, separate: Boolean(previewId) && previewId !== id };
}

const readJson = async url => JSON.parse(await readFile(url, 'utf8'));

async function names(url, suffix = '') {
  const entries = await readdir(url, { withFileTypes: true }).catch(error => {
    if (error.code === 'ENOENT') return [];
    throw error;
  });
  return entries.filter(entry => (suffix ? entry.isFile() && entry.name.endsWith(suffix) : entry.isDirectory()))
    .map(entry => entry.name).sort();
}

/* Every path in the repository, checked with the rules the site itself uses. */
export async function readLibrary(root = LIBRARY) {
  const paths = [];
  for (const goal of await names(root)) {
    const folder = new URL(`${encodeURIComponent(goal)}/`, root);
    const plan = await readJson(new URL('plan.json', folder));
    if (plan.id !== goal || starterPlan(goal)) throw new Error(`${goal}: not a path that can be published`);
    if (!isDeepStrictEqual(validatePlan(plan, plan), plan)) throw new Error(`${goal}: the plan is not valid`);
    const lessons = [];
    for (const file of await names(new URL('lessons/', folder), '.json')) {
      const lesson = await readJson(new URL(`lessons/${file}`, folder));
      const concept = plan.concepts.find(item => `${item.id}.json` === file);
      if (!concept) throw new Error(`${goal}/${file}: no such concept in the plan`);
      const { checked, ...content } = lesson;
      if (checked !== true) throw new Error(`${goal}/${file}: its answers were not checked`);
      if (!isDeepStrictEqual(validateLesson(content, concept), content)) {
        throw new Error(`${goal}/${file}: the lesson is not valid`);
      }
      lessons.push(lesson);
    }
    paths.push({ plan, lessons });
  }
  return paths;
}

/* `store` has get(key) -> string or null, and put(key, value). */
export async function publish(paths, store, { write = false, log = console.log } = {}) {
  let added = 0;
  const add = async (key, value) => {
    log(`${write ? 'add' : 'would add'} ${key}`);
    if (write) await store.put(key, JSON.stringify(value));
    added++;
  };
  for (const { plan, lessons } of paths) {
    if (!lessons.length) continue;
    const stored = await store.get(planKey(plan.id));
    if (stored !== null && !isDeepStrictEqual(JSON.parse(stored), plan)) {
      log(`skip ${plan.id}: the stored plan is different`);
      continue;
    }
    if (stored === null) await add(planKey(plan.id), plan);
    for (const lesson of lessons) {
      const key = lessonKey(plan.id, lesson.concept);
      // A person reviewed the explanations, so the site must not replace them.
      if (await store.get(key) === null) await add(key, { ...lesson, explained: true });
      else log(`keep ${key}`);
    }
  }
  return added;
}

/* Cloudflare's KV REST API: unlike `wrangler kv key get`, a missing key is a
   plain 404, so a failed read can never look like an empty one. */
export function kvStore({ account, namespace, token, fetchImpl = fetch }) {
  const url = key => `https://api.cloudflare.com/client/v4/accounts/${account}/storage/kv/namespaces/${namespace}/values/${encodeURIComponent(key)}`;
  const headers = { Authorization: `Bearer ${token}` };
  return {
    async get(key) {
      const response = await fetchImpl(url(key), { headers });
      if (response.status === 404) return null;
      if (!response.ok) throw new Error(`reading ${key}: HTTP ${response.status}`);
      return response.text();
    },
    async put(key, value) {
      const response = await fetchImpl(url(key), { method: 'PUT', headers, body: value });
      if (!response.ok) throw new Error(`writing ${key}: HTTP ${response.status}`);
    }
  };
}

export async function main(argv = process.argv.slice(2), env = process.env) {
  const write = argv.includes('--write');
  const unknown = argv.filter(argument => argument !== '--write');
  if (unknown.length) throw new Error(`Unknown argument: ${unknown[0]}`);
  const paths = await readLibrary();
  const { id, separate } = lessonStore(await readFile(WRANGLER_TOML, 'utf8'));
  if (write && !separate) {
    throw new Error('Preview deployments share the production lesson store. Give WIKI_CACHE its own preview_id in wrangler.toml first.');
  }
  const { CLOUDFLARE_ACCOUNT_ID: account, CLOUDFLARE_API_TOKEN: token } = env;
  if (!account || !token) {
    if (write) throw new Error('CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN are required');
    console.log(`${paths.length} paths and ${paths.reduce((sum, path) => sum + path.lessons.length, 0)} lessons are valid. Set the Cloudflare variables to compare them with the live library.`);
    return;
  }
  const added = await publish(paths, kvStore({ account, namespace: id, token }), { write });
  console.log(`${write ? 'Added' : 'Would add'} ${added} entries.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  main().catch(error => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
