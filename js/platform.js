/* Platform shell detection. Loaded before app.js.

   On the web this reports `isNative: false` and changes nothing. Inside the
   Capacitor iOS/Android shells (window.Capacitor is injected by the native
   bridge before any page script runs) it:
   - points API calls at the production Cloudflare Pages origin, because the
     bundled app is served from capacitor://localhost or https://localhost;
   - hands GitHub sign-in to the system browser and receives the callback on
     the app's custom URL scheme;
   - turns off web-only monetization: AdSense is a web product, and the
     stores' payment rules do not allow steering to Stripe checkout from
     inside the app. Pro bought on the web still unlocks after sign-in. */
const DeckedPlatform = (() => {
  const PRODUCTION_ORIGIN = 'https://decked.pages.dev';
  const APP_ID = 'com.vinitasher.decked';
  const AUTH_CALLBACK_URL = `${APP_ID}://auth-callback`;

  const cap = typeof window !== 'undefined' ? window.Capacitor : undefined;
  const isNative = Boolean(cap && typeof cap.isNativePlatform === 'function' && cap.isNativePlatform());
  const name = isNative && typeof cap.getPlatform === 'function' ? cap.getPlatform() : 'web';

  if (isNative && typeof document !== 'undefined' && document.documentElement) {
    document.documentElement.classList.add('native-app', `native-${name}`);
  }

  function plugin(pluginName) {
    return isNative && cap.Plugins ? cap.Plugins[pluginName] : undefined;
  }

  /* Parses the Supabase implicit-flow callback (tokens in the fragment,
     errors in the fragment or query) from a deep link URL. Returns null when
     the URL is not this app's auth callback. */
  function parseAuthCallback(url) {
    const value = String(url || '');
    if (!value.startsWith(AUTH_CALLBACK_URL)) return null;
    const hashIndex = value.indexOf('#');
    const queryIndex = value.indexOf('?');
    const fragment = new URLSearchParams(hashIndex >= 0 ? value.slice(hashIndex + 1) : '');
    const query = new URLSearchParams(queryIndex >= 0
      ? value.slice(queryIndex + 1, hashIndex > queryIndex ? hashIndex : undefined) : '');
    const error = fragment.get('error_description') || fragment.get('error')
      || query.get('error_description') || query.get('error') || '';
    return {
      accessToken: fragment.get('access_token') || '',
      refreshToken: fragment.get('refresh_token') || '',
      error
    };
  }

  return {
    isNative,
    name,
    productionOrigin: PRODUCTION_ORIGIN,
    authCallbackUrl: AUTH_CALLBACK_URL,
    /* Web-only features. Both are false in the store builds. */
    allowsWebCheckout: !isNative,
    allowsWebAds: !isNative,
    parseAuthCallback,

    async openExternal(url) {
      const browser = plugin('Browser');
      if (browser && typeof browser.open === 'function') {
        await browser.open({ url, presentationStyle: 'popover' });
      } else {
        window.location.href = url;
      }
    },

    async closeExternal() {
      const browser = plugin('Browser');
      if (browser && typeof browser.close === 'function') {
        try { await browser.close(); } catch (_) { /* already closed (Android) */ }
      }
    },

    /* Calls handler(url) for each deep link that opens the app. */
    onAppUrlOpen(handler) {
      const app = plugin('App');
      if (!app || typeof app.addListener !== 'function') return;
      app.addListener('appUrlOpen', event => handler(event && event.url));
    }
  };
})();

if (typeof module !== 'undefined' && module.exports) module.exports = DeckedPlatform;
