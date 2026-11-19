# X02 Money path

- Audit: cross-cutting check X02 (PLAN.md §6), Phase 2.
- Pinned commit: `fe53628` (working copy at audit commit `88a1dd0`, which adds
  only the plan and Phase 1 records).
- Database: clone `x02_1` of `sma_chain_template` (whole migration chain),
  dropped when done. Every script ran inside one transaction and ended in
  `ROLLBACK`. Nothing live was read or written.
- Scripts: kept in the session scratchpad (`x02/worked.sql`,
  `x02/limits.sql`, `x02/refund.sql`, `x02/samekey.sql`,
  `x02/comp_console.sql`, `x02/client.cjs`, `x02/pos.cjs`), not in the
  repository, because their fixture UUIDs contain digit runs the results format
  forbids. Every command and its output that a finding rests on is quoted below.

## Method

1. Listed every database function whose body touches a money figure on the
   clone (`prosrc ~* 'total|subtotal|vat|delivery_fee|discount|price'`: 56
   functions), dumped the effective body of each one on the order path with
   `pg_get_functiondef`, and read each in full. Effective-body hashes,
   `md5(pg_get_functiondef(oid))`, first 12 characters: `place_order`
   `12b6816d256c`, `compute_order_snapshot` `22e2d4293545`,
   `insert_order_from_snapshot` `c53c64b7ab9e`. The first two equal the
   baseline pair CLAUDE.md §8 records, so the clone runs the bodies Production
   is recorded as running.
2. Located the last defining migration of each function (`grep -lE "create( or
replace)? function (public\.)?<name>\("` over `supabase/migrations`, sorted,
   last file).
3. Grepped the Edge Functions, the customer app and the console for amount
   arithmetic (`Math.round`, `toFixed`, `* 100`, `/ 100`, `reduce(`, `.total`,
   `subtotal`, `vat`, `delivery_fee`) and read every hit in context.
4. Executed one cart through every path on the clone and recorded the
   arithmetic (section "Worked orders"). Then drove the app's own pure pricing
   functions (`computePreviewTotals`, `computeUnitPrice`, `cartSubtotal`,
   bundled from `apps/mobile/src` with the repository's `esbuild`) and the POS
   payload builder (`buildCreateOrderPayload`, `posIsPaidFlag`,
   `posOrderPayments`, bundled from `supabase/functions/_shared`) on the same
   inputs, and compared every figure.
5. Checked the minor-unit conversions exhaustively over the `numeric(10,2)`
   range used by orders.
6. Tried each place where two paths could disagree: cash against card, preview
   against charge, session against order, order against POS, order against
   console and CSV, refund against the order's other balances.

Phase 1 money findings this audit builds on and does not re-report:
F-DBM-04-002, F-DBM-18-001, F-DBM-27-001 and F-DBM-32-001 (one loyalty balance
spent twice through the snapshot clamp), F-DBM-13-001 (modifier-group rule
only on cash), F-DBM-14-002, F-DBM-18-002, F-DBM-23-001, F-DBM-28-001 and
F-DBM-28-002 (option and snooze availability differ between the two paths),
F-DBM-17-001 (item note refused after capture), F-DBM-33-001 and F-DBM-35-005
(50-per-line cap split across lines), F-DBM-24-001 (campaign ratio
truncation), F-DBM-19-005 (comped order records zero VAT), F-DBM-11-004
(`admin_order_stats` counts cancelled orders), F-DBM-26-001 (points credited
only when an admin marks Delivered), F-DBM-06-003 (amount check ignores
currency), F-EFL-02-010 (add-on quantity always 1 on the POS), F-EFL-02-001
(stale "never sends is_paid" comments), F-EFP-04-005 (cumulative refunded
total compared with one refund).

## Enumeration: scope

Every place a number is computed, compared or rounded on the path from cart to settled, written out in the four sections that follow.

## Enumeration: database (effective definitions)

| Object                                                       | Effective definition                                                       | What it computes, compares or rounds                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| ------------------------------------------------------------ | -------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `compute_order_snapshot` (card price)                        | `20260924120000_place_order_variant_availability.sql:655`                  | Unit price `coalesce(variant.price, product.price) + Σ modifier.price`, cheapest active tier when none named; `subtotal = Σ unit × qty`; eligible and campaign-weighted bases; coupon via `validate_coupon(code, subtotal)`, skipped for a comp; delivery fee = `branches.delivery_fee`; delivery minimum compared with `subtotal`; `pre_loyalty = greatest(0, subtotal + fee − coupon)`; redeemed `least(requested, balance, floor(pre_loyalty / per_point))`, zeroed under `min_points_to_redeem`; loyalty discount `least(round(points × per_point, 2), pre_loyalty)`; `total = greatest(0, …)`; comp zeroes `total` before VAT; `vat = round(total − total / (1 + vat% / 100), 2)`; earn base pro-rata `round(…, 2)`, clamped to `total`, `floor(base × weighted / eligible × points_per_riyal)`. |
| `place_order` (cash price)                                   | `20260924120000_place_order_variant_availability.sql:101`                  | The same arithmetic, line for line (checked by reading and by the worked orders below), plus the coupon increment guarded by `usage_count < usage_limit` (:618-620), the balance update `v_bal_start − redeemed`, and the `redeem` and `earn_pending` ledger rows.                                                                                                                                                                                                                                                                                                                                                                                      |
| `place_customer_order`                                       | `20261012120000_cancelled_orders_guard.sql:345`                            | No arithmetic. Refuses `online`, refuses a line over 50, phone-verified and open/hourly limits, then calls `place_order` and returns its money columns.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| `begin_checkout_session`                                     | `20260826110000_checkout_zero_total_idempotency.sql:44`                    | Copies the snapshot's figures to the session row; `total <= 0` settles at once through `insert_order_from_snapshot`; reuses a live or settled session for the same key (:91-98) without comparing its inputs (F-X02-001).                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `begin_session_attempt`                                      | `20261003120000_moyasar_only_payments.sql:225`                             | `total <= 0` and `total < 1.00` refused; a line over 50 refused; loyalty guard `balance < redeemed + Σ other live sessions` (F-DBM-32-001); attempt `amount = session.total`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `begin_payment_attempt`                                      | `20261012120000_cancelled_orders_guard.sql:506`                            | Order-level attempt, same 1.00 floor. Unreachable for customers: `place_customer_order` refuses `online` and `place_order` is not granted to `authenticated` (checked: `has_function_privilege('authenticated', …)` false).                                                                                                                                                                                                                                                                                                                                                                                                                            |
| `finalize_checkout_session`                                  | `20260712170000_checkout_sessions_hardening.sql:313`                       | `round(p_amount, 2) <> round(session.total, 2)` refuses; `p_currency` is stored, not compared (the Edge Function compares it first); writes `payment_records.amount = p_amount`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| `insert_order_from_snapshot`                                 | `20260921120000_loyalty_earn_snapshot_path.sql:110`                        | Copies the snapshot's figures to the order; coupon `usage_count + 1` with no limit guard (:190-192, F-X02-002); redemption clamp `least(redeemed, balance)` (F-DBM-04-002 family).                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| `confirm_order_payment`                                      | `20261003120000_moyasar_only_payments.sql:2170`                            | Order-level amount comparison (F-DBM-06-003). Reached only by the order-level flow above.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `admin_set_order_status`                                     | `20260918120000_loyalty_earn_on_settlement.sql:601`                        | Cancel: earn reversal `least(balance, Σ earn)` (always 0 today, because earning is credited only on Delivered and Delivered cannot be cancelled), redemption restored from `orders.loyalty_points_redeemed`, coupon `greatest(0, usage_count − 1)`. Delivered: `Σ earn_pending` credited when cash or `payment_status = 'paid'`, with no look at `refund_state` (F-X03-003).                                                                                                                                                                                                                                                                         |
| `validate_coupon`                                            | `20260920120000_promo_disclosure_hardening.sql:55`                         | Percentage `round(subtotal × value / 100, 2)`; fixed `value`; capped by `max_discount_amount` and by `subtotal`; `usage_count >= usage_limit` refused (read without a lock).                                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `loyalty_multiplier_for`                                     | `20260910120000_loyalty_multipliers.sql:146`                               | Per-line campaign multiplier, 1 when none applies. Not granted to clients.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `preview_loyalty_points`                                     | `20260908120000_loyalty_item_exclusion.sql:899`                            | Returns four fields of `compute_order_snapshot`; no arithmetic of its own.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| `compute_campaign_discount`                                  | `20260920120000_promo_disclosure_hardening.sql:121`                        | Discount and free-delivery arithmetic for `campaigns`. Not on the money path: no order function calls it, and `src/lib/campaigns.ts:13-19` says nothing imports its client (X20 material).                                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| `set_order_refund_enrollment` (trigger)                      | `20261018120000_refund_cancelled_paid_orders.sql:193`                      | Enrols a refund when `order_refund_due(…)` (needs `total > 0`) or a paid online order is cancelled with `total > 0`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                     |
| `open_order_refund_record` (trigger)                         | `20261018120000_refund_cancelled_paid_orders.sql:235`                      | Refund `amount = coalesce(paid payment_records.amount, orders.total)`.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| `order_refund_due`                                           | `20260724120000_order_confirmation_state_machine.sql:462`                  | `coalesce(total, 0) > 0` among its conditions.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `finalize_order_refund`                                      | `20261016120000_refund_retry_backoff.sql:356`                              | Writes `refund_state` only; no balance, coupon or status change (F-X02-003).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| `admin_order_stats`                                          | `20260806130000_admin_ranged_orders_and_stats.sql:173`                     | `sum(total)` over all orders and per branch (F-DBM-11-004; also counts refunded orders).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| `admin_list_orders_for_range`                                | `20260806130000_admin_ranged_orders_and_stats.sql:61`                      | Projection for reports: money columns but no `payment_status`, `refund_state`, `comp_discount_amount` or `is_comped` (F-X02-004, F-X02-005).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| `admin_list_orders_with_items`                               | `20261006120000_rls_initplan_live_board_order_year.sql:240`                | Projection for the live board and receipt: no comp fields (F-X02-005).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| `run_loyalty_expiry`, `adjust_loyalty_points`                | `20260909120000_loyalty_expiry.sql:220`, `20260707120900_loyalty_audit.sql:310` | Balance movements outside an order. Listed for completeness; not on the cart-to-settled path.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| Column types and CHECKs                                      | catalog                                                                    | Every order money column `numeric(10,2)`, `NOT NULL`, `>= 0`; `branches.delivery_fee` and `min_delivery_order` `NOT NULL` default 0, `>= 0`; `app_settings.discount_per_point numeric(10,4)`; `vat_percentage` 0-100. `modifiers.price` is `NOT NULL` default 0 but has **no** `>= 0` CHECK (only products and variants do); a negative option price would lower `order_items.unit_price`, whose own CHECK then refuses below 0. Recorded, not raised: writes are admin or importer only.                                                                                                                                                               |

## Enumeration: Edge Functions

| Where                                                                                        | What                                                                                                                                                                                                                                                                                                                                                          |
| -------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `order-intake/index.ts:301-310`                                                              | Calls `place_customer_order` as the user and re-reads the order. No arithmetic.                                                                                                                                                                                                                                                                              |
| `payment-initiate/index.ts` (`total = Number(session.total)`, `total > 0`, `isBelowMoyasarMinimum`, invoice `amount: total`) | The charged amount is the session's server total. Converted by `toMinorUnits`.                                                                                                                                                                                                                                                                              |
| `_shared/moyasar.ts:89-129` (`toMinorUnits`, `fromMinorUnits`, `amountsMatch`, `isBelowMoyasarMinimum`), `:950-959` (amount, currency, mode match) | Checked exhaustively: for every amount from 0.00 to 20,000.00 in steps of 0.01, and every 97th halala above it up to 999,999.99, `toMinorUnits` returns the exact halala count, `fromMinorUnits` returns the exact amount, and `round2` changes no two-decimal value. Output: `toMinor mismatches 0 fromMinor mismatches 0 round2 changes a 2dp value 0`. |
| `_shared/moyasarVerify.ts:318-396`                                                           | `paidMajor = fromMinorUnits(payment.amount)` passed to `finalize_checkout_session` only after `allMatch`.                                                                                                                                                                                                                                                      |
| `payment-verify`, `payment-webhook`                                                          | Through `moyasarVerify`; no arithmetic of their own.                                                                                                                                                                                                                                                                                                         |
| `payment-refund/index.ts:186`, `_shared/moyasarRefund.ts:153-268`                            | Refund in minor units; cumulative refunded compared with this refund (F-EFP-04-005).                                                                                                                                                                                                                                                                         |
| `lazywait-sync/index.ts:365-372` and `_shared/lazywait.ts:968-1025`                          | POS `subtotal`, `total` always sent; `discount = coupon + loyalty + comp`, `tax = vat_amount`, `order_delivery_fee` on delivery, each `round2`. Line `price = round2(unit_price) − Σ mapped add-on prices` (`:730`).                                                                                                                                             |
| `_shared/posPaidFlag.ts:47-140`, `lazywait-sync/index.ts:241-250, 532-537`                    | `is_paid` only for `online` + `paid` with a paid `payment_records` row; `order_payments[0].amount = payment_amount = round2(orders.total)`.                                                                                                                                                                                                                  |

## Enumeration: customer app (`apps/mobile/src`)

| Where                                                               | What                                                                                                                                                                                                               |
| ------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| `utils/format.ts:49-56` (`computeUnitPrice`)                        | `(variant?.price ?? product.price) + Σ modifier.price`, `toFixed(2)`.                                                                                                                                              |
| `utils/format.ts:125-127` (`cartSubtotal`)                          | `Σ unitPrice × quantity`, `toFixed(2)`.                                                                                                                                                                            |
| `features/cart/repriceCart.ts:91`                                   | Re-prices lines with `computeUnitPrice`.                                                                                                                                                                           |
| `features/checkout/previewTotals.ts:152-271`                        | Preview of coupon, delivery fee, loyalty (in halalas, mirroring the server step for step), comp and total; minimum check on `subtotal`.                                                                             |
| `features/checkout/CheckoutScreen.tsx:381, 483-506`                 | Coupon discount from `validate_coupon`; preview from `computePreviewTotals`; earn from `preview_loyalty_points` (`services/api.ts:527-538`). Never sends an amount; never compares the session's `total` with the preview (F-X02-001). |
| `features/checkout/view/TotalsCard.tsx:77-84`, `features/orders/view/ReceiptBody.tsx:131-133` | Display stored or previewed figures, comp line included.                                                                                                                                                       |

## Enumeration: staff console (`src`)

| Where                                                                    | What                                                                                                                                                                                                                          |
| ------------------------------------------------------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `components/admin/ReportsPanel.tsx:96-218`                               | Over delivered orders only: gross `Σ total`, "discounts" `Σ max(0, subtotal + fee − total)`, fees, VAT `Σ vat_amount`, per day, branch, product (`Σ unit_price × qty`), coupon and delivery; every CSV cell `toFixed(2)`. |
| `lib/reports.ts:64-115`                                                  | `mapReportOrder`, `buildCouponUsage` (`Σ discount_amount` per code).                                                                                                                                                         |
| `components/admin/StatsPanel.tsx:84`, `view/stats/branchSales.ts:55-75`  | Average ticket `total_amount / total_orders`; per-branch sales from `admin_order_stats`.                                                                                                                                      |
| `components/admin/view/orders/OrderReceiptModal.tsx:85-88, 274-316`      | Line `price × qty`, subtotal, fee, coupon, loyalty, total, stored VAT (`getVATBreakdown` fallback only when `vatAmount` is missing, `utils/calculations.ts:34-44`). No comp line (F-X02-005).                                  |
| `lib/mappers.ts:256-266`                                                 | Order money columns to numbers; `comp_discount_amount` and `is_comped` not mapped.                                                                                                                                           |
| `components/ops/branch/ItemTile.tsx:137-138`, `VariantSheet.tsx:160`     | Price display only.                                                                                                                                                                                                           |
| `lib/moyasarAdminTest.ts:137`                                            | Admin sandbox amount display, minor to major.                                                                                                                                                                                  |
| `lib/campaigns.ts`                                                       | Dead (its own header, lines 13-19).                                                                                                                                                                                           |

## Worked orders

One cart on every path: 2 × a tiered product at its Large tier (24.45) with a
2.00 option, 1 × Spicy Fries 12.00 (set not to earn points), 3 × Cola 6.00.
Subtotal 82.90; earning lines 70.90. Seed branch 1 (fee 15.00, delivery
minimum 40.00), seed coupons `SEEDPCT15` (15 %) and `SEEDFIX10` (10.00),
loyalty on, 0.10 per point, minimum 100 points, 1 point per riyal, VAT 15 %.
Card paths ran `begin_checkout_session` as the customer, then
`begin_session_attempt(…, 'moyasar', 'test', 30)` and
`finalize_checkout_session(…, session.total, 'SAR')` as the service side.

Stored rows (`x02/worked.sql`, output verbatim, columns trimmed):

```
path                                 | pm     | ps      | subtotal | fee   | coupon | loy   | comp  | vat   | total | red | earn | vat_ok | pos_identity | lines_ok
P1 cash pickup coupon15 300pts       | cash   | pending | 82.90    |  0.00 | 12.44  | 30.00 |  0.00 |  5.28 | 40.46 | 300 | 34   | t      | t            | t
P2 card pickup coupon15 300pts       | online | paid    | 82.90    |  0.00 | 12.44  | 30.00 |  0.00 |  5.28 | 40.46 | 300 | 34   | t      | t            | t
P3 cash delivery SEEDFIX10 pts       | cash   | pending | 82.90    | 15.00 | 10.00  |  0.00 |  0.00 | 11.47 | 87.90 |   0 |  0   | t      | t            | t
P4 card delivery SEEDFIX10 400pts    | online | paid    | 82.90    | 15.00 | 10.00  | 40.00 |  0.00 |  6.25 | 47.90 | 400 | 28   | t      | t            | t
P4b cash delivery SEEDFIX10 400pts   | cash   | pending | 82.90    | 15.00 | 10.00  | 40.00 |  0.00 |  6.25 | 47.90 | 400 | 28   | t      | t            | t
P5 comp cash delivery                | cash   | paid    | 82.90    | 15.00 |  0.00  |  0.00 | 97.90 |  0.00 |  0.00 |   0 |  0   | t      | t            | t
P6 comp card pickup (zero total)     | online | paid    | 82.90    |  0.00 |  0.00  |  0.00 | 82.90 |  0.00 |  0.00 |   0 |  0   | t      | t            | t
```

P4 and P4b ran with `loyalty_pickup_only` off; every other row with it on.
`vat_ok` is `round(total − total / 1.15, 2) = vat_amount`; `pos_identity` is
`subtotal + fee − coupon − loyalty − comp = total`; `lines_ok` is
`Σ order_items.line_total = subtotal`.

Hand check of P1: coupon `round(82.90 × 0.15, 2) = round(12.435, 2) = 12.44`;
pre-loyalty 70.46; redeemed `least(300, 1000, floor(704.6)) = 300`, discount
30.00; total 40.46; VAT `40.46 − 35.1826 = 5.2774 → 5.28`; earn base
`70.90 − round(42.44 × 70.90 / 82.90, 2) = 70.90 − 36.30 = 34.60`, clamped to
40.46, `floor(34.60) = 34`. P4: pre-loyalty 87.90, 400 points = 40.00, total
47.90, VAT 6.25, earn base `70.90 − round(50.00 × 0.85525, 2) = 28.14 → 28`.
P5: comp 97.90 includes the delivery fee; VAT 0 (F-DBM-19-005). All match.

Card and cash agree on every figure and every line (P1 against P2, P4 against
P4b; the line rows were identical: `Large 26.45 × 2 = 52.90` with option
`2.00`, `12.00 × 1`, `6.00 × 3`). Card paid amount equals order total:
`P2 paid 40.46 = 40.46`, `P4 paid 47.90 = 47.90`.

Client preview on the same inputs (`x02/client.cjs`, output verbatim):

```
P1 cash pickup coupon15 300pts | 82.9 | 0 | 12.44 | 30 | 300 | 0 | 40.46
P3 cash delivery SEEDFIX10 pts | 82.9 | 15 | 10 | 0 | 0 | 0 | 87.9
P4 card delivery SEEDFIX10 400pts | 82.9 | 15 | 10 | 40 | 400 | 0 | 47.9
P5 comp delivery | 82.9 | 15 | 0 | 0 | 0 | 97.9 | 0
P6 comp pickup | 82.9 | 0 | 0 | 0 | 0 | 82.9 | 0
```

(subtotal, fee, coupon, loyalty, points, comp, total.) `computeUnitPrice` gave
26.45 for the Large tier with the option and 19.95 for the product with no tier;
`cartSubtotal` gave 82.90. Every figure equals the server's. The repository's
own parity suite (`supabase/tests/checkout_preview_parity_test.sql` with
`previewParity.test.ts`, 23 cases) covers points edges, coupons, delivery and
comp; it has no tier, no option and no item exclusion, which this run adds.

POS payload on the same stored rows (`x02/pos.cjs`, output verbatim):

```
P1 cash pickup ok=true sub=82.9 disc=42.44 tax=5.28 fee=0 total=40.46 is_paid=undefined pay_amount=- lines=80.90 identity=true
P2 card pickup ok=true sub=82.9 disc=42.44 tax=5.28 fee=0 total=40.46 is_paid=true pay_amount=40.46 lines=80.90 identity=true
P3 cash delivery ok=true sub=82.9 disc=10 tax=11.47 fee=15 total=87.9 is_paid=undefined pay_amount=- lines=80.90 identity=true
P4 card delivery ok=true sub=82.9 disc=50 tax=6.25 fee=15 total=47.9 is_paid=true pay_amount=47.9 lines=80.90 identity=true
P5 comp cash delivery ok=true sub=82.9 disc=97.9 tax=0 fee=15 total=0 is_paid=undefined pay_amount=- lines=80.90 identity=true
P6 comp card pickup ok=true sub=82.9 disc=82.9 tax=0 fee=0 total=0 is_paid=undefined pay_amount=- lines=80.90 identity=true
```

The POS header figures reconcile on every path (`subtotal + fee − discount =
total`), and on both card paths `payment_amount` equals what the customer paid.
The line sum is 80.90 against a subtotal of 82.90 when the add-on is counted
once per line: that is F-EFL-02-010 (add-on quantity always 1), not new. A
zero-total paid order (P6) is not flagged paid on the POS because no payment
record exists; its ticket reads Total 0.00 with the complimentary label, which
is the documented intent.

## Results that found no defect

- Cash and card compute identical figures for the same cart, on every
  combination tried (pickup, delivery, percentage and fixed coupon, redeem,
  earn with an excluded item, tier, option, comp).
- The customer app's preview equals the server on the same inputs, and its
  float handling is exact over the range tested.
- Minor-unit conversion is exact over the whole range orders can hold.
- The POS total, VAT, discount and delivery fee are the stored order figures,
  and `order_payments` carries the paid amount.
- VAT is the VAT contained in `total`, after every discount and including the
  delivery fee, on both paths and in the stored row; it is not recomputed by
  the POS payload or by the console (the console's `getVATBreakdown` runs only
  when the stored value is missing).
- Refund amount is the captured amount (`open_order_refund_record`).

## Findings

### F-X02-001 A card checkout reuses the old session for the same cart even when the order type, branch, address, coupon or points changed, so the customer pays and receives the old order

- Severity: high
- Aspect: money, client and server contracts, order lifecycle
- Where: supabase/migrations/20260826110000_checkout_zero_total_idempotency.sql:77-98 (`public.begin_checkout_session`, the idempotent lookup); apps/mobile/src/features/cart/cartOrderBody.ts:44-46 (`cartOrderSignature`, items only); apps/mobile/src/store/CartProvider.tsx:51-57 (key rotates only on that signature); apps/mobile/src/features/checkout/pendingSession.ts:63-65 (`cartChangedSince` compares the same key); apps/mobile/src/features/checkout/CheckoutScreen.tsx:823-833 and 868-888 (resumes the saved session, then begins with `idempotencyKey: cart.idempotencyKey`)
- Effective: yes (last definition of `begin_checkout_session`; the app code is the pinned tree)
- What is wrong: the server returns any `pending_payment` session inside its 30-minute window for the same customer and key, without comparing branch, order type, address, coupon, points or notes with the call in hand. The app's key stands only for the item list, so changing anything else keeps the key. Either the app's recovery resumes the saved session (`cartChangedSince` is false because the key did not change), or, once that session's attempts were closed, `checkout.begin` gets the old session back from the server. The customer is then invoiced the old total and the order is created from the old snapshot, while the checkout screen shows the new choices and the new total. The app never compares `session.total` with its preview.
- Evidence: on the clone as one customer with key `K`: `begin_checkout_session(branch 1, 'pickup', cart, no address, no coupon, 0 points, K)` returned `3c08c22f | pickup | branch 1 | 82.90 | 0.00 | 0.00`. The same call with `'delivery'`, an address and `SEEDFIX10` returned `second | 3c08c22f | pickup | branch 1 | 82.90 | 0.00 | 0.00 |` (no address, no fee, no discount). With branch 2, pickup and 300 points it returned `third | 3c08c22f | pickup | branch 1 | 82.90 | 0.00`. `select count(*) from checkout_sessions where idempotency_key = K` gave 1. In the app, `cartOrderSignature(items)` is `JSON.stringify(cartOrderItems(items))` (cartOrderBody.ts:44-45) and the key is rotated only in `useEffect(() => setIdempotencyKey(uuidv4()), [orderSignature])` (CartProvider.tsx:55-57); `grep -n "\.total\b"` over `features/checkout/*.tsx` finds only `TotalsCard.tsx:84`, the preview total (known positive: the same grep finds it).
- How to reproduce or confirm: on a clone, as a customer, call `begin_checkout_session` twice with the same `p_idempotency_key` and different `p_order_type`, `p_branch_id`, `p_coupon_code` or `p_loyalty_points`; compare the returned rows. In the app: start a card payment for a pickup order, close the payment page, switch to delivery (or apply a coupon, or turn points on), and pay; the hosted page shows the old amount and the receipt shows a pickup order.
- Impact: a customer who changes how or where they want the order within 30 minutes of opening a card payment is charged for, and the kitchen receives, the order they first started: a delivery customer gets a pickup ticket at the first branch, a coupon or points the screen showed are not applied, and the charge is higher than the figure on screen. Reachable once card payments are on (`online_payment_enabled`, off according to docs/PAYMENTS.md; live value not read).
- Confidence: confirmed for the server (executed); likely for the app flow (read, not run on a device). The "cart changed" fix of 2026-11-18 (`abandonSession`, payment-verify/index.ts:147-171) covers only an item change, because it keys on the same signature.
- Suggested fix: reuse a session only when its inputs match (store a fingerprint of branch, type, address, coupon, points, notes and items, and refuse or replace on mismatch), and make the app's key, or a second checkout key, cover every input it sends; have the app compare the returned `total` with its preview before opening payment.
- Live step implied: a migration apply and an EAS build (both owner actions under §5).

### F-X02-002 The card path does not reserve a coupon's limited uses, so every open session that validated the code is honoured at payment and the count passes the limit unreported

- Severity: medium
- Aspect: money, concurrency, parity between paths
- Where: supabase/migrations/20260921120000_loyalty_earn_snapshot_path.sql:189-193 (`public.insert_order_from_snapshot`, `set usage_count = usage_count + 1 where code = …` with no limit test); compare supabase/migrations/20260924120000_place_order_variant_availability.sql:617-623 (`public.place_order`, `and (usage_limit is null or usage_count < usage_limit)` then `raise 'Coupon usage limit reached'`); the limit is otherwise read only by `validate_coupon` at session start (20260920120000_promo_disclosure_hardening.sql:55, unlocked read)
- Effective: yes (both are the last definitions; the dumped effective body of `insert_order_from_snapshot` contains no `usage_limit`)
- What is wrong: the cash path refuses the use that would exceed `usage_limit`. The card path checks the limit only when the session is created, reserves nothing, then increments unconditionally when the payment is finalized. Not raising after a captured payment is deliberate (:187-188, "never raise on the coupon (the discount was validated and the customer already paid); over-limit redemptions surface in reporting instead"), but with no reservation the overshoot is bounded only by how many sessions were opened while one use remained, and the promised reporting does not exist: on the clone only `place_order` and `validate_coupon` mention `usage_limit`, no alert or watchdog rule reads it, and the console shows it only as the `used / limit` count in the coupon list (`src/components/admin/CouponsPanel.tsx:514`).
- Evidence: coupon `X02ONCE`, fixed 5.00, `usage_limit 1`, `usage_count 0`. Two customers each called `begin_checkout_session` with it (`sessions | 5.00 | 5.00`), each opened an attempt, each was finalized: `o1 | 77.90 | 5.00 | X02ONCE`, `o2 | 77.90 | 5.00 | X02ONCE`; then `X02ONCE | 1 | 2` (limit 1, used 2). `select proname from pg_proc … where prosrc ~* 'usage_limit'` returns `place_order` and `validate_coupon` only. A cash order with the same code afterwards: `NOTICE: cash refused: Coupon rejected: Coupon usage limit reached`. Test search: `grep -rln usage_limit supabase/tests/` finds `order_cancellation_integrity_test.sql` and `promo_disclosure_test.sql` (known positives); neither calls `begin_checkout_session`, `finalize_checkout_session` or `insert_order_from_snapshot`.
- How to reproduce or confirm: on a clone, the sequence above inside one transaction (script `x02/limits.sql` in the scratchpad).
- Impact: a limited-use code ("first 100 orders") can be used beyond its limit by card customers, including by one customer opening several checkouts, because the card path has no open-order limit either (PG-17). The loss is the coupon value per extra use. Reachable once card payments are on; a coupon without a limit is unaffected, which is the shape of the one live coupon the parity suite describes (`checkout_preview_parity_test.sql:28-30`).
- Confidence: confirmed (executed locally).
- Suggested fix: reserve the use when the card attempt opens (release it on expiry or failure), so the post-payment increment can stay non-raising without overshooting; and either build the over-limit report the comment promises or correct the comment.
- Live step implied: a migration apply (money path, §5).

### F-X02-003 A card order refunded because it never reached the kitchen keeps the customer's spent points and its coupon use, and stays "paid"

- Severity: medium
- Aspect: money, order lifecycle, refunds
- Where: supabase/migrations/20261016120000_refund_retry_backoff.sql:356 (`public.finalize_order_refund`, which writes `orders.refund_state` only); supabase/migrations/20261018120000_refund_cancelled_paid_orders.sql:193 and :235 (`set_order_refund_enrollment`, `open_order_refund_record`); the only reversal is in the cancel branch of `public.admin_set_order_status` (20260918120000_loyalty_earn_on_settlement.sql:601)
- Effective: yes
- What is wrong: the automatic refund (a paid card order that the POS never accepted after three resends) returns the card amount and changes nothing else. The order is not cancelled, so the points it redeemed are not restored, its coupon use is not given back, and `payment_status` stays `paid`. Only an administrator cancelling the order afterwards restores them. This is the documented gap PG-15 (docs/readiness/20261113-card-payments-gaps.md:145, "Points spent on an order that is refunded automatically are not given back"); this audit confirms it is still true at the pinned commit and adds the coupon and payment-status halves, which PG-15 does not mention.
- Evidence: on the clone, customer balance 1000, card pickup order with `X02ONCE` and 300 points: `after pay | 700 | 1 | 47.90 | 300 | 40` (balance, coupon uses, total, redeemed, pending earn). After the POS gives up (`lazywait_sync_state 'dead_letter'`, `pos_customer_retry_count 3`): `enrolled | received | pending | 47.90`. After the refund completes: `refunded | received | paid | refunded | 700 | 1` (status, payment_status, refund_state, balance, coupon uses). `finalize_order_refund`'s order update is `set refund_state = …, refund_failure_code = …, updated_at = now()` and nothing else. `payment_status` has only `{pending,paid}` (`enum_range(null::payment_status)`).
- How to reproduce or confirm: script `x02/refund.sql` in the scratchpad, on a clone; read `profiles.loyalty_points`, `coupons.usage_count` and the order row after the refund.
- Impact: a customer whose card order failed and was refunded loses the points used on it (300 points, 30.00 SAR of value, in the run) and, for a limited coupon, the use. Finance reading `payment_status` sees a paid order. Requires card payments and the refund job, both off today per docs/GO_LIVE_READINESS.md G2 (not verified live). Workaround: an administrator cancels the refunded order, which restores both and does not refund twice (the cancel trigger enrols only when `refund_state = 'none'`).
- Confidence: confirmed (executed locally; the refund worker's terminal writes were made directly, as `finalize_order_refund` makes them).
- Suggested fix: when a refund succeeds, run the same reversal as a cancellation (restore redemption from the ledger, return the coupon use) or cancel the order as part of the refund; record the refund on the payment side as well.
- Live step implied: a migration apply and an owner decision on PG-15.

### F-X02-004 The sales reports and their CSV exports cannot tell a refunded order from a settled one, so returned money is reported as sales and VAT

- Severity: medium
- Aspect: money (reporting), client and server contracts
- Where: supabase/migrations/20260806130000_admin_ranged_orders_and_stats.sql:61 (`public.admin_list_orders_for_range`: the projection carries no `refund_state` and no `payment_status`); src/lib/reports.ts:64-93 (`mapReportOrder`, no refund field); src/components/admin/ReportsPanel.tsx:90-98 (every figure over `status === 'delivered'`) and :199-218 (the six CSV exports, including "Net Sales (SAR)" and "VAT Amount (SAR)")
- Effective: yes
- What is wrong: the report feed is the only input to the console's sales, VAT and CSV figures, and it does not carry the one column that says money went back. A refunded order that is later marked Delivered is counted in gross sales, net sales, average ticket, the VAT column and every export. The mechanism that lets a refunded order reach Delivered (and credit its points) was found independently by X03 and is recorded there as F-X03-003, which also covers `admin_order_stats`; this record is the report-and-export half, which F-X03-003 does not name.
- Evidence: continuing the F-X02-003 run, as an administrator (role admin, AAL2 claim): `admin_set_order_status` to preparing, ready and delivered all succeeded, leaving `delivered | paid | refunded` and the ledger `earn 40 → 740`. The report feed for that order: `report | delivered | 47.90 | f | f` (status, total, has `refund_state`, has `payment_status`). The function's own comment says the row ceiling exists so that nobody will "file a VAT return computed from a truncated set" (admin_list_orders_for_range body, effective definition), so these figures are intended for exactly that use. Test search: `grep -rln refund_state supabase/tests/*.sql | xargs grep -ln "'delivered'"` finds `cancelled_order_followups_test.sql` and `cancelled_orders_guard_test.sql` (known positives); neither reads a report over a refunded order.
- How to reproduce or confirm: script `x02/refund.sql` in the scratchpad, on a clone; then open Reports in the console over the same range.
- Impact: the period's sales and output VAT are overstated by every refunded order that staff advanced to Delivered (for example after fulfilling it by hand when the POS send failed, the situation F-DBM-21-004 describes), with no way to see it in the export. Requires card payments and the refund job, both off according to the repository's documents.
- Confidence: confirmed (executed locally).
- Suggested fix: add `refund_state` (and `payment_status`) to the report projection and either exclude refunded orders or report refunds as their own negative column; fix the transition itself under F-X03-003.
- Live step implied: a migration apply and a console merge (which deploys the web build, CLAUDE.md §13).

### F-X02-005 The console cannot show a comp: its feeds omit the comp fields, so a comped order's receipt does not add up and reports book the comp as a discount

- Severity: low
- Aspect: money (display and reporting), client and server contracts
- Where: supabase/migrations/20261006120000_rls_initplan_live_board_order_year.sql:240 (`public.admin_list_orders_with_items`) and supabase/migrations/20260806130000_admin_ranged_orders_and_stats.sql:61 (`public.admin_list_orders_for_range`), neither returning `comp_discount_amount` or `is_comped`; src/lib/mappers.ts:256-266 (not mapped); src/components/admin/view/orders/OrderReceiptModal.tsx:283-309 (subtotal, fee, coupon, loyalty, total, no comp row); src/components/admin/ReportsPanel.tsx:97, 108, 125 (`discount = max(0, subtotal + fee − total)`)
- Effective: yes
- What is wrong: for a comped delivery order the console receipt reads subtotal 82.90, delivery +15.00 and total 0.00 with no line explaining the difference; the customer app shows a "Complimentary" line for the same order (apps/mobile/src/features/orders/view/ReceiptBody.tsx:131-133). The reports derive "Discounts" as the gap between gross and total, so comps (staff, family, investors) are summed into the same column as coupons and points, and the coupon report cannot reconcile with it.
- Evidence: on the clone, a comped customer's cash delivery order, read as an administrator: `live feed | 82.90 | 15.00 | 0.00 | 0.00 | 0.00 | f | f` (subtotal, fee, coupon, loyalty, total, has `comp_discount_amount`, has `is_comped`) and `report feed | f | f`. `grep -rn "is_comped\|comp_discount\|isComped\|compDiscount" src` finds one comment (`src/lib/opsApi.ts:257`) and nothing that reads the fields; the same grep over `apps/mobile/src` finds the mapper and the receipt (known positives).
- How to reproduce or confirm: script `x02/comp_console.sql` in the scratchpad; open a comped order in the console.
- Impact: an operator cannot tell a comped order from a pricing error on the receipt, and finance cannot separate comps from discounts in the sales and CSV exports. No money moves.
- Confidence: confirmed (executed locally and read).
- Suggested fix: return and map the comp fields, show a comp row on the receipt, and report comps as their own column.
- Live step implied: a migration apply and a console merge.

## What could not be verified

- The live value of `app_settings.online_payment_enabled`, `loyalty_pickup_only`
  and the refund job's schedule (no live read in this phase). Severities of
  F-X02-001 to F-X02-004 assume card payments are off today, as the
  repository's documents say.
- The customer app's checkout flow on a device: the client half of F-X02-001 is
  established by reading `CheckoutScreen.tsx`, `CartProvider.tsx` and
  `pendingSession.ts`, and by running the server half, not by driving the app.
- Whether Moyasar's hosted page shows the invoice amount prominently enough for
  a customer to notice the stale total in F-X02-001 (external page, not
  exercised).
- How Lazywait counts an add-on's quantity, which decides whether the POS line
  sum equals the subtotal (F-EFL-02-010, unknown since Phase 1).
- Whether staff in practice mark a refunded order Delivered (F-X02-004 and
  F-X03-003 are reachable by the code; frequency unknown).
- Concurrency: the coupon and loyalty races were reproduced by sequential calls
  inside one transaction, which is the interleaving that matters; true parallel
  sessions were not run.
