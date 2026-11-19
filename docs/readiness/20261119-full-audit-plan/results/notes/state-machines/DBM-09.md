# State machines: DBM-09

## Scheduled-job health classification (derived state, not a lifecycle)

From `supabase/migrations/20260723140000_operations_automation_cron_health.sql:207-225`,
evaluated in order for each allowlisted job on every snapshot. No stored
state, no lock; recomputed from `cron.job` and `cron.job_run_details`.

| Order | Condition                                                                   | State     |
| ----- | --------------------------------------------------------------------------- | --------- |
| 1     | no `cron.job` row, or `active` false                                        | failing   |
| 2     | latest completed run is not `succeeded` and ended within `stale_after`      | failing   |
| 3     | no completed `succeeded` run at all                                         | degraded  |
| 4     | latest success older than `stale_after`                                     | failing   |
| 5     | schedule differs from the expected schedule                                 | degraded  |
| 6     | otherwise                                                                   | healthy   |

`stale_after`: 6 minutes for the three critical jobs, 15 minutes for
`operations-alerts-evaluator`, 130 minutes for `operations-digest-generator`.
Rollups: `database_jobs` state uses critical jobs only; `automation_state`
uses the two automation jobs only and yields a warning attention item.

Scenarios executed on `audit_dbm_09_2`: no runs gives `degraded` for all five;
fresh successes give `healthy`; evaluator success 20 minutes old gives
evaluator `failing`, `database_jobs` still `healthy`, attention
`OPERATIONS_AUTOMATION_JOBS_FAILING` (warning), per-job alert `stale_success`
at warning.

Gap: the input is pg_cron's status only. An engine run that fails inside and
returns normally is `succeeded` to pg_cron, so it never reaches rows 2 or 4
(F-DBM-09-001). Rows 1 for the evaluator itself are never observed by an
alert, because only the evaluator derives alerts (F-DBM-09-002).

## Activation (one-shot, `20260723120000`)

Settings flags `alert_evaluation_enabled` and `digest_generation_enabled`:
false to true, made once by the migration (owner-applied), afterwards changed
only through `operations_alert_settings_update` (staff/admin gate defined in
20260723090000 and 20260903120000, not in this package). `baseline_completed_at`
null with no evaluator history is allowed; the first enabled evaluator run sets
it.
