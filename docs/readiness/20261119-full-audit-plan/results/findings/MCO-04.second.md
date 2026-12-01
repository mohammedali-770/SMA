# MCO-04 second read: Mobile checkout (view components and WebView policy)

Second, independent read of all 12 files of MCO-04 against PLAN.md 5.1 (general lenses) and 5.5 (customer app). Every line was read from disk in the pinned tree.

Independence note: while checking that a results folder existed I ran one command that printed the first entries of the top level of `results/` (names only: `INTERIM.md`, `coverage`, `cross`). I opened no file there, saw no finding text, and read nothing under `results/findings`. My findings below were formed before and independently of that listing.

Current-tree comparison: all 12 package files are byte-identical in the current tree (`cmp` on each, 12 of 12 identical), so no fix has landed in this package since the pinned commit. Each "Fixed since" line below therefore says no, with the same path:line.

Severity summary: no critical or high. One medium (S002), four low (S001, S003, S004, S005).

### F-MCO-04-S001 The status pill for a transient payment error reads "Failed" while the message says the payment could not be confirmed

- Severity: low
- Aspect: Correctness (5.1 lens 1, 8); Payments and refunds (X03); Internationalisation and accessibility (X14)
- Where: apps/mobile/src/features/checkout/view/PaymentStatusDialog.tsx:161-168 (`pillLabel`), :153-159 (`pillTone`); strings apps/mobile/src/i18n/strings.ts:234 and :614 (`payStatusFailed`); producers apps/mobile/src/features/checkout/CheckoutScreen.tsx:938, :973, :1037
- Effective: yes. The code is live in the bundle; it is reachable only when an online payment is offered and run, which the payment freeze keeps off today (cash only), so the visible effect is dormant.
- What is wrong: `pillLabel` has cases for pending, cancelled and expired and a `default:` that returns `statusFailed`. The `error` state (a transient failure: verify unreachable, initiate refused, network) therefore shows the pill "Failed" (Arabic "فشل"), in the neutral tone from `pillTone`. The message under it for the verify case is `payUnknown` ("We could not confirm the payment. Please contact support if an amount was deducted."), and CheckoutScreen's own comment says "whether money moved is not known". The header of the same component describes `error` as "transient; the session may still be alive". A pill that states a terminal outcome beside a message that says the outcome is unknown contradicts itself.
- Evidence: `PaymentStatusDialog.tsx:161-167`: `switch (state) { case 'pending': return l.statusPending; case 'cancelled': return l.statusCancelled; case 'expired': return l.statusExpired; default: return l.statusFailed; }`. `CheckoutScreen.tsx:1037-1040`: `setPayFlow({ state: 'error', sessionId, message: failureMessage(e, t, { subsystem: 'payment', op: 'verify', fallbackKey: 'payUnknown' }) })`. `strings.ts:234`: `payStatusFailed: 'Failed'`. No test asserts the pill text (paymentStatusDialog.test.tsx only calls `buttons()`).
- How to reproduce or confirm: render `PaymentStatusDialog` with `state="error"` and the real labels; the pill text is the `statusFailed` label. Under vitest/jsdom the existing test harness in `view/paymentStatusDialog.test.tsx` can do this by adding `screen.getByText('Declined')` for `show('error')`.
- Impact: a customer whose card may have been charged, but whose verify call failed, is told the payment "Failed" at a glance. Retry resumes the same session (never a new charge), so no double charge follows from the dialog, but the first thing the customer reads can lead them to pay again by another route. Only online payment is affected.
- Confidence: confirmed (read of both files and the string table); the customer effect is unobserved because online payment is off.
- Suggested fix: give `error` its own pill word (for example "Unconfirmed") and make the switch exhaustive so a new state cannot fall through to "Failed"; add a test per state for pill text and tone.
- Live step implied: none for the code. It ships only in the next EAS build (owner action under CLAUDE.md section 5); new Arabic copy needs a native read.
- Fixed since the pinned commit: no. Current tree PaymentStatusDialog.tsx:161-168 is identical; strings.ts:242 and :629 hold the same labels.

### F-MCO-04-S002 The dialog test names behaviours it never asserts, so swapping the action handlers passes

- Severity: medium
- Aspect: Tests (5.1 lens 10; X12); Payments and refunds (X03)
- Where: apps/mobile/src/features/checkout/view/paymentStatusDialog.test.tsx:106-115 (pending and error cases), :87-99 (terminal cases); the code under test is PaymentStatusDialog.tsx:126-140
- Effective: yes (test gap; the guarded code is live in the bundle but only reachable when online payment runs).
- What is wrong: the component's central safety rule (header lines 15-26, and CheckoutScreen) is that a live or unknown session is only resumed (`onContinue`, `onVerifyAgain`, `onResume`) and a terminal one is replaced by a fresh session (`onRetryFresh`), and that cash is offered only on terminal states. The tests check only the list of button labels. The case named "a transient error resumes the same session and never offers cash" asserts the label list and never clicks "Try again" nor asserts that `onResume` was called and `onRetryFresh` was not. Likewise no test clicks "Continue payment" or "Check again" in `pending`, nor "Try again" in `failed/cancelled/expired`. The only handler assertions are `onUseCash`, `onRetryFresh` not called after clicking cash, and `onGetHelp`. The `onRetryFresh` "not called" assertion is true for any implementation that does not call it on a cash click.
- Evidence: `paymentStatusDialog.test.tsx:112-115`: `it('a transient error resumes the same session and never offers cash', () => { show('error'); expect(buttons()).toEqual(['Try again', 'Contact support', 'Close']); });`. A search for handler names in all other test files found none: `grep -rn "onResume\|onRetryFresh\|onContinue\|onVerifyAgain" --include=*.test.*` in apps/mobile/src returns nothing outside this file (the same search returned a known positive in the component itself, so the search term works). `paymentUxWiring.test.ts` and `paymentWebViewWiring.test.ts` pin other CheckoutScreen call sites (`onUseCash=`, failureMessage) but not the dialog's `onResume`/`onRetryFresh` choice.
- How to reproduce or confirm: in PaymentStatusDialog.tsx change line 132 `onPress={onResume}` to `onPress={onRetryFresh}` (on a scratch copy, outside the repository) and run `npx vitest run src/features/checkout/view/paymentStatusDialog.test.tsx` in apps/mobile: the suite still passes (not executed here: `node_modules` is not installed in the pinned worktree, so this is a read-based conclusion; confidence below says so).
- Impact: a regression that makes the transient-error "Try again" open a fresh charge beside a session that may still be live (the double-payment case the header exists to prevent), or that swaps Continue and Check again, ships green. Money path, dormant until online payment is on.
- Confidence: likely. The absence of handler assertions is confirmed by reading and by the repository-wide search; that the mutation passes is derived by reading, not executed.
- Suggested fix: per state, click each action and assert the exact handler called and every other handler not called; add pill text and tone assertions (see S001).
- Live step implied: none.
- Fixed since the pinned commit: no. Current tree paymentStatusDialog.test.tsx is identical and the same search over the current tree finds no other test.

### F-MCO-04-S003 The payment-method radios expose no checked state on the web export

- Severity: low
- Aspect: Internationalisation and accessibility (5.5 Accessibility; X14)
- Where: apps/mobile/src/features/checkout/view/PaymentMethodPicker.tsx:75-79 (`accessibilityState={{ selected: active, checked: active }}`); acknowledged deferral at apps/mobile/src/design-system/ui/a11yState.test.ts:33-40 (`NOT_YET_CONVERTED`)
- Effective: yes on the web export (served under /app per CLAUDE.md section 13); on native the state is mapped.
- What is wrong: `a11yState.ts:4-12` documents that react-native-web ignores `accessibilityState`, so a radio reports no checked state and fails WCAG 4.1.2 (axe `aria-required-attr`). Its sibling `SavedAddressList.tsx:41` uses `selectedRadioState`. `PaymentMethodPicker` was left on the old prop on purpose, with a comment that converting it needs an on-device check. With none of the options preselected (PaymentMethodPicker.tsx:19-22) and, today, only one option (cash), a web screen-reader user is never told whether the choice was registered, on the control that gates the Place Order button.
- Evidence: `PaymentMethodPicker.tsx:77-78`: `accessibilityRole="radio"` then `accessibilityState={{ selected: active, checked: active }}`; `a11yState.ts:4-6`: "WHY NOT `accessibilityState`. React Native maps it natively, but react-native-web 0.21 ignores it"; `a11yState.test.ts:40`: `const NOT_YET_CONVERTED = new Set(['features/checkout/view/PaymentMethodPicker.tsx']);`.
- How to reproduce or confirm: run the web export, open Checkout, inspect the radio element: `role="radio"` without `aria-checked`. Not executed here (no browser, no installed dependencies).
- Impact: web-export users of assistive technology cannot confirm the payment method selection. Low: native apps are unaffected and a deliberate, documented deferral exists.
- Confidence: likely (relies on the repository's own documented react-native-web behaviour, not re-measured).
- Suggested fix: use `selectedRadioState(active, Platform.OS)` as SavedAddressList does and remove the file from `NOT_YET_CONVERTED`.
- Live step implied: web deploy on merge; native only with the next EAS build.
- Fixed since the pinned commit: no. Current tree PaymentMethodPicker.tsx:78 and a11yState.test.ts:40 are unchanged.

### F-MCO-04-S004 LoyaltyToggle's header says it is the only toggle in the customer app, which is false

- Severity: low
- Aspect: Truth of comments (5.1 lens 8); Documentation truth (X17)
- Where: apps/mobile/src/features/checkout/view/LoyaltyToggle.tsx:4-7; contradicted by apps/mobile/src/features/notifications/NotificationSettings.tsx:16, :121, :135
- Effective: yes
- What is wrong: the comment justifies a hand-drawn switch because "the platform control cannot be tinted consistently ... and this is the only toggle in the customer app — one bespoke control is cheaper than three platform variants". NotificationSettings.tsx imports and renders two platform `Switch` controls (the offers and order-updates toggles that CLAUDE.md section 7 treats as the consent opt-out). So there are two toggles built two ways, and the stated reason for the bespoke control does not hold.
- Evidence: `LoyaltyToggle.tsx:5-6`: "...and this is the only toggle in the customer app"; `NotificationSettings.tsx:16`: `import { StyleSheet, Switch, View } from 'react-native';`, `:121: <Switch`, `:135: <Switch`.
- How to reproduce or confirm: `grep -n "Switch" apps/mobile/src/features/notifications/NotificationSettings.tsx` (finds lines 16, 121, 135, so the search works as a positive).
- Impact: a maintainer trusting the comment may remove the platform switches' parity concerns or copy the bespoke approach; the visual and accessibility treatment of the two toggles differs (one is tinted ember, the other uses platform colours). Cosmetic and documentary.
- Confidence: confirmed.
- Suggested fix: correct the comment to say why this control is drawn, without the "only toggle" claim; decide deliberately whether the two toggles should share a component.
- Live step implied: none.
- Fixed since the pinned commit: no. Current tree LoyaltyToggle.tsx:6 and NotificationSettings.tsx:16,121,135 are unchanged.

### F-MCO-04-S005 Six view files import `color` and `StyleSheet` and use neither

- Severity: low
- Aspect: Dead and duplicate code (5.1 lens 9; X20)
- Where: `color` and `StyleSheet` unused in LoyaltyToggle.tsx:12,14; OrderTypeRow.tsx:11,13; PaymentMethodPicker.tsx:24,26; PaymentStatusDialog.tsx:32,34; SavedAddressList.tsx:6,8; TotalsCard.tsx:27,30. In each, `makeStyles` replaced `StyleSheet.create` and the token `color` was replaced by theme `colors`.
- Effective: yes (harmless at run time; bundlers drop them).
- What is wrong: leftover imports from before the theme migration. They hide whether any of these files still use fixed (non-themed) colours, which matters for dark mode review.
- Evidence: for each file, every occurrence of the identifier outside the import line is a different thing: in PaymentStatusDialog.tsx:105 and TotalsCard.tsx:116 the only hits are the JSX prop `color=`, not the imported `color`. Checked by `grep -v "^import" <file> | grep -c "\bcolor\b"` and by reading each file; the same grep run on `radius`, `space` (which are used) returned non-zero counts, so the method distinguishes.
- How to reproduce or confirm: run the repository's TypeScript/ESLint `no-unused-vars` over these files (not executed: dependencies are not installed in the pinned worktree).
- Impact: none at run time; noise and a small review hazard.
- Confidence: confirmed by reading.
- Suggested fix: remove the unused names; enable an unused-import rule if one is not already an error.
- Live step implied: none.
- Fixed since the pinned commit: no. All six files are byte-identical in the current tree.
