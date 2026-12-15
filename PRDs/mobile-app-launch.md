# Mobile App Launch (iOS and Android)

Source issue: Direct user request (no tracked issue)
Implementation plan: [mobile-app-launch-plan.md](mobile-app-launch-plan.md)
Release runbook: [docs/mobile-release.md](../docs/mobile-release.md)
Status: Code complete; store submission pending owner steps

## Goal

Put Decked in the App Store and Google Play as a real app, so learners can
find it in the store, keep it on the home screen, and play the daily loop
(Play, quests, world map, bosses, Strikes) without opening a browser.

The web app stays the primary product. The store apps are the same
HTML/CSS/JavaScript bundled into Capacitor shells, as recommended in
[CAPACITOR_READINESS.md](../docs/CAPACITOR_READINESS.md). There is no UI
rewrite and no separate mobile codebase.

## Functionality

- **Same app, bundled.** The iOS and Android apps ship the current web UI
  inside the app package. They start without a network connection, with
  Supabase and Mermaid bundled instead of loaded from a CDN.
- **Same backend.** The apps call the production Cloudflare Pages API at
  `https://decked.pages.dev/api/*`. The API allows the two native origins
  (`capacitor://localhost` on iOS, `https://localhost` on Android) through
  CORS. Web traffic is unchanged.
- **Same progress.** Anonymous play keeps its device identifier. Signing in
  with GitHub syncs progress and Pro across the web and both apps.
- **Sign-in through the system browser.** GitHub sign-in opens in an in-app
  system browser sheet (SFSafariViewController / Custom Tabs), then returns
  to the app on `com.vinitasher.decked://auth-callback`.
- **In-app account deletion.** Signed-in users can delete their account from
  the account bar on web and in the apps. It cancels any Pro subscription and
  removes the synced profile, Pro record, and Supabase user.
- **Notch and home-indicator safe areas** are respected on both platforms.

## Store policy decisions

| Area | Decision for v1 | Why |
| --- | --- | --- |
| Ads (AdSense) | Off in the apps. Web unchanged. | AdSense is licensed for websites. Ads in an app need AdMob or Google's WebView API for Ads, plus an App Tracking Transparency prompt on iOS. Not worth it for v1. |
| Pro purchase (Stripe) | No purchase buttons or checkout links in the apps. Pro bought on the web unlocks after sign-in. | Apple 3.1.1 and Google Play Payments policy require their billing for digital features bought in the app. Showing Pro to existing subscribers is allowed (Apple 3.1.3(b), multiplatform services). |
| Account deletion | Added in-app, on web too. | Apple 5.1.1(v) and Google Play's account-deletion policy require it for apps with sign-in. |
| Sign in with Apple | Not added in v1. Flagged as a review risk. | Apple 4.8 asks apps that use a third-party login to also offer an equivalent privacy-focused login. Decked works without an account, which helps, but review may still ask. |
| Encryption export | `ITSAppUsesNonExemptEncryption = false` | The app uses only standard HTTPS. |

## Use Cases

- A learner finds Decked in the App Store, installs it, and plays a session
  on the train with no account.
- A Pro subscriber who paid on the web signs in on their phone and gets Pro.
- A learner who no longer wants an account deletes it from the app.

## User Journey

1. The learner installs Decked from the store and opens it.
2. The Play home appears immediately from bundled assets.
3. They play; progress syncs to the server under their device identifier.
4. Optionally they tap Sign in with GitHub, approve in the browser sheet, and
   land back in the app signed in.
5. When the free daily limit is reached, the app says the allowance resets at
   midnight UTC. It does not offer an upgrade button.

## Non-Goals

- In-app purchases (StoreKit / Play Billing). Revisit when app usage justifies
  it; see Open Questions.
- Push notifications, haptics, widgets, or other native plugins.
- Ads in the apps.
- Moving storage from `localStorage` to native Preferences.
- An offline-first rewrite. API features still need a network, as on the web.

## Open Questions

1. **Pro in the apps.** Options: (a) keep web-only Pro (v1 default);
   (b) add a link to web checkout on the US App Store only, which Apple has
   allowed since May 2025, plus Google's US external-offer programs; (c) add
   StoreKit and Play Billing subscriptions with a server receipt check. The
   rules are moving; re-check before choosing.
2. **Sign in with Apple.** Add it through Supabase if review asks.
3. **Feedback form.** It uses Cloudflare Turnstile, which validates the page
   hostname. If Turnstile rejects the app's local origin, the form needs an
   app-specific path.
