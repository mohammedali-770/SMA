# MAU-02 findings

Package: the customer app's notification feature
(`apps/mobile/src/features/notifications/*`, 14 files) and
`apps/mobile/src/features/onboarding/firstRun.test.ts`. All 15 files were read
in full, line 1 to the last, from the pinned working copy. Lenses: PLAN.md §5.1
on every line, §5.5 (customer app).

Executed locally:

- `npx vitest run src/features/notifications src/features/onboarding/firstRun.test.ts`
  from `apps/mobile`: 4 files, 78 tests, all passed. `git status` afterwards
  showed no tracked change.
- On `audit_mau_02_1` (a clone of `sma_chain_template`, dropped afterwards), as
  role `authenticated` with JWT claims set: customer A registered a token;
  customer B called `deactivate_push_device` on it and saw 0 rows; the row stayed
  `is_active = true`; B then registered the same token and took the row over;
  B's own deactivate set `is_active = false`. Only one SELECT policy exists on
  `push_devices` at the end of the chain: `push_devices_select_own`, role
  `{authenticated}`, `(select auth.uid()) = customer_id`.

No critical or high findings.

The consent flow was checked against `CLAUDE.md` §7 at the pinned commit
(lines 155-184). It matches: `DEFAULT_DEVICE_PREFS` is
`{ orderUpdatesEnabled: true, promosEnabled: false }`
(`notificationPolicy.ts:105-108`); the claim "flipping it back fails three
tests" holds (`notificationPolicy.test.ts:67-69`, `:70-78`, `:174-178` all
depend on `promosEnabled === false`); `shouldShowConsentNotice` fires only for an
active row with offers on (`notificationPolicy.ts:194-200`); the sign-in claim
writes only on a definite `absent` (`:167-173`); the web build never registers
(`pushRegistration.web.ts`). All consent strings exist in English and Arabic
(`apps/mobile/src/i18n/strings.ts:108-131` and `:513-527`); the Arabic is
recorded in `CLAUDE.md` §7 as not yet natively read.

### F-MAU-02-001 The push-device ownership "executable specification" still models deactivation as owner-independent; the database has been owner-scoped since 20260919120000
- Severity: low
- Aspect: truth of comments, dead and duplicate code, tests
- Where: apps/mobile/src/features/notifications/pushDeviceOwnership.ts:7-8, :16-17, :64-67 (`applyDeactivate`); apps/mobile/src/features/notifications/pushDeviceOwnership.test.ts:22-28, :30-39; runtime: supabase/migrations/20260919120000_security_audit_db_hardening.sql:162-181 (`public.deactivate_push_device`)
- Effective: no (the module is imported by nothing outside its own test; the runtime rule is the SQL)
- What is wrong: the file says it and the SQL "MUST encode the same rules" and lists "deactivate(token) is idempotent and works regardless of current owner (token possession proves device possession)". `applyDeactivate` deactivates any row whose token matches, whatever its `customerId`. The effective SQL adds `and customer_id = auth.uid()`, so a caller who does not own the row deactivates nothing. The two have diverged and no test notices, because the tests exercise only the model. The same stale wording sits in `apps/mobile/src/services/api.ts:727` ("sign-out path; works across owners"), outside this package.
- Evidence: `pushDeviceOwnership.ts:16-17`: `deactivate(token) is idempotent and works regardless of current owner`; `:66`: `return registry.map((r) => (r.token === token.trim() ? { ...r, isActive: false } : r));`. `20260919120000_security_audit_db_hardening.sql:178-179`: `where expo_push_token = trim(p_token)` / `and customer_id = auth.uid();`. Local run (see header): after customer B's `deactivate_push_device` on customer A's token, `is_active` was `t`. Search for importers: `grep -rln "pushDeviceOwnership"` over the tree returns only the module, its test and `docs/reference/testing.md`.
- How to reproduce or confirm: clone `sma_chain_template`; as `authenticated` with A's claims call `register_push_device('ExponentPushToken[probe123]','ios','en',true,false)`; switch claims to B and call `deactivate_push_device` on the same token; read `is_active` as the owner role: still true. Then compare with `applyDeactivate`.
- Impact: none at runtime. A reader or a future change that trusts the "specification" gets the wrong rule for the shared-phone case (a deactivate by the new holder of a phone does nothing to the previous owner's row; only `register_push_device` moves it).
- Confidence: confirmed (executed locally; module importers enumerated).
- Suggested fix: update the model and its header to the owner-scoped rule and add a test for a non-owner deactivate, or delete the model if it is not meant to track the SQL.
- Live step implied: none.

### F-MAU-02-002 sendLifecycle.ts is a second copy of push-dispatch's claim rules that nothing ties to the real function
- Severity: low
- Aspect: dead and duplicate code, tests
- Where: apps/mobile/src/features/notifications/sendLifecycle.ts:1-6, :35-36; apps/mobile/src/features/notifications/sendLifecycle.test.ts; runtime: supabase/functions/push-dispatch/index.ts:69, :77, :377-458
- Effective: no (imported only by its own test)
- What is wrong: the header says the Edge Function and this module "both MUST encode the same rules", and both declare their own `MAX_SEND_ATTEMPTS = 5` and `PROCESSING_LEASE_MS = 10 * 60_000`. Nothing reads one from the other and no test compares them, so `sendLifecycle.test.ts` would keep passing if push-dispatch's budget, lease or outcome rules changed. Today the rules agree: compared line by line against `push-dispatch/index.ts:381-458` (fresh insert, terminal `sent`/`no_targets`, live-lease back-off, expired-lease and `failed` reclaims bounded by the budget and fenced on `attempt_count`, failed device lookup released as `failed`, partial send resolved `sent`). The module also lives in the customer app's source tree although the app never uses it. The function's own constant is pinned separately by `supabase/functions/_shared/pushDispatchTimeoutWiring.test.ts:154`.
- Evidence: `sendLifecycle.ts:35`: `export const MAX_SEND_ATTEMPTS = 5;`; `push-dispatch/index.ts:69`: `const MAX_SEND_ATTEMPTS = 5;`; `:77`: `const PROCESSING_LEASE_MS = 10 * 60_000;`. `grep -rln "sendLifecycle"` returns only the module, its test and `docs/reference/testing.md`.
- How to reproduce or confirm: change `MAX_SEND_ATTEMPTS` in push-dispatch to 3 in a scratch copy and run `sendLifecycle.test.ts`: it still passes (by construction; not executed, since it would edit a tracked file).
- Impact: low. The 78 passing tests in this package give no assurance about the deployed dispatcher's retry behaviour, which a reader of the header would assume.
- Confidence: confirmed by reading (no importer; no cross-file assertion found after the search found its known positive in `pushDispatchTimeoutWiring.test.ts`).
- Suggested fix: move the model next to push-dispatch and make the function import it, or add a wiring test asserting both constants, or label the module as historical.
- Live step implied: none.

### F-MAU-02-003 The Profile notification toggles accept taps before this device's row is known, and a tap then rewrites both preferences from a placeholder all-off state
- Severity: low
- Aspect: correctness, concurrency, data (consent preferences)
- Where: apps/mobile/src/features/notifications/NotificationSettings.tsx:54, :59-72, :74-107, :121-141 (`NotificationSettingsCard`); the rule it breaks: apps/mobile/src/features/notifications/pushRegistration.ts:108-116
- Effective: yes (rendered at Profile › Notifications through `NotificationPreferencesScreen`)
- What is wrong: `prefs` starts as `{ orderUpdatesEnabled: false, promosEnabled: false }` and is replaced only when `findThisDevice()` returns a row. The switches are disabled only while `busy`, not while the lookup is pending, and `findThisDevice` returns null both for "no row" and for "could not look up". A tap in either state calls `apply({ ...prefs, <one>: true })`, which sends BOTH preferences to `register_push_device`, so the other channel is written `false` whatever the stored row held. `pushRegistration.ts:109-111` states the opposite rule: "Anything that WRITES on the answer must use `lookupThisDevice` and handle `indeterminate` explicitly." Separately, if the lookup resolves after such a write, the effect at line 67 overwrites the screen with the row it read before the write, so the switches no longer show the server state, which is what the strict-deactivate comment at lines 96-98 says must never happen.
- Evidence: line 54 `useState<DevicePrefs>({ orderUpdatesEnabled: false, promosEnabled: false })`; line 64-65 `const row = await findThisDevice(); if (!active || !row) return;`; line 123 `disabled={busy}`; line 138 `onValueChange={(v) => void apply({ ...prefs, promosEnabled: v })}`; line 92 `registerThisDevice(lang, next)`; `pushRegistration.ts:130-136` passes both `orderUpdatesEnabled` and `promosEnabled`.
- How to reproduce or confirm: on a device whose row has order updates on, open Profile › Notifications on a slow network (or with the `push_devices` select failing) and switch "Offers & promotions" on before the switches settle. The RPC is called with `p_order_updates = false, p_promos = true`; read the row afterwards. Not executed (needs a device build).
- Impact: a customer can switch off their own order-status pushes without seeing it, and the screen may then show order updates as on. Their own tap, on their own row; no other customer is affected. Recoverable by toggling again once the screen is correct.
- Confidence: likely (by reading; the failing-lookup path is deterministic, the loading race needs timing). A device test settles it.
- Suggested fix: keep the switches disabled until a `lookupThisDevice` result is in hand, and on `indeterminate` show an error state instead of all-off; ignore a lookup result that arrives after a write.
- Live step implied: an EAS build to ship any fix.

### F-MAU-02-004 On the web build the notification card renders and a tap shows "Notifications are blocked … enable them in your device settings", where there is nothing to enable
- Severity: low
- Aspect: correctness, truth of comments, bilingual copy
- Where: apps/mobile/src/features/notifications/NotificationSettings.tsx:63, :85-86, :109, :144; apps/mobile/src/features/notifications/pushRegistration.web.ts:7-9, :21-23; apps/mobile/node_modules/expo-device/build/ExpoDevice.web.js:29-31 (expo-device 58.0.5)
- Effective: yes (the web export ships; Profile shows the Notifications row to any signed-in user, `ProfileScreen.tsx:159-165`)
- What is wrong: the card hides itself only when `!Device.isDevice` or when registration returns no row. expo-device's web implementation returns `isDevice` true unconditionally, so on web the card renders with both switches off. Turning one on calls the web `ensureNotificationPermission`, which returns false, so `setDenied(true)` shows `notifPermissionDenied`: "Notifications are blocked for this app. Enable them in your device settings, then try again." The web module's header claims the opposite: "the Profile notification toggles render their unsupported state instead of failing".
- Evidence: `ExpoDevice.web.js:29-31`: `get isDevice () { return true; }`; `NotificationSettings.tsx:63`: `if (!Device.isDevice) { if (active) setSupported(false); return; }`; `:86`: `if (!granted) { setPrefs(prev); setDenied(true); return; }`; `pushRegistration.web.ts:21-23`: `ensureNotificationPermission … return false; // never prompts on web`.
- How to reproduce or confirm: `npx expo start --web` from `apps/mobile`, sign in, open Profile › Notifications, switch "Order updates" on. Not executed (needs a signed-in session).
- Impact: a web customer is told to change a setting that does not exist. Nothing is written; no data or consent effect.
- Confidence: likely (by reading the resolved web module; settled by one web session).
- Suggested fix: decide support from the platform (`Platform.OS === 'web'`) or from the web module itself, and render the unsupported state.
- Live step implied: none for web beyond the normal merge (web deploys on merge, `CLAUDE.md` §13).

### F-MAU-02-005 Two comments say device writes go through the RLS-scoped client and touch only the customer's own rows; they go through a SECURITY DEFINER RPC that takes over another customer's row
- Severity: low
- Aspect: truth of comments, authorization
- Where: apps/mobile/src/features/notifications/NotificationSettings.tsx:12-13; apps/mobile/src/features/notifications/pushRegistration.ts:9-11; runtime: supabase/migrations/20260714090000_push_notifications.sql:123-170 (`public.register_push_device`)
- Effective: no (comments)
- What is wrong: `NotificationSettings.tsx:12-13` says "All writes go through the RLS-scoped client (own rows only)" and `pushRegistration.ts:10-11` says the token is "upserted into push_devices via the RLS-scoped client — a customer can only ever write their own device rows". There is no client write policy on `push_devices`; writes go through `register_push_device`, SECURITY DEFINER, whose `on conflict (expo_push_token) do update set customer_id = auth.uid()` reassigns a row owned by another customer. The same file contradicts itself at `NotificationSettings.tsx:88-90` ("ALL writes go through the SECURITY DEFINER RPCs (RLS exposes no direct client write path)"), which is correct.
- Evidence: the quoted lines; `20260714090000_push_notifications.sql:159-160`: `on conflict (expo_push_token) do update set` / `customer_id = auth.uid(),   -- device changed hands → reassign`. Local run: customer B's `register_push_device` on A's token returned a row owned by B.
- How to reproduce or confirm: as in the header's local run.
- Impact: a reviewer reading the client would conclude a customer cannot affect another customer's row; the deliberate takeover is the documented shared-phone design (`20260919120000_security_audit_db_hardening.sql:146-158`), and holding another customer's token requires their device, since RLS hides tokens. The comment understates the rule.
- Confidence: confirmed.
- Suggested fix: reword both comments to name the RPC and its reassign-by-token rule.
- Live step implied: none.

### F-MAU-02-006 Three assertions in notificationPolicy.test.ts cannot fail, or can be satisfied by text that does not do what they guard
- Severity: low
- Aspect: tests
- Where: apps/mobile/src/features/notifications/notificationPolicy.test.ts:250-259, :116-122, :112-114
- Effective: yes (these run in CI)
- What is wrong: (a) "documents what enabling push does NOT unlock" asserts `typeof PUSH_CLIENT_ENABLED` is `'boolean'`; the constant is a TypeScript boolean literal, so this cannot fail. (b) "the account-deletion screen still does deactivate" asserts the source contains `deactivateThisDevice`; `DeleteAccountScreen.tsx:36` imports that name, so deleting the actual call at line 149 still passes. (c) "ProfileScreen never deactivates the push device on sign-out" asserts the source does not contain `deactivateThisDevice`; a sign-out that called `pushDevices.deactivateToken(...)` directly, the function the helper wraps, would pass.
- Evidence: line 258 `expect(typeof PUSH_CLIENT_ENABLED).toBe('boolean');`; line 121 `expect(deleteSource).toContain('deactivateThisDevice');`; `DeleteAccountScreen.tsx:36` `import { deactivateThisDevice } from '../notifications/pushRegistration';`; line 113 `expect(profileSource).not.toContain('deactivateThisDevice');`; `api.ts:728` `async deactivateToken(token: string)`.
- How to reproduce or confirm: in a scratch copy, delete `DeleteAccountScreen.tsx:149` and run the test: it passes. Not executed (would edit a tracked file).
- Impact: the sign-out and account-deletion guarantees in `CLAUDE.md` §7 ("Account deletion still deactivates") are less protected than the test names claim.
- Confidence: confirmed by reading.
- Suggested fix: assert the call shape (`await deactivateThisDevice()`), and forbid `deactivateToken` and `deactivate_push_device` in ProfileScreen too; drop or replace the `typeof` test.
- Live step implied: none.

### F-MAU-02-007 The consent-notice "seen" flag stores the customer's id on the phone and is never cleared, including after account deletion
- Severity: info
- Aspect: data, session and storage
- Where: apps/mobile/src/features/notifications/consentNoticeStore.ts:17, :28-34
- Effective: yes
- What is wrong: `markConsentSeen` writes `spicymeal.notifConsent.seen.v1:<userId>` to AsyncStorage. No code removes it on sign-out or on account deletion (search for the prefix finds only this file). On a shared phone the device keeps one key per customer who ever saw the screen.
- Evidence: line 17 `const KEY_PREFIX = 'spicymeal.notifConsent.seen.v1:';`; line 30 `await AsyncStorage.setItem(KEY_PREFIX + userId, '1');`. `grep -rn "notifConsent.seen"` over `apps/mobile/src` returns only this file.
- How to reproduce or confirm: read the file; search for the prefix.
- Impact: a customer's account UUID survives account deletion on the device. It is not shown anywhere and identifies nothing without database access.
- Confidence: confirmed by reading.
- Suggested fix: clear the key in the account-deletion finish path, or key it by a hash.
- Live step implied: none.

### F-MAU-02-008 usePushDeviceSync says a failed claim waits "until the next sign-in"; it actually retries at every mount of the tabs layout
- Severity: info
- Aspect: truth of comments
- Where: apps/mobile/src/features/notifications/usePushDeviceSync.ts:30-31, :50, :133
- Effective: no (comment)
- What is wrong: `claimed` is a `useRef(false)` inside the hook, so it resets whenever the component that calls it remounts (`useNotificationOnboarding`, mounted by `apps/mobile/src/app/(tabs)/_layout.tsx`), including every cold start with a persisted session. The comments say the hook gives up "until the next sign-in". The behaviour is better than described: the shared-phone claim is retried at each launch.
- Evidence: line 50 `/** Bounded: a few quick tries, then wait for the next sign-in. */`; line 110 `const claimed = useRef(false);`; line 133 `// give up until next sign-in`.
- How to reproduce or confirm: read the hook and its caller.
- Impact: none; a reader underestimates how often the claim runs (one `push_devices` select per launch while signed in, and a register only on a definite absence).
- Confidence: confirmed by reading.
- Suggested fix: say "until the next sign-in or app launch".
- Live step implied: none.
