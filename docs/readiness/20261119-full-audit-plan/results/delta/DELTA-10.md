# DELTA-10 findings

Slice: 25 customer-app files changed between fe53628 and 6220ee3 (card checkout key and total check, pending-session pointer hardening, payment return route, sign-out failure handling, push language sync, banner route allow-list, new error kinds and strings).

Method: every diff read in full; every changed hunk read with its context; added files and files under 400 lines read whole. Server claims the client relies on were checked in the migration and Edge Function sources and, where a function body mattered, against the template database (read-only): `register_push_device` body, the `push_devices` policy, `begin_checkout_session` arguments and the column grant on `checkout_sessions.total`. Nothing was run on a device; the vitest suites were read, not executed.

### F-DELTA-10-001 The "stay signed in, and say so" message for a failed sign-out is an `Alert.alert`, which does nothing on the web export of the same screens

- Severity: low
- Aspect: failure (5.1 item 4); platform (5.5, navigation and web export); truth of comments (5.1 item 8)
- Where: `apps/mobile/src/features/profile/ProfileScreen.tsx:90-98` (`onSignOut`); `apps/mobile/src/features/account/DeleteAccountScreen.tsx:150-158` (`finish`); `apps/mobile/src/services/api.ts:93-101`
- Effective: yes on the `/app` web build; no on native
- What is wrong: the fix for F-TA3-001 makes `auth.signOut` throw, and both callers catch it and show `Alert.alert('Could not sign out', ...)`. React Native Web implements `Alert.alert` as an empty function, so on the web export the catch swallows the error and the customer sees nothing happen. The comment in the catch says "stay signed in and say so"; on web only the first half is true. The session is correctly kept, so no wrong state is shown, but the customer has no cue to retry or to check the connection.
- Evidence: `ProfileScreen.tsx:94` `Alert.alert(` inside `catch`; `DeleteAccountScreen.tsx:156` `Alert.alert(pick('Could not sign out', ...), pick('Check your connection and try again.', ...));`. The installed web library: `scratchpad/wt/fixconsole/apps/mobile/node_modules/react-native-web/dist/exports/Alert/index.js:9-11` reads `class Alert { static alert() {} }`. The customer web app is the same Expo app (`docs/DEPLOY.md` line 12: `/app/` is the "Expo/React Native Web export from `apps/mobile/`"). `apps/mobile/package.json` lists `react-native-web` at `~0.21.4`; the inspected copy's version was not read, so the no-op is established for that copy only. The earlier finding F-MLB-03-003 records the same API as unusable in `openDirections`, so the pattern was already known in this tree. A search of the five `*.web.*` files under `apps/mobile/src` for `Alert` found nothing (control: the same files all contain `export`, so the search reads them), so no web replacement of `Alert` exists there; a Metro alias outside those files was not searched.
- How to reproduce or confirm: run the web export, sign in, switch the network off, press Sign out on Profile: the screen stays as it was and no message appears. Not run here.
- Impact: a customer on the web app who presses Sign out while offline gets no feedback and may believe they are signed out on a shared computer. The session stays valid, so it is a silent failure of a privacy-relevant action, not a data exposure by itself.
- Confidence: likely. The no-op was read in an installed copy; the exact version used by the production export and the absence of a shim were checked by search only.
- Suggested fix: use a message rendered by the app itself (the screens' existing `error` or toast pattern) rather than `Alert.alert`, or branch on the platform.
- Live step implied: a web deploy (merge); a mobile build only if native copy changes.

### F-DELTA-10-002 Two comments in the payment return route now say the opposite of the code

- Severity: low
- Aspect: truth of comments (5.1 item 8)
- Where: `apps/mobile/src/app/payment/return.tsx:16-17` and `:61-63`
- Effective: yes (comment only)
- What is wrong: the header says "Presentation only in this pass — the effect, the UUID guard and every routing decision are unchanged". The effect has changed: a link now saves its session id only when nothing else is pending or the same session is. The comment at line 61 says "the deep-link session id is authoritative for THIS return" and that it is persisted "so the shared recovery resolves exactly this charge"; when a different session is pending, the link's id is ignored and recovery resolves the pending one.
- Evidence: `return.tsx:16` `Presentation only in this pass — the effect, the UUID guard and every routing`; `:61` `// Session flow: the deep-link session id is authoritative for THIS return.`; `:71-72` `const existing = await loadPendingSession();` then `if (!existing || existing.sessionId === sid) await savePendingSession(sid, Date.now());`. The new comment at `:64-70` states the intended rule correctly, so the file now contradicts itself.
- How to reproduce or confirm: read the file; no execution needed.
- Impact: a maintainer who trusts the header may treat the route as unchanged presentation code and remove the guard, or may rely on the link's id being authoritative. The pinning test `pendingSessionPointerWiring.test.ts:28-37` would catch removal of the guard, which limits the harm.
- Confidence: confirmed.
- Suggested fix: reword the header and the line-61 comment to the rule the guard implements.
- Live step implied: none.

### F-DELTA-10-003 A card checkout whose server total differs from the screen cannot be retried with the same details until the session expires, and the message does not say so

- Severity: low
- Aspect: failure (5.1 item 4); concurrency and idempotency (item 5); money (item 7)
- Where: `apps/mobile/src/features/checkout/CheckoutScreen.tsx:917-930` (new session) and `:853-863` (resumed session); `supabase/migrations/20261020…_checkout_session_input_match.sql:215-216`; `apps/mobile/src/features/cart/cartOrderBody.ts:44-46`; `apps/mobile/src/store/CartProvider.tsx:50-56`
- Effective: yes (card payment is live)
- What is wrong: when `begin_checkout_session` answers with a total that differs from the shown total, the screen sets `checkoutTotalChanged`, saves nothing and abandons nothing. The checkout key is derived from the order inputs only, with no price in it, and the server returns the existing live session for an unchanged fingerprint. So a retry with the same details gets the same session and the same mismatch, for up to the session's 30-minute window. The same holds when a price, delivery fee or setting changes after a session was begun and the cart is re-priced: the preview moves, the key and fingerprint do not, and the old session keeps being returned. In the resume branch the message is `checkoutEarlierPaymentOpen` ("for different order details"), which is not the cause in that case. The fail-closed behaviour is right (nothing is charged that was not shown); the gap is that the recovery path the message promises ("try again") does not exist for unchanged details.
- Evidence: `CheckoutScreen.tsx:921-929` the mismatch branch calls `captureMessage(...)` then `setError(t('checkoutTotalChanged'))` and nothing else; `:918` `} else if (!sessionTotalMatchesShown(session.total, totals.total)) {`. SQL: `if v_existing.input_fingerprint is not distinct from v_fingerprint then return v_existing;` (lines 215-216), and the fingerprint (lines 167-176) holds branch, order type, items, address, coupon, notes and points, no amounts. The signature that rotates the cart key is `JSON.stringify(cartOrderItems(items))` (`cartOrderBody.ts:45`), and `CartProvider.tsx:50-52` states a re-price "must keep the key". Session lifetime: `supabase/migrations/20260712…_checkout_sessions.sql:53` `expires_at ... default now() + interval '30 minutes'`. The template database confirms `begin_checkout_session` still carries the fingerprint comparison (a search for the literal returned true).
- How to reproduce or confirm: on a local database, begin a card session for a cart, change a product price or the branch delivery fee, call `begin_checkout_session` again with the same arguments and key: the first session is returned with its old `total`. Not run (needs an authenticated customer and seed data).
- Impact: a customer who meets any preview-versus-server difference, including a price change between two attempts, cannot pay by card for that exact order for up to 30 minutes and is told to "check your order details", which will not help. They can pay by cash, or change any detail, which yields a new key. No money is mis-charged.
- Confidence: likely. The code path is read in full; the price-change trigger was reasoned from the code, not executed. Executing the two calls above would settle it.
- Suggested fix: on a mismatch, ask the server to drop the unpaid session (the existing abandon action) so the next attempt prices afresh, or fold the shown total into the key; and use a message that says the earlier quote is being replaced.
- Live step implied: a mobile build; no database change if the abandon action is used.

### F-DELTA-10-004 The push-language sync effect has no executed test; its ordering claims are pinned only by source text

- Severity: low
- Aspect: tests (5.1 item 10); concurrency (item 5)
- Where: `apps/mobile/src/features/notifications/usePushDeviceSync.ts:151-182`; `apps/mobile/src/features/notifications/languageSyncWiring.test.ts:119-157`
- Effective: yes
- What is wrong: the new effect carries real logic: a single-flight flag, a `wantLang` loop meant to survive en to ar to en, and a signed-in check after the write. The comment says "a quick en -> ar -> en cannot land out of order". The tests that cover it (`languageSyncWiring.test.ts:125-135`) assert only that certain strings occur in the source; the executed tests cover `syncDeviceLang` and the write queue, not the hook. I traced the loop by hand and found no defect, so this is a gap, not a bug.
- Evidence: `languageSyncWiring.test.ts:126-128` `expect(hook).toContain('syncDeviceLang(target)'); ... toContain('}, [signedIn, lang, settled]);');`. Component-test tooling exists in the package, so the gap is not forced: the search `grep -rln "renderHook\|react-test-renderer\|@testing-library" src package.json` returned `ordersTabGate.test.tsx`, `paymentStatusDialog.test.tsx` and `catalogLanguage.test.tsx`; no test imports `usePushDeviceSync` except as a source string (`permissionPromptsWiring.test.ts:124`). This repeats the earlier finding F-MAU-03-008 for the new code.
- How to reproduce or confirm: change the loop's exit test to `if (wantLang.current !== target) return;` in a scratch copy; the suite still passes because only strings are compared. Not run.
- Impact: a later edit to the loop could leave the server language wrong, or write after sign-out, with a green suite. Effect on customers would be push copy in the wrong language.
- Confidence: confirmed that the effect is untested; the mutation was reasoned, not run.
- Suggested fix: a hook test with mocked `syncDeviceLang` covering the en-ar-en sequence, sign-out during a write, and the failure path.
- Live step implied: none.

## Earlier findings touched

- F-MLB-05-001, F-MLB-05-S002, F-MLB-06-S001 (sign-out ignores a failed logout): fixed on native. `apps/mobile/src/services/api.ts:98-101` throws on the SDK error before `AuthProvider.signOut` clears state (`store/AuthProvider.tsx:149-157`), and both screens catch. Partly on web, because the message is a no-op there (F-DELTA-10-001).
- F-MUI-01-001 (a payment-return link writes any session id into the device-wide slot): fixed. `app/payment/return.tsx:71-72` saves a link's id only when no session is pending or it is the pending one.
- F-MCO-02-001, F-MCO-02-S001 (a session the customer cannot see is resumed for ever, blocking every order): fixed. `features/checkout/pendingSession.ts:251-263` clears the pointer on the exact server sentence, which exists at `supabase/functions/payment-verify/index.ts:108` and is pinned by `pendingSessionPointerWiring.test.ts:19-22`.
- F-MCO-01-S001 (a pending card checkout is device-wide and locks the next account out): partly. The lockout ends because the next account's verify returns not-found and the pointer is dropped; the pointer still survives sign-out.
- F-MCO-01-S002 (resuming an open card checkout ignores changed order details): fixed on the Place Order path (`CheckoutScreen.tsx:853-863` total check, `:842-850` abandon on a changed key), not on the screen-entry path (`CheckoutScreen.tsx:329`, unchanged); that remainder is recorded in the sibling slice as F-DELTA-08-001.
- F-MUI-01-002 (a return link with any `order` id empties the cart): not fixed (`return.tsx:58-59` unchanged).
- F-MCA-02-001 (a banner tap can push the product screen twice): not fixed; the new `onTap` still pushes once per press with no guard. The banner route itself is now allow-listed (F-X10-002 from the cross-cutting audit).
- F-MAU-02-005 (comments say device writes use the RLS-scoped client; they use a SECURITY DEFINER RPC): not fixed; the header at `pushRegistration.ts:11-13` is unchanged.
- F-MAU-03-008 (the consent and sign-in claim hooks have no behavioural test): not fixed, and the new language effect inherits the gap (F-DELTA-10-004).

## Not verified

- Nothing was executed on a device or in a browser. The vitest suites in this slice were read, not run; mutation claims in F-DELTA-10-003 and F-DELTA-10-004 are reasoned.
- `react-native-web`'s `Alert.alert` no-op was read in an installed copy in another worktree; the version used by the production web export was not checked.
- The server's 30-minute reuse behaviour and the price-drift trigger in F-DELTA-10-003 were read from SQL, not called.
- The Arabic strings added in `i18n/strings.ts` (`errOrderPointsReserved`, `checkoutTotalChanged`, `checkoutEarlierPaymentOpen`, `checkoutAlreadyPlaced`) are marked engineering-drafted in the file and have had no native read; I did not judge their wording.
- A hung queued device write (a network call with no timeout) would delay `deactivateThisDevice` in the account-deletion sign-out, since every device write now shares one queue. Not exercised; the same network calls were already unbounded before the change.
- Whether `payment-initiate` and `payment-verify` accept a derived key in all paths (for example the settled zero-total session) was read in the migration only, not run.
