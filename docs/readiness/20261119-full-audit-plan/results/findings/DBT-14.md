# DBT-14 findings: SQL test suites (Moyasar-only payments, alert email dispatch, alerts activation)

Package files, each read in full from disk at the pinned tree (blobs match
`ledger.tsv`): `supabase/tests/moyasar_only_payments_test.sql` (1-274),
`supabase/tests/operations_alert_email_dispatch_test.sql` (1-212, 213-424),
`supabase/tests/operations_alerts_activation_test.sql` (1-261).

For context, not as part of this package: the effective bodies of
`invoke_payment_refund_processor`, `open_order_refund_record`,
`set_order_refund_enrollment`, `confirm_order_payment`,
`claim_operations_alert_emails`, `finalize_operations_alert_email`,
`release_operations_alert_email`, `operations_alerts_dispatch_recipients`,
`invoke_operations_alert_dispatch`, `verify_operations_alert_dispatch_signature`
and the head of `operations_alert_settings_update`, dumped with
`pg_get_functiondef` from a clone of `sma_chain_template`; the constraints and
triggers on `public.operations_alert_outbox` and `public.operations_alert_settings`;
`.github/sql-ci/run.sh:60-200`; `.github/sql-ci/known-failing.txt` (in full; none
of these three suites is quarantined, and the activation suite's earlier
quarantine is explained there); `.github/sql-ci/harness.sql:37-40` (the
`test.is_admin` GUC); `.github/sql-ci/bootstrap.sql:253-349,497` (cron, net and
vault stubs); `supabase/functions/operations-alert-dispatch/index.ts:225-300`;
`supabase/functions/_shared/moyasarVerify.ts:445-480`;
`supabase/migrations/20260723120000_activate_operations_alerts_digest_cron.sql:110-160`.

Method. Everything executed ran on the local socket Postgres in clones of
`sma_chain_template` named `audit_dbt_14_<x>`, all dropped afterwards. The
template was not modified. Nothing live was read or written.

- Each suite run as `run.sh` runs it (`psql -X -q -v ON_ERROR_STOP=1 -f`): all
  three exit 0 with every case notice printed.
- The four "must be rejected" outbox inserts (email suite case A and activation
  case C) were repeated on a clone with `get stacked diagnostics
  constraint_name`: each raised `23514` on `operations_alert_outbox_v2_dispatch`,
  so they fail on the constraint they claim to test.
- Mutation testing: each mutant is the effective body with one textual
  substitution, asserted to match exactly once, loaded into a fresh clone.

| Mutant                                                                    | This package                         | Siblings run                                                                                                                                                                                                       |
| ------------------------------------------------------------------------- | ------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| M1 refund gate compares provider case-sensitively                         | killed (CASE 1, capitalised)         | not run                                                                                                                                                                                                            |
| M2 refund fallback provider `'tap'`                                       | killed (CASE 2)                      | not run                                                                                                                                                                                                            |
| M3 `confirm_order_payment` already-paid refusal removed                   | killed (CASE 4)                      | not run                                                                                                                                                                                                            |
| M4 replay early-return ignores `status = 'paid'`                          | survives                             | survives `lazywait_delivery_sync`, `refund_cancelled_paid_orders` (the only other suites that call it)                                                                                                             |
| M5 refund amount taken from `new.total`, not the captured payment         | survives                             | survives all nine other suites that read `order_refunds` (advisor_fixes, cancelled_orders_guard, export_my_data, loyalty_reason_no_order_number, order_confirmation_state_machine, order_refund_claim_liveness, payment_refund_visibility, refund_cancelled_paid_orders, refund_retry_backoff) |
| E1 claim drops `status = 'failed'`                                        | killed (case C)                      |                                                                                                                                                                                                                    |
| E2 finalize without the token fence                                       | killed (case B)                      |                                                                                                                                                                                                                    |
| E3 release without the token fence                                        | survives                             | no other SQL suite calls `release_operations_alert_email`                                                                                                                                                          |
| E4 release from any status                                                | survives                             | same                                                                                                                                                                                                               |
| E5 attempt budget `<` becomes `<=`                                        | killed (case C)                      |                                                                                                                                                                                                                    |
| E6 signature freshness one-sided (future stamps accepted)                 | survives                             | no other SQL suite calls the verifier                                                                                                                                                                              |
| E7 recipients widened to `admin`, `branch_staff`, `call_center`           | survives                             | no other SQL suite calls it                                                                                                                                                                                        |
| E8 finalize keeps `last_error_safe` on `sent`                             | survives                             |                                                                                                                                                                                                                    |
| E9 claim ignores the lease                                                | killed (case B)                      |                                                                                                                                                                                                                    |
| E10 driver ignores the master flag                                        | killed (case F)                      |                                                                                                                                                                                                                    |
| A1 `grant execute … to public` on `claim_operations_alert_emails` and `operations_alerts_evaluate` | survives (activation suite)          | see F-DBT-14-003                                                                                                                                                                                                   |

### F-DBT-14-001 The one-payment refusal suite never models the production call shape, so the paid-status filter on the replay check is untested

- Severity: medium
- Aspect: tests, money
- Where: supabase/tests/moyasar_only_payments_test.sql:188-272 (CASE 4); the code it leaves unguarded is supabase/migrations/20261003120000_moyasar_only_payments.sql:2190-2194 (`public.confirm_order_payment`, replay early-return)
- Effective: yes (the clone's `confirm_order_payment` is the 20261003120000 body; `grep -ln "function public.confirm_order_payment(" supabase/migrations/*.sql` lists that file last)
- What is wrong: CASE 4 calls `confirm_order_payment` on an order with no `payment_records` row at all. In production the order-first path stamps the Moyasar payment id onto its own `initiated` attempt row before it calls the RPC (`moyasarVerify.ts:455-470`: "Stamp it onto THIS attempt first, so the upsert updates the row we already own"). With that row present, the only thing that stops the replay early-return (`if p_provider_ref is not null and exists (… provider_ref = p_provider_ref and status = 'paid')`) from returning the order unpaid is `and status = 'paid'`. Removing that filter leaves this suite, and both other suites that call the function, green.
- Evidence: mutant M4 replaces `provider_ref = p_provider_ref and status = 'paid'` with `provider_ref = p_provider_ref` (one match) in the effective body; `moyasar_only_payments_test.sql`, `lazywait_delivery_sync_test.sql` and `refund_cancelled_paid_orders_test.sql` all exit 0 on the mutated clone and on the unmutated one. `grep -ln confirm_order_payment supabase/tests/*.sql` lists only those three.
- How to reproduce or confirm: clone `sma_chain_template`, load the effective `confirm_order_payment` with the substitution above, run the three suites; then insert an `initiated` `payment_records` row with `provider_ref = 'x'` for a pending order and call `confirm_order_payment(order, 'moyasar', 'x', total, null)` on the mutant: it returns the order still `pending`.
- Impact: none today (the code is correct). A future edit that loosens or reorders that filter would make every genuine card payment return "not paid" for a charged customer, and no SQL suite would fail.
- Confidence: confirmed (mutant run); whether a Deno test catches it is unknown, because those tests use a fake database rather than this SQL.
- Suggested fix: add a case that inserts the stamped `initiated` row first, as the verifier does, and asserts the order becomes paid and the row is updated rather than duplicated.
- Live step implied: none.

### F-DBT-14-002 CASE 2 cannot tell the captured payment's amount from the order total, and skips the order-recorded provider arm

- Severity: low
- Aspect: tests, money
- Where: supabase/tests/moyasar_only_payments_test.sql:115-116 (fixture totals), 119-120 (payment row), 136-142 (assertion); code at supabase/migrations/20261018120000_refund_cancelled_paid_orders.sql:260-263 (`public.open_order_refund_record`)
- Effective: yes (the clone's `open_order_refund_record` matches 20261018120000)
- What is wrong: the assertion at 138-141 says "the captured payment did not decide the refund", but the paid order's total (line 116, `60, 60`) and the payment row's amount (line 120, `60`) are equal, so `coalesce(v_pay.amount, new.total)` and plain `new.total` give the same 60.00. The middle arm of `coalesce(v_pay.provider, new.payment_provider, 'moyasar')` is never reached either: both fixture orders leave `payment_provider` null.
- Evidence: mutant M5 replaces `coalesce(v_pay.amount, new.total)` with `new.total`; this suite and the nine other suites that read `order_refunds` all pass on the mutant.
- How to reproduce or confirm: as in the method section; or change line 120's amount to 59 and line 139's expectation to 59.00 and the suite still passes on the real body, then fails on M5.
- Impact: small today, because `confirm_order_payment` only records a paid row whose amount equals the total. A regression would refund the order total rather than what was captured if a total ever changed after payment.
- Confidence: confirmed (mutant run).
- Suggested fix: give the payment row an amount different from the order total, and add an order with `payment_provider` set and no paid row.
- Live step implied: none.

### F-DBT-14-003 The activation suite's privilege checks cannot see a PUBLIC grant or a NULL ACL

- Severity: medium
- Aspect: tests, authorization
- Where: supabase/tests/operations_alerts_activation_test.sql:200-211 (dispatch functions) and 214-224 (engines)
- Effective: yes (the suite runs in CI and passes)
- What is wrong: both checks are `exists (select 1 from aclexplode(p.proacl) a join pg_roles g on g.oid = a.grantee where g.rolname in ('anon','authenticated'))`. A grant to PUBLIC has grantee 0, which has no `pg_roles` row, so the join drops it; and when `proacl` is NULL (default privileges, which include PUBLIC EXECUTE) `aclexplode(NULL)` returns no rows. Either way `anon` and `authenticated` can execute the function and the check passes. This repository records exactly this confusion (`revoke … from public` not removing `anon`'s direct grant, CLAUDE.md §8), and a sibling suite does it correctly: `supabase/tests/db_advisor_hardening_test.sql:117` uses `aclexplode(coalesce(p.proacl, acldefault('f', p.proowner)))`.
- Evidence: on a clone, `grant execute on function public.claim_operations_alert_emails(uuid,integer,integer,integer) to public; grant execute on function public.operations_alerts_evaluate() to public;` then `has_function_privilege('anon', …claim…)` = `t` and `has_function_privilege('authenticated', …evaluate…)` = `t`; the suite then printed `ACTIVATION PROTECTIONS OK` and exited 0. Unmutated, all four dispatch functions and both engines report `anon` f / `authenticated` f, ACL `{service_role=X/root,root=X/root}`.
- How to reproduce or confirm: the two grants above on a clone, then run the suite.
- Impact: none today (privileges are correct, and the migrations revoke `from public, anon, authenticated` at 20260903120000:766-769). A later migration that re-creates one of these SECURITY DEFINER functions without the revoke, or grants to PUBLIC, would let an anonymous caller claim and read alert email bodies, or run the evaluator, and this suite would stay green.
- Confidence: confirmed.
- Suggested fix: assert the outcome with `has_function_privilege('anon' | 'authenticated', oid, 'execute')`, or use the `coalesce(proacl, acldefault(…))` form and include grantee 0.
- Live step implied: none.

### F-DBT-14-004 The email-dispatch suite leaves the release fence, two-sided freshness, recipient scope and error clearing untested

- Severity: low
- Aspect: tests, concurrency, data
- Where: supabase/tests/operations_alert_email_dispatch_test.sql:167-173 (release, owner token only), 239-260 (recipients: admin and customer only), 391-395 (freshness: past stamp only), 93-103 (finalize `sent` only), 414-419 (driver secret check)
- Effective: yes
- What is wrong: the release call is made only by the rightful owner on a processing row, so neither the token fence nor the `status = 'processing'` guard in `release_operations_alert_email` is exercised; the dispatcher calls it on every claim after an SMTP connect failure (`operations-alert-dispatch/index.ts:244-251`). Freshness is tested only with a stamp 20 minutes in the past, so dropping `abs()` (accepting any future stamp) passes. Recipients are tested only against a customer, so widening to branch staff or call centre passes. `finalize` is never called with `failed` after a prior `failed`, or with `sent` after a `failed`, so `last_error_safe` handling is unpinned. The driver check at 416-419 is a deny-list of one header name, `x-alert-dispatch-secret`; it cannot fail if the secret is sent under any other name or in the body, while the notice at 421 says "never transmitted".
- Evidence: mutants E3, E4, E6, E7 and E8 all survive (table above); no other SQL suite calls `release_operations_alert_email`, `verify_operations_alert_dispatch_signature` or `operations_alerts_dispatch_recipients` (`grep -ln` over `supabase/tests/*.sql` lists only this suite and the activation suite, which checks only their ACLs). By hand on a clone, with both Vault secrets and a pending row, the real driver posted once, its headers, body and URL did not contain the secret value, and the posted nonce, timestamp and signature verified; so the property holds today, but nothing in the suite asserts it.
- How to reproduce or confirm: mutation runs as above; for the release fence, `release_operations_alert_email(<id>, <other token>)` on an unfenced mutant returns `released`.
- Impact: a regression in the release fence would let a stale dispatcher return a row another dispatcher is sending to `pending`, producing a duplicate alert mail (the outcome the header at 10-11 says the suite protects against). The others widen who receives alert mail or how long a captured header set is honoured.
- Confidence: confirmed (mutant runs).
- Suggested fix: add a wrong-token and a wrong-status release, a future-dated stamp, a branch-staff profile, and a driver call with Vault configured that searches the queued request for the secret value.
- Live step implied: none.

### F-DBT-14-005 Four suite comments claim more than the code or harness does

- Severity: low
- Aspect: truth of comments
- Where: supabase/tests/operations_alert_email_dispatch_test.sql:10-11; supabase/tests/operations_alerts_activation_test.sql:6-10 and 110-112; supabase/tests/moyasar_only_payments_test.sql:185-186
- Effective: no (comments; they do not run, but they describe code and harness behaviour that does)
- What is wrong: (a) the email suite's header says "the claim must be at-most-once under a stale owner", but `claim_operations_alert_emails` deliberately re-claims an expired lease and documents it as "THIS IS THE AT-LEAST-ONCE WINDOW", and the suite's own notice at line 109 says "at least once across a crash". (b) the activation header says guard failure and re-apply are "exercised at the harness level (negative re-apply with external dispatch force-enabled, negative re-apply with unbaselined history, and repeated re-application)". `run.sh:85-104` only re-applies every file once, report-only, with nothing force-enabled, and on today's chain the activation migration cannot get past its first guard: a re-apply on a clone raised `activation blocked: outbox dormancy constraint operations_alert_outbox_v1_dormancy is missing` (20260723120000:116), because 20260903120000 replaced that constraint. So neither negative guard nor a repeated activation is exercised. (c) lines 110-112 say a job "that smuggles in credentials or an outbound call still fails the scan"; the scan at 133-136 is a regex over command text, and the existing outbound jobs (`lazywait-sync`, `payment-refund-worker`, `operations-alert-dispatch`) pass it because their HTTP happens inside wrapper functions. (d) CASE 4's comment cites "the local race repro (order_race_repro.ts)", which is not a tracked file (`git ls-files | grep -i order_race_repro` is empty; the same grep over file contents finds this comment and `moyasarDuplicatePayment.test.ts:309`).
- Evidence: quoted lines above; the re-apply error; `grep -rn -i "negative\|force-enabled\|unbaselined"` over `.github/sql-ci/*.sh` and `.github/workflows/*.yml` returns nothing, while the same pattern finds `operations_alerts_activation_test.sql:7-8` (known positive).
- How to reproduce or confirm: `psql -1 -f supabase/migrations/20260723120000_activate_operations_alerts_digest_cron.sql` on a clone.
- Impact: a reader trusts guards and properties that nothing exercises; the activation migration's dispatch-flag and baseline guards have no test anywhere (`grep -rln "activation blocked" supabase/tests .github scripts` is empty).
- Confidence: confirmed.
- Suggested fix: correct the comments; if the guards matter, test them by running the migration's guard block against a fixture state.
- Live step implied: none.

### F-DBT-14-006 No SQL suite exercises the one-payment refusal concurrently

- Severity: info
- Aspect: tests, concurrency, money
- Where: supabase/tests/moyasar_only_payments_test.sql:180-187
- Effective: yes
- What is wrong: CASE 4 pins the refusal sequentially and says so; the concurrent repro it points to is not in the repository (F-DBT-14-005 d). The harness supplies `test.dblink_conninfo` for exactly this kind of case (`run.sh:150-166`, set at :165), and this suite does not use it.
- Evidence: two sessions on a clone: session A called `confirm_order_payment(order, 'moyasar', 'race_A', 20, null)` and held its transaction 3 s; session B, started 1 s later with `race_B`, blocked and then raised `order_already_paid_by_another_payment` after A committed; one paid row (`race_A`) remained. So the property holds today.
- How to reproduce or confirm: as above, two `psql` sessions.
- Impact: none today; a regression that moved the check before the `for update` would not fail CI.
- Confidence: confirmed (property holds); the gap is a fact of the suite.
- Suggested fix: a dblink case in this suite.
- Live step implied: none.

### F-DBT-14-007 Activation case A's assertions are NULL-blind

- Severity: info
- Aspect: tests
- Where: supabase/tests/operations_alerts_activation_test.sql:24-39
- Effective: yes
- What is wrong: `select * into r from public.operations_alert_settings` with no row leaves every field NULL, and `if not r.alert_evaluation_enabled`, `if r.external_dispatch_enabled` and `r.timezone <> 'Asia/Riyadh'` are then all NULL, so case A would pass. Case C backstops it: `operations_alert_settings_update` raises `alert settings row missing` when the singleton is absent.
- Evidence: the table's columns are all `not null` with defaults and `id boolean check (id)`, so the only NULL route is a missing row; the RPC's `if not found then raise exception 'alert settings row missing'` (effective body).
- How to reproduce or confirm: reading; delete the row on a clone and run cases A alone.
- Impact: none while case C runs after A.
- Confidence: confirmed by reading.
- Suggested fix: `if not found then raise` after the select, and `is distinct from` comparisons.
- Live step implied: none.

## Could not verify

- Whether the Deno tests (`moyasarDuplicatePayment.test.ts`, `alertDispatchWiring.test.ts`) would catch mutants M4 or E3: they run against fakes or source text, not this SQL, and were not run here.
- How Production cron, Vault and `net` behave compared with the harness stubs these suites rely on (`bootstrap.sql` cron stub never executes jobs, which is what makes activation case A's empty-ledger branch run; `net.http_post` only records the request). Read-only of the stubs only.

## Reconciliation

Already recorded elsewhere, not repeated as findings here: the alert driver
ignoring `failed` rows (F-DBM-22-001; this suite's case F tests only an empty
queue and a `pending` row, confirmed again on a clone: with only a claimable
`failed` row the driver returned NULL and a claim returned 1 row); the dead
`failed` insert before the amount-mismatch raise in `confirm_order_payment`
(F-DBM-01-001, F-DBM-02-002, F-DBM-32-006), which CASE 4's last block asserts only by
message.
