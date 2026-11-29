# Findings: DBM-35

Package file: `supabase/migrations/20261012120000_cancelled_orders_guard.sql`
(842 lines, read as 1-420 and 421-842). Migration versions in prose are written
`YYYYMMDD_HHMMSS` to keep digit runs short.

No critical or high findings.

Executed on clones of `sma_chain_template` (`audit_dbm_35_1`, `_2`, `_3` and
two mutant clones, all dropped afterwards). PostgreSQL 16.15.

## Checked and found sound (not findings)

- **Pre-images (lines 79-84).** Each `md5(prosrc)` was recomputed from the text
  between the dollar delimiters of the defining file: `request_customer_pos_resend`,
  both claims (`20260813_143000`), `set_order_refund_enrollment`
  (`20260724_120000`), `place_customer_order` (`20261005_120000`),
  `begin_payment_attempt` (`20261003_120000`). All six equal the recorded
  values (`5ffad2102d6f`, `6109cbe2f43d`, `f150563fe92c`, `3494b28d166b`,
  `bf7af92d35cc`, `9add3686b376`). The same extraction on this file gives
  `c4a21ddb872b`, `89c595a9aebf`, `e1d380c5eee0`, `dc7d0f140c6d`,
  `17dc18600ecb`; the template's stored `md5(prosrc)` equals each, so the
  stored bodies are this file's. `set_order_refund_enrollment` stores
  `ae3484c4ee1c`, the `20261018_120000` body (superseded, see schema notes).
- **Money path.** Template `md5(pg_get_functiondef)`: `place_order`
  `12b6816d256c`, `compute_order_snapshot` `22e2d4293545`, matching lines
  71-72, 130 and 135 on the basis they state. Overload count is read before the
  hash (lines 121-126, 828-830).
- **File fingerprint.** `sha256sum` gives `77e4e3a7386a…`, 842 lines, 47 152
  bytes, matching `docs/MIGRATIONS.md:1773`. `grep -c '\\u'` returns 0; the only
  non-ASCII characters are em dashes, `§` and `…` in comments and one comment
  string (line 595).
- **Normalisation parity (line 374).** `place_order`'s stored body reads
  `v_pay_method := lower(nullif(btrim(coalesce(p_payment_method, '')), ''));`,
  the same expression. The backstop (line 453) also covers any spelling the
  first check misses, because it tests the resolved row.
- **`status` is never NULL.** `orders.status` is `NOT NULL default 'received'`
  (information_schema), so `status <> 'cancelled'` (lines 266, 297, 324) cannot
  silently drop a row through NULL.
- **NULL-safe ownership (line 191).** `orders_customer_id_fkey` is
  `ON DELETE SET NULL` (catalog), as the header says. A regex for the old defect
  shape `customer_id\s*(<>|!=)\s*(auth\.uid\(\)|v_uid|v_customer|v_caller)`
  matches the pre-image at `20260813143000_manual_only_pos_resend.sql:149` and
  returns no function body in the template, so no other effective function
  keeps the NULL-unsafe test.
- **Trigger EXECUTE claim (lines 334-336).** A role without EXECUTE on
  `set_order_refund_enrollment()` (`has_function_privilege` false) updating an
  order still fires it: the failure it then hit was `permission denied for
function pos_confirmation_channel_active` inside `order_refund_due`, which is
  invoker. So the trigger function itself needs no grant, but its helpers do;
  `authenticated` and `service_role` hold EXECUTE on `order_refund_due`,
  `pos_confirmation_channel_active` and `lazywait_pos_ref_is_usable`, and
  `authenticated` has no table UPDATE grant on `orders`. Sound.
- **Grants.** Template ACLs: `request_customer_pos_resend` and
  `place_customer_order` `authenticated, service_role`; both claims,
  `begin_payment_attempt`, `set_order_refund_enrollment` and `place_order`
  `service_role` only. No `anon` entry on any. `place_order` not being granted to
  `authenticated` is what makes the PG-27 guard non-bypassable; one overload
  each, so no older signature bypasses it.
- **Search path.** All four definer functions pin `search_path = public` and
  qualify every relation and type (`public.orders`, `public.payment_records`,
  `public.profiles`, `public.app_settings`, `public.integration_sync_logs`), so a
  temporary relation cannot shadow one. The missing `pg_temp` is already
  F-DBM-33-006.
- **Self-verification.** Ran lines 601-842 against a template clone: passes.
  Removing the status filter from both claims makes it fail with
  `VERIFY: claim_lazywait_sync_one claimed a cancelled order`, so the claim
  check can fail. Rollback is proven by reading four tables after the
  sub-transaction, not assumed. Outcomes are read back as values. See
  F-DBM-35-001 for the one gap.
- **Paired suite.** `supabase/tests/cancelled_orders_guard_test.sql` on a clone:
  all 15 cases print `ok`.
- **Worked orders (money path, `place_customer_order` over the unchanged
  `place_order`).** Settings: loyalty on, pickup-only, 0.10 SAR per point, 1
  point per riyal, VAT 15, min redeem 0. Products 25 and 40, delivery fee 15,
  coupon `WK10` 10 percent, balances 500.
  - Pickup, 2 x 25, cash: subtotal 50.00, fee 0, total 50.00; VAT
    round(50 - 50/1.15, 2) = round(6.5217, 2) = 6.52; points floor(50) = 50.
    Returned 50.00 / 6.52 / 50.
  - Delivery, 25 + 40, cash, 100 points asked: subtotal 65.00, fee 15.00,
    total 80.00; VAT round(80 - 69.5652, 2) = 10.43; pickup-only, so 0 redeemed
    and 0 earned. Returned 80.00 / 10.43 / 0 / 0.00.
  - Pickup, 2 x 25, coupon and 100 points, method `' Cash '`: coupon 5.00;
    pre-loyalty 45.00; redeemed least(100, 500, floor(45/0.10) = 450) = 100,
    discount 10.00; total 35.00; VAT round(35 - 30.4348, 2) = 4.57; earn base
    50 - round(15.00 x 50/50, 2) = 35, points 35. Returned 35.00 / 5.00 / 10.00
    / 4.57 / 35; balance 400; coupon usage 1.
  - Comp member, same cart, coupon and 100 points: coupon and loyalty skipped
    for a comp member, pre-comp total 50.00 becomes `comp_discount_amount`
    50.00, total 0.00, VAT 0.00, `payment_status` paid, `coupon_code` null,
    balance unchanged at 500. Returned exactly that.
  - The same comp member asking `'online'`, and a method-less call when the
    default is online, are both refused with hint `online_orders_use_checkout`;
    the customer's order count stayed 3, so the backstop rolled the order back.

## Findings

### F-DBM-35-001 The file's own claim probe skips `preparing`, though its header says it covers every other status

- Severity: low
- Aspect: tests, truth of comments
- Where: `supabase/migrations/20261012120000_cancelled_orders_guard.sql:89-91` (header), `:605-609` and `:635-656` (probe orders), `:651-655` (comment), `:673-679` (loop)
- Effective: no (a one-shot apply-time check that has already passed; the comment remains in the applied file)
- What is wrong: The header says the claims are driven "in every other status for the claims". The probes cover `cancelled`, `ready`, `received`, `out_for_delivery` and `delivered`. `preparing`, the sixth value of `order_status` (`{received,preparing,ready,out_for_delivery,delivered,cancelled}`), has no probe, so a claim filter that also excluded `preparing` would apply cleanly.
- Evidence: line 90-91 "(in every other status for the claims, …)"; probe comments at lines 606-609 name only ready, received, out_for_delivery, delivered. A mutant replacing `and status <> 'cancelled'` with `and status not in ('cancelled','preparing')` in both claims, followed by lines 601-842, exits 0. The paired suite on the same mutant fails `CASE 5 FAILED: a due preparing order was not claimed` (`supabase/tests/cancelled_orders_guard_test.sql:322`).
- How to reproduce or confirm: clone `sma_chain_template`; apply lines 250-303 with the substitution above; run lines 601-842 with `ON_ERROR_STOP=1`; it succeeds.
- Impact: none today, because the suite covers `preparing` and the stored body is correct. A future edit that narrowed the filter would pass the migration's own check at apply time.
- Confidence: confirmed (mutant run)
- Suggested fix: add a `preparing` probe to the claim loop in any future copy of this check, or correct the header wording.
- Live step implied: none

### F-DBM-35-002 A cancelled order left pending or failed is never claimed, so the deadline sweep dead-letters it and queues a `pos_failed` customer notification

- Severity: low
- Aspect: order lifecycle, customer messaging, failure visibility
- Where: `supabase/migrations/20261012120000_cancelled_orders_guard.sql:250-307` (`public.claim_lazywait_sync_batch`, `public.claim_lazywait_sync_one`); interacting with `public.reap_stale_lazywait_syncs` branch (d) (last defined `supabase/migrations/20260721120000_lazywait_confirmation_lifecycle.sql`); header `:67-68`
- Effective: yes for the database half (the claims and the sweep are both effective definitions at the pinned commit). The customer push it leads to is suppressed in source by `supabase/functions/push-dispatch/index.ts:610` (`if (order.status === 'cancelled')`); `docs/MIGRATIONS.md:1776` claims that version was deployed as push-dispatch v10 on 2026-11-18; that claim was not verified live in this package, so the customer half is unknown rather than confirmed.
- What is wrong: The claims now skip a cancelled order but nothing moves it out of `pending` or `failed`. Branch (d) of the sweep takes every `pending`/`failed` row past `pos_sync_deadline_at`, sets `dead_letter` with `sync_last_error 'pos_sync_deadline_exceeded'`, and inserts a `notification_log` row `('pos_sync', id, 'pos_failed', 'pending')`. The header discusses only the re-queue case ("A cancelled order it re-queues is no longer claimed, so it cannot reach the kitchen") and not this end state. `20261015120000_cancelled_order_followups.sql:15-20` records the same consequence for the admin Retry and fixes the Retry and push-dispatch, but its new parking happens only in `begin_lazywait_create_attempt`, which an unclaimed order never reaches.
- Evidence: on a clone, a cancelled cash order inserted normally started `pending` with a deadline; `claim_lazywait_sync_one` returned 0 rows; after moving the deadline one minute into the past, `reap_stale_lazywait_syncs()` returned `"deadline_failed": 1`, the row became `dead_letter` / `pos_sync_deadline_exceeded` / refund `none`, and `notification_log` held `pos_sync | pos_failed | pending` for it.
- How to reproduce or confirm: as above on a local clone; then read the deployed `push-dispatch` version against `index.ts:610` (live, read-only) to settle the customer half.
- Impact: every order cancelled while still `pending` or `failed` ends as a dead-lettered POS failure in the sync monitors. If the deployed `push-dispatch` predates the status check, the customer receives "We could not send your order to the restaurant" after the cancellation. Before this file the same order would have been claimed and printed, which is worse, so this is a residue of a fix rather than a regression.
- Confidence: confirmed for the database behaviour; unknown for the deployed push-dispatch
- Suggested fix: park a cancelled `pending`/`failed` order (for example `blocked` / `order_cancelled`, as `begin_lazywait_create_attempt` does) at cancellation or in the sweep, without a `pos_failed` event.
- Live step implied: a migration apply; confirm the push-dispatch deploy state

### F-DBM-35-003 The PG-27 backstop also refuses an idempotent replay of an order that already exists as online

- Severity: info
- Aspect: idempotency, correctness
- Where: `supabase/migrations/20261012120000_cancelled_orders_guard.sql:446-459` (`public.place_customer_order`)
- Effective: yes
- What is wrong: `place_order` returns the existing row for a known `(customer_id, idempotency_key)` before any pricing. The backstop then tests `v_order.payment_method = 'online'` on that returned row and raises, so a replay with the cash method of a key already used by an online order gets "Card payment orders cannot be placed here" instead of the order. `begin_checkout_session` creates such orders for a zero-total online cart, passing the cart's `p_idempotency_key` to `insert_order_from_snapshot` with `'online', 'paid'`.
- Evidence: on a clone, an order row with `payment_method 'online'`, `payment_status 'paid'` and key K for a verified customer, then `place_customer_order(…, p_idempotency_key => K, p_payment_method => 'cash')` as that customer, answered `P0001` "Card payment orders cannot be placed here. Pay by card at checkout."
- How to reproduce or confirm: as above, locally.
- Impact: narrow. The app clears the cart, and with it the key, when the zero-total session returns an order id (`apps/mobile/src/features/checkout/CheckoutScreen.tsx:882-884`), so it is reachable only if that clear is lost and the customer then switches to cash with the same cart. The order exists and is settled; the customer sees an error instead of the receipt.
- Confidence: confirmed for the database behaviour; the app path is suspected and was not driven
- Suggested fix: skip the backstop when the returned row predates the call (an idempotent replay), or return it.
- Live step implied: none for this finding by itself

### F-DBM-35-004 At this revision an order cancelled after it was claimed was still sent; the file's title says a cancelled order is never sent

- Severity: info
- Aspect: order lifecycle, truth of comments
- Where: `supabase/migrations/20261012120000_cancelled_orders_guard.sql:1` (title), `:32-34`, `:250-307`
- Effective: no (closed by `20261015120000_cancelled_order_followups.sql`, whose `begin_lazywait_create_attempt` refuses a cancelled order)
- What is wrong: The claims check `status` only when claiming. A row already `syncing` that is cancelled while the worker builds the ticket was still posted, because the last gate before the POST did not read `status`. `20261015120000_cancelled_order_followups.sql:8-14` states exactly this.
- Evidence: the quoted follow-up header; this file's claim bodies at lines 263-272 and 293-301 are the only `status` tests on the send path it touches.
- How to reproduce or confirm: read `begin_lazywait_create_attempt` as defined before `20261015_120000`.
- Impact: per the ledger (`docs/MIGRATIONS.md:1773` and `:1776`), from the 2026-11-14 apply of this file until the 2026-11-18 apply of `20261015_120000`, a cancellation in the seconds between claim and POST could still print a ticket. Closed since.
- Confidence: confirmed by the later file's own account
- Suggested fix: none; already fixed.
- Live step implied: none

### F-DBM-35-005 The effective `place_customer_order` carries the split-line quantity bypass (tracked as F-DBM-33-001)

- Severity: info
- Aspect: inputs, money and abuse limits
- Where: `supabase/migrations/20261012120000_cancelled_orders_guard.sql:382-392` (`public.place_customer_order`)
- Effective: yes (this file holds the effective definition)
- What is wrong: The 50-per-line cap tests each line, not each product, so one product split across lines passes. Recorded at medium as F-DBM-33-001; listed here only because this file is the definition that runs, so the severity is not counted twice.
- Evidence: on a clone, one line of 51 answered `23514`; three lines of 50 of the same 25.00 product placed an order with subtotal 3750.00.
- How to reproduce or confirm: as above, locally.
- Impact: see F-DBM-33-001.
- Confidence: confirmed
- Suggested fix: see F-DBM-33-001.
- Live step implied: see F-DBM-33-001

### F-DBM-35-006 Every refused Resend writes a sync-log row, with no bound per customer

- Severity: info
- Aspect: data, abuse
- Where: `supabase/migrations/20261012120000_cancelled_orders_guard.sql:195-196` and `:211-212` (`public.request_customer_pos_resend`)
- Effective: yes
- What is wrong: The new cancelled branch, like the existing ineligible branch, inserts one `integration_sync_logs` row (`status 'skipped'`) per call. A signed-in customer can call the RPC on their own cancelled order without limit, and each call adds a row; nothing in the function or the table bounds it.
- Evidence: lines 195-196 `insert into public.integration_sync_logs(provider,order_id,direction,status,request,error) values('lazywait',p_order_id,'push','skipped',…,'resend_rejected_order_cancelled');`, reached before any rate check.
- How to reproduce or confirm: call the RPC repeatedly as the owner on a local clone and count rows.
- Impact: log growth and noise only; the caller can only write about their own order. Pre-existing pattern, extended to the new branch.
- Confidence: likely (read, not driven repeatedly)
- Suggested fix: skip the log row when the same refusal was logged recently, or rate-limit the RPC.
- Live step implied: none

## Reconciliation

Reconciler's own checks (local only, three throwaway clones of a chain built from `bootstrap.sql` and the pinned migrations, all dropped): the file is byte-identical in `auditcur3` (`diff -q` prints nothing), so "present at the current tip" for a defect inside this file is the same answer as at the pinned commit; where a finding depends on a later object, the current path is given.

| id                                    | made by | outcome                       | one-line evidence                                                                                                                                                                                                                                                                                                                                                              |
| ------------------------------------- | ------- | ----------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| F-DBM-35-001                          | first   | confirmed (low)               | Claim probes at `:635-656` cover cancelled, ready, received, out_for_delivery, delivered; mutant `status not in ('cancelled','preparing')` in both claims applied with exit 0, the stored body then contained `preparing`, and the suite failed `CASE 5 FAILED: a due preparing order was not claimed`. Present at the tip (file identical).                                      |
| F-DBM-35-002                          | first   | confirmed (low)               | Cancelled cash order, deadline moved to the past: `claim_lazywait_sync_one` returned 0 rows, `reap_stale_lazywait_syncs()` returned `deadline_failed: 1`, row became `dead_letter` / `pos_sync_deadline_exceeded`, and a `notification_log` row `pos_sync / pos_failed / pending` was written. Tip: the template's reaper body has no `cancelled` test; guard at `push-dispatch/index.ts:702`. Customer half unknown (deploy state not checked). |
| F-DBM-35-003                          | first   | confirmed (info)              | Online/paid order with key K, then `place_customer_order(..., K, 'cash')` as its owner: `P0001 Card payment orders cannot be placed here...`. Tip: the same `v_order.payment_method = 'online'` backstop at `20261024_120000_cash_order_input_match_expired_session_lookup.sql:614`. App clears the cart at `CheckoutScreen.tsx:883`, so reach is narrow.                         |
| F-DBM-35-004                          | first   | confirmed (info)              | `20261015_120000_cancelled_order_followups.sql:8-14` states a cancelled order claimed before the POST "was still sent"; this file's title (`:1`) says "never ... sent". Closed by that file, which is unchanged at the tip.                                                                                                                                                      |
| F-DBM-35-005                          | first   | confirmed (info)              | Per-line test `coalesce((e.value ->> 'quantity')::int, 0) > 50` at `:382-392`; same per-line test carried at the tip (`20261024_120000...:514`). Severity is carried by F-DBM-33-001 (medium); not counted twice.                                                                                                                                                                |
| F-DBM-35-006 and F-DBM-35-S003        | both    | confirmed; upgraded info -> low | 30 calls as the owner of one cancelled order wrote 30 `resend_rejected_order_cancelled` rows; no migration deletes from `integration_sync_logs` (only two test files do). Tip: the insert survives at `20261022_120000_pos_resend_refund_guards.sql:345`.                                                                                                                         |
| F-DBM-35-S001                         | second  | confirmed (low)               | Removing `for update` from `:190` applies cleanly (`DO`), stored body then has no `for update` (position 0); deleting `:450-459` applies cleanly and the stored `place_customer_order` has one `online_orders_use_checkout`, not two. `:794` `position(..) < position('for update;' ..)` is false when the right side is 0. Tip: file identical; later resend body keeps its lock at `20261022_120000...:341`. |
| F-DBM-35-S002                         | second  | confirmed (low)               | On the pinned chain end (`place_order` 12b6816d256c) re-applying this file ended with no error, and `position('tg_op = ''UPDATE''' in prosrc)` for `set_order_refund_enrollment` went 401 -> 0. At the tip the replay is refused only because `place_order` moved (template hashes 7078c7ddc36e); markers unchanged.                                                            |
| F-DBM-35-S004                         | second  | confirmed (info)              | On a chain ending at this file (plus `harness.sql`) the paired suite prints `ok` for cases 1-12, 14, 15 and `CASE 13 FAILED: the cancellation did not enrol exactly one order_cancelled refund`; the suite header says case 13 was amended for `20261018_120000`.                                                                                                                   |

Refuted: none. Severity change: F-DBM-35-006 is raised from info to low, to agree with F-DBM-35-S003. The effect is the same in both reads (unbounded, caller-triggered log rows), and the second read added the missing retention fact, which I re-checked, so the finding calls for an action (bound the insert or prune the table) rather than only an observation. No finding is critical or high.

Findings the first read lacked, which stand under their own ids: F-DBM-35-S001 (the file's self-verification passes with the row lock and the `place_customer_order` backstop removed), F-DBM-35-S002 (the re-apply guard accepts later bodies, so a hand replay silently reverts the cancellation-refund branch), F-DBM-35-S004 (the paired suite fails case 13 at this file's own position). Findings the second read lacked, which stand under their ids: F-DBM-35-001 to F-DBM-35-005; F-DBM-35-002 is the only one of these that touches live behaviour.

What the disagreements say: the two reads agree on the shipped function bodies, which both found correct, and on every number they share (pre-image hashes, money-path hashes, fingerprint). They split by method. The first read ran behaviour (the deadline sweep, an idempotent replay, worked orders) and found lifecycle residue around the guard; the second mutated the file's own safety net and replayed the file, and found that the apply-time checks are weaker than the header says. Both sets held up when re-run, so neither reader's gaps were errors. The package's risk is in the migration's verification and re-apply guard, not in its function bodies, and the one effect that reaches users, a dead-lettered `pos_failed` row for every order cancelled while still pending, is a residue the file leaves open and not a regression.
