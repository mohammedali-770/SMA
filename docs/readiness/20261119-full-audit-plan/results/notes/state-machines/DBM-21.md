# State machines: DBM-21

## Customer order state (derived, not stored)

`public.customer_order_state` (20260828090000:55-137, effective) is a pure
classifier. It makes no transition of its own. It maps stored order fields to
the customer-facing state, first match wins:

1. `refund_state` failed / refunded / pending or processing → `final_failure_refund_*`
2. online and not paid → `payment_pending`
3. no POS channel (`sync_state` null, `skipped`, or `blocked` + `delivery_schema_unconfirmed`) → `accepted_no_pos_channel[_unpaid]`
4. `synced` + usable ref → `confirmed_by_branch`
5. `confirmation_required`, `synced` without a usable ref, or any ref present → `verifying_with_branch`
6. `syncing` → `sending_to_branch` (moved ahead of 7 by this file)
7. marker set (`pos_create_attempted_at`) → `verifying_with_branch`
8. `pending` / `awaiting_payment` → `sending_to_branch`
9. resend count < `customer_pos_resend_limit()` (3) → `[unpaid_]branch_failed_retry_available`
10. else → `final_failure_refund_pending` / `unpaid_final_failure`

The arm removed by this file was `failed` + future `sync_next_attempt_at` → `sending_to_branch`.
Resend authority is `customer_manual_pos_resend_eligibility`, which tests the marker
before the sync state. With `syncing` + marker it returns `may_have_sent`, so the
reorder above cannot open a resend.

Note: `blocked` with a non-parking reason and `dead_letter` both reach step 9 and
are shown as resendable. Eligibility returns `eligible` for them too, measured, so
the two agree.

## OTP send reservation

`otp_send_reservations` row lifecycle (20260831130000):

- created by `otp_reserve_send` (login path) or `otp_begin_send` (verification path), under the per-phone advisory lock, after cooldown/hour/day checks;
- deleted by `otp_release_send` (login path only, after a failed delivery). The verification path never releases;
- deleted by the per-phone purge inside either function when older than 2 days, and since 20260911120000 by the daily `purge_expired_otp_records` sweep.

No row is updated. No state has no exit. The concurrency claim was measured: a
second caller for the same number blocks on the lock and then sees the first
caller's committed reservation.

## Watchdog incident (unchanged by this file)

R12/R13 feed the existing incident machine: open → (re-detected) open/acknowledged
→ resolved after two consecutive clean scans. A suppressed incident reopens on
re-detection once suppression expires. F-DBM-21-004 records an input (a cash order
delivered while `blocked` or `dead_letter`) that keeps an incident open with no
automatic exit.
