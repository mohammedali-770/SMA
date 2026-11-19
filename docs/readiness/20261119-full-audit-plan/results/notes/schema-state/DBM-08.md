# DBM-08 schema state: `20260723090000_smart_operations_alerts_digest.sql`

Consolidated from the two slice notes (`results/notes/slices/DBM-08-s1.md`,
`DBM-08-s2.md`). Effectiveness was decided with
`grep -ln "function public.<name>(" supabase/migrations/*.sql` (known positive:
each name's own definition in this file was listed) and a grep of later
migrations for `alter`, `drop`, `revoke`, `grant` and `comment on` against the
same names.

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
| grant    | `operations_digest_build(text,timestamptz,timestamptz,date,text,boolean)` revoke/grant | 2143, 2145 | yes for the ACL (no later grant change); the body is last defined in `20260915120000`            |
| function | `operations_digest_generate(timestamptz)` + revoke/grant/comment           | 2152, 2305, 2307, 2309 | no: last defined `20260903120000…:268`; the comment at 2309 is still the effective comment (F-DBM-08-008) |
| function | `operations_digest_preview(text)` + revoke/grant/comment                   | 2315, 2355, 2356, 2358 | **yes** (only definition)                                                                  |
| function | `operations_alert_settings_safe(operations_alert_settings)` + revoke/grant | 2367, 2376, 2378 | **yes** (only definition)                                                                        |
| function | `operations_alerts_admin_summary()` + revoke/grant/comment                 | 2382, 2443, 2444, 2446 | **yes** (only definition)                                                                  |
| function | `operations_alerts_list(text,text,text,integer)` + revoke/grant            | 2450, 2501, 2503 | **yes** (only definition)                                                                        |
| function | `operations_alert_timeline(uuid)` + revoke/grant                           | 2507, 2551, 2552 | **yes** (only definition)                                                                        |
| function | `operations_digest_list(integer)` + revoke/grant                           | 2555, 2586, 2587 | **yes** (only definition)                                                                        |
| function | `operations_alert_settings_get()` + revoke/grant                           | 2590, 2632, 2633 | **yes** (only definition)                                                                        |
| function | `operations_alert_settings_update(jsonb)` + revoke/grant/comment           | 2639, 2767, 2768, 2770 | no: last defined `20260903120000…:442`; the comment at 2770 is still the effective comment (F-DBM-08-008) |
| data     | writes to `operations_alert_runs`, `operations_digest_runs`, `operations_alert_outbox`, `operations_alert_settings` (runtime, inside the functions) | 2174-2297, 2748 | tables defined in slice 1 |

The two `comment on function` statements at 2309 and 2770 remain the effective
catalog comments, because `create or replace function` keeps an existing
comment (F-DBM-08-008).
