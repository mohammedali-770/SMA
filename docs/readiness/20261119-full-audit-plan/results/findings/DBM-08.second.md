# DBM-08 second read: findings

Package DBM-08 is one file, `supabase/migrations/20260723090000_smart_operations_alerts_digest.sql` (2771 lines, blob 1c02d4c27811). This is the independent second read. I did not open any file under `results/`. One slip, recorded for honesty: a `grep -rl` over `docs` listed the file names that sit under `results/` (names only, no content opened). It did not shape these findings.

Scope of the read: every line, lenses 5.1 and 5.2. Local checks ran on two clones of the chain template: `audit_dbm_08_s1` (this file re-applied on top of the chain, so the original function bodies run) and `audit_dbm_08_s2` (the chain as built, so the latest definitions run). Both clones were dropped afterwards. The template was never modified.

What held up, so the reader knows it was tested and not skipped:

- The header claim that the internal snapshot is the verbatim body of the earlier health summary minus the staff gate is true. A diff of `20260722100000_operations_health_center.sql:55-813` against this file's `:40-794` shows only the function name and the four removed gate lines.
- Every table in the file has RLS enabled and zero policies. `information_schema.role_table_grants` shows no `anon`, `authenticated` or `PUBLIC` grant of any kind, `TRUNCATE`, `TRIGGER` and `REFERENCES` included, on any `operations_*` table. The query was proven able to see grants (it lists `authenticated` on `profiles` and `anon` on `products`).
- Every function's grants behave as written: `anon` is refused `operations_health_summary`; `authenticated` is refused the evaluator and the settings table; non-staff `authenticated` gets `42501` from the staff read RPCs and from the settings update. `is_staff()` is admin or accountant at AAL2, and `is_admin()` is admin at AAL2, so the read gate is narrow.
- Every gate runs before any read or write. No dynamic SQL beyond two constant strings. All object references in the snapshot are schema-qualified, so a temp-schema shadow cannot change a table the definer function reads.
- Name resolution: the snapshot, the evaluator (run twice), the derivation, the digest build and the digest generator all executed on the clone with no `safe_error_code`. `lazywait_sync_health_summary()` and `order_integrity_health_summary()` carry no staff gate and are granted to `service_role` only, so the dynamic call inside the definer snapshot works for the service-role evaluator.
- The file is idempotent: a second apply over the existing schema returned exit 0 with no error.
- The advisory-lock keys used here do not collide with any other `c_lock_key` in the tree. The digest generator's key is reused by its own later redefinition only.
- No `\u` escapes, no bidi or control characters (checked with a script that flags category Cf and Cc; its positive control caught U+202E), no CR, no `cron.schedule`, no `net.http_*`, no `vault.` reference in the file.
- The file has no in-file verification block; its claims are asserted only by `supabase/tests/operations_alerts_digest_test.sql`. Noted, not filed as a finding.

Seven functions here are superseded by later migrations (the snapshot core, `operations_alerts_derive`, `operations_alerts_render_event`, `operations_digest_build`, `operations_digest_generate`, `operations_alerts_outbox_for_event`, `operations_alert_settings_update`). Findings against those say whether the later body still carries the defect. The file is byte-identical in the current tree (`cmp` against `auditcur3`, tip 50a2241).

### F-DBM-08-S001 Daily digest lists warning alerts before critical ones in the "still open" content

- Severity: low
- Aspect: correctness, truth of output, tests
- Where: `supabase/migrations/20260723090000_smart_operations_alerts_digest.sql:1980` (`operations_digest_build`); same expression carried into `supabase/migrations/20260915120000_digest_external_delivery_line.sql:145`
- Effective: yes (the 20260915 redefinition is the live body and keeps the expression)
- What is wrong: the `still_open` array is built with `order by s.severity desc, s.first_seen_at`. `severity` is text; `'warning'` sorts after `'critical'`, so descending order puts warnings first. The inbox RPC `operations_alerts_list` orders critical first with an explicit `case`, so the two surfaces disagree.
- Evidence: line 1980 reads `order by s.severity desc, s.first_seen_at), '[]'::jsonb)`. On clone `audit_dbm_08_s1`, with one open warning and one open critical alert inserted in a rolled-back transaction, `jsonb_path_query_array(digest_build(...)->'content'->'still_open', '$[*].severity')` returned `["warning", "critical"]`. No test names `still_open` (`grep -rc still_open supabase/tests` is 0 for every file; the same search for `database_jobs:job_health` finds hits, so the search works).
- How to reproduce or confirm: on a clone, insert two `operations_alert_state` rows with severity `warning` and `critical`, status `open`, then call `public.operations_digest_build('en', now()-interval '1 day', now()+interval '1 day', current_date, 'Asia/Riyadh', true)` and read `content.still_open`.
- Impact: the stored digest content (`operations_digest_runs.content`) lists the least urgent open alerts first. The rendered text body does not print this list, so the effect is limited to consumers of `content`, which `operations_digest_list` returns to staff. I did not trace which screen renders it. Low.
- Confidence: confirmed
- Suggested fix: order by a `case when severity = 'critical' then 0 else 1 end`, as the inbox RPC does, and add a test that pins the order.
- Live step implied: a new migration redefining `operations_digest_build` (owner-approved apply under CLAUDE.md section 5). Stored digests already written keep the old order.
- Fixed since the pinned commit: no. Current tree `supabase/migrations/20260915120000_digest_external_delivery_line.sql:145` still has the same ordering.

### F-DBM-08-S002 Muting a subsystem records "Alert recovered" events and in-app notifications for alerts that have not recovered

- Severity: low
- Aspect: truth of output, correctness
- Where: `supabase/migrations/20260723090000_smart_operations_alerts_digest.sql:1180-1185` (muted systems skipped in `operations_alerts_derive`), `:1772-1797` (recovery pass in `operations_alerts_evaluate`), `:1356-1357` (jobs muted via `database_jobs`)
- Effective: yes (`operations_alerts_evaluate` is defined only here; the later derive bodies keep `continue` on `muted`)
- What is wrong: a muted subsystem simply emits no condition. The evaluator cannot tell "condition gone" from "condition hidden", so every open alert of that subsystem goes through the recovery pass: status `recovered`, an event of type `recovered`, and (when the alert had been notified and recovery notifications are on) two in-app outbox rows reading "Alert recovered". The condition may still be failing. The daily digest then counts these in "Recovered during the period".
- Evidence: on clone `audit_dbm_08_s1` with evaluation enabled, run 1 opened 7 alerts (two critical). After setting `system_rule_overrides` to mute `database_jobs`, `platform`, `lazywait`, `order_integrity` and `account_deletion`, run 2 returned `"recovered": 7, "conditions_active": 0` and `operations_alert_events` held 7 `opened` and 7 `recovered` rows, none suppressed. Outbox subjects: `[INFO] Scheduled Jobs — Alert recovered` and `[معلومة] المهام المجدولة — تعافي تنبيه`. The paired suite pins the behaviour as intended: `supabase/tests/operations_alerts_digest_test.sql:729` raises `muted subsystem must recover its open alerts`. So the lifecycle is deliberate; the defect is what it is called and who is told.
- How to reproduce or confirm: the commands above, in a rolled-back transaction on a clone.
- Impact: an operator who mutes a noisy but real failure sees a recovery notice and a lower open count. With email dispatch enabled (later migrations), a recovered mail can go out for something still broken. Unmuting reopens it as a new generation with a fresh "opened" notice. No data loss.
- Confidence: confirmed
- Suggested fix: close muted alerts with a distinct lifecycle event (for example `muted`) that is notification-suppressed and excluded from the digest's recovered count, or leave them open and silent.
- Live step implied: a migration redefining `operations_alerts_evaluate` (and the digest counters), owner-approved apply; the test at line 729 would change with it.
- Fixed since the pinned commit: no. `operations_alerts_evaluate` has a single definition and the file is identical in the current tree.

### F-DBM-08-S003 `digest_local_time` accepts 24:00, which silently stops every future digest

- Severity: low
- Aspect: inputs, failure visibility
- Where: `supabase/migrations/20260723090000_smart_operations_alerts_digest.sql:2698-2706` (`operations_alert_settings_update`, key `digest_local_time`) and `:2221` (`operations_digest_generate`); carried into `supabase/migrations/20260903120000_operations_alert_email_dispatch.sql:337` and `:524`
- Effective: yes (both later bodies keep the same cast and comparison)
- What is wrong: the value is validated only by `(v_val #>> '{}')::time`. PostgreSQL accepts `'24:00'` as `24:00:00`. The generator skips whenever `v_local_now::time < digest_local_time`. Every local time of day is below `24:00:00`, so the test is always true and the run is skipped every time with `skip_reason = 'before_digest_time'`.
- Evidence: `select '24:00'::time` returns `24:00:00`. On clone `audit_dbm_08_s1` with `digest_generation_enabled = true` and `digest_local_time = '24:00'`, `operations_digest_generate()` and `operations_digest_generate('2026-11-20 20:59:59+00')` both returned `{"reason": "before_digest_time", "status": "skipped"}`. The test suite never names `24:00` (search returns 0; positive control `before_digest_time` returns 1).
- How to reproduce or confirm: set the setting through the RPC as an admin, or by `update` on a clone, then call `operations_digest_generate()`.
- Impact: an admin typing 24:00 (a natural way to say midnight) disables the daily digest with no error and no alert; the only trace is a `skipped` run row. Low because it needs an admin mistake and the digest is informational.
- Confidence: confirmed
- Suggested fix: reject `'24:00'` (or any value whose `extract(hour ...)` is 24) in the RPC; consider a CHECK on the column.
- Live step implied: a migration redefining the settings RPC (and optionally adding a CHECK); owner-approved apply.
- Fixed since the pinned commit: no. Current tree `supabase/migrations/20260903120000_operations_alert_email_dispatch.sql:524` still uses the bare cast.

### F-DBM-08-S004 The alert timeline returns the oldest 200 events, so the newest events (including recovery) vanish on long-lived alerts

- Severity: low
- Aspect: correctness, data
- Where: `supabase/migrations/20260723090000_smart_operations_alerts_digest.sql:2537-2547` (`operations_alert_timeline`)
- Effective: yes (single definition, identical in the current tree)
- What is wrong: the events subquery is `order by created_at limit 200`, ascending, so a long history is cut at the old end. An alert that has emitted more than 200 events shows its first 200 and hides the latest, which are the ones an operator opens the timeline to read.
- Evidence: on clone `audit_dbm_08_s1` with 300 `reminder` events and one final `recovered` event for one alert, the same ordered-limited subquery returned 200 of 301 rows and `bool_or(event_type = 'recovered')` was false. A critical alert reminds every 240 minutes by default (about 6 events a day), so 200 events is about 33 days of one critical alert. No test exercises the cap (`operations_alerts_digest_test.sql:169` only calls the function with a random id).
- How to reproduce or confirm: insert events as above on a clone and run the subquery from lines 2538-2546.
- Impact: only very long-lived alerts, which is exactly the case where history matters. Low.
- Confidence: confirmed (the subquery inside the RPC was run directly; the RPC itself was not called as a staff user, which does not change the query)
- Suggested fix: select the newest 200 in a subquery ordered descending, then order ascending outside; or paginate.
- Live step implied: a migration redefining the function; owner-approved apply.
- Fixed since the pinned commit: no.

### F-DBM-08-S005 The stored daily digest mixes point-in-time and period figures, so counts do not reconcile

- Severity: low
- Aspect: correctness, money-and-time (period boundaries), truth of output
- Where: `supabase/migrations/20260723090000_smart_operations_alerts_digest.sql:1950-1996` (`operations_digest_build`); carried into `supabase/migrations/20260915120000_digest_external_delivery_line.sql`
- Effective: yes
- What is wrong: three separate mismatches in one builder.
  1. "Still open" (lines 1972-1983) filters `s.status = 'open'` as of generation time, not as of `p_period_end`. The generator runs after the day closes, so an alert that was open at the end of the day and recovered before the digest ran (after midnight local, before the send time) is counted as opened, is not in the recovered count (its recovery is outside the period), and is not in still-open. It is in no closing figure at all.
  2. `top_recurring` (lines 1985-1996) sums `occurrence_count`, which is the lifetime total of the alert, not occurrences inside the period.
  3. `opened_count` counts only `opened` events (line 1950) while `content.opened` lists `opened`, `baseline_observed` and `escalated` events (line 1962).
- Evidence: on both clones, with one warning alert opened 20 Nov 10:00 UTC and recovered 21 Nov 05:00 UTC (occurrence_count 4320) and one open warning that escalated on 20 Nov, `operations_digest_build('en', '2026-11-19 21:00+00', '2026-11-20 21:00+00', '2026-11-20', ...)` returned `opened_count 2`, `recovered_count 0`, `unresolved_count 1`, `content.opened` with 3 entries, and `top_recurring` showing `occurrences: 4320` for a one-day period. No test names `top_recurring` or `still_open`.
- How to reproduce or confirm: the fixture above in a rolled-back transaction.
- Impact: the digest is the operator's morning summary; its totals can leave an incident out of both "recovered" and "still open" and overstate recurrence. No money or access effect. Low.
- Confidence: confirmed
- Suggested fix: derive still-open as of the period end from events (an alert is open at T if its open event is before T and no recovery event is before T), count occurrences from events in the period, and use one event-type set for count and list.
- Live step implied: a migration redefining `operations_digest_build`; owner-approved apply.
- Fixed since the pinned commit: no.

### F-DBM-08-S006 Changes to the alert settings, including muting critical subsystems and turning evaluation off, are not in the admin audit trail

- Severity: low
- Aspect: authorization, data (accountability)
- Where: `supabase/migrations/20260723090000_smart_operations_alerts_digest.sql:2748-2760` (`operations_alert_settings_update`, writes only `updated_by`); table at `:841-865`; audit triggers in `supabase/migrations/20261007120000_audit_trail.sql:354-379`
- Effective: yes
- What is wrong: an admin can set `alert_evaluation_enabled = false`, or `system_rule_overrides = {"platform":{"muted":true}, ...}`, which stops or hides critical alerts. The only record is `updated_by` (last writer, overwritten on the next change) and `updated_at`. The tree has an append-only `admin_action_audit` for menu, price, coupon and settings changes, but `operations_alert_settings` has no audit trigger.
- Evidence: `select tgname from pg_trigger where tgrelid = 'public.operations_alert_settings'::regclass and not tgisinternal` on the built chain returns only `set_operations_alert_settings_updated_at`. `grep -n operations_alert supabase/migrations/20261007120000_audit_trail.sql` returns nothing, while `app_settings` returns 7 matches in the same file (positive control).
- How to reproduce or confirm: the two commands above.
- Impact: nobody can later tell who muted the platform rollup, when, or for how long. With the alerting channel that watches orders, payments and the POS, that is a real accountability gap, and it is invisible after a second edit. Low because it needs an admin (AAL2) and the change is visible in the current settings row.
- Confidence: confirmed
- Suggested fix: attach the same audit trigger used for the other settings tables, or write a history row inside the RPC.
- Live step implied: a migration adding the trigger; owner-approved apply.
- Fixed since the pinned commit: no (current tree `20261007120000_audit_trail.sql` has no mention).

### F-DBM-08-S007 One manual-review request opens two alerts, and the code comment says the second can exist while the first cannot

- Severity: info
- Aspect: truth of comments, duplicate behaviour, tests
- Where: `supabase/migrations/20260723090000_smart_operations_alerts_digest.sql:318` (health state), `:1245-1252` and `:1263-1272` (derive); effective copy in `supabase/migrations/20260820160000_branch_availability_health_card.sql:1341`
- Effective: yes
- What is wrong: the snapshot sets account deletion to `degraded` whenever `manual_review_count > 0` (line 318). The derive then emits `account_deletion:health` (warning, code `degraded`) and, because `v_manual > 0`, also `account_deletion:manual_review_backlog` (warning). The comment at line 1263 says the backlog "can persist while the processor itself is healthy", which cannot happen through this snapshot.
- Evidence: `operations_alerts_derive('{"overall_state":"degraded","systems":[{"id":"account_deletion","state":"degraded","details":{"due_count":0,"manual_review_count":2}}],"jobs":[]}', '{}')` returned fingerprints `["account_deletion:health", "account_deletion:manual_review_backlog"]` on both clones (original and latest bodies). `grep -rn manual_review_backlog supabase/tests` returns nothing (positive control: `account_deletion:health` appears in `platform_rollup_suppression_test.sql:141`).
- How to reproduce or confirm: the call above.
- Impact: alert noise, two notices for one cause; no test covers the manual-review branch at all.
- Confidence: confirmed
- Suggested fix: either do not let manual review degrade the processor state, or drop the separate alert; add a test.
- Live step implied: migration (derive) and apply, if the owner wants it changed.
- Fixed since the pinned commit: no.

### F-DBM-08-S008 Comments in the superseded snapshot point at a file that no longer exists and at wrong line numbers

- Severity: info
- Aspect: truth of comments
- Where: `supabase/migrations/20260723090000_smart_operations_alerts_digest.sql:333` (`_shared/tap.ts resolveTapConfig`), `:535` (`_shared/whatsappSend.ts:71,62`)
- Effective: no (the snapshot body is redefined by later migrations; the comments describe a resolver and lines of code that no longer match)
- What is wrong: `supabase/functions/_shared/tap.ts` does not exist in the pinned or current tree. In `whatsappSend.ts`, line 62 is blank and line 71 is `ttlMinutes: number;`; the lookups the comment describes are at lines 91, 98 and 107.
- Evidence: `ls supabase/functions/_shared | grep -c '^tap'` is 0 in both trees (positive control: the same listing shows `whatsappSend.ts`). `sed -n '62p;71p;91p;98p;107p'` on `whatsappSend.ts` gives blank, `ttlMinutes: number;`, `.eq('provider_type', 'whatsapp');`, and two `getProviderConfig(admin, 'whatsapp')` lines.
- How to reproduce or confirm: the two commands above.
- Impact: none at run time. A reader auditing the "mirrors the runtime resolver" claim cannot follow it.
- Confidence: confirmed
- Suggested fix: none needed for the superseded body; keep comments in the live definitions free of line numbers.
- Live step implied: none.
- Fixed since the pinned commit: partly. The Tap resolver is gone because payments moved to a Moyasar-only path; the stale text stays in this immutable file.

### F-DBM-08-S009 The events table is described as append-only but only convention keeps it so

- Severity: info
- Aspect: truth of comments, data integrity
- Where: `supabase/migrations/20260723090000_smart_operations_alerts_digest.sql:941-960` (`operations_alert_events`), `:944` (`on delete cascade` from `operations_alert_state`)
- Effective: yes
- What is wrong: the comment says "Append-only lifecycle events", and the digest header calls events "the source of truth". No trigger blocks `UPDATE`, `DELETE` or `TRUNCATE`; `service_role` holds all of them, and deleting a state row cascades away its history. The audit tables added later do carry `append_only_rows` and `append_only_truncate` triggers (`supabase/migrations/20261007120000_audit_trail.sql:408-421`); these do not.
- Evidence: `information_schema.role_table_grants` for `operations_alert_events` lists `service_role` with `DELETE, TRUNCATE, UPDATE`, and `pg_trigger` on the table shows no non-internal trigger.
- How to reproduce or confirm: the two catalog queries above.
- Impact: the history and the digest numbers built from it rest on trusting every holder of the service key, which matches the platform's stated threat model. Low relevance; recorded for the claim.
- Confidence: confirmed
- Suggested fix: add the same append-only triggers, or reword the comment.
- Live step implied: migration if triggers are wanted.
- Fixed since the pinned commit: no.

### F-DBM-08-S010 `operations_alerts_safe_int` turns a numeric with a decimal scale or an out-of-range value into zero, which drops the count

- Severity: info
- Aspect: inputs, correctness
- Where: `supabase/migrations/20260723090000_smart_operations_alerts_digest.sql:1083-1094`
- Effective: yes (single definition)
- What is wrong: the function casts `(p ->> p_key)::integer` and returns 0 on any error. JSON `2.0` renders as `2.0`, which does not cast to integer, and a value above the integer range also fails. In `operations_alerts_derive` a zero critical count removes the `order_integrity:incidents` alert.
- Evidence: on clone `audit_dbm_08_s1`: `operations_alerts_safe_int('{"a":2.0}','a')` returned 0, `'{"a":2}'` returned 2, `'{"a":3000000000}'` returned 0.
- How to reproduce or confirm: the three calls above.
- Impact: none today, because every producer casts to `::integer` before building the snapshot (checked for the order-integrity, account-deletion and push counts in this file). It becomes a silent miss if a producer ever emits a numeric.
- Confidence: confirmed
- Suggested fix: cast through `numeric` and round, and fail loud for the alert counts.
- Live step implied: none unless a producer changes.
- Fixed since the pinned commit: no.
