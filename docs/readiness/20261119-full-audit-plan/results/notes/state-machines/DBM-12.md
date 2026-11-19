# State machines: DBM-12

## Order status (`admin_set_order_status`, 20260810100000:58-66; unchanged in the effective 20260918120000)

Caller: `is_admin()` (role admin **and** AAL2), checked before the row is read.
The order row is locked `for update` first. A same-state call returns without
effect.

| From | Allowed to |
| --- | --- |
| received | preparing, cancelled |
| preparing | ready, cancelled |
| ready | out_for_delivery, delivered, cancelled |
| out_for_delivery | delivered, cancelled |
| delivered | none (terminal) |
| cancelled | none (terminal) |

- The ladder does not depend on `order_type`. A pickup order can reach
  `out_for_delivery`, and a delivery order can skip it (F-DBM-12-003).
- Cancellation side effects in this definition: earn reversal clamped at the
  balance, a full redemption refund, and one coupon usage returned.
- This RPC writes no POS sync state. A cancelled order's POS ticket is handled
  elsewhere (20261012120000, 20261015120000; not in this package).

## Health card states (order_flow, 20260807150000:773-781)

`idle` when no branch is active, or fewer than 3 positive samples exist.
`idle` when the baseline is below 1, an arm that can never be reached.
`failing` when the current window is 0. `degraded` when the current window is
below 0.4 × the baseline. `healthy` otherwise. `unavailable` on any error. In
the alert mapping, failing gives `flow_stopped` (critical), degraded gives
`flow_below_baseline` (warning) and unavailable gives `unavailable` (warning);
idle and healthy give nothing.

## Order Integrity card (20260810113000:128-140)

`configuration_error` when the latest decisive watchdog run failed. `failing`
when the cron is inactive, no success has ever been recorded, the last success
is more than 6 minutes old, a critical incident is open, or a stranded order
exists. `degraded` when a warning is open or the last success is more than 4
minutes old. `healthy` otherwise. A stranded order is any order not cancelled
whose POS sync is `blocked` or `dead_letter` for a reason other than
`delivery_schema_unconfirmed`. That set includes delivered orders, which have
no exit (F-DBM-12-002).
