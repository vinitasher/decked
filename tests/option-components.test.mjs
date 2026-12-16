import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import { createRequire } from 'node:module';
import vm from 'node:vm';
import test from 'node:test';

import {
  hasCompleteOptionComponents,
  optionComponentProblems,
  technologiesIn
} from '../functions/shared/option-components.js';
import {
  PRODUCTION_OPTION_DIAGRAM_REPAIRS,
  repairOptionDiagram
} from '../functions/shared/production-option-diagrams.js';
import { normalizeCacheValue, validateGeneratedCard } from '../functions/api/generate.js';

const require = createRequire(import.meta.url);
const localGenerator = require('../server/generate-card.js');
const snapshot = JSON.parse(
  await readFile(new URL('../server/production-card-cache.json', import.meta.url), 'utf8')
);
const feedCard = snapshot['api-design:2'];

const renderSource = await readFile(new URL('../js/render.js', import.meta.url), 'utf8');
const renderContext = vm.createContext({ console, Math, Date, JSON });
vm.runInContext(`${renderSource}\nglobalThis.RenderForTest = Render;`, renderContext);
const Render = renderContext.RenderForTest;

/* The card from the bug report as it was cached before the repair: option C
   (Memcached) wired onto Redis Cluster, option D (Hazelcast) drawn as the CDN
   path, and neither component among the nodes. */
function brokenFeedCard() {
  const card = structuredClone(feedCard);
  const nodes = card.nodes.filter(node => !['Memcached Cluster', 'Hazelcast Data Grid'].includes(node));
  card.nodes = nodes;
  card.flows = card.flows.map(flow => ({ ...flow, verb: flow.verb || 'sends' }));
  for (const option of card.options) {
    if (option.id === 'C') {
      option.flows = [
        { from: 'Java Spring Boot Application', to: 'PostgreSQL Database', verb: 'writes updates directly', kind: 'sync' },
        { from: 'Java Spring Boot Application', to: 'Redis Cluster', verb: 'serves cached feed within 1s TTL', kind: 'sync' }
      ];
    }
    if (option.id === 'D') {
      option.flows = [
        { from: 'Cloudflare CDN', to: 'NGINX Load Balancer', verb: 'forwards requests', kind: 'sync' },
        { from: 'NGINX Load Balancer', to: 'Java Spring Boot Application', verb: 'routes requests', kind: 'sync' }
      ];
    }
  }
  return card;
}

test('technologiesIn finds product names and ignores styles and generic words', () => {
  assert.deepEqual(technologiesIn('Memcached with TTL: caches in Memcached; writes to PostgreSQL'), ['Memcached', 'PostgreSQL']);
  assert.deepEqual(technologiesIn('In-memory data grid with Hazelcast'), ['Hazelcast']);
  assert.deepEqual(technologiesIn('DynamoDB-style eventual consistency with conflict resolution'), []);
  assert.deepEqual(technologiesIn('Use a load balancer in front of a cache and a database'), []);
  assert.deepEqual(technologiesIn('Postgres with read replicas'), ['PostgreSQL']);
});

test('the reported feed card is flagged for options C and D', () => {
  const problems = optionComponentProblems(brokenFeedCard());
  assert.deepEqual(problems.map(problem => `${problem.optionId}:${problem.technology}:${problem.reason}`), [
    'C:Memcached:missing-node',
    'D:Hazelcast:missing-node'
  ]);
});

test('a headline component that exists but is not wired into its option is flagged', () => {
  const card = brokenFeedCard();
  card.nodes.push('Memcached Cluster', 'Hazelcast Data Grid');
  const problems = optionComponentProblems(card);
  assert.deepEqual(problems.map(problem => `${problem.optionId}:${problem.technology}:${problem.reason}`), [
    'C:Memcached:not-wired',
    'D:Hazelcast:not-wired'
  ]);
});

test('the repaired feed card gives every option its own component', () => {
  const repaired = repairOptionDiagram(brokenFeedCard());
  assert.ok(hasCompleteOptionComponents(repaired));
  const flowsOf = id => repaired.options.find(option => option.id === id).flows;
  assert.ok(flowsOf('C').some(flow => flow.to === 'Memcached Cluster'));
  assert.ok(!flowsOf('C').some(flow => flow.to === 'Redis Cluster' || flow.from === 'Redis Cluster'));
  assert.ok(flowsOf('D').some(flow => flow.to === 'Hazelcast Data Grid'));
  assert.ok(!flowsOf('D').some(flow => flow.to === 'PostgreSQL Database'));
  assert.deepEqual(repairOptionDiagram(repaired), repaired, 'repair is idempotent');
});

test('every repair only references nodes the repaired card has', () => {
  for (const [id, repair] of Object.entries(PRODUCTION_OPTION_DIAGRAM_REPAIRS)) {
    assert.ok(repair.nodes.length > 0, `${id} adds nodes`);
    for (const flows of Object.values(repair.options)) {
      for (const flow of flows) {
        assert.ok(flow.from !== flow.to, `${id} self-loop`);
        assert.ok(['sync', 'async', 'callback'].includes(flow.kind), `${id} kind`);
        assert.ok(flow.verb.trim(), `${id} verb`);
      }
    }
  }
});

test('cached pools repair known cards and evict cards an option cannot be drawn for', () => {
  const unknownBroken = { ...brokenFeedCard(), id: 'api-design-gen-unknown', scenario: `${feedCard.scenario} Variant.` };
  const pool = normalizeCacheValue({ cards: [brokenFeedCard(), unknownBroken] }, 'api-design', 2);
  assert.deepEqual(pool.cards.map(card => card.id), ['api-design-gen-1785309798717']);
  assert.ok(pool.cards[0].nodes.includes('Hazelcast Data Grid'));
});

test('generated cards whose options name a missing component are rejected', () => {
  const card = brokenFeedCard();
  assert.throws(() => validateGeneratedCard(card, 'B'), /option C names Memcached but no node is Memcached/);
  validateGeneratedCard(repairOptionDiagram(card), 'B');
});

test('local generator validation rejects a missing option component', () => {
  const card = brokenFeedCard();
  const components = card => optionComponentProblems(card).map(problem => `${problem.optionId} ${problem.technology}`);
  assert.throws(
    () => localGenerator.extractAndValidate(JSON.stringify(card), 'B', undefined, undefined, components),
    /C Memcached; D Hazelcast/
  );
  localGenerator.extractAndValidate(JSON.stringify(repairOptionDiagram(card)), 'B', undefined, undefined, components);
});

test('generation prompts require a node for every option component', () => {
  const prompt = localGenerator.buildPrompt('caching', 3, 'B');
  assert.match(prompt, /EVERY component any option introduces/);
});

test('the answer diagram draws each option on its own component', () => {
  const { definition } = Render._mermaidDefinition(feedCard, { reveal: true, compare: true });
  const nodeId = name => `n${feedCard.nodes.indexOf(name)}`;
  const app = nodeId('Java Spring Boot Application');
  assert.match(definition, new RegExp(`${nodeId('Memcached Cluster')}\\["Memcached Cluster"\\]`));
  assert.match(definition, new RegExp(`${nodeId('Hazelcast Data Grid')}\\["Hazelcast Data Grid"\\]`));
  assert.match(definition, new RegExp(`${app} -->\\|[^|]* · C\\| ${nodeId('Memcached Cluster')}`));
  assert.match(definition, new RegExp(`${app} -->\\|[^|]* · D\\| ${nodeId('Hazelcast Data Grid')}`));
  assert.doesNotMatch(definition, new RegExp(`· C\\| ${nodeId('Redis Cluster')}`));
  // The request path no option redraws stays as a neutral context edge.
  assert.match(definition, new RegExp(`${nodeId('End User')} -->\\|[^|·]*\\| ${nodeId('Cloudflare CDN')}`));
  assert.match(definition, /stroke:#b0bec5/);
});

test('single-option diagrams omit components that no drawn edge uses', () => {
  const { definition } = Render._mermaidDefinition(feedCard, {});
  assert.doesNotMatch(definition, /Memcached Cluster|Hazelcast Data Grid/);
  assert.match(definition, /Redis Cluster/);
});
