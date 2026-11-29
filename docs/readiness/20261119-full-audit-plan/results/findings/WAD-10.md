# WAD-10 findings: console notifications hook (`useAdminPush.ts`)

Package file: `src/components/admin/useAdminPush.ts` (171 lines, blob 6c3eb1e1d345,
read 1-171). Its helpers were read to judge it: `src/lib/adminPushApi.ts`,
`src/lib/pwa/adminPushState.ts`, `src/lib/pwa/pushSupport.ts`,
`src/lib/pwa/pushSubscription.ts`, `src/components/admin/view/PushBell.tsx`,
`src/lib/pwa/registerServiceWorker.ts`, the three RPC bodies in
`supabase/migrations/20260927120000_admin_push_subscriptions.sql:112-215` and
the sender's recipient query in `supabase/functions/admin-push-dispatch/index.ts`.

Current tree (`auditcur3`, 50a2241): `useAdminPush.ts`, `adminPushApi.ts`,
`adminPushState.ts`, `pushSupport.ts`, `pushSubscription.ts` and
`registerServiceWorker.ts` are byte-identical to the pinned tree (`diff -q`
silent). `PushBell.tsx` differs by one colour class (`text-mint` to
`text-mint-ink`); `AdminDashboard.tsx` and `AdminHeader.tsx` differ, but not in
any push line. So every finding below is still present today.

Method note: the hook was traced by reading, not executed. It needs a browser
(`PushManager`, `Notification`, a service worker), and nothing on the local
database touches it. Confidence is stated per finding.

### F-WAD-10-001 The toggle chooses turn-off or turn-on from the local browser subscription, not from the state shown, so one click can do the opposite and can remove another admin's local subscription

- Severity: medium
- Aspect: Correctness; Concurrency and idempotency; Failure; Data
- Where: `src/components/admin/useAdminPush.ts:97-99` (direction), `:103-110` (off path), `:128-145` (subscribe then save)
- Effective: yes
- What is wrong: `toggle` calls `currentEndpoint()` and branches on it (`if (endpoint) { /* OFF */ } else { /* ON */ }`). The displayed state comes from a different rule (line 76: `subscribed: server.subscribed && endpoint !== null`). The two disagree whenever the browser holds a push subscription the server does not attribute to this admin. Then the bell shows `off`, and the first click runs the OFF path: it unsubscribes the browser and calls `delete_admin_push_subscription`, which matches nothing for this caller. The state is `off` again, so the click did nothing visible, and a second click is needed to enable. Two ways to reach the disagreement: (a) `subscribe()` succeeds (line 128) and `saveAdminPushSubscription` fails (line 141, it throws on any RPC error), leaving a live browser subscription with no server row and no rollback (only the incomplete-subscription case at line 137 unsubscribes); (b) a shared browser: admin A subscribed, then admin B signs in. For B the server reports `subscribed = false` (the RPC filters on `admin_id = auth.uid()`, migration line 203), but the endpoint exists locally.
- Evidence: `useAdminPush.ts:97` `const endpoint = await currentEndpoint();`, `:99` `if (endpoint) {`, `:106` `await sub?.unsubscribe();`, `:110` `await deleteAdminPushSubscription(endpoint);`. Server scoping: `20260927120000_admin_push_subscriptions.sql:175-176` `where endpoint = p_endpoint and admin_id = auth.uid();` and `:201-204` `where admin_id = auth.uid() and p_endpoint is not null and endpoint = p_endpoint`. Case (b) on a shared browser: B's click runs `sub.unsubscribe()` on the subscription that belongs to A's row, so A's alerts on that browser stop and A's row stays in the table until the sender sees a gone endpoint and prunes it (`admin-push-dispatch/index.ts:373-377`).
- How to reproduce or confirm: in a browser with a working service worker, subscribe as admin A, sign out, sign in as admin B on the same browser, press the bell once (observe it stays "off"), press again (now it enables). For (a), make the save RPC fail once (offline right after the browser prompt), then press again.
- Impact: an admin enabling closure alerts after a transient failure, or on a shared console device, sees a button that does nothing on the first press, and may conclude alerts are broken. On a shared device the first press also silently ends the other admin's local subscription. No data is exposed; alerts are an operational convenience, which is why this is medium rather than higher.
- Confidence: confirmed by code trace; not executed in a browser. A browser run would settle the shared-browser details.
- Suggested fix: direction: decide from the resolved state (`on` means turn off, `off` means turn on), and in the ON path reuse or replace an existing local subscription rather than treating it as "already on"; roll the browser subscription back when the save fails.
- Live step implied: none. Console build and deploy only.
- Fixed since the pinned commit: no. Same lines at `auditcur3/src/components/admin/useAdminPush.ts:97-145` (file identical).

### F-WAD-10-002 Dismissing the permission prompt is reported as "blocked" and the control stops being a button until the page is reloaded

- Severity: low
- Aspect: Correctness; Failure
- Where: `src/components/admin/useAdminPush.ts:115-119`; `src/components/admin/view/PushBell.tsx:74-89`; `src/lib/pwa/adminPushState.ts:59-61`
- Effective: yes
- What is wrong: the ON path treats every result other than `'granted'` as a denial: `if (permission !== 'granted') { if (alive.current) setState('denied'); return; }`. `Notification.requestPermission()` also resolves `'default'` when the admin closes the prompt without choosing. `'denied'` is not actionable (`isActionable` is true only for `on` and `off`), so `PushBell` renders the static chip, whose title is "Notifications are blocked — allow them for this site in your browser settings" (`adminLocales.ts:56`). The `return` skips the `refresh()` at line 159, so nothing corrects the state; only a reload or a later `refresh` does (a reload re-reads `Notification.permission`, which is still `default`, and returns `off`).
- Evidence: `useAdminPush.ts:116` `if (permission !== 'granted') {`, `:117` `if (alive.current) setState('denied');`; `adminPushState.ts:60` `return state === 'on' || state === 'off';`; `PushBell.tsx:74` `if (!isActionable(state)) {`.
- How to reproduce or confirm: click the bell, close the browser permission prompt with its dismiss control, observe the chip. Not executed.
- Impact: an admin who misses or dismisses the prompt is told notifications are blocked (wrong advice, nothing is blocked) and cannot retry without reloading. Annoyance, with a workaround.
- Confidence: likely (browsers return `default` on dismissal; the code trace is certain).
- Suggested fix: map only `'denied'` to `denied`; on `'default'` stay `off` and refresh.
- Live step implied: none.
- Fixed since the pinned commit: no. Same at `auditcur3/src/components/admin/useAdminPush.ts:115-119`.

### F-WAD-10-003 Two awaits in the toggle have no bound, so a failed worker registration or a slow sender leaves the bell disabled and busy, against the file's own stated design

- Severity: low
- Aspect: Failure; Truth of comments
- Where: `src/components/admin/useAdminPush.ts:127` (`navigator.serviceWorker.ready`), `:156` (`sendAdminPushConfirmation`), `:4-10` (header comment), `:89-92` and `:163-166` (busy lifecycle)
- Effective: yes
- What is wrong: the header promises "a hung promise in this hook would be a far more expensive bug than 'the bell does not light up'". `navigator.serviceWorker.ready` never resolves if no worker ever becomes active. Registration failure is swallowed by design (`registerServiceWorker.ts:25-27`, returns `null`), and the page cannot tell, so on a browser where `'serviceWorker' in navigator` is true but registration fails (a failed fetch of `/sw.js`, a blocked scope) the ON path waits forever. `working.current` and `busy` stay set, so the button is `disabled` (PushBell `disabled={busy}`, line 96) with the label "Working…" until reload. The confirmation call (line 156) is awaited before `refresh()` and `finally`, and `supabase.functions.invoke` has no timeout there, so a slow or hung sender also holds the control busy although the hook's own comment says a failure there must not matter.
- Evidence: `useAdminPush.ts:127` `const reg = await navigator.serviceWorker.ready;`, `:156` `await sendAdminPushConfirmation(serialized.endpoint).catch(() => undefined);`, `:164-165` `working.current = false; if (alive.current) setBusy(false);` (reached only when the awaits settle); `registerServiceWorker.ts:25` `} catch {` `return null;`.
- How to reproduce or confirm: block `/sw.js` in the browser's network panel, load the console, press the bell. Not executed.
- Impact: a stuck "Working…" control for the rest of the page session, in an uncommon but realistic failure. Alerts, not orders, are affected.
- Confidence: likely; the hang of `ready` without a registration is documented web-platform behaviour, the trigger frequency is not measured.
- Suggested fix: race both awaits against a timeout and report a failure state; fire the confirmation without awaiting it before `refresh()`.
- Live step implied: none.
- Fixed since the pinned commit: no. Same at `auditcur3/src/components/admin/useAdminPush.ts:127,156`.

### F-WAD-10-004 Nothing removes an admin's subscription when they sign out or lose the admin role, and the hook is disabled for everyone else, so the browser keeps receiving closure alerts

- Severity: low
- Aspect: Authorization; Data; Failure
- Where: `src/components/admin/useAdminPush.ts:81-87` (the only effect: refresh on enable, nothing on disable), `:89-168`; `src/components/AdminDashboard.tsx:115` (`useAdminPush(adminLang, isAdmin)`); `src/context/AppContext.tsx:781-786` (`signOut` has no push step); sender query `supabase/functions/admin-push-dispatch/index.ts:255-257`
- Effective: yes
- What is wrong: a subscription row is created while the admin is signed in and is removed only by that admin pressing the bell again (line 110). Sign-out calls `flushSettings`, `auth.signOut` and `resetToGuest` and nothing about push. When `enabled` goes false the effect only flips `alive`; the hook never unsubscribes or deletes. The fan-out reads every row with no role check: `.from('admin_push_subscriptions').select('id, endpoint, p256dh, auth, lang, failure_count')` and `.eq('admin_id', callerId)` only in the self scope (lines 255-263). The migration comment at `20260927120000_admin_push_subscriptions.sql:136-138` says a shared device "must not keep pushing to the previous signer-in", but the reassignment only happens when the next signer-in is an admin who subscribes (upsert on `endpoint`). A branch operator, call-centre agent or a demoted admin who uses the same browser afterwards never triggers it, and the row's `admin_id` still points at the old admin. The row is also not deleted when the profile's role changes (it is cascaded only on profile deletion, migration line 67).
- Evidence: `AppContext.tsx:781-786` `const signOut = useCallback(async () => { ... await flushSettings(); await auth.signOut(); resetToGuest(); }` (a grep for `admin_push`, `pushManager` and `unsubscribe` in `AppContext.tsx` finds only the auth-listener unsubscribe at line 638); the positive control for that grep was `grep -rn "pushManager"` finding `useAdminPush.ts`, `adminPushApi.ts` and `pushSubscription.ts`.
- How to reproduce or confirm: local only: in the local database, insert a subscription row for an admin id, demote that profile, call the sender's fan-out path in a harness, and observe the row is still selected. A browser run would show the lock-screen effect.
- Impact: branch-closure notices (which item, size or delivery is closed at which branch) keep appearing on a shared tablet or phone after the admin has signed out. Operational data only, no customer data, no money. Low, but it contradicts the migration's own stated intent for shared devices.
- Confidence: likely; the absence of any cleanup is confirmed by search, the notification behaviour on a real device is not exercised.
- Suggested fix: on sign-out, or when `enabled` turns false, delete this endpoint's row and unsubscribe locally; and have the sender skip rows whose admin no longer passes the admin predicate.
- Live step implied: a sender change would need an Edge Function deploy, which is an owner action under CLAUDE.md §5. The console half needs none.
- Fixed since the pinned commit: no. `auditcur3/src/components/admin/useAdminPush.ts:81-87` and `auditcur3/src/context/AppContext.tsx` signOut are unchanged in this respect.

### F-WAD-10-005 A transient failure to read push state is shown as "not configured", including right after a successful enable

- Severity: low
- Aspect: Failure; Correctness
- Where: `src/components/admin/useAdminPush.ts:60`, `:67-78`, `:121-125`; `src/lib/adminPushApi.ts:44-48`
- Effective: yes
- What is wrong: `fetchAdminPushState` returns `UNCONFIGURED` for any RPC error (`if (error || !data) return UNCONFIGURED;`), which cannot be told apart from a real "no VAPID key" answer. `refresh` then resolves `not-configured`, a non-actionable chip saying the feature is not set up. After a successful enable, the final `refresh()` (line 159) can hit a network blip and replace `on` with `not-configured` although the subscription was saved. In the ON path the same read at line 121 makes a transient error look like a missing key (`setState('not-configured')`, line 123) after the admin already granted permission.
- Evidence: `adminPushApi.ts:48` `if (error || !data) return UNCONFIGURED;`; `useAdminPush.ts:122-123` `if (!server.configured || !server.vapidPublicKey) { if (alive.current) setState('not-configured');`.
- How to reproduce or confirm: make the `admin_push_state` call fail after the save succeeds (offline), observe the chip. Not executed.
- Impact: a misleading state until reload; no data effect. The fail-soft choice is deliberate and documented in `adminPushApi.ts:35-43`; the defect is that failure and "not configured" share one value.
- Confidence: confirmed by code trace.
- Suggested fix: return a distinct "unknown" result and keep the last known state on it.
- Live step implied: none.
- Fixed since the pinned commit: no. Same at `auditcur3/src/lib/adminPushApi.ts:44-48` and `auditcur3/src/components/admin/useAdminPush.ts:59-78`.

### F-WAD-10-006 The hook has no test, and its toggle and refresh branches (the source of findings 001 to 005) are untested

- Severity: low
- Aspect: Tests
- Where: `src/components/admin/useAdminPush.ts:41-171`
- Effective: yes
- What is wrong: the pure helpers have tests (`adminPushState`, `pushSupport`, `pushSubscription`, `adminPushApi.test.ts`, `PushBell.test.tsx`), but no test imports `useAdminPush`. A search for the hook name over `src` finds only its definition and `AdminDashboard.tsx:12,115`. The positive control for the search: `grep -rn "useAdminPush" src` does find those two files. No test pins the direction rule, the dismissed-prompt outcome, the failed-save rollback or the busy lifecycle.
- Evidence: `grep -rn "useAdminPush" src --include=*.ts --include=*.tsx` returns `AdminDashboard.tsx:12`, `AdminDashboard.tsx:115` and the hook file only.
- How to reproduce or confirm: the command above.
- Impact: the stateful half of the feature has no regression guard. Not a money or access path, hence low.
- Confidence: confirmed.
- Suggested fix: a hook test with mocked `navigator.serviceWorker`, `Notification` and the API module covering the four toggle outcomes.
- Live step implied: none.
- Fixed since the pinned commit: no. `auditcur3` has no `useAdminPush` test either (the same search over the current tree lists the hook and `AdminDashboard.tsx` only).

### F-WAD-10-007 The `error` string is documented as telling the header what went wrong, but the header only uses its truthiness

- Severity: info
- Aspect: Truth of comments; Dead and duplicate code
- Where: `src/components/admin/useAdminPush.ts:26` and `:161`; `src/components/admin/view/PushBell.tsx:36`
- Effective: yes
- What is wrong: the interface comment says "Set after a failed enable/disable so the header can say what went wrong", and `:161` stores `e.message`. `pushBellLabel` tests `if (error) return l.failed;` and never prints the message, so the content is never shown. Also `error` is only cleared at the start of the next toggle (line 93), so the failed label overrides the real state label (`PushBell.tsx:36` runs before the `switch`) until the admin presses again.
- Evidence: `PushBell.tsx:36` `if (error) return l.failed;`.
- How to reproduce or confirm: read the two files.
- Impact: none beyond a comment that overstates; the stored message could carry an English server message, and not showing it avoids an untranslated string in an Arabic console, so this may be the better behaviour.
- Confidence: confirmed.
- Suggested fix: update the comment, or show a mapped, translated reason.
- Live step implied: none.
- Fixed since the pinned commit: no.

### F-WAD-10-008 The permission prompt is requested after two awaits, which iOS Safari may not accept as the click's user gesture

- Severity: info
- Aspect: Correctness
- Where: `src/components/admin/useAdminPush.ts:89-115`
- Effective: unknown
- What is wrong: the comment at `:112-114` says the prompt "must come from this click". In the ON path the call at `:115` follows `await currentEndpoint()` (two further awaits, lines 33-34). Chrome keeps transient user activation for several seconds, so this works there. WebKit's rules for the activation window across awaited promises are stricter and I could not check them here. If Safari on an installed iPhone console rejects it, the prompt never appears and the admin gets nothing, since iOS is the main reason this feature has a seven-state resolver.
- Evidence: `useAdminPush.ts:97` `const endpoint = await currentEndpoint();` precedes `:115` `const permission = await Notification.requestPermission();`.
- How to reproduce or confirm: on a real iPhone with the console installed to the Home Screen, press the bell; needs a device, not available here.
- Impact: unknown.
- Confidence: suspected; a device run would settle it.
- Suggested fix: if it fails on device, call `requestPermission()` first in the handler and look up the endpoint afterwards.
- Live step implied: none.
- Fixed since the pinned commit: no.
