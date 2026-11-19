# State machines: DBM-35

Transitions this file adds or guards (`orders.status = 'cancelled'`):

| Machine | Transition | Before this file | After |
| --- | --- | --- | --- |
| POS sync | `pending` -> `syncing` (claims) | any status | never when cancelled; the row stays `pending`/`failed` |
| POS sync | `pending`/`failed` -> `dead_letter` (deadline sweep, unchanged) | reached by cancelled orders rarely | the exit for every unclaimed cancelled order, with a `pos_failed` event (F-DBM-35-002) |
| POS sync | `syncing` -> POST (worker) | not guarded | still not guarded here; guarded by `20261015120000` |
| POS sync | `failed`/`dead_letter` -> `pending` (customer Resend) | owner check NULL-unsafe | refused for cancelled; NULL-safe owner check |
| Refund | `none` -> `pending` (trigger, POS-failure rule) | any status | never when cancelled (later amended by `20261018120000`) |
| Payment attempt | none -> `initiated`, or reuse | any unpaid online order | refused for cancelled before reuse lookup |
| Order creation | -> `received` with `payment_method 'online'` via `place_customer_order` | allowed | refused (asked for or resolved) |

All guarded transitions run under the row lock taken by `select … for update`
(resend, attempt) or `for update skip locked` (claims).
