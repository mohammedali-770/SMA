# MCF-01 findings: mobile project config, plugins, scripts, locales

Package files, all read in full from disk at the pinned tree with `cat -n`
(each blob recomputed with `git hash-object` and equal to `ledger.tsv`):
`apps/mobile/.env.example` (1-43), `.gitignore` (1-43), `README.md` (1-70),
`app.config.js` (1-59), `app.json` (1-120), `babel.config.js` (1-6),
`eas.json` (1-58), `google-services.json` (1-29), `locales/ar.json` (1-7),
`locales/en.json` (1-7), `metro.config.js` (1-9), `package.json` (1-79),
`plugins/withAndroidRtlLock.js` (1-97), `plugins/withAndroidRtlLock.test.ts`
(1-146), `public/index.html` (1-109), `scripts/export-web.js` (1-79),
`scripts/webExportSourceMaps.js` (1-224), `tsconfig.json` (1-30).

Method. Lenses §5.1 on every line, plus §5.5 (platform config, web export,
bilingual, session and storage). Executed locally only, nothing in the
working tree changed (checked with `git status` before and after):

- `npx vitest run --no-cache` on `apps/mobile/plugins/withAndroidRtlLock.test.ts`,
  `src/lib/webExportSourceMaps.test.ts`, `src/lib/sentryAndroidMapping.test.ts`,
  `src/lib/env.test.ts`, `src/lib/webIndexTemplate.test.ts`: 5 files, 52 tests,
  all pass, none skipped.
- `npx tsc --noEmit -p apps/mobile/tsconfig.json`: exit 0.
- `expo config --type introspect` and `--type public` (with and without
  `SENTRY_AUTH_TOKEN`) run in a scratch copy of the config files with
  `node_modules` symlinked, so no `.expo/` or native folder was created in the
  repository.
- A scratch Node probe of `addAndroidRtlLock` (F-MCF-01-001).
- The SDK 58 `MainApplication.kt` and `AndroidManifest.xml` read from
  `apps/mobile/node_modules/expo/template.tgz`, extracted into the scratchpad.

No database clone was needed: nothing in this package defines SQL. No
critical or high findings.

### F-MCF-01-001 The RTL-lock plugin can silently leave the lock out, although it says every failure is loud

- Severity: low
- Aspect: correctness, failure, truth of comments, tests
- Where: `apps/mobile/plugins/withAndroidRtlLock.js:64-81` (`addAndroidRtlLock`); `apps/mobile/plugins/withAndroidRtlLock.test.ts:101-112`
- Effective: no (the SDK 58 template today has a bare `loadReactNative(this)` line, so the insertion works)
- What is wrong: the guard counts occurrences of the substring `loadReactNative(this)` (line 65) and checks only that the first one sits after `override fun onCreate()` (line 66). The insertion itself (line 81) uses a stricter, line-anchored regex `^([ \t]*)loadReactNative\(this\)$`. When the line carries anything after the call (a Kotlin `;`, a trailing comment), the guard passes, the regex matches nothing, and the function returns the source with the import added and no `allowRTL` call. Nothing checks that the call was inserted. The comment at lines 55-56 says "Every failure below is loud on purpose. Silently skipping would ship a build that mirrors twice on Arabic-language phones." The scope check is also weaker than its message ("inside onCreate()"): a call in a later function also passes, and the lock is inserted there.
- Evidence: scratch probe calling the real export: `"loadReactNative(this)" callInserted= true`; `"loadReactNative(this);" callInserted= false changed= true`; `"loadReactNative(this) // start" callInserted= false changed= true`; a template whose only load call is in `fun later()` after an empty `onCreate()` gets the call inserted in `later()`. Against the real template (`expo/template.tgz` `MainApplication.kt:37`, `    loadReactNative(this)`) the insertion is correct, and the test fixture equals that template apart from the package line (diffed).
- How to reproduce or confirm: in Node, `require('apps/mobile/plugins/withAndroidRtlLock.js').addAndroidRtlLock(src, 'kt')` with `src` a minimal Kotlin class whose `onCreate()` contains `loadReactNative(this);`; the result does not contain `I18nUtil.instance.allowRTL(this, false)` and no error is thrown.
- Impact: only if a future Expo template, or a second plugin that edits `MainApplication.kt` first, changes that line. Then an Android build ships with native RTL allowed again, which the plugin header says mirrors the whole app twice on Arabic-language phones, and prebuild reports success.
- Confidence: confirmed for the code path; whether a future template triggers it is unknown.
- Suggested fix: after the replace, assert that the output contains the call exactly once immediately before the load line, and throw otherwise; add the trailing-text case to the "fails loudly" test.
- Live step implied: none until the next native build, which is an owner action under CLAUDE.md §5.

### F-MCF-01-002 Template-default Android permissions the app never uses reach the manifest; app.json does not block them

- Severity: low
- Aspect: platform config, permissions, documentation
- Where: `apps/mobile/app.json:37-42`; source of the extras `apps/mobile/node_modules/expo/template.tgz` `android/app/src/main/AndroidManifest.xml:6-10`
- Effective: yes (per `docs/GO_LIVE_READINESS.md` C7, the production AAB declares `SYSTEM_ALERT_WINDOW`)
- What is wrong: `app.json` lists four permissions, which adds them but removes nothing. The Expo SDK 58 prebuild template's main manifest already declares `SYSTEM_ALERT_WINDOW`, `VIBRATE`, `READ_EXTERNAL_STORAGE` and `WRITE_EXTERNAL_STORAGE` (both capped at `maxSdkVersion="32"`). No `android.blockedPermissions` entry exists, so they stay. The app has no overlay window or file-storage feature. GO_LIVE_READINESS C7 records `SYSTEM_ALERT_WINDOW` in the release bundle and says the attribution "could not be closed from the tree", naming only React Native's debug manifest. The template's main manifest, line 6, is the source in the tree.
- Evidence: `expo config --type introspect` on the package's config gives `android perms: INTERNET, SYSTEM_ALERT_WINDOW, VIBRATE, READ_EXTERNAL_STORAGE, WRITE_EXTERNAL_STORAGE, ACCESS_FINE_LOCATION, ACCESS_COARSE_LOCATION, POST_NOTIFICATIONS`. `grep -n uses-permission` on the extracted template manifest returns lines 4, 6, 7, 9 and 10 for exactly those entries.
- How to reproduce or confirm: extract `node_modules/expo/template.tgz`, read `package/android/app/src/main/AndroidManifest.xml:6`; run `expo config --type introspect --json` in a scratch copy and read `_internal.modResults.android.manifest`.
- Impact: the Play listing and the on-device permission list show "display over other apps", which a customer or a reviewer can reasonably question. There is no data exposure, and it is not a Play blocker (C7 says so).
- Confidence: confirmed for the resolved config; for the AAB, it rests on C7's reading of the built manifest.
- Suggested fix: add `SYSTEM_ALERT_WINDOW` (and, if wanted, the two storage permissions) to `android.blockedPermissions`, then confirm against the built AAB's merged manifest rather than the config. Correct C7's attribution.
- Live step implied: a new EAS build and store upload (owner action, CLAUDE.md §5).

### F-MCF-01-003 allowBackup false does not stop device-to-device transfer of the app's AsyncStorage on Android 12 and later

- Severity: low
- Aspect: data, session and storage, platform config
- Where: `apps/mobile/app.json:31`; no `dataExtractionRules` anywhere in the config
- Effective: unknown (manufacturer-dependent; not reproduced on a device)
- What is wrong: Android's Android 12 behaviour-change page says, for apps targeting 12 or higher, that "on devices from some device manufacturers, specifying `android:allowBackup="false"` does disable backups to Google Drive, but doesn't disable D2D transfers", and that only `android:dataExtractionRules` controls D2D. The resolved manifest has `allowBackup="false"` and no `dataExtractionRules`. The session tokens are safe here because native storage is the Android keystore (`src/lib/secureSessionStorage.ts:53-56`), and keystore keys do not migrate. But AsyncStorage on native still holds the first-run and consent-notice flags, the cart, the pending checkout session and the last payment method (`src/features/onboarding/firstRunStore.ts`, `notifications/consentNoticeStore.ts`, `checkout/pendingSessionStore.ts`, `checkout/lastPaymentMethodStore.ts`, `store/CartProvider.tsx`).
- Evidence: introspect output `{'android:allowBackup': 'false', 'android:supportsRtl': 'true'}` with no `dataExtractionRules`; the quoted text from developer.android.com/about/versions/12/behavior-changes-12, section "D2D transfer functionality changes".
- How to reproduce or confirm: on a device from an affected manufacturer, migrate a phone with the app installed using the vendor's transfer tool, then inspect whether the first-run flag survives (the consent screen does not appear on the new phone).
- Impact: on a transferred phone, the first-run consent screen (CLAUDE.md §7) may be skipped while the OS notification permission is not granted there, so push is never offered. A stale pending checkout session could also be restored. No cross-account exposure was found.
- Confidence: suspected; settled by a device test or by reading the AAB manifest.
- Suggested fix: add `dataExtractionRules` (and `fullBackupContent` for Android 11 and lower) that exclude all domains for both cloud backup and device transfer, via a config plugin.
- Live step implied: a new EAS build (owner action).

### F-MCF-01-004 The Android app name has no Arabic: the locale files carry only an `ios` block

- Severity: low
- Aspect: bilingual, platform config
- Where: `apps/mobile/locales/ar.json:2-6`, `apps/mobile/locales/en.json:2-6`, `apps/mobile/app.json:11-14`
- Effective: yes
- What is wrong: iOS gets `CFBundleDisplayName` "سبايسي ميل" from `ar.json:3`. The installed `@expo/config-plugins` `build/android/Locales.js` (`setLocalesAsync`) writes `values-b+<lang>/strings.xml` from an `android` block in the same files, but neither file has one. The resolved Android strings contain only `app_name` "Spicy Meal". On an Arabic-language Android phone the launcher and Settings show the English name, while the iPhone shows Arabic.
- Evidence: introspect `_internal.modResults.android.strings` = `app_name: "Spicy Meal"` plus two non-translatable strings; `Locales.js` maps each locale to `values-${getResourceQualifier(lang)}/strings.xml`. A search for `app_name` in `docs/` and `apps/mobile/src` found nothing (the same search finds `CFBundleDisplayName` in `iosPurposeStrings.test.ts:186`, the known positive).
- How to reproduce or confirm: add `"android": { "app_name": "سبايسي ميل" }` to a scratch copy of `ar.json` and re-run introspect, or prebuild into a scratch directory, and check for `values-b+ar/strings.xml`.
- Impact: cosmetic inconsistency between platforms for Arabic users. No functional loss.
- Confidence: confirmed for the config. Whether it was a deliberate choice is unknown; nothing records it.
- Suggested fix: add an `android.app_name` entry to both locale files if Arabic should show on Android too, then check the built APK's resources.
- Live step implied: a new EAS build (owner action).

### F-MCF-01-005 The mobile README is stale on SDK, key, session storage, structure and scope

- Severity: low
- Aspect: truth of documents
- Where: `apps/mobile/README.md:3`, `:13`, `:25-30`, `:38-41`, `:51-55`, `:65-70`
- Effective: yes (it is the document a new developer reads first)
- What is wrong:
  - It says SDK 57; `package.json:23` pins `expo ~58.0.23` (installed 58.0.23).
  - Line 13 says to fill the ".env.local" with the "anon key"; `.env.example:13-16` and `src/lib/env.ts:25` accept only `sb_publishable_` keys.
  - Lines 25-30 say "Only two public variables"; the app also reads `EXPO_PUBLIC_MAP_*`, `EXPO_PUBLIC_GOOGLE_MAPS_BROWSER_KEY`, `EXPO_PUBLIC_SENTRY_*`, `EXPO_PUBLIC_VERCEL_ENV` and `EXPO_PUBLIC_WEB_COMMIT_SHA`.
  - Lines 38-41 say `storage: AsyncStorage`; on native the session is in the keystore (`src/lib/supabase.ts:46`, `src/lib/secureSessionStorage.ts:53-56`), and AsyncStorage is used only on web.
  - Line 55 lists `utils/` as "formatting, pricing preview, uuid"; `src/utils/` holds only `format.ts` and a test.
  - Lines 65-70 describe a "first vertical slice" with "No payment, SMS/OTP"; the app now has WhatsApp OTP sign-in and card checkout.
- Evidence: `ls apps/mobile/src/utils` returns `format.ts formatSAR.test.ts`; `grep -n storage src/lib/supabase.ts` returns `46: storage: sessionStorage,`.
- How to reproduce or confirm: read the cited lines beside the cited source.
- Impact: misleads a developer, mainly on where tokens live, which matters for any backup or security reasoning. No operator harm path found.
- Confidence: confirmed.
- Suggested fix: rewrite the README against the current tree, or reduce it to a pointer to the owning documents in `docs/`.
- Live step implied: none.

### F-MCF-01-006 The `development` EAS profile asks for a development client, but `expo-dev-client` is not installed

- Severity: low
- Aspect: platform config, correctness
- Where: `apps/mobile/eas.json:7-9`; `apps/mobile/package.json:15-51`; `.github/workflows/eas-build.yml:15-19` offers `development`
- Effective: unknown (no EAS build was run)
- What is wrong: `developmentClient: true` requires the `expo-dev-client` package. It is not among the dependencies and not in `node_modules`. `grep -rn expo-dev-client docs .github/workflows` finds nothing (the same grep for `developmentClient` finds `docs/MAPS.md:145`).
- Evidence: `ls apps/mobile/node_modules | grep -i dev-client` returns nothing.
- How to reproduce or confirm: `eas build --profile development --platform android --non-interactive` (an EAS build, owner action) or the EAS CLI's own preflight; local alternative: read eas-cli's development-client check for the installed CLI version.
- Impact: choosing `development` in the workflow either fails or yields a build that is not a development client, wasting a build. No customer impact.
- Confidence: likely; settled by the EAS CLI's preflight output.
- Suggested fix: add `expo-dev-client` if the profile is meant to be used, or remove the profile and the workflow option.
- Live step implied: none for the fix; using the profile is an EAS build (owner action).

### F-MCF-01-007 Every build profile and the web export fallback point at the Production Supabase project

- Severity: info
- Aspect: data, platform config
- Where: `apps/mobile/eas.json:12-13`, `:25-26`, `:41-42`; `apps/mobile/scripts/export-web.js:17-25`
- Effective: yes
- What is wrong: `development`, `preview` and `production` all ship the same Supabase URL and publishable key, and `export-web.js` falls back to the same values when Vercel does not set them, which includes a Vercel preview build. A development or preview build is therefore a live client of Production: orders, OTP sends, push registration and payments it makes are real.
- Evidence: the three `EXPO_PUBLIC_SUPABASE_URL` values are identical (`eas.json:12,25,41`), as is the key (grep counts 3 in `eas.json`, 1 in `export-web.js`).
- How to reproduce or confirm: read the cited lines.
- Impact: none by itself; a tester using an internal build is acting on Production, which CLAUDE.md §10 asks to keep in mind. Recorded so later packages do not assume a staging project exists.
- Confidence: confirmed.
- Suggested fix: none required; if a staging project is ever created, point `development` and `preview` at it.
- Live step implied: none.

### F-MCF-01-008 The web export's URL fallback uses `??`, so an empty Vercel value ships an empty Supabase URL

- Severity: low
- Aspect: correctness, inputs
- Where: `apps/mobile/scripts/export-web.js:17-18` (contrast `:24-25`)
- Effective: unknown (depends on Vercel environment state)
- What is wrong: the key fallback uses `||`, and the comment at line 21 says it "wins when it is set and non-empty". The URL fallback uses `??`, so `EXPO_PUBLIC_SUPABASE_URL=""` in Vercel is passed through and inlined as an empty URL, while the same empty key would have fallen back.
- Evidence: line 17-18 `process.env.EXPO_PUBLIC_SUPABASE_URL ?? 'https://…supabase.co'`; line 24-25 `process.env.EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY || 'sb_publishable_…'`.
- How to reproduce or confirm: `node -e "process.env.X=''; console.log(JSON.stringify(process.env.X ?? 'fallback'))"` prints `""`.
- Impact: the `/app` build would start with Supabase unconfigured (`isSupabaseConfigured` false) and show its setup state to every visitor until redeployed. Only if someone sets the variable to an empty string.
- Confidence: confirmed for the code; whether the Vercel value is empty is unknown.
- Suggested fix: use `||` for the URL as for the key.
- Live step implied: none (the next merge redeploys `/app`, CLAUDE.md §13).

### F-MCF-01-009 The motion purpose string's "required" justification is no longer forced by the installed expo-location

- Severity: info
- Aspect: truth of comments, platform config
- Where: `apps/mobile/app.json:97`; `apps/mobile/locales/en.json:5`; `apps/mobile/locales/ar.json:5`
- Effective: yes
- What is wrong: the string says it "is required because the location library bundled in the app links Apple's motion framework". That was true when it was written (B8, 2026-09-16). The installed `expo-location` 58.0.20 changelog records, under 58.0.5 (2026-09-22): "[iOS] Exclude the CoreMotion features from the build when `motionUsagePermission: false` is set". `ExpoLocation.podspec:26-27` adds `-DEXPO_LOCATION_DISABLE_MOTION` when the Podfile property `expo.location.motionActivityEnabled` is `'false'`, which `withLocation.js:210-211` sets for `motionUsagePermission: false`. The link is now a choice of this config, not a property of the library.
- Evidence: `CHANGELOG.md:126` under `## 58.0.5 — 2026-09-22`; `ios/Providers/MotionActivityStreamer.swift:3` `#if !EXPO_LOCATION_DISABLE_MOTION`; no app code calls motion APIs (search for `MotionActivity` in `apps/mobile/src` finds only the test comment at `iosPurposeStrings.test.ts:25`).
- How to reproduce or confirm: read the cited files in `apps/mobile/node_modules/expo-location`.
- Impact: none today. It is an option to drop an unused framework and its permission string. B8's lesson applies: a config check is not an artifact check, so any change must be confirmed by a TestFlight upload.
- Confidence: confirmed for the library; the effect on Apple's validator is unverified.
- Suggested fix: decide deliberately; if changed, set `motionUsagePermission: false`, delete the two locale strings, update `iosPurposeStrings.test.ts`, and confirm with an upload.
- Live step implied: an EAS iOS build and TestFlight upload (owner action).

### F-MCF-01-010 The Firebase Android API key's restrictions are not recorded anywhere in the repository

- Severity: low
- Aspect: secrets, platform config
- Where: `apps/mobile/google-services.json:16-19` (key prefix `AIza`)
- Effective: unknown (dashboard state)
- What is wrong: the file carries a Firebase Android API key. Firebase keys are client identifiers that must ship in the APK, and `docs/OWNER_ACTIONS.md:297,539` correctly treat the file as safe to commit. But a Google API key is only harmless if its application restriction (package name and signing SHA-1) and API restriction (the Firebase APIs the app needs) are set in Google Cloud. No document records whether they are. The Maps key is restricted by the referrer described in `docs/MAPS.md`; this one has no equivalent note.
- Evidence: `grep -rn "google-services\|Firebase.*key\|API key restrict" docs/*.md` returns only `ARCHITECTURE.md:494` and `OWNER_ACTIONS.md:297,539`, none of which mention a restriction. The same grep finds `google-services` (the known positive).
- How to reproduce or confirm: read-only, in Google Cloud Console, open the Firebase project's API key and read its restrictions. That is dashboard state and outside this audit's local scope.
- Impact: if unrestricted and the Google project has other paid APIs enabled, anyone extracting the key from the APK could bill calls to it. No customer data is exposed through the key itself.
- Confidence: suspected; settled by reading the key's restrictions.
- Suggested fix: confirm the restrictions and record them next to the push setup in `docs/OWNER_ACTIONS.md`.
- Live step implied: a read of the Google Cloud console by the owner; changing restrictions is a dashboard change.

### F-MCF-01-011 `npm run lint` in the mobile package has no ESLint behind it and is run by nothing

- Severity: low
- Aspect: dead code, tests
- Where: `apps/mobile/package.json:12`
- Effective: no (nothing runs it)
- What is wrong: `"lint": "expo lint"` needs an ESLint config and `eslint`/`eslint-config-expo`. The package has no ESLint config file and no such dependency (`ls node_modules/.bin | grep -i eslint` returns nothing). No workflow runs it; CI runs `npm --prefix apps/mobile run typecheck` (`design-system.yml:149`). The root `npm run lint` is `tsc --noEmit` (`docs/CONTRIBUTING.md:198`), so the same name means different things in the two packages.
- Evidence: `git ls-files apps/mobile` lists no `.eslintrc*` or `eslint.config.*`; `grep -rn "run lint" .github/workflows/*.yml | grep -i mobile` returns nothing.
- How to reproduce or confirm: in a scratch copy, run `npx expo lint` and observe that it offers to install and configure ESLint rather than lint.
- Impact: a developer expecting a lint gate on the mobile app gets none. The `eslint-disable` comments in mobile sources (for example `CheckoutScreen.tsx:270`) refer to rules that are never enforced.
- Confidence: likely for the exact `expo lint` behaviour (not executed, to avoid it writing files); confirmed that no config or dependency exists.
- Suggested fix: remove the script, or add ESLint and run it in CI.
- Live step implied: none.
