/* Cloudflare Pages Function — generate flash cards using OpenCode Go */

import { resolveEntitlement } from '../shared/entitlement.js';
import {
  CARD_MODEL_SEQUENCE,
  OPENCODE_CHAT_URL,
  newOpencodeSessionId,
  opencodeHeaders,
  thinkingOptions
} from '../shared/model-routing.js';
import { countScenarioRequirements, difficultyFromScenario } from '../shared/requirement-count.js';
import { getOptionPrerequisites } from '../shared/production-option-prerequisites.js';
import {
  describeOptionComponentProblem,
  hasCompleteOptionComponents,
  optionComponentProblems
} from '../shared/option-components.js';
import { repairOptionDiagram } from '../shared/production-option-diagrams.js';

const TOPIC_PREREQUISITES = {
  'api-design': [],
  dns: [],
  caching: ['api-design'],
  queues: ['api-design'],
  databases: ['api-design'],
  security: ['api-design'],
  loadbalancing: ['dns', 'api-design'],
  storage: ['databases'],
  messaging: ['queues'],
  'rate-limiting': ['api-design', 'caching'],
  observability: ['api-design'],
  'real-time': ['api-design', 'messaging'],
  consensus: ['databases', 'storage']
};

const OPTION_IDS = ['A', 'B', 'C', 'D'];
const MAX_POOL_SIZE = 20;
const MAX_EXCLUSIONS = 100;

export function scenarioFingerprint(scenario) {
  return typeof scenario === 'string'
    ? scenario.trim().toLowerCase().replace(/\s+/g, ' ')
    : '';
}

function validOptionEdges(flows, nodes) {
  const nodeSet = new Set(Array.isArray(nodes) ? nodes : []);
  return (Array.isArray(flows) ? flows : [])
    .filter(flow => flow && typeof flow === 'object'
      && typeof flow.from === 'string' && typeof flow.to === 'string'
      && flow.from && flow.to && flow.from !== flow.to
      && nodeSet.has(flow.from) && nodeSet.has(flow.to))
    .map(flow => ({ from: flow.from, to: flow.to }));
}

export function hasUsableCorrectOptionWiring(card) {
  const nodes = Array.isArray(card?.nodes) ? card.nodes : [];
  const options = Array.isArray(card?.options) ? card.options : [];
  const correct = options.find(option => option?.id === card?.correct);
  return validOptionEdges(correct?.flows, nodes).length > 0;
}

function uniqueOptionEdges(edges) {
  return [...new Map(edges.map(edge => [edge.from + '\u0000' + edge.to, edge])).values()];
}

function optionTopologyKey(edges) {
  return uniqueOptionEdges(edges)
    .map(edge => edge.from + '\u0000' + edge.to)
    .sort()
    .join('\u0000');
}

function isLinearOptionTopology(edges, nodes) {
  const unique = uniqueOptionEdges(edges);
  const vertices = new Set(unique.flatMap(edge => [edge.from, edge.to]));
  if (!Array.isArray(nodes) || vertices.size !== nodes.length
      || nodes.some(node => !vertices.has(node))
      || unique.length !== vertices.size - 1) return false;

  const incoming = new Map(nodes.map(node => [node, 0]));
  const outgoing = new Map(nodes.map(node => [node, 0]));
  const next = new Map(nodes.map(node => [node, []]));
  for (const edge of unique) {
    incoming.set(edge.to, incoming.get(edge.to) + 1);
    outgoing.set(edge.from, outgoing.get(edge.from) + 1);
    next.get(edge.from).push(edge.to);
  }
  const sources = nodes.filter(node => incoming.get(node) === 0 && outgoing.get(node) === 1);
  const sinks = nodes.filter(node => incoming.get(node) === 1 && outgoing.get(node) === 0);
  if (sources.length !== 1 || sinks.length !== 1
      || nodes.some(node => incoming.get(node) > 1 || outgoing.get(node) > 1)) return false;

  const seen = new Set();
  let current = sources[0];
  while (current && !seen.has(current)) {
    seen.add(current);
    current = next.get(current)?.[0];
  }
  return seen.size === vertices.size;
}

export function hasDegenerateLinearOptionTopology(card) {
  const nodes = Array.isArray(card?.nodes) ? card.nodes : [];
  const options = Array.isArray(card?.options) ? card.options : [];
  if (nodes.length < 3 || options.length < 2) return false;

  const correct = options.find(option => option?.id === card.correct);
  const correctEdges = validOptionEdges(correct?.flows, nodes);
  if (!isLinearOptionTopology(correctEdges, nodes)) return false;
  const correctKey = optionTopologyKey(correctEdges);

  return options.every(option => {
    const explicitEdges = validOptionEdges(option?.flows, nodes);
    const effectiveEdges = explicitEdges.length ? explicitEdges : correctEdges;
    return isLinearOptionTopology(effectiveEdges, nodes)
      && optionTopologyKey(effectiveEdges) === correctKey;
  });
}

export function selectCorrectLetter(random = Math.random) {
  const value = Number(random());
  const bounded = Number.isFinite(value) ? Math.min(Math.max(value, 0), 1) : 0;
  return OPTION_IDS[Math.min(Math.floor(bounded * OPTION_IDS.length), OPTION_IDS.length - 1)];
}

export function buildPrompt(topic, difficulty, designatedCorrect, now = Date.now()) {
  return `Generate a system design flash card for the topic "${topic}" at difficulty ${difficulty}/5 (5 = hardest).

Return a JSON object with these exact keys:
- id: "${topic}-gen-${now}"
- topic: "${topic}"
- difficulty: ${difficulty}
- prerequisiteTopics: the aggregate list of topics needed to understand the whole question.
- scenario: a 2-3 sentence system design problem with concrete numbers (QPS, latency, data size). Must force a trade-off. The scenario must contain exactly ${difficulty} distinct requirements (quantified SLAs, throughput targets, latency budgets, data volumes, consistency guarantees, or deadlines).
- nodes: array of 4-9 system components with real technology names: the scenario's shared components plus EVERY component that any option introduces. If option C proposes Memcached and option D proposes Hazelcast, nodes must include a Memcached node and a Hazelcast node; never let one option borrow another option's component (Memcached must not be drawn as "Redis Cluster").
- flows: array of directed edges {from, to, verb, kind} describing the base architecture in the scenario. from/to are node names, verb is a required non-empty action label ("requests", "publishes", "queries", "caches", "acks"), kind is "sync", "async", or "callback". Every node must appear in at least one base flow or option flow; keep the topology realistic (fan-out, callbacks, back-edges), never a plain linear chain when the architecture is not one.
- options: array of exactly 4 objects {id, label, prerequisiteTopics, flows}, with ids A, B, C, D. Every option must include a non-empty flows array describing the exact wiring that option implies ({from, to, verb, kind} edges between named nodes, using only nodes from the card's nodes list and consistent with the option label). Every technology an option label names must be a node, and the technology named before the label's colon must appear in that option's own flows. Each option needs 2-4 prerequisite concepts required to evaluate its trade-off. Use specific lowercase kebab-case concepts such as "cache-invalidation", "replication-lag", or "message-ordering"; never use a technology/product name merely because it appears in the option, and avoid broad categories such as "databases", "caching", or "api-design". Do not include "${topic}". Option ${designatedCorrect} is correct. Each wrong option fails for a DIFFERENT reason (cost, consistency, latency).
- The four option flow topologies must not collapse into one identical linear chain through every card node. At least one option must show the topology implied by its trade-off (a branch, alternate component, callback, or different connection). Cards whose options all use the same linear topology are invalid and will be regenerated.
- prerequisiteTopics must include the union of all four options' prerequisiteTopics.
- correct: "${designatedCorrect}"
- explanation: 3-5 sentences on why each other option fails and why ${designatedCorrect} wins. Name specific bottlenecks and trade-offs.

CRITICAL: Output ONLY the JSON. No markdown, no explanation.`;
}

function normalizeTopics(topics, cardTopic) {
  return [...new Set(Array.isArray(topics) ? topics : [])]
    .filter(topic =>
      typeof topic === 'string' &&
      topic !== cardTopic &&
      /^[a-z0-9]+(?:-[a-z0-9]+)*$/.test(topic)
    );
}

export function normalizeCard(card, topic, difficulty) {
  const options = Array.isArray(card.options)
    ? card.options.map(option => {
        const storedTopics = option.prerequisiteTopics;
        return {
          ...option,
          prerequisiteTopics: normalizeTopics(
            Array.isArray(storedTopics) && storedTopics.length > 0
              ? storedTopics
              : getOptionPrerequisites(card?.id, option?.id),
            topic
          )
        };
      })
    : [];
  const prerequisiteTopics = normalizeTopics([
    ...(TOPIC_PREREQUISITES[topic] || []),
    ...(Array.isArray(card.prerequisiteTopics) ? card.prerequisiteTopics : []),
    ...options.flatMap(option => option.prerequisiteTopics)
  ], topic);

  return {
    ...card,
    topic,
    /* The true difficulty is derived from the scenario's requirement count,
       never taken from the request: a card cached under any key keeps its
       honest rating no matter which difficulty bucket served it. */
    difficulty: difficultyFromScenario(card?.scenario),
    prerequisiteTopics,
    options
  };
}

export function deduplicatePool(cards, limit = MAX_POOL_SIZE) {
  const newest = [];
  const fingerprints = new Set();

  for (let index = cards.length - 1; index >= 0; index--) {
    const card = cards[index];
    const fingerprint = scenarioFingerprint(card?.scenario);
    if (!fingerprint || fingerprints.has(fingerprint)) continue;
    fingerprints.add(fingerprint);
    newest.unshift(card);
    if (newest.length === limit) break;
  }

  return newest;
}

export function normalizeCacheValue(value, topic, difficulty) {
  let cards;
  if (value && Array.isArray(value.cards)) {
    cards = value.cards;
  } else if (value && typeof value === 'object' && !Array.isArray(value) && value.scenario !== undefined) {
    cards = [value];
  } else {
    cards = [];
  }

  return {
    cards: deduplicatePool(
      cards
        .filter(card => card && typeof card === 'object' && !Array.isArray(card))
        .map(card => normalizeCard(repairOptionDiagram(card), topic, difficulty))
        .filter(card => hasUsableCorrectOptionWiring(card)
          && !hasDegenerateLinearOptionTopology(card)
          && hasCompleteOptionComponents(card))
    )
  };
}

function parseExclusions(searchParams) {
  const exclusions = new Set();
  for (const value of searchParams.getAll('exclude')) {
    const fingerprint = scenarioFingerprint(value);
    if (!fingerprint || fingerprint.length > 500) continue;
    exclusions.add(fingerprint);
    if (exclusions.size === MAX_EXCLUSIONS) break;
  }
  return exclusions;
}

/* Server-side diagnostic log: one KV entry per request (collision-free random
   key) plus one entry per failed provider attempt. Readable with
   `bash /home/pi/bin/decked-logs`. Tolerates a missing binding so preview
   environments without GEN_LOG keep working. */
/* The provider's machine-readable error type ("authentication_error",
   "MissingSessionID"), never its free-text message. */
export function providerErrorType(text) {
  try {
    const parsed = JSON.parse(text);
    const type = parsed?.error?.type ?? parsed?.type;
    return typeof type === 'string' ? type.slice(0, 60) : null;
  } catch {
    return null;
  }
}

function logEntry(context, entry) {
  const { env } = context;
  if (!env.GEN_LOG) return;
  const day = new Date().toISOString().slice(0, 10);
  const key = `genlog:${day}:${Date.now().toString(36)}-${Math.random().toString(36).slice(2, 8)}`;
  const write = env.GEN_LOG.put(key, JSON.stringify(entry), { expirationTtl: 604800 });
  // waitUntil keeps the write alive after the response is returned; a bare
  // fire-and-forget promise gets cancelled when the request completes.
  if (typeof context.waitUntil === 'function') {
    context.waitUntil(write);
  } else {
    write.catch(() => {});
  }
}

export function validateGeneratedCard(generatedCard, designatedCorrect) {
  const required = ['id', 'topic', 'difficulty', 'prerequisiteTopics', 'scenario', 'nodes', 'flows', 'options', 'correct', 'explanation'];
  for (const field of required) {
    if (generatedCard[field] === undefined || generatedCard[field] === null) {
      throw new Error(`Missing field: ${field}`);
    }
  }
  if (!scenarioFingerprint(generatedCard.scenario)) {
    throw new Error('Invalid field: scenario');
  }
  if (!Array.isArray(generatedCard.prerequisiteTopics)) {
    throw new Error('Invalid field: prerequisiteTopics');
  }
  if (!Array.isArray(generatedCard.nodes) || generatedCard.nodes.length < 3) {
    throw new Error('Invalid field: nodes');
  }
  if (!Array.isArray(generatedCard.flows) || !generatedCard.flows.length) {
    throw new Error('Invalid field: flows');
  }
  const nodeSet = new Set(generatedCard.nodes);
  for (const flow of generatedCard.flows) {
    if (!flow || typeof flow.from !== 'string' || typeof flow.to !== 'string'
        || !nodeSet.has(flow.from) || !nodeSet.has(flow.to) || flow.from === flow.to) {
      throw new Error('Invalid field: flows must reference distinct node names');
    }
  }
  if (generatedCard.flows.some(flow => !flow || typeof flow.verb !== 'string' || !flow.verb.trim())) {
    throw new Error('Invalid field: flows must have non-empty labels');
  }
  const baseNodes = new Set(generatedCard.flows.flatMap(flow => [flow.from, flow.to]));
  if (generatedCard.flows.length < baseNodes.size - 1) {
    throw new Error('Invalid field: flows');
  }
  if (
    !Array.isArray(generatedCard.options) ||
    generatedCard.options.length !== OPTION_IDS.length ||
    !OPTION_IDS.every(id => generatedCard.options.some(option => option?.id === id))
  ) {
    throw new Error('Invalid field: options');
  }
  if (!generatedCard.options.every(option => Array.isArray(option.prerequisiteTopics))) {
    throw new Error('Invalid field: option prerequisiteTopics');
  }
  if (!generatedCard.options.every(option =>
    option.prerequisiteTopics.length >= 2 && option.prerequisiteTopics.length <= 4
  )) {
    throw new Error('Each option needs 2-4 prerequisite concepts');
  }
  for (const option of generatedCard.options) {
    if (!Array.isArray(option.flows) || option.flows.length === 0) {
      throw new Error('Invalid field: option flows must be non-empty arrays');
    }
    if (option.flows.some(flow => !flow || typeof flow.from !== 'string' || typeof flow.to !== 'string'
        || !nodeSet.has(flow.from) || !nodeSet.has(flow.to) || flow.from === flow.to)) {
      throw new Error('Invalid field: option flows must reference distinct node names');
    }
    if (option.flows.some(flow => typeof flow.verb !== 'string' || !flow.verb.trim())) {
      throw new Error('Invalid field: option flows must have non-empty labels');
    }
  }
  /* A component may be drawn only by the options that use it, but every node
     must be drawn by someone. */
  const optionNodes = new Set(generatedCard.options
    .flatMap(option => option.flows.flatMap(flow => [flow.from, flow.to])));
  for (const node of generatedCard.nodes) {
    if (!baseNodes.has(node) && !optionNodes.has(node)) {
      throw new Error(`Invalid field: node "${node}" appears in no flow`);
    }
  }
  const componentProblems = optionComponentProblems(generatedCard);
  if (componentProblems.length) {
    throw new Error(`Invalid field: ${describeOptionComponentProblem(componentProblems[0])}`);
  }
  if (!hasUsableCorrectOptionWiring(generatedCard)) {
    throw new Error('Invalid field: correct option wiring is unavailable');
  }
  if (hasDegenerateLinearOptionTopology(generatedCard)) {
    throw new Error('Invalid field: option flows collapse into the same linear topology');
  }
  if (generatedCard.correct !== designatedCorrect) {
    throw new Error(`Invalid field: correct must match designated option ${designatedCorrect}`);
  }
  if (countScenarioRequirements(generatedCard.scenario).count < 1) {
    throw new Error('Scenario must contain at least one concrete requirement');
  }
}

export async function onRequest(context) {
  const { request, env } = context;
  const url = new URL(request.url);
  const topic = url.searchParams.get('topic') || 'caching';
  const difficulty = parseInt(url.searchParams.get('difficulty')) || 3;
  const cacheKey = `${topic}:${difficulty}`;
  const exclusions = parseExclusions(url.searchParams);
  const forceGeneration = url.searchParams.get('force') === '1';
  const startedAt = Date.now();
  let pool = { cards: [] };
  let storedValue = null;
  let cacheNeedsRewrite = false;

  if (env.CARD_CACHE) {
    storedValue = await env.CARD_CACHE.get(cacheKey);
    if (storedValue) {
      try {
        const parsed = JSON.parse(storedValue);
        pool = normalizeCacheValue(parsed, topic, difficulty);
        cacheNeedsRewrite = JSON.stringify(pool) !== JSON.stringify(parsed);
      } catch (_) {
        cacheNeedsRewrite = false;
      }
    }
  }

  if (!forceGeneration) {
    const card = pool.cards.find(candidate => !exclusions.has(scenarioFingerprint(candidate.scenario)));
    if (card) {
      if (cacheNeedsRewrite) {
        await env.CARD_CACHE.put(cacheKey, JSON.stringify(pool));
      }
      logEntry(context, {
        event: 'request', outcome: 'cached', topic, difficulty,
        ms: Date.now() - startedAt
      });
      return new Response(JSON.stringify({
        cached: true,
        card,
        poolSize: pool.cards.length,
        poolLimit: MAX_POOL_SIZE
      }), {
        headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
      });
    }
  }

  try {
    const entitlement = await resolveEntitlement(env, request, 'cards');
    if (!entitlement.pro || url.searchParams.get('cache_only') === '1') {
      return new Response(JSON.stringify({
        error: 'Fresh AI cards require Pro. Free users can practice existing cards.',
        code: 'pro_required', kind: 'cards'
      }), { status: 403, headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' } });
    }
    if (!env.OPENCODE_API_KEY) throw new Error('Card generation is not configured');

    const models = CARD_MODEL_SEQUENCE;
    const distinctFrom = new Set([
      ...pool.cards.map(candidate => scenarioFingerprint(candidate.scenario)),
      ...exclusions
    ]);
    let card;
    let lastError = new Error('Card generation provider is temporarily unavailable');
    const sessionId = newOpencodeSessionId();
    // Last provider rejection (model, HTTP status, error type), returned with a
    // failed request so an outage can be diagnosed from the browser.
    let providerFailure = null;

    for (let attempt = 0; attempt < models.length; attempt++) {
      const attemptCorrect = selectCorrectLetter(context.random);
      const prompt = buildPrompt(topic, difficulty, attemptCorrect);
      const aiResponse = await fetch(OPENCODE_CHAT_URL, {
        method: 'POST',
        headers: opencodeHeaders(env.OPENCODE_API_KEY, sessionId),
        body: JSON.stringify({
          model: models[attempt],
          messages: [{ role: 'user', content: prompt }],
          max_tokens: 8192,
          temperature: 0.7,
          ...thinkingOptions(models[attempt])
        }),
        signal: AbortSignal.timeout(120000)
      });

      if (aiResponse.ok) {
        try {
          const completion = await aiResponse.json();
          const text = completion?.choices?.[0]?.message?.content || '';
          const cleaned = text.replace(/```json?/gi, '').replace(/```/g, '').trim();
          const start = cleaned.indexOf('{');
          const end = cleaned.lastIndexOf('}');
          if (start === -1 || end === -1) throw new Error('No JSON in response');

          const generatedCard = JSON.parse(cleaned.substring(start, end + 1));
          validateGeneratedCard(generatedCard, attemptCorrect);
          const generatedFingerprint = scenarioFingerprint(generatedCard.scenario);
          if (distinctFrom.has(generatedFingerprint)) {
            throw new Error('Generated scenario duplicates an existing or excluded card');
          }
          card = normalizeCard(generatedCard, topic, difficulty);
          break;
        } catch (error) {
          lastError = error;
          continue;
        }
      }

      const providerError = await aiResponse.text();
      console.error(
        'OpenCode card generation failed',
        models[attempt],
        aiResponse.status,
        providerError.slice(0, 500)
      );
      logEntry(context, {
        event: 'attempt_failed', topic, difficulty,
        attempt: attempt + 1, model: models[attempt],
        status: aiResponse.status, type: providerErrorType(providerError),
        ms: Date.now() - startedAt
      });
      providerFailure = {
        model: models[attempt],
        status: aiResponse.status,
        type: providerErrorType(providerError)
      };
      lastError = new Error('Card generation provider is temporarily unavailable');
      lastError.provider = providerFailure;
      if (attempt + 1 < models.length && aiResponse.status >= 500) {
        await new Promise(resolve => setTimeout(resolve, 500 * (attempt + 1)));
      }
    }

    if (!card) {
      logEntry(context, {
        event: 'request', outcome: 'failed', topic, difficulty,
        attempts: models.length, ms: Date.now() - startedAt,
        error: lastError.message
      });
      throw lastError;
    }

    pool = { cards: deduplicatePool([...pool.cards, card]) };

    if (env.CARD_CACHE) {
      await env.CARD_CACHE.put(cacheKey, JSON.stringify(pool));
    }

    logEntry(context, {
      event: 'request', outcome: 'generated', topic, difficulty,
      ms: Date.now() - startedAt
    });

    return new Response(JSON.stringify({
      cached: false,
      card,
      poolSize: pool.cards.length,
      poolLimit: MAX_POOL_SIZE
    }), {
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
    });
  } catch (err) {
    const body = err.provider ? { error: err.message, provider: err.provider } : { error: err.message };
    return new Response(JSON.stringify(body), {
      status: 500,
      headers: { 'Content-Type': 'application/json', 'Access-Control-Allow-Origin': '*' }
    });
  }
}
