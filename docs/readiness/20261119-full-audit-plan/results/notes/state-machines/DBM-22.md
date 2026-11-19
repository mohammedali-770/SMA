# State machines: DBM-22

## Operations alert outbox, email channel (20260903120000, effective)

States allowed for `channel = 'email'` by `operations_alert_outbox_v2_dispatch`
(20260903120000:170-175): `pending`, `processing`, `sent`, `failed`,
`cancelled`, `blocked`. Every transition below is made by a SECURITY DEFINER
function executable by `service_role` only.

| From                                   | To           | Made by                                                        | Guard                                                                     |
| -------------------------------------- | ------------ | -------------------------------------------------------------- | ------------------------------------------------------------------------- |
| (insert)                               | `pending`    | `operations_alerts_outbox_for_event`, `operations_digest_generate` | flag on, language match, severity floor (events)                       |
| `pending`                              | `processing` | `claim_operations_alert_emails`                                | `attempt_count < cap`; `for update skip locked`; attempt +1              |
| `failed`                               | `processing` | `claim_operations_alert_emails`                                | `attempt_count < cap`                                                     |
| `processing` (lease expired)           | `processing` | `claim_operations_alert_emails`                                | `claimed_at` older than lease and `attempt_count < cap`; new token        |
| `processing`                           | `sent`       | `finalize_operations_alert_email`                              | token matches                                                             |
| `processing`                           | `failed`     | `finalize_operations_alert_email`                              | token matches                                                             |
| `processing`                           | `pending`    | `release_operations_alert_email`                               | token matches; attempt NOT given back                                     |

States with no exit: `sent` (terminal, intended); `failed` at the cap (terminal,
intended, but nothing marks it as exhausted); `pending` at the cap and
`processing` at the cap with an expired lease (unintended, never claimed again,
and still counted by the driver: F-DBM-22-002); `cancelled` and `blocked`
(nothing in these files writes them for email).

Driver condition (20260903130000:174-180) counts only `pending` and
`processing`, so a queue holding only `failed` rows under the cap is never
driven (F-DBM-22-001).

## Loyalty channel gate (20260907120000, superseded but carried forward)

Not a state machine; recorded here because it changes which loyalty transitions
an order can make. With `loyalty_pickup_only` true, a delivery order makes no
`redeem` and no earn transition; a pickup order makes both. With it false, both
channels make both. Measured in worked orders 1-3 (results/findings/DBM-22.md).
