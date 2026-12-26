/* Cloudflare Pages Function: teach one concept of a plan, with questions for
   every objective.
   GET /api/learn/lesson?goal=<plan id>&concept=<concept id>
   The concept is read from the stored plan, never from the request, so shared
   lessons cannot be written from arbitrary text. */

import { resolveEntitlement } from '../../shared/entitlement.js';
import {
  CHECK_RETRY_SECONDS,
  CONCEPT_ID_RE,
  GOAL_ID_RE,
  PRO_REQUIRED,
  learnResponse,
  lessonCheckKey,
  lessonKey,
  planKey,
  readCachedJson,
  recheckLesson,
  writeLesson
} from '../../shared/learn.js';
import { starterLesson } from '../../shared/starter-library.js';

export async function onRequestGet(context) {
  const { request, env } = context;
  const params = new URL(request.url).searchParams;
  const goalId = params.get('goal') || '';
  const conceptId = params.get('concept') || '';
  if (goalId.length > 200 || !GOAL_ID_RE.test(goalId) || !CONCEPT_ID_RE.test(conceptId)) {
    return learnResponse({ error: 'Invalid lesson.', code: 'invalid_lesson' }, 400);
  }

  const starter = starterLesson(goalId, conceptId);
  if (starter) return learnResponse(starter);

  const key = lessonKey(goalId, conceptId);
  const cached = await readCachedJson(env, key);
  if (cached?.checked) return learnResponse(cached);

  const plan = await readCachedJson(env, planKey(goalId));
  const concept = plan?.concepts.find(item => item.id === conceptId);
  if (cached) return learnResponse(concept ? await checkedOnce(env, plan, concept, cached) : cached);
  if (!concept) return learnResponse({ error: 'This path is not in the library yet.', code: 'plan_missing' }, 404);

  const entitlement = await resolveEntitlement(env, request, 'learn');
  if (!entitlement.pro) return learnResponse(PRO_REQUIRED, 403);
  if (!env.OPENCODE_API_KEY) return learnResponse({ error: 'Generation is not configured' }, 500);

  const result = await writeLesson(env, plan, concept);
  if (!result.value) return learnResponse({ error: 'Writing this lesson is temporarily unavailable' }, 503);
  await env.WIKI_CACHE.put(key, JSON.stringify(result.value));
  return learnResponse(result.value);
}

/* Lessons stored before answers were checked are checked when next opened, for
   any learner. The marker keeps a failing provider from delaying every visit. */
async function checkedOnce(env, plan, concept, lesson) {
  const marker = lessonCheckKey(plan.id, concept.id);
  if (!env.OPENCODE_API_KEY || await env.WIKI_CACHE.get(marker)) return lesson;
  await env.WIKI_CACHE.put(marker, '1', { expirationTtl: CHECK_RETRY_SECONDS });
  const checked = await recheckLesson(env, plan, concept, lesson);
  if (!checked) return lesson;
  await env.WIKI_CACHE.put(lessonKey(plan.id, concept.id), JSON.stringify(checked));
  return checked;
}

export async function onRequest(context) {
  if (context.request.method === 'GET') return onRequestGet(context);
  return learnResponse({ error: 'Method not allowed' }, 405);
}
