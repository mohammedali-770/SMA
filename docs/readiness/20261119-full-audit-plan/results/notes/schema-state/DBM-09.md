# Schema state: DBM-09

Every object the two files create, alter, drop, grant on, schedule or write.
Effective status decided by grepping all of `supabase/migrations` for later
definitions (`grep -ln "function public.<name>(" supabase/migrations/*.sql`,
and for the jobs `grep -n "cron.schedule\|cron.unschedule\|cron.alter_job"`)
and confirmed on the chain clone `audit_dbm_09_1`.

## 20260723120000_activate_operations_alerts_digest_cron.sql

| Kind                  | Name                                                                      | Where    | Effective?                                                                                                                                                                                   |
| --------------------- | ------------------------------------------------------------------------- | -------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| extension             | `pg_cron` (`create extension if not exists`)                              | :60      | Yes (pre-existing in Production per the comment; stubbed in the harness).                                                                                                                    |
| do block (guards)     | anonymous; reads `pg_proc`, `pg_constraint`, settings, runs, state, `cron.job` | :63-158  | Not stored. Each refusal executed on `audit_dbm_09_2`: foreign job, external dispatch on, baseline gate. On the full chain it now refuses at the dormancy guard (F-DBM-09-003).             |
| data write (update)   | `public.operations_alert_settings` `alert_evaluation_enabled = true`, `digest_generation_enabled = true` | :164-167 | Yes as data: no later migration writes these two columns except the settings RPC (20260723090000:2749, 20260903120000:570), which copies the current values. Chain clone: both `t`, external `f`. |
| do block (unschedule) | own job names only                                                        | :173-181 | Not stored.                                                                                                                                                                                  |
| cron job              | `operations-alerts-evaluator`, `*/5 * * * *`, `select public.operations_alerts_evaluate();` | :185-189 | Yes: never rescheduled or unscheduled by a later migration. Chain clone row present.                                                                                                       |
| cron job              | `operations-digest-generator`, `0 * * * *`, `select public.operations_digest_generate();` | :195-199 | Yes, same. F-DBM-09-004 (hour granularity).                                                                                                                                                 |
| do block (verify)     | exactly one canonical job per name                                        | :204-220 | Not stored. The assertions can fail (count and canonical-row count compared with `<> 1`, no NULL comparison).                                                                               |

Callables the jobs reach (defined elsewhere): `operations_alerts_evaluate()`
last defined in 20260723090000:1544; `operations_digest_generate(timestamptz)`
last defined in 20260903120000:268. Both SECURITY DEFINER,
`search_path=public`, EXECUTE to `service_role` only (chain clone: `proconfig
{search_path=public}`, `prosecdef t`, `pronargdefaults` 0 and 1).

No table, policy, trigger, index, grant, Vault read or `net.http_*` call.

## 20260723140000_operations_automation_cron_health.sql

| Kind               | Name                                                        | Where     | Effective?                                                                                                                                                                                                                                                            |
| ------------------ | ----------------------------------------------------------- | --------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| function (plpgsql) | `public.operations_health_snapshot_internal()`               | :59-863   | No. Redefined in 20260807150000, 20260820150000, 20260820160000, 20260925120000, 20261003120000, 20261013120000 and last in 20261016120000. The per-cadence job rule survives there (`130 minutes` and the evaluator name are in the effective body), so F-DBM-09-001 and -005 are effective. STABLE, SECURITY DEFINER, `search_path=public`. |
| revoke             | all on it from `public, anon, authenticated`                 | :865-866  | Yes (re-issued identically from 20260723090000:796). Chain clone: anon f, authenticated f.                                                                                                                                                                           |
| grant              | execute on it to `service_role`                              | :867-868  | Yes. Chain clone: service_role t.                                                                                                                                                                                                                                     |
| comment            | on it                                                        | :870-871  | No; replaced by later definitions' comments.                                                                                                                                                                                                                         |
| function (plpgsql) | `public.operations_alerts_derive(jsonb, jsonb)`              | :881-1160 | No. Redefined in 20260807170000, 20260810113500, 20260820160000 and last in 20260914120000. The per-job block of this file now lives in `operations_alerts_derive_pre_stranded` (last defined 20260925120000), checked with `pg_get_functiondef` on the clone. STABLE, invoker, `search_path=public`. |
| revoke             | all on it from `public, anon, authenticated`                 | :1162-1163 | Yes (one overload on the clone; anon f, authenticated f).                                                                                                                                                                                                           |
| grant              | execute on it to `service_role`                              | :1164     | Yes.                                                                                                                                                                                                                                                                  |
| comment            | on it                                                        | :1166-1167 | No; replaced later.                                                                                                                                                                                                                                                  |

Read but not defined here: `lazywait_sync_health_summary()`,
`order_integrity_health_summary()` (dynamic `execute`, constant text, no
injection surface), `cron.job`, `cron.job_run_details`,
`account_deletion_requests`, `integration_settings` (payment, push, email and
whatsapp rows; `secret_config` tested for presence only, never returned),
`payment_records`, `order_integrity_incidents`, `push_devices`,
`notification_log`, `operations_health_overall_state(text,text,text,text)`,
`operations_alerts_safe_bool`, `operations_alerts_safe_int`,
`operations_alerts_sanitize_evidence`. Both bodies were executed on the era
database `audit_dbm_09_2` and ran without a section error code in the jobs
block.

Body diff against 20260723090000 (`diff` of :40-794 against :59-863 and of
:1128-1402 against :881-1160): only the regions the header names differ
(the `expected` CTE with `stale_after`, the two rollups, the fallback array,
the `database_jobs` details, the new attention item, and the one per-job
severity line). The "verbatim except" claims at :54-56 and :878 hold.

## Money path

Neither file defines or calls a money-path object (`place_order`,
`compute_order_snapshot`, `insert_order_from_snapshot`,
`place_customer_order`, `validate_coupon`, loyalty, comp, refunds). No worked
orders apply. The snapshot reads `payment_records` and payment
`integration_settings` for counts only; the `tap`-only `configured` rule at
:395 is superseded by 20261003120000.
