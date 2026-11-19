# Claims checked in EFL-04

| Claim | Where | Verdict |
| --- | --- | --- |
| `integration_sync_logs.status` is constrained to success, failed, skipped | `syncLog.ts:29`, `syncLog.test.ts:61-66` | true (clone: `integration_sync_logs_status_check`) |
| `integration_sync_logs` is readable by any staff member | `syncLog.ts:16-17` | true (clone: policy `integration_sync_logs_staff_read`, `is_staff()`) |
| Lazywait `price` is VAT-exclusive | `lazywaitCatalog.ts:28-33`, `:147-163` | not verifiable in the tree (Production measurement cited); consistent with the importer grossing up `price_excl_vat` |
| Only an add-on reaches the flat-price branch | `lazywaitCatalog.ts:191-192` | false (F-EFL-04-002) |
| The importer treats a null flag as visible or active | `lazywaitCatalog.ts:294-295` | partly false: it reads the raw value first (F-EFL-04-001) |
| The worker acts on five gate answers | `lazywaitCancelledGate.test.ts:16`, `lazywaitGateLogWiring.test.ts:12` | false, four (F-EFL-04-003) |
| On `order_cancelled` the worker writes nothing, and the gate parks the row | `lazywaitCancelledGate.test.ts:14-22` | true (handler `:488-498`; gate body in `…_cancelled_order_followups.sql`) |
| A 400 on Create Order means no ticket exists | `lazywaitOrderPayments.test.ts:17-20`, `lazywait-sync/index.ts:527-529` | unverified (F-EFL-04-005) |
| A 5xx is not retried | `lazywaitOrderPayments.test.ts:192-196` | true (`lazywait-sync/index.ts:545`) |
| The Create Order timeout is 15 s | `orderIntakeSyncWiring.test.ts:241-250` | true (`lazywait-sync/index.ts:542-544`) |
| order-intake's re-read and RPC run as the caller | `orderIntakeSyncWiring.test.ts:288-311` | true as source shape (test passes); runtime identity not executed here |
| `docs/MIGRATIONS.md` §67 covers `…_cancelled_order_followups.sql` | `lazywaitCancelledGate.test.ts:12` | true (`docs/MIGRATIONS.md:9444`) |
