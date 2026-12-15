import assert from 'node:assert/strict';
import test from 'node:test';

import { onRequest } from '../functions/api/account.js';
import { base64urlEncode } from '../functions/shared/entitlement.js';

const SECRET = 'account-test-secret';

async function token(sub) {
  const encode = value => base64urlEncode(new TextEncoder().encode(JSON.stringify(value)));
  const payload = `${encode({ alg: 'HS256', typ: 'JWT' })}.${encode({ sub, exp: Math.floor(Date.now() / 1000) + 3600 })}`;
  const key = await crypto.subtle.importKey('raw', new TextEncoder().encode(SECRET), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign']);
  const signature = base64urlEncode(new Uint8Array(await crypto.subtle.sign('HMAC', key, new TextEncoder().encode(payload))));
  return `${payload}.${signature}`;
}

function memoryKv(initial = {}) {
  const store = new Map(Object.entries(initial));
  return {
    store,
    get: async key => store.get(key) ?? null,
    put: async (key, value) => { store.set(key, value); },
    delete: async key => { store.delete(key); }
  };
}

async function setup({ sub = 'user-1', billing = null, env = {}, method = 'DELETE', auth = true } = {}) {
  const kv = memoryKv({
    [`profile:v1:user:${sub}`]: '{"profile":{}}',
    'profile:v1:user:someone-else': '{"profile":{}}',
    ...(billing ? { [`billing:user:${sub}`]: JSON.stringify(billing) } : {})
  });
  const headers = auth ? { Authorization: `Bearer ${await token(sub)}` } : {};
  return {
    kv,
    context: {
      request: new Request('https://decked.pages.dev/api/account', { method, headers }),
      env: {
        CARD_CACHE: kv,
        SUPABASE_JWT_SECRET: SECRET,
        SUPABASE_URL: 'https://proj.supabase.co/',
        SUPABASE_SERVICE_ROLE_KEY: 'service-key',
        STRIPE_SECRET_KEY: 'sk_test',
        ...env
      }
    }
  };
}

function stubFetch(handler) {
  const original = globalThis.fetch;
  const calls = [];
  globalThis.fetch = async (url, init = {}) => {
    calls.push({ url: String(url), method: init.method, headers: init.headers });
    return handler(String(url), init);
  };
  return { calls, restore: () => { globalThis.fetch = original; } };
}

test('rejects other methods and anonymous callers', async () => {
  const wrongMethod = await setup({ method: 'GET' });
  assert.equal((await onRequest(wrongMethod.context)).status, 405);
  const anonymous = await setup({ auth: false });
  assert.equal((await onRequest(anonymous.context)).status, 401);
  assert.ok(anonymous.kv.store.has('profile:v1:user:user-1'));
});

test('refuses to run without the Supabase service role key', async () => {
  const { context, kv } = await setup({ env: { SUPABASE_SERVICE_ROLE_KEY: '' } });
  const response = await onRequest(context);
  assert.equal(response.status, 503);
  assert.ok(kv.store.has('profile:v1:user:user-1'));
});

test('deletes the profile, billing record, and Supabase user for a free account', async () => {
  const { context, kv } = await setup();
  const fetchStub = stubFetch(() => new Response('{}', { status: 200 }));
  try {
    const response = await onRequest(context);
    assert.equal(response.status, 200);
    assert.deepEqual(await response.json(), { ok: true });
  } finally { fetchStub.restore(); }
  assert.equal(kv.store.has('profile:v1:user:user-1'), false);
  assert.equal(kv.store.has('profile:v1:user:someone-else'), true);
  assert.equal(fetchStub.calls.length, 1);
  assert.equal(fetchStub.calls[0].url, 'https://proj.supabase.co/auth/v1/admin/users/user-1');
  assert.equal(fetchStub.calls[0].method, 'DELETE');
  assert.equal(fetchStub.calls[0].headers.apikey, 'service-key');
});

test('cancels an active Pro subscription before deleting anything', async () => {
  const { context, kv } = await setup({ billing: { plan: 'pro', status: 'active', subscriptionId: 'sub_123' } });
  const fetchStub = stubFetch(() => new Response('{}', { status: 200 }));
  try {
    assert.equal((await onRequest(context)).status, 200);
  } finally { fetchStub.restore(); }
  assert.equal(fetchStub.calls[0].url, 'https://api.stripe.com/v1/subscriptions/sub_123');
  assert.equal(fetchStub.calls[0].method, 'DELETE');
  assert.equal(kv.store.has('billing:user:user-1'), false);
});

test('a failed Stripe cancellation keeps the account intact', async () => {
  const { context, kv } = await setup({ billing: { plan: 'pro', status: 'active', subscriptionId: 'sub_123' } });
  const fetchStub = stubFetch(() => new Response('{}', { status: 500 }));
  try {
    assert.equal((await onRequest(context)).status, 502);
  } finally { fetchStub.restore(); }
  assert.equal(fetchStub.calls.length, 1);
  assert.ok(kv.store.has('profile:v1:user:user-1'));
  assert.ok(kv.store.has('billing:user:user-1'));
});

test('a failed Supabase deletion reports an error so the user can retry', async () => {
  const { context } = await setup();
  const fetchStub = stubFetch(() => new Response('{}', { status: 500 }));
  try {
    assert.equal((await onRequest(context)).status, 502);
  } finally { fetchStub.restore(); }
});
