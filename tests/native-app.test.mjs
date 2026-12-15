import assert from 'node:assert/strict';
import { readFile } from 'node:fs/promises';
import test from 'node:test';
import vm from 'node:vm';

import { onRequest, NATIVE_APP_ORIGINS } from '../functions/api/_middleware.js';
import { rewriteIndexHtml, rewritePrivacyHtml, VENDOR_SCRIPTS } from '../scripts/build-native.mjs';

const read = path => readFile(new URL(`../${path}`, import.meta.url), 'utf8');
const [platformSource, app, html, privacy, capConfigText, androidManifest, androidStrings, iosPlist] = await Promise.all([
  read('js/platform.js'), read('js/app.js'), read('index.html'), read('privacy.html'),
  read('capacitor.config.json'), read('android/app/src/main/AndroidManifest.xml'),
  read('android/app/src/main/res/values/strings.xml'), read('ios/App/App/Info.plist')
]);
const capConfig = JSON.parse(capConfigText);

function loadPlatform(capacitor) {
  const classes = new Set();
  const window = { Capacitor: capacitor, location: { href: '' } };
  const document = { documentElement: { classList: { add: (...names) => names.forEach(n => classes.add(n)) } } };
  const context = vm.createContext({ window, document, URLSearchParams });
  vm.runInContext(`${platformSource}\nthis.DeckedPlatform = DeckedPlatform;`, context);
  return { platform: context.DeckedPlatform, classes, window };
}

function nativeCapacitor(platform, plugins = {}) {
  return { isNativePlatform: () => true, getPlatform: () => platform, Plugins: plugins };
}

test('platform.js reports the web unchanged when no native bridge exists', () => {
  const { platform, classes } = loadPlatform(undefined);
  assert.equal(platform.isNative, false);
  assert.equal(platform.name, 'web');
  assert.equal(platform.allowsWebCheckout, true);
  assert.equal(platform.allowsWebAds, true);
  assert.equal(classes.size, 0);
});

test('platform.js detects the iOS and Android shells and turns off web monetization', () => {
  for (const name of ['ios', 'android']) {
    const { platform, classes } = loadPlatform(nativeCapacitor(name));
    assert.equal(platform.isNative, true);
    assert.equal(platform.name, name);
    assert.equal(platform.productionOrigin, 'https://decked.pages.dev');
    assert.equal(platform.allowsWebCheckout, false);
    assert.equal(platform.allowsWebAds, false);
    assert.deepEqual([...classes], ['native-app', `native-${name}`]);
  }
});

test('the auth callback scheme matches the Capacitor app id and both native projects', () => {
  const { platform } = loadPlatform(nativeCapacitor('ios'));
  assert.equal(platform.authCallbackUrl, `${capConfig.appId}://auth-callback`);
  assert.match(androidStrings, new RegExp(`<string name="custom_url_scheme">${capConfig.appId.replaceAll('.', '\\.')}</string>`));
  assert.match(androidManifest, /<data android:scheme="@string\/custom_url_scheme" android:host="auth-callback" \/>/);
  assert.match(androidManifest, /android\.intent\.category\.BROWSABLE/);
  assert.match(iosPlist, /<key>CFBundleURLSchemes<\/key>\s*<array>\s*<string>com\.vinitasher\.decked<\/string>/);
});

test('parseAuthCallback reads Supabase implicit-flow tokens and errors', () => {
  const { platform } = loadPlatform(nativeCapacitor('android'));
  const base = platform.authCallbackUrl;
  assert.equal(platform.parseAuthCallback('https://decked.pages.dev/#access_token=a'), null);
  assert.equal(platform.parseAuthCallback(''), null);
  assert.deepEqual({ ...platform.parseAuthCallback(`${base}#access_token=at&refresh_token=rt&expires_in=3600`) },
    { accessToken: 'at', refreshToken: 'rt', error: '' });
  assert.equal(platform.parseAuthCallback(`${base}?error=access_denied&error_description=User+cancelled`).error, 'User cancelled');
  assert.equal(platform.parseAuthCallback(`${base}#error=server_error`).error, 'server_error');
});

test('openExternal and onAppUrlOpen use the Browser and App plugins', async () => {
  const calls = [];
  const plugins = {
    Browser: { open: async options => calls.push(['open', options.url]), close: async () => calls.push(['close']) },
    App: { addListener: (event, cb) => { calls.push(['listen', event]); cb({ url: 'x://y' }); } }
  };
  const { platform } = loadPlatform(nativeCapacitor('ios', plugins));
  await platform.openExternal('https://github.com/login');
  await platform.closeExternal();
  let received = '';
  platform.onAppUrlOpen(url => { received = url; });
  assert.deepEqual(calls, [['open', 'https://github.com/login'], ['close'], ['listen', 'appUrlOpen']]);
  assert.equal(received, 'x://y');
});

test('index.html loads platform.js first, covers the notch, and skips the service worker natively', () => {
  const platformIndex = html.indexOf('<script src="js/platform.js"></script>');
  assert.ok(platformIndex >= 0);
  assert.ok(platformIndex < html.indexOf('src="js/cards.js"'));
  assert.ok(platformIndex < html.indexOf('src="js/app.js"'));
  assert.match(html, /<meta name="viewport" content="[^"]*viewport-fit=cover/);
  assert.match(html, /if \('serviceWorker' in navigator && !DeckedPlatform\.isNative\)/);
});

test('app.js routes native API calls to production before the localhost dev rule', () => {
  assert.match(app, /const SERVER_BASE = IS_NATIVE_APP \? DeckedPlatform\.productionOrigin\s*: window\.location\.hostname === 'localhost'/);
});

test('app.js hides purchase buttons and ads in the store builds', () => {
  assert.match(app, /function upgradeButton\(label, classes = 'btn btn-sm btn-primary'\) \{\s*if \(IS_NATIVE_APP && !DeckedPlatform\.allowsWebCheckout\) return '';/);
  assert.match(app, /async upgradeToPro\(\) \{\s*const banner = [^;]+;\s*if \(IS_NATIVE_APP && !DeckedPlatform\.allowsWebCheckout\) return;/);
  assert.equal((app.match(/onclick="APP\.upgradeToPro\(\)"/g) || []).length, 1, 'every upgrade button goes through upgradeButton()');
  assert.match(app, /const adsAllowed = !IS_NATIVE_APP \|\| DeckedPlatform\.allowsWebAds;/);
  assert.match(app, /FreeAds\.render\(appConfig\.adsense, adsAllowed && /);
});

test('app.js signs in natively through the system browser and the deep link', () => {
  assert.match(app, /if \(IS_NATIVE_APP\) return signInGithubNative\(\);/);
  assert.match(app, /options: \{ redirectTo: DeckedPlatform\.authCallbackUrl, skipBrowserRedirect: true \}/);
  assert.match(app, /if \(IS_NATIVE_APP\) DeckedPlatform\.onAppUrlOpen\(handleNativeAuthCallback\);/);
  assert.match(app, /supabaseClient\.auth\.setSession\(\{\s*access_token: callback\.accessToken,\s*refresh_token: callback\.refreshToken/);
});

test('capacitor.config.json bundles .native-dist and never points at a live server', () => {
  assert.equal(capConfig.appName, 'Decked');
  assert.equal(capConfig.webDir, '.native-dist');
  assert.equal(capConfig.server, undefined);
});

test('build-native vendors CDN scripts and fixes root-relative links', () => {
  const out = rewriteIndexHtml(html);
  for (const { cdn, to } of VENDOR_SCRIPTS) {
    assert.ok(!out.includes(cdn), `${cdn} should be vendored`);
    assert.ok(out.includes(`<script src="${to}"></script>`));
  }
  assert.ok(!out.includes('href="/privacy"'));
  assert.ok(out.includes('href="privacy.html"'));
  assert.ok(!rewritePrivacyHtml(privacy).includes('href="/"'));
  assert.throws(() => rewriteIndexHtml('<html></html>'), /no longer loads/);
});

function context(method, origin, nextResponse = new Response('{"ok":true}', { headers: { 'Content-Type': 'application/json' } })) {
  const headers = new Headers(origin ? { Origin: origin } : {});
  let nextCalled = false;
  return {
    ctx: {
      request: new Request('https://decked.pages.dev/api/quota', { method, headers }),
      next: async () => { nextCalled = true; return nextResponse; }
    },
    wasNextCalled: () => nextCalled
  };
}

test('API middleware answers native preflights without calling the route', async () => {
  for (const origin of NATIVE_APP_ORIGINS) {
    const { ctx, wasNextCalled } = context('OPTIONS', origin);
    const response = await onRequest(ctx);
    assert.equal(response.status, 204);
    assert.equal(response.headers.get('Access-Control-Allow-Origin'), origin);
    assert.match(response.headers.get('Access-Control-Allow-Headers'), /Authorization/);
    assert.match(response.headers.get('Access-Control-Allow-Headers'), /X-Device-Id/);
    assert.match(response.headers.get('Access-Control-Allow-Methods'), /PUT/);
    assert.equal(wasNextCalled(), false);
  }
});

test('API middleware adds CORS headers for native origins only', async () => {
  const native = context('GET', 'capacitor://localhost');
  const nativeResponse = await onRequest(native.ctx);
  assert.equal(nativeResponse.headers.get('Access-Control-Allow-Origin'), 'capacitor://localhost');
  assert.match(nativeResponse.headers.get('Vary'), /Origin/);
  assert.equal(await nativeResponse.text(), '{"ok":true}');

  const original = new Response('x');
  for (const origin of ['https://evil.example', null]) {
    const other = context('GET', origin, original);
    assert.equal(await onRequest(other.ctx), original);
  }
  const foreignPreflight = context('OPTIONS', 'https://evil.example', original);
  assert.equal(await onRequest(foreignPreflight.ctx), original);
});

test('signed-in users can delete their account from the account bar', () => {
  assert.match(app, /onclick="APP\.deleteAccount\(\)">Delete account<\/button>/);
  assert.match(app, /async deleteAccount\(\) \{/);
  assert.match(app, /fetch\(`\$\{SERVER_BASE\}\/api\/account`, \{\s*method: 'DELETE'/);
});
