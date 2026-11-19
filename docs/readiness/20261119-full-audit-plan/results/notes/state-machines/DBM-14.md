# State machines: DBM-14

Drawn from the code of the eight files, with the effective sweeper
(`20260923120000`) checked for the same rules. Effective definitions of every
RPC below are the ones in this package (no later redefinition).

## Item, option and branch-delivery closure (one shape, three tables)

Tables: `branch_product_availability` (product), `branch_modifier_availability`
(option), `branches.delivery_temporarily_closed` plus `delivery_closed_until`
(branch delivery), and the advisory `branch_delivery_areas.is_disabled` plus
`disabled_until`.

States, per row:

- **OPEN**: no row, or `is_available = true` (timer forced null by the BEFORE
  trigger).
- **TIMED**: closed with a timer in the future.
- **EXPIRED**: closed with a timer in the past. `place_order` already treats this
  as open (lazy expiry, 20260820140500:201, 228); the sweeper writes OPEN within
  a minute.
- **UNTIMED**: closed with a null timer. Documented as an admin-only delisting.

| From | To | Who | Path |
| --- | --- | --- | --- |
| OPEN | TIMED | admin or own-branch operator (items, options); admin or call centre (delivery, areas) | `set_*_snooze`, `set_branch_delivery_pause`, `set_delivery_area_disabled` |
| OPEN | UNTIMED | admin only | direct table write under `*_admin_write` RLS, or `branchPatchToDb` for delivery |
| TIMED | TIMED (new timer) | same as OPEN to TIMED | same RPC; audit action `closed` / `delivery_paused` again |
| TIMED or EXPIRED | OPEN | same roles | `clear_*` RPC |
| EXPIRED | OPEN | sweeper (service_role via pg_cron) | `branch_availability_sweep()` |
| UNTIMED | TIMED | **operator or call centre** | `set_*` RPC upserts over the untimed row (F-DBM-14-001) |
| UNTIMED | OPEN | **operator or call centre** | `clear_*` RPC (F-DBM-14-001) |
| any | any | admin | direct write |

No state lacks an exit. Every transition is a single-row UPDATE or upsert, so
the row lock serialises a cashier against the sweeper: the sweeper's
`snoozed_until <= now()` predicate is re-evaluated after the lock under READ
COMMITTED, so a re-snooze racing the sweep is not reopened.

Audit: every transition writes one event row from the AFTER trigger. Source is
`manual` when `auth.uid()` is non-null and `automatic` otherwise, so a
service-role or SQL write is recorded as the timer (F-DBM-14-005).

## Sweeper run (`branch_availability_runs.status`)

`running` (inserted first) then exactly one of: `failed` with
`overlap_skipped` (advisory lock busy), `success`, or `failed` with a SQLSTATE
(inner block raised; all reopen updates of that run roll back together). The
function returns normally in every case, so pg_cron records success; only the
ledger shows failure, which is what the 20260820160000 health card reads.
