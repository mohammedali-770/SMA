# State machines: DBM-27

## Snapshot-path loyalty ledger for one order (`loyalty_transactions.type` by order)

Drawn from supabase/migrations/20260921120000_loyalty_earn_snapshot_path.sql:195-222
(creation) and the effective `admin_set_order_status`
(20260918120000, body lines 57-192).

| State | Entered by | Exits |
| --- | --- | --- |
| no rows | order inserted with loyalty off, comped, or earned 0 and redeemed 0 | none from this order (cancel refunds `orders.loyalty_points_redeemed` if > 0, see F-DBM-27-001) |
| `redeem` (+ `earn_pending`) | creation, when the clamped redemption is > 0 | cancel → `adjustment +redeemed`; delivered → `earn` if paid or not online |
| `earn_pending` only | creation, earned > 0 | delivered (admin, `payment_method is distinct from 'online' or payment_status = 'paid'`) → `earn` added, balance credited once (guarded by "no `earn` row yet"); cancel → nothing (pending is not reversed, stays as a dead row) |
| `earn` | delivery promotion | terminal for the order (delivered and cancelled are terminal in `admin_set_order_status`) |

Gap: the clamp at :197 can reach 0 while `orders.loyalty_points_redeemed`
keeps the snapshot value (:158, :212 only runs when > 0). Cancel then moves
`no rows` → `adjustment +N` with no `redeem` row to undo (F-DBM-27-001).
Transitions are made under `for update` on the order (admin) and on the
profile row (both), so two admins cannot double-apply.

## Per-branch price tier availability (`branch_variant_availability`)

Drawn from supabase/migrations/20260923120000_branch_variant_availability.sql.

| State | Entered by | Exits |
| --- | --- | --- |
| no row (available) | default; admin DELETE | `set_variant_snooze` (admin or own-branch operator, active tier, 1..1440 min) → closed timed; admin direct INSERT → closed (timed or untimed) |
| closed, timed (`is_available false`, `snoozed_until` set) | snooze RPC, admin write | `clear_variant_snooze` → available row; sweeper after `snoozed_until <= now()` → available row (`opened_auto`); snooze again → re-windowed (`closed` event); admin DELETE → no row (no event, F-DBM-27-006) |
| closed, untimed (`snoozed_until` null) | admin direct write only | `clear_variant_snooze`, admin write; the sweeper never reopens it |
| available row (`is_available true`, snooze and reason nulled by the normalizer) | clear RPC, sweeper | snooze RPC → closed |

No state is without an exit for an admin. A row whose tier was deactivated can
still be cleared (clear does not require an active tier) and is reopened by the
sweeper. The snooze upsert is a single `insert ... on conflict do update`, so
two operators at once serialise on the primary key.
