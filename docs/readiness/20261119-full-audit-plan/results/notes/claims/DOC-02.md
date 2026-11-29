# DOC-02 claims register

Documents: `docs/APP_STORE_SUBMISSION.md` (A) and `docs/ARCHITECTURE.md` (B).
Checked against the pinned tree. "Unverifiable" means the fact lives in App
Store Connect, EAS, Apple's site or the live database; those are marked for
Phase 7 where the database is the source. The repository is a shallow clone, so
commit ids that are not in it cannot be resolved.

| doc:line | claim | checked against | result |
| --- | --- | --- | --- |
| A:20 | bundle id `com.spicymeal.app` | `apps/mobile/app.json:17` | true |
| A:20-21, 23, 28 | ASC app id, ASC API key id, EAS build ids | App Store Connect, EAS | unverifiable. Identifiers only, no secret. The ASC app id is a 10-digit number and is deliberately not copied here. |
| A:23-28, 130-363 | build 23 to 27 history, upload logs, HTTP 500 | EAS and Apple | unverifiable |
| A:23-28 | commit ids `0969b1f8`, `8e4cd8a1`, `f82cecbe`, `b7868e2`, `47ab0221`, `6265781` | `git cat-file -t` | true, all resolve as commits. `0969b1f` subject "Fix: the first category tap ... (#411)" matches the build 27 description. |
| A:167 | commit `887d861` (#356) | `git cat-file` | unverifiable: not in this shallow clone |
| A:46, 746 | `reportFailure.ts:65-71` returns a translated key | `apps/mobile/src/lib/errors/reportFailure.ts:65-71` `failureMessage` returns `t(reportFailure(...).messageKey)` | true |
| A:68, 806 | `promosEnabled: false` in `DEFAULT_DEVICE_PREFS` (opt-in since 2026-11-18) | `notificationPolicy.ts:105-108`; pinned `CLAUDE.md:155` | true |
| A:122 | `export_my_data` in `src/services/api.ts` | `apps/mobile/src/services/api.ts:752` | true (path is under `apps/mobile`) |
| A:201-227 | motion purpose string in `app.json` and both locale files; test pins it | `app.json:97`; `iosPurposeStrings.test.ts:62-100` | true for app.json and the test; locale files not opened |
| A:242-248 | `locationFullAccuracyPermission` false; test pins it and bars `expo-location/next` | `app.json:96`; `iosPurposeStrings.test.ts:97,100` | true |
| A:233 | checkout reads an existing grant and never asks | `CheckoutScreen.tsx:288` `getForegroundPermissionsAsync` | true |
| A:395 | `profileService.ts:10` writes `email \|\| null` | `profileService.ts:10` | true |
| A:397 | `LocationPickerMap.tsx:226` requests `Accuracy.High` | `LocationPickerMap.tsx:226` | true |
| A:398 | Coarse Location "same picker, coarse fallback" | `LocationPickerMap.tsx` has no coarse path; only `getLastKnownPositionAsync` then `Accuracy.High` | partly. Declaring Coarse is the safe direction, but no coarse fallback is coded. |
| A:394 | "3 of 9 live profiles have none" | live database | unverifiable (Phase 7); other documents give 12 profiles on 2026-09-16 |
| A:428-429 | `sanitizeMoyasarPayment` in `_shared/moyasar.ts` | `moyasar.ts:783` | true |
| A:433, A:135 | `RECORD_OF_PROCESSING.md` activity 15 | `RECORD_OF_PROCESSING.md:9,135` | true |
| A:449, 451-452 | `sanitize.ts:228-233` trims `event.user`; nothing calls `Sentry.setUser`; `sendDefaultPii` false | `sanitize.ts:234-239`; grep `setUser` no Sentry hit (first run on `setUserId`, a known positive); `observability/index.ts:106`, `webCore.ts:125` | substance true, line numbers false (F-DOC-02-003) |
| A:469, 470 | `privacy_policy` v2.3 in OWNER_ACTIONS 34 | `OWNER_ACTIONS.md:2606` | true |
| A:486-545 | privacy manifests, SDWebImage, Hermes, ITMS codes | built `.ipa`, CocoaPods, Apple | unverifiable |
| A:554-557 | TestFlight limits (100 internal, 10,000 external) | Apple help | unverifiable |
| A:611 | `normalizeSaudiPhoneE164` rejects foreign numbers at the hook | defined in `_shared/whatsapp.ts`, used by `auth-send-sms-whatsapp` | true (usage by name; rejection logic not traced) |
| A:626-627 | `20260930…` applied, MIGRATIONS 52 | `MIGRATIONS.md:7154` "## 52 ... APPLIED 2026-11-11" | true as recorded; live apply is Phase 7 |
| A:693-695 | comp-column outage fixed by `20260922…`, MIGRATIONS 43, row 96 | `MIGRATIONS.md:5800`, `:1752` | true as recorded |
| A:574-576, 418 | OWNER_ACTIONS 47.15 and 47.18 exist | `OWNER_ACTIONS.md:2955,4229` | true |
| A:647-651, 793 | "section 11" removes the test login; "section 1" gate | headings of A; `RELEASE_CHECKLIST.md:476`; `OWNER_ACTIONS.md:14` | false references (F-DOC-02-004) |
| A:657-662 | `expo-web-browser` removed from plugins and dependencies | `app.json` plugin list; `apps/mobile/package.json` | true |
| A:664 | Builds 23-27 on SDK 57, next on SDK 58 | `apps/mobile/package.json:23` `"expo": "~58.0.23"` | true for the config; build images unverifiable |
| A:728, 730 | `BranchConsole.tsx:73-76` `perSizeEnabled` defaults false | `BranchConsole.tsx:73-76` | true |
| A:751-754 | Play track internal; `releaseStatus` now completed | `apps/mobile/eas.json:53-54` | true |
| A:753-754 | 6 people, 76 orders, 5 push devices (2026-09-20) | live database | unverifiable, dated |
| A:789 | `supportsTablet: false` | `app.json:16` | true |
| A:845, 847, 902 | line references | see F-DOC-02-003 | stale |
| A:900-924 | `online_payment_enabled` off; cash only | current `PAYMENTS.md:20` says true on 2026-11-24 | stale (F-DOC-02-001) |
| A:907 | `variant_closing_enabled` on | live database | unverifiable |
| A:910 | `whatsapp_login_enabled()` | not traced | unverifiable |
| A:667, 786, 819, 881 | Apple dates and guideline text (SDK April 2027, Duo, 12 January 2027, 2.5.19) | Apple news pages | unverifiable; quoted from Apple |
| B:3 | Updated 2026-08-12 | content dated to 2026-11 inside | stale (F-DOC-02-006) |
| B:34, 464-475 | provider, branch, refund worker off | current tree and `PAYMENTS.md` | stale, fixed by #544 (F-DOC-02-005) |
| B:48 | Expo SDK 58, React Native 0.88.1 | `apps/mobile/package.json:23,41` | true |
| B:50-55 | `plugins/withAndroidRtlLock.js`, `src/i18n/rtl.ts` | both exist | true |
| B:56 | `asyncRoutes: false` | `app.json:70` | true |
| B:63-64, 237 | availability refetched on foreground; no realtime in the app | `CatalogProvider.tsx` uses AppState; grep `.channel(` and `postgres_changes` in `apps/mobile` finds nothing | true |
| B:94-96, 106-109 | roles split in `src/lib/roles.ts`; opsStrings default Arabic, persisted, sign-in English | `roles.ts`; `useOpsLang.ts` (key `sm-ops-lang-v2`) | true |
| B:125-138 | `ops_change_events`, `useOpsChangeFeed` | `20260820…_ops_change_events.sql:45`; `useOpsChangeFeed.ts` | true; six-second timeout not traced |
| B:170-176 | `20260820…_ops_roles_enum.sql`; PK on `user_id`; `admin_set_staff_branch` and `admin_clear_staff_branch` | `20260820…_ops_branch_scoping.sql:39,152,194`; enum file exists | true |
| B:178-189 | `is_ops_operator`; `supabase/tests/ops_roles_test.sql` | `20260820…...sql:118`; test file exists | true |
| B:200-209 | `staff-accounts` is the only caller of `auth.admin.createUser`; `verify_jwt` plus `is_admin()`; allow-list; caller's JWT for RPCs | grep: only `staff-accounts/index.ts:151` (tests and comments aside); `config.toml:83-84`; `index.ts:74-97,171-177` | true |
| B:246-248 | delivery guards in `place_order` and `compute_order_snapshot`, not `begin_checkout_session` | `delivery_temporarily_closed` count: 2, 2, 0 in the latest definitions | true |
| B:279-285 | sweeper every minute; eight `is_available = false` guards | cron `'* * * * *'` in `20260820…...sql:146`; guard count not recounted | partly verified |
| B:345-346 | `orderability.ts`, `productBlockedByOptions` | `apps/mobile/src/lib/orderability.ts`; `branchConsole.ts:278` | true |
| B:352-355 | `20260724…` revoked `place_order` from `authenticated` for `place_customer_order` | `20260724…_order_read_contracts.sql:21,283` | true at that migration; later redefinitions not re-traced |
| B:423-430 | allowlist in `operations_health_snapshot_internal`; two suites; `operationsHealthApi.ts` | `20260820…...sql:198-200`; `operationsHealthApi.ts:149` | true |
| B:435 | `OPERATIONS_AUTOMATION_JOBS_FAILING` | present in `healthView.ts` and `operations_automation_cron_health_test.sql`, not as a literal in a migration | true (built dynamically); not traced further |
| B:447 | `branch_availability` card in `20260820…` | file exists | true |
| B:472 | customer checkout refused in TEST mode | `payment-initiate/index.ts:441`; `paymentTestCheckout.ts` | incomplete (F-DOC-02-002) |
| B:475 | the web build never offers online payment | `apps/mobile/src/lib/payment.ts:54` `return platform !== 'web'` | true |
| B:494-503 | `PUSH_CLIENT_ENABLED` true; opt-in; `register_push_device` | `notificationPolicy.ts:42,107`; `20260919…...sql` | true |
| B:505 | `resolveNotificationRoute` allow-list | `notificationPolicy.ts`, `NotificationTapBridge.tsx` | true by name |
| B:523-529 | `npm run build` builds admin and Expo web into `dist/app` | `package.json:11` | true |
| B:533 | EAS profiles development, preview, production | `apps/mobile/eas.json:7,18,31` | true |
| B:537 | only long-lived branch | `docs/GIT_BRANCHES.md:9-12`; live GitHub | unverifiable here |
| B:543, 559 | Aug 7 counts; OWNER_ACTIONS 12 as current gaps | `OWNER_ACTIONS.md:556` "resolved" | stale (F-DOC-02-006) |
| B:555-564 | linked documents | all 13 targets exist | true |
