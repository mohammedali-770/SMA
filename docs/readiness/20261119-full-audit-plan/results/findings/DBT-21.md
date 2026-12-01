# DBT-21 findings

Package: five SQL suites, `platform_rollup_suppression_test.sql`,
`product_variants_guest_read_test.sql`, `promo_disclosure_test.sql`,
`prune_operational_run_history_test.sql` and
`refund_cancelled_paid_orders_test.sql`. Each was read in full, line 1 to the
last, from the pinned working copy.

Execution: every suite was run the way `.github/sql-ci/run.sh` runs it
(`psql -X -q -v ON_ERROR_STOP=1`, one clone of `sma_chain_template` per suite).
All five pass unmodified. The functions and policies each suite exercises were
read from the template with `pg_get_functiondef` and `pg_policy`. Mutants were
then applied to fresh clones, one property each, and the suites re-run. Every
clone (`audit_dbt_21_*`) was dropped afterwards and the template was never
written to.

| Mutant                                                                                                   | Suite(s) run                                                                       | Result                                           |
| -------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------- | ------------------------------------------------ |
| R1: severity filter `c ->> 'severity' = 'critical'` removed from `operations_alerts_apply_rollup_correlation` | `platform_rollup_suppression`                                                      | killed at case 11c (case 3 passes under it)      |
| R2: `'database_jobs'` removed from the correlation's driver list                                         | `platform_rollup_suppression`, `order_flow_alert_condition`, `operations_automation_cron_health` | survives all three (F-DBT-21-001)                |
| R3: `v_drivers <@ v_explained` changed to `&&` (any driver explained)                                   | `platform_rollup_suppression`                                                      | killed at case 10d                               |
| G1: `homepage_banners` read policy replaced by `is_active or public.is_staff()` for anon (empty table)  | `product_variants_guest_read`                                                      | killed at case 5 (42501)                         |
| G2: `product_variants` read policies replaced by `is_active or public.is_staff()` for anon, authenticated | `product_variants_guest_read`                                                      | killed at case 1 (42501), as the header claims   |
| P1: `validate_coupon` expired message made null and valid-path `discount_amount` made null               | `promo_disclosure`                                                                 | survives (F-DBT-21-004)                          |
| P1b: only the valid-path `discount_amount` made null                                                     | 7 suites that name coupons                                                         | killed by `checkout_preview_parity`, `comp_members` |
| P2: `campaigns_select_public` reduced to `using (code is null)`                                          | `promo_disclosure`; `discounts_campaigns`                                          | survives the first, killed by the second (F-DBT-21-005) |
| N1: cron keeper "newest success" arm removed                                                             | `prune_operational_run_history`                                                    | killed (case A)                                  |
| N2: cron keeper "newest completed run" arm removed                                                       | `prune_operational_run_history`                                                    | killed (case A)                                  |
| N3: integrity keeper "newest success by completed_at" arm removed                                        | `prune_operational_run_history`                                                    | survives (F-DBT-21-006)                          |
| N4: integrity keeper "newest success by started_at" arm removed                                          | `prune_operational_run_history`                                                    | survives (F-DBT-21-006)                          |
| N5: alerts window 30 days changed to 14 days                                                             | `prune_operational_run_history`                                                    | killed (case A)                                  |
| N6: cron batch order `order by d.runid` made `desc`                                                      | `prune_operational_run_history`                                                    | killed (case C)                                  |
| F1: `open_order_refund_record` amount `coalesce(v_pay.amount, new.total)` swapped to `coalesce(new.total, v_pay.amount)` | `refund_cancelled_paid_orders` and the 9 other suites naming `order_refunds` | survives all 10 (F-DBT-21-007)                   |
| F2: `open_order_refund_record` payment choice `order by confirmed_at nulls last` made `desc nulls last`  | the same 10 suites                                                                 | survives all 10 (F-DBT-21-007)                   |
| F3: both refund trigger bodies restored to their pre-`20261018120000` text                               | `refund_cancelled_paid_orders` with `ON_ERROR_STOP=0`                              | cases 1, 2 and 10 fail, every other case passes, as the header claims |

No critical or high findings.

### F-DBT-21-001 No suite exercises database_jobs as a rollup driver, so dropping it from the correlation's hard-coded driver list passes every rollup suite

- Severity: low
- Aspect: tests, dead and duplicate code
- Where: supabase/tests/platform_rollup_suppression_test.sql:48-227 (no case names `database_jobs`); the driver list is in `public.operations_alerts_apply_rollup_correlation(jsonb, jsonb)`, last defined in supabase/migrations/20260914120000_platform_rollup_suppression.sql
- Effective: yes (the suite is not in `.github/sql-ci/known-failing.txt`)
- What is wrong: the correlation names the rollup members in a literal list, `where s ->> 'id' in ('lazywait', 'order_integrity', 'account_deletion', 'database_jobs', 'order_flow')`, which must mirror the five arguments of `public.operations_health_overall_state(p_lazywait, p_order_integrity, p_account_deletion, p_database_jobs, p_order_flow)`. The suite exercises `order_flow` (cases 1, 2, 8, 10), `account_deletion` (5, 8, 10d), `lazywait` (10) and `order_integrity` (11), but never `database_jobs`. Nothing asserts the parity of the two lists either.
- Evidence: `grep -n database_jobs supabase/tests/platform_rollup_suppression_test.sql` returns nothing; the same grep finds `database_jobs` in the template body of the correlation function (known positive). Mutant R2 (`'database_jobs', 'order_flow'` replaced by `'order_flow'`): `platform_rollup_suppression`, `order_flow_alert_condition` and `operations_automation_cron_health` all exit 0.
- How to reproduce or confirm: on a clone, dump `pg_get_functiondef('public.operations_alerts_apply_rollup_correlation(jsonb,jsonb)'::regprocedure)`, remove `'database_jobs', ` from the driver list, apply, run the three suites.
- Impact: if the list drifts, a failing `database_jobs` would again produce the duplicate platform critical this migration removed (the rollup survives as "unexplained by construction"). That is alert noise, not silence; no alert is lost.
- Confidence: confirmed (executed).
- Suggested fix: add a `database_jobs` failing case, and a case that compares the driver list with the arguments of `operations_health_overall_state`.
- Live step implied: none (test-only change).

### F-DBT-21-002 Case 3's fixture never reaches the severity filter it describes

- Severity: info
- Aspect: tests, truth of comments
- Where: supabase/tests/platform_rollup_suppression_test.sql:85-92 (case 3)
- Effective: yes
- What is wrong: case 3 is headed "A WARNING MUST NOT SILENCE A CRITICAL" and uses `overall_state = 'failing'` with `order_integrity` in state `degraded`. The correlation only treats a subsystem as a driver when its state equals `overall_state` (`and s ->> 'state' = v_overall`), so there are no drivers, and the function returns early at `if v_drivers is null or cardinality(v_drivers) = 0 then return p_conditions;`. The severity filter is never evaluated. The snapshot is also not one `operations_health_overall_state` can produce (a degraded subsystem alone yields `degraded`, not `failing`).
- Evidence: mutant R1 (severity filter removed) passes cases 1 to 10d and is killed only at 11c (`case 11c: only a WARNING explained the rollup and it was suppressed anyway`). Case 11c, not case 3, is the guard for the severity rule.
- How to reproduce or confirm: apply R1 on a clone and run the suite; the first failure is 11c.
- Impact: none today, because 11c covers the property. A reader trusting case 3's heading would credit it with a guard it does not provide.
- Confidence: confirmed (executed).
- Suggested fix: make case 3's subsystem a driver that emits only a warning (as 11c does), or retitle it as the "no driver" case.
- Live step implied: none.

### F-DBT-21-003 The guest-read suite's staff case and anon sweep rely on harness stand-ins and skip views and revoked grants

- Severity: info
- Aspect: tests, authorization
- Where: supabase/tests/product_variants_guest_read_test.sql:131-150 (case 4), 159-187 (case 5)
- Effective: yes
- What is wrong: case 4 sets `test.is_staff` and expects inactive tiers to be visible. On the chain this works only because the harness replaces `public.current_app_role()` (it reads `test.is_staff` and returns `accountant`) and `public.jwt_has_aal2()` (body `select true;`). The AAL2 half of `is_staff()` in the policy `product_variants_select_inactive_staff`, `((NOT is_active) AND is_staff())`, is therefore not exercised. Case 5 enumerates only relations of kind `r` or `p` where anon already holds `SELECT`, so a view the guest menu reads, or a menu table whose anon `SELECT` grant is revoked, is not covered by the generic sweep (cases 1 and 2 still cover `product_variants` and `products`).
- Evidence: template bodies of `current_app_role` and `jwt_has_aal2` as quoted above. Case 5 filter: `and c.relkind in ('r', 'p')` and `and has_table_privilege('anon', c.oid, 'SELECT')` (lines 169 and 172). The sweep is real: mutant G1 on the empty `homepage_banners` table is killed with `42501: permission denied for function is_staff`, because a function's EXECUTE privilege is checked when the qual is initialised, not per row.
- How to reproduce or confirm: read the two harness functions on a clone; apply G1 and run the suite.
- Impact: none found; recorded so the harness difference is visible to the SQH-01 and X01 reviews.
- Confidence: confirmed for the harness stand-ins and the filter; the consequence is a coverage boundary, not a defect.
- Suggested fix: none required; optionally extend case 5 to views, and check anon `SELECT` on the named menu tables.
- Live step implied: none.

### F-DBT-21-004 promo_disclosure compares messages and amounts with `<>`, so a null message or a null discount passes

- Severity: low
- Aspect: tests, money and time
- Where: supabase/tests/promo_disclosure_test.sql:115, 121, 127, 138, 140 (coupons) and 176, 193, 202, 210, 218, 226, 237 (campaigns); functions `public.validate_coupon(text, numeric)` and `public.compute_campaign_discount(text, uuid, numeric, numeric, uuid)`
- Effective: yes
- What is wrong: checks such as `if r.valid or r.message <> 'Coupon has expired' then` and `if r.discount_amount <> 10 then` evaluate to null when the field is null, so the `raise` is skipped. The suite's own header (lines 14-18) says it compares field by field to stop drift; cases 1 and 4 do use `is distinct from`, the others do not. §3.2 names this exact shape.
- Evidence: mutant P1 (`'Coupon has expired'` replaced by `null::text`, and the valid path returning `null::numeric` for `discount_amount`) prints `promo_disclosure_test: ALL CASES PASSED` and exits 0. Mutant P1b (only the null discount) is killed elsewhere: `checkout_preview_parity` and `comp_members` exit 3 with `null value in column "discount_amount"`.
- How to reproduce or confirm: on a clone, apply P1 from `pg_get_functiondef('public.validate_coupon(text,numeric)'::regprocedure)` and run the suite.
- Impact: within this suite, a null refusal message (which the client would render as nothing) and a null discount on the success path pass. The money consequence is guarded by the two checkout suites, so the residual gap is the customer-visible message.
- Confidence: confirmed (executed).
- Suggested fix: use `is distinct from` for every message, code and amount comparison.
- Live step implied: none.

### F-DBT-21-005 Case 7 claims the campaigns policy hides inactive, future and expired rows, but every probed row is hidden by its code alone

- Severity: low
- Aspect: tests, authorization, truth of comments
- Where: supabase/tests/promo_disclosure_test.sql:244-267 (case 7, "half one"); policy `campaigns_select_public` on `public.campaigns`
- Effective: yes
- What is wrong: the effective policy is `(is_active AND (code IS NULL) AND ((starts_at IS NULL) OR (starts_at <= now())) AND ((ends_at IS NULL) OR (ends_at >= now())))`. All three campaigns case 7 probes (switched off, not started, expired; fixture lines 63-68) carry a code (`PDCOFF`, `PDCFUTURE`, `PDCEXPIRED`), so the `code IS NULL` conjunct hides them whatever the other three conjuncts say. The comment at 246-250 says the case asserts the policy and the RPC "line up" for those states.
- Evidence: mutant P2 (`drop policy campaigns_select_public ...; create policy campaigns_select_public on public.campaigns for select to anon, authenticated using (code is null)`) passes this suite. `discounts_campaigns_test.sql` kills it at line 159 (`RLS(anon): expected 9 visible`), so the policy itself is guarded.
- How to reproduce or confirm: apply P2 on a clone and run both suites.
- Impact: none on the effective policy, which another suite pins. Case 7's half one proves only the code arm.
- Confidence: confirmed (executed).
- Suggested fix: add codeless inactive, future and expired campaigns to the case-7 probe set.
- Live step implied: none.

### F-DBT-21-006 Prune suite: the two integrity "newest success" keepers are indistinguishable in the fixture, and case C calls the lowest runid "the oldest"

- Severity: low
- Aspect: tests, truth of comments
- Where: supabase/tests/prune_operational_run_history_test.sql:114-122 (integrity fixture), 250-271 (case C); function `public.prune_operational_run_history(integer)`, last defined in supabase/migrations/20261001120000_prune_operational_run_history.sql
- Effective: yes
- What is wrong: the watchdog keeper has four arms, two of which keep "the newest success", one by `completed_at` and one by `started_at`. Every fixture success completes two seconds after it starts, so both arms select the same row (the 45-day success) and either can be deleted without effect. The comment at 114-115 and the function header name only three keepers ("the newest run, the newest decisive run and the newest success"). In case C, `v_oldest` is `min(runid)` over the five rows inserted by `generate_series(100, 104)`; the lowest runid is the 100-day row, the newest of the five by `start_time`. The assertion therefore pins "lowest runid first", which is what the function does (`order by d.runid`), while its message says "the batch must take the oldest rows first".
- Evidence: mutants N3 and N4 each exit 0; N6 (`order by d.runid desc`) is killed by case C with `C: the batch must take the oldest rows first`. The pre-prune health summary shows `order-integrity-watchdog|failing`, so case A's `<> 'failing'` check at 227-230 is not vacuous here.
- How to reproduce or confirm: on a clone, remove either `r.status = 'success' and r.completed_at = (...)` or `r.status = 'success' and r.started_at = (...)` from the watchdog keeper and run the suite.
- Impact: if a health reader uses the `completed_at` ordering and a success's completion order differs from its start order (overlapping runs), dropping that arm would change the health card after a prune, and no suite would notice. In pg_cron and the watchdog, runid and start order normally agree, so case C's wording is the only defect on that side.
- Confidence: confirmed (executed); which ordering each health reader uses was not traced here.
- Suggested fix: seed one success whose `completed_at` order differs from its `started_at` order; rename case C's variable and message to "lowest runid".
- Live step implied: none.

### F-DBT-21-007 No suite pins which paid payment a cancellation refund targets, or that its amount comes from that payment

- Severity: low
- Aspect: tests, money and time
- Where: supabase/tests/refund_cancelled_paid_orders_test.sql:96-133 (case 1), 233-265 (case 7); function `public.open_order_refund_record()`, last defined in supabase/migrations/20261018120000_refund_cancelled_paid_orders.sql
- Effective: yes
- What is wrong: the header (lines 11-13) says case 1 checks "the captured payment's amount". The fixture makes the captured amount equal to the order total (both 25), so `coalesce(v_pay.amount, new.total)` and `coalesce(new.total, v_pay.amount)` cannot be told apart. The fixture also has a single paid row, so the choice `order by confirmed_at nulls last, created_at desc` (earliest confirmed first) is not pinned. Case 7's check `not in ('refunded', 'failed')` at line 259 would accept an order whose `refund_state` swapped from one to the other.
- Evidence: mutants F1 and F2 each pass this suite and all nine other suites that name `order_refunds` (`advisor_fixes`, `cancelled_orders_guard`, `export_my_data`, `loyalty_reason_no_order_number`, `moyasar_only_payments`, `order_confirmation_state_machine`, `order_refund_claim_liveness`, `payment_refund_visibility`, `refund_retry_backoff`).
- How to reproduce or confirm: on a clone, apply F1 (or F2) to `pg_get_functiondef('public.open_order_refund_record()'::regprocedure)` and run the ten suites.
- Impact: none reachable today through `confirm_order_payment`, which refuses an amount that differs from `orders.total` (`if p_amount is distinct from v_order.total then ... raise exception 'Payment amount % does not match order total %'`) and refuses a second payment on a paid order (`order_already_paid_by_another_payment`). Other writers of `payment_records` (the Moyasar Edge Functions) were not traced here. If either upstream guard changes, a wrong refund amount or target would pass every suite.
- Confidence: confirmed for the gap (executed); the upstream invariant was read from the template body of `confirm_order_payment(uuid,text,text,numeric,jsonb)` only.
- Suggested fix: in case 1, give the order total and the paid row different amounts and assert the refund equals the paid row; add a case with two paid rows if that state is reachable; in case 7, compare each order's `refund_state` with its own starting value.
- Live step implied: none.

## Not verified

- Whether every Edge Function writer of `payment_records` preserves the one-paid-row and amount-equals-total invariants F-DBT-21-007 relies on (outside this package; EFP packages).
- Which ordering (`completed_at` or `started_at`) each order-integrity health reader uses (F-DBT-21-006).
- How the suites behave on Supabase itself, as opposed to the harness's `current_app_role`, `jwt_has_aal2` and `auth.uid` stand-ins (SQH-01).
