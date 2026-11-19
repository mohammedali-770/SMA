# State machines: DBM-05

Drawn from the code of the four DBM-05 files, with the later files that
change the effective behaviour named where they apply.

## POS sync state (`orders.lazywait_sync_state`)

States (0721a:62-64): `pending`, `syncing`, `synced`, `failed`, `blocked`,
`dead_letter`, `skipped`, `awaiting_payment`, `confirmation_required`.

| From | To | Made by | Lock | Notes |
| --- | --- | --- | --- | --- |
| (insert) / `awaiting_payment` | `pending` | initial-sync trigger / payment confirm (other packages) | row | `set_pos_sync_deadline` stamps a 10-minute window the first time a row is `pending` (0721a:112-115) |
| `pending` (`failed` until 20260813143000) | `syncing` | `claim_lazywait_sync_batch` / `_one`, service role | `for update skip locked` | only inside the deadline; effective claims also skip `cancelled` (20261012120000) |
| `syncing` | (marker set) | `begin_lazywait_create_attempt`, service role | `for update` | returns `ready_to_send` once per token; effective version also parks a cancelled order as `blocked` |
| `syncing` | any requested state | `record_lazywait_sync` (0721b), service role | the row update only, no state or token fence (F-DBM-05-006) | requested `synced` without a usable ref becomes `confirmation_required` |
| `syncing`, stale 10 min, usable ref | `synced` | reaper (a) | row update | `pos_confirmed` only if a prior failure |
| `syncing`, stale, unusable ref | `confirmation_required` | reaper (a2) | row update | `pos_confirmation_required` |
| `syncing`, stale, no ref, marker set | `confirmation_required` | reaper (b) | row update | `pos_confirmation_required` |
| `syncing`, stale, no ref, no marker | `failed` or `dead_letter` (attempt cap) | reaper (c) | row update | `pos_failed` only for `dead_letter`; since 20260813143000 the schedule is nulled, so `failed` is inert until a manual resend |
| `pending`/`failed` past deadline | `dead_letter` | reaper (d) | row update | `pos_failed`; no `status` test, so a cancelled order is included (F-DBM-05-003) |
| `failed`/`blocked`/`dead_letter`/`skipped` | `pending` | `requeue_lazywait_order`, admin (`is_admin()`) | `for update` | superseded twice; 0721a's version refused delivery and an expired deadline, did not check `status` |
| `failed`/`dead_letter`/`blocked` | `pending` | `request_customer_pos_resend` (20260813143000, other package) | `for update` | owner only |

Exits: `synced` and `confirmation_required` have no automatic exit (manual
verification); `dead_letter` and `blocked` exit only through a manual
resend; `skipped` only through the admin requeue. A `syncing` row whose
worker died exits only through the reaper, after 10 minutes of no
`updated_at` change (F-DBM-05-007).

## POS sync notification (`notification_log`, kind `pos_sync`)

Statuses carried: `pos_confirmed`, `pos_retrying`, `pos_confirmation_required`,
`pos_failed`; one row per (order, status) (0721a:817-819).

| From | To | Made by | Guard |
| --- | --- | --- | --- |
| (none) | `pending` | `record_lazywait_sync`, reaper | `on conflict do nothing`; `pos_confirmed` only when synced with a usable ref |
| `pending` | `processing` | `claim_pos_sync_notification` | locks order then row; requires `pos_sync_status_matches` |
| `pending` | `superseded` | same | predicate false (terminal) |
| `processing` | `superseded` | `validate_pos_sync_notification_before_send` | token, predicate false |
| `processing` | `sent`/`no_targets`/`failed` | `finalize_pos_sync_notification` | token |
| `processing` | `pending` | `release_pos_sync_notification` | token |

Terminal: `sent`, `no_targets`, `failed`, `superseded`. No `processing`
lease expiry exists in these files: a dispatcher that dies between claim and
finalize leaves the row `processing` for ever (the claim answers
`in_progress` to everyone else). Not raised as a finding here because the
dispatcher is outside this package; recorded for the push-dispatch package.

`pos_failed` matches only `blocked`/`dead_letter` (0721a:863-864), which with
20260813143000's rewrite makes every non-final failure's event superseded
(F-DBM-05-001).

## Scheduler run ledger (`lazywait_sync_requests.outcome`)

`starting` -> `pending` (request queued) -> one of `success_2xx`,
`auth_failed`, `rate_limited`, `client_error_4xx`, `server_error_5xx`,
`timeout`, `transport_error` (reconciled from `net._http_response`), or
`expired_unknown` after 15 minutes with no response. `starting` ->
`preflight_failed` or `driver_error` directly. Only rows in `starting`/`pending`
are ever updated (0720:191, :197), so terminal rows do not regress. Rows are
deleted after 14 days (0720:159-160).
