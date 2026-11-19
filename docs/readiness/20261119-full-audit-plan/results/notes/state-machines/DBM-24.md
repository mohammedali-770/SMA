# State machines: DBM-24

## Operations alert email row (outbox, `channel = 'email'`), as read by the pairing predicate

States (from 20260903120000): `pending`, `processing`, `sent`, `failed`,
`cancelled`, `blocked`. This package writes only `pending` (insert at
20260913120000:204-215, attempt_count 0). It reads the states to decide whether a
`recovered` event may write an email row:

| Opening row state | Pairs a recovery? (this file) | Can it actually still be delivered? |
| --- | --- | --- |
| `sent` | yes | already delivered |
| `pending`, attempt_count < 5 | yes | yes |
| `processing`, attempt_count < 5 | yes | yes (lease expiry reclaims) |
| `failed`, attempt_count < 5 | yes | only if the driver runs (F-DBM-22-001) |
| `failed`, attempt_count >= 5 | no | no |
| `pending` or `processing`, attempt_count >= 5 | **yes** | **no** (F-DBM-22-002; measured, F-DBM-24-003) |
| `cancelled`, `blocked` | no | no |

## OTP challenge retention (20260911120000)

A challenge row, once `expires_at` is more than 24 hours in the past, is deleted
by the daily 00:40 UTC job whether or not it was consumed. A reservation row is
deleted 2 days after `created_at`. No state transition in either table is
otherwise changed by this package.

## Loyalty earn (20260910120000, superseded)

This file's `place_order` writes `earn` (spendable) at creation; the effective
chain writes `earn_pending` and promotes on delivery (20260918120000). The
campaign multiplier changes only the amount, not the states.
