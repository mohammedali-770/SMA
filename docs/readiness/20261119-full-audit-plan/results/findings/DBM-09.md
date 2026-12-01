# DBM-09 findings

Package: `supabase/migrations/20260723120000_activate_operations_alerts_digest_cron.sql`
(220 lines) and `supabase/migrations/20260723140000_operations_automation_cron_health.sql`
(1167 lines). Both read in full, line 1 to the last, from the pinned working
copy.

Executed on three local databases, all dropped afterwards:

- `audit_dbm_09_1`, a clone of `sma_chain_template` (whole chain), for
  effective state, grants, and a re-apply of the activation file;
- `audit_dbm_09_2`, the CI `bootstrap.sql` plus the 50 migrations up to and
  including `20260723090000`, then this package's two files applied twice
  each, to exercise every activation guard and the superseded health
  definitions as they were;
- `audit_dbm_09_3`, a second chain clone, to run the paired suites
  `operations_automation_cron_health_test.sql` and
  `operations_alerts_activation_test.sql` (both exit 0).

No critical or high findings. No money-path object is defined in this package,
so no worked orders apply (§5.2); the note in
`results/notes/schema-state/DBM-09.md` says so.

### F-DBM-09-001 Job health judges the evaluator and digest crons by pg_cron status only, and both functions trap every error and return normally, so an engine failing on every tick reads healthy

- Severity: medium
- Aspect: failure, correctness, truth of comments, tests
- Where: supabase/migrations/20260723140000_operations_automation_cron_health.sql:184-285 (`public.operations_health_snapshot_internal`, the `expected`/`snap` CTE that classifies `operations-alerts-evaluator` and `operations-digest-generator` from `cron.job_run_details` alone); the same rule is in the effective definition (last `create or replace` in supabase/migrations/20261016120000_refund_retry_backoff.sql). Cause on the callee side: supabase/migrations/20260723090000_smart_operations_alerts_digest.sql, `operations_alerts_evaluate` (exception handler returning `{'status','failed'}`, function lines 283-289 counted from :1544) and `operations_digest_generate` (lines 145-149 counted from :2152, and the `invalid_timezone` return); the effective `operations_digest_generate` (20260903120000:268) keeps the same shape.
- Effective: yes (on the chain clone, the effective `operations_health_snapshot_internal` body contains `job_run_details` and `operations-alerts-evaluator` and does not contain `operations_alert_runs`; the search term was first confirmed to match in `operations_alerts_evaluate`, which writes that table)
- What is wrong: the card's per-job state is `healthy` whenever pg_cron recorded a recent `succeeded` run (lines 217-224). pg_cron records `succeeded` whenever the command `select public.operations_alerts_evaluate();` returns without raising. Both engines wrap their work in `exception when others`, write `status = 'failed'` to `operations_alert_runs`, and return a JSON value, so a run that fails inside is a pg_cron success. The header's claim that the automation crons' "health is surfaced truthfully in the Scheduled Jobs table" (lines 26-28) therefore does not hold for the failure mode that matters most: an evaluator that runs but cannot evaluate. No alert is raised either, because the only producer of alerts is the evaluator that is failing.
- Evidence: line 217 `when lt.status is not null and lt.status <> 'succeeded'` and line 222 `when now() - ls.end_time > e.stale_after then 'failing'` are the only failure inputs. Local run on `audit_dbm_09_2`, inside a rolled-back transaction: with `timezone` set to an invalid zone, `select public.operations_digest_generate();` returned `{"status": "failed", "safe_error_code": "invalid_timezone"}` with psql exit 0; with the snapshot replaced by one returning `{}`, `select public.operations_alerts_evaluate();` returned `{"status": "failed", "safe_error_code": "P0001"}`, exit 0; `operations_alert_runs` held `digest|failed|invalid_timezone` and `evaluate|failed|P0001`. Neither call raised, so pg_cron would log both as `succeeded`. The only reader of the failed status is the staff summary (`operations_alerts_admin_summary`, 20260723090000:2400-2407, `last_evaluation_run`) and the settings view (:2613-2623), which a person must open. The paired suite `operations_automation_cron_health_test.sql` seeds only `cron.job_run_details` (line 33) and never an `operations_alert_runs` failure, so the gap is untested.
- How to reproduce or confirm: on a database built through `20260723140000` (or a chain clone), break any name inside the evaluator's work (for example a column the snapshot reads), call `select public.operations_alerts_evaluate();`, observe a normal return and a `failed` row in `operations_alert_runs`; insert a `succeeded` `cron.job_run_details` row for the evaluator's job id, as pg_cron would, and read `operations_health_snapshot_internal()->'jobs'`: the evaluator is `healthy`.
- Impact: the alerting chain, which since 20260903120000 also feeds email dispatch, can be dead while the Operations Health card shows both automation crons green and no alert or email is produced. The realistic trigger is the class this repository has recorded before: a `plpgsql` body that references a renamed column stores cleanly and fails only when called (CLAUDE.md §8, mutation 12 against 20260925120000, which the health card's own `exception when others` would swallow).
- Confidence: confirmed (executed locally); the Production pg_cron behaviour (status `succeeded` for a command that returns normally) is the documented pg_cron semantics, not observed live.
- Suggested fix: classify the two automation jobs from `operations_alert_runs` as well (latest finished run per kind `failed`, or no `success` within the window while enabled), and add a suite case for an internally failed run.
- Live step implied: a migration apply to change the effective snapshot.

### F-DBM-09-002 The evaluator is its own watchdog: its job_missing and job_inactive alerts are unreachable, and a stopped evaluator raises nothing

- Severity: low
- Aspect: failure, correctness, truth of comments
- Where: supabase/migrations/20260723140000_operations_automation_cron_health.sql:29-35 (header claim that the live evaluator "now also covers these two jobs"), :190 (allowlist row for `operations-alerts-evaluator`), :1111-1155 (`public.operations_alerts_derive`, per-job conditions); effective copy in `operations_alerts_derive_pre_stranded` (last defined in 20260925120000)
- Effective: yes (the effective `operations_alerts_derive_pre_stranded` carries the same per-job block, `v_sev := case when public.operations_alerts_safe_bool(v_job, 'critical')`, read from the chain clone with `pg_get_functiondef`)
- What is wrong: alerts are derived only inside `operations_alerts_evaluate()`. For the evaluator's own job, `job_missing` (unscheduled) and `job_inactive` (deactivated) can never be observed, because in both states the evaluator does not run. `stale_success` is observed only on the first tick after a gap of 15 minutes or more, that is after the evaluator is already back, and it recovers on the following tick. The design is a monitor monitoring itself; nothing outside the evaluator notices that it stopped.
- Evidence: lines 1119-1123 assign `job_missing` / `job_inactive` from the snapshot's `job_id` and `active`; the snapshot is built inside the evaluator (20260723090000:1544 onward). Local run on `audit_dbm_09_2` (scenario S3): with the evaluator's last success 20 minutes old, `operations_alerts_derive` returned `database_jobs:job_health:operations-alerts-evaluator` with `stale_success` at `warning`, which only an evaluator run would ever compute.
- How to reproduce or confirm: on any clone, `select cron.unschedule('operations-alerts-evaluator')`; no code path then evaluates anything, so no alert row can be written; the state is visible only when a staff member opens the Health Center (`operations_health_summary()`).
- Impact: a stopped alert engine is silent; detection depends on a person reading the card. With email dispatch enabled, an administrator would receive nothing and have no reason to look. The digest job does not help: a missing digest is noticed only by someone expecting it.
- Confidence: confirmed for the unreachable codes (by construction and the local run); whether an external heartbeat exists outside this repository is unknown.
- Suggested fix: an independent check of the evaluator's last successful `operations_alert_runs` row from another schedule (for example the order-integrity watchdog), or an external dead-man heartbeat.
- Live step implied: a migration apply, or an external monitoring decision by the owner.

### F-DBM-09-003 The activation file's idempotency claim no longer holds on the current chain: a re-apply aborts at the v1 dormancy guard

- Severity: info
- Aspect: truth of comments, the migration as a file
- Where: supabase/migrations/20260723120000_activate_operations_alerts_digest_cron.sql:33-39 (header "re-applying this migration is safe"), :110-117 (guard on `operations_alert_outbox_v1_dormancy`)
- Effective: no (the `do` blocks are anonymous and not stored; the effect at issue is only a replay)
- What is wrong: `20260903120000_operations_alert_email_dispatch.sql:166` drops `operations_alert_outbox_v1_dormancy`, so a replay of this file on any database past that point raises `activation blocked: outbox dormancy constraint operations_alert_outbox_v1_dormancy is missing`. The failure is fail-closed and changes nothing, so "safe" still holds in the sense of harmless; "idempotent" does not. `docs/MIGRATIONS.md` row 79 already records this as a tolerated harness property.
- Evidence: `psql -1 -f <file>` on `audit_dbm_09_1` (chain clone) printed that error at line 158; on `audit_dbm_09_2` (era database) two consecutive applies both succeeded and left exactly one job per name (`*/5 * * * *` and `0 * * * *`).
- How to reproduce or confirm: as above.
- Impact: none on Production; a reader of the header may expect a replay to succeed.
- Confidence: confirmed (executed locally).
- Suggested fix: none needed in the applied file; the header could be read alongside the 20260903120000 note.
- Live step implied: none.

### F-DBM-09-004 The hourly digest tick makes digest_local_time effective only to the hour, while the settings RPC accepts minutes

- Severity: info
- Aspect: correctness, money and time (time zone), truth of comments
- Where: supabase/migrations/20260723120000_activate_operations_alerts_digest_cron.sql:11-18 and :195-199 (`operations-digest-generator`, `0 * * * *`); the setting is accepted as any `time` by `operations_alert_settings_update` (20260723090000:2698-2706; effective definition 20260903120000:442)
- Effective: yes (the job is never rescheduled by a later migration; the chain clone holds `operations-digest-generator | 0 * * * *`)
- What is wrong: the header says hourly scheduling "only adds recovery". That is true for the default 08:00 Asia/Riyadh (05:00 UTC, a tick). For a `digest_local_time` with non-zero minutes, such as `08:30`, or a time zone with a half-hour offset, the first eligible tick is the next whole UTC hour, up to 59 minutes after the configured time, with no indication in the setting.
- Evidence: the gate is `if v_local_now::time < v_settings.digest_local_time` (20260723090000, inside `operations_digest_generate`); the RPC branch `v_s.digest_local_time := (v_val #>> '{}')::time;` accepts `HH:MM`.
- How to reproduce or confirm: on a clone, set `digest_local_time = '08:30'`, call `operations_digest_generate('<day> 05:00 UTC')` (skipped, `before_digest_time`) and `operations_digest_generate('<day> 06:00 UTC')` (generated): 30 minutes late. Run on `audit_dbm_09_2` in a rolled-back transaction for 2026-07-25: the 05:00 UTC call returned reason `before_digest_time`, the 06:00 UTC call returned status `ok`.
- Impact: a digest arrives later than configured; no data is lost.
- Confidence: confirmed (executed locally).
- Suggested fix: restrict the setting to whole hours, or document the granularity.
- Live step implied: none unless changed.

### F-DBM-09-005 The job snapshot joins cron.job by name only, so two jobs sharing a reserved name would duplicate jobs[] entries and alert fingerprints

- Severity: info
- Aspect: correctness, concurrency
- Where: supabase/migrations/20260723140000_operations_automation_cron_health.sql:227 (`left join cron.job j on j.jobname = e.jobname`), :1113-1155 (one condition per jobs[] entry, fingerprint `database_jobs:job_health:<jobname>`)
- Effective: yes (same join in the effective snapshot, 20261016120000)
- What is wrong: real pg_cron allows the same `jobname` under different users (the activation file's own comment at :141 says so). If such a second row is visible to the function owner, the snapshot emits two entries for one name, and the derive step emits two conditions with one fingerprint. The activation guard (:146-157) prevents this only at apply time.
- Evidence: the join has no `username` or uniqueness term. The local `cron.job` stub declares `jobname text unique` (`.github/sql-ci/bootstrap.sql`, cron section), so the case cannot be built in the harness.
- How to reproduce or confirm: unknown locally (the stub forbids duplicate names); on a real pg_cron, schedule a second `operations-alerts-evaluator` under another role and read the snapshot.
- Impact: at worst a duplicated card row and a conflicting condition pair in one evaluation; reachable only if someone schedules a same-named job.
- Confidence: suspected; whether `cron.job` row security hides other users' jobs from the definer in Supabase is unknown and would settle it.
- Suggested fix: aggregate per name, or filter on the expected command or username.
- Live step implied: none.

## Reconciliation

Reconciler's read of the pinned tree (`auditplan`) and the current tree
(`auditcur3`, 50a2241). Both migration files hash identically in the two trees
(`bd3f03a87c74` for the cron-health file, `ab0c440507bb` for the activation file),
so every finding below is still present at the current tip; the effective
definitions moved only by adding a sixth job (`branch-availability-sweep`) in
`supabase/migrations/20261016120000_refund_retry_backoff.sql:1333-1334`. No SQL was
re-run; each claim below was settled by opening the cited lines.

| id                               | made by                           | outcome                                         | evidence                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| -------------------------------- | --------------------------------- | ----------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F-DBM-09-001 (medium)            | first                             | confirmed                                       | `20260723140000...:217-222` classify only on `cron.job_run_details`; `20260723090000...:1826-1832` evaluator handler `set status = 'failed' ... return jsonb_build_object('status','failed',...)` returns normally; effective snapshot in `20261016120000...` has no `operations_alert_runs` reference (grep found none; term known to match in `20260723090000`). Still present at the tip.                                                                                |
| F-DBM-09-002 / F-DBM-09-S001     | both                              | upgraded (low to medium; the second read's rating stands) | Same defect: `:190` allowlists the evaluator, `:1119-1123` derive `job_missing`/`job_inactive` inside `operations_alerts_derive`, which only the evaluator calls; every `insert into public.operations_alert_outbox` is in the evaluator, digest or email-dispatch migrations (20260723090000, 20260903120000, 20260913120000). `docs/OPERATIONS_ALERTS_DIGEST.md:630-632` defers the gap to "a future external-delivery version", but shipped delivery is evaluator-fed. Effect agrees in both reads; severity differs. I rate medium under PLAN 3.3 "a control weaker than documented" (header `:29-35` claims the evaluator "now also covers these two jobs"). Mitigant: Production external dispatch was last recorded off, so today the only loss is the in-app inbox and a person opening the card. Still present at the tip. |
| F-DBM-09-003 / F-DBM-09-S003     | both                              | confirmed (info agree)                          | `20260723120000...:110-117` guard raises when `operations_alert_outbox_v1_dormancy` is absent; `20260903120000...:166` `drop constraint if exists operations_alert_outbox_v1_dormancy`; header `:33-39` says re-applying is safe. Fail-closed, so harmless. Effective: no. The first read executed the replay; the second read reasoned from the drop. Same conclusion.                                                                                                 |
| F-DBM-09-004                     | first                             | confirmed                                       | `20260723120000...:195-199` `cron.schedule('operations-digest-generator','0 * * * *',...)`; gate `20260903120000...:337` `if v_local_now::time < v_settings.digest_local_time`; RPC accepts any `HH:MM` (`:519-526`); no later `cron.schedule`/`alter_job` for the job (grep over the current tree). Header `:11-18` "only adds recovery" holds only on the hour. Info stands. Still present.                                                                            |
| F-DBM-09-005                     | first                             | confirmed (stays info, suspected)               | `20260723140000...:227` `left join cron.job j on j.jobname = e.jobname`, no user term; stub `.github/sql-ci/bootstrap.sql:264` `jobname text unique` prevents a local repro. Whether the definer sees another user's row on real pg_cron is unknown, so the effect is unproven. Same join in the effective snapshot at the tip.                                                                                                                                              |
| F-DBM-09-S002                    | second                            | confirmed                                       | Header `:39` "creates/alters NO table, cron job, trigger, policy or grant"; the file has `revoke all ... from public, anon, authenticated` at `:865-866` and `:1162-1163` and `grant execute ... to service_role` at `:867-868` and `:1164`. Redundant and identical to the earlier ACL, so documentation only. Ledger row 47 in `docs/MIGRATIONS.md:1703` repeats "no ... grants". Low stands.                                                                           |
| F-DBM-09-S004                    | second                            | confirmed (low)                                 | `grep` of `oac_fail` in `supabase/tests/operations_automation_cron_health_test.sql` finds `:31` (definition) and `:427` (leak case, asserts no state). `schedule_mismatch`, `job_inactive`, `job_missing`, `stale_success`, `job_degraded` appear in no test in either tree. One overstatement: `terminal_failure` and `no_success_yet` are asserted in `operations_alerts_digest_test.sql:479,508` (critical job only), so "no condition code is asserted" is too strong; the unasserted part is a recent failure inside a non-critical job's own window. Same in the tip. |
| F-DBM-09-S005                    | second                            | confirmed (info)                                | Three hand-kept copies at `:185-191`, `:290-316` (five `jsonb_build_object('job_name'`) and `:745-747` (`'expected_jobs',5`, `'critical_jobs',3`, `'automation_jobs',2`). At the tip the three still agree at six (`20261016120000...:2180-2182` and six fallback objects), so no defect yet.                                                                                                                                                                              |

Counts: both 2 (002/S001, 003/S003), first only 3 (001, 004, 005), second only 3
(S002, S004, S005), refuted 0. One severity change: the first read's low for
F-DBM-09-002 is raised to medium, matching the second read's S001. No first-read
finding was refuted, so no "Refuted at reconciliation" line was added above.

The second-only findings are real and stand under their F-DBM-09-S ids: S002
(header says no grant while the file revokes and grants), S004 (the new failure
window and condition codes are barely tested) and S005 (allowlist kept by hand in
three places). F-DBM-09-001 was found only by the first read, because only the first
read executed the evaluator and digest against a broken input; reading alone, the
second read saw the self-monitoring problem but not that an internally failed run is
reported to pg_cron as success.

What the disagreements say: the two readers agree on the package's one structural
weakness, that the evaluator is the only monitor of itself, and differ on its
weight and on which half of it they found. The first read tested behaviour and
caught the `failed`-but-`succeeded` gap; the second read checked claims in headers,
tests and duplicated lists and caught the documentation and coverage defects the
first did not look for. There is no critical or high finding in this package, and
neither read produced a claim that the code refuted.
