/* Cloudflare Pages Function: break any concept into its dependencies.
   GET /api/learn/plan?name=<concept>&level=<1-3>[&lessons=1]
   Library plans are free; writing a new one needs Pro.
   With lessons=1 the response lists the concepts whose lesson already exists as
   `written`, so the free plan can show where a path ends. */

import { resolveEntitlement } from '../../shared/entitlement.js';
import {
  MAX_LEVEL,
  PRO_REQUIRED,
  buildPlanPrompt,
  cleanConceptName,
  generateValidJson,
  goalIdForName,
  learnResponse,
  lessonKey,
  planKey,
  readCachedJson,
  topicOfQuestion,
  validatePlan
} from '../../shared/learn.js';
import { findStarter, similarStarters, starterPlan } from '../../shared/starter-library.js';

const libraryPlan = async (env, id) => starterPlan(id) || readCachedJson(env, planKey(id));

async function writtenLessons(env, plan) {
  if (starterPlan(plan.id)) return plan.concepts.map(concept => concept.id);
  const stored = await Promise.all(plan.concepts.map(concept => env.WIKI_CACHE.get(lessonKey(plan.id, concept.id))));
  return plan.concepts.filter((_, index) => stored[index]).map(concept => concept.id);
}

export async function onRequestGet(context) {
  const { request, env } = context;
  const params = new URL(request.url).searchParams;
  const typed = cleanConceptName(params.get('name'));
  if (!typed) return learnResponse({ error: 'Enter a concept name of up to 80 characters.', code: 'invalid_name' }, 400);
  const level = Number(params.get('level') || 1);
  if (!Number.isInteger(level) || level < 1 || level > MAX_LEVEL) {
    return learnResponse({ error: 'Invalid level.', code: 'invalid_level' }, 400);
  }

  // A path stored under the exact words wins over the topic they ask about.
  const topic = topicOfQuestion(typed);
  const stored = topic !== typed && await libraryPlan(env, goalIdForName(typed, level));
  const name = stored ? typed : findStarter(topic) || topic;
  const id = goalIdForName(name, level);
  const existing = stored || await libraryPlan(env, id);
  if (existing) {
    return learnResponse(params.get('lessons') === '1'
      ? { ...existing, written: await writtenLessons(env, existing) } : existing);
  }

  const entitlement = await resolveEntitlement(env, request, 'learn');
  if (!entitlement.pro) return learnResponse({ ...PRO_REQUIRED, similar: similarStarters(name) }, 403);
  if (!env.OPENCODE_API_KEY || !env.WIKI_CACHE) return learnResponse({ error: 'Generation is not configured' }, 500);

  /* A deeper level continues from everything the earlier levels taught. */
  let covered = null;
  if (level > 1) {
    const earlier = [];
    for (let previous = 1; previous < level; previous++) {
      const plan = await libraryPlan(env, goalIdForName(name, previous));
      if (!plan) return learnResponse({ error: 'Start with the first level.', code: 'level_missing' }, 409);
      earlier.push(...plan.concepts);
    }
    covered = { concepts: earlier };
  }

  const coveredIds = new Set((covered?.concepts || []).map(concept => concept.id));
  const result = await generateValidJson(env, buildPlanPrompt(name, { level, covered }), raw => {
    const plan = validatePlan(raw, { id, name, level });
    // Progress is stored per concept id, so a reused id would look mastered.
    if (plan.concepts.some(concept => coveredIds.has(concept.id))) {
      throw new Error('Invalid field: concepts repeat an earlier level');
    }
    return plan;
  });
  if (!result.value) return learnResponse({ error: 'Breaking down a concept is temporarily unavailable' }, 503);
  await env.WIKI_CACHE.put(planKey(id), JSON.stringify(result.value));
  return learnResponse(result.value);
}

export async function onRequest(context) {
  if (context.request.method === 'GET') return onRequestGet(context);
  return learnResponse({ error: 'Method not allowed' }, 405);
}
