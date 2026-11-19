# State machines introduced or touched in DBM-03

## OTP challenge (`otp_challenges.status`, `consumed_at`)

States (CHECK, `20260710140000_whatsapp_otp.sql:31`): `pending`, `verified`,
`blocked`, `expired`. All transitions below are the effective definitions (no
later redefinition of these three functions).

| From | To | Who | Where | Lock |
| --- | --- | --- | --- | --- |
| (insert) | `pending` | `otp_begin_send` (service role) | effective `20260831130000` (advisory lock per phone); this file's version had no lock | advisory xact lock (effective) |
| `pending` | `pending`, `attempt_count + 1` | `otp_increment_attempt` | `:231-242` | row lock of the single UPDATE |
| `pending` | `blocked` when `attempt_count + 1 >= max_attempts` | `otp_increment_attempt` | `:237` | same UPDATE |
| any state with `consumed_at is null` (including `blocked`) | `verified`, `consumed_at = now()` | `otp_consume` | `:223-225` | row lock of the UPDATE; no status condition (F-DBM-03-001) |
| any | deleted | OTP retention sweep (`20260911120000`), account erasure | later files | n/a |

- `expired` is never written by any function: expiry is enforced only by the
  caller comparing `expires_at` (`whatsapp-verify-otp/index.ts:45`).
- `otp_get_active_challenge` returns the newest `pending`, unconsumed row and
  does not filter on expiry or attempts; the attempt cap is enforced by the
  caller from that read (F-DBM-03-001).
- No exit problem: an unconsumed challenge simply ages out to the sweep.

## Delivery zone (`branch_delivery_zones.is_active`)

| From | To | Who | Where | Lock |
| --- | --- | --- | --- | --- |
| (none) | active row inserted, previous active row set inactive | `set_branch_delivery_zone` (admin) | `20260710120000_delivery_zones.sql:143-154` | row locks of the UPDATE; two concurrent calls: the second inserts after the first commits and hits `bdz_one_active_per_branch` (unique violation, no silent duplicate) |
| (none) | inactive row inserted (`p_is_active false`) | same | `:150-154` | none needed |
| active | inactive | `clear_branch_delivery_zone` (admin) | `:175-177` | UPDATE row lock |

Rows are never deleted except by `on delete cascade` from `branches`.

## Payment attempt (`payment_records.status`) as of `20260712120000`

Only historical (RPC dropped in `20261004120000`): `tap_begin_payment_attempt`
created `initiated`, reused a live one, and turned an expired `initiated` row
into `failed` (`failure_code expired`) before opening a new one, under a row
lock on `orders` (`:98`). `stamp_payment_record_ts` stamps `confirmed_at` on
`paid` and `failed_at` on `failed`, on insert or update (still effective,
body from `20260714130000`). The order status was not consulted
(F-DBM-03-008).

## POS sync claim (`orders.lazywait_sync_state`)

`claim_lazywait_sync_one` (`20260710180000`, superseded by `20261012120000`)
moves one order `pending | failed` (with back-off elapsed) to `syncing` under
`for update skip locked`, the same shape as the batch claim; see DBM-02's note
for the rest of that machine.
