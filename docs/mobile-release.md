# Mobile release runbook (iOS and Android)

How to build, test, and ship the Decked store apps. Product scope and policy
decisions are in [PRDs/mobile-app-launch.md](../PRDs/mobile-app-launch.md);
background and vendor links are in [CAPACITOR_READINESS.md](CAPACITOR_READINESS.md).

Store rules change often. Re-check the linked Apple and Google pages before
each submission.

## What is in the repository

| Path | What it is |
| --- | --- |
| `capacitor.config.json` | App id `com.vinitasher.decked`, name Decked, `webDir: .native-dist` |
| `scripts/build-native.mjs` | Builds `.native-dist/` from the web app, with Supabase and Mermaid bundled |
| `ios/` | Xcode project (Swift Package Manager, iOS 16+) |
| `android/` | Android Studio project (min SDK 26, target SDK 37) |
| `resources/` | Icon and splash sources for `npm run cap:assets` |
| `js/platform.js` | Native detection and the few native-only behaviours |
| `functions/api/_middleware.js` | CORS for `capacitor://localhost` and `https://localhost` |
| `functions/api/account.js` | In-app account deletion |

The app id is also the bundle ID, the Android application ID, and the sign-in
URL scheme. Change it before you create store records, not after: it is in
`capacitor.config.json`, `js/platform.js`, `ios/App/App/Info.plist`,
`ios/App/App.xcodeproj/project.pbxproj`, `android/app/build.gradle`,
`android/app/src/main/res/values/strings.xml`, and the `MainActivity`
package under `android/app/src/main/java/`.

## Build and run

Prerequisites: Node 24+ (the Capacitor CLI requires it), Xcode 26+ on macOS
for iOS, Android Studio with an SDK and emulator for Android.

```sh
npm install
npm run cap:sync        # builds .native-dist/ and copies it into both projects
npm run cap:ios         # sync, then open Xcode; press Run
npm run cap:android     # sync, then open Android Studio; press Run
```

Run `npm run cap:sync` after every web change. Run `npm run cap:assets` after
changing anything in `resources/`.

## Owner checklist

These steps need your accounts, devices, or decisions. Code cannot do them.

### Before the first build

- [ ] Confirm the app id `com.vinitasher.decked` and the name "Decked", or
      tell Claude the replacement before any store record exists.
- [ ] Supabase → Authentication → URL Configuration → Redirect URLs: add
      `com.vinitasher.decked://auth-callback`.
- [ ] Cloudflare Pages → Settings → Environment variables: add the secret
      `SUPABASE_SERVICE_ROLE_KEY` (Supabase → Project Settings → API →
      `service_role`). Account deletion returns 503 until it is set.
- [ ] Deploy the web app (`./deploy.sh`) so the CORS middleware and
      `/api/account` are live. The apps call production.

### Device test (both platforms)

- [ ] Fresh install starts offline and shows the Play home.
- [ ] Play a session, earn XP, open the world map, fight a boss.
- [ ] Sign in with GitHub: the browser sheet opens and returns to the app
      signed in. Cancel also returns cleanly.
- [ ] Pro account signed in on the phone shows Pro; a free account sees no
      Upgrade button anywhere and no ad.
- [ ] Delete account works and signs you out.
- [ ] Send feedback works (Turnstile may reject the app origin; tell Claude
      if it does).
- [ ] Notch, home indicator, rotation, dark mode, Android back button.

### iOS (App Store)

- [ ] Enroll in the [Apple Developer Program](https://developer.apple.com/programs/)
      ($99/year).
- [ ] In Xcode, select the App target → Signing & Capabilities → your team.
      Xcode creates the bundle ID and profiles.
- [ ] App Store Connect → new app with bundle ID `com.vinitasher.decked`.
- [ ] Product → Archive → Distribute → App Store Connect. Test through
      TestFlight on a real iPhone.
- [ ] Listing: description, keywords, category (Education), support URL,
      privacy policy URL `https://decked.pages.dev/privacy`, screenshots
      for 6.9" iPhone (and iPad if you keep iPad support), age rating.
- [ ] App Privacy: identifiers (device ID), user ID and email (sign-in),
      usage data (progress), purchases (Pro status). Linked to the user, not
      used for tracking. No ads data in the app.
- [ ] Review notes: the app works without an account; Pro is a web
      subscription and the app has no purchase flow; account deletion is
      next to Sign out. Offer a GitHub test account if they want to sign in.

### Android (Google Play)

- [ ] Create a [Play Console](https://play.google.com/console) account
      ($25 once) and complete identity verification.
- [ ] New personal accounts must run a closed test with at least 12 testers
      opted in for 14 days in a row before production access
      ([details](https://support.google.com/googleplay/android-developer/answer/14151465)).
      Start this early.
- [ ] Android Studio → Build → Generate Signed App Bundle. Create an upload
      key and keep the keystore and passwords somewhere safe, outside the
      repository. Enroll in Play App Signing.
- [ ] Listing: description, icon (512px, from `resources/icon-only.png`),
      feature graphic (1024×500), phone screenshots, category, privacy policy
      URL, contact email.
- [ ] Data safety form: same data as the iOS App Privacy answers. Declare
      account deletion with the in-app path and the web path
      (`https://decked.pages.dev`, Delete account next to Sign out).
- [ ] Content rating questionnaire and target audience (not for children).

## Store policy notes

- **No purchase flow in the apps.** Upgrade buttons are not rendered and
  `upgradeToPro()` returns early when `DeckedPlatform.allowsWebCheckout` is
  false. Do not add text that tells app users to buy on the website: outside
  the US App Store that breaks Apple 3.1.1 and 3.1.3.
- **No ads in the apps.** `DeckedPlatform.allowsWebAds` is false. AdSense is
  for websites; app ads need AdMob or the WebView API for Ads and, on iOS,
  App Tracking Transparency.
- **Sign in with Apple** (guideline 4.8) may be requested. Supabase supports
  an Apple provider if needed.

## Updating the apps

Web changes reach the apps only through a new store build: run
`npm run cap:sync`, bump the version (Xcode: Version and Build; Android:
`versionCode` and `versionName` in `android/app/build.gradle`), archive, and
upload. API, card, wiki, and sandbox content changes reach the apps
immediately through Cloudflare.

When upgrading Capacitor, keep `@capacitor/core`, `cli`, `ios`, and
`android` on the same version and follow the
[Capacitor update guides](https://capacitorjs.com/docs/updating).
