# X03 Payments and refunds

Cross-cutting audit X03 of PLAN.md §6, at the pinned commit `fe53628`
(working copy at `88a1dd0`, which adds only the plan and the Phase 1 records). Written 2026-11-19.

## Method

- Read PLAN.md §1-§3, §6 and §7.1. Read every Phase 1 record that touches payments or refunds
  (`results/findings/EFP-01..08.md`, `DBM-01`, `DBM-04`, `DBM-10`, `DBM-17`, `DBM-20`, `DBM-32`,
  `DBM-36`, `DBM-38`, `DBM-39`, `EFA-01`) and used them as input. A defect Phase 1 already
  recorded is cited by its ID and is not re-reported.
- Effective schema: a disposable clone of `sma_chain_template` (`createdb -T sma_chain_template x03_1`).
  Every function body below was read with `pg_get_functiondef`, every grant with
  `has_function_privilege`, every index from `pg_indexes`, every foreign key from `pg_constraint`,
  every trigger from `pg_trigger`, every policy from `pg_policies`. Nothing was read from any live
  system.
- Enumeration of "paid": every `public` function whose body contains the literal `'paid'`
  (`prosrc ~ '''paid'''`), then each line printed; plus every Edge Function line that writes
  `payment_records`, `orders` or `checkout_sessions` (`grep -rn "from('orders')"`,
  `grep -rn "status: 'paid'"` over `supabase/functions`, test files and fixtures excluded).
- Enumeration of "money goes back": every function whose name or body mentions `refund`, the two
  refund triggers, the refund worker `payment-refund`, and every runbook instruction to refund by
  hand (`grep -n -i "by hand" docs/PAYMENTS.md docs/OWNER_ACTIONS.md`).
- Races: on the database, two `psql` sessions on a second clone (`x03_2`, dropped afterwards), the
  first holding its transaction open with `pg_sleep(3)`, the second started one second later. In
  TypeScript, the repository's own fakes (`supabase/functions/_shared/__fixtures__/paymentRuntime.ts`)
  driven by a Vitest file in a scratch copy of the tree (`diff -rq` against the tree: the copy
  differs only by the added test file).
- Scenario probes: single-transaction scripts on `x03_1`, each ending in `rollback`, acting as
  `authenticated` (customer, or admin with `request.jwt.claims` carrying `aal: aal2`) and as
  `service_role`, the way `supabase/tests/*.sql` impersonate them.
- Every grep that returned nothing was first shown to return a known positive (stated beside it).

## Inputs: Phase 1 findings this audit builds on

| ID | What it established | How X03 uses it |
| --- | --- | --- |
| F-EFP-05-001 | The test-checkout switch admits every customer while on | Row T1 of the hazard table |
| F-EFP-07-001 | Two concurrent payment-initiate calls open two invoices | Race R-DB1 shape; hazard D1 |
| F-DBM-17-001 | An over-long item note is refused only after capture | Second instance of the class in F-X03-001 |
| F-DBM-04-001 | Erasure deletes paid payment records of card orders | Gap PG-06; hazard C3 |
| F-EFP-04-001 | A failed finalize or confirm on a genuine payment is acknowledged and never retried | Why F-X03-001 is permanent |
| F-EFP-04-002, F-EFP-04-005 | Refund reconcile weaknesses | Hazard R1 |
| F-EFP-04-006, F-EFP-08-005 | Mismatch closes an attempt whose invoice stays payable | Hazard D2 |
| F-DBM-01-002, F-DBM-04-005, F-DBM-32-009 | Provider-ref ownership on confirm and finalize | Hazard D3 |
| F-DBM-10-002, F-DBM-36-001, F-DBM-38-001, F-DBM-38-003 | Refund retry, exit and visibility | Hazards R2, R3 |
| F-DBM-04-003, F-DBM-32-001 | Session expiry versus a payment still capturable | Hazard C2 |
| F-DBM-18-001, F-DBM-27-001 | Loyalty on paid snapshot orders | Context for F-X03-003 |
| F-DBM-20-005 | Admin Retry did not refuse a cancelled order (superseded) | Context for F-X03-002 |

## Enumeration 1: every route by which an order becomes "paid"

`orders.payment_status` has no client write path: `authenticated` and `anon` hold no INSERT or
UPDATE on `orders`, `payment_records`, `order_refunds` or `checkout_sessions` (only SELECT,
`information_schema.table_privileges`), and the `orders_admin_update` policy has no grant behind it
(F-DBM-01-009). No Edge Function writes `payment_status` or `status: 'paid'`: the grep over
`supabase/functions` for `status: 'paid'|payment_status: 'paid'` returns only reads in
`payment-verify/index.ts` (lines 67, 110, 281, 291, 300, 351, 372), and the only `from('orders')`
writes are `lazywait-webhook/index.ts:85` (`lazywait_status`) and `lazywait-sync/index.ts:576`
(sync fields). The same grep finds the known positive `status: 'failed'` at `payment-verify/index.ts:220`.
So every route to "paid" is one of these database functions:

| # | Route | Function that writes `paid` | Reached from | Guard on the money | Verdict |
| --- | --- | --- | --- | --- | --- |
| P1 | Session-first card payment (the only flow the app uses) | `finalize_checkout_session` → `insert_order_from_snapshot(..., 'online', 'paid', null, provider)` | `validateAndConfirmMoyasarPayment` (`_shared/moyasarVerify.ts:392`), called by `payment-webhook/index.ts:201`, `payment-verify` (customer verify, `:277`, `:347`, `:366`) and `payment-test-config` `verify_order` (`:201`) | TS: invoice id, amount in minor units, currency, live flag (`moyasar.ts:941-967`); attempt mode `live` unless the test switch (`moyasarVerify.ts:341-353`). SQL: amount rounded to 2 dp equals session total; session `pending_payment` or `expired`. SQL does not check currency or mode (F-X03-004) | Safe against replay and concurrency (R-DB1, R-TS1). Fails after capture when the snapshot references a deleted product (F-X03-001) or an over-long note (F-DBM-17-001) |
| P2 | Legacy order-first card payment | `confirm_order_payment` (`update orders set payment_status = 'paid'`) | Same three callers, order branch (`moyasarVerify.ts:472`) | TS as P1; SQL: exact `p_amount is distinct from v_order.total`, order row lock, `order_already_paid_by_another_payment` | New order-first orders cannot be created: `place_customer_order` refuses `online` (body line 15) and `place_order` is `service_role` only. A capture on an order cancelled after its attempt opened is marked paid and enrolled for refund (probe P-3 below) |
| P3 | Zero-total checkout (points or comp cover everything) | `begin_checkout_session` → `insert_order_from_snapshot(..., 'online', 'paid', key, null)` | Customer RPC, `authenticated` | Total `<= 0`; refused while `online_payment_enabled` is false | No money moves. PG-30 covers its refund promise |
| P4 | Comped customer, cash path | `place_order` (`(case when v_is_comp then 'paid' else 'pending' end)`) | `place_customer_order` (customer) | Comp membership | No money moves; no payment record, so cancellation enrols no refund (trigger needs a paid `payment_records` row) |
| P5 | Testing-phase switch `PAYMENT_ALLOW_TEST_CHECKOUT` | P1 or P2 with a `test` attempt | Same callers | `allowTestModeCheckout()` | A test-card payment makes a real order paid, sent to the kitchen with `is_paid` (F-EFP-05-001) |
| P6 | `payment-return`, `payment-admin-test-return` | none | Browser redirect | Nothing in the URL is trusted | No write; grep for `rpc(` or `.update`/`.insert` in both files finds none |
| P7 | Admin test invoice (`payment-test-config` `test_checkout`) | none | Admin at AAL2 | No `payment_records` row, so the webhook lookup falls through to `unknown payment` (`payment-webhook/index.ts:174-181`) | Cannot pay an order |
| P8 | `admin_set_order_status` | none (reads `payment_status`, writes `status` and loyalty) | Admin at AAL2 | `is_admin()` | Does not change payment state; does not consult `refund_state` (F-X03-003) |

## Enumeration 2: every route by which money goes back

| # | Route | Mechanism | Trigger condition (effective SQL) | Notes |
| --- | --- | --- | --- | --- |
| M1 | Automatic refund, POS never reached | `set_order_refund_enrollment` (BEFORE trigger) sets `refund_state='pending'`; `open_order_refund_record` (AFTER trigger) inserts `order_refunds` | `order_refund_due`: paid, total > 0, no POS ref, no create marker, `dead_letter`/`blocked`, `pos_customer_retry_count >= 3` | Worker `payment-refund`, cron `payment-refund-worker` every 5 minutes (`active = t` in the chain) |
| M2 | Automatic refund, paid card order cancelled | Same triggers, second branch | UPDATE to `cancelled` and `paid`, online, total > 0, `refund_state = 'none'`, a `paid` `payment_records` row | Only in `20261018120000_refund_cancelled_paid_orders`, **not applied in Production** (`docs/MIGRATIONS.md` ledger row 123). Probe P-3: a capture confirmed onto an already-cancelled order is enrolled with reason `order_cancelled` |
| M3 | Worker | `claim_order_refund` (FOR UPDATE SKIP LOCKED, back-off), Moyasar `POST /payments/:id/refund`, `finalize_order_refund` (cap 10 attempts), `expire_stale_order_refund_claims` (lease 30 minutes, to `failed`) | Claimed rows only | Reconcile before re-POST only when `attempt_count > 1` (`payment-refund/index.ts:232`) |
| M4 | Hand refund in Moyasar's dashboard | Staff action; nothing records it (PG-14) | Duplicate payment R15, mismatch R16, finalize/confirm failure R17, unknown payment, cancelled paid order before M2 is applied, test payments | `docs/PAYMENTS.md` §6 and §10, `docs/OWNER_ACTIONS.md` §47.18 |
| M5 | Moyasar `payment_refunded` webhook | Accepted type (`moyasar.ts:692-707`), but `touch` never updates a `paid` row (`moyasarVerify.ts:322-326`) | Any | No state change on a confirmed payment (PG-14) |
| M6 | Invoice cancel on abandon | `payment-verify` action `abandon` cancels unpaid invoices only (`abandonInvoiceVerdict`) | Cart changed since the session was saved | Money never moved |
| M7 | Points only | `admin_set_order_status` cancel branch restores redeemed points | Admin cancel | No card refund before M2 |

No path writes `payment_records.status = 'refunded'`: the CHECK allows it, but `prosrc ~ '''refunded'''`
over all functions lists only readers (`order_integrity_watchdog`, `enforce_refund_state_transition`,
`customer_order_state`, `finalize_order_refund` (writes `orders.refund_state`), `payments_needing_attention_internal`,
`request_customer_pos_resend`), and the TypeScript grep finds only status mapping. After any refund,
`orders.payment_status` and the payment row both still read `paid`; only `orders.refund_state`
carries the refund. That single fact is behind F-X03-002 and F-X03-003.

## Enumeration 3: every payment and refund object

Functions (definer or invoker, and who can execute, from `has_function_privilege`):

| Function | Kind | Executable by |
| --- | --- | --- |
| `begin_checkout_session(8 args)` | definer | authenticated, service_role |
| `begin_payment_attempt(4)` | definer | service_role |
| `begin_session_attempt(4)` | definer | service_role |
| `confirm_order_payment(5)` | definer | service_role |
| `finalize_checkout_session(8)` | definer | service_role |
| `insert_order_from_snapshot(6)` | definer | service_role |
| `place_customer_order(9)` | definer | authenticated, service_role |
| `place_order(9)` | definer | service_role |
| `claim_order_refund(2)` | definer | service_role |
| `finalize_order_refund(6)` | definer | service_role |
| `expire_stale_order_refund_claims(1)` | definer | service_role |
| `invoke_payment_refund_processor()` | definer | service_role |
| `open_order_refund_record()` (trigger) | definer | service_role |
| `set_order_refund_enrollment()` (trigger) | invoker | service_role |
| `enforce_refund_state_transition()` (trigger) | invoker | anon, authenticated, service_role |
| `order_refund_due(8)` | invoker, immutable | authenticated, service_role |
| `refund_retry_delay(1)` | invoker | service_role |
| `list_failed_order_refunds(1)` | definer | authenticated, service_role |
| `list_payments_needing_attention(1)` | definer | authenticated, service_role |
| `payments_needing_attention_internal(1)` | definer | service_role |
| `set_payment_settings(4)` | definer | authenticated, service_role |
| `stamp_payment_record_ts()` (trigger) | invoker | service_role |
| `guard_address_delete_live_checkout()` (trigger) | invoker | anon, authenticated, service_role |
| `admin_set_order_status(2)` | definer | authenticated, service_role |
| `requeue_lazywait_order(1)` | definer | authenticated, service_role |
| `request_customer_pos_resend(1)` | definer | authenticated, service_role |

Readers of payment state found by `prosrc ~* 'payment_status|payment_records|order_refunds|refund_state|checkout_sessions'`, in addition
to the above: `admin_list_orders`, `admin_list_orders_with_items`, `anonymize_account_data`,
`customer_manual_pos_resend_eligibility`, `customer_order_state`, `customer_pos_resend_eligibility`,
`enforce_account_deletion_lock`, `export_my_data`, `operations_health_snapshot_internal`,
`order_integrity_watchdog`, `set_lazywait_initial_sync`.

Triggers on the payment tables: on `orders`, `aa_normalize_known_pos_failure_for_manual_resend`,
`audit_order_status_change`, `emit_orders_change_event`, `enforce_customer_manual_resend_limit`,
`enforce_deletion_lock_orders`, `enforce_orders_refund_transition`, `open_orders_refund_record`,
`set_orders_lazywait_initial_sync`, `set_orders_number`, `set_orders_refund_enrollment`,
`set_orders_updated_at`, `set_pos_sync_deadline`, `trg_orders_note_length`; on `checkout_sessions`,
`enforce_deletion_lock_checkout_sessions`, `set_checkout_sessions_updated_at`,
`trg_checkout_sessions_note_length`; on `payment_records`, `set_payment_records_updated_at`,
`stamp_payment_record_ts`; on `order_refunds`, `set_order_refunds_updated_at`.

Uniqueness that the idempotency arguments rest on (`pg_indexes`): `payment_records_provider_ref_idx`
(provider, provider_ref) where not null; `payment_records_one_active_idx` (order_id, provider) where
`initiated`; `payment_records_one_active_session_idx` (checkout_session_id, provider) where `initiated`;
`checkout_sessions_idem_idx` (customer_id, idempotency_key) where `pending_payment`;
`orders_idempotency_idx` (customer_id, idempotency_key); `order_refunds_idem_uq` (idempotency_key);
`order_refunds_one_active_uq` (order_id) where `pending`, `processing` or `succeeded`.

Foreign keys that decide what survives (`confdeltype`): `payment_records.order_id` → orders CASCADE;
`payment_records.checkout_session_id` → sessions CASCADE; `checkout_sessions.customer_id` → profiles
CASCADE; `order_refunds.order_id` → orders CASCADE; `order_refunds.payment_record_id` → SET NULL;
`order_items.product_id` → products SET NULL; `order_items.variant_id` → variants SET NULL;
`order_item_modifiers.modifier_id` → modifiers SET NULL; `product_variants.product_id` → products CASCADE;
`checkout_sessions.branch_id` → NO ACTION; `checkout_sessions.address_id` → SET NULL (guarded by
`trg_addresses_guard_live_checkout`).

Edge Functions and their payment actions:

| Function | Actions that touch money or payment state |
| --- | --- |
| `payment-initiate` | session path (`begin_session_attempt`, invoice create, reconcile by reference), order path (`begin_payment_attempt`), below-minimum retire of a session |
| `payment-verify` | customer verify (session or order), `abandon` (cancels unpaid invoices), older-invoice probe |
| `payment-webhook` | `webhook_verification` record; payment events re-fetched and confirmed; token mismatch logged |
| `payment-return` | none (redirect page) |
| `payment-admin-test-return` | none (redirect page) |
| `payment-test-config` | `status`, `test_connection`, `verify_order` (can confirm a real order), `test_checkout`, `test_checkout_result` |
| `payment-refund` | claim, reconcile, POST refund, finalize; triggered by `invoke_payment_refund_processor` |
| `lazywait-sync` | sends `is_paid` and an `order_payments` line for a paid online order with a paid row (`posPaidFlag.ts:47-55`) |

## Enumeration 4: hazards, decided

| # | Hazard | Decision | Evidence |
| --- | --- | --- | --- |
| D1 | Double charge: two invoices payable for one session | Exists, recorded and refundable by hand | F-EFP-07-001; second payment becomes a `duplicate_payment` row (R-DB1); R15 |
| D2 | Double charge after a binding mismatch reopens checkout | Exists | F-EFP-04-006, F-EFP-08-005 |
| D3 | Second payment overwrites or steals another row | Covered by Phase 1 | F-DBM-01-002, F-DBM-04-005, F-DBM-32-009 |
| D4 | Two concurrent confirmations of one order | Safe | R-DB2: one `paid`, the other `order_already_paid_by_another_payment` |
| D5 | Webhook plus verify racing on one session | Safe | R-DB1, R-TS1 |
| C1 | Captured payment with no order | Exists; new cause found | F-X03-001 (deleted product), F-DBM-17-001 (note), F-EFP-04-001 (never retried), R17 alert |
| C2 | Capture after the session or attempt expired | Allowed on purpose (`finalize_checkout_session` accepts `expired`) | Function body lines 19-25 |
| C3 | Captured payment whose records are erased | Exists | F-DBM-04-001, F-DBM-04-003 |
| N1 | Confirmed (sent to kitchen) order that is not paid | Not found for card orders | `set_lazywait_initial_sync` parks unpaid online orders at `awaiting_payment`; F-DBM-02-006 for a NULL method |
| N2 | Paid order sent to the kitchen after its money went back | Exists | F-X03-002 |
| R1 | Double refund by the worker | Not found under concurrency (R-DB3, R-TS2); reconcile weaknesses in Phase 1 | F-EFP-04-002, F-EFP-04-005 |
| R2 | Refund stuck or never retried | Covered by Phase 1 | F-DBM-10-002, F-DBM-36-001, F-DBM-38-001, F-DBM-38-003 |
| R3 | Automatic refund on top of a hand refund | Expected refused by Moyasar (not tested); documented in `docs/PAYMENTS.md:718-729` | Worker posts without reconcile on attempt 1 (`payment-refund/index.ts:232`) |
| T1 | Test mode leaking into live | Exists while the switch is on | F-EFP-05-001; SQL itself accepts a `test` attempt (F-X03-004) |
| A1 | Amount or currency mismatch | TypeScript compares both; SQL compares amount only | F-X03-004 |
| W1 | Webhook signature and replay | No signature (Moyasar sends a bearer token in the body); replay of a genuine event only repeats an idempotent re-fetch | `payment-webhook/index.ts:85-122`; F-EFP-08-004, F-EFP-08-005 |
| L1 | Loyalty and reports after a refund | Wrong | F-X03-003 |

## Races executed

- **R-DB1, two finalizations, one session, two payments.** Committed setup on `x03_2`: a session
  (total 32.00), attempt A stamped `pay_A` and marked failed (the F-EFP-07-001 orphan), attempt B
  `initiated` and stamped `pay_B`. Session 1 ran `finalize_checkout_session(s, 'moyasar', 'pay_A', 32.00, ...)`
  then `pg_sleep(3)`; session 2 started one second later with `pay_B`. Output: `A|t|paid`, then
  `B|t|paid|2026-11-19 21:14:57.70...` (B blocked about two seconds on the session row lock and
  returned the existing order). Afterwards `orders` for the customer: 1; `pay_A|paid|t`,
  `pay_B|initiated|f`; session `consumed`. The TypeScript read-back then records `pay_B` as a
  duplicate (`moyasarVerify.ts:422-431`). Note: the row picker set the *failed* attempt A to paid
  because it carries the payment id, which is correct for a genuine payment.
- **R-DB2, two order-first confirmations.** `confirm_order_payment` with `pay_cA` (held 3 s) and
  `pay_cB`: `cA|paid`; `ERROR: order_already_paid_by_another_payment`; one row, `pay_cA|paid`.
- **R-DB3, two refund claims.** One `pending` refund; `claim_order_refund('tok_1')` held 3 s, then
  `claim_order_refund('tok_2')`: `T1|t|1`, `T2 rows|0`; afterwards `processing|tok_1|1`.
- **R-TS1 and R-TS2, the repository fakes.** `npx vitest run` in the scratch copy:
  `R1 {"w":{"status":"paid",...},"v1":{"status":"paid",...},"v2":{"status":"paid",...},"orders":1,"paid":1,"dup":0}`
  and `R2 {"a":{...,"processed":1,...},"b":{"status":"ok","processed":0,...},"refundStatus":"succeeded","attempts":1,"refundedMinor":6400,"claims":1}`;
  `Tests 2 passed (2)`. These prove only the handlers' sequencing against the fakes, whose
  divergences from SQL are F-EFP-01-001 to F-EFP-01-005; R-DB1 to R-DB3 are the evidence that counts.

Scenario probes (all rolled back): P-2 product deleted mid-checkout (F-X03-001); P-3 order-first
order cancelled by an admin while its attempt was open, then confirmed: `cancelled|paid|pending|pending`
and refund row `pending|32.00|order_cancelled`; P-5, P-7, P-8 admin Retry around a refund
(F-X03-002); P-6 refund then Delivered (F-X03-003); P-cur currency and mode (F-X03-004).

## Gap by gap: `docs/readiness/20261113-card-payments-gaps.md`

"Claimed" is the row's own status as written at the pinned commit. "Code" is what the effective
schema and the tree do. Live state is not readable here and is marked unknown.

| Gap | Claimed status | What the code does at `fe53628` | Agrees? |
| --- | --- | --- | --- |
| PG-01 | Partly fixed; back-off, cap 10, R14 and R18 live; refund cron inactive | `finalize_order_refund` has `c_max_attempts constant integer := 10` and `refund_retry_delay`; watchdog body contains `REFUND_FAILED` and `REFUND_STUCK`. Cron `payment-refund-worker` is `active = t` in the chain, and `docs/PAYMENTS.md` §6 says it was switched on 2026-11-19 | Code yes; the row's "cron inactive" is stale against PAYMENTS.md |
| PG-02 | Partly fixed: R15, R16, R17 | Watchdog contains `DUPLICATE_PAYMENT`, `VERIFICATION_MISMATCH`, `finalize_failed`, `confirm_failed` | Yes; exits missing (F-DBM-36-001) |
| PG-03 | Server half live | `claim_lazywait_sync_batch/_one` and `request_customer_pos_resend` mention `cancelled`; `requeue_lazywait_order` refuses `status = 'cancelled'` (body line 20) | Yes for cancelled; the same paths ignore `refund_state` (F-X03-002) |
| PG-04 | Open | `payment-verify` action `abandon` exists, but the app calls it only when the cart changed (`pendingSession.ts:63-64`, `:222`); with the same cart the saved session is still resumed before a cash order | Partly addressed; row does not say so |
| PG-05 | Fixed (copy) | `strings.ts:228` "Turn off points for this order, or pay in cash." (English checked, Arabic not) | Yes |
| PG-06 | Open, decide | `payment_records.checkout_session_id` and `checkout_sessions.customer_id` are both CASCADE | Yes (F-DBM-04-001) |
| PG-07 | Open: sent without `is_paid` | `posIsPaidFlag` sends `is_paid: true` and an `order_payments` line for a paid online order with a paid row (`posPaidFlag.ts:47-55`, `lazywait-sync/index.ts:325-347`); the update-online-payment call was removed (`paymentSync.ts:9-12`) | No: the row is stale (F-X03-005). What the ticket prints is unknown (live) |
| PG-08 | Open, documents | Not code; live legal rows not readable | Unknown |
| PG-09 | Done in the records | The row's evidence `paymentSync.ts:62-73` no longer sends `Trans_Amount`; the payment now travels on the ticket. Record text not re-read in full | Evidence pointer stale (F-X03-005) |
| PG-10 | Open, config | `operations_alert_settings` is live configuration | Unknown |
| PG-11 | Open, config | `buildInvoicePayload` (`moyasar.ts:336`) sends amount and currency and no method list (grep for `method` in the 30 lines: none; the same grep finds `currency`) | Yes |
| PG-12 | Decide | `begin_checkout_session` reads only `app_settings.online_payment_enabled` (body lines 49-52); the test switch is global (F-EFP-05-001) | Yes |
| PG-13 | "Cancelling a paid card order refunds nothing" | The tree's chain enrols it (`set_order_refund_enrollment` second branch; probe P-3); `20261018120000` is unapplied in Production (MIGRATIONS ledger row 123) | No: stale for the tree, true for Production until the apply (F-X03-005) |
| PG-14 | Decided automatic, not built | `touch` filters `.neq('status','paid')` (`moyasarVerify.ts:325`) | Yes |
| PG-15 | Decide | No refund-path function mentions loyalty (bodies of `claim_order_refund`, `finalize_order_refund`, `open_order_refund_record`, `set_order_refund_enrollment`, `enforce_refund_state_transition` read in full) | Yes |
| PG-16 | Decide | `order_refund_due` needs `pos_customer_retry_count >= customer_pos_resend_limit()` = 3 | Yes |
| PG-17 | Decide | `begin_checkout_session` has no phone-verified and no open-order or hourly check (`prosrc ~* 'phone_confirmed|phone_verified'` false, limits false); `place_customer_order` has both (true, true) | Yes |
| PG-18 | Not a blocker | `set_payment_settings` does not read `integration_settings` (`prosrc ~* 'integration_settings'` false) | Yes |
| PG-19 | Decide, runbook | No code | Not applicable |
| PG-20 | Decide | `ReceiptScreen.tsx:13` "The internal SM-… order number is never displayed" | Yes |
| PG-21 | Not card-specific | `lazywait-webhook/index.ts:85` stores `lazywait_status` only | Yes |
| PG-22 | Not card-specific | Only `admin_set_order_status` credits `earn` (F-DBM-26-001) | Yes |
| PG-23 | Not card-specific | Not re-traced here (X06, EFA-01 territory) | Not checked |
| PG-24 | Not a blocker | The chain has 12 cron jobs; none cleans sessions or payment records (job names listed above in the method) | Yes |
| PG-25 | Fixed | `operations_health_snapshot_internal` matches `provider_ref is not null` and `open_unverified_24h` | Yes |
| PG-26 | Fixed | `export_my_data` reads `payment_records`, `order_refunds`, `checkout_sessions` (all true) | Yes |
| PG-27 | Live | `place_customer_order` refuses `online` (body line 15, hint `online_orders_use_checkout`) | Yes |
| PG-28 | Accepted trade-off | `finalize_checkout_session` and `insert_order_from_snapshot` do not read branch status | Yes |
| PG-29 | Question asked | `statement_descriptor` read at `moyasar.ts:261`, not used in `buildInvoicePayload` | Yes |
| PG-30 | Decide | `order_refund_due` needs `coalesce(p_total, 0) > 0` | Yes |
| PG-31 | Fixed in the app | `previewTotals.ts:49-55`, `:86` apply `minPointsToRedeem` | Yes |

## Against `docs/PAYMENTS.md`

| Claim | Where | Verdict |
| --- | --- | --- |
| The order is created only after the server fetches and binds the payment | §2 step 6 | True (P1) |
| A payment confirms only when invoice, amount, currency and live flag match | §2 "What confirms a payment" | True in TypeScript; the SQL RPCs do not re-check currency or mode (F-X03-004) |
| "The older order-first path ... can no longer pay a cancelled order" | §2 | True for a new attempt (`begin_payment_attempt` refuses); an attempt opened before the cancel still confirms, and only M2 (unapplied) refunds it (probe P-3) |
| "cancelling it adds no second refund" | §6 | True: M2 requires `refund_state = 'none'` |
| "A cash order, an unpaid order, a comped order (total 0) and an order with no paid payment row are never sent to Moyasar" | §6 | True by the trigger condition |
| The refund job was switched on 2026-11-19 | §6 | Live claim; unknown here |
| Nothing about catalog deletion during a checkout | whole file (`grep -c -i "delet"` = 4, none about products) | Missing (F-X03-001) |
| Nothing about Retry or Delivered on a refunded order | §6, §10, §12 | Missing (F-X03-002, F-X03-003) |

## Findings

### F-X03-001 Deleting a product while a customer is paying for it leaves the payment captured and no order

- Severity: high
- Aspect: payments, order lifecycle, money path
- Where: `public.insert_order_from_snapshot` (insert into `order_items`, body line 54) called from
  `public.finalize_checkout_session` (body line 31); FK `order_items_product_id_fkey`;
  `src/lib/api.ts:1063` (`deleteProduct: (id) => wrapDelete('products', id)`) and `:1140-1142`;
  `src/components/admin/MenuManagementPanel.tsx:557`; policy `products_admin_write` (`ALL`, `is_admin()`);
  `supabase/functions/_shared/moyasarVerify.ts:402-411`
- Effective: yes
- What is wrong: a checkout session freezes product ids in its snapshot, and the order is written
  only after Moyasar captures the payment. Nothing stops an administrator from hard-deleting a
  product (or, by `product_variants_product_id_fkey` CASCADE, its sizes) in that window: the
  console's Delete calls a plain `delete` on `products`, no trigger guards it, and the order-history
  FK is `ON DELETE SET NULL`, so the delete succeeds even for a product that was ordered before. The
  later insert of a line naming the deleted id fails the FK, `finalize_checkout_session` rolls back,
  and the captured payment has no order. The same class was handled for addresses
  (`trg_addresses_guard_live_checkout`) but not for products, variants or modifiers.
- Evidence: probe on clone `x03_1`, one transaction: customer `begin_checkout_session` for a probe
  product (session total 20.00); `begin_session_attempt(..., 'live', 30)` as `service_role` →
  `attempt_opened t | 20.00 | live`; admin with `aal2` claims, `is_admin()` → `t`,
  `delete from public.products where id = <probe>` → `DELETE 1`; then
  `finalize_checkout_session(<session>, 'moyasar', 'pay_x03probe', 20.00, 'SAR', ...)` →
  `ERROR: insert or update on table "order_items" violates foreign key constraint "order_items_product_id_fkey"`
  with context `insert_order_from_snapshot ... line 49` / `finalize_checkout_session ... line 26`;
  afterwards the session is `pending_payment` with no order and the attempt `initiated`. FK delete
  actions read from `pg_constraint`: `order_items_product_id_fkey|n`, `order_items_variant_id_fkey|n`,
  `order_item_modifiers_modifier_id_fkey|n`, `product_variants_product_id_fkey|c`. Triggers on
  `products`: only `set_products_updated_at` and `audit_admin_action`. No SQL function deletes
  catalog rows (every `delete from` in `public` listed; the same query lists the known positive
  `begin_checkout_session|delete from public.checkout_sessions`). In TypeScript the RPC error becomes
  `finalize_failed`, which F-EFP-04-001 shows is acknowledged and never retried; here a retry could
  not succeed anyway, because the product is gone.
- How to reproduce or confirm: as above on a clone of `sma_chain_template`, inside `begin ... rollback`.
- Impact: once card payments are on, a customer is charged and receives nothing; the only signal is
  R17 (logged `finalize_failed`) in the console, which reaches nobody outside it (PG-10), and the
  money goes back only by a hand refund (M4). The window is the whole checkout (session up to 30
  minutes, invoice up to 60), so an ordinary menu clean-up during service is enough.
- Confidence: confirmed on the local chain; whether administrators hard-delete products in practice
  (rather than deactivate) is unknown and would be settled by a Production count of audit rows for
  deletes on `products`.
- Suggested fix: refuse a hard delete of a product, size or option referenced by a live
  `pending_payment` session (as the address guard does), or soft-delete only; and make
  `insert_order_from_snapshot` tolerate a vanished catalog row for an already-captured payment,
  since the snapshot already carries the names and prices.
- Live step implied: a migration apply (owner approval, named by version); a console change ships
  on merge.

### F-X03-002 An admin Retry sends an order to the kitchen after its refund was enrolled or completed, so the customer gets the food and the money

- Severity: high
- Aspect: payments, refunds, order lifecycle and POS
- Where: `public.requeue_lazywait_order` (refuses only `status = 'cancelled'`, body line 20; then sets
  `lazywait_sync_state = 'pending'`, lines 43-49); `public.lazywait_requeue_eligibility` (no refund
  input); `public.claim_lazywait_sync_batch` and `claim_lazywait_sync_one` (`prosrc ~* 'refund'`
  false); `public.claim_order_refund` (does not re-read the order's sync state);
  `supabase/functions/lazywait-sync/index.ts` (no `refund` match); `supabase/functions/_shared/posPaidFlag.ts:47-55`;
  `src/components/admin/LazywaitPanel.tsx:30`, `:64-76`, `:133`
- Effective: yes
- What is wrong: when a paid order provably fails to reach the POS after three customer resends, the
  refund is enrolled (`order_refund_due`). Nothing then takes the order out of the POS path. Its
  state is `dead_letter`, which the console's Retry offers whenever `lazywait_requeue_eligibility`
  answers `requeued`, and that function and `requeue_lazywait_order` look at the POS fields only.
  A Retry puts the order back in the queue; the worker claims it and creates the ticket, marked
  paid because `payment_status` is still `paid` and the payment row still `paid` (no path ever
  writes `refunded` there, Enumeration 2). The refund is not cancelled and is not cancellable: the
  worker claims it regardless, and if it already succeeded, the ticket is printed paid for money
  already returned. The customer resend extends the deadline by five minutes
  (`customer_pos_resend_window()` = `00:05:00`), so after the third failed resend the Retry stays
  offered while the five-minute refund job runs.
- Evidence: probes on `x03_1`, rolled back. Pending case: after failure
  `dead_letter | pending | paid`; admin (`aal2`) `requeue_lazywait_order` → `pending`;
  `claim_lazywait_sync_batch(10)` returns the order (count 1); ticket recorded (`synced`, ref set);
  `claim_order_refund('tok_x03', '{}')` still returns the refund (`t | 32.00`);
  `finalize_order_refund(..., 'succeeded', ...)` → `t`; end state
  `received | synced | LW-X03-1 | paid | refunded`. Completed case: refund claimed and finalized
  `succeeded`, then admin Retry → `pending`, worker claim count 1, state `syncing | paid | refunded`,
  `count(*)` of `paid` payment rows for the order = 1, which is the input `posIsPaidFlag` needs to
  send `is_paid: true`. The ticket write was simulated by setting `lazywait_sync_state` and
  `lazywait_ref` directly; every other step is the real function.
- How to reproduce or confirm: on a clone, create an online order as `service_role` with
  `place_order(..., 'online')`, open an attempt, confirm it, set the order to `dead_letter` with
  `pos_customer_retry_count = 3`, no ref, no marker and a future `pos_sync_deadline_at`; then call
  `requeue_lazywait_order` as an admin at AAL2 and `claim_lazywait_sync_batch` and
  `claim_order_refund` as `service_role`, inside `begin ... rollback`.
- Impact: once card payments are on, the business hands over food it has refunded in full, with a
  ticket that says paid. The Retry is the action the console offers for exactly these orders.
- Confidence: confirmed on the local chain for the database; the console showing Retry for such an
  order follows from `canRetry = !disabled && elig === 'requeued'` (`LazywaitPanel.tsx:133`) and was
  not rendered.
- Suggested fix: make every path back into the POS queue (`requeue_lazywait_order`, the eligibility
  function, both claims, the customer resend) refuse an order whose `refund_state` is not `none`, and
  decide whether a refund that has not yet been claimed should be withdrawn when an order does reach
  the kitchen.
- Live step implied: a migration apply (owner approval, named by version).

### F-X03-003 A refunded order can still be marked Delivered, which credits its loyalty points and counts it as delivered revenue

- Severity: medium
- Aspect: payments, loyalty, reporting
- Where: `public.admin_set_order_status` (transition table body lines 40-45; earn promotion lines
  157-186, which check `payment_method`/`payment_status` but not `refund_state`); `public.admin_order_stats`
  (`sum(o.total)` and `delivered_revenue`, `prosrc ~* 'refund_state'` false)
- Effective: yes
- What is wrong: after an automatic refund the order keeps `status = 'received'` and
  `payment_status = 'paid'`; only `refund_state` says `refunded`. `admin_set_order_status` lets an
  administrator move it through preparing and ready to delivered, and on delivered it promotes the
  order's `earn_pending` points into a spendable `earn`. The function already refuses that promotion
  for an unpaid online order (its own comment, lines 139-160), but not for a refunded one. The stats
  RPC counts the refunded order's total in sales, and in `delivered_revenue` once it is so marked.
- Evidence: probe on `x03_1`, rolled back: order paid, refund claimed and finalized `succeeded` →
  `refunded | paid`, `earn_pending` 32; admin (`aal2`) `preparing`, `ready`, `delivered` all accepted;
  end state `delivered | refunded | paid`, `earn` credited 32, profile balance 32.
- How to reproduce or confirm: as in F-X03-002's set-up, then the three status calls as an admin.
- Impact: points worth 0.10 SAR each are minted for an order the customer was refunded for, and the
  console's revenue figures overstate takings by every refunded order. Requires an admin action and
  card payments switched on.
- Confidence: confirmed on the local chain. How often staff would advance such an order is unknown.
- Suggested fix: refuse status progression (or at least the earn promotion) when `refund_state` is not
  `none`, and exclude refunded orders from revenue figures.
- Live step implied: a migration apply (owner approval, named by version).

### F-X03-004 The SQL confirmation functions accept any currency and a TEST-mode attempt, so the only currency and mode checks are in TypeScript

- Severity: low
- Aspect: payments, defence in depth
- Where: `public.finalize_checkout_session` (compares amount only, body lines 27-29; stores
  `coalesce(p_currency, 'SAR')`, lines 43 and 58); `public.confirm_order_payment` (no currency
  parameter); `supabase/functions/_shared/moyasar.ts:941-967`; `supabase/functions/_shared/moyasarVerify.ts:341-353`
- Effective: yes
- What is wrong: `docs/PAYMENTS.md` §2 says a payment confirms only when the currency and mode match.
  That is true of `checkPaymentBinding` and the TEST refusal in `validateAndConfirmMoyasarPayment`,
  but the two RPCs that write `paid` check neither: `finalize_checkout_session` does not compare
  `p_currency` with the session's currency and never reads the attempt's `mode`. Both RPCs are
  `service_role` only, so today every caller passes through the TypeScript checks first; the money
  rule is still held by one layer.
- Evidence: probe on `x03_1`, rolled back: a session opened, `begin_session_attempt(..., 'test', 30)` →
  `test`; `finalize_checkout_session(s, 'moyasar', 'pay_usd', 32.00, 'USD', ...)` → `finalized | paid`;
  payment row `paid | test | USD | 32.00`.
- How to reproduce or confirm: as above.
- Impact: none today; a future caller, a refactor of `moyasarVerify.ts` or a second provider would
  lose the currency and mode guard silently. Also makes a USD-labelled payment row possible.
- Confidence: confirmed.
- Suggested fix: compare currency with the session (and the order) and refuse a non-live attempt in
  SQL unless an explicit test flag is passed.
- Live step implied: a migration apply (owner approval, named by version).

### F-X03-005 The card-payments gap list presents four rows as current that the code no longer matches

- Severity: low
- Aspect: documentation truth, payments
- Where: `docs/readiness/20261113-card-payments-gaps.md:14-16` (status banner), `:125` (PG-01),
  `:128` (PG-04), `:131` (PG-07), `:133` (PG-09), `:143` (PG-13)
- Effective: yes
- What is wrong: the banner says "Each row below says what is left". PG-01 says the refund cron is
  still inactive, while `docs/PAYMENTS.md` §6 records it switched on 2026-11-19. PG-07 says the order
  is sent without `is_paid` and cites `paymentSync.ts:62-73` for the payment message; the tree sends
  `is_paid` and an `order_payments` line (`posPaidFlag.ts:47-55`) and `paymentSync.ts:9-12` records
  that the message was removed. PG-09's evidence cites the same removed lines. PG-13 says cancelling
  a paid order refunds nothing; `20261018120000` (in the tree, unapplied) enrols it. PG-04 does not
  mention the abandon action that covers a changed cart.
- Evidence: the quoted lines, and the code rows of the gap table above.
- How to reproduce or confirm: read each row beside the cited code.
- Impact: an owner deciding §47.18 from this list would see two items open that are built and one
  closed fix it does not mention; the PG-13 row would also lead staff, after the apply, to refund
  cancelled orders by hand, which `docs/PAYMENTS.md:718-729` says produces a false critical R14.
- Confidence: confirmed for the tree; the Production state of each item is unknown.
- Suggested fix: add a dated status line to each of the four rows, as the document does for others.
- Live step implied: none.

## What could not be verified

- Anything live: whether `20261018120000` is applied, whether the refund cron is active, the payment
  row's mode, alert recipients, and what a Lazywait ticket prints with `is_paid` (PG-07, PG-08, PG-10).
- Moyasar's behaviour: whether it refuses a refund on an already refunded payment (R3), whether an
  invoice can be paid after its expiry, and whether the webhook `live` flag is always present. Public
  documentation was not re-read in this session.
- Whether administrators hard-delete products in practice (F-X03-001) and whether the console renders
  Retry for a refunded order (F-X03-002); both need the live audit table or a rendered console.
- The TypeScript races ran against the repository's fakes, not PostgREST; their limits are
  F-EFP-01-001 to F-EFP-01-005.
- The Arabic copy for PG-05 and the full text of `docs/RECORD_OF_PROCESSING.md` activities 3 and 15
  were not re-read.
- PG-23 was not re-traced.
