# State machines: DBM-13

## Account deletion: the exit from `manual_review`

Defined by 20260810120000_account_deletion_manual_review_resolution.sql
(effective, only definition). States come from the table CHECK on
`account_deletion_requests.status`: queued, waiting_for_active_order,
waiting_for_financial_process, processing, completed, retry_scheduled,
manual_review, failed.

| From | To | Who | Condition | Lock |
| --- | --- | --- | --- | --- |
| manual_review | queued | admin at aal2, `resolve_account_deletion_request(id, 'retry', note)` | `user_id` not null and `identity_verified_at` not null; resets attempt_count, failure fields, reason, lease | `select … for update` on the request row (:67-70) |
| manual_review | failed | admin at aal2, `resolve_account_deletion_request(id, 'fail', note)` | none; failure_code `manual_review_resolved_failed`, lease cleared, `manual_review_reason` kept | same |
| any other | (refused, 22023) | | | |

Every successful call inserts one `account_deletion_resolution_audit` row. The
retry hands the request back to `claim_due_account_deletions`, whose claim
predicate includes `queued`. `failed` is terminal for that request; a new
request needs fresh identity verification.

## POS sync, manual-only resend (`orders.lazywait_sync_state`)

Defined by 20260813143000_manual_only_pos_resend.sql. The resend RPC and both
claims are superseded by 20261012120000, which adds "never a cancelled order"
to all three; the triggers and eligibility function here are effective.

| From | To | Who | Condition |
| --- | --- | --- | --- |
| pending | syncing | worker (service role), `claim_lazywait_sync_batch` / `_one` | due (`sync_next_attempt_at` null or past), before `pos_sync_deadline_at`; `for update skip locked`; clears the may-have-sent marker. Effective version also requires status <> cancelled |
| (worker classification) → failed, dead_letter, blocked | | worker | BEFORE trigger `aa_normalize_known_pos_failure_for_manual_resend` clears `sync_next_attempt_at`; on a fresh transition with `sync_last_error` set it also clears the marker |
| failed | dead_letter | BEFORE trigger `enforce_customer_manual_resend_limit` | retry count at the limit, no ref, no marker, confirmation channel active |
| failed, dead_letter, blocked | pending | customer, `request_customer_pos_resend` | eligibility `eligible`: no refund in progress, channel active, paid if online, no ref, not confirmation_required, no marker, under the limit. Row locked `for update`. Effective version refuses a cancelled order and is NULL-safe on ownership (F-DBM-13-002) |
| confirmation_required | (none from here) | | never resendable: Lazywait create has no idempotency key |

Exits: `dead_letter` and an exhausted `failed` have no customer exit here;
staff paths are outside this file. A failed row no longer has an automatic
exit, which is the purpose of the file.

Notification side: a `pos_sync`/`pos_retrying` row inserted into
`notification_log` while the order is failed/dead_letter/blocked with no
schedule is rewritten to `pos_failed` (BEFORE INSERT trigger).

## Branch item availability (`branch_product_availability`)

Defined by 20260820110000_branch_availability_snooze.sql. No row means
available.

| From | To | Event written | Who |
| --- | --- | --- | --- |
| (no row) or available | closed (is_available false, optional snoozed_until) | `closed` | admin by upsert; later the snooze RPCs (20260820110500) |
| closed | closed with a different timer | `closed` | snooze RPCs |
| closed | available | `opened_manual` (auth.uid set) or `opened_auto` (auth.uid null, the sweeper) | operators, sweeper |
| closed | (row deleted) | none (F-DBM-13-003) | admin by DELETE; cascades from branch or product |

The BEFORE normalizer clears `snoozed_until` and `reason_code` whenever the
row is available, so an available row never carries a timer.
