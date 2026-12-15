/* Cloudflare Pages Function — delete the signed-in user's account.

   App Store Review Guideline 5.1.1(v) requires apps that let people create an
   account to let them delete it from inside the app; Google Play has the same
   rule. This removes everything Decked keeps for the account:

   1. cancels an active Pro subscription in Stripe, so billing stops (payment
      records Stripe must keep for tax purposes stay with Stripe);
   2. deletes the synced profile and the Pro billing record from KV;
   3. deletes the Supabase auth user.

   Steps run in that order so a failure leaves the user signed in and able to
   retry. Requires SUPABASE_SERVICE_ROLE_KEY (server secret only). */

import { resolveStableIdentity, userBillingKey, isProRecord } from '../shared/entitlement.js';
import { createServerRequestContext, logServerEvent } from '../shared/server-logger.js';
import { profileKey } from './profile.js';

const STRIPE_API = 'https://api.stripe.com/v1';

function jsonResponse(payload, status, log, event = 'request completed', details = {}) {
  logServerEvent(log, event, { status, ...details }, status >= 500 ? 'error' : status >= 400 ? 'warn' : 'info');
  return new Response(JSON.stringify(payload), {
    status,
    headers: { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' }
  });
}

async function readBillingRecord(env, userId) {
  const raw = await env.CARD_CACHE.get(userBillingKey(userId));
  if (!raw) return null;
  try { return JSON.parse(raw); } catch { return null; }
}

async function cancelSubscription(env, subscriptionId) {
  const response = await fetch(`${STRIPE_API}/subscriptions/${encodeURIComponent(subscriptionId)}`, {
    method: 'DELETE',
    headers: { Authorization: `Bearer ${env.STRIPE_SECRET_KEY}` }
  });
  // 404: already gone. Anything else must stop the deletion.
  return response.ok || response.status === 404;
}

async function deleteSupabaseUser(env, userId) {
  const base = env.SUPABASE_URL.trim().replace(/\/$/, '');
  const serviceKey = env.SUPABASE_SERVICE_ROLE_KEY.trim();
  const response = await fetch(`${base}/auth/v1/admin/users/${encodeURIComponent(userId)}`, {
    method: 'DELETE',
    headers: { apikey: serviceKey, Authorization: `Bearer ${serviceKey}` }
  });
  return response.ok || response.status === 404;
}

export async function onRequestDelete(context) {
  const { request, env } = context;
  const log = createServerRequestContext('account', request);

  const { claims } = await resolveStableIdentity(env, request);
  if (!claims?.sub) {
    return jsonResponse({ error: 'Sign in to delete your account.' }, 401, log, 'request rejected');
  }
  if (!env.CARD_CACHE || !env.SUPABASE_URL?.trim() || !env.SUPABASE_SERVICE_ROLE_KEY?.trim()) {
    return jsonResponse({ error: 'Account deletion is not configured yet. Please contact support.' }, 503, log,
      'request rejected', { reason: 'CARD_CACHE, SUPABASE_URL, or SUPABASE_SERVICE_ROLE_KEY is missing.' });
  }
  const userId = claims.sub;

  const billing = await readBillingRecord(env, userId);
  if (isProRecord(billing) && billing.subscriptionId) {
    if (!env.STRIPE_SECRET_KEY) {
      return jsonResponse({ error: 'Could not cancel your Pro subscription. Please contact support.' }, 503, log,
        'request rejected', { reason: 'STRIPE_SECRET_KEY is missing.' });
    }
    if (!await cancelSubscription(env, billing.subscriptionId)) {
      return jsonResponse({ error: 'Could not cancel your Pro subscription. Please try again.' }, 502, log,
        'subscription cancellation failed');
    }
  }

  await env.CARD_CACHE.delete(profileKey(`user:${userId}`));
  await env.CARD_CACHE.delete(userBillingKey(userId));

  if (!await deleteSupabaseUser(env, userId)) {
    return jsonResponse({ error: 'Could not delete your sign-in account. Please try again.' }, 502, log,
      'auth user deletion failed');
  }
  return jsonResponse({ ok: true }, 200, log, 'account deleted');
}

export async function onRequest(context) {
  if (context.request.method === 'DELETE') return onRequestDelete(context);
  return jsonResponse({ error: 'Method not allowed' }, 405, createServerRequestContext('account', context.request), 'request rejected');
}
