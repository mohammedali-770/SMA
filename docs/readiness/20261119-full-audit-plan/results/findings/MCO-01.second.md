# MCO-01 second read: mobile checkout

Package: `apps/mobile/src/features/checkout/CheckoutScreen.tsx` (1392 lines) and
`apps/mobile/src/features/checkout/checkoutGuards.test.ts` (286 lines), pinned
commit `fe53628`. Lenses: PLAN.md 5.1 on every line, plus 5.5 (customer app).
Current tree compared: `auditcur3` at `50a2241`.

Independence note: while grepping for an unrelated documentation phrase I ran
`grep -rln` over `docs`, which descended into `results/` and printed the NAMES of
a few other packages' note files (MCO-02, SKL-01, DOC-05, MCF-01, MLB-03,
DOC-12, DOC-14). I also ran `ls results/` and `ls results/coverage | grep MCO-01`,
which showed that a first-read coverage file named `MCO-01.tsv` exists. I opened
none of them and saw no content, so no first-reader finding shaped this read.

Method: both files read in full, in consecutive ranges. Supporting files read to
check claims: `checkoutGuards.ts`, `previewTotals.ts`, `pendingSession.ts`,
`pendingSessionStore.ts`, `checkoutHandoff.ts`, `lastPaymentMethodStore.ts`,
`orderNote.ts`, `locationDescription.ts`, `CouponRow.tsx`, `Field.tsx`,
`CartProvider.tsx`, `AuthProvider.tsx`, `services/api.ts`, `payment-verify`,
`payment-initiate`, and the `begin_checkout_session` and `place_order` SQL.
Nothing live was touched. One local execution (S001): the real
`recoverPendingSession` was bundled with esbuild from a scratch copy outside the
repository and run under Node.

Summary: two high findings, both reachable only once card payment is switched on
and both already fixed in the current tree; two medium; the rest low or info.

### F-MCO-01-S001 A pending card checkout is saved device-wide, survives sign-out, and locks the next account on that phone out of every order

- Severity: high
- Aspect: session and storage; payments; order lifecycle; failure
- Where: apps/mobile/src/features/checkout/pendingSessionStore.ts:7-48 (single global key `sm.pendingCheckoutSession`, no account in it); apps/mobile/src/features/checkout/pendingSession.ts:184-240 (`recoverPendingSession`); apps/mobile/src/features/checkout/CheckoutScreen.tsx:315-337 (mount recovery) and :824-834 (recovery inside `placeOrder`, cash included); apps/mobile/src/store/AuthProvider.tsx:149-157 (`signOut` clears no pending record)
- Effective: unknown (the record exists only after `begin_checkout_session` succeeds, and that raises `Online payment is not available` while `online_payment_enabled` is false, supabase/migrations/20260826110000_checkout_zero_total_idempotency.sql:103; Production state of that flag was not read). Yes as soon as card payment is on.
- What is wrong: the saved pointer to an in-flight card checkout is one AsyncStorage key for the whole device. Nothing removes it on sign-out or account deletion (the only `clearPendingSession` callers are the checkout screen's own payment outcomes and the payment return route). When a different customer signs in on that phone and presses Place order, recovery calls `payment-verify` for a session that account cannot see. The server answers 404 `Checkout session not found` (payment-verify/index.ts:108, payment-initiate/index.ts:69). `recoverPendingSession` swallows every thrown error as "transient" (`res = null`), so `decidePendingAction(null)` is `keep`, and the abandon call fails the same way, so the result is `{ kind: 'resume', sessionId }`. `placeOrder` then runs `runOnlinePayment` on the other customer's session and returns, so the order the customer chose (cash too) is never created. The dialog's only action in the `error` state is `onResume`, which retries the same session, so there is no way out in the app.
- Evidence: pendingSession.ts:201-204 `try { res = await deps.verify(pending.sessionId); } catch { res = null; // transient — keep the session for a later retry }`; pendingSession.ts:99-100 `if (!res) return { kind: 'keep' };`; pendingSession.ts:239 `return { kind: 'resume', sessionId: pending.sessionId };`; CheckoutScreen.tsx:834 `if (rec.kind === 'resume') { await runOnlinePayment(rec.sessionId); return; }`; PaymentStatusDialog.tsx:131-132 `state === 'error' ? (<Button label={labels.tryAgain} onPress={onResume} …`. Executed: a scratch copy of pendingSession.ts run with `verify` and `abandon` both throwing `Checkout session not found` and a different `currentCartKey` printed `{"result":{"kind":"resume","sessionId":"sess-of-A"},"cleared":false}`.
- How to reproduce or confirm: local only. Bundle `pendingSession.ts` with esbuild (stub the `i18n/strings` import), call `recoverPendingSession` with a stored record, `verify` and `abandon` rejecting `Error('Checkout session not found')`, and observe `resume` and `clear` not called. On a device build with card payment enabled in a test project: start card checkout as account A, close the payment dialog, sign out, sign in as account B, add an item, press Place order.
- Impact: every customer who signs in after someone who left a card checkout open on a shared phone, or after an account that was deleted, sees a payment-failed dialog on entering checkout and cannot place any order, cash included, until the app data is cleared. Orders are silently lost for that customer. No money moves.
- Confidence: confirmed for the client logic (executed); likely for the whole behaviour, since the 404 is read from the Edge Function source and not exercised end to end.
- Suggested fix: scope the pointer to the signed-in account (store the user id with it and ignore or clear a record that is not the caller's), clear it on sign-out and deletion, and treat a "session not found" answer from the server as terminal for the pointer.
- Live step implied: none for the app fix beyond an EAS build to reach customers; no migration or deploy.
- Fixed since the pinned commit: yes. Current tree `apps/mobile/src/features/checkout/pendingSession.ts:212-216` (`SESSION_NOT_FOUND_MESSAGE`, `isSessionGoneError`) and :260-265 (catch clears the pointer and returns `cleared`). The pointer is still one global key (pendingSessionStore.ts:33-54) and sign-out still does not clear it; the fix works by treating the server's 404 as terminal.

### F-MCO-01-S002 Resuming an open card checkout ignores changes to order type, branch, address, coupon, points and notes, so the customer pays the old total for the old order

- Severity: high
- Aspect: money; payments; order lifecycle; idempotency
- Where: apps/mobile/src/features/checkout/CheckoutScreen.tsx:824-834 (recovery before any new session), :860-870 (`idempotencyKey: cart.idempotencyKey` sent to `begin_checkout_session`), :888 (`runOnlinePayment(session.id, cart.idempotencyKey)`); apps/mobile/src/features/checkout/pendingSession.ts:63-65 (`cartChangedSince` compares the cart key only); apps/mobile/src/store/CartProvider.tsx:53-57 (key rotates on the item list only); apps/mobile/src/features/cart/cartOrderBody.ts:44-46; SQL `public.begin_checkout_session`, supabase/migrations/20260826110000_checkout_zero_total_idempotency.sql:78-97
- Effective: unknown (same condition as S001: needs card payment switched on). Yes once it is.
- What is wrong: the cart's idempotency key stands for the item list only. `begin_checkout_session` returns a still-live session for that key without looking at any other input, and the client's own recovery resumes a pending session unless the items changed. So a customer who opens the card page for a pickup order, closes it, then changes to delivery (or changes branch, address, coupon, points or notes) and presses Place order is sent back to the first session. The hosted page charges the first session's total and the kitchen receives the first order, while the screen shows the new choices and the new total.
- Evidence: CartProvider.tsx:53-56 `const orderSignature = useMemo(() => cartOrderSignature(items), [items]);` rotating the key only when it changes; cartOrderBody.ts:44-46 `return JSON.stringify(cartOrderItems(items));`; pendingSession.ts:63-65 `return Boolean(pending.cartKey && currentCartKey && pending.cartKey !== currentCartKey);`; SQL :92-95 `where customer_id = v_customer and idempotency_key = p_idempotency_key and (order_id is not null or (status = 'pending_payment' and expires_at > now()))` then `return v_existing;`. CheckoutScreen.tsx:833-834 resumes `rec.sessionId` without comparing its total with `totals.total`.
- How to reproduce or confirm: local SQL: call `begin_checkout_session` twice with the same key and different `p_order_type`; the second call returns the first session. Client half: read the four call sites above. A device run needs card payment on.
- Impact: customer charged an amount that differs from the screen, for an order other than the one they chose (wrong order type, branch or address reaching the kitchen). Money wrongly taken, bounded by the customer having abandoned a card page first.
- Confidence: likely (call chain read in full and the SQL read; no device or database run).
- Suggested fix: derive the card checkout key from every input the RPC receives and refuse to open a resumed session whose total differs from the one shown.
- Live step implied: none (client only); an EAS build to reach customers.
- Fixed since the pinned commit: yes. Current tree apps/mobile/src/features/checkout/CheckoutScreen.tsx:820-835 (`checkoutSessionKey(...)`), :849 (`currentCheckoutKey`), :853-865 (`sessionTotalMatchesShown` before resuming), :899-901 (`idempotencyKey: paymentMethod === 'online' ? checkoutKey : cart.idempotencyKey`), :918-929 (new-session total check); `checkoutSessionKey.ts` is new. Cash keeps the cart key by design.

### F-MCO-01-S003 The loyalty balance is not re-read at submission, so points spent elsewhere leave the customer charged more than the screen showed

- Severity: medium
- Aspect: money; trust boundary; concurrency
- Where: apps/mobile/src/features/checkout/CheckoutScreen.tsx:426-449 (comment and `refreshLoyalty`), :459 (`availablePoints = profile?.loyaltyPoints ?? 0`), :482 (`redeemingPoints`), :787-817 (submission guards); apps/mobile/src/services/api.ts:217-225 (`readLoyaltyRedemption`); SQL supabase/migrations/20260924120000_place_order_variant_availability.sql:460-464
- Effective: yes
- What is wrong: the comment says the balance and settings are read "when checkout opens and when the points switch is turned on ... and again at submission (placeOrder)". At submission, `placeOrder` calls only `readFreshLoyalty()`, which selects `loyalty_enabled, loyalty_pickup_only, min_points_to_redeem, discount_per_point` from `app_settings` and no balance. `refreshProfile` (the balance) runs only in `refreshLoyalty`, on mount and on turning the switch on. `decideLoyaltyRedemptionChange` recomputes with `displayedInput.loyaltyPoints`, which is the same stale balance, so it can never notice a balance change. The server takes `least(requested, live balance, floor(pre-loyalty / per_point))` and reduces silently.
- Evidence: CheckoutScreen.tsx:433-434 `... computed from fresh values, and again at submission (placeOrder).`; :787 `const freshLoyalty = await readFreshLoyalty();`; api.ts:220 `.select('loyalty_enabled, loyalty_pickup_only, min_points_to_redeem, discount_per_point')`; SQL :460-464 `v_loyalty_redeemed := least(v_loyalty_req, v_bal_start, floor(v_pre_loyalty / v_per_point)::int);`.
- How to reproduce or confirm: local database: set a profile balance to 500, call `preview_loyalty_points` (or `compute_order_snapshot`) requesting 500, then lower the balance to 100 and call it again; the discount drops. Client half by reading the four sites above. Ways the balance can drop mid-checkout: a second device, an administrator adjustment, or points expiry if it is ever enabled.
- Impact: a narrow window, small amounts: the customer sees a points discount at confirm and is charged the full price difference (a cash customer is asked for more at the counter or door). It is the "charged more than shown" direction that the screen's own comp and channel guards exist to prevent.
- Confidence: likely (server rule read in SQL, client path read in full; not executed).
- Suggested fix: re-read the balance at submission and block on a lower figure, the same way the settings change is blocked.
- Live step implied: none (client only).
- Fixed since the pinned commit: no. Current tree CheckoutScreen.tsx:788 still calls only `readFreshLoyalty()`; `refreshProfile` appears only at :449.

### F-MCO-01-S004 A coupon answer that arrives late is accepted for a code or basket it was not validated for

- Severity: medium
- Aspect: money; trust boundary; concurrency; inputs
- Where: apps/mobile/src/features/checkout/CheckoutScreen.tsx:364-385 (`applyCoupon`), :400-402 (the survival effect), :1184 (`onChangeCode`); apps/mobile/src/features/checkout/view/CouponRow.tsx:55-66 (input stays editable while applying)
- Effective: yes
- What is wrong: `applyCoupon` captures `validatedAgainst = cart.subtotal` before the await and stores it as a tag, and the comment says this makes invalidation reliable. But nothing compares the tag, or the code, when the response lands. (1) Subtotal: the survival effect runs only when `cart.subtotal` changes, so a quantity change made while the request is in flight has already run the effect; the late response then stores a result tagged with the OLD subtotal and nothing re-checks it. (2) Code: `onChangeCode` clears the result on each keystroke but cannot cancel the request, and the input is not disabled while applying, so the customer can edit the code to B while A is validating; A's answer then lands, shows "applied" with A's discount, and `placeOrder` submits `couponCode.trim()`, which is B, never validated on the client.
- Evidence: CheckoutScreen.tsx:372-377 `const validatedAgainst = cart.subtotal; const res = await coupons.validate(code, validatedAgainst); setCouponResult({ ok: res.valid, ..., subtotal: validatedAgainst });` with no check after the await; :400-402 `useEffect(() => { setCouponResult((prev) => (appliedCouponSurvives(prev, cart.subtotal) ? prev : null)); }, [cart.subtotal]);`; :865 `couponCode: couponResult?.ok ? couponCode.trim() : null,`; CouponRow.tsx:55-66 passes no `disabled` to `Field`. Contrast `readFreshLoyalty` (:439-444), which does carry a sequence number for exactly this.
- How to reproduce or confirm: on a device or a component test with the `coupons.validate` call delayed: apply code A, change the code to B (or tap "+" on a line) before the answer arrives, release the answer, then read the totals card and the value `placeOrder` sends. The pure helper `appliedCouponSurvives` cannot show this; it needs the screen.
- Impact: the totals card can show a discount the server will not give (order refused with `Coupon rejected`, after the customer has committed, or charged a different amount than shown). The server stays the authority, so it is a wrong preview and a failed or differently priced order, not a free discount.
- Confidence: likely (control flow is unambiguous from the source; not run on a device).
- Suggested fix: carry a request sequence number and compare the code and the current subtotal when the response lands, or disable the code input while applying.
- Live step implied: none (client only).
- Fixed since the pinned commit: no. Current tree CheckoutScreen.tsx:365-385 is unchanged.

### F-MCO-01-S005 Place order has no synchronous single-flight guard, unlike the quantity stepper

- Severity: low
- Aspect: concurrency and idempotency; failure
- Where: apps/mobile/src/features/checkout/CheckoutScreen.tsx:656-663 (`canPlace` built from React state), :715-725 (`placeOrder` entry), :176 (`placing` is state)
- Effective: unknown (depends on whether two presses can be dispatched before React commits `placing`; not tested on a device)
- What is wrong: the file's own stepper comment (:184-188) explains that two taps in one frame both read the old state and so uses a ref. `placeOrder` relies on `canPlace`, which includes `placing` state, with no ref; the only ref guard (`payRunningRef`) covers a running payment, not a running submission. Two quick presses can each pass `canPlace`, then each run the availability refresh, comp and loyalty reads, `recoverPendingSession` and `orders.placeAndSync` / `checkout.begin`. The server's idempotency key makes the second call return the first order (cash) or session, so no duplicate order is expected; the loser can however surface a spurious error on a screen that is leaving, and a unique-index race on `begin_checkout_session` would raise to the second caller.
- Evidence: CheckoutScreen.tsx:716 `if (!canPlace || !selectedBranch || !orderType) return;` then :725 `setPlacing(true);` with no ref set before the first `await` at :736.
- How to reproduce or confirm: component test that fires `onSubmit` twice in one act-batch and counts `orders.placeAndSync` calls.
- Impact: duplicate network work and a possible stray error toast; no duplicate order expected because of the key.
- Confidence: suspected (what would settle it: a device or component test of two same-frame presses).
- Suggested fix: set a ref at the top of `placeOrder`, as the stepper does, and clear it in `finally`.
- Live step implied: none.
- Fixed since the pinned commit: no. Current tree CheckoutScreen.tsx:716-726 is unchanged.

### F-MCO-01-S006 The stepper double-tap test models the screen's guard instead of pinning it, and no test covers the screen's other submit-time wiring

- Severity: low
- Aspect: tests
- Where: apps/mobile/src/features/checkout/checkoutGuards.test.ts:8-33 (`replayTaps`), :59-86; apps/mobile/src/features/checkout/CheckoutScreen.tsx:188, :681, :695, :710-713
- Effective: yes
- What is wrong: `replayTaps` sets `guard = 'line'` itself (line 29) in imitation of `recalcRef.current = cartItemId`. The test therefore passes whether or not the screen still sets that ref, still reads it, or still clears it in the right effect; it checks only the pure `decideQuantityChange`. Nothing else in the checkout tests mentions `recalcRef` (the search below found no match in any test file although it matches the screen four times, so the search term works). Likewise no test pins the coupon response handling (S004), the order of the submit-time guards in `placeOrder`, or the mount recovery.
- Evidence: checkoutGuards.test.ts:28-30 `// Handler sets the ref BEFORE mutating the cart. guard = 'line'; mutations.push(decision.direction);`. `grep -rn "recalcRef" apps/mobile --include=*.test.*` returned no lines; `grep -n "recalcRef" CheckoutScreen.tsx` returned lines 188, 681, 695 and 711.
- How to reproduce or confirm: delete line 695 of the screen on a scratch copy and run the checkout suite; it stays green.
- Impact: the silent-removal regression (a line dropped past the confirm dialog) could return without a failing test.
- Confidence: confirmed (mutation reasoned from the source, not executed).
- Suggested fix: a source-wiring test in the style of `paymentWebViewWiring.test.ts` that pins the ref being set before the cart call and cleared by the items effect.
- Live step implied: none.
- Fixed since the pinned commit: no. Current tree checkoutGuards.test.ts is unchanged and `grep -rn recalcRef` over its tests finds nothing.

### F-MCO-01-S007 A comment promises the order proceeds as a map-picked location after the saved address is deleted; the code blocks it with a misleading message

- Severity: low
- Aspect: truth of comments; failure
- Where: apps/mobile/src/features/checkout/CheckoutScreen.tsx:303-309, :554-560, :643-649, :845-848
- Effective: yes
- What is wrong: the comment says that when the selected address disappears "the pin the customer can see stays where it is; only the saved-address link is dropped, so the order proceeds as a map-picked location". After `setAddressId(null)`, `selectedAddress` is null, `descCheck` is invalid, so `resolveBlockReason` returns `need-description` and `canPlace` is false; if it were reached, `placeOrder` throws `No delivery location is selected`. The footer then tells the customer to "Open location settings and add a nearby landmark" while the section still shows the pin and the context's landmark text (:1151). The order cannot proceed.
- Evidence: CheckoutScreen.tsx:308 `if (addressId && !addressList.some((a) => a.id === addressId)) setAddressId(null);`; :554-557 `selectedAddress = ... addressList.find((a) => a.id === addressId) ?? null`; :559 `checkDescription(selectedAddress?.description)` (locationDescription.ts:89-90 returns `empty` for undefined); :846-847 `if (!saved) throw new Error(pick('No delivery location is selected', ...))`.
- How to reproduce or confirm: read the four sites; a component test that deletes the selected address while mounted.
- Impact: a customer whose only saved address was removed mid-checkout is told to add a landmark when what they need is to choose or add a location; no wrong order is placed.
- Confidence: confirmed (static trace).
- Suggested fix: correct the comment and give the "no saved location" state its own block reason.
- Live step implied: none.
- Fixed since the pinned commit: no. The comment is still at current tree CheckoutScreen.tsx:307.

### F-MCO-01-S008 The sold-out message joins item names with an Arabic comma in the English UI

- Severity: low
- Aspect: bilingual; truth of names
- Where: apps/mobile/src/features/checkout/CheckoutScreen.tsx:744-745
- Effective: yes
- What is wrong: `const names = soldOut.map((it) => cartLineLabel(it, pick)).join('، ');` is used for both languages, so an English customer reads "Sold out just now: Burger، Fries. These items sold out while ...".
- Evidence: CheckoutScreen.tsx:744-745 as quoted.
- How to reproduce or confirm: read the line; or render two sold-out lines in English.
- Impact: cosmetic; punctuation looks wrong in English.
- Confidence: confirmed.
- Suggested fix: choose the separator with `pick(', ', '، ')`, as the consent links already do at :1293-1294.
- Live step implied: none.
- Fixed since the pinned commit: no. Current tree CheckoutScreen.tsx:745.

### F-MCO-01-S009 The "order too small for points" line puts the amount into a sentence with the word SAR, which the file's own comment says the design system forbids

- Severity: low
- Aspect: bilingual; money display; truth of comments
- Where: apps/mobile/src/features/checkout/CheckoutScreen.tsx:1208-1210; apps/mobile/src/i18n/strings.ts:193 and :579; comment at CheckoutScreen.tsx:617-621
- Effective: yes
- What is wrong: the below-minimum case is deliberately rendered through `<Price>` because "a number inside a template string cannot carry the SAMA riyal glyph, and the previous `formatSAR(...)` here printed the letters 'SAR' — the one thing the design system forbids for a visible amount". The loyalty note does the opposite: `t('loyaltyOrderTooSmall').replace('{amount}', totals.loyaltyMinimumOrder.toFixed(2))`, and the strings read "{amount} SAR" (English) and "{amount} ريال" (Arabic). Two rules for one visible amount on one screen.
- Evidence: CheckoutScreen.tsx:1209 `... t('loyaltyOrderTooSmall').replace('{amount}', totals.loyaltyMinimumOrder.toFixed(2))`; strings.ts:193 `'Points can be used when the total before points is {amount} SAR or more.'`.
- How to reproduce or confirm: turn the points switch on with a small pickup order.
- Impact: cosmetic and consistency; the design-system rule is not followed in one place.
- Confidence: confirmed.
- Suggested fix: render the amount with `<Price>` as the below-minimum row does.
- Live step implied: none (a string change ships in an EAS build).
- Fixed since the pinned commit: no. Current tree CheckoutScreen.tsx:1254-1255.

### F-MCO-01-S010 The "points earned" preview refires on every keystroke in the coupon box

- Severity: low
- Aspect: failure; data; concurrency
- Where: apps/mobile/src/features/checkout/CheckoutScreen.tsx:529-544
- Effective: yes
- What is wrong: the effect's dependency list contains `couponCode`, but the request uses it only when `couponResult?.ok` (`couponCode: couponResult?.ok ? couponCode.trim() : null`). While a customer types a code that is not yet applied, every keystroke runs the cleanup, calls `setPointsEarned(null)` (the earned-points line disappears) and sends a `preview_loyalty_points` RPC with an identical body. Each call runs `compute_order_snapshot` server-side.
- Evidence: CheckoutScreen.tsx:538 `couponCode: couponResult?.ok ? couponCode.trim() : null,` and :544 `}, [selectedBranch, orderType, cart.items, addressId, couponResult, couponCode, redeemingPoints, comped]);`.
- How to reproduce or confirm: type a ten-character code and count `loyaltyPreview.points` calls.
- Impact: the figure flickers away and the database does ten identical previews per typed code per customer.
- Confidence: confirmed (static); the load cost is not measured.
- Suggested fix: depend on the value actually sent (the applied code or null), not the raw input.
- Live step implied: none.
- Fixed since the pinned commit: no. Current tree CheckoutScreen.tsx:545.

### F-MCO-01-S011 An over-long order note would be dropped silently and does not block submission

- Severity: info
- Aspect: inputs; failure
- Where: apps/mobile/src/features/checkout/CheckoutScreen.tsx:560, :656-663, :866, :1238-1240; apps/mobile/src/features/order/orderNote.ts:85-89
- Effective: no (unreachable today: `maxLength={ORDER_NOTE_MAX_LENGTH}` caps raw input at 280 and the trimmed value cannot be longer than the raw one)
- What is wrong: `noteCheck.problem` renders an inline error, but `canPlace` and `resolveBlockReason` do not consult `noteCheck.valid`, and `normalizeOrderNote` returns `null` for an invalid note. If the cap were ever removed or bypassed, the order would go out without the customer's note while the field shows an error.
- Evidence: orderNote.ts:85-88 `const { valid, value } = checkOrderNote(raw); if (!valid) return null;`; CheckoutScreen.tsx:866 `notes: normalizeOrderNote(notes),`; `canPlace` (:656-663) has no note term.
- How to reproduce or confirm: read; or temporarily lift `maxLength` on a scratch build.
- Impact: none today.
- Confidence: confirmed.
- Suggested fix: fold `noteCheck.valid` into `canPlace`.
- Live step implied: none.
- Fixed since the pinned commit: no. Unchanged in the current tree.

**Other observations, no finding**

- `previewTotals.ts` and `checkoutGuards.ts` are other packages' code; read only to check this file's claims. The one-active-zone-per-branch assumption at CheckoutScreen.tsx:569 holds: `bdz_one_active_per_branch` unique index (supabase/migrations/20260710120100_place_order_delivery_zone.sql:52); a search for the index name found it.
- `incrementLine` at the 50-unit cap still returns a new array (CartProvider.tsx:112 spreads), so the recalc effect at CheckoutScreen.tsx:710-713 fires and the stepper cannot stick busy.
- Large-text accessibility: the scroll tail room is a fixed `paddingBottom: 260` (:1379) while the sticky footer has variable height (block message, error, consent text with three links). Whether the last card is reachable at the largest system font was not tested: unknown (needs a device).
- Comments at CheckoutScreen.tsx:903 and :925-935 describe the provider as Moyasar; whether that matches the provider position in `CLAUDE.md` §6 was not established in this read (unknown); it is a documentation-consistency question for the claims register, not a defect in this file.
- `compMembership.isComped().then(...)` at :422 has no `.catch`; `isComped` itself resolves to `false` on error (api.ts:603-605), so the call cannot reject in practice.
