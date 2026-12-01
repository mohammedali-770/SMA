# DBT-15 findings: SQL test suites (operations alerts, digest, automation cron health)

Package files, all read in full from disk at the pinned tree (blobs match
`ledger.tsv`): `supabase/tests/operations_alerts_digest_test.sql` (1-340,
341-680, 681-1002), `supabase/tests/operations_automation_cron_health_test.sql`
(1-439), `supabase/tests/operations_digest_external_delivery_line_test.sql`
(1-104). For context, not as part of this package: `.github/sql-ci/run.sh`
(140-200), `.github/sql-ci/bootstrap.sql` (95-130),
`.github/sql-ci/known-failing.txt` (whole file), `docs/MIGRATIONS.md`
(2835-2846), `docs/OPERATIONS_HEALTH_CENTER.md` (44-60), and the effective
template definitions of `operations_digest_preview`,
`operations_alerts_outbox_for_event`, `operations_digest_build` and the
`operations_alert_outbox` constraints.

Method. Everything executed ran on the local socket Postgres in clones of
`sma_chain_template` named `audit_dbt_15_<n>`, all dropped afterwards. The
template was not modified. Nothing live was read or written.

- All three suites run exactly as `run.sh` runs them (`psql -X -v
  ON_ERROR_STOP=1`, with `test.dblink_conninfo` set to the clone): all three
  exit 0. The dblink overlap case printed `CONCURRENCY OK`, so it ran rather
  than skipped. None of the three is in `known-failing.txt`.
- Mutants, each on a fresh clone or a clone not otherwise reused:

| Mutant | Change                                                                                     | Suite                                           | Result                       |
| ------ | ------------------------------------------------------------------------------------------ | ----------------------------------------------- | ---------------------------- |
| M1     | `operations_digest_preview` accepts `fr` in its language check                             | `operations_alerts_digest_test`                 | killed only by accident: `operations_digest_build` raises the same P0001 |
| M1b    | `operations_digest_preview` returns `{}` for `fr` before any check                          | `operations_alerts_digest_test`                 | survives (exit 0)            |
| M3     | `operations_alerts_evaluate` first updates `integration_settings.public_config` (push row) | `operations_alerts_digest_test`                 | survives (exit 0)            |
| M4     | `operations_digest_build` enabled English footer changed                                   | `operations_digest_external_delivery_line_test` | killed at line 59 (control)  |
| M5     | `grant truncate, update, delete` on `operations_alert_state` and `_outbox` to `anon`, `authenticated` | `operations_alerts_digest_test`      | survives (exit 0)            |

- M3 was confirmed to execute: calling the mutated `operations_alerts_evaluate()`
  in a rolled-back transaction left the push row's `public_config` as
  `{"mutant": 1}`.
- Grep controls: `grep -ln operations_alert_state supabase/tests/*.sql` finds
  this package's suite plus four others (positive); `grep -in truncate
supabase/tests/db_advisor_hardening_test.sql` finds CASE 6 at line 219.

### F-DBT-15-001 The "unsupported preview language must raise" check cannot fail, because its own raise is caught by its own handler

- Severity: low
- Aspect: tests
- Where: supabase/tests/operations_alerts_digest_test.sql:857-860 (case L, do block at :740); function `public.operations_digest_preview(text)`
- Effective: yes
- What is wrong: the check is `begin perform public.operations_digest_preview('fr'); raise exception 'unsupported preview language must raise'; exception when sqlstate 'P0001' then null; end;`. A plain `raise exception` has SQLSTATE P0001, the same code the handler swallows. If the preview stops refusing `fr`, the test's own failure is caught and discarded, and the case passes.
- Evidence: lines 857-860 as quoted. Mutant M1b (`if p_language = 'fr' then return '{}'::jsonb; end if;` before the language check) makes `select public.operations_digest_preview('fr')` return `{}`, and the suite still prints `DAILY DIGEST OK` and `ALL OPERATIONS ALERTS + DIGEST CASES PASSED`, exit 0. Mutant M1 (widening the preview's own check to admit `fr`) is caught only because `operations_digest_build` repeats the language check and raises the same P0001, which is also swallowed, so the outcome does not depend on the assertion at all.
- How to reproduce or confirm: clone the template; apply M1b from `pg_get_functiondef`; run the suite with `ON_ERROR_STOP=1`; exit 0.
- Impact: none on customers. A staff-only preview could start returning a malformed or empty digest for unsupported input without the SQL gate noticing.
- Confidence: confirmed by execution.
- Suggested fix: raise the test's own failure with a different errcode, or record the caught SQLSTATE in a variable and assert it after the block.
- Live step implied: none.

### F-DBT-15-002 The "source read-only" guarantee compares row counts only, so an engine that updates a source table passes

- Severity: low
- Aspect: tests, data
- Where: supabase/tests/operations_alerts_digest_test.sql:926-961 (case N); functions `operations_health_snapshot_internal`, `operations_alerts_evaluate`, `operations_digest_generate`, `operations_digest_preview`
- Effective: yes
- What is wrong: case N records `select count(*)` of `orders`, `payment_records`, `account_deletion_requests`, `push_devices`, `notification_log`, `integration_settings`, `order_integrity_incidents` and `cron.job` before and after calling the four engine functions, and raises "engine touched operational source tables" only if a count changed (:930-958). An UPDATE to any of those tables leaves every count unchanged. `orders`, `payment_records`, `account_deletion_requests` and `push_devices` are also empty at that point in the suite (no case inserts into them), so even an UPDATE or DELETE there has nothing to touch.
- Evidence: mutant M3 adds `update public.integration_settings set public_config = coalesce(public_config,'{}'::jsonb) || '{"mutant":1}'::jsonb where provider_type = 'push';` as the first statement of `operations_alerts_evaluate`. The suite prints `SOURCE READ-ONLY OK` and passes, exit 0; the update was confirmed to run.
- How to reproduce or confirm: as in the evidence, on a clone.
- Impact: the case's heading promises a read-only guarantee for the alert engine over operational tables, including payment and POS settings. A regression that made the definer engine write to them would not be caught by this suite. The effective functions do not write these tables today (read on the template for `operations_digest_preview`; the others not re-read line by line here, see DBM packages).
- Confidence: confirmed by execution for the test gap; that the current engine is read-only over these tables is not proven by this suite.
- Suggested fix: compare a row hash (for example `md5(string_agg(t::text, ',' order by t.id))`) per table, and seed at least one row in each table before the calls.
- Live step implied: none.

### F-DBT-15-003 The "overall state unchanged" assertions in the cron health suite cannot fail on the harness, because the baseline overall state is already failing

- Severity: low
- Aspect: tests
- Where: supabase/tests/operations_automation_cron_health_test.sql:211, :236-239 (case C, do block at :200) and :331, :350-353 (case E2, do block at :319)
- Effective: yes
- What is wrong: both cases capture `ov_base := pg_temp.oac_overall()` after `oac_baseline_healthy()` and later raise if `oac_overall() <> ov_base`, to prove that a failing non-critical automation cron "must not change overall state". On the template, with exactly that baseline, `overall_state` is already `failing` because the `order_integrity` system is `failing`, so a non-critical cron that wrongly fed the platform rollup could not move it (only a jump to the one higher-ranked state, `configuration_error`, would). The neighbouring `oac_dbjobs_state() <> db_base` checks (:232, :346) are effective, because `database_jobs` starts `healthy`.
- Evidence: a probe running the suite's own helpers (lines 1-83) plus the case C setup printed `overall=failing|dbjobs=healthy`, with systems `lazywait degraded`, `order_integrity failing`, `account_deletion idle`, `payment disabled`, `push disabled`, `email disabled`, `otp disabled`, `order_flow idle`, `branch_availability idle`, `database_jobs healthy`.
- How to reproduce or confirm: on a clone, run lines 1-83 of the suite inside `begin`, then the five setup calls at :205-210, then `select pg_temp.oac_overall()`.
- Impact: the suite's stated purpose ("AUTOMATION NEVER FLIPS THE PLATFORM", :199) is guarded only through `database_jobs`. A change that wired `automation_state` into the overall rollup directly, bypassing `database_jobs`, would pass.
- Confidence: confirmed by measurement; no mutant of `operations_health_snapshot_internal` was built.
- Suggested fix: make the other subsystems healthy or idle in the baseline (or assert `ov_base` is not `failing` before relying on it), so the comparison can fail.
- Live step implied: none.

### F-DBT-15-004 The "outbox dormancy" case and its comment still describe v1; the email insert now fails the v2 CHECK for a different reason

- Severity: low
- Aspect: tests, truth of comments
- Where: supabase/tests/operations_alerts_digest_test.sql:869 (heading), :887-894 (email insert), :895-901 (whatsapp insert); constraint `operations_alert_outbox_v2_dispatch`
- Effective: yes
- What is wrong: the comment at :887 says "an external-channel row can never be anything but blocked/cancelled". Since 20260903120000 that is false for `email`: the effective CHECK admits `email` rows in `pending`, `processing`, `sent`, `failed`, `cancelled` and `blocked`. The email insert at :892 uses status `recorded`, which is still refused, but because `recorded` is reserved for `in_app`, not because email is dormant. The case therefore no longer tests email dormancy at all; the only thing keeping email rows from being produced is `external_dispatch_enabled`, which is asserted false elsewhere in this suite (:149-151, :336-338). The whatsapp and push arms (:899, :906) still test what the comment says.
- Evidence: `pg_get_constraintdef` on the template: `CHECK ((((channel = 'in_app'::text) AND (status = ANY (ARRAY['recorded'::text, 'cancelled'::text])) AND (blocked_reason IS NULL)) OR ((channel = 'email'::text) AND (status = ANY (ARRAY['pending'::text, 'processing'::text, 'sent'::text, 'failed'::text, 'cancelled'::text, 'blocked'::text]))) OR ((channel <> ALL (ARRAY['in_app'::text, 'email'::text])) AND (status = ANY (ARRAY['blocked'::text, 'cancelled'::text])))))`.
- How to reproduce or confirm: read the constraint on a clone as above.
- Impact: a reader trusting the comment would believe email delivery is structurally blocked, which CLAUDE.md §8 (2026-09-07 notes) says was deliberately removed. Low, because the email path has its own suite (`operations_alert_email_dispatch_test.sql`, another package).
- Confidence: confirmed.
- Suggested fix: rename the case and rewrite the comment to say which channels remain structurally blocked, and replace the email insert with one that tests a v2 property (for example `email` with `recorded`, documented as the in_app-only status).
- Live step implied: none.

### F-DBT-15-005 The table contract says "zero client privileges" but checks only SELECT and INSERT

- Severity: info
- Aspect: tests, authorization
- Where: supabase/tests/operations_alerts_digest_test.sql:115-132 (case A, do block at :66)
- Effective: yes
- What is wrong: the comment at :115 reads "tables: RLS enabled + zero client privileges", but the loop checks `has_table_privilege` for `anon` SELECT, `authenticated` SELECT and `authenticated` INSERT only. UPDATE, DELETE and TRUNCATE are not checked, and `anon` INSERT is not checked.
- Evidence: mutant M5 (`grant truncate, update, delete on public.operations_alert_state, public.operations_alert_outbox to authenticated, anon`) leaves `OBJECT / SECURITY CONTRACT OK` printed and the suite passing, exit 0. On the unmutated template `information_schema.role_table_grants` returns no row for `anon` or `authenticated` on `operations_alert_settings`, `operations_alert_outbox` or `operations_alert_state`.
- How to reproduce or confirm: as in the evidence, on a clone.
- Impact: small. TRUNCATE, the one privilege that ignores RLS, is caught for every public table by `db_advisor_hardening_test.sql` CASE 6 (:219-232). UPDATE and DELETE would still meet RLS with zero policies. Recorded because the comment claims more than the code checks.
- Confidence: confirmed by execution.
- Suggested fix: check all of `select, insert, update, delete, truncate, references, trigger` for both client roles, or narrow the comment.
- Live step implied: none.

### F-DBT-15-006 The suite pins a 6-job health allowlist while the chain schedules 12 cron jobs; the alert email dispatcher and admin push dispatcher are not monitored

- Severity: low
- Aspect: tests, failure visibility
- Where: supabase/tests/operations_automation_cron_health_test.sql:101-111 (case A, do block at :85); allowlist in `operations_health_snapshot_internal` (last defined in `20261016120000_refund_retry_backoff.sql`, e.g. :1334)
- Effective: yes
- What is wrong: case A asserts exactly 6 jobs (`expected_jobs` 6, 3 critical, 3 automation). The template's `cron.job` holds 12: the six monitored (`account-deletion-processor`, `branch-availability-sweep`, `lazywait-sync`, `operations-alerts-evaluator`, `operations-digest-generator`, `order-integrity-watchdog`) and six that the Operations Health card does not observe: `admin-push-dispatch`, `loyalty-expiry`, `operational-history-prune`, `operations-alert-dispatch`, `otp-retention-sweep`, `payment-refund-worker`. The refund worker's omission is documented as deliberate (`docs/MIGRATIONS.md:2837-2841`). For `operations-alert-dispatch` and `admin-push-dispatch`, no such statement was found in the two documents read.
- Evidence: `select jobname, schedule from cron.job order by 1` on a clone lists the 12; `operations_health_summary()->'jobs'` lists the 6 above.
- How to reproduce or confirm: the two queries above on a clone.
- Impact: once `external_dispatch_enabled` is turned on, a dead `operations-alert-dispatch` job would stop alert emails without the health card or the alert engine raising anything. That is the channel meant to tell an operator something broke. Today the flag is off (per CLAUDE.md §8), so nothing is lost now.
- Confidence: confirmed for the allowlist and the job list; whether any other monitor watches these jobs is unknown (not in this package).
- Suggested fix: decide per job whether it belongs on the health card. Add at least `operations-alert-dispatch` as a non-critical automation job before the dispatch flag is enabled, or document where its failure would surface.
- Live step implied: a migration apply, and an owner decision on the monitored set.
