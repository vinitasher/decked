/* Cloudflare Pages Function: teach one concept of a plan, with questions for
   every objective.
   GET /api/learn/lesson?goal=<plan id>&concept=<concept id>
   The concept is read from the stored plan, never from the request, so shared
   lessons cannot be written from arbitrary text. */

import { resolveEntitlement } from '../../shared/entitlement.js';
import {
  CONCEPT_ID_RE,
  GOAL_ID_RE,
  PRO_REQUIRED,
  buildLessonPrompt,
  generateValidJson,
  learnResponse,
  lessonKey,
  planKey,
  readCachedJson,
  validateLesson
} from '../../shared/learn.js';

export async function onRequestGet(context) {
  const { request, env } = context;
  const params = new URL(request.url).searchParams;
  const goalId = params.get('goal') || '';
  const conceptId = params.get('concept') || '';
  if (goalId.length > 200 || !GOAL_ID_RE.test(goalId) || !CONCEPT_ID_RE.test(conceptId)) {
    return learnResponse({ error: 'Invalid lesson.', code: 'invalid_lesson' }, 400);
  }

  const key = lessonKey(goalId, conceptId);
  const cached = await readCachedJson(env, key);
  if (cached) return learnResponse(cached);

  const plan = await readCachedJson(env, planKey(goalId));
  const concept = plan?.concepts.find(item => item.id === conceptId);
  if (!concept) return learnResponse({ error: 'This path is not in the library yet.', code: 'plan_missing' }, 404);

  const entitlement = await resolveEntitlement(env, request, 'learn');
  if (!entitlement.pro) return learnResponse(PRO_REQUIRED, 403);
  if (!env.OPENCODE_API_KEY) return learnResponse({ error: 'Generation is not configured' }, 500);

  const result = await generateValidJson(env, buildLessonPrompt(plan, concept), raw => validateLesson(raw, concept));
  if (!result.value) return learnResponse({ error: 'Writing this lesson is temporarily unavailable' }, 503);
  await env.WIKI_CACHE.put(key, JSON.stringify(result.value));
  return learnResponse(result.value);
}

export async function onRequest(context) {
  if (context.request.method === 'GET') return onRequestGet(context);
  return learnResponse({ error: 'Method not allowed' }, 405);
}
