# MCO-02 second read: Mobile, checkout (independent)

Package MCO-02: 15 files under `apps/mobile/src/features/checkout/` (guards, handoff, timeline, delivery-location warning, last-payment store, pending-session recovery and store, and their tests). Every line of every file was read, lenses PLAN 5.1 and 5.5. The pinned tree is `auditplan`; "current" is `auditcur3` (50a2241).

Independence: I did not open, grep or read any file under `results/` other than the two I wrote. One slip, disclosed: I ran `ls results | head` once and saw the top-level directory names only (no file contents, no findings). Nothing from it shaped the findings.

Not verified: nothing was executed on a device or against a database, and I did not run vitest (it writes a cache under the tree, which the rules forbid). Every finding is a code trace with quoted lines. The Arabic strings at `deliveryLocationWarning.ts:102-103` need a native read (they are natural to me, but this is the stated lens).

### F-MCO-02-S001 A saved payment pointer that this customer cannot read is resumed for ever, blocking every later order on the device (cash included)

- Severity: high
- Aspect: Failure, Concurrency and idempotency, Session and storage, Navigation
- Where: `apps/mobile/src/features/checkout/pendingSession.ts:196-204` (`recoverPendingSession`, the `catch { res = null }`), `:99-105` (`decidePendingAction(null)` is `keep`), `:20` (global key `sm.pendingCheckoutSession`); `apps/mobile/src/features/checkout/pendingSessionStore.ts:21-47`; callers `CheckoutScreen.tsx:318-330` (mount), `:824-834` (`placeOrder`), `:986-992` (`settleRefusedSession`); writer `apps/mobile/src/app/payment/return.tsx:65`
- Effective: yes (at the pinned commit)
- What is wrong: the pending-checkout pointer is one device-wide AsyncStorage key, not scoped to a user, and nothing removes it at sign-out. When `payment-verify` answers 404 `Checkout session not found` (the customer's own client cannot see another customer's session, or the id never existed), `invokePaymentFn` throws, `recoverPendingSession` treats every thrown error as "transient", the action is `keep`, and the result is `{kind:'resume'}`. `placeOrder` recovers BEFORE creating any order, cash included, so the customer is sent back into `runOnlinePayment` for a session they can never open. `payment-initiate` also answers 404, the dialog shows the `error` state whose only button is "Try again" = `onResume` (the same session), and "Close" leaves the key in place. Two entry routes exist: (a) the previous account on a shared phone left a payment unresolved; (b) any web page or app can open the custom-scheme link `spicymeal://payment/return?session=<any well-formed uuid>` and `return.tsx:65` stores it unconditionally (it also overwrites a real in-flight pointer, which can orphan a genuine payment and let a second charge open).
- Evidence:
  - `pendingSession.ts:199-204`: `let res: VerifyOutcome | null = null; try { res = await deps.verify(pending.sessionId); } catch { res = null; // transient — keep the session for a later retry }`
  - `pendingSession.ts:100`: `if (!res) return { kind: 'keep' };`
  - `supabase/functions/payment-verify/index.ts:108`: `if (!session) return { error: 'Checkout session not found', httpStatus: 404 };` (session read goes through the caller's RLS client, lines 105-106)
  - `supabase/functions/payment-initiate/index.ts:68-69`: `if (!owned) return json({ error: 'Checkout session not found' }, 404);`
  - `apps/mobile/src/services/api.ts:475-481`: `invokePaymentFn` throws `new Error(msg)` for any non-2xx.
  - `apps/mobile/src/store/AuthProvider.tsx:149-158`: `signOut` calls `auth.signOut()` and resets state; no pending-session clear. A grep for `clearPendingSession` finds it only in checkout, return and the store, never in auth or profile code.
  - `apps/mobile/src/features/checkout/view/PaymentStatusDialog.tsx:131-132`: `state === 'error' ? <Button label={labels.tryAgain} onPress={onResume} …`
  - `pendingSession.test.ts:93-99` pins this as intended: `'TRANSIENT verify failure -> resume, key kept'` with a generic `Error('network')`; no test uses the server's 404 sentence.
- How to reproduce or confirm: at the pinned tree, call `recoverPendingSession({ read: async () => ({ sessionId: 'x', at: 1 }), verify: async () => { throw new Error('Checkout session not found'); }, clear })`. It returns `{ kind: 'resume', sessionId: 'x' }` and `clear` is not called; the same call on the current tree returns `{ kind: 'cleared' }`. End to end, open the return link with a random uuid on a build with a signed-in customer, then open checkout and press Place Order for a cash order. Not executed here (read-only audit, no device).
- Impact: any customer whose phone holds a stale or planted pointer cannot place any order, online or cash, until app data is cleared or the app is reinstalled, and the screen offers no way out. Reachable today by a third party with a link (no payment provider needs to be on, because the return route writes the key regardless), and by ordinary use of a shared phone. No money moves and no data is exposed.
- Confidence: confirmed by tracing every step above; not run on a device. A device run of the return-link route would settle remaining doubt about how the OS hands the custom scheme to the app.
- Suggested fix: treat the server's "session not found" answer as terminal for this customer and drop the pointer; refuse to overwrite a different live pointer from the return link; scope or clear the pointer by user at sign-out.
- Live step implied: none for the repository fix (app change, so an EAS build to reach customers; owner approval under CLAUDE.md section 5).
- Fixed since the pinned commit: yes. Current `pendingSession.ts:212-215` defines `SESSION_NOT_FOUND_MESSAGE` and `isSessionGoneError`; `:260-263` clears and returns `cleared` on it; current `app/payment/return.tsx:69-72` only saves the link's id when no different pointer exists. The key is still device-global and still not cleared at sign-out (current `AuthProvider.tsx:149-158` is unchanged), so the fix is a recovery rule, not scoping.

### F-MCO-02-S002 An applied coupon can outlive a cart change made while it was being validated

- Severity: low
- Aspect: Concurrency and idempotency, Money and time, Trust boundary
- Where: `apps/mobile/src/features/checkout/checkoutGuards.ts:126-133` (`appliedCouponSurvives`, correct in itself); call site `CheckoutScreen.tsx:367-378` (`applyCoupon`) and `:400-402` (the only effect that applies the guard)
- Effective: yes
- What is wrong: the guard runs only in an effect keyed on `cart.subtotal`. `applyCoupon` clears `couponResult` first, awaits `coupons.validate(code, validatedAgainst)`, then stores `{ ok, subtotal: validatedAgainst }`. If the cart changes during that await, the effect runs while the result is still `null` (nothing to drop) and never runs again, because `cart.subtotal` does not change after the result lands. The stored result is tagged with the OLD subtotal and is kept. Nothing blocks the stepper while the coupon is checking.
- Evidence: `CheckoutScreen.tsx:373-377`: `const validatedAgainst = cart.subtotal; const res = await coupons.validate(code, validatedAgainst); setCouponResult({ ok: res.valid, …, subtotal: validatedAgainst });`; `:401`: `setCouponResult((prev) => (appliedCouponSurvives(prev, cart.subtotal) ? prev : null));` with dependency `[cart.subtotal]`. `placeOrder` sends `couponCode: couponResult?.ok ? couponCode.trim() : null` (`:865`) with no survival re-check.
- How to reproduce or confirm: at the pinned tree, in a render test or on a device with a throttled network, tap Apply, then change a quantity before the response. The discount line shows for the old basket. Not run.
- Impact: a percentage coupon shows the discount of the old basket; the server recomputes at order time, so the customer sees a total that differs from what is charged, or a `Coupon rejected` error at submit for a minimum-spend coupon. The server stays authoritative, so no wrong charge is possible beyond the displayed mismatch.
- Confidence: likely (follows from the code; narrow window; not exercised).
- Suggested fix: apply the survival check when the validation result is stored (compare `validatedAgainst` with the current subtotal), or include the result in the effect's dependencies.
- Live step implied: none for the fix; an EAS build to reach customers.
- Fixed since the pinned commit: no. Current `CheckoutScreen.tsx:373-377` and `:401-403` are unchanged in shape.

### F-MCO-02-S003 The delivery warning shows Arabic-Indic digits under a comment that says this matches the rest of the Arabic UI; it does not

- Severity: low
- Aspect: Truth of comments and names, Bilingual
- Where: `apps/mobile/src/features/checkout/deliveryLocationWarning.ts:82-89`; pinned by `deliveryLocationWarning.test.ts:80-83`
- Effective: yes
- What is wrong: the comment at line 84 says `// Arabic-Indic digits so the number matches every other figure in the AR UI.` The app does the opposite elsewhere: money is "Always Latin digits" (`design-system/money.ts:49`, `numberingSystem: 'latn'`), `formatSAR` for Arabic is `17.00 ر.س` (`utils/formatSAR.test.ts:22`), and the pickup branch distance prints `dist.toFixed(1)` with `كم` (`OrderTypeSelectScreen.tsx:263`, `i18n/strings.ts:501`). On the checkout screen an Arabic customer reads "٢٣ كم" next to "17.00 ر.س".
- Evidence: the lines above. A search for other Arabic-digit converters in `apps/mobile/src` for the known positive `'٠١٢٣٤٥٦٧٨٩'` finds only this file.
- How to reproduce or confirm: `rg -n "٠١٢٣٤٥٦٧٨٩" apps/mobile/src` returns the single hit; compare with `design-system/money.ts:49-63`.
- Impact: inconsistent numerals and a comment that misleads the next editor into "fixing" the other figures. No functional harm.
- Confidence: confirmed.
- Suggested fix: decide one convention; either use Latin digits here (and change the test) or correct the comment.
- Live step implied: none (EAS build to reach customers).
- Fixed since the pinned commit: no. Current `deliveryLocationWarning.ts:84-86` is unchanged.

### F-MCO-02-S004 The accuracy constant is named and described the wrong way round, and a test comment misstates a distance

- Severity: info
- Aspect: Truth of comments and names
- Where: `deliveryLocationWarning.ts:35-36` and `:69`; `deliveryLocationWarning.test.ts:12-13`
- Effective: yes
- What is wrong: `MIN_TRUSTED_ACCURACY_M = 500` is described as `Below this the reading is not trustworthy enough to warn on. Metres.` The code suppresses the warning when `device.accuracyM > MIN_TRUSTED_ACCURACY_M`, so 500 m is the worst accuracy radius still trusted, a maximum, and the test at `:38-41` agrees with the code, not the comment. Separately, the test comment `~13 km from PIN` for `FAR` is wrong: the haversine distance between `{26.5650, 49.9960}` and `{26.4500, 50.0800}` is 15.28 km (and `NEARBY` is 0.61 km, matching its "~600 m").
- Evidence: recomputed with the haversine formula in node: `0.609037526704463` and `15.276848431506494` km. Code line 69: `if (usable(device.accuracyM) && device.accuracyM > MIN_TRUSTED_ACCURACY_M) return null;`.
- How to reproduce or confirm: run the haversine formula on the two pairs; read line 69 against the doc comment at line 35.
- Impact: none on behaviour; a future edit could invert the comparison to match the comment.
- Confidence: confirmed.
- Suggested fix: rename to a max-radius name and reword the comment; fix the km comment.
- Live step implied: none.
- Fixed since the pinned commit: no (current `deliveryLocationWarning.ts:35-36` unchanged).

### F-MCO-02-S005 Test and coverage gaps: one source-regex check is tied to a variable name, and the last-payment store has no test and is never cleared

- Severity: info
- Aspect: Tests, Session and storage, Data
- Where: `paymentWebViewWiring.test.ts:60-64`; `lastPaymentMethodStore.ts:14-34`
- Effective: yes
- What is wrong: (1) `expect(screen).not.toMatch(/res\.status === '(failed|cancelled|expired|refunded)'/)` would pass if the same comparison were written with another variable, or with `!==` or a `switch`. The pattern shape does match a known positive today (`CheckoutScreen.tsx:1014`, `res.status === 'paid'`), so the check can fail for that shape only. (2) `lastPaymentMethodStore.ts` has no direct test; `paymentUxWiring.test.ts:80-84` only asserts the call text. Its claim that "a second account on a shared phone never inherits the first one's choice" rests on the key containing the user id, and nothing is asserted about it. The key `spicymeal.lastPaymentMethod.<user id>` is also never removed at sign-out or account deletion (`DeleteAccountScreen.tsx` and `AuthProvider.tsx` do not reference it), so a deleted account's id and last method stay on the device.
- Evidence: the lines above; a repository grep for `lastPaymentMethod` finds only the store and `CheckoutScreen.tsx`.
- How to reproduce or confirm: change `res` to `result` in the screen's terminal comparison and the wiring test still passes; add no test for the store and nothing fails.
- Impact: small. A stored method string and a user id remain on the device; the preselection only ever applies `online`.
- Confidence: confirmed (gap), low consequence.
- Suggested fix: add a store test (per-user key, fail-soft) and clear the key on deletion.
- Live step implied: none.
- Fixed since the pinned commit: no (current tree has the same store and test list).

## Observations that are not findings

- `checkoutGuards.ts`: every helper behaves as its comment says. `decideLoyaltyRedemptionChange` compares floats exactly, which is safe because `previewTotals` rounds; `appliedCouponSurvives` relies on `cartSubtotal` returning `Number(...toFixed(2))` (`utils/format.ts:126`), so equal baskets compare equal. Tests for every helper exist in `checkoutGuards.test.ts` and `loyaltySettingsReread.test.ts`.
- `checkoutHandoff.ts` holds the payable invoice URL in memory only; the route carries just the session id; `app/payment/checkout.tsx:86-109` settles on finish, hardware back and unmount, and falls back to checkout when the URL is absent, so the awaiting promise cannot hang through those paths.
- `checkoutTimeline.ts` sends durations and an outcome word only (`CheckoutScreen.tsx:1068-1078`).
- Arabic strings in this package for native review: `deliveryLocationWarning.ts:86-88` (the digit and `كم` formatting), `:102-103` (warning title and body).
