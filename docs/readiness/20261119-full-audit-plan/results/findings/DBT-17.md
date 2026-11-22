# DBT-17 findings

Package: four SQL suites, `order_confirmation_state_machine_test.sql`,
`order_flow_alert_condition_test.sql`, `order_flow_health_card_test.sql` and
`order_integrity_stranded_health_test.sql`. Each was read in full, line 1 to
the last, from the pinned working copy.

Execution: every suite was run the way `.github/sql-ci/run.sh` runs it
(`psql -X -q -v ON_ERROR_STOP=1`, one clone of `sma_chain_template` per suite,
`test.dblink_conninfo` pointing at that clone). All four pass unmodified. Then
each suite was run against mutated clones. In each mutant, one function was
renamed and replaced by a wrapper, or one policy was altered, so that a single
property the suite claims to pin was broken. Positive controls (mutants that
change a value rather than remove it) were run as well, to show that the suite
does detect a break of that shape. Every clone was dropped afterwards
(`audit_dbt_17_*`), and the template was never written to.

No critical or high findings.

### F-DBT-17-001 No suite fails when the refund ledger's read policy is opened to every signed-in user

- Severity: medium
- Aspect: tests, authorization, data
- Where: supabase/tests/order_confirmation_state_machine_test.sql:496-520 (security block); the policy under test is `order_refunds_staff_read` on `public.order_refunds`, created at supabase/migrations/20260724120000_order_confirmation_state_machine.sql:159-160
- Effective: yes (the suite runs in CI today, and the policy it fails to pin is the effective one)
- What is wrong: the block's comment says "the refund ledger is never readable by a plain customer" (lines 499-500). It asserts only that `anon` lacks SELECT (line 509), that `authenticated` lacks INSERT and UPDATE (lines 511-513), and that at least one policy exists (lines 515-517: `if n < 1 then raise`). `authenticated` does hold table-level SELECT, so what keeps a customer out is the policy's `USING` clause alone (`is_staff()`), and nothing asserts that clause. A policy with `using (true)` satisfies `n >= 1`.
- Evidence: on the chain clone, `has_table_privilege('authenticated','public.order_refunds','select')` returned `t`. `pg_policies` holds one row, `order_refunds_staff_read | {authenticated} | SELECT | is_staff()`. Mutant: `alter policy order_refunds_staff_read on public.order_refunds using (true);`. As a customer role (`set local role authenticated`, `test.auth_uid` set to a non-staff id), one seeded refund row became visible: baseline count 0, mutant count 1. With that mutant, 19 suites still pass with exit 0. They are every suite that names `order_refunds` (`refund_cancelled_paid_orders`, `cancelled_orders_guard`, `export_my_data`, `order_refund_claim_liveness`, `loyalty_reason_no_order_number`, `payment_refund_visibility`, `advisor_fixes`, `refund_retry_backoff`, `moyasar_only_payments`, this one), plus every suite that reads `pg_policies` or contains `using (true)` (`anon_role_helper_exposure`, `admin_push_subscriptions`, `admin_push_closure_notifications`, `db_advisor_hardening`, `branch_availability_snooze`, `drop_push_devices_admin_select`, `rls_initplan_live_board_order_year`, `checkout_session_address_fk`).
- How to reproduce or confirm: clone `sma_chain_template`, run the `alter policy` above, then run the suite with `psql -X -v ON_ERROR_STOP=1 -f`. It exits 0.
- Impact: refund rows carry order ids, amounts and provider references. A migration that loosened this policy, or replaced it with a broader one, would pass every SQL gate, and every signed-in customer could then read every customer's refund ledger. That is the cross-account exposure class of §3.3, which would be critical if it shipped. Nothing is exposed today: the effective policy is staff-only.
- Confidence: confirmed (executed locally, 19 suites). Suites that neither name `order_refunds` nor inspect policies were not run against the mutant; they cannot plausibly target it.
- Suggested fix: assert the outcome, not the count. Seed a refund row, `set local role authenticated` as a non-staff customer, and require that zero rows are visible. Pin the policy's role and qual as well, as other suites do for their tables.
- Live step implied: none (test-only change).

### F-DBT-17-002 Assertions written as `x <> 'expected'` pass when the field under test is missing, in all four suites

- Severity: low
- Aspect: tests, truth of comments
- Where: supabase/tests/order_confirmation_state_machine_test.sql:198-232, 282-309, 328, 431-447 (`<>` on RPC results and jsonb fields; `if finalize(...)` and `if not finalize(...)` on a possibly-NULL boolean at 435 and 443); supabase/tests/order_flow_alert_condition_test.sql:101-107, 124-129, 145-149, 205-236 (case 8); supabase/tests/order_flow_health_card_test.sql:285-295 (case 8); supabase/tests/order_integrity_stranded_health_test.sql:69-79, 116-122
- Effective: yes
- What is wrong: in SQL, `NULL <> 'x'` evaluates to NULL, and `if NULL then raise` does not raise. A function that stops emitting a key therefore passes every assertion written this way. §3.2 names this exact trap. The same package shows that the authors know the safe form: `pg_temp.expect_state` uses `is distinct from` (order_confirmation_state_machine_test.sql:60), and stranded case 1 wraps its value in `coalesce(..., -1)` (order_integrity_stranded_health_test.sql:47). Elsewhere neither form is used.
- Evidence: each mutant below wraps the real function and removes one key. The unmodified suite still exits 0 against it:
  - `request_customer_pos_resend` returning its result `- 'outcome'` (with `'state'` forced to `verifying_with_branch`), and separately `- 'state'`: the state-machine suite passes. No outcome check at lines 282, 296, 309 or 328 fires.
  - `operations_alerts_derive` dropping `safe_evidence` from `order_flow` conditions: the alert suite passes. In case 8 the key loop runs over zero keys, the figures check at 214-216 evaluates `NULL or NULL or NULL`, and `NULL ? 'safe_error_code'` is NULL. The comment at line 213 says "The numbers must actually arrive".
  - `operations_health_snapshot_internal` returning its result `- 'critical_systems'`: health-card case 8 passes.
  - `order_integrity_health_summary` returning its result `- 'oldest_stranded_order_at'`: stranded case 3 passes, although its message reads "oldest stranded timestamp missing/wrong" (line 121). The same function returning its result `- 'stranded_missing_mapping_count' - 'stranded_dead_letter_count'`: cases 2 and 3 pass, because `false or NULL` is NULL.

  Positive controls fail as they should: forcing `oldest_stranded_order_at` to `now()`, `open_branches` to 0, or `critical_systems` to `["lazywait"]` makes the relevant case raise.
- How to reproduce or confirm: on a clone, `alter function public.order_integrity_health_summary() rename to ohs_orig; create function public.order_integrity_health_summary() returns jsonb language sql as $$ select public.ohs_orig() - 'oldest_stranded_order_at' $$;`, then run the stranded suite. It exits 0.
- Impact: a regression that drops a field the customer app or the console reads is not caught by these suites. The fields include the resend response's `outcome`, the alert evidence figures and the stranded-order timestamp. Today the effective functions emit every one of these fields, so nothing is wrong in production.
- Confidence: confirmed (six survivor mutants and three positive controls, executed locally).
- Suggested fix: compare with `is distinct from`, or fail explicitly when the value under test is NULL, as `expect_state` does.
- Live step implied: none.

### F-DBT-17-003 The resend budget is never exercised through the customer action, although the comment says the fourth press is refused

- Severity: low
- Aspect: tests, truth of comments, concurrency and idempotency
- Where: supabase/tests/order_confirmation_state_machine_test.sql:323-333 (`-- Exhaust the budget: three accepted resends, the fourth refused.`)
- Effective: yes
- What is wrong: the loop makes attempts 2 and 3 and then checks `pos_customer_retry_count = 3`. No fourth `request_customer_pos_resend` call is made, so the refusal the comment claims is never asserted. `attempt_limit_reached` is asserted only against `customer_pos_resend_eligibility` (line 231), and the action does not call that function (F-DBT-17-004).
- Evidence: mutant that removes the `coalesce(p_retry_count,0) >= public.customer_pos_resend_limit()` arm from the effective `customer_manual_pos_resend_eligibility`, the function `request_customer_pos_resend` really calls (`v_elig := public.customer_manual_pos_resend_eligibility(...)`; `if v_elig <> 'eligible' then ... return ... 'unavailable'`, read with `pg_get_functiondef` on the clone). Under that mutant, a direct call for a paid dead-letter order with `pos_customer_retry_count = 3` returned `accepted`. This suite, `manual_only_pos_resend_test`, `lazywait_requeue_test`, `cancelled_order_followups_test` and `cancelled_orders_guard_test` all still exit 0. `grep -rln attempt_limit_reached supabase/tests/` finds only `lazywait_requeue_test.sql`, which tests `lazywait_requeue_eligibility`, and this file.
- How to reproduce or confirm: as above, on a clone of the template.
- Impact: a regression that drops or loosens the per-order customer resend cap would pass the SQL gate. The cap limits how many times a customer can push a failed order back to the POS queue. Partial guard: `apps/mobile/src/features/orders/orderConfirmationSqlParity.test.ts:255-264` pins the clause text of the latest migration's `customer_manual_pos_resend_eligibility`. It is a source-text check. It cannot see a change in how `request_customer_pos_resend` uses the result.
- Confidence: confirmed (executed locally).
- Suggested fix: after the loop, reset the order to `dead_letter` once more, call the action a fourth time, and assert `outcome = 'unavailable'` and an unchanged counter.
- Live step implied: none.

### F-DBT-17-004 The ELIGIBILITY block tests a function nothing calls, and pins a rule the live path no longer has

- Severity: low
- Aspect: tests, dead and duplicate code, truth of comments
- Where: supabase/tests/order_confirmation_state_machine_test.sql:191-235 (`customer_pos_resend_eligibility`, nine arguments), especially 221-222 (`'auto_retry_pending'`); the function is defined at supabase/migrations/20260724120000_order_confirmation_state_machine.sql
- Effective: yes (the block runs; the function it targets still exists and is executable by `authenticated`)
- What is wrong: since `20260813143000_manual_only_pos_resend`, `request_customer_pos_resend` calls `customer_manual_pos_resend_eligibility`, which has eight arguments, no `p_next_attempt_at` and no `auto_retry_pending` arm. The block heading `-- ---- D. customer_pos_resend_eligibility(): proven-not-sent only` presents the old function as the rule. Its case at 221-222 asserts that a failed order with a future retry time is "not resendable". On the live path that same shape is `eligible`, which agrees with the suite's own derivation case at 108-110 ("legacy future retry time is ignored"). So the file asserts two contradictory policies, and only one of them is the code that runs.
- Evidence: `select p.proname from pg_proc p where p.prosrc ilike '%customer_pos_resend_eligibility(%'` on the clone returns no rows. The same query with `customer_manual_pos_resend_eligibility(` returns `request_customer_pos_resend` (known positive). A repository-wide grep over `*.sql`, `*.ts` and `*.tsx` finds `customer_pos_resend_eligibility` only in its defining migration, this suite and the audit's own `results/dynamic/effective-schema.sql`. `has_function_privilege('authenticated', 'public.customer_pos_resend_eligibility(text,text,text,timestamptz,timestamptz,integer,text,text,text)', 'execute')` = `t`, and the same for `anon` = `f`.
- How to reproduce or confirm: the two queries above, on any clone of the template.
- Impact: a reader takes this block as the resend rule, and it is not. Changes to the live eligibility function are not tested here (see F-DBT-17-003). The dead function remains callable by signed-in users; it is a pure `stable` SQL function over its arguments, so it discloses nothing.
- Confidence: confirmed.
- Suggested fix: point the block at `customer_manual_pos_resend_eligibility`, with its eight arguments, and drop or invert the `auto_retry_pending` case. Separately, decide whether to drop the legacy function.
- Live step implied: dropping the legacy function would be a migration apply. The test change needs none.

### F-DBT-17-005 Fixture comment says the orders carry synthetic customer and branch ids without seeding; both are seeded, and replica mode also disables triggers

- Severity: info
- Aspect: truth of comments
- Where: supabase/tests/order_confirmation_state_machine_test.sql:255-257
- Effective: yes
- What is wrong: lines 255-256 read `FK checks are disabled for the fixture inserts (throwaway DB), so the orders can carry synthetic customer/branch ids without seeding profiles or branches.` The suite does seed both: a real branch at lines 37-39, and an auth user (and with it a profile) at line 254. `session_replication_role = replica` also suppresses every ordinary trigger on the insert, not only FK checks, and the later blocks depend on that: they insert terminal states and then drive transitions through normal updates (lines 365-366).
- Evidence: the lines quoted. The fixture rows use `'b0000000-0000-0000-0000-0000000000ff'`, the branch inserted at line 38.
- How to reproduce or confirm: read lines 37-39, 254-268.
- Impact: none at runtime. It could mislead someone who edits the fixtures.
- Confidence: confirmed.
- Suggested fix: reword the comment to say that replica mode bypasses insert triggers and FKs, and that the ids are real.
- Live step implied: none.
