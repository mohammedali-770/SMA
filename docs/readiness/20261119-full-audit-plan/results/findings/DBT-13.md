# DBT-13 findings: SQL test suites (loyalty reason, manual-only POS resend, menu display order, Moyasar begin attempt)

Package files, each read in full from disk at the pinned tree (blobs match
`ledger.tsv`): `supabase/tests/loyalty_reason_no_order_number_test.sql`
(1-250, 251-496), `supabase/tests/manual_only_pos_resend_test.sql` (1-48),
`supabase/tests/menu_display_order_test.sql` (1-180, 181-356),
`supabase/tests/moyasar_begin_attempt_test.sql` (1-240, 241-430, 431-709).

For context, not as part of this package: the effective bodies (dumped with
`pg_get_functiondef` / `prosrc` from clones of `sma_chain_template`) of
`admin_set_order_status`, `request_customer_pos_resend`,
`reorder_categories`, `reorder_products`, `begin_payment_attempt`,
`begin_session_attempt` (lines 14-70 of its body) and `insert_order_from_snapshot`
(loyalty lines); `supabase/migrations/20260724130000_loyalty_reason_no_order_number.sql:50-125`;
`supabase/migrations/20260724190000_loyalty_reason_history_safe.sql:30-70`;
`supabase/migrations/20260813143000_manual_only_pos_resend.sql:1-247`;
`supabase/migrations/20260827150000_menu_display_order.sql:25-55`;
`supabase/migrations/20260918120000_loyalty_earn_on_settlement.sql:575-595, 755-800`;
`.github/sql-ci/harness.sql:1-80`; `.github/sql-ci/run.sh:113-180`;
`.github/sql-ci/known-failing.txt` (in full; none of these four suites is
quarantined); `src/lib/api.ts:1240-1256` (the console caller of the reorder
RPCs); the policies and indexes on `payment_records`, `integration_sync_logs`,
`order_refunds` and `loyalty_transactions`.

Method. Everything executed ran on the local socket Postgres, in clones of
`sma_chain_template` named `audit_dbt_13_<x>`, dropped afterwards. The
template was not modified. Nothing live was read or written.

- Each suite run as `run.sh` runs it (`psql -X -v ON_ERROR_STOP=1 -f`): all
  four exit 0 with every case notice printed. They were run without
  `test.dblink_conninfo`; none of the four uses dblink.
- Mutants: the effective body with one textual substitution, asserted to match
  exactly once (script in the scratchpad, not in the repository), loaded into a
  fresh clone, then the suite run. Sibling suites were chosen with `grep -l`
  over `supabase/tests/*.sql` for the object name; each grep returned this
  package's own suite as a known positive.

| Mutant                                                                                                         | This package                                      | Siblings run                                                                                                                |
| -------------------------------------------------------------------------------------------------------------- | ------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------- |
| O1 `using (true)` SELECT policies for `authenticated` on payment_records, integration_sync_logs, order_refunds | survives loyalty_reason                           | survives advisor_fixes, cancelled_order_followups, cancelled_orders_guard, export_my_data, payment_refund_visibility        |
| O2 `using (true)` SELECT policy on loyalty_transactions                                                        | killed only by `limit 1` row order (E2 :452)      | not run                                                                                                                     |
| L2 promotion guard `not exists (earn)` made always true                                                        | survives loyalty_reason                           | survives loyalty_earn_on_settlement, loyalty_earn_snapshot_path                                                             |
| L5 trigger function renamed, SECURITY DEFINER, no search_path                                                  | survives loyalty_reason (G passes)                | not run                                                                                                                     |
| L6 fixed earn wording dropped from loyalty_safe_reason                                                         | killed by case B (:79-80)                         | not run                                                                                                                     |
| R1 resend leaves `sync_next_attempt_at` untouched                                                              | survives manual_only                              | survives cancelled_order_followups, order_confirmation_state_machine; killed by cancelled_orders_guard CASE 6 (claim order) |
| R2 terminal limit one attempt early                                                                            | survives manual_only                              | not run                                                                                                                     |
| R3 terminal rule ignores the may-have-sent marker                                                              | survives manual_only                              | not run                                                                                                                     |
| R4 resend skips the owner check                                                                                | survives manual_only                              | killed by cancelled_orders_guard CASE 3                                                                                     |
| R5 notification rewrite trigger dropped                                                                        | survives manual_only                              | survives lazywait_fencing, lazywait_presend_concurrency (dblink cases skipped), order_confirmation_state_machine            |
| M1 begin_payment_attempt cancelled-order check removed                                                         | survives moyasar_begin_attempt                    | survives moyasar_only_payments; killed by cancelled_orders_guard CASE 11                                                    |
| M3 race (unique_violation) branch reports `reused = false`                                                     | survives moyasar_begin_attempt                    | no suite calls these RPCs from a second session (grep for dblink in suites that name them: none)                            |
| M5 reorder_categories writes before its gate                                                                   | survives menu_display_order (case 2 still passes) | not run                                                                                                                     |
| M4 both one-active partial unique indexes dropped                                                              | survives moyasar_begin_attempt                    | survives cancelled_orders_guard, moyasar_only_payments, comp_members, refund_cancelled_paid_orders, drop_tap_payment_rpcs   |

### F-DBT-13-001 The customer-scan checks on payment_records, integration_sync_logs and order_refunds cannot fail, and no suite catches those tables being opened to every customer

- Severity: medium
- Aspect: tests, authorization, data
- Where: supabase/tests/loyalty_reason_no_order_number_test.sql:456-462 (case E2, do block at :412); policies `payment_records_staff_read`, `integration_sync_logs_staff_read`, `order_refunds_staff_read` (all `for select to authenticated using (is_staff())`)
- Effective: yes
- What is wrong: E2 asserts, as role `authenticated` with a customer's `auth.uid()`, that `select count(*)` on each of the three tables returns 0. The suite inserts no row into any of them, and nothing earlier in the transaction does either, so the count is 0 whatever the policies say. E2 also does not assert how many `loyalty_transactions` rows the customer sees; the scoping check is only that `limit 1` returns the expected text (:452-454), which depends on which row Postgres returns first.
- Evidence: the suite cut at line 406 plus `select count(*)` on the three tables and on loyalty_transactions gives `0|0|0|7` on a clone. Mutant O1 (adding `create policy … for select to authenticated using (true)` on all three tables; `authenticated` already holds table SELECT on each, checked with `has_table_privilege`) leaves this suite printing `CUSTOMER SCAN OK` and exiting 0, and leaves advisor_fixes, cancelled_order_followups, cancelled_orders_guard, export_my_data and payment_refund_visibility passing too: the six suites that touch these tables and use `set local role authenticated`. Mutant O2 (the same on loyalty_transactions) was caught at :453 only because `limit 1` happened to return another customer's redeem row (`Points redeemed on an order`).
- How to reproduce or confirm: clone the template; run the three `create policy … using (true)` statements; run the suite with `ON_ERROR_STOP=1`; exit 0.
- Impact: the header's E2 note says this "is the check that catches auto-exposure the application code never touches". It does not, for payment records, POS sync logs or refunds. A later policy change that let any signed-in customer read every payment record or refund would pass the SQL gate. The live policies are correct today; this is a missing guard on an access path to payment data, not an exposure.
- Confidence: confirmed by execution.
- Suggested fix: insert one row of another customer into each table before the scan (and one own loyalty row of a second customer), then assert the counts; assert the customer sees exactly its own loyalty row count.
- Live step implied: none.

### F-DBT-13-002 The SECURITY DEFINER / search_path contract in case G passes when the functions it names do not exist

- Severity: low
- Aspect: tests, authorization
- Where: supabase/tests/loyalty_reason_no_order_number_test.sql:475-481, :485-491 (case G, do block at :471)
- Effective: yes
- What is wrong: the first check aggregates offending functions with `string_agg` over `proname in ('place_order', 'insert_order_from_snapshot')` and raises only when the aggregate is not NULL, so a missing function passes. The two trigger-function checks are `if (select prosecdef … proname='set_loyalty_safe_reason') then` and `if (select …proconfig…) !~ 'search_path=public' then`: both are NULL when the function is absent, so neither raises. F2 checks the trigger by name (:327) but not which function it executes.
- Evidence: mutant L5 created `set_loyalty_safe_reason_v2()` as SECURITY DEFINER with no `search_path`, pointed `set_loyalty_transactions_safe_reason` at it and dropped the original. The suite printed `SECURITY CONTRACT OK` and exited 0.
- How to reproduce or confirm: as in the evidence, on a clone.
- Impact: a rewrite of the trigger under a new name could become a definer function with a mutable search path without this suite noticing. `place_order` is still covered indirectly because case C calls it; `insert_order_from_snapshot` is not.
- Confidence: confirmed by execution.
- Suggested fix: resolve each function with `to_regprocedure(...)` and raise when NULL; check the trigger's `tgfoid` rather than a name.
- Live step implied: none.

### F-DBT-13-003 Case C's "credited twice" check exercises the no-op early return, not the promotion guard, and its comment describes a rejection that does not happen

- Severity: low
- Aspect: tests, truth of comments, money (loyalty)
- Where: supabase/tests/loyalty_reason_no_order_number_test.sql:203-209 (case C, do block at :113); effective `public.admin_set_order_status` (`if p_status = v_order.status then return; end if;`, and the promotion `if v_earn_requested > 0 and not exists (select 1 … type = 'earn')`)
- Effective: yes
- What is wrong: the comment says "a repeated delivered transition must not credit twice" and the handler says `-- terminal-status rejection is fine`. A second `delivered` call is not rejected: the effective body returns silently at the no-op check before the promotion code. The `not exists (… 'earn')` idempotency guard is therefore never reached by this case. Separately, case C runs `place_order` with `test.is_admin = 'true'` still set from :31, so the harness's `current_app_role()` reports `admin` for the "customer"; `place_order` has no role reference today (checked: no `is_admin`/`is_staff`/`current_app_role` call in its body), so this does not change the result.
- Evidence: mutant L2 (`and not exists (` replaced by `and true or not exists (`) passes this suite, `loyalty_earn_on_settlement_test.sql` and `loyalty_earn_snapshot_path_test.sql`.
- How to reproduce or confirm: apply L2 to a clone and run the three suites.
- Impact: small. The guard is defence in depth, and the no-op return does prevent a second credit through this RPC. But the comment leads a reader to believe the earn-exists guard is tested, and no suite would notice it being removed.
- Confidence: confirmed by execution.
- Suggested fix: correct the comment; if the guard is meant to be pinned, seed an order that already has an `earn` row and a pending row, then deliver it once.
- Live step implied: none.

### F-DBT-13-004 The manual-only resend suite leaves four of its migration's rules unasserted

- Severity: low
- Aspect: tests, failure, concurrency (POS sync)
- Where: supabase/tests/manual_only_pos_resend_test.sql:20-34 (case 2, do block at :21), :36-47 (case 3, do block at :37); effective `public.request_customer_pos_resend`, `public.enforce_customer_manual_resend_limit`, `public.normalize_manual_pos_sync_notification` (20260813143000:191-210, :226-247)
- Effective: yes
- What is wrong: (a) case 2 is titled "A legacy future retry timestamp must not block the explicit customer action" but asserts only `outcome`, `lazywait_sync_state` and the counter; it does not assert that `sync_next_attempt_at` was reset or that the worker can now claim the order. (b) case 3 uses a retry count exactly at the limit (3) and never one below it, so the boundary is not pinned. (c) No case gives a failed order a `pos_create_attempted_at` marker at the limit, so the rule that an ambiguous may-have-sent order is not made terminal is untested. (d) The notification rewrite trigger (`pos_retrying` to `pos_failed`, migration step 6) is not exercised.
- Evidence: mutants R1 (drop `sync_next_attempt_at=now(),` from the resend), R2 (terminal at `limit - 1`), R3 (drop `and new.pos_create_attempted_at is null`) and R5 (drop the notification trigger) all pass this suite. R1 is caught elsewhere only by `cancelled_orders_guard_test.sql` CASE 6, through claim ordering; R5 also passes lazywait_fencing, lazywait_presend_concurrency and order_confirmation_state_machine. No suite names `normalize_manual_pos_sync_notification` or `enforce_customer_manual_resend_limit` (grep of `supabase/tests/*.sql`; the same grep finds `request_customer_pos_resend` in this suite as a positive).
- How to reproduce or confirm: apply each mutant to a clone and run the suite.
- Impact: R1 would leave a customer's resend queued but unclaimable until an old timestamp passes (the explicit action the migration exists to make immediate). R3 would turn an order that may already be at the POS into a terminal dead letter, which feeds refund/verification decisions. Neither regression would fail this suite.
- Confidence: confirmed by execution.
- Suggested fix: after the resend, call `claim_lazywait_sync_batch` and assert the order is claimed; add count 2 and count 3 with a marker; insert a `pos_retrying` notification for a failed order and assert it is stored as `pos_failed`.
- Live step implied: none.

### F-DBT-13-005 "Duplicate ranks are impossible" is contradicted by the suite's own case 8, which leaves two categories on one rank

- Severity: low
- Aspect: truth of comments, tests, correctness (menu order)
- Where: supabase/tests/menu_display_order_test.sql:13-18 (header), :260-275 (case 8, do block at :267); supabase/migrations/20260827150000_menu_display_order.sql:32-33 (`Ranks are assigned 1..N by ARRAY POSITION, so gaps and duplicates are impossible by construction.`); effective `public.reorder_categories`
- Effective: yes
- What is wrong: the suite header says ranks from array position are "what makes gaps and duplicate ranks impossible rather than merely unlikely". That holds for `reorder_products`, which refuses an incomplete list (case 10). `reorder_categories` accepts a partial list and leaves unnamed rows alone, which case 8 pins: after it, Sandwiches is 1 and both Meals and Sides are 2. It also silently ignores ids that are not categories (no case covers this). The migration records the category asymmetry as deliberate (20260827150000:39-45), but the "impossible by construction" sentences in the same migration and in the suite header were not narrowed to match.
- Evidence: the suite cut at line 275 plus `select string_agg(name_en||'='||sort_order, ',' order by sort_order, name_en)` over the three fixture categories returns `Sandwiches=1,Meals=2,Sides=2`.
- How to reproduce or confirm: as in the evidence, on a clone.
- Impact: small. A stale console tab that sends a partial category list produces tied ranks, and the displayed order then comes from the tie-break, which is the exact defect case 10 describes for products. The comments tell a reader it cannot happen.
- Confidence: confirmed by execution.
- Suggested fix: reword both comments to say the guarantee holds for products and for a complete category list; optionally assert in case 8 that the tie exists, so the behaviour is pinned on purpose.
- Live step implied: none.

### F-DBT-13-006 The double-invoice guard this suite calls load-bearing is never exercised concurrently, and neither of its barriers is asserted

- Severity: low
- Aspect: tests, concurrency, money (payment attempts)
- Where: supabase/tests/moyasar_begin_attempt_test.sql:10-13 (header), :93-125 (case 2, do block at :99), :157-201 (case 4, do block at :165); effective `public.begin_payment_attempt` and `public.begin_session_attempt` (the parent `for update` lock, and the `exception when unique_violation` branch); indexes `payment_records_one_active_idx`, `payment_records_one_active_session_idx`
- Effective: yes
- What is wrong: the header says the one-active-attempt guard "is the only thing standing between a repeated tap on Pay and a second live invoice". Cases 2, 4 and 8 test it sequentially, where the reuse `select` finds the first row before any insert, so neither real barrier is involved: the parent-row `for update` lock that serializes two concurrent calls, and the partial unique index that backs it (case 4's comment names the index but nothing asserts it). The `unique_violation` branch that returns the winner of a race is never reached.
- Evidence: mutant M4 (both unique indexes dropped) passes this suite and the five other suites that call either RPC (cancelled_orders_guard, moyasar_only_payments, comp_members, refund_cancelled_paid_orders, drop_tap_payment_rpcs). Mutant M3 (race branch reports `reused = false`) passes this suite. `grep -l dblink` over the suites that name either RPC returns nothing. `grep -l one_active supabase/tests/*.sql` returns nothing; the same grep for `provider_checkout_ref_idx` finds this suite, so the search works.
- How to reproduce or confirm: on a clone, `drop index public.payment_records_one_active_idx; drop index public.payment_records_one_active_session_idx;` then run the suite; exit 0.
- Impact: with both the lock and the index intact (true today, read from the effective bodies and `pg_indexes`), two concurrent taps cannot open two attempts. A refactor that removed the lock would rely on the index alone, and a migration that dropped or narrowed the index would pass every suite; together they would allow two live invoices for one order.
- Confidence: confirmed by execution for the survivals; the concurrent behaviour itself was not executed.
- Suggested fix: assert both indexes exist with their predicates, and add a dblink case that holds the order lock in a second session while the first calls the RPC.
- Live step implied: none.

### F-DBT-13-007 Case 11 is presented as closing loyalty multi-spend, but it tests only the attempt-time check; the paths that still double-spend are untested

- Severity: medium
- Aspect: tests, money (loyalty), truth of comments
- Where: supabase/tests/moyasar_begin_attempt_test.sql:14-15 (header: "without it, two live checkout sessions could each be paid with the same points"), :420-503 (case 11, do block at :428); effective `public.begin_session_attempt` (guard counts other sessions `s.status = 'pending_payment' and s.expires_at > now()`), `public.insert_order_from_snapshot` (`v_redeemed := least(v_redeemed, v_bal_start)`), `public.place_order` (no reference to `checkout_sessions`)
- Effective: yes
- What is wrong: the guard runs once, when an attempt is opened or reused. Case 11 frees the second session by setting `status = 'expired'` (:475), never by letting `expires_at` pass, and never spends the points through the cash path after an attempt is open. Both of those are confirmed double-spend paths already recorded by other packages: F-DBM-04-002, F-DBM-18-001 and F-DBM-27-001 (cash order through `place_customer_order` after the attempt is open, then the card payment is written with the full discount and a clamped deduction), and F-DBM-32-001 (the session's 30-minute window ends before its attempt's, so its points stop being counted while its invoice is still payable). This finding is about the test record, not a new defect: the suite and its header read as if the guard closes the case, and no suite exercises the clamp (`grep -rn "least(v_redeemed" supabase/tests/` finds nothing; the term `spent elsewhere` finds this suite's :481 as a positive).
- Evidence: effective bodies on a clone: `place_order` and `insert_order_from_snapshot` have no `checkout_sessions` reference (`position('checkout_sessions' in prosrc) > 0` is false for both, true for `begin_session_attempt`); `insert_order_from_snapshot` body lines 75-76 `select coalesce(loyalty_points, 0) into v_bal_start … for update; v_redeemed := least(v_redeemed, v_bal_start);`.
- How to reproduce or confirm: see the reproduction in F-DBM-27-001; for the test gap, note that case 11 has no step between opening the attempt and writing the order.
- Impact: loyalty points have cash value. The cited findings rate the underlying defect high; this suite would stay green through a fix that only touched the attempt-time guard, and its header discourages looking further.
- Confidence: confirmed (test coverage, by reading and grep); the underlying defect is confirmed by the cited packages, not re-executed here.
- Suggested fix: narrow the header claim; when the underlying defect is fixed, add cases for a cash redemption after the attempt is open and for a session past `expires_at` with a live attempt.
- Live step implied: none for the test; the cited findings carry their own.

### F-DBT-13-008 Several "nothing was written" checks cannot fail, because the refused call's writes are already rolled back by the exception block

- Severity: info
- Aspect: tests
- Where: supabase/tests/menu_display_order_test.sql:103-117 (case 2), :188-197 (case 5), :249-258 (case 7), :312-322 (case 10); supabase/tests/moyasar_begin_attempt_test.sql:470-472 (case 11), :547-549 and :565-567 (case 12), :669-671 (case 13); also moyasar_begin_attempt_test.sql:245-279 (case 6 accepts any error)
- Effective: yes
- What is wrong: each refused call is made inside a `begin … exception when … end` block (or a DO block with an exception handler). PL/pgSQL rolls back everything done inside such a block when it catches an error, so a function that wrote and then raised leaves nothing behind, and the follow-up "the refused call still wrote" check can only see unchanged state. The real property (a refused call does not succeed) is already enforced by the raise inside the first block. Case 6 counts any error as "blocked", so it cannot tell the intended refusal from an unrelated failure; case 1 shows the happy path works, which limits the risk.
- Evidence: mutant M5, `reorder_categories` with `update public.categories set sort_order = 99 where id = any(p_ids);` inserted before its `is_admin()` gate, passes the menu suite: case 2's refusal is still caught and its write is rolled back with it, so the "Nothing moved" check at :104-117 sees the original ranks. The PostgreSQL rule is that an exception caught by a PL/pgSQL block rolls back that block's subtransaction.
- How to reproduce or confirm: apply M5 to a clone and run the menu suite; exit 0.
- Impact: none on correctness; the checks are counted as evidence they cannot provide.
- Confidence: confirmed by execution (M5) for the menu suite; by the same semantics for the Moyasar checks.
- Suggested fix: drop the redundant checks or label them; in case 6 assert the SQLSTATE and message, as cases 11 to 13 already do.
- Live step implied: none.
