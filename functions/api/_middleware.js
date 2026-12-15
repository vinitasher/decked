/* Cloudflare Pages middleware for every /api/* route.

   The Capacitor iOS and Android apps load their bundled UI from a local
   origin and call this API cross-origin. This adds CORS headers for those
   two origins only, and answers their preflight requests (Authorization,
   X-Device-Id, and JSON bodies all trigger one). Web requests are same-origin
   and pass through unchanged. */

export const NATIVE_APP_ORIGINS = new Set([
  'capacitor://localhost', // iOS WKWebView
  'https://localhost'      // Android WebView
]);

const ALLOWED_METHODS = 'GET, POST, PUT, DELETE, OPTIONS';
const ALLOWED_HEADERS = 'Authorization, Content-Type, X-Device-Id';

export function corsHeaders(origin) {
  return {
    'Access-Control-Allow-Origin': origin,
    'Access-Control-Allow-Methods': ALLOWED_METHODS,
    'Access-Control-Allow-Headers': ALLOWED_HEADERS,
    'Access-Control-Max-Age': '86400'
  };
}

export async function onRequest(context) {
  const { request } = context;
  const origin = request.headers.get('Origin');
  const allowed = Boolean(origin) && NATIVE_APP_ORIGINS.has(origin);

  if (request.method === 'OPTIONS' && allowed) {
    return new Response(null, { status: 204, headers: { ...corsHeaders(origin), Vary: 'Origin' } });
  }

  const response = await context.next();
  if (!allowed) return response;

  const withCors = new Response(response.body, response);
  for (const [name, value] of Object.entries(corsHeaders(origin))) withCors.headers.set(name, value);
  withCors.headers.append('Vary', 'Origin');
  return withCors;
}
