/* Cloudflare Pages Function: teach one concept of a plan, with questions for
   every objective.
   GET /api/learn/lesson?goal=<plan id>&concept=<concept id>[&more=1]
   The concept is read from the stored plan, never from the request, so shared
   lessons cannot be written from arbitrary text.
   With more=1, which the app sends while a learner revises, a Pro request also
   adds new questions to a lesson that has none yet. Everyone gets them. */

import { resolveEntitlement } from '../../shared/entitlement.js';
import {
  CHECK_RETRY_SECONDS,
  CONCEPT_ID_RE,
  GOAL_ID_RE,
  PRO_REQUIRED,
  learnResponse,
  explainLesson,
  extendLesson,
  lessonCheckKey,
  lessonExplainKey,
  lessonExtendKey,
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

  const pending = () => learnResponse({ code: 'verification_pending',
    error: 'We could not verify this lesson yet. Please try again later.' }, 503);
  const key = lessonKey(goalId, conceptId);
  const cached = await readCachedJson(env, key);

  if (cached?.checked && !cached.explained) {
    // The answers are right, so nobody waits for the new explanations. Adding
    // questions waits for a later visit, so the two never overwrite each other.
    context.waitUntil(explainedOnce(env, goalId, conceptId, cached));
    return learnResponse(cached);
  }
  if (cached?.checked && (cached.extended || params.get('more') !== '1')) return learnResponse(cached);

  const plan = await readCachedJson(env, planKey(goalId));
  const concept = plan?.concepts.find(item => item.id === conceptId);
  if (cached) {
    if (!concept) return cached.checked ? learnResponse(cached) : pending();
    const lesson = cached.checked ? cached : await checkedOnce(env, plan, concept, cached);
    if (!lesson.checked) return pending();
    const extend = params.get('more') === '1' && lesson.checked && !lesson.extended
      && (await resolveEntitlement(env, request, 'learn')).pro;
    return learnResponse(extend ? await extendedOnce(env, plan, concept, lesson) : lesson);
  }
  if (!concept) return learnResponse({ error: 'This path is not in the library yet.', code: 'plan_missing' }, 404);

  const entitlement = await resolveEntitlement(env, request, 'learn');
  if (!entitlement.pro) return learnResponse(PRO_REQUIRED, 403);
  if (!env.OPENCODE_API_KEY) return learnResponse({ error: 'Generation is not configured' }, 500);

  const result = await writeLesson(env, plan, concept);
  if (!result.value) return learnResponse({ error: 'Writing this lesson is temporarily unavailable' }, 503);
  await env.WIKI_CACHE.put(key, JSON.stringify(result.value));
  return result.value.checked ? learnResponse(result.value) : pending();
}

/* Improve a stored lesson and keep the result, or return it as it is. The marker
   keeps a failing provider from being asked on every visit. */
async function improvedOnce(env, marker, key, lesson, improve) {
  if (!env.OPENCODE_API_KEY || await env.WIKI_CACHE.get(marker)) return lesson;
  await env.WIKI_CACHE.put(marker, '1', { expirationTtl: CHECK_RETRY_SECONDS });
  const improved = await improve();
  if (!improved) return lesson;
  await env.WIKI_CACHE.put(key, JSON.stringify(improved));
  return improved;
}

/* Lessons stored before answers were checked are checked when next opened, for
   any learner. */
function checkedOnce(env, plan, concept, lesson) {
  return improvedOnce(env, lessonCheckKey(plan.id, concept.id), lessonKey(plan.id, concept.id), lesson,
    () => recheckLesson(env, plan, concept, lesson));
}

/* Lessons checked before explanations were covered get new ones, for any learner. */
function explainedOnce(env, goalId, conceptId, lesson) {
  return improvedOnce(env, lessonExplainKey(goalId, conceptId), lessonKey(goalId, conceptId), lesson,
    () => explainLesson(env, lesson));
}

function extendedOnce(env, plan, concept, lesson) {
  return improvedOnce(env, lessonExtendKey(plan.id, concept.id), lessonKey(plan.id, concept.id), lesson,
    () => extendLesson(env, plan, concept, lesson));
}

export async function onRequest(context) {
  if (context.request.method === 'GET') return onRequestGet(context);
  return learnResponse({ error: 'Method not allowed' }, 405);
}
