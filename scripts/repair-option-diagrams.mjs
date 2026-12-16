#!/usr/bin/env node

/* Repair option diagrams in the bundled card snapshots.

   Some cached cards name a component in an option label (Memcached,
   Hazelcast, SQS) that was never one of the card's nodes, so the post-answer
   compare diagram drew that option on another option's component or not at
   all. This applies the hand-written repairs in
   functions/shared/production-option-diagrams.js to
   server/production-card-cache.json, server/card-cache.json and
   js/free-cards.js, then reports any card that still has an option component
   the diagram cannot show. Production KV pools get the same repair when they
   are read (functions/api/generate.js), so no KV write is needed.

   Usage:
     node scripts/repair-option-diagrams.mjs          # dry run
     node scripts/repair-option-diagrams.mjs --write  # persist all three files
*/

import { readFile, writeFile } from 'node:fs/promises';

import {
  describeOptionComponentProblem,
  optionComponentProblems
} from '../functions/shared/option-components.js';
import { repairOptionDiagram } from '../functions/shared/production-option-diagrams.js';

const write = process.argv.includes('--write');
const JSON_FILES = [
  { url: new URL('../server/production-card-cache.json', import.meta.url), inlinePrerequisites: true },
  { url: new URL('../server/card-cache.json', import.meta.url), inlinePrerequisites: false }
];
const FREE_CARDS_FILE = new URL('../js/free-cards.js', import.meta.url);
const FREE_CARDS_PREFIX = 'const FREE_CARDS = Object.freeze(';

/* Keep each file's existing layout: the production snapshot keeps prerequisite
   lists on one line, the other files use plain JSON.stringify indentation. */
function stringify(value, inlinePrerequisites = false) {
  const json = JSON.stringify(value, null, 2);
  if (!inlinePrerequisites) return json;
  return json.replace(
    /( *)"prerequisiteTopics": \[\n\s*([^\]]*?)\n\s*\]/g,
    (_, indent, list) => {
      const items = list.split(/,\n\s*/);
      if (items.length <= 4) return `${indent}"prerequisiteTopics": [${items.join(', ')}]`;
      const rows = [];
      for (let index = 0; index < items.length; index += 4) {
        rows.push(`${indent}  ${items.slice(index, index + 4).join(', ')}`);
      }
      return `${indent}"prerequisiteTopics": [\n${rows.join(',\n')}\n${indent}]`;
    }
  );
}

let repaired = 0;
const remaining = [];

function repairCard(card, source) {
  const next = repairOptionDiagram(card);
  if (next !== card) repaired++;
  for (const problem of optionComponentProblems(next)) {
    remaining.push(`${source} ${next.id}: ${describeOptionComponentProblem(problem)}`);
  }
  return next;
}

function repairValue(value, source) {
  if (Array.isArray(value?.cards)) {
    return { ...value, cards: value.cards.map(card => repairCard(card, source)) };
  }
  if (value && typeof value === 'object' && typeof value.scenario === 'string') {
    return repairCard(value, source);
  }
  return value;
}

for (const { url, inlinePrerequisites } of JSON_FILES) {
  const data = JSON.parse(await readFile(url, 'utf8'));
  const name = url.pathname.split('/').slice(-2).join('/');
  for (const [key, value] of Object.entries(data)) {
    data[key] = repairValue(value, `${name}:${key}`);
  }
  if (write) await writeFile(url, `${stringify(data, inlinePrerequisites)}\n`);
}

const freeSource = await readFile(FREE_CARDS_FILE, 'utf8');
const start = freeSource.indexOf(FREE_CARDS_PREFIX);
const end = freeSource.lastIndexOf(');');
if (start === -1 || end === -1) throw new Error('js/free-cards.js has an unexpected shape');
const freeCards = JSON.parse(freeSource.slice(start + FREE_CARDS_PREFIX.length, end))
  .map(card => repairCard(card, 'js/free-cards.js'));
if (write) {
  await writeFile(FREE_CARDS_FILE, freeSource.slice(0, start + FREE_CARDS_PREFIX.length)
    + stringify(freeCards)
    + freeSource.slice(end));
}

console.log(JSON.stringify({ repaired, remaining: remaining.length, write }));
for (const line of remaining) console.log(`  ${line}`);
if (remaining.length) process.exitCode = 1;
