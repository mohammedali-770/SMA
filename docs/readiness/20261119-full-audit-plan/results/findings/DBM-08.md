# DBM-08 findings

Package: one migration, `supabase/migrations/20260723090000_smart_operations_alerts_digest.sql`, 2,771 lines, read in two slices (1-2046 and 2047-2771) by earlier auditors whose notes are `results/notes/slices/DBM-08-s1.md` and `DBM-08-s2.md`. This file consolidates their eleven draft findings into ten: slice 2's D2-2 (the digest generator returns normally on failure) is the same defect as slice 1's D1-1 (the evaluator does), in the same handler pattern and against the same monitor, so it is folded into F-DBM-08-001 as a second location.

Consolidation spot-check: the cited lines for F-DBM-08-001 (1824-1833, and `20261016120000_refund_retry_backoff.sql:1333`, with `grep -n operations_alert_runs` of that file printing nothing while the same grep finds the evaluator allowlist row), F-DBM-08-003 (318, 1245-1271), F-DBM-08-004 (1978-1996) and F-DBM-08-006 (2537-2546) were re-read from disk and say what the drafts quote. No draft was dropped or downgraded.

No money-path function is defined in this file, so §5.2's worked orders do not apply. No critical or high finding.

### F-DBM-08-001 A failing alert evaluator or digest generator looks healthy to the scheduled-jobs monitor, so alerting can stop with no alert

- Severity: medium
- Aspect: failure, observability, truth of comments
- Where: (1) evaluator: `supabase/migrations/20260723090000_smart_operations_alerts_digest.sql:1826-1833` (`public.operations_alerts_evaluate`, inner `exception when others` handler). The effective monitor is `supabase/migrations/20261016120000_refund_retry_backoff.sql:1333` (`public.operations_health_snapshot_internal`, allowlisted job `operations-alerts-evaluator`). (2) digest generator: `supabase/migrations/20260723090000_smart_operations_alerts_digest.sql:2296-2301` (`public.operations_digest_generate`, `exception when others`), effective copy `supabase/migrations/20260903120000_operations_alert_email_dispatch.sql:432-436`, monitored as job `operations-digest-generator` (`interval '130 minutes'`) at `20261016120000_refund_retry_backoff.sql:1334`. The invalid-timezone path at 2210-2214 also returns normally.
- Effective: yes. `operations_alerts_evaluate` is defined only in this file (`grep -ln "function public.operations_alerts_evaluate(" supabase/migrations/*.sql` lists one file), and the monitor is the last definition of the snapshot core.
- What is wrong: every error inside the evaluator's work block is caught, written to `operations_alert_runs` as `status='failed'`, and returned as an ordinary jsonb value. The cron command therefore completes without error, so `cron.job_run_details` records the run as succeeded. The only automated watcher of the evaluator is the snapshot's scheduled-jobs check, which reads `cron.job_run_details` alone. It never reads `operations_alert_runs`: grepping `operations_alert_runs` in `20261016120000_refund_retry_backoff.sql` finds nothing, while the same grep over `supabase/migrations/` finds `20260903120000` and `20261001120000`, so the term works. A regression that makes every evaluation fail therefore leaves the Scheduled Jobs card `healthy`, and no alert is opened. The alert system is the thing that stopped.
- Evidence: lines 1826-1832: `exception when others then` … `update public.operations_alert_runs set status = 'failed', safe_error_code = sqlstate, finished_at = now() where id = v_run_id; return jsonb_build_object('status', 'failed', 'safe_error_code', sqlstate);`. Line 1576 inserts the run row outside that block. `20261016120000…:1333`: `('operations-alerts-evaluator'::text,'operations_alerts'::text,'*/5 * * * *'::text, false, interval '15 minutes')`, judged on cron run status and freshness only. On clone `audit_dbm_08_1` I replaced `operations_alerts_derive` with a body that runs `raise exception 'probe' using errcode='XX000'`, then ran `do $$ declare r jsonb; begin r := public.operations_alerts_evaluate(); raise notice 'returned normally: %', r; end $$;`. Output: `NOTICE: returned normally: {"status": "failed", "safe_error_code": "XX000"}`, and the ledger's newest row was `failed|XX000`. Digest generator (merged from slice 2's draft D2-2): lines 2296-2300 carry the identical handler, `update public.operations_alert_runs set status = 'failed' … return jsonb_build_object('status', 'failed', 'safe_error_code', sqlstate);`, and a grep of `20261016120000_refund_retry_backoff.sql` for `operations_digest` finds only `:1334` and `:1455`, both the cron allowlist.
- How to reproduce or confirm: clone `sma_chain_template` and set `alert_evaluation_enabled = true`. Redefine `operations_alerts_derive` to raise, call `select public.operations_alerts_evaluate();`, and note that the statement succeeds. To confirm the cron half, schedule it with pg_cron on a local instance whose cron worker runs, and read `cron.job_run_details.status` for that run.
- Impact: operators and, once `external_dispatch_enabled` is on, email recipients stop receiving any alert, for any subsystem, until someone happens to open the Alerts page. The staff summary there shows the latest run's `status` (slice 2, around line 2400). Nothing pushes that failure to anyone. CLAUDE.md §8 records email alerts (X3) as the intended answer to "who finds out when something breaks". For the digest job, daily digests (and digest emails once dispatch is on) stop with nothing alerting; that half alone would be low, because the digest is a summary and no incident is missed by itself. The severity is set by the evaluator half.
- Confidence: confirmed that the evaluator returns normally on failure (local probe). Likely that pg_cron records such a run as succeeded: that is pg_cron's documented behaviour for a command that returns without error, but it was not executed through the cron worker here. The digest half was confirmed by reading only (same pattern as the executed evaluator probe).
- Suggested fix: have the health core read the newest `operations_alert_runs` row for `kind='evaluate'` and treat consecutive `failed` runs as a failing job. Or re-raise after recording the failure, for example by recording it in an autonomous step such as a separate cron statement, so that cron sees it.
- Live step implied: a migration redefining `operations_health_snapshot_internal` (owner-approved apply, §5).

### F-DBM-08-002 No flap damping: every reappearance of a condition is a new, notified alert

- Severity: low
- Aspect: correctness, failure, concurrency
- Where: `supabase/migrations/20260723090000_smart_operations_alerts_digest.sql:1648-1688` (open pass: new generation and `opened` event) and `:1771-1797` (recovery pass) in `public.operations_alerts_evaluate`
- Effective: yes (only definition)
- What is wrong: an open alert recovers on the first five-minute tick where its fingerprint is absent. It reopens as a new generation, with an `opened` event and outbox rows, on the next tick where the fingerprint is present. There is no minimum-open or minimum-recovered time. A condition that oscillates around a threshold produces up to 12 opened plus 12 recovered notifications an hour for one fingerprint, and each one is a fresh episode, so the reminder cooldowns do not apply. The 6-minute job freshness rule against 5-minute ticks, and the 30-minute stale-payment window, are examples of such thresholds. With email dispatch enabled (`20260903120000`), each of those episodes is eligible for email.
- Evidence: line 1650 `select coalesce(max(generation), 0) + 1 into v_gen`, then the insert at 1654 and, when `v_baseline` is false, `'opened'` plus `operations_alerts_outbox_for_event` at 1675-1686. On clone `audit_dbm_08_2`, after a baseline run, toggling `system_rule_overrides` between `{"lazywait":{"muted":true}}` and `{}` four times gave `lazywait:sync_health` generations 1 (recovered), 2 (recovered) and 3 (open). Events: `baseline_observed 1`, `opened 2`, `recovered 2`; 6 outbox rows. `supabase/tests/operations_alerts_digest_test.sql:525-579` asserts the reopen as intended behaviour, and `docs/OPERATIONS_ALERTS_DIGEST.md:412-414` documents it.
- How to reproduce or confirm: the clone sequence above, or a source health card whose state alternates between ticks.
- Impact: notification noise for on-call staff, which grows once email is on. Noise trains people to ignore alerts. Nothing is lost or exposed.
- Confidence: confirmed (local run). Whether real conditions flap often enough to matter is unknown; that needs a read of the live `operations_alert_state` generation counts per fingerprint (aggregates only, Phase 7).
- Suggested fix: require a condition to be absent for N ticks before recovering, or suppress the notification on a reopen within a cooldown of the last recovery.
- Live step implied: migration apply (owner, §5).

### F-DBM-08-003 One account-deletion manual-review backlog opens two warning alerts

- Severity: low
- Aspect: correctness, dead and duplicate code
- Where: `supabase/migrations/20260723090000_smart_operations_alerts_digest.sql:1245-1253` (`account_deletion:health`, condition `degraded` when `v_due = 0`) and `:1263-1271` (`account_deletion:manual_review_backlog`) in `public.operations_alerts_derive`. The cause is the snapshot rule `when v_ad_manual_review > 0 then 'degraded'` at `:318`.
- Effective: yes. The last definition, `20260914120000_platform_rollup_suppression.sql`, keeps the behaviour: run on clone `audit_dbm_08_2`, which holds the full chain.
- What is wrong: the snapshot marks account deletion `degraded` only because rows sit in `manual_review`. The deriver then emits that state as `account_deletion:health` / `degraded`, and separately emits `account_deletion:manual_review_backlog`. The comment at 1263-1264 says the backlog is "a DISTINCT ongoing condition … (it can persist while the processor itself is healthy)". But the processor is not reported healthy in that case: its state is `degraded` for the same reason. So one cause opens two alerts and two notifications.
- Evidence: query on the clone: `select public.operations_alerts_derive(jsonb_build_object('overall_state','degraded','systems', jsonb_build_array(jsonb_build_object('id','account_deletion','state','degraded','details', jsonb_build_object('manual_review_count',2,'due_count',0)))), '{}'::jsonb)`. It returned two conditions: `account_deletion:health` (`degraded`, warning) and `account_deletion:manual_review_backlog` (warning).
- How to reproduce or confirm: the query above on any clone.
- Impact: duplicate warnings. The `degraded` one also hides its cause (its evidence carries `due_count: 0` and no manual-review count).
- Confidence: confirmed
- Suggested fix: in the `degraded` arm, emit nothing when the only reason is the manual-review count (`v_due = 0 and v_manual > 0`), or remove the manual-review rule from the snapshot state.
- Live step implied: migration apply (owner, §5).

### F-DBM-08-004 Digest content: "still open" lists warnings before criticals, and "top recurring" counts lifetime ticks, not the period

- Severity: low
- Aspect: correctness, truth of names
- Where: `supabase/migrations/20260723090000_smart_operations_alerts_digest.sql:1980` (`order by s.severity desc`) and `:1984-1996` (`sum(s.occurrence_count)` at 1990) in `public.operations_digest_build`. In the effective body these are `20260915120000_digest_external_delivery_line.sql:145` and `:155-157`.
- Effective: yes. The effective body carries the same lines, since it was derived from this one by four anchored substitutions.
- What is wrong: (a) `severity` is text, and `'warning' > 'critical'`: on the clone, `select string_agg(x, ',' order by x desc) from unnest(array['critical','warning']) x` returned `warning,critical`. The stored `still_open` list therefore puts warnings first. (b) The top-recurring query keeps alerts whose life overlaps the period but sums `occurrence_count`, which is the alert's lifetime number of five-minute observations. An alert open for 30 days shows about 8,600 in one day's digest, rendered as `subsystem / code × N` under "أكثر الحالات تكرارًا" and its English twin.
- Evidence: the lines quoted above, and the clone query output. `still_open` and `top_recurring` have no TypeScript consumer (`grep -rn "still_open\|top_recurring" --include=*.ts --include=*.tsx`, run from the repository root, printed nothing). The same grep with `rendered_body` finds `src/components/admin/OperationsAlertsPanel.tsx:411`, so the search works. So (a) affects only the stored `content` jsonb, and (b) is also rendered in the body.
- How to reproduce or confirm: on a clone, insert one open warning and one open critical alert. Call `operations_digest_build('en', now()-interval '1 day', now(), current_date, 'Asia/Riyadh', true)` and read `content->'still_open'` and the body's top-recurring lines.
- Impact: a misleading count in a stored daily report that operators read. No data, money or access effect.
- Confidence: confirmed for (a) (query) and for (b) by reading the code. The rendered number in (b) was not produced on a fixture.
- Suggested fix: order by `case severity when 'critical' then 0 else 1 end`. For the period count, count `operations_alert_events` inside the period, or label the figure as lifetime observations.
- Live step implied: migration apply (owner, §5).

### F-DBM-08-005 Digest schedule settings accept values that silently stop or shift the daily digest

- Severity: low
- Aspect: inputs, correctness, time, failure
- Where: `supabase/migrations/20260723090000_smart_operations_alerts_digest.sql:2219-2226` (`public.operations_digest_generate`, before-time gate) and `:2687-2706` (`public.operations_alert_settings_update`, `timezone` and `digest_local_time` arms). Effective copies: `supabase/migrations/20260903120000_operations_alert_email_dispatch.sql:337` and `:508-526`. The schedule is `0 * * * *` (`20260723120000_activate_operations_alerts_digest_cron.sql:194-198`).
- Effective: yes. Both effective bodies keep the same gate and the same parsing; the test below ran the effective functions on a full-chain clone.
- What is wrong: (a) the generator runs hourly at minute 0 and generates the previous local day's digest only at a tick whose local time is not earlier than `digest_local_time`, and only during that local day; it never backfills. Any `digest_local_time` later than 23:00 local therefore never matches, and no digest is ever generated. `'24:00'` is accepted, because PostgreSQL's `time` type allows `24:00:00`. Every tick is recorded as `skipped / before_digest_time`, which the cron monitor sees as a successful run. (b) The timezone check (`perform now() at time zone v_txt`) accepts POSIX offset strings, whose sign is the reverse of ISO usage: `'UTC+3'` means three hours west of UTC, not Riyadh.
- Evidence: lines 2221-2225: `if v_local_now::time < v_settings.digest_local_time then update … skip_reason = 'before_digest_time' …`; line 2703: `v_s.digest_local_time := (v_val #>> '{}')::time;`; line 2693: `perform now() at time zone v_txt;`. On clone `audit_dbm_08_s2` with `digest_generation_enabled = true`: 72 hourly `operations_digest_generate(<t>)` calls from `2026-11-01 00:00+03` gave 6 digests with `digest_local_time = '23:00'`, 0 digests with `'23:30'` (all 72 runs `before_digest_time`), and 0 with `'24:00'`. As admin (`set test.is_admin = 'true'`), `operations_alert_settings_update('{"digest_local_time":"24:00"}')` returned `24:00:00`, and `'{"timezone":"UTC+3"}'` returned `UTC+3`. `select to_char(timestamptz '2026-11-01 12:00:00+00' at time zone 'UTC+3','HH24:MI')` returned `09:00`; the same with `'Asia/Riyadh'` returned `15:00`.
- How to reproduce or confirm: the clone steps above.
- Impact: an administrator who sets a late send time, or a POSIX-style offset, gets no daily digest at all, or one built over the wrong local day, with no error and a healthy cron card. Once `external_dispatch_enabled` is on, the email digest is lost too. Only an AAL2 admin can make the change, and the console currently only displays the field (`src/components/admin/OperationsAlertsPanel.tsx:555`), so it needs a direct RPC call today.
- Confidence: confirmed (local execution of the effective functions).
- Suggested fix: reject `digest_local_time` values after the last hourly tick (or make the gate "first tick at or after the time, or the first tick of the next day if none"), reject `24:00`, and accept only IANA zone names (for example by checking `pg_timezone_names`).
- Live step implied: migration apply (owner, §5).

### F-DBM-08-006 The alert timeline returns the oldest 200 events, so a long-running alert's recovery is not shown

- Severity: low
- Aspect: correctness
- Where: `supabase/migrations/20260723090000_smart_operations_alerts_digest.sql:2537-2546` (`public.operations_alert_timeline`)
- Effective: yes (only definition)
- What is wrong: the events sub-select orders by `created_at` ascending and takes `limit 200`, so once an alert has more than 200 events, the newest ones, including `recovered`, are dropped. An open critical alert gets a `reminder` event every `critical_reminder_minutes` (default 240, minimum 5), so it passes 200 events after about 33 days at the default, or under 17 hours at the minimum. An alert that alternates between warning and critical adds an `escalated` or `downgraded` event every tick. The response carries no truncation marker, and the console shows the list as complete.
- Evidence: lines 2540-2544: `from public.operations_alert_events where alert_id = p_alert_id order by created_at limit 200`. On clone `audit_dbm_08_s2`, an alert with 1 `opened`, 220 `reminder` and 1 `recovered` event (inserted in a rolled-back transaction) returned 200 events, the last one a `reminder`, and 0 `recovered`.
- How to reproduce or confirm: the clone fixture above, then `select public.operations_alert_timeline('<id>')` with `set test.is_staff = 'true'`.
- Impact: an operator investigating a long incident sees a timeline that stops weeks before the end and does not show when it recovered.
- Confidence: confirmed
- Suggested fix: take the newest 200 (order descending in the sub-select, re-sort ascending outside), or keep the first and last events plus a `truncated` count.
- Live step implied: migration apply (owner, §5).

### F-DBM-08-007 Comment cites `_shared/whatsappSend.ts:71,62`; the code is now at lines 98 and 107, and the stale citation is in the effective body

- Severity: low
- Aspect: truth of comments
- Where: `supabase/migrations/20260723090000_smart_operations_alerts_digest.sql:536` in `public.operations_health_snapshot_internal`. The same text is copied into every later redefinition, including the effective `20261016120000_refund_retry_backoff.sql:1792`.
- Effective: yes (the comment is in the effective body)
- What is wrong: the comment says the OTP path calls `getProviderConfig(admin, 'whatsapp')` at `_shared/whatsappSend.ts:71,62`. At the pinned tree those calls are at `:98` (`getOtpPepper`) and `:107` (`resolveWhatsAppConfig`). Lines 62 and 71 are other code. The behavioural claim is still true: a single `whatsapp` row, non-trimming `str()` at `:59`, and all three fields required at `:115`.
- Evidence: `grep -n "getProviderConfig" supabase/functions/_shared/whatsappSend.ts` prints `17: import …`, `98: const cfg = await getProviderConfig(admin, 'whatsapp');` and `107: const cfg = await getProviderConfig(admin, 'whatsapp');`. `grep -n "whatsappSend.ts:71,62" supabase/migrations/*.sql` lists ten migrations, the last being `20261016120000…:1792`.
- How to reproduce or confirm: the two greps above.
- Impact: a reader following the citation lands on unrelated lines. No runtime effect.
- Confidence: confirmed
- Suggested fix: cite function names instead of line numbers when the body is next redefined.
- Live step implied: none (a comment changes only with the next redefinition of the function).

### F-DBM-08-008 Two stored function comments still say external dispatch cannot be enabled

- Severity: low
- Aspect: truth of comments
- Where: `supabase/migrations/20260723090000_smart_operations_alerts_digest.sql:2309-2310` (`comment on function public.operations_digest_generate(timestamptz)`) and `:2770-2771` (`comment on function public.operations_alert_settings_update(jsonb)`)
- Effective: yes. `create or replace function` in `20260903120000` keeps the existing comment, and no later migration has a `comment on function` for either name (grep of `supabase/migrations/*.sql` lists only this file's four comment statements, which is the known positive).
- What is wrong: the catalog still says the generator "records an in-app outbox row only — no external delivery exists in this version", and that the settings RPC "Hard-rejects enabling external dispatch in this version". Both are false for the effective code: `20260903120000…:390-404` enqueues an email digest row when dispatch is enabled, and the effective RPC accepts `external_dispatch_enabled: true`.
- Evidence: on clone `audit_dbm_08_s2`, `select obj_description(oid,'pg_proc')` for both functions returned the two sentences quoted. In a rolled-back transaction as admin, `operations_alert_settings_update('{"external_dispatch_enabled":true}')->>'external_dispatch_enabled'` returned `true`.
- How to reproduce or confirm: the two queries above on any full-chain clone.
- Impact: anyone reading the database catalog (Supabase Studio, an advisor, a later audit) is told that email dispatch is impossible, the same mistake CLAUDE.md §8 records for the console caption. No runtime effect.
- Confidence: confirmed
- Suggested fix: re-issue both `comment on function` statements in the next migration that touches these functions.
- Live step implied: migration apply (owner, §5).

### F-DBM-08-009 The table revokes leave the identity sequence `operations_alert_runs_id_seq` writable by `anon` and `authenticated`

- Severity: info
- Aspect: authorization (least privilege)
- Where: `supabase/migrations/20260723090000_smart_operations_alerts_digest.sql:880-897` (`id bigint generated always as identity`, then `revoke all on public.operations_alert_runs from public, anon, authenticated;`)
- Effective: yes (no later migration changes the sequence's ACL; read on the full-chain clone)
- What is wrong: the project's `pg_default_acl` gives `anon` and `authenticated` `rwU` on new sequences. Line 897 revokes table privileges only, so the identity sequence keeps `anon=rwU` and `authenticated=rwU`. A role holding UPDATE can call `setval`, and setting it to the maximum would make the evaluator's first statement (line 1576) fail on every tick. That first statement is outside the exception block, so this failure would be visible.
- Evidence: on clone `audit_dbm_08_1`, `relacl` of `operations_alert_runs_id_seq` was `{anon=rwU/root,authenticated=rwU/root,service_role=rwU/root,root=rwU/root}`, and `pg_default_acl` held `S|{anon=rwU/root,authenticated=rwU/root,service_role=rwU/root}`. Across all public sequences, 17 of 17 grant UPDATE to `anon` (`has_sequence_privilege('anon', oid, 'UPDATE')`). So this is the project-wide default, not something this file introduced.
- How to reproduce or confirm: the catalog queries above on a clone. Whether PostgREST exposes `setval`/`nextval` (it serves only the configured schemas, and these are `pg_catalog` functions) is the reachability question. It was not tested here.
- Impact: none known through the API. This is defence in depth for any future direct-connection or exposed-schema change.
- Confidence: confirmed for the grant. Suspected not reachable; a PostgREST call against a local stack would settle it.
- Suggested fix: cross-cutting (X01 access audit). Revoke sequence privileges from `anon`/`authenticated` project-wide, or alter the default ACL for sequences.
- Live step implied: migration apply (owner, §5), if taken up by X01.

### F-DBM-08-010 `operations_alert_settings_safe` is declared `immutable`, but its output depends on the session time zone

- Severity: info
- Aspect: correctness (volatility label)
- Where: `supabase/migrations/20260723090000_smart_operations_alerts_digest.sql:2367-2374` (`public.operations_alert_settings_safe`)
- Effective: yes (only definition)
- What is wrong: `to_jsonb(p)` renders the row's `timestamptz` columns in the session's `TimeZone`, so the function is stable at most. An `immutable` label lets the planner fold or cache a call, which could return a value rendered in another zone.
- Evidence: on clone `audit_dbm_08_s2`, `created_at` from the function was `2026-11-19T11:41:04…+00:00` under `set timezone='UTC'` and `2026-11-19T14:41:04…+03:00` under `set timezone='Asia/Riyadh'` for the same row.
- How to reproduce or confirm: the two queries above.
- Impact: none observed. It is called only from plpgsql with a row variable, where nothing is folded, and both renderings are the same instant.
- Confidence: confirmed for the dependency; no harmful call site found.
- Suggested fix: mark it `stable` when it is next redefined.
- Live step implied: none until the function is next redefined.
