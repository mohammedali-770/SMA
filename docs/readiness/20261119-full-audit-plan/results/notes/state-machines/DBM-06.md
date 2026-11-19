# State machines from DBM-06

## order_integrity_incidents.status (20260721170000:170-171, CHECK)

States: `open` (initial), `acknowledged`, `suppressed`, `resolved` (terminal
for that row; a new detection opens a new row, enforced by the partial unique
index at :189-190).

| From | To | Where | Who | Lock |
| --- | --- | --- | --- | --- |
| (none) | open | watchdog step (b), :578-586 | cron (service role) | transaction advisory lock (:260) |
| open | acknowledged | `order_integrity_acknowledge_incident`, :905-911 | `is_admin()` (role and AAL2) | row update, no explicit lock |
| open or acknowledged | suppressed | `order_integrity_suppress_incident`, :935-941 | `is_admin()` | row update |
| suppressed (until passed) | open | watchdog step (a), :567-569, only when re-detected | cron | advisory lock |
| open, acknowledged, suppressed | resolved | watchdog step (c), :590-604, after two consecutive clean scans of an enabled rule | cron | advisory lock |

No exit from `resolved`. An incident of a disabled rule never resolves (step
(c) skips it, :601) and never updates. A `suppressed` incident whose
suppression expired and that is no longer detected stays `suppressed` until
step (c) resolves it. Acknowledgement and suppression race the watchdog
without a lock; the watchdog then overwrites `safe_details` (F-DBM-06-001).

## order_integrity_runs.status (20260721170000:141)

`running` (insert first, :256) → `success` (:645-650) or `failed` (overlap
:261-266 with code `overlap_skipped`; any other error :660-667 with the
SQLSTATE). A `query_canceled` error (statement timeout) is not caught by
`when others`, so the whole transaction, including the `running` row, rolls
back and the run is visible only as staleness in the health summary.

## order_integrity_alert_outbox.status (20260721170000:210)

Only `pending` is ever written. `sent`, `failed`, `cancelled` are unreachable
(F-DBM-06-006). Alert types written: `opened` (critical after two consecutive
detections, warning after 15 minutes), `recovery` (when a previously alerted
incident resolves this run); `escalated` only from 20261016120000.

## Derived health states (not stored)

- `lazywait_sync_health_summary().overall_state` (20260721150000:236-259):
  `configuration_error` > `failing` > `degraded` > `idle` > `healthy`, first
  match wins. Rules as in the header :37-63; executed transitions in the
  schema-state note.
- `order_integrity_health_summary().overall_state` (20260721170000:773-784,
  effective 20260810113000): `configuration_error` (latest decisive run
  failed, including scan-stage failures despite the name) > `failing` >
  `degraded` > `healthy`.
