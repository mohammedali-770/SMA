# MCF-01 claims checked

- `docs/GO_LIVE_READINESS.md` C7 says the release `SYSTEM_ALERT_WINDOW` "could not be closed from the tree" and names only React Native's debug manifest. **Refuted:** `apps/mobile/node_modules/expo/template.tgz` `package/android/app/src/main/AndroidManifest.xml:6` declares it in the main source set, and `expo config --type introspect` keeps it (F-MCF-01-002).
- `docs/DEPENDENCY_ADVISORIES.md` §4.5 says `apps/mobile/package.json` pins the Metro family to `0.84.5`. **Stale:** `package.json:62-75` pins `0.87.1`, and the lockfile has exactly one `metro@0.87.1`. The rationale (one Metro family, matching Expo's pin) still holds. Owned by the DOC package that reads that file.
- `apps/mobile/public/index.html:26-29`: only the comment, the splash style block and the splash markup differ from Expo's template. **True** (diffed against `node_modules/expo/node_modules/@expo/cli/static/template/index.html`).
- `apps/mobile/app.config.js:19-21`: `vite.config.ts` gates Sentry on `Boolean(process.env.SENTRY_AUTH_TOKEN)`. **True** (`vite.config.ts:108`).
- `apps/mobile/plugins/withAndroidRtlLock.js:18-25`: RN `isRTL` formula and SharedPreferences read-back. **True** against installed RN 0.88.1 `I18nUtil.kt:21-23,39-44,69-78`.
- `apps/mobile/plugins/withAndroidRtlLock.js:55-56`: "Every failure below is loud". **False** for a load line with trailing text (F-MCF-01-001).
- `apps/mobile/app.json:97` and the locale motion strings: "required because the location library links Apple's motion framework". **No longer forced** by expo-location 58.0.20 (F-MCF-01-009).
- `apps/mobile/README.md`: SDK 57, anon key, AsyncStorage session, utils contents, "No payment, SMS/OTP". **Stale** (F-MCF-01-005).
- `apps/mobile/scripts/webExportSourceMaps.js:25-30`: a failed upload warns and the build continues. **True** inside `runWithSourceMaps` (test `webExportSourceMaps.test.ts:177`). One edge: `export-web.js:72` resolves the uploader at top level, so a missing uploader would throw before the export. It resolves in the installed tree.
- `docs/OWNER_ACTIONS.md:297,539`: `google-services.json` "contains no secret". **Accepted** for the file. The key's restrictions are unrecorded (F-MCF-01-010).
