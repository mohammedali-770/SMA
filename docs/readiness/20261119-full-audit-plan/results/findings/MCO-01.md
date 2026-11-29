# MCO-01 findings: mobile checkout screen and its guard tests

Package files, read in full from disk at the pinned tree (blobs recomputed with
`git hash-object`, equal to `ledger.tsv`):
`apps/mobile/src/features/checkout/CheckoutScreen.tsx` (1-350, 351-700,
701-1050, 1050-1392) and `apps/mobile/src/features/checkout/checkoutGuards.test.ts`
(1-286).

Method. Lenses §5.1 on every line and §5.5. Every call out of the screen was
followed to its counterpart and read there: `checkoutGuards.ts:81-121`
(`resolveBlockReason`, `appliedCouponSurvives`),
`pendingSessionStore.ts:21-48`, `lib/errors/reportFailure.ts` (whole file),
`lib/errors/userMessage.ts` (whole file), `services/api.ts:330-369`
(`placeAndSync`), `features/order/orderContext.ts:60-125`,
`store/OrderContextProvider.tsx` (whole file), `store/addressBook.ts:147-200`,
`features/order/locationDescription.ts:1-95`, the strings used in
`i18n/strings.ts`, the effective `place_order` body in
`supabase/migrations/20260924120000_place_order_variant_availability.sql`
(`:180-275`, `:436`, `:450-500`) and
`supabase/migrations/20260710120000_delivery_zones.sql:30-170`.

Executed locally only: `./node_modules/.bin/vitest run
apps/mobile/src/features/checkout/checkoutGuards.test.ts` (1 file, 31 tests,
all pass); `./node_modules/.bin/tsc --noEmit -p apps/mobile/tsconfig.json`
(exit 0) and the same with `--noUnusedLocals`. No database clone was needed:
nothing in this package defines SQL, and the SQL read was to check the
mirrors.

Trust boundary (§5.5). Client-side calculations in this file, and the server
rule each mirrors: the delivery-zone pre-check (`:569-584`) mirrors
`point_in_active_delivery_zone` and the delivery-off check in `place_order`
(`20260924120000:235-260`); the loyalty channel rule (`:475-476`) mirrors
`v_loyalty_channel_ok` (`20260924120000:453-454`, same expression); the
redeem threshold (`:460`) mirrors `min_points_to_redeem`; every total comes
from `computePreviewTotals` (another package) and is labelled a preview
(`:1279`); points earned are fetched from the server (`:529-544`). All money
is re-computed by `place_order`. Development routes, platform config,
Sentry initialisation and notification consent are not in this package; the
only location use here is a non-prompting read (`:283-301`), consistent with
`CLAUDE.md` §7's "location is asked only where it is used".

Not verified: behaviour on a device (no simulator run); the view components'
accessibility and RTL layout (other packages); whether the `/app` web build
and a phone can hold the same account's checkout at once, which F-MCO-01-003
needs.

### F-MCO-01-001 Every place-order failure the classifier does not recognise, including the screen's own bilingual errors, is shown as "Something went wrong."

- Severity: low
- Aspect: failure, bilingual, correctness
- Where: `apps/mobile/src/features/checkout/CheckoutScreen.tsx:847`, `:852-855`, `:896-897`; `apps/mobile/src/lib/errors/userMessage.ts` (`describeFailure`); `apps/mobile/src/lib/errors/reportFailure.ts` (`failureMessage`)
- Effective: yes
- What is wrong: `placeOrder` throws two localized errors of its own — `throw new Error(pick('No delivery location is selected', 'لم يتم تحديد موقع التوصيل'))` (`:847`) and the "This location needs delivery guidance…" pair (`:852-855`) — and its single catch renders `setError(failureMessage(e, t, { subsystem: 'checkout', op: 'place_order' }))` (`:897`). `failureMessage` returns `t(messageKey)`, never the thrown text, and `describeFailure` recognises only four order refusals plus transport classes; anything else is `'unknown'` → `somethingWentWrong` ("Something went wrong." / «حدث خطأ ما.», `strings.ts:12`, `:431`). No `fallbackKey` is passed at `:897`. So the two pick() strings are never displayed, and so is every server refusal the customer could act on: `Coupon rejected: %` (`20260924120000:436`, which this file's own comment at `:156-162` calls "an order that FAILS at submit"), `Your location is outside this branch delivery area.` (`:260`), `Delivery is currently closed for this branch.` (`:237`), and the product-unavailable refusal the comment at `:727-730` describes.
- Evidence: the regex chain in `describeFailure` tests only `verify your phone number…`, `orders in progress…`, `orders in the last hour…`, `order_items_quantity_max`, TLS, rate limit, timeout, offline and 5xx patterns; none matches the strings above. `orderRefusalWiring.test.ts:42-44` pins only the call shape at `:897`.
- How to reproduce or confirm: in a vitest scratch file, `failureMessage(new Error('Coupon rejected: Coupon expired'), (k) => k, { subsystem: 'checkout', op: 'place_order' })` returns `'somethingWentWrong'`; the same for `new Error('No delivery location is selected')`.
- Impact: a customer whose order is refused for a reason they can fix (coupon no longer valid, location outside the zone, delivery just closed) is told only that something went wrong, retries, and is refused again. Each such refusal is also sent to Sentry as an unexpected exception. No money or data effect.
- Confidence: confirmed by reading; the reproduction above is a pure function call.
- Suggested fix: either recognise the server's customer-actionable refusals in `describeFailure` with localized keys, or keep local validation errors out of the throw path (set the localized message directly), and pass a checkout-specific `fallbackKey`.
- Live step implied: EAS build for the customer app.

### F-MCO-01-002 The submission-time re-read refreshes the loyalty settings but not the points balance, so a balance spent elsewhere is redeemed at the server's lower figure while the screen showed the higher one

- Severity: low
- Aspect: money, truth of comments, concurrency
- Where: `apps/mobile/src/features/checkout/CheckoutScreen.tsx:426-449`, `:459`, `:482`, `:787-817`; `supabase/migrations/20260924120000_place_order_variant_availability.sql:455-465` (`place_order`)
- Effective: yes
- What is wrong: the comment says the settings and balance are read "when checkout opens and when the points switch is turned on … and again at submission (placeOrder)" and that without this "a balance spent elsewhere would leave the summary showing a points discount the server does not give" (`:426-434`). At submission only `readFreshLoyalty()` runs (`:787`), which re-reads settings; `refreshProfile()` is called only from `refreshLoyalty` (`:445-449`), i.e. on mount and on switching the toggle on (`:1202`). `redeemingPoints` is the cached `profile?.loyaltyPoints` (`:459`, `:482`), and `decideLoyaltyRedemptionChange` recomputes from `displayedInput`, which carries that same cached figure. The server takes `least(v_loyalty_req, v_bal_start, floor(v_pre_loyalty / v_per_point))` from the live balance (`20260924120000:461-465`), so a lower live balance silently yields a smaller discount.
- Evidence: the quoted lines; `grep -n "refreshProfile" CheckoutScreen.tsx` finds only `:98`, `:448`, `:449`.
- How to reproduce or confirm: local harness: give a customer 500 points, open checkout with the switch on, spend 300 of them in a second order from another session, then place the first order; the order carries the smaller redemption while the screen showed the full one.
- Impact: the customer is charged more than the total the screen displayed — the direction this file calls "never acceptable" (`:754-755`). Needs two concurrent checkouts on one account (or a balance change from expiry while the screen sits open), so it is rare. The real amount is shown on the receipt, and on the Moyasar page for card orders.
- Confidence: likely; read from code, not run.
- Suggested fix: refresh the profile balance in the submission re-read and include it in the redemption-change decision, or correct the comment.
- Live step implied: EAS build for the customer app.

### F-MCO-01-003 The map pin shown and the address submitted are tracked separately, and the preselection fallback can pair the context's pin with a different saved address

- Severity: low
- Aspect: correctness, inputs
- Where: `apps/mobile/src/features/checkout/CheckoutScreen.tsx:138-143`, `:255-271`, `:569-584`, `:845-864`, `:1148-1151`; `apps/mobile/src/store/addressBook.ts:147-156` (`preselectAddress`); `apps/mobile/src/features/order/orderContext.ts:68-88` (`isOrderContextValid`)
- Effective: yes
- What is wrong: `pickedLat`/`pickedLng` are seeded from the order context (`:138-143`), and preselection keeps them when they are set (`:266-267`). `addressId` comes from `preselectAddress(addressList, ctxId)`, which falls back to the default or first saved address when the context's id is not in the list (`addressBook.ts:154-155`). Nothing checks that the fallback is the context's address: `isOrderContextValid` checks branch and zone, not that `addressId` still exists. In that case the map (`:1148-1149`) and the zone pre-check (`:574-577`) use the context point, while the order sends only `addressId` (`:864`) and the server checks and delivers to that address's stored coordinates (`20260924120000:242-260`). The comment at `:134-137` ("what the customer sees is what the order will use even if the address book … has since been edited") is therefore not what the code guarantees.
- Evidence: the quoted lines. In-app edits and deletes drop the context (`AddressEditScreen.tsx:163`, `AddressListScreen.tsx:72` via `contextNeedsReset`), so the residue is an address removed outside this app instance (another device or the web build) after the context was set in this session; the context is session-only and is dropped on user change (`OrderContextProvider.tsx:24-33`).
- How to reproduce or confirm: on two clients signed into one account, choose a delivery address A on the phone; delete A on the web build; on the phone open checkout (address book refetched) with a default address B. Expect the map at A's point, B's label and landmark, and the order created against B.
- Impact: a delivery order can be placed to a saved address other than the point the map shows. The label line shows the substituted address's label, so the mismatch is partly visible. Uncommon: needs a remote deletion within one session.
- Confidence: suspected; read from code, not run. A two-client run on the local stack would settle it.
- Suggested fix: when preselection does not find the context's address, drop the context (send the customer back through the gate) rather than substituting, or reseed the pin from the address actually selected.
- Live step implied: EAS build for the customer app.

### F-MCO-01-004 Several comments in the screen state behaviour the code does not have

- Severity: low
- Aspect: truth of comments
- Where: `apps/mobile/src/features/checkout/CheckoutScreen.tsx:6`, `:156-159`, `:303-306`
- Effective: yes (comments in the shipped file)
- What is wrong: (a) the header says "Order type is NOT preselected; the customer picks delivery or pickup" (`:6`); the code says the opposite, "Order type + branch are PRESELECTED from the order context … never re-picked inline" (`:108-112`), and `orderType` is read from the context only. (b) `:303-306` says that when the selected address is deleted "the order proceeds as a map-picked location"; `placeOrder` throws "No delivery location is selected" without a saved address (`:846-847`) and the server requires `p_address_id` (`20260924120000:239-240`). On screen the footer shows "This location needs delivery guidance" (`checkDescription(undefined)` is `empty`), which names the wrong problem. (c) `:159` cites `20260710120100_place_order_delivery_zone.sql:207-209`; that body is superseded, and the effective check is `20260924120000_place_order_variant_availability.sql:436`.
- Evidence: the quoted lines.
- How to reproduce or confirm: read the cited lines.
- Impact: a maintainer reading the header or `:303-306` would reason wrongly about what the screen does; a customer whose address vanished is told to add a landmark.
- Confidence: confirmed.
- Suggested fix: correct the three comments; give the missing-address case its own block reason.
- Live step implied: none for the comments; EAS build if the block reason is added.

### F-MCO-01-005 The sold-out names are joined with the Arabic comma in English too

- Severity: low
- Aspect: bilingual
- Where: `apps/mobile/src/features/checkout/CheckoutScreen.tsx:744`
- Effective: yes
- What is wrong: `const names = soldOut.map((it) => cartLineLabel(it, pick)).join('، ');` uses U+060C in both languages, unlike the consent separators at `:1293-1294`, which `pick` the comma per language.
- Evidence: the quoted line.
- How to reproduce or confirm: with English selected, close two cart items at the branch and tap Place order; the message lists them as `A، B`.
- Impact: cosmetic, English customers only.
- Confidence: confirmed by reading.
- Suggested fix: `pick(', ', '، ')`.
- Live step implied: EAS build for the customer app.

### F-MCO-01-006 The loyalty minimum is interpolated into a sentence with the letters "SAR", which this file itself says the design system forbids

- Severity: low
- Aspect: bilingual, money display, truth of comments
- Where: `apps/mobile/src/features/checkout/CheckoutScreen.tsx:1208-1210`; `apps/mobile/src/i18n/strings.ts:193`, `:579`
- Effective: yes
- What is wrong: `t('loyaltyOrderTooSmall').replace('{amount}', totals.loyaltyMinimumOrder.toFixed(2))` renders "…is {amount} SAR or more." (`strings.ts:193`). The comment at `:617-621` says a money figure must render through `<Price>`, because "the previous `formatSAR(...)` here printed the letters 'SAR' — the one thing the design system forbids for a visible amount".
- Evidence: the quoted lines.
- How to reproduce or confirm: turn on points with an order below the redemption minimum.
- Impact: inconsistent money display; no money effect.
- Confidence: confirmed by reading.
- Suggested fix: render the amount through `<Price>` as the below-minimum case does.
- Live step implied: EAS build for the customer app.

### F-MCO-01-007 Unused imports `color` and `StyleSheet`

- Severity: low
- Aspect: dead code
- Where: `apps/mobile/src/features/checkout/CheckoutScreen.tsx:21`, `:25`
- Effective: no (unused)
- What is wrong: `StyleSheet` (`:21`) and `color` (`:25`) are imported and never used.
- Evidence: `tsc --noEmit -p apps/mobile/tsconfig.json --noUnusedLocals` prints `CheckoutScreen.tsx(21,54): error TS6133: 'StyleSheet' is declared but its value is never read.` and `CheckoutScreen.tsx(25,10): error TS6133: 'color' is declared but its value is never read.` The repository's typecheck does not set `noUnusedLocals`, so nothing catches it.
- How to reproduce or confirm: the command above.
- Impact: none at runtime.
- Confidence: confirmed.
- Suggested fix: remove both imports.
- Live step implied: none.

### F-MCO-01-008 Place order has no synchronous single-flight guard on the cash path

- Severity: info
- Aspect: concurrency, idempotency
- Where: `apps/mobile/src/features/checkout/CheckoutScreen.tsx:715-725`, `:892`; `supabase/migrations/20260924120000_place_order_variant_availability.sql:185-191`
- Effective: yes
- What is wrong: `placeOrder` is guarded by `canPlace` (which includes the `placing` state) and by `payRunningRef` (online runs only). The steppers use a synchronous ref for exactly the same-frame double-tap problem (`:184-188`); Place order does not. Two taps in one frame both pass and send two `order-intake` calls with the same `idempotencyKey`. The server returns the existing order when the first has committed (`:185-191`); two truly concurrent calls both miss that check and the second meets the partial unique index on `(customer_id, idempotency_key)` named in `20260712170000_checkout_sessions_hardening.sql:10`.
- Evidence: the quoted lines.
- How to reproduce or confirm: not reproduced; needs a device double tap.
- Impact: at worst an error message on a screen that is already navigating to the receipt; no duplicate order.
- Confidence: likely.
- Suggested fix: a ref-based single-flight in `placeOrder`, as the steppers have.
- Live step implied: none.

### F-MCO-01-009 The VAT label falls back to 15 % when the brand row is not loaded

- Severity: info
- Aspect: truth of comments, money display
- Where: `apps/mobile/src/features/checkout/CheckoutScreen.tsx:99-104`, `:1276`
- Effective: yes
- What is wrong: the comment says the hard-coded "15%" was a defect because the rate is configurable; `String(brand?.vatPercentage ?? 15)` restores it whenever `brand` is null. `place_order` uses `coalesce(v_settings.vat_percentage, 15)` (`20260924120000:482`), so the fallback matches the server's own default, but not a configured rate.
- Evidence: the quoted lines.
- How to reproduce or confirm: render checkout with the brand settings unavailable.
- Impact: a label only; the total is VAT-inclusive and unaffected.
- Confidence: confirmed by reading.
- Suggested fix: omit the rate when unknown.
- Live step implied: none.

### F-MCO-01-010 The client zone pre-check tests only the first active zone, while the gate and the server accept any active zone

- Severity: info
- Aspect: correctness, duplicate rule
- Where: `apps/mobile/src/features/checkout/CheckoutScreen.tsx:569`; `apps/mobile/src/features/order/orderContext.ts:85-87`; `supabase/migrations/20260710120000_delivery_zones.sql:87-93`, `:144-153`
- Effective: yes
- What is wrong: `deliveryZones.find((z) => z.branchId === selectedBranch?.id && z.isActive)` takes one zone; `isOrderContextValid` uses `.some(...)` over all active zones and `point_in_active_delivery_zone` is `exists (…)`. They agree only while a branch has one active zone, which `set_branch_delivery_zone` maintains by deactivating the others before inserting (`20260710120000_delivery_zones.sql:144-147`); no constraint enforces it.
- Evidence: the quoted lines; no unique index on `(branch_id) where is_active` in `supabase/migrations` (searched `branch_delivery_zones` with `unique|index`, which finds the two plain indexes at `20260710120000_delivery_zones.sql:49-50`).
- How to reproduce or confirm: local harness: insert a second active zone for a branch directly; a point inside only the second passes the gate and the server but checkout shows "Outside delivery area".
- Impact: none while zones are written only through the RPC.
- Confidence: confirmed by reading.
- Suggested fix: use `.some` here too, or add a partial unique index.
- Live step implied: a migration if the index is chosen.

Refuted at reconciliation: the premise is false. `delivery_zones.sql:51-53` (a migration of 2026-07-10) creates `create unique index if not exists bdz_one_active_per_branch on public.branch_delivery_zones (branch_id) where is_active;`, two lines below the plain indexes this finding stopped at. A scratch clone of the migration chain lists it in `pg_indexes` as `CREATE UNIQUE INDEX bdz_one_active_per_branch ... (branch_id) WHERE is_active`, so a branch cannot hold two active zones and `.find` and `.some` agree. The same file is in the current tree.

### F-MCO-01-011 The stepper double-tap tests re-implement the screen's guard wiring instead of exercising it

- Severity: low
- Aspect: tests
- Where: `apps/mobile/src/features/checkout/checkoutGuards.test.ts:16-33`, `:59-86`; `apps/mobile/src/features/checkout/CheckoutScreen.tsx:673-701`, `:710-713`
- Effective: yes
- What is wrong: `replayTaps` copies the handler's logic ("Handler sets the ref BEFORE mutating the cart", `:28`) and drives `decideQuantityChange` with its own local `guard`. The suite named "rapid stepper taps cannot silently remove a line (PR #103 double-tap bug)" therefore cannot fail if `CheckoutScreen.changeQuantity` stops reading `recalcRef`, sets it after mutating, or the reset effect at `:710-713` fires early, which was the original bug. No other test references `recalcRef` (`grep -rn "recalcRef\|recalcActive" apps/mobile/src --include=*.test.*` finds only this file, and its `recalcActive` hits are the known positive).
- Evidence: the quoted lines and the grep.
- How to reproduce or confirm: the suite's only imports are from `./checkoutGuards` (`checkoutGuards.test.ts:3-6`); it never loads `CheckoutScreen.tsx`, so deleting `recalcRef.current = cartItemId;` at `CheckoutScreen.tsx:695` cannot change its result (31/31 pass on the unmodified tree).
- Impact: the regression the suite is named after is not protected at the wiring level. No money path.
- Confidence: confirmed by reading the imports; the mutation itself was not run because the audit changes no product file.
- Suggested fix: a source-level wiring assertion, as `paymentUxWiring.test.ts` does for other parts of this screen, or a component test.
- Live step implied: none.

## Reconciliation

Reconciled against the second read (`MCO-01.second.md`). Every finding either
reader made alone was re-opened in the pinned tree and in the current tree
(`auditcur3`, 50a2241); findings both made were compared for severity and
effect. Local execution: one read-only query on a scratch clone of the migration
chain (dropped afterwards). Nothing live was touched.

Severity changes: F-MCO-01-002 is raised from low to medium (the same defect as
F-MCO-01-S003, which the second read rated medium); F-MCO-01-S005 is lowered
from low to info (the same pattern as F-MCO-01-008). No other severity moves.

| id            | made by | outcome                        | evidence                                                                                                                                                                                                                                                                                                                                                |
| ------------- | ------- | ------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F-MCO-01-001  | first   | confirmed                      | `CheckoutScreen.tsx:897` calls `failureMessage` with no `fallbackKey`; `userMessage.ts` `describeFailure` has no branch for `Coupon rejected`, the zone or delivery-closed sentences (`place_order_variant_availability.sql:436`, `:260`, `:237`), so they map to `somethingWentWrong`. Still so at current `CheckoutScreen.tsx:942`.                   |
| F-MCO-01-002  | both    | upgraded (low to medium)       | `refreshProfile` appears only at pinned `:98`, `:448`, `:449`; `placeOrder` re-reads settings only (`:787`) and the server uses `least(v_loyalty_req, v_bal_start, ...)` (`place_order_variant_availability.sql:461-465`). Money charged above the displayed figure under an uncommon condition. Current `:449` unchanged.                              |
| F-MCO-01-003  | first   | confirmed                      | `:138-143` seeds the pin from the context; `:260-267` keeps it while `preselectAddress` (`addressBook.ts:154-155`) falls back to the default address. Mechanism real; trigger (remote deletion) uncommon, so low stands. Current `:261-268` unchanged.                                                                                                  |
| F-MCO-01-004  | both    | confirmed                      | (a) header `:6` "NOT preselected" against `:108-110` "PRESELECTED", and (c) `:159` cites the superseded `place_order_delivery_zone.sql:207-209` (both first read only); (b) is the second read's S007. All three lines still in the current file (`:6`, `:160`, `:307`).                                                                                |
| F-MCO-01-005  | both    | confirmed                      | `:744` `.join('، ')`, no `pick`. Current `:745`. Second read S008, same severity.                                                                                                                                                                                                                                                                       |
| F-MCO-01-006  | both    | confirmed                      | `:1209` `.replace('{amount}', ...toFixed(2))` and `strings.ts:193` "{amount} SAR", against the `<Price>` rule in the `:617-621` comment. Current `:1255`. Second read S009, same severity.                                                                                                                                                              |
| F-MCO-01-007  | first   | confirmed                      | `:21` imports `StyleSheet`, `:25` imports `color`; each name occurs once in the file. Same at current `:21`, `:25`.                                                                                                                                                                                                                                     |
| F-MCO-01-008  | both    | confirmed                      | `placeOrder` (`:715-725`) sets `placing` state with no ref; the server's idempotency key bounds the effect. Kept at info; the effect of two same-frame presses is not proven (S005 says unknown).                                                                                                                                                       |
| F-MCO-01-009  | first   | confirmed                      | `:1276` `String(brand?.vatPercentage ?? 15)`; the server default is `coalesce(v_settings.vat_percentage, 15)` (`place_order_variant_availability.sql:482`). Current `:1322`; `vatLabel.test.ts` pins the same fallback.                                                                                                                                 |
| F-MCO-01-010  | first   | refuted                        | `delivery_zones.sql:52-53` creates the unique partial index `bdz_one_active_per_branch (branch_id) where is_active`; a clone of the chain lists it in `pg_indexes`. The first read's search stopped at the plain indexes two lines above it.                                                                                                            |
| F-MCO-01-011  | both    | confirmed                      | the suite imports only `./checkoutGuards` (`checkoutGuards.test.ts:3-6`) and sets `guard = 'line'` itself (`:29`); `recalcRef` occurs only in `CheckoutScreen.tsx:188`, `:681`, `:695`, `:711` and in no test file in either tree. Second read S006, same severity. Test file identical at current.                                                     |
| F-MCO-01-S001 | second  | confirmed (high)               | `pendingSessionStore.ts` uses one global key; `AuthProvider.tsx:149-157` `signOut` clears nothing; `pendingSession.ts:201-204` turns the 404 `Checkout session not found` (`payment-verify/index.ts:108`, owner-only `checkout_sessions_select_own`) into `keep`, so `:239` returns `resume`. Fixed at current `pendingSession.ts:212-216`, `:260-265`. |
| F-MCO-01-S002 | second  | confirmed (high)               | `CartProvider.tsx:53-57` rotates the key on the item list only; `begin_checkout_session` returns the live session for the key without comparing other inputs (`checkout_zero_total_idempotency.sql:92-97`); pinned `:864` sends `cart.idempotencyKey`. Fixed at current `CheckoutScreen.tsx:820-865` (`checkoutSessionKey`, total check).               |
| F-MCO-01-S003 | second  | confirmed (medium)             | same defect as F-MCO-01-002; see that row.                                                                                                                                                                                                                                                                                                              |
| F-MCO-01-S004 | second  | confirmed (medium)             | `applyCoupon` (`:364-385`) never compares the code or subtotal after the await; the survival effect (`:400-402`) runs only on a later subtotal change; `onChangeCode` (`:1184`) cannot cancel the request and `CouponRow.tsx:55-66` passes no `disabled`; `:865` sends the typed code. Current `:365-385`, `:1230` unchanged.                           |
| F-MCO-01-S005 | second  | downgraded (low to info)       | same pattern as F-MCO-01-008; no duplicate order because of the key, effect unproven. Current `:716-726` unchanged.                                                                                                                                                                                                                                     |
| F-MCO-01-S006 | second  | confirmed                      | same defect as F-MCO-01-011.                                                                                                                                                                                                                                                                                                                            |
| F-MCO-01-S007 | second  | confirmed                      | `:308` `setAddressId(null)`, then `checkDescription(undefined)` is `empty` and `:846-847` throws; comment `:303-306` says the order proceeds. Same defect as part (b) of F-MCO-01-004. Current `:307` unchanged.                                                                                                                                        |
| F-MCO-01-S008 | second  | confirmed                      | same defect as F-MCO-01-005.                                                                                                                                                                                                                                                                                                                            |
| F-MCO-01-S009 | second  | confirmed                      | same defect as F-MCO-01-006.                                                                                                                                                                                                                                                                                                                            |
| F-MCO-01-S010 | second  | confirmed (low)                | `:544` dependency list holds `couponCode` while `:538` sends it only when `couponResult?.ok`; every keystroke clears `setPointsEarned(null)` and re-sends the same body. Current `:545` unchanged.                                                                                                                                                      |
| F-MCO-01-S011 | second  | confirmed (info, Effective no) | `orderNote.ts:85-88` returns null for an invalid note and `canPlace` has no note term, but `maxLength={ORDER_NOTE_MAX_LENGTH}` (`:1238`) and trimming make it unreachable. Unchanged at current.                                                                                                                                                        |

Counts: both 6 (002/S003, 004(b)/S007, 005/S008, 006/S009, 008/S005,
011/S006), first only 5 (001, 003, 007, 009, 010), second only 5 (S001, S002,
S004, S010, S011), refuted 1 (010).

Real findings the first read lacked, which stand under their F-MCO-01-S ids:
S001 (high), S002 (high), S004 (medium), S010 (low) and S011 (info). S001 and
S002 are reachable only once card payment is on (`begin_checkout_session`
raises `Online payment is not available` while the flag is off); the flag's
production state was not read, so Effective stays unknown for both, and both
are already fixed in the current tree. S004 and S010 are still present there.

What the disagreements say. The two readers agreed on every comment, bilingual,
display and test finding, and differed in severity only on the loyalty-balance
defect and the single-flight pattern. The first read found nothing that follows
the card-checkout chain across files (pending-session store, cart key, SQL
reuse rule), which is where both highs sit; the second read followed it and
also caught the coupon race that a read of the function alone shows. The one
refutation came from a negative search that did not find a known positive: the
first read concluded no unique index existed after reading the two plain
indexes beside it. The second read had the right fact but cited the wrong
migration file for it (`place_order_delivery_zone.sql:52`; the index is in
`delivery_zones.sql:52-53`). Neither reader's claim was accepted on trust.
