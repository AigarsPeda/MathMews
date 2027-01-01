# Zinika release checklist

## Apple first

See the [launch settings](release/ios/README.md), [listing](release/ios/App-Store.md), [App Privacy](release/ios/App-Privacy.md), [purchases](release/ios/Purchases.md) and [App Review notes](release/ios/Review-notes.txt).

- [x] Local iOS sandbox build has a publisher, support email, RevenueCat public key and Apple sign-in enabled.
- [x] Built and verified the local Apple Distribution archive for iOS 1.0.0 (2). Checked the TEST icon, Apple sign-in entitlement, sandbox wallet selection, coin pack IDs, native launch resources, matching crash symbols and exclusion of private keys. No upload.
- [ ] Confirm release countries and set public values for remote EAS builds.
- [x] Registered `com.mathmews.app`, enabled Sign in with Apple and created the App Store Connect app.
- [x] Renamed the App Store Connect draft, its three coin pack references and descriptions, the RevenueCat project and Apple integration, and the Supabase project to Zinika. The bundle, product and service IDs are unchanged.
- [ ] Complete Apple banking and tax forms. Verify Paid Apps Agreement is Active before App Store sandbox checkout. Complete applicable trader verification before EU distribution.
- [x] Enabled Apple in Supabase Authentication for `com.mathmews.app` and enabled manual identity linking.
- [x] Configured `APPLE_TEAM_ID`, `APPLE_KEY_ID`, `APPLE_CLIENT_ID` and `APPLE_PRIVATE_KEY` in Supabase Edge Function Secrets for account deletion.
- [ ] Test Apple linking, cancellation, recovery and revocation on a physical iPhone using a disposable account.
- [x] Created 100, 500 and 1200 coin consumables in App Store Connect. Latvia only, priced at €0.99, €3.99 and €7.99 respectively.
- [x] RevenueCat validated the App Store purchase key. All three consumables are mapped in `CoinPacksTEST`. Supabase allows `appfac51ced58` for sandbox only.
- [x] Set the App Store Connect sandbox server URL to the RevenueCat Apple notification endpoint. Verified the saved URL after reloading the page.
- [x] Apple returned `SUCCESS` for a sandbox `TEST` notification. RevenueCat showed receipt on 2026-12-26 at 08:10 UTC.
- [ ] Before launch, configure production notifications and allow production receipts only after acceptance.
- [x] Prepared the local English, Latvian and Russian website, support, privacy and account deletion pages with confirmed contacts and current retention behaviour. The live site still needs an approved deployment.
- [ ] Confirm legal bases, retention and deletion timeframes and ownership verification. Verify support email handling, then publish the reviewed pages and check the production URLs.
- [ ] Review SDK data collection, parent gates and child privacy for ages 6 and older. Decide Kids category eligibility; complete App Privacy and age-rating declarations.
- [x] Prepared en-GB, en-US and ru store metadata, Latvian marketing copy, product translations, screenshots plan, reviewer notes and draft App Privacy answers. No submission.
- [x] Compiled and verified both iOS store JS profiles locally with the same Metro cache. Xcode resolves the production AppIcon, team, Apple Distribution identity and App Store provisioning profile.
- [x] Checked the 16 manifests in the previous signed TEST archive. Added the app's linked account, email, gameplay and purchase disclosures to Expo and the local Xcode workspace. Confirmed the Apple entitlement and native language list.
- [ ] Capture real iPhone/iPad and consumable review screenshots. Confirm the review phone number, listing availability and proposed categories. Review the final production archive's privacy manifests, permissions and crash symbols.
- [ ] Verify App Review sandbox transaction handling in the release build. Keep sandbox receipts out of the production wallet.
- [ ] Test a `store-sandbox` build through TestFlight on physical devices: repeat purchases, cancellation, pending approval, refunds, duplicate delivery, app-kill recovery, account recovery and deletion.
- [ ] Repeat `npm run release:ios:check` and `npm run release:ios:bundles` on the release revision. Build the final archive with `npm run ios:archive:production` after acceptance. Submit with the initial coin products only after separate approval.

## Google and Android

- [ ] Enroll in [Google Play Console](https://support.google.com/googleplay/android-developer/answer/6112435), complete verification and create the app with package `com.mathmews.app`.
- [ ] Configure Google OAuth branding, support contact and test users. Create a **Web application** OAuth client with redirect URI `https://jcfppquntstgxubtlvqo.supabase.co/auth/v1/callback`.
- [ ] Enable Google in Supabase Authentication and save its Client ID/Secret there. Allow `mathmews://auth/callback` in Supabase redirect URLs; enable manual identity linking.
- [ ] Enable `EXPO_PUBLIC_GOOGLE_AUTH_ENABLED=true` in a test build. Test linking, cancellation, same-platform recovery, wallet preservation and deletion before release enablement.
- [ ] Create the same three coin products in Play Console. Connect Google billing credentials and real-time notifications to RevenueCat; configure its offering and backend app allowlist. Set `EXPO_PUBLIC_REVENUECAT_ANDROID_API_KEY=goog_...` in `.env` and EAS.
- [ ] Complete Data safety, target audience/Families, age rating, app access, listing and screenshots. Use the finalized privacy/support/deletion pages.
- [ ] Build a signed AAB with Play App Signing. Check final permissions and native-library compatibility; test on a 16 KB Android environment.
- [ ] Test `store-sandbox` builds through Play with license testers and physical devices, covering the purchase/recovery/deletion scenarios above. New personal accounts require [12 closed-test participants for 14 continuous days](https://support.google.com/googleplay/android-developer/answer/14151465) before applying for production access.
- [ ] Run `npm run release:check -- --platform android`. Build with `production` after acceptance, verify production configuration and submit.

## Already implemented

- [x] Server wallet, purchase ledger, refunds, admin coin adjustments and app balance synchronization. Admin SQL examples: [Supabase operations](supabase/README.md).
- [x] RevenueCat Test Store webhook and manual purchase reconciliation deployed and tested; duplicate replay preserves the balance.
- [x] Account-isolated saves and gated recovery controls prepared. Anonymous account deletion passed live Supabase/RevenueCat testing; linked Apple/Google acceptance remains above.
- [x] Local release preparation passed 133 backend and configuration tests, TypeScript, lint on the changed files and locale checks. Final store billing and signed-device acceptance remain outstanding.

## Keep unchanged

- Use the existing Supabase project with separate sandbox/production rows and phone storage. No Docker or additional database.
- Keep Cron disabled and reconciliation manual. Do not save a service-role credential in Vault without a new explicit request.
- Keep unknown credentials as commented placeholders. Private keys stay server-side; only public configuration uses `EXPO_PUBLIC_`.

https://aigarspeda.github.io/MathMews/index.html
