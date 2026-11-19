# DBM-08 slice 1: `supabase/migrations/20260723090000_smart_operations_alerts_digest.sql` lines 1-2046

Range read: 1-2046

Read from disk in the audit worktree (file blob `1c02d4c2781a`, matches
`ledger.tsv`; worktree HEAD `416219b97b55` is the pinned tree plus the plan),
in consecutive ranges with no gap: 1-260, 261-520, 521-840, 841-1130,
1131-1410, 1411-1650, 1651-1890, 1891-2046. File sha256 `cd33079275b0`; no
document records a sha256 or md5 for this file (`grep` of `docs/` for
`20260723090000` finds only the ledger row 45 at `docs/MIGRATIONS.md:1701`,
which carries no fingerprint), so there was nothing to recompute. Zero `\u`
escapes (`grep -c '\\u'` printed `0`).

This part of the file is the first two thirds of the Smart Operations Alerts
v1 migration. It (1) moves the Operations Health computation into a
service-role-only core, `operations_health_snapshot_internal()` (lines
40-794), and redefines the staff RPC `operations_health_summary()` as an
`is_staff()`-gated wrapper over it (808-822); (2) creates the six alert-domain
tables with RLS on, zero policies and all client grants revoked (841-1039);
(3) defines the helper functions (sanitizer, safe readers, the condition
deriver, the bilingual renderer, the in-app outbox enqueue), the evaluator
`operations_alerts_evaluate()` (1544-1835) and the state-label helper; and
(4) opens `operations_digest_build()` at 1889, read here up to 2046 (the
Arabic rendering branch; the rest is slice 2).

Checked against:

- **The "verbatim" claim at lines 33-37.** The old body
  (`20260722100000_operations_health_center.sql:55-813`) was diffed against
  this file's 40-794. The only differences are the function name and the
  removal of the four-line `is_staff()` gate (old 89-92). True.
- **The "contract preserved exactly" claim at 9-13.** On a clone of
  `sma_chain_template` (`audit_dbm_08_1`, then `audit_dbm_08_2`, both dropped):
  `operations_health_summary` is `prosecdef=t`, `provolatile=s`,
  `search_path=public`, ACL `{authenticated=X, service_role=X, owner}`, no
  `anon`. True. `operations_health_snapshot_internal` and every helper in this
  slice: ACL `{service_role=X, owner}` only, no `anon`/`authenticated` (the
  `revoke … from public, anon, authenticated` form is used throughout, so the
  project's `pg_default_acl` function grant to `anon` is removed).
- **Tables.** All six `operations_alert_*`/`operations_digest_runs` tables:
  `relrowsecurity=t`, 0 policies, relacl `{service_role=arwdDxt, owner}`. The
  table-level `revoke all` covers TRUNCATE/TRIGGER/REFERENCES. The identity
  sequence is not covered (D1-6). FKs `operations_alert_events.alert_id` and
  both outbox FKs are indexed (lines 954, 1028, 1030); `updated_by` was later
  indexed (`20260810130000_security_performance_hardening.sql:92`).
- **Every source key `operations_alerts_derive` reads.**
  `order_integrity_health_summary()` called on the clone returns
  `open_critical_count` and `open_warning_count`. The lazywait summary's
  state literals (`failing`, `degraded`, `configuration_error`, `idle`, by
  regex over its live `prosrc`) are all handled at lines 1192-1197.
- **The comments' mirror claims** against the pinned Edge Function code:
  OTP `str()` is non-trimming (`_shared/whatsappSend.ts:59`), the resolver
  requires `phone_number_id`, `access_token` and the language's template
  (`:115`), and `provider_type` is unique
  (`20260707121000_integration_settings.sql:19`). The push mirror matches
  `push-dispatch/index.ts:331`. All true. The cited line numbers are stale
  (D1-5).
- **Evaluator behaviour, executed on the clone:** first enabled run returned
  `baseline_observed: 9`; muting and unmuting `lazywait` produced recover and
  reopen cycles, each notified (D1-2); a deliberately raising
  `operations_alerts_derive` made the evaluator return
  `{"status":"failed","safe_error_code":"XX000"}` normally (D1-1).
- **The migration as a file:** idempotent on re-apply (`create … if not
  exists`, `create or replace`, `drop trigger if exists`, the singleton
  `insert … on conflict (id) do nothing` at 872, revokes). The only data
  written is that singleton settings row. Its dependencies (`is_staff`,
  `set_updated_at`, `profiles`, `operations_health_overall_state` from
  `20260722100000`) are not asserted, but all are created by earlier files in
  the chain. Most source-table reads sit inside per-card `exception` blocks.
- **Tests.** `supabase/tests/operations_alerts_digest_test.sql` (1,002 lines)
  covers overlap skip (`:235`), reopen to generation 2 (`:525-579`), unmute
  reopen (`:734`) and the failed-run path (`:978-994`). It pins D1-2's
  reopen behaviour as intended, and it never asks whether a failed run is
  visible to the cron monitor.

Lens notes with no finding:

- **Money.** No money-path object is defined in this slice. `place_order`,
  `compute_order_snapshot`, coupons, loyalty and comp are not touched, so
  §5.2's three worked orders do not apply. The payment card only counts
  `payment_records` rows and `order_integrity_incidents`.
- **Time.** Staleness windows use `now()` intervals. The digest prints its
  period in UTC, labelled "(UTC)", and its date comes from the caller's
  `p_digest_date` (the caller is in slice 2).
- **Data.** `safe_evidence` passes through the sanitizer (scalars only, at
  most 20 keys, strings cut to 200 characters). Snapshot cards return no
  secret values: the Tap key is only tested for presence (342-349) and the
  OTP `access_token` likewise (552).
- **Concurrency.** The evaluator takes `pg_try_advisory_xact_lock(c_lock_key)` (a nine-digit constant at line 1552, cited here by its first six digits, `829134…`).
  The constant is unique in `supabase/migrations` (its only other use is the
  test's `dblink` holder at `operations_alerts_digest_test.sql:232`). The
  partial unique index `operations_alert_state_open_fp` (924) and
  `on conflict … do nothing` (1660) keep one open row per fingerprint. The run
  row and the alert writes share one transaction, so a killed session leaves
  no stuck `running` row.

### Schema state (objects this slice creates, alters, drops or grants on)

Effectiveness was decided with `grep -ln "function public.<name>(" supabase/migrations/*.sql`
(known positive: each name's own definition here was found) and a grep for
later `alter/drop/create … operations_alert_*` statements.

| Kind     | Name                                                                                                        | Line(s)          | Effective definition                                                                                                           |
| -------- | ----------------------------------------------------------------------------------------------------------- | ---------------- | ------------------------------------------------------------------------------------------------------------------------------ |
| function | `operations_health_snapshot_internal()` + revoke/grant                                                      | 40, 796, 798     | no: last redefined in `20261016120000_refund_retry_backoff.sql`                                                                |
| function | `operations_health_summary()` + revoke/grant                                                                | 808, 824, 825    | **yes** (only other definition is the earlier `20260722100000`)                                                                |
| table    | `operations_alert_settings` (RLS, revoke, singleton insert, `updated_at` trigger)                           | 841-876          | yes, altered later: `20260903120000:97-114` adds dispatch columns/constraints; index added `20260810130000:92`                |
| table    | `operations_alert_runs` + `operations_alert_runs_recent_idx`                                                | 880-897          | yes (pruned by `20261001120000_prune_operational_run_history.sql:192`)                                                         |
| table    | `operations_alert_state` + `_open_fp` (partial unique), `_status_sev_idx`, `_subsystem_idx`, `_recovered_idx`, trigger | 902-939 | yes                                                                                                                            |
| table    | `operations_alert_events` + `_alert_idx`, `_recent_idx`                                                     | 942-960          | yes                                                                                                                            |
| table    | `operations_digest_runs` + `_one_per_day` unique, `_recent_idx`                                             | 963-990          | yes                                                                                                                            |
| table    | `operations_alert_outbox` + `_event_idx`, `_digest_idx`, trigger; constraints `_v1_dormancy`, status check  | 995-1039         | yes, altered: `20260903120000:157-170` drops `_v1_dormancy` and replaces the status check; adds `_email_pending_idx` (`:178`) |
| trigger  | `set_operations_alert_settings_updated_at`, `set_operations_alert_state_updated_at`, `set_operations_alert_outbox_updated_at` | 867-868, 933-934, 1033-1034 | yes                                                                                                                            |
| function | `operations_alerts_sanitize_evidence(jsonb)` + revoke/grant                                                 | 1048, 1078, 1080 | **yes**                                                                                                                        |
| function | `operations_alerts_safe_int(jsonb,text)` + revoke/grant                                                     | 1083, 1096, 1098 | **yes**                                                                                                                        |
| function | `operations_alerts_safe_bool(jsonb,text)` + revoke/grant                                                    | 1100, 1113, 1115 | **yes**                                                                                                                        |
| function | `operations_alerts_derive(jsonb,jsonb)` + revoke/grant                                                      | 1128, 1404, 1406 | no: last `20260914120000_platform_rollup_suppression.sql`                                                                      |
| function | `operations_alerts_render_event(text×5)` + revoke/grant                                                     | 1413, 1485, 1487 | no: last `20261003120000_moyasar_only_payments.sql`                                                                            |
| function | `operations_alerts_outbox_for_event(uuid,text×4)` + revoke/grant                                            | 1494, 1534, 1536 | no: last `20260913120000_alert_recovery_email_pairing.sql`                                                                     |
| function | `operations_alerts_evaluate()` + revoke/grant                                                               | 1544, 1837, 1839 | **yes** (only definition)                                                                                                      |
| temp tbl | `_oa_conds` (inside the evaluator, `on commit drop`)                                                        | 1616-1622        | runtime only                                                                                                                   |
| function | `operations_alerts_state_label(text,text)` + revoke/grant                                                   | 1849, 1882, 1884 | **yes**                                                                                                                        |
| function | `operations_digest_build(text,timestamptz,timestamptz,date,text,boolean)` (opens here; grants in slice 2)   | 1889             | no: last `20260915120000_digest_external_delivery_line.sql`, derived from this body by four anchored substitutions              |

## Unit verdicts

supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	40	findings	D1-5
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	796	clean	
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	798	clean	
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	808	clean	
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	824	clean	
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	825	clean	
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	841	clean	
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	867	clean	
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	868	clean	
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	872	clean	
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	875	clean	
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	876	clean	
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	880	findings	D1-6
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	893	clean	
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	896	clean	
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	897	findings	D1-6
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	902	clean	
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	924	clean	
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	926	clean	
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	928	clean	
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	930	clean	
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	933	clean	
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	934	clean	
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	938	clean	
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	939	clean	
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	942	clean	
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	954	clean	
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	956	clean	
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	959	clean	
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	960	clean	
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	963	clean	
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	986	clean	
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	989	clean	
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	990	clean	
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	995	clean	
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	1028	clean	
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	1030	clean	
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	1033	clean	
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	1034	clean	
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	1038	clean	
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	1039	clean	
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	1048	clean	
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	1078	clean	
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	1080	clean	
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	1083	clean	
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	1096	clean	
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	1098	clean	
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	1100	clean	
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	1113	clean	
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	1115	clean	
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	1128	findings	D1-3
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	1404	clean	
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	1406	clean	
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	1413	clean	
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	1485	clean	
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	1487	clean	
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	1494	clean	
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	1515	clean	
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	1534	clean	
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	1536	clean	
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	1544	findings	D1-1,D1-2
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	1576	clean	
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	1581	clean	
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	1592	clean	
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	1599	clean	
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	1625	clean	
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	1654	findings	D1-2
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	1667	clean	
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	1675	clean	
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	1684	clean	
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	1694	clean	
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	1703	clean	
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	1711	clean	
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	1724	clean	
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	1731	clean	
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	1754	clean	
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	1764	clean	
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	1778	clean	
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	1785	clean	
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	1803	clean	
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	1820	clean	
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	1829	findings	D1-1
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	1837	clean	
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	1839	clean	
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	1849	clean	
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	1882	clean	
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	1884	clean	
supabase/migrations/20260723090000_smart_operations_alerts_digest.sql	1889	findings	D1-4

## Draft findings

### D1-1 A failing alert evaluator looks healthy to the scheduled-jobs monitor, so alerting can stop with no alert

- Severity: medium
- Aspect: failure, observability, truth of comments
- Where: `supabase/migrations/20260723090000_smart_operations_alerts_digest.sql:1826-1833` (`public.operations_alerts_evaluate`, inner `exception when others` handler). The effective monitor is `supabase/migrations/20261016120000_refund_retry_backoff.sql:1333` (`public.operations_health_snapshot_internal`, allowlisted job `operations-alerts-evaluator`).
- Effective: yes. `operations_alerts_evaluate` is defined only in this file (`grep -ln "function public.operations_alerts_evaluate(" supabase/migrations/*.sql` lists one file), and the monitor is the last definition of the snapshot core.
- What is wrong: every error inside the evaluator's work block is caught, written to `operations_alert_runs` as `status='failed'`, and returned as an ordinary jsonb value. The cron command therefore completes without error, so `cron.job_run_details` records the run as succeeded. The only automated watcher of the evaluator is the snapshot's scheduled-jobs check, which reads `cron.job_run_details` alone. It never reads `operations_alert_runs`: grepping `operations_alert_runs` in `20261016120000_refund_retry_backoff.sql` finds nothing, while the same grep over `supabase/migrations/` finds `20260903120000` and `20261001120000`, so the term works. A regression that makes every evaluation fail therefore leaves the Scheduled Jobs card `healthy`, and no alert is opened. The alert system is the thing that stopped.
- Evidence: lines 1826-1832: `exception when others then` … `update public.operations_alert_runs set status = 'failed', safe_error_code = sqlstate, finished_at = now() where id = v_run_id; return jsonb_build_object('status', 'failed', 'safe_error_code', sqlstate);`. Line 1576 inserts the run row outside that block. `20261016120000…:1333`: `('operations-alerts-evaluator'::text,'operations_alerts'::text,'*/5 * * * *'::text, false, interval '15 minutes')`, judged on cron run status and freshness only. On clone `audit_dbm_08_1` I replaced `operations_alerts_derive` with a body that runs `raise exception 'probe' using errcode='XX000'`, then ran `do $$ declare r jsonb; begin r := public.operations_alerts_evaluate(); raise notice 'returned normally: %', r; end $$;`. Output: `NOTICE: returned normally: {"status": "failed", "safe_error_code": "XX000"}`, and the ledger's newest row was `failed|XX000`.
- How to reproduce or confirm: clone `sma_chain_template` and set `alert_evaluation_enabled = true`. Redefine `operations_alerts_derive` to raise, call `select public.operations_alerts_evaluate();`, and note that the statement succeeds. To confirm the cron half, schedule it with pg_cron on a local instance whose cron worker runs, and read `cron.job_run_details.status` for that run.
- Impact: operators and, once `external_dispatch_enabled` is on, email recipients stop receiving any alert, for any subsystem, until someone happens to open the Alerts page. The staff summary there shows the latest run's `status` (slice 2, around line 2400). Nothing pushes that failure to anyone. CLAUDE.md §8 records email alerts (X3) as the intended answer to "who finds out when something breaks".
- Confidence: confirmed that the evaluator returns normally on failure (local probe). Likely that pg_cron records such a run as succeeded: that is pg_cron's documented behaviour for a command that returns without error, but it was not executed through the cron worker here.
- Suggested fix: have the health core read the newest `operations_alert_runs` row for `kind='evaluate'` and treat consecutive `failed` runs as a failing job. Or re-raise after recording the failure, for example by recording it in an autonomous step such as a separate cron statement, so that cron sees it.
- Live step implied: a migration redefining `operations_health_snapshot_internal` (owner-approved apply, §5).

### D1-2 No flap damping: every reappearance of a condition is a new, notified alert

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

### D1-3 One account-deletion manual-review backlog opens two warning alerts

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

### D1-4 Digest content: "still open" lists warnings before criticals, and "top recurring" counts lifetime ticks, not the period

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

### D1-5 Comment cites `_shared/whatsappSend.ts:71,62`; the code is now at lines 98 and 107, and the stale citation is in the effective body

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

### D1-6 The table revokes leave the identity sequence `operations_alert_runs_id_seq` writable by `anon` and `authenticated`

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
