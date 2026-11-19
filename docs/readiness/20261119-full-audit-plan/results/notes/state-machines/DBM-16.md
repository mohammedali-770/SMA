# State machines: DBM-16

`branch_availability` card state (`operations_health_snapshot_internal`,
`20260820160000:880-893`), evaluated fresh on every call, no stored state:

| Condition, first match wins | State | Alert (`:1414-1434`) |
| --- | --- | --- |
| the card's begin/exception block raised | unavailable | `unavailable`, warning |
| worst overdue restore, floored minutes, > 30 | failing | `restores_stalled`, critical |
| any restore more than 5 minutes past due | degraded | `restores_overdue`, warning |
| newest ledger row (by id) has status `failed` (any error code, including `overlap_skipped`) | degraded | `sweep_failing`, warning |
| no ledger row, and no timed product/option closure, no paused branch, no disabled area | idle | none |
| otherwise | healthy | none |

All alertable states share fingerprint `branch_availability:health`, so moving
between them escalates or downgrades one alert. The card is excluded from the
platform rollup (`:1156-1162`). No transition writes anything; the function is
`stable`.
