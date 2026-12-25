/* Cloudflare Pages Function: break any concept into its dependencies.
   GET /api/learn/plan?name=<concept>&level=<1-3>
   Library plans are free; writing a new one needs Pro. */

import { resolveEntitlement } from '../../shared/entitlement.js';
import {
  MAX_LEVEL,
  PRO_REQUIRED,
  buildPlanPrompt,
  cleanConceptName,
  generateValidJson,
  goalIdForName,
  learnResponse,
  planKey,
  readCachedJson,
  validatePlan
} from '../../shared/learn.js';

export async function onRequestGet(context) {
  const { request, env } = context;
  const params = new URL(request.url).searchParams;
  const name = cleanConceptName(params.get('name'));
  if (!name) return learnResponse({ error: 'Enter a concept name of up to 80 characters.', code: 'invalid_name' }, 400);
  const level = Number(params.get('level') || 1);
  if (!Number.isInteger(level) || level < 1 || level > MAX_LEVEL) {
    return learnResponse({ error: 'Invalid level.', code: 'invalid_level' }, 400);
  }

  const id = goalIdForName(name, level);
  const cached = await readCachedJson(env, planKey(id));
  if (cached) return learnResponse(cached);

  const entitlement = await resolveEntitlement(env, request, 'learn');
  if (!entitlement.pro) return learnResponse(PRO_REQUIRED, 403);
  if (!env.OPENCODE_API_KEY || !env.WIKI_CACHE) return learnResponse({ error: 'Generation is not configured' }, 500);

  /* A deeper level continues from everything the earlier levels taught. */
  let covered = null;
  if (level > 1) {
    const earlier = [];
    for (let previous = 1; previous < level; previous++) {
      const plan = await readCachedJson(env, planKey(goalIdForName(name, previous)));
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
