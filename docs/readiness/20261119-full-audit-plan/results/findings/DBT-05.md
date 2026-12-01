# DBT-05 findings: SQL test suites (cancelled-order follow-ups, cancelled-order guard, checkout preview parity)

Package files, all read in full from disk at the pinned tree (blobs match
`ledger.tsv`, recomputed with `git hash-object`):
`cancelled_order_followups_test.sql` (1-482),
`cancelled_orders_guard_test.sql` (1-360, 361-716),
`checkout_preview_parity_test.sql` (1-375). For context, not as part of this
package: `.github/sql-ci/run.sh` (140-200, how suites are run),
`.github/sql-ci/known-failing.txt` (none of the three is quarantined),
`supabase/seed.sql` (11-12 branch, 55-65 coupons),
`scripts/checkout-preview-parity.sh` (digest lines),
`apps/mobile/src/features/checkout/previewParity.fixture.json:17` (digest),
`supabase/functions/push-dispatch/index.ts:598-615` (cancelled skip), and the
effective template definitions (`pg_get_functiondef`) of
`begin_lazywait_create_attempt`, `requeue_lazywait_order`,
`request_customer_pos_resend`, `claim_lazywait_sync_one`,
`claim_lazywait_sync_batch`, `set_order_refund_enrollment`,
`order_refund_due`, `place_customer_order`, `begin_payment_attempt`,
`reap_stale_lazywait_syncs`, `lazywait_requeue_eligibility`, and the cancel
branch of `admin_set_order_status`.

Method. Everything executed ran on the local socket Postgres in clones of
`sma_chain_template` named `audit_dbt_05_<n>` / `audit_dbt_05_m_<mutant>`, all
dropped afterwards. The template was not modified. Nothing live was read or
written.

- All three suites, run as `run.sh` runs them (`psql -X -v ON_ERROR_STOP=1 -f`),
  exit 0: followups CASE 1-10 ok, guard CASE 1-15 ok, parity "23 carts priced"
  and "the server still gives the answers the fixture records".
- The parity digest in the suite (`checkout_preview_parity_test.sql:40`,
  `096d83735e2f…`) equals the fixture's (`previewParity.fixture.json:17`), and
  check mode passing shows the chain reproduces it.
- All 23 parity results were printed (a copy of the suite with one extra
  `select` before the digest, run on a clone) and recomputed by hand against
  each case name, for example case 9: 12.95 / 0.10 = 129.5, floor 129 points,
  12.90, 0.05 left; case 12: 25.00 less 15% = 21.25, floor 212 points = 21.20,
  0.05 left; case 16: 40.00 + 15.00 fee = 55.00, 550 points, 0.00; case 21:
  floor(10.00 / 0.0333) = 300, 300 x 0.0333 = 9.99, 0.01 left; case 22: 15 x
  0.0333 = 0.4995, rounded to 0.50, total 9.50; case 23: 8.00 / 0.05 = 160 >
  balance 150, so 150 points = 7.50, 0.50 left; case 18 (comped): coupon
  preview 3.75, server discount 0.00, comp 25.00, total 0.00. Every one matches
  its name.
- Mutants of the code under test were built from `pg_get_functiondef` on a
  clone (each replacement asserted to match exactly once), applied to a fresh
  clone each, and the target suite run:

| Mutant | Change                                                                                   | Suite     | Result                          |
| ------ | ---------------------------------------------------------------------------------------- | --------- | ------------------------------- |
| M1     | `begin_lazywait_create_attempt`: drop the `order_cancelled_before_send` sync-log insert  | followups | killed, CASE 1                  |
| M2     | `requeue_lazywait_order`: cancelled refusal `if false`                                   | followups | killed, CASE 5                  |
| M3     | `request_customer_pos_resend`: cancelled refusal `if false`                              | guard     | killed, CASE 1                  |
| M4     | `set_order_refund_enrollment`: drop `new.status <> 'cancelled' and`                      | guard     | killed, CASE 7 (CASE 13 passes) |
| M5     | `begin_payment_attempt`: cancelled refusal `if false`                                    | guard     | killed, CASE 11                 |
| M6     | `claim_lazywait_sync_one`: drop `and status <> 'cancelled'`                              | guard     | killed, CASE 5                  |
| M6b    | same as M6                                                                               | followups | survives                        |
| M7     | `claim_lazywait_sync_batch`: drop `and status <> 'cancelled'`                            | guard     | killed, CASE 6                  |
| M8     | `begin_lazywait_create_attempt`: return `order_cancelled` before the marker check        | followups | killed, CASE 1                  |
| M10    | `place_customer_order`: compare raw `p_payment_method = 'online'` (no trim/lower)        | guard     | killed, CASE 8 (sequence drawn) |
| M11    | `place_customer_order`: drop the resolved-method check after `place_order`               | guard     | killed, CASE 9                  |
| M14    | `request_customer_pos_resend`: `customer_id <> auth.uid()` instead of `is distinct from` | guard     | killed, CASE 3                  |
| M18    | `requeue_lazywait_order`: admin gate `if false`                                          | followups | killed, CASE 8                  |
| M19    | `requeue_lazywait_order`: admin gate moved after the cancelled refusal                   | followups | killed, CASE 8                  |

- Every search relied on was first tested on a known positive:
  `grep -n "notification_log" reap_stale_lazywait_syncs.sql` finds the five
  `'pos_sync'` inserts (so the `kind = 'pos_sync'` filter at
  `cancelled_order_followups_test.sql:449` names a real kind);
  `grep -rln pos_failed supabase/functions` finds `push-dispatch`,
  `lazywait-sync`, `order-intake` before the cancelled-skip lines were read.

No critical or high findings. The suites are strong on the paths they target;
the findings are gaps and assertions weaker than their comments.

### F-DBT-05-001 No suite covers a cancelled order that was never claimed reaching the deadline sweep, which dead-letters it and queues `pos_failed`

- Severity: low
- Aspect: tests, state machines, failure
- Where: `supabase/tests/cancelled_order_followups_test.sql:403-455` (CASE 9), `:257-308` (CASE 5); `supabase/tests/cancelled_orders_guard_test.sql:592-646` (CASE 13); function `public.reap_stale_lazywait_syncs` branch (d)
- Effective: yes (the effective reaper behaves this way; the defect itself is recorded as F-DBM-05-003 and F-DBM-35-002)
- What is wrong: since 20261012_120000 both claims skip a cancelled order, so an order cancelled while `pending` (or `failed`) stays there until branch (d) of the reaper (`where o.lazywait_sync_state in ('pending','failed') and o.pos_sync_deadline_at <= now()`, no status filter) moves it to `dead_letter` and inserts `notification_log ('pos_sync', ..., 'pos_failed')`. The follow-ups suite's own story (CASE 9 comment: "the stale sweep would tell the customer 'we could not send your order'") is tested only for an order claimed before it was cancelled, which the gate parks as `blocked`. CASE 5 runs the reaper on an order already `blocked`, which no reaper branch touches. Guard CASE 13 re-queues a cancelled order to `pending` (`:633`) and never runs the reaper. So the path a cancelled order most commonly takes (cancelled before any claim) is untested, and it is exactly the path that still writes the failure event.
- Evidence: probe on `audit_dbt_05_1`: an order inserted `status = 'cancelled'`, `lazywait_sync_state = 'pending'`, deadline one minute past; `reap_stale_lazywait_syncs(10,5)` returned `"deadline_failed": 1`; afterwards `dead_letter/pos_sync_deadline_exceeded`, `notification_log` `pos_sync:pos_failed`. The customer push is stopped only in the handler: `supabase/functions/push-dispatch/index.ts:610` `if (order.status === 'cancelled') {` ... `:615` `reason: 'order cancelled; not sent'`. `docs/MIGRATIONS.md:9551` already states "the deadline sweep still dead-letters" it.
- How to reproduce or confirm: on a clone, insert such an order with `session_replication_role = replica`, call `public.reap_stale_lazywait_syncs(10, 5)`, read `lazywait_sync_state` and `notification_log` for it.
- Impact: no SQL suite fails if the database starts emitting more for cancelled orders here (for example a different event, or a refund via `order_refund_due` if its conditions change); the only guard is in push-dispatch's TypeScript test. Ops views that count `dead_letter` see cancelled orders as POS failures.
- Confidence: confirmed (probe and reading of both suites).
- Suggested fix: add a case that cancels a `pending` order, runs the reaper past its deadline, and asserts the intended outcome, once the owner decides what that outcome is (see the DBM findings).
- Live step implied: none for the test; a reaper change would be a migration apply.

### F-DBT-05-002 Guard CASE 13's "no second refund" check cannot fail through the cancelled guard it describes

- Severity: low
- Aspect: tests, money
- Where: `supabase/tests/cancelled_orders_guard_test.sql:637-644` (CASE 13, final block); trigger function `public.set_order_refund_enrollment`, `public.order_refund_due`
- Effective: yes
- What is wrong: the comment says "when its POS failures run out, no second refund is queued on top of the cancellation refund", pinning the 20261012_120000 rule that the POS-failure path never fires for a cancelled order. But by then `refund_state` is already `'pending'` from the cancellation, and `order_refund_due` begins `select coalesce(p_refund_state,'none') = 'none' and ...`, so the POS-failure rule cannot fire whether or not the trigger excludes cancelled orders. The case also does not assert that the update reached `dead_letter`, the state the rule needs.
- Evidence: with mutant M4 (`if new.status <> 'cancelled' and` replaced by `if`) the suite run with `-v ON_ERROR_STOP=0 -v ON_ERROR_ROLLBACK=on` reports `CASE 7 FAILED` and `CASE 13 ok`. Probe: `order_refund_due('paid','dead_letter',null,null,null,3,'none',25)` is true, the same with `'pending'` is false; the CASE 13 update shape takes the order to `dead_letter` with `refund_state` still `pending`.
- How to reproduce or confirm: apply M4 to a clone and run the suite with the two variables above; CASE 13 prints ok.
- Impact: small. CASE 7 does pin the guard (killed M4), so the trigger is protected; CASE 13's last assertion only gives the appearance of a second, independent check. It would also not notice a regression where the cancellation refund later reaches `refunded`/`failed` and a POS failure then re-enrols, because `refund_state` would still not be `none`.
- Confidence: confirmed by mutation.
- Suggested fix: either drop the claim from the comment or make the block meaningful, for example assert `dead_letter` was reached and compare `refund_required_at` and the refund row id before and after.
- Live step implied: none.

### F-DBT-05-003 The parity suite does not compare earned points, VAT or `is_comped` between the card and cash paths

- Severity: info
- Aspect: tests, money
- Where: `supabase/tests/checkout_preview_parity_test.sql:252-264` (path comparison), `:307-315` (digest)
- Effective: yes
- What is wrong: the cash-versus-card comparison covers subtotal, delivery fee, discount, points redeemed, loyalty discount, total and comp discount. `compute_order_snapshot` also returns `loyalty_points_earned`, `vat_amount` and `is_comped` (snapshot `jsonb_build_object` lists them), and `orders` has all three columns, but none is compared, and none is in the digest, so a divergence in earned points or VAT between the two paths would pass.
- Evidence: a copy of the suite with `loyalty_points_earned`, `vat_amount` and `is_comped` added to the comparison (raising a notice on difference) ran all 23 carts with no notice: today the paths agree.
- How to reproduce or confirm: add the three comparisons at `:258` in a scratch copy and run it on a clone.
- Impact: none today; a future change to earning or VAT in only one of the two functions would not be caught here.
- Confidence: confirmed (gap); no divergence exists.
- Suggested fix: add the three fields to the comparison; consider adding earned points to the digest only if the app preview shows them.
- Live step implied: none.

### F-DBT-05-004 Follow-ups CASE 5's reaper and claim checks cannot fail through cancelled-specific code

- Severity: info
- Aspect: tests
- Where: `supabase/tests/cancelled_order_followups_test.sql:257-308` (CASE 5, `:278-281`)
- Effective: yes
- What is wrong: the case parks the order as `blocked` first, then asserts the reaper and both claims leave it alone. The claims select only `lazywait_sync_state = 'pending'` and no reaper branch touches `blocked`, so those assertions hold whatever the cancelled filters do.
- Evidence: mutant M6b (claim `status <> 'cancelled'` filter removed) survives this suite; the same mutant is killed by `cancelled_orders_guard_test.sql` CASE 5, so the filter is guarded elsewhere.
- How to reproduce or confirm: apply M6b to a clone and run this suite; exit 0.
- Impact: none while the guard suite stays; the case's header ("nothing brings it back: the stale reaper, both claims") reads stronger than it is.
- Confidence: confirmed by mutation.
- Suggested fix: none required; optionally say in the comment that the claim filters are pinned by the guard suite.
- Live step implied: none.

### F-DBT-05-005 Guard CASE 6 orders the second batch itself, so it pins membership, not queue order

- Severity: info
- Aspect: tests
- Where: `supabase/tests/cancelled_orders_guard_test.sql:350-354` (CASE 6)
- Effective: yes
- What is wrong: `select array_agg(id order by sync_next_attempt_at) ... from public.claim_lazywait_sync_batch(100)` sorts the returned rows in the test, so the comparison with `array[v_second, v_ready, v_out, v_delivered]` proves which rows were taken, not the claim's order. The header says "in queue order". The first assertion (`claim_lazywait_sync_batch(1)` takes the oldest received order, `:346-349`) does pin the head of the order.
- Evidence: the quoted lines; the effective claim orders by `sync_next_attempt_at nulls first, created_at` inside the sub-select, which `RETURNING` does not preserve in any case.
- How to reproduce or confirm: read the two lines.
- Impact: none; ordering is pinned by the batch(1) assertion.
- Confidence: confirmed by reading.
- Suggested fix: none needed beyond wording.
- Live step implied: none.
