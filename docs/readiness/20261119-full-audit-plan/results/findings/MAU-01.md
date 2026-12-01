# MAU-01 findings: mobile auth, account deletion, legal screens

Package files, all read in full from disk at the pinned tree (each blob
recomputed with `git hash-object` and equal to `ledger.tsv`):
`apps/mobile/src/features/account/DeleteAccountScreen.tsx` (1-430),
`accountDeletion.test.ts` (1-150), `accountDeletion.ts` (1-120),
`apps/mobile/src/features/auth/LoginScreen.tsx` (1-124), `PhoneOtpLogin.tsx`
(1-277), `SignInPrompt.tsx` (1-69), `guestBrowsingWiring.test.ts` (1-112),
`loginAvailability.test.ts` (1-126), `loginAvailability.ts` (1-96),
`ordersTabGate.test.tsx` (1-80), `returnPath.test.ts` (1-100), `returnPath.ts`
(1-92), `signInA11yWiring.test.ts` (1-52),
`apps/mobile/src/features/legal/LegalDocScreen.tsx` (1-79),
`LegalListScreen.tsx` (1-43, compressed).

Method. Lenses §5.1 on every line and §5.5. Each client call was followed to
its server counterpart and read there: `services/api.ts` (`auth`, `legal`,
`accountDeletion`, `pushDevices.deactivateToken`),
`supabase/functions/account-delete-request/index.ts` (1-165),
`supabase/functions/_shared/accountDeletion.ts:133-149`,
`20260715130000_account_deletion_lock.sql:46-90`,
`20260712140000_legal_documents.sql:18-56`, the root stack
`apps/mobile/src/app/_layout.tsx:33-45`, the tabs layout redirect
`apps/mobile/src/app/(tabs)/_layout.tsx:38-50`, `OtpCodeInput.tsx:84-88`,
`Field.tsx:58,93-94`. Executed locally only: `npx vitest run
apps/mobile/src/features/account apps/mobile/src/features/auth` (6 files, 106
tests, all pass); `npx tsc --noEmit -p apps/mobile/tsconfig.json
--noUnusedLocals`; a scratch vitest probe of `isLikelyOffline` against the
installed `@supabase/functions-js` fetch-error message (probe deleted
afterwards). No database clone was needed: nothing in this package defines
SQL. `LegalListScreen.tsx` was read from the original file with `cat -n`
(every line complete) rather than pretty-printed, because the orchestrator's
rules forbid running a formatter on any file outside `results/`.

No critical or high findings.

### F-MAU-01-001 The deletion "lock" does not disable the iOS swipe-back gesture, although two comments say it does, so the automatic post-acceptance sign-out can be skipped

- Severity: low
- Aspect: correctness, truth of comments, navigation
- Where: `apps/mobile/src/features/account/DeleteAccountScreen.tsx:69-76`, `:154-161`; `apps/mobile/src/features/account/accountDeletion.ts:71-82`; `apps/mobile/src/app/_layout.tsx:42`
- Effective: yes (this is the shipped screen and the shipped stack config)
- What is wrong: the screen claims the app is LOCKED to the deletion state after acceptance, with "Header back is hidden and gestures off (below)" (`DeleteAccountScreen.tsx:71`) and "hardware back, header back, and gestures are all suppressed" (`accountDeletion.ts:73-74`). Only the Android hardware back (`BackHandler`, line 74) and the header back button (`showBack={!isDeletionLockedPhase(phase)}`, line 169) are suppressed. Nothing below disables gestures, and the root stack registers the route with no options: `<Stack.Screen name="account/delete" />` (`_layout.tsx:42`), while the routes that are meant to be gesture-locked say so explicitly (`select`, `payment/checkout`, `payment/return`, `receipt/[id]` carry `options={{ gestureEnabled: false }}`, `_layout.tsx:36-41`). On iOS the native-stack swipe-back is on by default. Swiping away in the `success` phase unmounts the screen, and the effect cleanup `return () => clearTimeout(id)` (line 160) cancels the 4-second auto sign-out that the comment at 154-156 says "safety must not depend on".
- Evidence: `grep -rn gestureEnabled apps/mobile/src` returns exactly the four lines `_layout.tsx:36,38,39,41` (known positives) and nothing for `account/delete`. `DeleteAccountScreen.tsx` contains no `gestureEnabled` and no `Stack.Screen`.
- How to reproduce or confirm: on an iOS build, submit a deletion with a valid code, and during the success card swipe from the left edge. Expect to land on Account settings, still signed in locally, with no sign-out after 4 s.
- Impact: the customer whose own deletion was just accepted stays signed in locally until their access token expires or the next refresh fails. Server controls still hold: the request is enqueued, the edge function revokes all refresh tokens (`account-delete-request/index.ts:142-145`) and the insert lock blocks new orders, checkout sessions, addresses and push devices (`20260715130000_account_deletion_lock.sql:68-86`); the tabs layout redirects back to the deletion screen when it next checks (`(tabs)/_layout.tsx:41-50`, on sign-in status change or app foreground). No other account is exposed. This is a documented defence weaker than described, with small impact.
- Confidence: likely. Read from code; not run on a device. A device run (or a native-stack options test) would settle it.
- Suggested fix: register `account/delete` with `gestureEnabled: false` (or set it from the screen while a locked phase is active), and correct the two comments; consider running the sign-out from an unmount path once `success` was reached.
- Live step implied: EAS build for the customer app.

### F-MAU-01-002 Password re-verification is offered to customers who cannot have a password, and a transient OTP failure forces them into it with no way back

- Severity: low
- Aspect: correctness, failure handling
- Where: `apps/mobile/src/features/account/DeleteAccountScreen.tsx:107-111`, `:121-123`, `:269-276`
- Effective: yes
- What is wrong: WhatsApp phone OTP is the only customer sign-in path (`PhoneOtpLogin.tsx:2-3`), so a customer's auth user carries a phone and no password. The server knows this and reports `reauthAvailable` only when the auth user has an email (`account-delete-request/index.ts:98`, `_shared/accountDeletion.ts:135`). The screen uses that flag only on the success branch of `sendOtp` (line 97) and does not keep it. (a) In OTP mode the link "Confirm with password instead" is rendered unconditionally (lines 269-276), and `usePasswordInstead` switches to `reauth` (line 122). (b) Any thrown error from `sendOtp` sets `setMethod('reauth')` (line 109), with the comment "still allow the password fallback". In `reauth` mode there is no control to return to OTP, so the customer is left with a password field that can only return "Incorrect password" (`delWrongPassword`).
- Evidence: line 109 `setMethod('reauth');` inside `catch (e)`; line 270 `onPress={usePasswordInstead}` with no `reauthAvailable` condition; server line 126 `verifyPassword(email, ...)` returns false at `account-delete-request/index.ts:58` `if (!email || !password) return false;` when there is no email.
- How to reproduce or confirm: local only, by reading; or in a dev build signed in as a phone-only user, tap "Confirm with password instead", enter anything and submit: the result is `verification_failed`.
- Impact: a customer who taps the link, or whose code request fails once, cannot finish deletion on this screen. Workaround: go back (allowed in `reverify`) and start again. Deletion is never wrongly granted; the server still decides.
- Confidence: likely. That phone-auth users have no email is inferred from the sign-in design; a count of auth users with an email would settle it, but that is a Production read this package does not make.
- Suggested fix: keep `reauthAvailable` in state; show the password link only when it is true; on a thrown `sendOtp` error fall back to `reauth` only when it is known to be available, otherwise stay on OTP with a retry or show `unavailable`.
- Live step implied: EAS build.

### F-MAU-01-003 `isLikelyOffline` never recognises the error an offline Edge Function call actually produces, so the offline message is unreachable for send and submit

- Severity: low
- Aspect: failure handling, tests
- Where: `apps/mobile/src/features/account/accountDeletion.ts:65-69`; callers `DeleteAccountScreen.tsx:110`, `:139`; test `accountDeletion.test.ts:106-117`
- Effective: yes
- What is wrong: `accountDeletion.sendOtp` and `submit` call `supabase.functions.invoke` and rethrow `new Error(error.message)` (`services/api.ts`, `accountDeletion` block). When the network is down, functions-js wraps the fetch failure as `FunctionsFetchError` with the fixed message "Failed to send a request to the Edge Function" (`apps/mobile/node_modules/@supabase/functions-js/dist/main/types.js:43`, version 2.119.0; thrown at `FunctionsClient.js:266-267`). None of the regex alternatives at line 68 match that text, so the screen shows `delOtpUnavailable` or `delError` instead of `delOffline`. The tests only exercise hand-written messages (`'Network request failed'`, `'fetch failed: …'`), not the SDK's.
- Evidence: scratch vitest probe importing the real function printed `known-positive true` for `new Error('Network request failed')` and `functions-fetch false` for `new Error('Failed to send a request to the Edge Function')`.
- How to reproduce or confirm: run the two calls above in a vitest file that imports `isLikelyOffline`.
- Impact: an offline customer is told something went wrong, or that code verification is unavailable, rather than to check their connection. No security impact.
- Confidence: confirmed for the message mismatch; the on-device path is read from code.
- Suggested fix: classify on the error type (`FunctionsFetchError`) before rethrowing, or reuse the app's shared failure classifier; add a test with the SDK's literal message.
- Live step implied: EAS build.

### F-MAU-01-004 The resend countdown appends an English "s" in the Arabic interface

- Severity: low
- Aspect: bilingual
- Where: `apps/mobile/src/features/auth/PhoneOtpLogin.tsx:238`; `apps/mobile/src/features/account/DeleteAccountScreen.tsx:264`
- Effective: yes
- What is wrong: both render `` `${t('resendIn')} ${cooldown}s` ``. `resendIn` is localized (`strings.ts:315` "Resend in", `:684` "إعادة الإرسال خلال"), but the unit is a hard-coded Latin `s`, so Arabic users see "إعادة الإرسال خلال 30s".
- Evidence: the two lines quoted; `grep -n resendIn apps/mobile/src/i18n/strings.ts` shows only the prefix is translated.
- How to reproduce or confirm: switch the app to Arabic, request a login code, read the resend line.
- Impact: cosmetic, on the login screen every customer sees.
- Confidence: confirmed.
- Suggested fix: a localized string with a placeholder for the count (for example "ثانية" in Arabic).
- Live step implied: EAS build.

### F-MAU-01-005 `LegalListScreen.tsx` is machine-compressed, and its policy rows announce a stray chevron

- Severity: low
- Aspect: maintainability, accessibility, dead code
- Where: `apps/mobile/src/features/legal/LegalListScreen.tsx:23-43` (lines up to 963 characters; line 43 holds the whole style sheet); `:37`; `:25`, `:36`
- Effective: yes
- What is wrong: (a) The file is compressed source (seven lines over 200 characters, line 43 at 963), which the plan requires recording; it defeats review and line-based diffing. (b) Each policy row is a `Pressable` with `accessibilityRole="button"` and no `accessibilityLabel` (line 37), and its children are the title and a `›`/`‹` glyph, so screen readers read the glyph as part of the button name; the support rows and the Account row do set a label (lines 33, 39). (c) The load failure computes a localized message through `failureMessage(...)` into `error` (line 25) but the UI never renders it, showing a fixed `pick('Could not load documents.', …)` instead (line 36); the computed text is used only as a boolean (the call still reports to Sentry).
- Evidence: `awk '{print NR": "length($0)}'` gives 25:278, 33:531, 34:353, 36:386, 37:365, 39:422, 43:963.
- How to reproduce or confirm: the `awk` command above; VoiceOver on Profile → Legal & Support.
- Impact: review cost; a minor screen-reader nuisance; an offline-specific message never reaches the customer.
- Confidence: confirmed (a, c); likely (b), not run under a screen reader.
- Suggested fix: format the file normally; set `accessibilityLabel` to the document title and hide the chevron from accessibility; render `error` or drop the variable.
- Live step implied: EAS build.

### F-MAU-01-006 A comment claims the support phone number is rendered mono and forced LTR; it is neither

- Severity: low
- Aspect: truth of comments
- Where: `apps/mobile/src/features/account/DeleteAccountScreen.tsx:383-384`
- Effective: yes
- What is wrong: the comment "A phone number is a structured number — mono, and always LTR." sits on a plain `<Text variant="label" tone="ember" align="center">`, which uses the language font (`design-system/ui/Text.tsx:29,65`) and sets no `writingDirection`. Compare the OTP field at lines 252-262, where `numeric` really does select `fontFamily.num` and `writingDirection: 'ltr'` (`Field.tsx:58,93`). The number itself is digits only, so no visible reordering follows; the defect is the comment.
- Evidence: the lines quoted.
- How to reproduce or confirm: read the two files.
- Impact: misleading to the next editor.
- Confidence: confirmed.
- Suggested fix: apply the mono face and LTR, or correct the comment.
- Live step implied: none for the comment; EAS build if the styling is changed.

### F-MAU-01-007 Dead and triplicated code around the deletion and login helpers

- Severity: info
- Aspect: dead and duplicate code
- Where: `apps/mobile/src/features/account/accountDeletion.ts:25-36`; `apps/mobile/src/services/api.ts` (`accountDeletion.current`, the `.in('status', [...])` list); `supabase/functions/account-delete-request/index.ts:113`; `apps/mobile/src/features/auth/loginAvailability.ts:64-67`; `DeleteAccountScreen.tsx:20,29,326-370`; `LegalDocScreen.tsx:9,17`; `strings.ts:339,708` (`delSendCode`)
- Effective: yes (shipped source)
- What is wrong: the set of "active" deletion statuses is written three times: `ACTIVE_DELETION_STATUSES` (used only by its own test; `grep -rn isActiveDeletionStatus` finds no production caller), the literal list in `services/api.ts` that the screen actually depends on, and the literal list in the edge function. No test pins the three together; they agree today (six identical values, checked by eye). `showsLoginForm` is referenced only by tests; `LoginScreen` uses `showsUnavailableCard`. `tsc --noUnusedLocals` reports unused `StyleSheet` and `color` imports in `DeleteAccountScreen.tsx` (20, 29) and `LegalDocScreen.tsx` (9, 17). `delSendCode` is asserted by the localization test but used by no screen. `SuccessCard`, `PendingCard` and `UnavailableCard` are declared inside `DeleteAccountScreen`, so each render creates a new component type and remounts them.
- Evidence: `grep -rn "isActiveDeletionStatus\|ACTIVE_DELETION_STATUSES"` (only `accountDeletion.ts` and its test); `grep -rn delSendCode` outside `strings.ts` (only the test); the `tsc` output lines quoted.
- How to reproduce or confirm: the commands above from `apps/mobile`.
- Impact: none today; drift risk if a status is added in one copy.
- Confidence: confirmed.
- Suggested fix: have `services/api.ts` use `ACTIVE_DELETION_STATUSES`, add a parity test against the edge function list, drop the unused exports and imports, hoist the three cards.
- Live step implied: none.

### F-MAU-01-008 No in-flight guard on the destructive submit or on code verification, and no render test of the deletion phase machine

- Severity: low
- Aspect: concurrency, tests
- Where: `apps/mobile/src/features/account/DeleteAccountScreen.tsx:125-142`, `:312-317`; `apps/mobile/src/features/auth/PhoneOtpLogin.tsx:100-128`, `:140`, `:151-155`
- Effective: yes
- What is wrong: `doSubmit` does not check `busy` and relies on the modal disappearing after `setConfirmVisible(false)`; the confirm `Button` has no `loading`/`disabled`. `verify` in `PhoneOtpLogin` likewise does not check `busy`, and it is reachable from three entry points (`OtpCodeInput` completion, the autofill hook's `onCode`, the paste assist), only one of which is gated by the button's `loading`. The deletion screen's phase transitions, the lock, and the auto sign-out have no rendering test: `accountDeletion.test.ts` covers only the pure helpers, and `notificationPolicy.test.ts` only checks that the source contains `deactivateThisDevice`.
- Evidence: the lines quoted. Server-side the harm is bounded: a repeated submit returns the existing active request before verifying (`account-delete-request/index.ts:107-117`), and a second `verifyOtp` with a consumed code fails cleanly.
- How to reproduce or confirm: suspected race only; a render test that fires the confirm press twice in one act() would settle it.
- Impact: a double submit whose second response (`verification_failed`, if the first had not yet created the row) lands last would move an accepted request back to `reverify` with a wrong-code error and cancel the auto sign-out timer. Login: a possible brief false "invalid code" flash.
- Confidence: suspected; React usually re-renders between two discrete presses.
- Suggested fix: return early when `busy` in `doSubmit` and `verify`; add a jsdom render test of the deletion phases like `ordersTabGate.test.tsx`.
- Live step implied: EAS build.
