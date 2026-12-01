# DBT-16 findings: SQL test suites (operations health, ops signal, ops roles, cancellation)

Package files, all read in full from disk at the pinned tree (blobs match
`ledger.tsv`): `operations_health_center_test.sql` (1-340, 341-670, 671-1008),
`ops_change_events_test.sql` (1-165), `ops_roles_test.sql` (1-285),
`order_cancellation_integrity_test.sql` (1-313). For context, not as part of
this package: `.github/sql-ci/harness.sql` (25-80), `.github/sql-ci/run.sh`
(150-175), `.github/sql-ci/known-failing.txt` (whole file; none of these four
suites is quarantined), `supabase/functions/_shared/moyasar.ts` (196-270), and
the effective template definitions of `admin_set_order_status`,
`operations_health_snapshot_internal`, both `operations_health_overall_state`
overloads, `is_admin`, `is_staff`, `is_branch_operator`,
`emit_ops_change_event`, policy `oce_select_ops` and the five `signal_*`
triggers.

Method. Everything executed ran on the local socket Postgres in clones of
`sma_chain_template` named `audit_dbt_16_<n>`, all dropped afterwards. The
template was not modified. Nothing live was read or written.

- All four suites were run as `run.sh` runs them (`psql -X -v ON_ERROR_STOP=1
  -f`): all four exit 0.
- Mutants were applied to a fresh clone each and the target suite run:

| Mutant | Change                                                                                           | Suite(s)                                                                                       | Result                                  |
| ------ | ------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------- | --------------------------------------- |
| M1     | `is_admin()` drops `and public.jwt_has_aal2()`, keeps the word in a `--` comment                 | `ops_roles`, `staff_mfa_aal2`                                                                  | both survive                            |
| M1     | same                                                                                             | `customer_push_device_counts`, `payment_refund_visibility`, `server_input_bounds`              | all three killed (aal1 cases)           |
| M7     | `is_staff()` same change                                                                         | `ops_roles`, `staff_mfa_aal2`                                                                  | both survive                            |
| M7     | same                                                                                             | `admin_lazywait_sync_monitor`, `admin_loyalty_stats`, `advisor_fixes`, `rls_initplan_live_board_order_year` | all four killed                |
| M2     | policy `oce_select_ops` loses its `is_branch_operator(branch_id)` arm                            | `ops_change_events`                                                                            | survives                                |
| M3     | extra trigger emits an availability signal on every write                                        | `ops_change_events`                                                                            | killed by case 2 (control)              |
| M3b    | extra trigger emits a second availability signal on every real transition                        | `ops_change_events`                                                                            | survives                                |
| M4     | wrapper renames the `push` card id to `push_v2` (card count stays 10)                            | `operations_health_center`                                                                     | survives                                |
| M5     | wrapper renames job `account-deletion-processor` in `jobs` (job count stays 6)                   | `operations_health_center`                                                                     | survives                                |
| M6     | `admin_set_order_status` writes the earn-reversal ledger row only when the reversal is in full   | `order_cancellation_integrity`                                                                 | survives                                |

- Searches were checked on a known positive first: `ops_change_events` across
  `supabase/tests/*.sql` finds this package's own suite (and only it);
  `earn_pending` finds five suites, two of which also cancel orders;
  `jwt_has_aal2|aal2` finds eleven suites including `ops_roles_test.sql`.

### F-DBT-16-001 The earn-shortfall case cannot see a missing ledger row, so a cancellation that moves the balance without recording it passes

- Severity: medium
- Aspect: tests, money path (loyalty ledger), audit trail
- Where: supabase/tests/order_cancellation_integrity_test.sql:294-309 (CASE 7), against `public.admin_set_order_status` (effective body, earn-reversal insert)
- Effective: yes
- What is wrong: CASE 7 reads the two compensation rows with `select points, reason into v_earn_row, v_reason ... where reason like 'Cancelled order earn reversal:%'` and `select points into v_refund_row ...`, then asserts `if v_earn_row <> -2 or v_refund_row <> 40` and `if v_reason not like '%shortfall=8%'`. When the earn-reversal row does not exist, both variables are NULL, both comparisons are NULL, and neither `if` fires. The only surviving guard is the profile balance at :301, which a change that still updates `profiles.loyalty_points` but skips the ledger insert satisfies. The case's own message (:308, "earn shortfall not recorded in reason") names exactly the property that is not enforced.
- Evidence: :304 `if v_earn_row <> -2 or v_refund_row <> 40 then`; :307 `if v_reason not like '%shortfall=8%' then`. Mutant M6 wrapped the effective earn-reversal `insert into public.loyalty_transactions` in `if v_earn_reversed = v_earn_requested then ... end if;` (full reversals, as in CASE 4, still write their row). Applied to a clone (`prosrc like '%MUTANT%'` returned `t`) and the suite exited 0.
- How to reproduce or confirm: clone the template, extract `pg_get_functiondef` of `admin_set_order_status`, apply the M6 edit, run `psql -X -v ON_ERROR_STOP=1 -f supabase/tests/order_cancellation_integrity_test.sql`; exit 0. Drop the clone.
- Impact: a regression in the cancellation path that leaves `profiles.loyalty_points` lower than the sum of the customer's ledger rows (points removed with no `adjustment` row and no recorded shortfall) reaches the default branch green. The ledger is the only explanation an operator or customer has for a balance change.
- Confidence: confirmed (mutant survives).
- Suggested fix: compare with `is distinct from`, assert `count(*) = 1` for each reason prefix before reading, and assert that the customer's ledger sum equals the profile balance after cancellation.
- Live step implied: none (test-only change).

### F-DBT-16-002 Health-center assertions that look a card or job up by id pass when the lookup finds nothing

- Severity: low
- Aspect: tests, monitoring correctness
- Where: supabase/tests/operations_health_center_test.sql:220-231, :404, :416, :428, :444, :457, :472, :483, :494, :521, :539, :557, :580, :603, :675-764, :811-862, :902-987
- Effective: yes
- What is wrong: each case selects `x->>'state'` (or a `details` counter) from the element whose `id` or `job_name` matches, then tests it with `=`, `<>` or `in (...)`. A missing element yields NULL and every such test is NULL, so the case passes. The suite only proves existence for the `payment` and `order_integrity` cards (:166-175) and the array lengths (:110, :117); a renamed card or job keeps the lengths. `pg_temp.expect_payment` (:262-278) is the one helper written NULL-safe (`is distinct from`), so the Moyasar cases are not affected. Separately, the SMTP whitespace case (:477-485) uses spaces only, so it does not reach the email card's `E' \t\n\r\f\v'` trim divergence recorded as F-DBM-32-005.
- Evidence: :416 `if st <> 'not_configured' then`; :902 `if dlv <> 1 or evt <> 0 then`; :675 `if st_job <> 'healthy' then`. Mutant M4 (wrapper over the real summary that renames the `push` card id) and M5 (renames the `account-deletion-processor` entry in `jobs`) each left the suite at exit 0, so the push section's 11 cases and the job-level checks of the cron section's cases 1 and 3-8 ran without testing anything.
- How to reproduce or confirm: on a clone, rename `operations_health_summary()` to `ohs_orig`, create a SECURITY DEFINER wrapper returning `ohs_orig()` with the push card's `id` replaced, grant it to `authenticated`, run the suite; exit 0.
- Impact: a regression that drops or renames a health card or cron projection (for example the push card the console reads by id) would not be caught; the console would show nothing for that subsystem while CI stays green. Monitoring only; no money or access path.
- Confidence: confirmed (both mutants survive).
- Suggested fix: assert the element exists before testing its state, or compare with `is distinct from` throughout, as `expect_payment` already does; add a vertical-tab and letter-v host case to the SMTP block.
- Live step implied: none.

### F-DBT-16-003 The overall-state matrix tests the four-argument overload nothing calls

- Severity: low
- Aspect: tests, dead code
- Where: supabase/tests/operations_health_center_test.sql:19-21, :38-43, :49-73, :814; `public.operations_health_overall_state(text,text,text,text)` vs `(text,text,text,text,text)`
- Effective: yes
- What is wrong: every call in this suite names the four-argument overload. On the template the only caller of either overload is `operations_health_snapshot_internal`, which calls the five-argument one (`v_overall_state := public.operations_health_overall_state(v_lazywait_state, v_integrity_state, v_ad_state, v_database_jobs_state, v_of_state)`). The four-argument copy is the dead overload recorded as F-DBM-07-005, so the matrix (healthy, degraded, unavailable to degraded, failing, configuration_error precedence) and the case-1 "first-run must not make overall state failing" check at :814 test code that never runs. The live overload's matrix over its first four arguments is not exercised here; `order_flow_health_card_test.sql:121-131` covers only its fifth argument. The case at :67-70 also repeats the inputs of :51 with a weaker predicate (`= 'failing'`), so it adds nothing.
- Evidence: `select proname from pg_proc where prosrc ~ 'operations_health_overall_state\(' and pronamespace='public'::regnamespace` returned only `operations_health_snapshot_internal`; its body at the call site passes five arguments. Both overloads exist (`md5(prosrc)` 2ddcc802085b / be06761d28b0).
- How to reproduce or confirm: the query above on a template clone. Dropping the four-argument overload on a clone (done) makes this suite raise `operations_health_overall_state() missing` from the :11 block, and also makes `order_flow_health_card_test.sql` fail at its :139, which calls the four-argument form too; no product code fails, because nothing else calls it.
- Impact: a precedence error introduced in the live five-argument function (for example `unavailable` no longer degrading) would not be caught by this suite.
- Confidence: confirmed.
- Suggested fix: point the matrix and :814 at the five-argument overload, and drop the four-argument one in a migration (F-DBM-07-005).
- Live step implied: dropping the overload is a migration apply (owner approval under CLAUDE.md §5); the test change alone needs none.

### F-DBT-16-004 The AAL2 wiring check is a substring test a comment satisfies

- Severity: low
- Aspect: tests, authorization
- Where: supabase/tests/ops_roles_test.sql:49-70
- Effective: yes
- What is wrong: the case asserts `position('jwt_has_aal2' in v_admin_def) = 0` (and the same for `is_staff`) over `pg_get_functiondef`, which includes comments in a SQL-language body. A body that no longer calls the helper but mentions it in a comment passes. This is the §3.2 "a position() check a comment can satisfy" pattern; `staff_mfa_aal2_test.sql:36-40` uses the same check. The behaviour is guarded elsewhere, which is why this is low: M1 is killed by `customer_push_device_counts`, `payment_refund_visibility` and `server_input_bounds`, and M7 by four suites, all through their aal1 cases. The negative checks at :64-69 have the opposite weakness (a harmless comment mentioning the helper fails them).
- Evidence: :57 `if position('jwt_has_aal2' in v_admin_def) = 0 then`. M1 `create or replace function public.is_admin() ... as $f$ -- formerly: and public.jwt_has_aal2()` followed by `select coalesce(public.current_app_role() = 'admin', false);` left both `ops_roles` and `staff_mfa_aal2` at exit 0.
- How to reproduce or confirm: apply M1 to a clone and run both suites (exit 0), then run `customer_push_device_counts_test.sql` (fails at CASE 3, "an admin at aal1 got ...").
- Impact: none on its own while the behavioural aal1 suites stay; the case would give false assurance if those were removed or quarantined.
- Confidence: confirmed.
- Suggested fix: strip comments before the check, or replace it with a behavioural case that overrides `jwt_has_aal2()` to false inside the transaction.
- Live step implied: none.

### F-DBT-16-005 The ops-signal suite does not test what its headings claim for branch operators, duplicates or customers, and five emitter paths have no test

- Severity: low
- Aspect: tests, authorization, realtime data exposure
- Where: supabase/tests/ops_change_events_test.sql:32-68, :105-139; triggers `signal_modifier_availability_change`, `signal_variant_availability_change`, RPCs `request_branch_delivery_pause`, `resolve_branch_delivery_request`, `cancel_branch_delivery_request`, and the prune branch of `emit_ops_change_event`
- Effective: yes
- What is wrong: (a) the branch-operator check (:133-137) counts rows from OTHER branches and requires zero, so a policy that shows the operator nothing passes; M2 (policy without its `is_branch_operator` arm) survives. (b) the heading at :32 says each transition "emits exactly one signal", but the case reads only the latest row (:45) and checks `count > n_before` (:65); M3b (a second signal per transition) survives. (c) the heading at :105 says "anon and customers no", but no customer is impersonated; the effective policy `oce_select_ops` (`is_staff() OR is_call_center() OR (branch_id IS NOT NULL AND is_branch_operator(branch_id))`) does deny customers, so this is a gap, not a defect. (d) `emit_ops_change_event` is called by eight functions; this suite drives three (`signal_availability_change`, `signal_delivery_change`, `signal_area_change`). The modifier and variant triggers, the three `delivery_request` RPCs, and the `if v_id % 500 = 0 then delete ... interval '1 day'` prune are exercised by no suite.
- Evidence: :135 `if v_other <> 0 then`; `grep -ln ops_change_events supabase/tests/*.sql` returns only this file; `select proname from pg_proc where prosrc ilike '%emit_ops_change_event%'` lists the eight callers.
- How to reproduce or confirm: apply M2 or M3b (Method table) to a clone and run the suite; exit 0 in both.
- Impact: a regression that blanks the branch console's live feed, doubles its refresh traffic, or stops the modifier, variant or delivery-request signals would pass CI. The prune branch growing the broadcast table without bound would too. No data beyond a branch id and a kind is at stake.
- Confidence: confirmed for (a), (b) and (d); (c) is a gap whose effective behaviour was read from the policy, not executed as a customer.
- Suggested fix: assert the operator sees at least the own-branch signals emitted in case 1, assert `count = n_before + 1` per transition, add a customer impersonation, and add one case per remaining emitter plus a prune case.
- Live step implied: none.

### F-DBT-16-006 The cancellation fixture says place_order writes an `earn` row; it writes `earn_pending`

- Severity: low
- Aspect: truth of comments, tests
- Where: supabase/tests/order_cancellation_integrity_test.sql:65-78, :278-284
- Effective: yes
- What is wrong: the comment at :67-69 says the fixture used to omit "the 'earn' row that place_order always writes alongside" `loyalty_points_earned`, and at :73-74 that adding it "makes the fixture a faithful post-placement state". Since the `loyalty_earn_on_settlement` migration (2026-09-18 version), `place_order` and `insert_order_from_snapshot` write `earn_pending` at placement, and an `earn` row exists only after delivery promotes it. A `received` order carrying a credited `earn` row is therefore a legacy shape (an order placed before that change), not what placement produces today. The cases are still worth keeping, because such orders exist, but the comment misdescribes what they model. The current shape (cancel with `earn_pending`) is covered by `loyalty_earn_on_settlement_test.sql` CASE 7 (:309-334), not by this suite.
- Evidence: template query `select proname, prosrc ~ '''earn_pending''', prosrc ~ ', ''earn'',' from pg_proc where proname in ('place_order','insert_order_from_snapshot')` returned `t|f` for both; the effective `admin_set_order_status` cancellation sums `type = 'earn'` only.
- How to reproduce or confirm: the query above on a template clone.
- Impact: a reader is told this suite covers the normal cancellation of a freshly placed order; it covers the legacy one.
- Confidence: confirmed.
- Suggested fix: reword the two comments to say the fixture models an order whose earn was already credited (placed before the change, or promoted), and point to the suite that covers `earn_pending`.
- Live step implied: none.

### F-DBT-16-007 Cancellation idempotency and the admin-only gate are tested only for the easy case

- Severity: info
- Aspect: tests, concurrency, authorization
- Where: supabase/tests/order_cancellation_integrity_test.sql:83-104 (CASE 1), :202-228 (CASE 5); `admin_set_order_status`
- Effective: yes
- What is wrong: CASE 5 proves that a second, sequential `cancelled` call is a no-op. The function's own comment says the `for update` row lock is "the idempotency fence ... a concurrent second caller waits", and the harness hands every suite a `test.dblink_conninfo` for exactly this kind of two-session case (`run.sh:150-165`), but no session here races a second cancellation. CASE 1 ("remains admin-only") impersonates only a customer; an accountant, a branch operator and a call-centre account, which hold `authenticated` and pass other staff predicates, are not tried. The effective gate is `if not public.is_admin()`, so the behaviour is right; it is the test that is narrow.
- Evidence: :92-99 customer call only; the template body opens with `if not public.is_admin() then raise ... using errcode = '42501'` and `select * into v_order from public.orders where id = p_order_id for update;`.
- How to reproduce or confirm: read the suite against the effective body; no execution needed.
- Impact: none today; a gate widened to `is_staff()` or `is_ops_operator()`, or a lock removed, would not be caught by this suite.
- Confidence: confirmed (by reading).
- Suggested fix: add a dblink two-session double-cancel case and denial cases for accountant, branch operator and call centre.
- Live step implied: none.

## What could not be verified

- Whether `supabase_realtime` in Production publishes `ops_change_events` and
  none of the three data tables (:141-163): the harness creates the publication
  in `bootstrap.sql`, so the case runs locally, but Production was not read.
- Whether the real `jwt_has_aal2()` would change any outcome in
  `ops_roles_test.sql`: the harness stubs it to `true` (`harness.sql:61-67`),
  so the AAL1 behaviour of the carve-out predicates was not executed.
- Real pg_cron behaviour behind the cron cases (`status = 'running'` with a
  null `end_time`): the harness `cron.job_run_details` is a plain table and the
  suite writes it directly.
