# Mobile App Launch Implementation Plan

PRD: [mobile-app-launch.md](mobile-app-launch.md)

## Technical Approach

Wrap the existing static app with Capacitor 9 and commit the generated
`ios/` and `android/` projects. A small `js/platform.js` module, loaded before
every other script, detects the native bridge and exposes the few behaviours
that differ in the apps. Everything else in the app is shared.

`scripts/build-native.mjs` builds `.native-dist/` (Capacitor `webDir`) from
the same files `build.sh` uses for Cloudflare Pages, then vendors the two CDN
scripts from `node_modules` and points the pretty `/privacy` URL at
`privacy.html`. `sw.js` and `ads.txt` are left out.

A Pages Functions middleware (`functions/api/_middleware.js`) adds CORS for
the two native origins and answers their preflights. A new
`DELETE /api/account` endpoint provides the account deletion both stores
require.

## Expected Changes

- `package.json`, `package-lock.json`: Capacitor 9 core, CLI, iOS, Android,
  `@capacitor/app` (deep links, Android back button), `@capacitor/browser`
  (sign-in sheet), `@capacitor/assets` (icons); Supabase and Mermaid as
  vendored dependencies.
- `capacitor.config.json`: app id `com.vinitasher.decked`, name Decked,
  `webDir: .native-dist`, no `server.url`.
- `ios/`, `android/`: generated projects, custom URL scheme registered in
  `Info.plist` and `AndroidManifest.xml`, generated icons and splash screens.
- `resources/`: 1024px icon, adaptive-icon layers, and splash sources.
- `js/platform.js`: native detection, production API origin, auth callback
  parsing, Browser and App plugin wrappers, monetization flags.
- `js/app.js`: native `SERVER_BASE`; `upgradeButton()` helper so purchase
  buttons disappear in the apps; ads gated; native GitHub sign-in and deep
  link handler; `deleteAccount()`.
- `index.html`: `platform.js` first, `viewport-fit=cover`, no service worker
  in the apps.
- `css/style.css`: safe-area insets, native tap tweaks, delete-account link.
- `functions/api/_middleware.js`, `functions/api/account.js`.
- `privacy.html`, `docs/pro-setup.md`, `docs/CAPACITOR_READINESS.md`,
  `docs/mobile-release.md`, `README.md`.
- `tests/native-app.test.mjs`, `tests/api-account.test.mjs`, and the upgrade
  notice assertions in `tests/pro-ui.test.mjs`.

## Testing Strategy

- Unit tests run `platform.js` in a VM with and without a fake Capacitor
  bridge, parse auth callbacks, and check plugin wiring.
- Middleware tests cover native preflights, native responses, and that other
  origins pass through untouched.
- Account tests cover auth, missing configuration, Stripe cancellation first,
  failure ordering, and the Supabase admin call.
- Source checks pin the native `SERVER_BASE` order, hidden purchase buttons,
  gated ads, deep link registration in both native projects, and the
  vendored script rewrite.
- A headless Chromium run of `.native-dist` with a fake iOS bridge confirmed:
  API calls go to `https://decked.pages.dev`, no upgrade buttons, the ad slot
  stays hidden, no service worker registers, Supabase and Mermaid load from
  the bundle, and no page errors.
- Device builds, signing, and store review are owner steps; see the runbook.

## Rollout And Compatibility

The web build is unchanged apart from safe-area padding, the
delete-account link, and the CORS middleware, which only acts on the two
native origins. `SUPABASE_SERVICE_ROLE_KEY` must be set before account
deletion works; until then the endpoint returns 503 with a clear message.

The Capacitor CLI needs Node 24 or later. The rest of the repository still
runs on Node 22.

## Risks

- **App review.** Apple may ask for Sign in with Apple (4.8) or question a
  wrapped web app (4.2, minimum functionality). The game loop, offline
  bundle, and account features are the answer to 4.2.
- **Turnstile in the apps** may reject the local origin; feedback would fail
  until handled.
- **Bundled code updates** need a store release. API and content changes
  still ship instantly through Cloudflare.
- **`localStorage` eviction** on iOS is rare for installed apps but possible.
  Signed-in progress is also on the server.
