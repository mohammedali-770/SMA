# DBM-09 second read

Second, independent read of package DBM-09 (two migrations: the activation of the
internal alerts and digest crons, and the cron-health extension of the Operations
Health snapshot). Lenses: PLAN 5.1 on every line, 5.2 for the migrations.

Method: both files read in full; both function bodies diffed against the
20260723090000 originals (the "verbatim except" claims hold: the derive function
differs in one comment block and one severity expression, the snapshot function
only in the claimed regions); every object checked for later redefinition; the
paired suites and the current tree (default-branch tip 50a2241) opened. Both files
hash identically in the current tree (ab0c44050 and bd3f03a87 prefixes), so every
finding below is present there unless stated. No SQL was executed: nothing in this
package could be settled by running it that reading did not settle, and the objects
the package defines are superseded by later definitions (see the Effective fields).
Both files are free of `\u` escapes (search validated on a known positive in other
migrations). No sha256 or md5 is recorded for either file in the documents; the
blob ids in the coverage file match `git hash-object`.

I did not read anything under results/ other than my own two files. One `ls` of the
coverage folder was issued by mistake with its output discarded (piped to `head -0`);
no first-reader content was seen.

### F-DBM-09-S001  The alert evaluator monitors its own cron, so a dead evaluator emits no alert on any channel, and the documentation says external delivery will close that gap

- Severity: medium
- Aspect: failure visibility, truth of documentation, observability
- Where: supabase/migrations/20260723140000_operations_automation_cron_health.sql:190 (`operations-alerts-evaluator` allowlisted), :816-821 (attention item), :1111-1155 (per-job conditions in `operations_alerts_derive`); docs/OPERATIONS_ALERTS_DIGEST.md:630-632
- Effective: yes (still the model in the latest definitions: supabase/migrations/20261016120000_refund_retry_backoff.sql:1333 for the allowlist row and supabase/migrations/20260925120000_health_card_variant_coverage.sql:1555 for the per-job severity)
- What is wrong: The only producer of alerts is `operations_alerts_evaluate()`, and the only producer of outbox rows (in-app and, since the email-dispatch migration, email) is that function and the digest generator. This migration makes the evaluator derive a `database_jobs:job_health:operations-alerts-evaluator` condition about its own cron. A condition about "the evaluator is stale, failing, inactive or missing" can only be derived by an evaluator that is running, so the cases that matter (cron unscheduled, job inactive, repeated terminal failures, hung run) produce no alert at all; the only trace is the pull-based Scheduled Jobs card and the `OPERATIONS_AUTOMATION_JOBS_*` attention item. The header sentence "so the live evaluator now also covers these two jobs" is true for the digest cron and vacuous for the evaluator. docs/OPERATIONS_ALERTS_DIGEST.md:630-632 admits the gap but says it "is what a future external-delivery version addresses"; the shipped external delivery is fed from the same evaluator, so it does not.
- Evidence: `('operations-alerts-evaluator'::text,'operations_alerts'::text,'*/5 * * * *'::text, false, interval '15 minutes')` at :190; per-job loop at :1113-1155 runs inside `operations_alerts_derive`, called only from the evaluator. In the current tree `insert into public.operations_alert_outbox` appears only in 20260723090000, 20260903120000 and 20260913120000 (all evaluator or digest paths) and in no Edge Function (`grep -rn` over supabase/functions returned nothing; known positive: the migrations above). The doc text is unchanged at docs/OPERATIONS_ALERTS_DIGEST.md:630-632 in both trees.
- How to reproduce or confirm: read-only. List writers of `operations_alert_outbox` and callers of `operations_alerts_derive`; confirm both lead back to `operations_alerts_evaluate`. To see the effect locally, clone the chain template, unschedule the evaluator job and observe that no new alert or outbox row appears while `operations_health_summary()` reports the job `failing`.
- Impact: If the evaluator cron stops, every alert (lazywait, order integrity, payment, push, scheduled jobs) and every digest-driven email stops with it, silently, until someone opens the console. With external email dispatch switched on, an operator would reasonably believe a dead evaluator also emails them.
- Confidence: likely. Confirmed by code reading; not executed live. A separate independent heartbeat may exist outside the repository (uptime monitor), which would reduce the impact; none is documented.
- Suggested fix: Add a liveness signal that does not depend on the evaluator: for example a second, independent cron or an external uptime probe that reads `operations_alert_runs` recency and raises through a different path, and correct the documentation sentence.
- Live step implied: a new migration and possibly a new cron job (owner-approved apply); a documentation correction needs none.
- Fixed since the pinned commit: no (same text and same design at the current-tree paths above).

### F-DBM-09-S002  Header says the migration changes no grant, but it revokes and grants EXECUTE on both functions

- Severity: low
- Aspect: truth of comments
- Where: supabase/migrations/20260723140000_operations_automation_cron_health.sql:39 (header), :865-868 and :1162-1164 (statements); docs/MIGRATIONS.md ledger row 47 repeats it ("no tables/cron/triggers/grants")
- Effective: no (the header is a comment; the grants it re-asserts equal the earlier ones)
- What is wrong: The header lists "creates/alters NO table, cron job, trigger, policy or grant" and the idempotency note says "both statements are `create or replace function`". The file also contains two `revoke all ... from public, anon, authenticated` and two `grant execute ... to service_role` statements, plus two `comment on function`. They are redundant (`create or replace` keeps the existing ACL) and match the 20260723090000 grants, so nothing is exposed, but the stated "no grant" property is not what the file does, and a reader auditing the file for grant changes would be misled either way.
- Evidence: lines 39, 865-868, 1162-1164 quoted above.
- How to reproduce or confirm: `grep -n "^revoke\|^grant" supabase/migrations/20260723140000_operations_automation_cron_health.sql` (finds four statements).
- Impact: documentation accuracy only.
- Confidence: confirmed.
- Suggested fix: Correct the header and the ledger row to say the grants are re-asserted unchanged.
- Live step implied: none.
- Fixed since the pinned commit: no (the file is unchanged in the current tree).

### F-DBM-09-S003  The activation migration's "re-applying is safe" claim stopped being true when the outbox dormancy constraint was dropped

- Severity: info
- Aspect: truth of comments, idempotency
- Where: supabase/migrations/20260723120000_activate_operations_alerts_digest_cron.sql:33-39 (header), :107-117 (guard); drop at supabase/migrations/20260903120000_operations_alert_email_dispatch.sql:166
- Effective: no (moot for the chain; the file is applied)
- What is wrong: The header says re-application is safe because "the guards re-verify the same invariants". One guard requires constraint `operations_alert_outbox_v1_dormancy` on the outbox, and a later migration drops it with `drop constraint if exists`. On any database that has applied the later migration, a replay raises `activation blocked: outbox dormancy constraint ... is missing` at :116. The failure direction is safe (fail-closed, nothing is scheduled or enabled), so this is a stale claim, not a hazard.
- Evidence: :110-117 quoted; `grep -n "operations_alert_outbox_v1_dormancy" supabase/migrations/*.sql` lists the creation (20260723090000:1019), this guard, and the drop (20260903120000:166). The companion suite already expects the constraint to be gone (supabase/tests/operations_alerts_activation_test.sql:170-172).
- How to reproduce or confirm: clone sma_chain_template and run this file's guard block; it raises at the dormancy check (not executed here).
- Impact: none today; it would only mislead someone who tried to re-run the file.
- Confidence: confirmed by reading.
- Suggested fix: none needed beyond an addendum comment; the repository does not edit applied migrations.
- Live step implied: none.
- Fixed since the pinned commit: no (file unchanged).

### F-DBM-09-S004  No test drives the changed failure-window line or the per-job condition codes this migration introduced

- Severity: low
- Aspect: tests
- Where: supabase/migrations/20260723140000_operations_automation_cron_health.sql:217-218 (`lt.end_time >= now() - e.stale_after`), :1119-1141 (condition codes `job_missing`, `job_inactive`, `terminal_failure`, `stale_success`, `no_success_yet`, `schedule_mismatch`, `job_degraded`); supabase/tests/operations_automation_cron_health_test.sql:31,427
- Effective: yes (the same logic is in the latest definitions, e.g. supabase/migrations/20260925120000_health_card_variant_coverage.sql:1555 region)
- What is wrong: The paired suite defines a helper that inserts a `failed` run (`oac_fail`, line 31) but calls it only once, in the output-leak case G (line 427), which asserts nothing about state. Cases B to F cover staleness of the last success, the no-success case, isolation from the platform state and severity by the critical flag. Nothing asserts that a recent terminal failure of a non-critical job reads `failing` within its own window, that an old failure outside the window does not, or the `condition_code` values; `schedule_mismatch`, `job_missing`, `job_inactive` and `stale_success` appear in no test in the repository. A mutant that replaced `e.stale_after` with the old six-minute literal in the failure branch, or that mislabelled a code, would pass this suite. The critical-job version of the failure rule is tested in operations_health_center_test.sql (cases 2 and 3), the per-cadence version is not.
- Evidence: `grep -n "oac_fail" supabase/tests/operations_automation_cron_health_test.sql` returns lines 31 and 427 only; `grep -ln` for the four codes over supabase/tests/*.sql returns nothing (search validated: `no_success_yet` and `terminal_failure` do match other suites).
- How to reproduce or confirm: apply the mutant to a clone and run the suite (not executed here; the definitions in this package are superseded, so the mutant would be applied to the latest definition).
- Impact: a regression in sparse-job failure detection or in alert classification would not be caught before release.
- Confidence: confirmed (gap by search); the mutant outcome is likely, not run.
- Suggested fix: Add cases for a failed run inside and outside the per-cadence window on a non-critical job, and assert the derived `condition_code` for each branch.
- Live step implied: none.
- Fixed since the pinned commit: no (same helper use at supabase/tests/operations_automation_cron_health_test.sql:31 and :427 in the current tree).

### F-DBM-09-S005  The job allowlist and its counts are maintained by hand in three places inside one function

- Severity: info
- Aspect: duplicate code, maintainability
- Where: supabase/migrations/20260723140000_operations_automation_cron_health.sql:185-191 (the `expected` CTE), :290-316 (hand-written fallback `jsonb_build_array` of five job objects), :745-747 (`'expected_jobs',5`, `'critical_jobs',3`, `'automation_jobs',2`)
- Effective: yes (later migrations extend the same three places; the current latest has six jobs and `'expected_jobs',6` at supabase/migrations/20261016120000_refund_retry_backoff.sql:2180)
- What is wrong: Adding a job needs three coordinated edits (CTE, fallback list, constants). If one is missed, the fallback path (only reached when the cron query errors) lists the wrong set and the counts misreport. No defect exists in this migration; the three copies agree at five and three plus two. I checked the latest definition and its three copies still agree at six.
- Evidence: lines quoted above; count of `jsonb_build_object('job_name'` in the latest definition is six.
- How to reproduce or confirm: read-only comparison of the three sites.
- Impact: low; only the degraded fallback path and a display count.
- Confidence: confirmed.
- Suggested fix: derive the fallback list and the counts from the one `expected` set.
- Live step implied: a new migration (owner-approved apply) if ever changed.
- Fixed since the pinned commit: no.
