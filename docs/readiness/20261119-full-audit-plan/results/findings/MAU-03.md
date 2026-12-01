# MAU-03 findings: mobile onboarding, OTP components, account settings, addresses, profile name

Package files, all read in full from disk at the pinned tree, each blob
recomputed with `git hash-object` and equal to `ledger.tsv` (20 of 20):
`apps/mobile/src/features/onboarding/` `firstRun.ts` (1-139), `firstRunStore.ts`
(1-38), `permissionPromptsWiring.test.ts` (1-135), `storeReview.ts` (1-31),
`useFirstRunPermissions.ts` (1-142), `useNotificationOnboarding.ts` (1-87);
`apps/mobile/src/features/otp/` `OtpCodeInput.tsx` (1-203), `OtpPasteAssist.tsx`
(1-113), `OtpResendTimer.tsx` (1-44), `otpAutofill.test.ts` (1-137),
`otpAutofill.ts` (1-110), `otpInput.test.ts` (1-35), `otpInput.ts` (1-22),
`useOtpAutofill.ts` (1-69), `useOtpCooldown.ts` (1-36);
`apps/mobile/src/features/profile/` `AccountSettingsScreen.tsx` (1-158),
`AddressEditScreen.tsx` (1-291), `AddressListScreen.tsx` (1-202),
`EditableName.tsx` (1-8, compressed), `NotificationPreferencesScreen.tsx` (1-1,
compressed).

Method. Lenses §5.1 on every line and §5.5. Each call out of the package was
followed and read at its counterpart: `notifications/notificationPolicy.ts`
(`DEFAULT_DEVICE_PREFS` :105-108, `shouldShowConsentNotice` :194-200),
`notifications/consentNoticeStore.ts` (1-34),
`notifications/usePushDeviceSync.ts` (1-142), `auth/PhoneOtpLogin.tsx` (95-245),
`store/AddressProvider.tsx` (95-200), `store/addressBook.ts` (70-125),
`design-system/ui/Button.tsx` (45-63), `services/api.ts` (`export_my_data`
:747-752), `20260714090000_push_notifications.sql:150-165`,
`supabase/functions/auth-send-sms-whatsapp/index.ts` (delivery path), and the
worktree `CLAUDE.md` §7 (opt-IN since 2026-11-18). Executed locally only:
`npx vitest run apps/mobile/src/features/onboarding apps/mobile/src/features/otp`
(4 files, 58 tests, all pass); `npx tsc --noEmit -p apps/mobile/tsconfig.json
--noUnusedLocals` (results quoted in F-MAU-03-005). Every i18n key the package
uses was counted in `apps/mobile/src/i18n/strings.ts` and appears exactly twice
(English and Arabic). No database clone was needed: nothing in this package
defines or calls SQL directly except the no-argument `export_my_data` RPC. The
two compressed files were read from the original with `cat -n` (every line
complete) rather than pretty-printed, because the orchestrator forbids running
a formatter on any file outside `results/`.

The consent flow was compared with the worktree `CLAUDE.md` §7 point by point:
the OS prompt is raised only from Allow
(`useFirstRunPermissions.ts:108-137`, pinned by
`permissionPromptsWiring.test.ts:82-88`); first run never registers a device
whose permission was already granted (`:125`); a registration made from first
run or the sign-in claim uses `promosEnabled: false`
(`notificationPolicy.ts:105-108`); the notice writes nothing and fires only for
an active row with offers on (`notificationPolicy.ts:194-200`); location is no
longer asked from first run (`permissionPromptsWiring.test.ts:52-62`). No
divergence from §7 was found.

No critical or high findings.

### F-MAU-03-001 Saving a new address is protected against a double tap only by render-time state, and nothing below the screen de-duplicates the create

- Severity: info
- Aspect: concurrency and idempotency, navigation (double-submit)
- Where: `apps/mobile/src/features/profile/AddressEditScreen.tsx:142-150`, `:264`; `apps/mobile/src/store/AddressProvider.tsx:157-182`
- Effective: yes
- What is wrong: `save` returns early on `saving` read from the render's closure (`:144` `if (!result.valid || saving) return;`), and the button disables through `loading={saving}`, which takes effect only after a re-render. `AddressProvider.create` (`:176-182`) runs `addressApi.create` with no single-flight guard, and the only unique index on `addresses` is one default per customer (`addresses_one_default_per_customer`, `20260801120000_address_single_default.sql:102`), which the single-default trigger satisfies by demoting the earlier row, so a second identical row is accepted. A second press dispatched before the first press's state update commits would create two addresses.
- Evidence: `AddressEditScreen.tsx:144-150` quoted above, then `setSaving(true);` and `await book.create(toAddressInput(values, { isDefault }));`; `Button.tsx:59-62` `const handlePress = useCallback(() => { if (shouldInvokePress(state)) onPress(); ... }, [state.inert, onPress]);` (the guard is the render's `state`).
- How to reproduce or confirm: on a device build, open Saved addresses, Add, fill a valid form, and tap Save twice as fast as possible; then count rows in the list. Not executed: this repository has no React Native renderer and no device here.
- Impact: at worst a duplicate saved address the customer can delete. React flushes state from discrete touch events promptly, so the window is likely below a realistic double tap.
- Confidence: suspected; a device double-tap test would settle it.
- Suggested fix: a ref-based in-flight guard in `save`, or a single-flight `create` in the provider.
- Live step implied: an EAS build to ship any client change.

### F-MAU-03-002 Opening an address editor while the address book failed to load tells the customer the address "may have been deleted"

- Severity: low
- Aspect: failure, correctness, truth of messages
- Where: `apps/mobile/src/features/profile/AddressEditScreen.tsx:74`, `:91-103`; `apps/mobile/src/store/addressBook.ts:88-92`; `apps/mobile/src/i18n/strings.ts:304-305`, `:673-674`
- Effective: yes
- What is wrong: `resolving` is true only for `status === 'idle' || status === 'loading'` (`:74`). When the load fails, the reducer sets `status: 'error'` and keeps the last list (`addressBook.ts:88-92`), which is empty on a cold start or deep link. The screen then takes the not-found branch (`:91`) and shows `addrNotFound` "This address is no longer saved" with `addrNotFoundSub` "It may have been deleted. Your other addresses are safe." That is a network failure presented as a deletion. The comment at `:85-90` describes only the deleted and stale-URL cases.
- Evidence: `const resolving = !creating && !existing && (book.status === 'idle' || book.status === 'loading');` (`:74`); `case 'load_failure': ... return { ...state, status: 'error', error: event.message };` (`addressBook.ts:88-92`); the strings quoted above. While the provider retries, `load_start` sets `status: 'loading'` (`addressBook.ts:72-75`), so the screen alternates between the spinner and the false "deleted" message until a retry succeeds or the schedule is exhausted.
- How to reproduce or confirm: cold-start the app offline (or with the addresses request failing) on the route `/profile/address/<an existing id>`, for example by a web refresh of that URL; the screen shows the not-found copy rather than a load error.
- Impact: reachable only by deep link, cold start or a web refresh on the editor route; in-app navigation opens the editor from a loaded list. The customer is told something untrue and offered a button to the list, which then shows the real error and a retry. Nothing is written.
- Confidence: confirmed by code reading of both the screen and the reducer; not executed on a device.
- Suggested fix: treat `status === 'error'` with the id absent as a load failure (error view with retry), not as not-found.
- Live step implied: an EAS build; Vercel web deploy for the web export.

### F-MAU-03-003 The web WebOTP autofill path waits for an SMS that the login flow never sends, and the documentation calls it the guaranteed web channel

- Severity: low
- Aspect: dead code, truth of comments and documents
- Where: `apps/mobile/src/features/otp/useOtpAutofill.ts:5-9`, `:59-62`; `apps/mobile/src/features/otp/otpAutofill.ts:88-110`; `docs/OTP_AUTOFILL.md:76-80`, `:140-141`; `supabase/functions/auth-send-sms-whatsapp/index.ts:1`, `:21`
- Effective: yes
- What is wrong: `requestWebOtp` calls `navigator.credentials.get({ otp: { transport: ['sms'] }, signal })` (`otpAutofill.ts:98-102`). The login code is delivered by the Supabase Send SMS hook `auth-send-sms-whatsapp`, which sends a WhatsApp template (`import { resolveWhatsAppConfig, deliverOtpTemplate ... } from '../_shared/whatsappSend.ts';`, `:21`), not an SMS. WebOTP resolves only for an SMS carrying the origin-bound `@host #code` line, so on the web build the request can never resolve and the hook is dead in practice. `docs/OTP_AUTOFILL.md:140-141` nevertheless says "the programmatic WebOTP path is the guaranteed web channel", and `useOtpAutofill.ts:5-7` says it "reads an incoming SMS code programmatically".
- Evidence: the lines quoted; a search of `auth-send-sms-whatsapp/index.ts` for `sms` finds only the hook's name, the `type:'sms'` verify comment (`:7`) and the hook secret (`:51-54`), with the known positive `deliverOtpTemplate` found on the same search pass.
- How to reproduce or confirm: on Chrome for Android against the web export, request a login code; the WhatsApp message arrives and the WebOTP prompt never appears. Not executed (no device, no live send).
- Impact: no customer harm; the web OTP screen falls back to manual entry and the paste control. A reader trusting the document would believe web autofill works.
- Confidence: likely; it rests on no SMS provider being configured besides the hook, which is dashboard state and was not read (§1 rule 3, nothing live).
- Suggested fix: correct the document and the hook's header, or remove the WebOTP path while login is WhatsApp-only.
- Live step implied: none for the document; an EAS build or web deploy for code removal.

### F-MAU-03-004 Paste-to-fill submits any six-digit run, or the first six digits of a longer number, as the verification code

- Severity: low
- Aspect: inputs, correctness
- Where: `apps/mobile/src/features/otp/otpAutofill.ts:32-42`; `apps/mobile/src/features/otp/OtpPasteAssist.tsx:63-66`, `:74`; `apps/mobile/src/features/auth/PhoneOtpLogin.tsx:143-146`
- Effective: yes
- What is wrong: `extractOtp` returns the first run of exactly the expected length, else the first longer run cut to that length (`:37-40`). `OtpPasteAssist` shows whenever the clipboard holds any string (`:74`), and `PhoneOtpLogin.handlePastedCode` fills the field and calls `verify` at once. Clipboard text that is not a code but contains digits, such as a phone number or an order number like `SM-2026-0000xx`, is submitted as a code. The file comment at `OtpPasteAssist.tsx:60-62` says it "returns null rather than half-filling when nothing matches", which is true only when no run of six or more digits exists; the test `otpAutofill.test.ts:30-32` pins the truncation as intended.
- Evidence: `const longer = runs.find((r) => r.length > length); if (longer) return longer.slice(0, length);` (`otpAutofill.ts:39-40`); `const handlePastedCode = useCallback((c: string) => { setCode(c); void verifyRef.current(c); }, []);` (`PhoneOtpLogin.tsx:143-146`).
- How to reproduce or confirm: `extractOtp('ref 1234567', 6)` returns `'123456'` by the rule at `:39-40` under `npx vitest` (the existing test at `otpAutofill.test.ts:31` shows the same rule with `'code 12345678'`). On a device: copy a phone number, open the code step, tap Paste; a verify request is sent with the wrong digits.
- Impact: the customer taps Paste and sees "invalid or expired code" for a code they never entered; the wrong attempt counts against whatever verify-attempt limit Supabase Auth applies (not measured here). It needs the customer's own tap, so it is a nuisance, not a security issue.
- Confidence: confirmed for the function's behaviour; the device flow was not executed.
- Suggested fix: accept only an exact-length run for paste (or require the WhatsApp template's wording), and fill without auto-submitting when the match is not exact.
- Live step implied: an EAS build.

### F-MAU-03-005 Dead imports and exports, and test and comment text that still describe the deleted profile phone-verification flow

- Severity: info
- Aspect: dead and duplicate code, truth of comments and names
- Where: `apps/mobile/src/features/profile/AddressEditScreen.tsx:25`, `:31`, `:283`; `apps/mobile/src/features/profile/AddressListScreen.tsx:17`, `:22`, `:196`; `apps/mobile/src/features/otp/otpAutofill.ts:51-53`; `apps/mobile/src/features/otp/otpInput.test.ts:10`; `apps/mobile/src/features/otp/otpInput.ts:11`
- Effective: yes
- What is wrong: `StyleSheet` and `color` are imported and never used in both address screens, and their `makeStyles((colors) => ...)` callbacks never read `colors`. `joinBoxes` is exported and used only by `otpAutofill.test.ts`. The test title at `otpInput.test.ts:10` says "8 for login, 6 for profile verify", but the profile verification surface was deleted on 2026-09-02 (`otpInput.ts:6-8` says so) and the 6-digit caller is now `DeleteAccountScreen.tsx:256`; login uses `DEFAULT_OTP_LENGTH` 6, not 8. `otpInput.ts:11` still says "(both flows)".
- Evidence: `tsc --noUnusedLocals` output: `AddressEditScreen.tsx(25,54): error TS6133: 'StyleSheet' is declared but its value is never read.`, `AddressEditScreen.tsx(31,10): ... 'color' ...`, `AddressListScreen.tsx(17,38): ... 'StyleSheet' ...`, `AddressListScreen.tsx(22,10): ... 'color' ...`. A repository-wide search for `joinBoxes` finds only `otpAutofill.ts:51` and the test.
- How to reproduce or confirm: run the `tsc` command above; `grep -rn joinBoxes apps/mobile/src`.
- Impact: none at runtime; misleading names for the next reader.
- Confidence: confirmed.
- Suggested fix: drop the unused imports and export, and rename the test case.
- Live step implied: none.

### F-MAU-03-006 Two profile files are machine-compressed onto very long lines

- Severity: info
- Aspect: dead and duplicate code (maintainability), tests
- Where: `apps/mobile/src/features/profile/EditableName.tsx:1-8` (line 7 is 1,247 characters); `apps/mobile/src/features/profile/NotificationPreferencesScreen.tsx:1` (523 characters)
- Effective: yes
- What is wrong: both files are minified-style source with imports, state, handlers and JSX on a few lines. §2.1 requires the compression to be recorded. Review diffs, blame and coverage reports are line-based, so any change to the profile editor shows as a one-line change to the whole component. The logic read in full: `EditableName.submit` (`:5`) validates, skips a no-op write, sets `busy`, calls `updateCustomerProfile`, and swallows a failed `refreshProfile` after a successful save, which leaves the card showing the old name with a "saved" notice until the next refresh.
- Evidence: line lengths by `awk '{print length($0)}'`: 83, 668, 682, 265, 593, 570, 1247, 526 for `EditableName.tsx`; 523 for `NotificationPreferencesScreen.tsx`.
- How to reproduce or confirm: the `awk` command above.
- Impact: review and audit quality only.
- Confidence: confirmed.
- Suggested fix: format both files with the repository's formatter in a separate change.
- Live step implied: none.

### F-MAU-03-007 The first-run consent offer is not cancelled when the customer signs out during its decision, and prompt mode is returned without a signed-in check

- Severity: info
- Aspect: correctness, concurrency
- Where: `apps/mobile/src/features/onboarding/useFirstRunPermissions.ts:62-102`; `apps/mobile/src/features/onboarding/useNotificationOnboarding.ts:67-80`
- Effective: yes
- What is wrong: the effect starts an async decision (`readFirstRun`, then `readNotificationPermission`) with no cancellation flag, unlike `usePushDeviceSync.ts`, which records nothing after its sign-in ended. If `signedIn` flips to false while it is awaiting, the sign-out branch sets `offered` false, and the still-running decision then sets it true (`:99`). `useNotificationOnboarding` returns prompt mode whenever `firstRun` is non-null (`:70`), without checking `signedIn`. A signed-out guest on a tab could then see the consent screen, and Allow would raise the OS prompt for someone who cannot be registered, which `firstRun.ts:37-43` says must not happen.
- Evidence: `if (step === 'offer_consent') setOffered(true);` (`useFirstRunPermissions.ts:99`) inside `void (async () => { ... })();` with no `cancelled` check; `if (firstRun) { return { mode: 'prompt', ...` (`useNotificationOnboarding.ts:70-71`).
- How to reproduce or confirm: in a test harness with a mocked slow `readNotificationPermission`, mount with `signedIn` true, flip it to false before the mock resolves, and observe the hook return a non-null offer.
- Impact: the window is two local reads, a few milliseconds after sign-in, so it is not realistically reachable by hand.
- Confidence: suspected (reachability); the code path itself is confirmed by reading.
- Suggested fix: a per-run cancellation flag in the effect, as `usePushDeviceSync` uses.
- Live step implied: an EAS build.

### F-MAU-03-008 The consent and sign-in claim hooks have no behavioural test; only source-text pins guard them

- Severity: info
- Aspect: tests
- Where: `apps/mobile/src/features/onboarding/useFirstRunPermissions.ts`; `apps/mobile/src/features/onboarding/useNotificationOnboarding.ts`; `apps/mobile/src/features/onboarding/firstRunStore.ts`; `apps/mobile/src/features/onboarding/permissionPromptsWiring.test.ts:65-110`
- Effective: yes
- What is wrong: the pure rules are well tested (`firstRun.test.ts`, `notificationPolicy.test.ts`), but nothing executes the hooks that sequence them: when `shown` writes the flag, what `allow` does when `ensureAndroidChannel` throws (the catch at `:134-136` then skips the OS prompt after the first run was already spent by `shown`), and the prompt-before-notice ordering. `permissionPromptsWiring.test.ts` checks source text after stripping comments, so a comment cannot satisfy it, but it cannot detect a wrong order of awaited calls inside the same function body, or behaviour on a rejected promise. A search for test files that import either hook found none (the known positive `permissionPromptsWiring.test.ts` was found by the same search on its file name).
- Evidence: `grep -rln "useNotificationOnboarding|firstRunStore|..." apps/mobile --include=*.test.ts --include=*.test.tsx` returned only `permissionPromptsWiring.test.ts`, `dataExport.test.ts` and `stackedTabsWiring.test.ts`, none of which executes these hooks.
- How to reproduce or confirm: the search above.
- Impact: a regression in the consent sequence, which CLAUDE.md §7 treats as a store-review and PDPL matter, would pass CI.
- Confidence: confirmed (the gap); its consequence is a risk, not a defect found.
- Suggested fix: hook tests with mocked `pushRegistration` and storage modules.
- Live step implied: none.
