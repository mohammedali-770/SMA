# State machines: states, transitions and the function that performs each

## Sources merged

- `notes/state-machines/` (37 package notes, each drawn from the code at the pinned commit `fe53628`): DBM-01 to DBM-39 (database, in migration order), DOC-09 and DOC-14 (document-derived machines), EFA-01 and EFP-08 (Edge Function halves), MCA-03, MCO-02, MOR-01 and MOR-02 (mobile app), WAD-04 and WAV-03 (admin console). The full text of every note is kept in part 4.
- `results/dynamic/effective-schema-tip.sql`: the stored state sets in part 1 are read from its `CHECK` constraints and enums, so they describe the effective schema at the default-branch tip `6220ee3`, not the pinned commit.
- `results/delta/DELTA-01.md` to `DELTA-04.md` for the seven migrations added between the pinned commit and the tip (part 3).

How to read it: a package note records a machine "as defined by these files", so most notes say what a later migration superseded. Part 2 states the effective position by naming the function that performs each transition, using the latest definition the notes record. Where a note says "superseded", the later note named in the same row governs. Every function named in part 2 exists in the effective schema at the tip (checked by script against `effective-schema-tip.sql`).

## 1. Stored states at the tip

Read mechanically from the effective schema. `CHECK` columns list their allowed values in constraint order; the three enums are the types the order and payment columns use.

| Table or type                  | Column                                                                          | Allowed values                                                                                                                                                                                   | Line in the dump |
| ------------------------------ | ------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ---------------: |
| enum `order_status`            | (used by `orders.status`, `orders.payment_status`, legacy `orders.sync_status`) | `received`, `preparing`, `ready`, `out_for_delivery`, `delivered`, `cancelled`                                                                                                                   |              121 |
| enum `payment_status`          | (used by `orders.status`, `orders.payment_status`, legacy `orders.sync_status`) | `pending`, `paid`                                                                                                                                                                                |              149 |
| enum `sync_status`             | (used by `orders.status`, `orders.payment_status`, legacy `orders.sync_status`) | `not_synced`, `syncing`, `synced`, `failed`                                                                                                                                                      |              161 |
| `checkout_sessions`            | `status`                                                                        | `pending_payment`, `consumed`, `expired`, `cancelled`                                                                                                                                            |             2401 |
| `account_deletion_requests`    | `status`                                                                        | `queued`, `waiting_for_active_order`, `waiting_for_financial_process`, `processing`, `completed`, `retry_scheduled`, `manual_review`, `failed`                                                   |             3363 |
| `orders`                       | `lazywait_sync_state`                                                           | `pending`, `syncing`, `synced`, `failed`, `blocked`, `dead_letter`, `skipped`, `awaiting_payment`, `confirmation_required`                                                                       |             3479 |
| `orders`                       | `refund_state`                                                                  | `none`, `pending`, `processing`, `refunded`, `failed`                                                                                                                                            |             3481 |
| `admin_push_outbox`            | `status`                                                                        | `pending`, `processing`, `sent`, `failed`, `skipped`                                                                                                                                             |            17232 |
| `branch_availability_runs`     | `status`                                                                        | `running`, `success`, `failed`                                                                                                                                                                   |            17337 |
| `branch_delivery_requests`     | `status`                                                                        | `pending`, `accepted`, `declined`, `cancelled`, `expired`                                                                                                                                        |            17442 |
| `integration_sync_logs`        | `status`                                                                        | `success`, `failed`, `skipped`                                                                                                                                                                   |            17849 |
| `lazywait_catalog_pulls`       | `status`                                                                        | `success`, `partial`, `error`                                                                                                                                                                    |            17894 |
| `lazywait_sync_requests`       | `outcome`                                                                       | `starting`, `pending`, `success_2xx`, `auth_failed`, `rate_limited`, `client_error_4xx`, `server_error_5xx`, `timeout`, `transport_error`, `expired_unknown`, `preflight_failed`, `driver_error` |            17916 |
| `loyalty_transactions`         | `type`                                                                          | `earn`, `redeem`, `adjustment`, `expire`, `earn_pending`                                                                                                                                         |            18047 |
| `notification_log`             | `kind`                                                                          | `order_status`, `test`, `broadcast`, `pos_sync`                                                                                                                                                  |            18115 |
| `notification_log`             | `send_status`                                                                   | `pending`, `processing`, `sent`, `failed`, `no_targets`, `superseded`                                                                                                                            |            18116 |
| `operations_alert_outbox`      | `status`                                                                        | `recorded`, `pending`, `processing`, `sent`, `failed`, `cancelled`, `blocked`                                                                                                                    |            18169 |
| `operations_alert_runs`        | `status`                                                                        | `running`, `success`, `skipped`, `failed`                                                                                                                                                        |            18191 |
| `operations_alert_state`       | `status`                                                                        | `open`, `recovered`                                                                                                                                                                              |            18238 |
| `order_integrity_alert_outbox` | `status`                                                                        | `pending`, `sent`, `failed`, `cancelled`                                                                                                                                                         |            18376 |
| `order_integrity_incidents`    | `status`                                                                        | `open`, `acknowledged`, `resolved`, `suppressed`                                                                                                                                                 |            18428 |
| `order_integrity_runs`         | `status`                                                                        | `running`, `success`, `failed`                                                                                                                                                                   |            18451 |
| `order_refunds`                | `status`                                                                        | `pending`, `processing`, `succeeded`, `failed`                                                                                                                                                   |            18553 |
| `otp_challenges`               | `status`                                                                        | `pending`, `verified`, `blocked`, `expired`                                                                                                                                                      |            18616 |
| `payment_records`              | `status`                                                                        | `initiated`, `authorized`, `paid`, `failed`, `refunded`                                                                                                                                          |            18670 |

## 2. Machine catalogue (effective position)

Each entry gives the stored column, the states, the transitions with the function that performs them, and what the package notes found missing. A finding identifier in a gap column points to the package record under `results/findings/`.

| Machine                             | Stored in                                                                                                                                                                 | States                                                                                                                                                                         | Functions that perform transitions (effective, exist at the tip)                                                                                                                                                                                                                                                                                                                                                               | Package notes                                                  |
| ----------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | -------------------------------------------------------------- |
| Order status                        | `orders.status` (enum `order_status`)                                                                                                                                     | received, preparing, ready, out_for_delivery, delivered, cancelled                                                                                                             | `place_order`, `insert_order_from_snapshot`, `admin_set_order_status`                                                                                                                                                                                                                                                                                                                                                          | DBM-01, DBM-12, DBM-26, WAD-04, WAV-03                         |
| Payment status                      | `orders.payment_status` (enum `payment_status`)                                                                                                                           | pending, paid                                                                                                                                                                  | `place_order`, `insert_order_from_snapshot`, `confirm_order_payment`, `finalize_checkout_session`                                                                                                                                                                                                                                                                                                                              | DBM-01, DBM-02, DBM-18, DBM-19, DBM-28                         |
| Payment attempt                     | `payment_records.status`                                                                                                                                                  | initiated, authorized, paid, failed, refunded                                                                                                                                  | `begin_session_attempt`, `begin_payment_attempt`, `finalize_checkout_session`, `confirm_order_payment`, `stamp_payment_record_ts`                                                                                                                                                                                                                                                                                              | DBM-03, DOC-14, EFP-08                                         |
| Refund state (order)                | `orders.refund_state`                                                                                                                                                     | none, pending, processing, refunded, failed                                                                                                                                    | `enforce_refund_state_transition`, `set_order_refund_enrollment`, `open_order_refund_record`, `order_refund_due`, `claim_order_refund`, `finalize_order_refund`, `refund_retry_delay`, `admin_set_order_status`, `confirm_order_payment`                                                                                                                                                                                       | DBM-10, DBM-39, DBM-35, DOC-14                                 |
| Refund ledger                       | `order_refunds.status`                                                                                                                                                    | pending, processing, succeeded, failed                                                                                                                                         | `claim_order_refund`, `finalize_order_refund`                                                                                                                                                                                                                                                                                                                                                                                  | DBM-10, DBM-39, DOC-14                                         |
| POS sync (Lazywait)                 | `orders.lazywait_sync_state` (plus `sync_blocked_reason`, `pos_create_attempted_at` marker, `pos_customer_retry_count`)                                                   | pending, syncing, synced, failed, blocked, dead_letter, skipped, awaiting_payment, confirmation_required                                                                       | `set_lazywait_initial_sync`, `set_pos_sync_deadline`, `confirm_order_payment`, `claim_lazywait_sync_batch`, `claim_lazywait_sync_one`, `begin_lazywait_create_attempt`, `record_lazywait_sync`, `reap_stale_lazywait_syncs`, `enforce_customer_manual_resend_limit`, `request_customer_pos_resend`, `requeue_lazywait_order`, `lazywait_requeue_eligibility`, `customer_manual_pos_resend_eligibility`, `customer_order_state` | DBM-02, DBM-03, DBM-05, DBM-13, DBM-20, DBM-35, DBM-37, DOC-09 |
| POS sync notification               | `notification_log` rows of kind `pos_sync`                                                                                                                                | pending, processing, sent, failed, no_targets, superseded                                                                                                                      | `claim_pos_sync_notification`, `validate_pos_sync_notification_before_send`, `finalize_pos_sync_notification`, `release_pos_sync_notification`, `record_lazywait_sync`                                                                                                                                                                                                                                                         | DBM-04, DBM-05                                                 |
| Checkout session                    | `checkout_sessions.status`                                                                                                                                                | pending_payment, consumed, expired, cancelled                                                                                                                                  | `begin_checkout_session`, `begin_session_attempt`, `finalize_checkout_session`, `anonymize_account_data`                                                                                                                                                                                                                                                                                                                       | DBM-04, DBM-20, DOC-14, MCO-02                                 |
| Loyalty, per order                  | `loyalty_transactions.type` rows tied to an order, `profiles.loyalty_points`                                                                                              | no rows, redeem, earn_pending, earn, adjustment, expire                                                                                                                        | `place_order`, `insert_order_from_snapshot`, `admin_set_order_status`, `adjust_loyalty_points`, `preview_loyalty_points`                                                                                                                                                                                                                                                                                                       | DBM-01, DBM-18, DBM-22, DBM-24, DBM-26, DBM-27, DBM-28, MOR-02 |
| Loyalty expiry schedule             | `app_settings.loyalty_expiry_next_run_on` (with `loyalty_expiry_enabled`)                                                                                                 | disabled (date null), scheduled, due                                                                                                                                           | `run_loyalty_expiry`, `loyalty_next_expiry_on`                                                                                                                                                                                                                                                                                                                                                                                 | DBM-23                                                         |
| Account deletion                    | `account_deletion_requests.status`                                                                                                                                        | queued, waiting_for_active_order, waiting_for_financial_process, processing, completed, retry_scheduled, manual_review, failed                                                 | `create_account_deletion_request`, `claim_due_account_deletions`, `resolve_account_deletion_request`, `anonymize_account_data`                                                                                                                                                                                                                                                                                                 | DBM-04, DBM-13, EFA-01                                         |
| OTP challenge and send reservation  | `otp_challenges.status`, `otp_send_reservations` rows                                                                                                                     | pending, verified, blocked, expired                                                                                                                                            | `otp_begin_send`, `otp_increment_attempt`, `otp_consume`, `otp_get_active_challenge`, `otp_reserve_send`, `otp_release_send`, `purge_expired_otp_records`                                                                                                                                                                                                                                                                      | DBM-03, DBM-21, DBM-24                                         |
| Order-integrity incident            | `order_integrity_incidents.status` (runs: `order_integrity_runs.status`; alert outbox: `order_integrity_alert_outbox.status`)                                             | open, acknowledged, suppressed, resolved                                                                                                                                       | `order_integrity_watchdog`, `order_integrity_acknowledge_incident`, `order_integrity_suppress_incident`                                                                                                                                                                                                                                                                                                                        | DBM-06, DBM-12, DBM-21                                         |
| Operations alert outbox (email)     | `operations_alert_outbox.status` (channel email), `operations_alert_state.status`                                                                                         | recorded, pending, processing, sent, failed, cancelled, blocked (email uses pending, processing, sent, failed, cancelled, blocked)                                             | `operations_alerts_outbox_for_event`, `operations_digest_generate`, `claim_operations_alert_emails`, `finalize_operations_alert_email`, `release_operations_alert_email`                                                                                                                                                                                                                                                       | DBM-09, DBM-22, DBM-24                                         |
| Admin push outbox and subscriptions | `admin_push_outbox.status`, `admin_push_subscriptions` rows                                                                                                               | pending, processing, sent, failed, skipped                                                                                                                                     | `claim_admin_push_notifications`, `finalize_admin_push_notification`, `invoke_admin_push_dispatch`, `save_admin_push_subscription`, `delete_admin_push_subscription`                                                                                                                                                                                                                                                           | DBM-30                                                         |
| Availability closure                | `branch_product_availability`, `branch_modifier_availability`, `branch_variant_availability`, `branches.delivery_temporarily_closed`, `branch_delivery_areas.is_disabled` | open, timed, expired, untimed                                                                                                                                                  | `set_variant_snooze`, `clear_variant_snooze`, `set_branch_delivery_pause`, `set_delivery_area_disabled`, `branch_availability_sweep`                                                                                                                                                                                                                                                                                           | DBM-13, DBM-14, DBM-16, DBM-27                                 |
| Branch delivery request             | `branch_delivery_requests.status`                                                                                                                                         | pending, accepted, declined, cancelled, expired                                                                                                                                | `set_branch_delivery_pause`                                                                                                                                                                                                                                                                                                                                                                                                    | DBM-25                                                         |
| Comp membership                     | `comp_members` (pending row, bound row, active, inactive)                                                                                                                 | absent, pending, bound, active, inactive                                                                                                                                       | `claim_comp_membership`, `anonymize_account_data`                                                                                                                                                                                                                                                                                                                                                                              | DBM-19, DBM-20                                                 |
| POS scheduler run ledger            | `lazywait_sync_requests.outcome`                                                                                                                                          | starting, pending, success_2xx, auth_failed, rate_limited, client_error_4xx, server_error_5xx, timeout, transport_error, expired_unknown, preflight_failed, driver_error       | -                                                                                                                                                                                                                                                                                                                                                                                                                              | DBM-05                                                         |
| Delivery zone                       | `branch_delivery_zones.is_active`                                                                                                                                         | active, inactive                                                                                                                                                               | `set_branch_delivery_zone`, `clear_branch_delivery_zone`                                                                                                                                                                                                                                                                                                                                                                       | DBM-03                                                         |
| Client-side machines                | App and console memory or device storage                                                                                                                                  | order context (none, chooser, pickup, delivery, invalid); customer order state (16 states); category chip focus; saved checkout session; order status as the console offers it | `customer_order_state`                                                                                                                                                                                                                                                                                                                                                                                                         | MOR-01, MOR-02, MCA-03, MCO-02, WAD-04, WAV-03                 |

### Order status

- **Stored in**: `orders.status` (enum `order_status`)
- **States**: received, preparing, ready, out_for_delivery, delivered, cancelled
- **Transitions and who performs them**: Entry: `place_order` and `insert_order_from_snapshot` insert `received`. Every later move is `admin_set_order_status` (`is_admin()`, role and AAL2, order row locked `for update`; a same-state call returns without effect): received to preparing or cancelled; preparing to ready or cancelled; ready to out_for_delivery, delivered or cancelled; out_for_delivery to delivered or cancelled; delivered and cancelled are terminal. The console table `ORDER_STATUS_TRANSITIONS` (`src/context/AppContext.tsx:256-263`) matches it. The direct UPDATE grant on `orders` was revoked in `20260724200000`.
- **Exits missing, races and findings recorded**: The ladder is not order-type aware: a pickup order can reach out_for_delivery and a delivery order can skip it (F-DBM-12-003). Cancelling returns redeemed points and a coupon use, reverses an earn, and can enrol a refund (see Refund). Delivered gets no confirmation in the console (F-WAD-04-004, F-WAV-03-001).
- **Package notes**: DBM-01, DBM-12, DBM-26, WAD-04, WAV-03

### Payment status

- **Stored in**: `orders.payment_status` (enum `payment_status`)
- **States**: pending, paid
- **Transitions and who performs them**: Entry: `pending` from `place_order`; `paid` (with `paid_at`) for a comped customer, and for the snapshot path as the service-role caller passes it. `pending` to `paid`: `confirm_order_payment` (order flow) and `finalize_checkout_session` (session flow), both service role under `select ... for update`; the effective `confirm_order_payment` (`20261003120000`) refuses a second provider reference. No exit from `paid`; money returned is tracked in `refund_state`.
- **Exits missing, races and findings recorded**: `confirm_order_payment` rolled back its own `failed` write in the first definition (F-DBM-01-001, F-DBM-01-002 persist in the notes). A comped order enters already settled and enrols no refund on cancel.
- **Package notes**: DBM-01, DBM-02, DBM-18, DBM-19, DBM-28

### Payment attempt

- **Stored in**: `payment_records.status`
- **States**: initiated, authorized, paid, failed, refunded
- **Transitions and who performs them**: Opened as `initiated` by `begin_session_attempt` (checkout-session flow) or `begin_payment_attempt` (order flow), one open attempt per session; the invoice id is stored after the provider create. Confirmed to `paid` only on a paid or captured payment whose binding matches, through `_shared/moyasarVerify.ts` into `finalize_checkout_session` or `confirm_order_payment`. A second paying payment for one checkout becomes `failed` (`duplicate_payment`); a TEST-mode attempt reaching confirmation becomes `failed` (`test_mode_attempt`) unless the testing switch is on. `payment-verify` action `abandon` is the one direct write from an Edge Function: `initiated` to `failed` (`invoice_canceled`) or, for an attempt with no invoice past its expiry, `failed` (`expired`), filtered on `status = initiated`. The trigger `stamp_payment_record_ts` stamps `confirmed_at` and `failed_at`. The Tap attempt RPCs were dropped in `20261004120000`.
- **Exits missing, races and findings recorded**: No lock on the abandon path; the `initiated` filter is the only guard and a racing confirmation writes `paid`, which the filter then skips (EFP-08). `authorized` and `refunded` are in the CHECK; DOC-14 records that the app maps `refunded` to `failed`.
- **Package notes**: DBM-03, DOC-14, EFP-08

### Refund state (order)

- **Stored in**: `orders.refund_state`
- **States**: none, pending, processing, refunded, failed
- **Transitions and who performs them**: Guard `enforce_refund_state_transition` (fires only on `UPDATE OF refund_state`): none to pending; pending to processing or failed; processing to refunded, failed or pending; failed to processing or pending; refunded terminal. Enrolment (none to pending) is made inside the BEFORE trigger `set_order_refund_enrollment` via `open_order_refund_record`, in two cases: a POS failure after three customer resends (`order_refund_due`), and, since `20261018120000`, an order that becomes cancelled and paid online with total above zero and a `paid` payment record (reason `order_cancelled`; the writers are `admin_set_order_status` and `confirm_order_payment`). The worker side is `claim_order_refund` (pending to processing, attempt counted at claim) and `finalize_order_refund` (processing to refunded, failed, or back to pending with `next_attempt_at` from `refund_retry_delay`).
- **Exits missing, races and findings recorded**: Failed to pending opens no ledger row, so it is a dead end (F-DBM-10-002). The tenth unsuccessful attempt becomes `failed` (`20261016120000`); watchdog R18 covers pending and tried, R14 covers failed. A cancellation refund in `failed` is not re-enrolled. Refund automation is frozen by CLAUDE.md section 6, so this machine is described from code, not exercised live.
- **Package notes**: DBM-10, DBM-39, DBM-35, DOC-14

### Refund ledger

- **Stored in**: `order_refunds.status`
- **States**: pending, processing, succeeded, failed
- **Transitions and who performs them**: `claim_order_refund` takes pending to processing (`for update skip locked`, lease token); `finalize_order_refund` takes processing to succeeded, failed or pending, fenced on `status = processing` and the claim token. At most one pending, processing or succeeded row per order (`order_refunds_one_active_uq`) and an idempotency key `refund_<order id>`.
- **Exits missing, races and findings recorded**: In the first definition a processing row whose worker died had no exit; the effective lease and the R18 alert are in `20261016120000`. A failed row has no retry path in code; a manual edit is the only retry (DBM-10).
- **Package notes**: DBM-10, DBM-39, DOC-14

### POS sync (Lazywait)

- **Stored in**: `orders.lazywait_sync_state` (plus `sync_blocked_reason`, `pos_create_attempted_at` marker, `pos_customer_retry_count`)
- **States**: pending, syncing, synced, failed, blocked, dead_letter, skipped, awaiting_payment, confirmation_required
- **Transitions and who performs them**: Entry by BEFORE INSERT trigger `set_lazywait_initial_sync`: awaiting_payment for an unpaid online order of either type; pending for cash or already-paid pickup and delivery; `set_pos_sync_deadline` stamps the 10-minute deadline once. `awaiting_payment` to pending: `confirm_order_payment`. pending to syncing: `claim_lazywait_sync_batch` and `claim_lazywait_sync_one` (service role, `for update skip locked`, inside the deadline, never a cancelled order since `20261012120000`). In syncing, `begin_lazywait_create_attempt` stamps the may-have-sent marker and answers `ready_to_send` once per token; for a cancelled order it parks the row `blocked` with reason `order_cancelled` (`20261015120000`). The worker reports through `record_lazywait_sync` (any requested state, no state or token fence; a requested synced without a usable reference becomes confirmation_required). `reap_stale_lazywait_syncs` after 10 minutes: usable reference to synced; marker set or unusable reference to confirmation_required; no marker to failed or dead_letter at the attempt cap; its arm (d) moves pending or failed past the deadline to dead_letter. Triggers `aa_normalize_known_pos_failure_for_manual_resend` (clears the schedule so failed is inert) and `enforce_customer_manual_resend_limit` (failed to dead_letter at the limit). Exits by hand: `request_customer_pos_resend` (customer, failed, dead_letter or blocked to pending, limit 3, not cancelled, not marked, refund state none) and `requeue_lazywait_order` (`is_admin()`, to pending, not cancelled, inside the deadline); `lazywait_requeue_eligibility` and `customer_manual_pos_resend_eligibility` decide eligibility. The derived customer state is `customer_order_state` (a classifier, no transition of its own).
- **Exits missing, races and findings recorded**: synced and confirmation_required have no automatic exit (manual verification); confirmation_required is never resendable because Lazywait create has no idempotency key. Four historical delivery orders sit in blocked with `delivery_schema_unconfirmed` with no exit by design. A cancellation committed after the gate answered ready_to_send is still sent (DBM-37). The reaper arm (d) did not test `status` in its first definition (F-DBM-05-003); `record_lazywait_sync` has no state fence (F-DBM-05-006). The legacy enum `sync_status` and function `record_order_sync` remain, with no caller (F-DBM-01-008).
- **Package notes**: DBM-02, DBM-03, DBM-05, DBM-13, DBM-20, DBM-35, DBM-37, DOC-09

### POS sync notification

- **Stored in**: `notification_log` rows of kind `pos_sync`
- **States**: pending, processing, sent, failed, no_targets, superseded
- **Transitions and who performs them**: One row per order and status (`pos_confirmed`, `pos_retrying`, `pos_confirmation_required`, `pos_failed`). `record_lazywait_sync` and the reaper insert pending; `claim_pos_sync_notification` takes pending to processing (or to superseded when the predicate is false); `validate_pos_sync_notification_before_send` can supersede; `finalize_pos_sync_notification` takes processing to sent, no_targets or failed; `release_pos_sync_notification` returns it to pending. Order-status pushes use the same table (`send_status`, reclaimable from failed by push-dispatch).
- **Exits missing, races and findings recorded**: No lease expiry on processing: a dispatcher that dies between claim and finalize leaves the row processing for ever (recorded for the push-dispatch package, DBM-05).
- **Package notes**: DBM-04, DBM-05

### Checkout session

- **Stored in**: `checkout_sessions.status`
- **States**: pending_payment, consumed, expired, cancelled
- **Transitions and who performs them**: `begin_checkout_session` inserts pending_payment, sweeps the caller's stale rows to expired, and on the zero-total path moves the session to consumed in the same transaction with the order id; `begin_session_attempt` marks a stale session expired; `finalize_checkout_session` moves pending_payment or expired to consumed (`for update`). consumed and cancelled are terminal; expired is not (finalize still accepts it). The app's own view: paid clears and opens the receipt, pending is kept, failed, cancelled and expired are terminal and cleared, refunded is never sent. On the device the saved session lives in the slot `sm.pendingCheckoutSession` (empty, saved; MCO-02).
- **Exits missing, races and findings recorded**: In the first definition the expired write was rolled back by the RAISE after it (F-DBM-04-009). `anonymize_account_data` deletes sessions in every state, including expired ones finalize would still accept (F-DBM-04-003). cancelled is not set by the database package; the saved device slot has no exit when the current account cannot see the session (F-MCO-02-001).
- **Package notes**: DBM-04, DBM-20, DOC-14, MCO-02

### Loyalty, per order

- **Stored in**: `loyalty_transactions.type` rows tied to an order, `profiles.loyalty_points`
- **States**: no rows, redeem, earn_pending, earn, adjustment, expire
- **Transitions and who performs them**: At creation `place_order` (effective `20260924120000`) or `insert_order_from_snapshot` (`20260921120000`) writes a `redeem` row when points are redeemed and an `earn_pending` row for points earned (not spendable). `admin_set_order_status` promotes earn_pending to `earn` on delivered when the order is cash or paid online and no earn row exists; on cancelled it restores a redemption (adjustment) after any earn reversal and leaves the pending row in place. Balance changes happen under the profile row lock. The pickup-only gate (`v_loyalty_channel_ok`, `20260907120000`) means a delivery order makes no redeem or earn transition while `loyalty_pickup_only` is true.
- **Exits missing, races and findings recorded**: A pending row whose order is never delivered stays pending for ever, and forfeited rows are not marked (F-DBM-26-001). The snapshot path can leave an order claiming a redemption with no redeem row, and cancel then credits points that were never taken (F-DBM-27-001, F-DBM-18-001).
- **Package notes**: DBM-01, DBM-18, DBM-22, DBM-24, DBM-26, DBM-27, DBM-28, MOR-02

### Loyalty expiry schedule

- **Stored in**: `app_settings.loyalty_expiry_next_run_on` (with `loyalty_expiry_enabled`)
- **States**: disabled (date null), scheduled, due
- **Transitions and who performs them**: An administrator enabling expiry makes the trigger compute the next anchor date; `run_loyalty_expiry` (cron job `loyalty-expiry`, `20 0 * * *`) expires every positive balance when the date is due (one `expire` row each, balance 0) and advances the date in the same transaction. Ticks serialise on a `for update` of `app_settings`. The ledger types are earn, redeem, adjustment, expire, earn_pending.
- **Exits missing, races and findings recorded**: Points held on open orders at the moment of a reset are outside this machine (F-DBM-23-007); dates are UTC dates (F-DBM-23-004).
- **Package notes**: DBM-23

### Account deletion

- **Stored in**: `account_deletion_requests.status`
- **States**: queued, waiting_for_active_order, waiting_for_financial_process, processing, completed, retry_scheduled, manual_review, failed
- **Transitions and who performs them**: `create_account_deletion_request` inserts queued (idempotent on the one-active unique index). `claim_due_account_deletions` (service role, `for update skip locked`) moves due rows to processing with a fresh `lock_token`. The Edge Function `account-delete-process` then decides, under the token fence: no auth user to completed; an active order to waiting_for_active_order (+6 h); an online pending order or pending checkout session to waiting_for_financial_process (+6 h); blocked more than 30 days to manual_review; no blocker to anonymise, delete the auth user, completed; a thrown stage to retry_scheduled (1, 2, 4, 8 minutes, cap 1 h) and to manual_review at the fifth attempt. `resolve_account_deletion_request` (admin, AAL2) takes manual_review to queued (retry) or failed. While a request is active, BEFORE INSERT triggers refuse new orders (except paid), checkout sessions, addresses and push devices.
- **Exits missing, races and findings recorded**: manual_review is not claimable; the only exit is staff resolution. A processing row whose run died is reclaimed without spending the attempt budget (F-DBM-04-010). completed and failed leave the one-active index, so a new request can follow either.
- **Package notes**: DBM-04, DBM-13, EFA-01

### OTP challenge and send reservation

- **Stored in**: `otp_challenges.status`, `otp_send_reservations` rows
- **States**: pending, verified, blocked, expired
- **Transitions and who performs them**: `otp_begin_send` inserts pending under a per-phone advisory lock (effective `20260831130000`); `otp_increment_attempt` adds one attempt and blocks at the maximum; `otp_consume` sets verified and `consumed_at` for any unconsumed row, including blocked (no status condition, F-DBM-03-001). `otp_reserve_send` (login) and `otp_begin_send` (verification) create a reservation after cooldown, hourly and daily checks; `otp_release_send` deletes it after a failed login send. The daily cron job `otp-retention-sweep` calls `purge_expired_otp_records`.
- **Exits missing, races and findings recorded**: `expired` is never written; expiry and the attempt cap are enforced by the caller from a read that does not filter on them (F-DBM-03-001).
- **Package notes**: DBM-03, DBM-21, DBM-24

### Order-integrity incident

- **Stored in**: `order_integrity_incidents.status` (runs: `order_integrity_runs.status`; alert outbox: `order_integrity_alert_outbox.status`)
- **States**: open, acknowledged, suppressed, resolved
- **Transitions and who performs them**: The cron watchdog (`order_integrity_watchdog`, every 2 minutes) opens incidents under a transaction advisory lock, reopens a suppressed one on re-detection after the suppression lapses, and resolves open, acknowledged and suppressed incidents after two consecutive clean scans. `order_integrity_acknowledge_incident` (open to acknowledged) and `order_integrity_suppress_incident` (open or acknowledged to suppressed) are `is_admin()`. Run status: running to success or failed. Derived health states (not stored): configuration_error, failing, degraded, healthy.
- **Exits missing, races and findings recorded**: No exit from resolved (a new detection opens a new row). Acknowledge and suppress race the watchdog without a lock (F-DBM-06-001). Only `pending` is ever written to the alert outbox in the first definition (F-DBM-06-006). A cash order delivered while blocked or dead_letter keeps an incident open with no automatic exit (F-DBM-21-004).
- **Package notes**: DBM-06, DBM-12, DBM-21

### Operations alert outbox (email)

- **Stored in**: `operations_alert_outbox.status` (channel email), `operations_alert_state.status`
- **States**: recorded, pending, processing, sent, failed, cancelled, blocked (email uses pending, processing, sent, failed, cancelled, blocked)
- **Transitions and who performs them**: `operations_alerts_outbox_for_event` and `operations_digest_generate` insert pending; `claim_operations_alert_emails` takes pending or failed to processing (attempt cap, lease, new token); `finalize_operations_alert_email` takes processing to sent or failed (token); `release_operations_alert_email` returns it to pending without giving the attempt back. A recovered event emits an email row only if the same episode already emitted one (`20260913120000`).
- **Exits missing, races and findings recorded**: pending at the cap and processing at the cap with an expired lease are never claimed again but still counted by the driver (F-DBM-22-002); a queue holding only failed rows under the cap is never driven (F-DBM-22-001); nothing writes cancelled or blocked for email.
- **Package notes**: DBM-09, DBM-22, DBM-24

### Admin push outbox and subscriptions

- **Stored in**: `admin_push_outbox.status`, `admin_push_subscriptions` rows
- **States**: pending, processing, sent, failed, skipped
- **Transitions and who performs them**: Enqueue triggers insert pending (unique per source row); `claim_admin_push_notifications` takes pending (and an expired processing lease) to processing; `finalize_admin_push_notification` takes processing to sent, back to pending, or to failed when the budget is spent; the driver `invoke_admin_push_dispatch` expires pending and processing rows older than two hours to skipped and prunes after 14 days. Subscriptions are created by `save_admin_push_subscription`, deleted by `delete_admin_push_subscription`, by cascade, or by the sender on 404 or 410.
- **Exits missing, races and findings recorded**: A skipped row can still be finalized (no status fence, F-DBM-30-006). No transition on loss of the admin role (F-DBM-30-001). This is the admin web-push channel, not the customer push channel.
- **Package notes**: DBM-30

### Availability closure

- **Stored in**: `branch_product_availability`, `branch_modifier_availability`, `branch_variant_availability`, `branches.delivery_temporarily_closed`, `branch_delivery_areas.is_disabled`
- **States**: open, timed, expired, untimed
- **Transitions and who performs them**: The set and clear RPCs (`set_product_snooze`, `set_modifier_snooze`, `set_variant_snooze`, `set_branch_delivery_pause`, `set_delivery_area_disabled`, and the matching `clear_*`) move open to timed and back; untimed closure is an admin direct write. `branch_availability_sweep` (cron, every minute) reopens expired timers and logs `opened_auto`; `place_order` already treats an expired timer as open. A BEFORE normalizer clears the timer and reason on an available row.
- **Exits missing, races and findings recorded**: A row deleted by an admin writes no event (F-DBM-13-003, F-DBM-27-006); the sweeper never reopens an untimed closure.
- **Package notes**: DBM-13, DBM-14, DBM-16, DBM-27

### Branch delivery request

- **Stored in**: `branch_delivery_requests.status`
- **States**: pending, accepted, declined, cancelled, expired
- **Transitions and who performs them**: Three SECURITY DEFINER RPCs and no client write: a branch operator or admin files a request (pending, 60 minutes), the call centre or admin resolves it (accept applies the pause through `set_branch_delivery_pause`; decline), the branch or admin cancels. An expired pending row is returned as expired when touched; there is no sweeper by design. Transitions take `for update`.
- **Exits missing, races and findings recorded**: Accept does not re-check the branch's delivery state and overwrites an untimed or longer closure (F-DBM-25-001).
- **Package notes**: DBM-25

### Comp membership

- **Stored in**: `comp_members` (pending row, bound row, active, inactive)
- **States**: absent, pending, bound, active, inactive
- **Transitions and who performs them**: `admin_set_comp_member` (admin, AAL2) creates or toggles a member and writes one audit row; `claim_comp_membership` binds a pending phone row to a profile (called from `handle_new_user`, the phone-confirmed trigger and `mark_phone_verified`); `anonymize_account_data` deletes. A comped order is created paid.
- **Exits missing, races and findings recorded**: No transition unbinds a row when the account's phone changes (F-DBM-20-007).
- **Package notes**: DBM-19, DBM-20

### POS scheduler run ledger

- **Stored in**: `lazywait_sync_requests.outcome`
- **States**: starting, pending, success_2xx, auth_failed, rate_limited, client_error_4xx, server_error_5xx, timeout, transport_error, expired_unknown, preflight_failed, driver_error
- **Transitions and who performs them**: starting to pending when the request is queued, then reconciled from `net._http_response` to a terminal outcome, or expired_unknown after 15 minutes; starting goes straight to preflight_failed or driver_error. Only starting and pending rows are updated; rows are deleted after 14 days.
- **Exits missing, races and findings recorded**: See DBM-05 for the driver and its reconciliation.
- **Package notes**: DBM-05

### Delivery zone

- **Stored in**: `branch_delivery_zones.is_active`
- **States**: active, inactive
- **Transitions and who performs them**: `set_branch_delivery_zone` inserts a new active row and deactivates the previous one (one active zone per branch, `bdz_one_active_per_branch`); `clear_branch_delivery_zone` deactivates. Rows are deleted only by cascade from the branch.
- **Package notes**: DBM-03

### Client-side machines

- **Stored in**: App and console memory or device storage
- **States**: order context (none, chooser, pickup, delivery, invalid); customer order state (16 states); category chip focus; saved checkout session; order status as the console offers it
- **Transitions and who performs them**: The mobile order context is in memory only and begins at none on every cold start (MOR-01); `orderConfirmationState` mirrors `public.customer_order_state` clause for clause (MOR-02); the category chip focus is a two-field reducer with five events (MCA-03); the console offers exactly the server's order ladder and adds a confirmation only for an unpaid online order (WAD-04, WAV-03).
- **Exits missing, races and findings recorded**: Sixteen customer order states, thirteen covered by the test list (F-MOR-02-003). The saved checkout session has no exit for a session the account cannot see (F-MCO-02-001).
- **Package notes**: MOR-01, MOR-02, MCA-03, MCO-02, WAD-04, WAV-03

## 3. Pinned commit to tip

The package notes describe the pinned commit `fe53628`. Seven migrations were added up to the tip `6220ee3` (`20261019120000_loyalty_points_reservation`, `20261020120000_checkout_session_input_match`, `20261021120000_catalog_delete_open_checkout_guard`, `20261022120000_pos_resend_refund_guards`, `20261023120000_payment_records_retention_and_limits`, `20261024120000_cash_order_input_match_expired_session_lookup`, `20261124130000_catalog_image_url_checks`). A diff of the `CHECK` constraints in the two effective-schema dumps shows no change to any allowed-value list (the two new tables, `loyalty_redemption_shortfalls` and `order_input_fingerprints`, add only numeric and format checks), so no machine above gained a state; the new files do change who may make some transitions; they were read in the DELTA packages and are not in the per-package notes above:

- `DELTA-01` (loyalty points reservation): points held by a pending checkout session. It records a concurrent same-key retry of a points-covered checkout failing with the wrong error, and that a reservation has no release other than time, with the `cancelled` status it relies on never written.
- `DELTA-02` (session input match, catalogue delete guard): a deleted catalogue row is refused while an unconsumed checkout session needs it; it also records that the guard scans every unconsumed session.
- `DELTA-03` (POS resend and refund guards, payment record retention): a refund written failed by lease expiry does not block the order moving on; a paid order with a failed refund can no longer be sent to the POS by any path; an order the gate parks as `order_progressed` or `refund_started` opens a critical watchdog incident that cannot be acknowledged.
- `DELTA-04` (cash order input match, expired-session lookup): the widened lookup ignores an attempt that already carries a captured payment once its window has lapsed.

Read the machines above as the pinned position plus these four changes; a transition the DELTA records touch should be checked there first.

## 4. Package notes kept as written

Each section below is the full text of `notes/state-machines/<package>.md`, with its headings lowered two levels. They carry the per-version tables the catalogue summarises (who, where, lock) and the worked checks behind them.

<!-- source: notes/state-machines/DBM-01.md -->

### State machines as first defined in DBM-01

These are the original definitions; every one is extended later, so read them
as the starting point only.

#### Order status (`public.order_status`, 20260707120000:15-16)

States: `received`, `preparing`, `ready`, `out_for_delivery`, `delivered`,
`cancelled`. Entry: `place_order` always inserts `received`
(20260707120700:149, 20260707120800:192, 20260707120900:229). Transitions in
this package: any value to any value by a direct `UPDATE (status)`, allowed only
by policy `orders_admin_update` (`is_admin()`, 20260707120500:117-123). No
transition table, no lock, no terminal-state guard; `cancelled` and
`delivered` can be moved back. The UPDATE grant was revoked in 20260724200000:57,
so this path is closed in the effective schema (F-DBM-01-009).

#### Payment status (`public.payment_status`, 20260707120000:23)

States: `pending`, `paid`. `place_order` inserts `pending`. The only transition,
`pending` to `paid`, is `confirm_order_payment` (service role,
20260707121300:115-118), under `select ... for update` of the order row (:90).
In this version a `paid` order could be paid again by a second provider ref, and
a `cancelled` order could be marked paid; the effective 20261003120000 body
refuses the first. No exit from `paid` exists in the enum (refunds are tracked
elsewhere later).

#### Payment record status (`payment_records.status`, 20260707121300:18-19)

CHECK `initiated, authorized, paid, failed, refunded`. Writers here:
`confirm_order_payment` only, writing `paid`, or `failed` that is rolled back by
the following RAISE (F-DBM-01-001). An existing row with the same
`(provider, provider_ref)` is moved to `paid` whatever its order (F-DBM-01-002).

#### POS sync status (`public.sync_status`, 20260707120000:27)

States: `not_synced`, `syncing`, `synced`, `failed`. Default `not_synced`.
Only writer: `record_order_sync` (service role), any state to any state, no
lock. Superseded in use by `orders.lazywait_sync_state`; the function remains
and has no caller (F-DBM-01-008).

#### Loyalty balance (`profiles.loyalty_points`)

Changed only by `place_order` (redeem then earn, at creation) and
`adjust_loyalty_points` (admin). From 20260707120900 both lock the profile row
`for update` first (:115, :325). Ledger types `earn`, `redeem`, `adjustment`.

<!-- source: notes/state-machines/DBM-02.md -->

### State machines introduced in DBM-02

As defined by these files on 2026-07-08/09. Every transition below was
superseded later (see `results/notes/schema-state/DBM-02.md`); this records the
original shape for comparison with later packages.

#### POS sync state (`orders.lazywait_sync_state`)

States (CHECK, `20260709140000_payment_methods.sql:45-47`): `pending`,
`syncing`, `synced`, `failed`, `blocked`, `dead_letter`, `skipped`,
`awaiting_payment`.

| From                                                         | To                                                                                                        | Who                            | Where                                                   | Lock                      |
| ------------------------------------------------------------ | --------------------------------------------------------------------------------------------------------- | ------------------------------ | ------------------------------------------------------- | ------------------------- |
| (insert)                                                     | `blocked` (delivery) / `awaiting_payment` (online, unpaid) / `pending` (otherwise, including NULL method) | BEFORE INSERT trigger          | `20260709140000_payment_methods.sql:441-466`            | row being inserted        |
| existing `pending`                                           | `skipped`                                                                                                 | migration data write, once     | `20260708130000_lazywait_integration.sql:62`            | none                      |
| `pending`, `failed` (due)                                    | `syncing`                                                                                                 | service_role worker            | `claim_lazywait_sync_batch`, `20260708130000:102-121`   | `for update skip locked`  |
| any                                                          | any value in `p_patch`                                                                                    | service_role worker            | `record_lazywait_sync`, `20260708130000:132-176`        | none; no from-state check |
| `syncing` (lease expired, ref)                               | `synced`                                                                                                  | service_role worker            | `reap_stale_lazywait_syncs` (a), `20260708140000:59-73` | update row lock           |
| `syncing` (lease expired, no ref)                            | `failed` / `dead_letter` at the cap                                                                       | service_role worker            | reaper (b), `20260708140000:78-107`                     | update row lock           |
| `failed`, `blocked`, `dead_letter`, `skipped` (not delivery) | `pending`, attempts reset to 0                                                                            | admin (`is_admin()`)           | `requeue_lazywait_order`, `20260708140000:126-154`      | update row lock           |
| `awaiting_payment` (pickup)                                  | `pending`                                                                                                 | service_role (payment confirm) | `confirm_order_payment`, `20260709140000:421-432`       | `for update` on the order |

No exit at the time: `blocked` for delivery (requeue excluded delivery until
`20260827120000`); `awaiting_payment` for an online order that is never paid
(no expiry in these files); `synced` is terminal.

#### Payment status (`orders.payment_status`, `pending` | `paid`)

`pending` at insert (forced by `place_order`), `paid` only via
`confirm_order_payment` (service_role) in these files. Whether an admin can set
it through the orders RLS update policy was not checked here (X03).

#### Coupon usage

`usage_count` +1 inside `place_order` after the order insert, conditional on
`usage_limit` from `20260708160000`; the coupon row lock serialises
concurrent redemptions.

<!-- source: notes/state-machines/DBM-03.md -->

### State machines introduced or touched in DBM-03

#### OTP challenge (`otp_challenges.status`, `consumed_at`)

States (CHECK, `20260710140000_whatsapp_otp.sql:31`): `pending`, `verified`,
`blocked`, `expired`. All transitions below are the effective definitions (no
later redefinition of these three functions).

| From                                                       | To                                                 | Who                                                     | Where                                                                                 | Lock                                                       |
| ---------------------------------------------------------- | -------------------------------------------------- | ------------------------------------------------------- | ------------------------------------------------------------------------------------- | ---------------------------------------------------------- |
| (insert)                                                   | `pending`                                          | `otp_begin_send` (service role)                         | effective `20260831130000` (advisory lock per phone); this file's version had no lock | advisory xact lock (effective)                             |
| `pending`                                                  | `pending`, `attempt_count + 1`                     | `otp_increment_attempt`                                 | `:231-242`                                                                            | row lock of the single UPDATE                              |
| `pending`                                                  | `blocked` when `attempt_count + 1 >= max_attempts` | `otp_increment_attempt`                                 | `:237`                                                                                | same UPDATE                                                |
| any state with `consumed_at is null` (including `blocked`) | `verified`, `consumed_at = now()`                  | `otp_consume`                                           | `:223-225`                                                                            | row lock of the UPDATE; no status condition (F-DBM-03-001) |
| any                                                        | deleted                                            | OTP retention sweep (`20260911120000`), account erasure | later files                                                                           | n/a                                                        |

- `expired` is never written by any function: expiry is enforced only by the
  caller comparing `expires_at` (`whatsapp-verify-otp/index.ts:45`).
- `otp_get_active_challenge` returns the newest `pending`, unconsumed row and
  does not filter on expiry or attempts; the attempt cap is enforced by the
  caller from that read (F-DBM-03-001).
- No exit problem: an unconsumed challenge simply ages out to the sweep.

#### Delivery zone (`branch_delivery_zones.is_active`)

| From   | To                                                    | Who                                  | Where                                       | Lock                                                                                                                                                                   |
| ------ | ----------------------------------------------------- | ------------------------------------ | ------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| (none) | active row inserted, previous active row set inactive | `set_branch_delivery_zone` (admin)   | `20260710120000_delivery_zones.sql:143-154` | row locks of the UPDATE; two concurrent calls: the second inserts after the first commits and hits `bdz_one_active_per_branch` (unique violation, no silent duplicate) |
| (none) | inactive row inserted (`p_is_active false`)           | same                                 | `:150-154`                                  | none needed                                                                                                                                                            |
| active | inactive                                              | `clear_branch_delivery_zone` (admin) | `:175-177`                                  | UPDATE row lock                                                                                                                                                        |

Rows are never deleted except by `on delete cascade` from `branches`.

#### Payment attempt (`payment_records.status`) as of `20260712120000`

Only historical (RPC dropped in `20261004120000`): `tap_begin_payment_attempt`
created `initiated`, reused a live one, and turned an expired `initiated` row
into `failed` (`failure_code expired`) before opening a new one, under a row
lock on `orders` (`:98`). `stamp_payment_record_ts` stamps `confirmed_at` on
`paid` and `failed_at` on `failed`, on insert or update (still effective,
body from `20260714130000`). The order status was not consulted
(F-DBM-03-008).

#### POS sync claim (`orders.lazywait_sync_state`)

`claim_lazywait_sync_one` (`20260710180000`, superseded by `20261012120000`)
moves one order `pending | failed` (with back-off elapsed) to `syncing` under
`for update skip locked`, the same shape as the batch claim; see DBM-02's note
for the rest of that machine.

<!-- source: notes/state-machines/DBM-04.md -->

### State machines from DBM-04

#### checkout_sessions.status (20260712160000:31-32, CHECK)

States: `pending_payment` (initial), `consumed`, `expired`, `cancelled`.

| From                       | To              | Where                                                                                       | Who                                     | Lock                                                                                                           |
| -------------------------- | --------------- | ------------------------------------------------------------------------------------------- | --------------------------------------- | -------------------------------------------------------------------------------------------------------------- |
| (none)                     | pending_payment | `begin_checkout_session` insert (20260712170000:182)                                        | authenticated customer, via definer RPC | none needed (insert; partial unique index on idempotency key)                                                  |
| pending_payment            | consumed        | `begin_checkout_session` zero-total branch (20260712170000:196-204)                         | same call                               | same transaction                                                                                               |
| pending_payment            | expired         | `begin_checkout_session` up-front sweep of the caller's stale rows (20260712170000:160-162) | the customer's own call                 | row update, no explicit lock                                                                                   |
| pending_payment            | expired         | `tap_begin_session_attempt` (20260712170000:247-249)                                        | service role                            | `for update`; **write is rolled back by the RAISE that follows** (F-DBM-04-009)                                |
| pending_payment or expired | consumed        | `finalize_checkout_session` (20260712170000:344, 384-386)                                   | service role                            | `for update` on the session row                                                                                |
| any                        | cancelled       | not set by this package (later Edge Function and RPCs)                                      | -                                       | -                                                                                                              |
| any                        | (deleted)       | `anonymize_account_data` (20260715120000:270) and profile cascade                           | service role                            | none; deletes sessions in every state, including `expired` sessions finalize would still accept (F-DBM-04-003) |

No exit from `consumed` and `cancelled` (terminal). `expired` is not terminal:
finalize still accepts it.

#### account_deletion_requests.status (20260715120000:45-55)

States: `queued`, `waiting_for_active_order`, `waiting_for_financial_process`,
`processing`, `completed`, `retry_scheduled`, `manual_review`, `failed`.

| From                                                           | To                                                           | Where                                                                                   | Who                                  |
| -------------------------------------------------------------- | ------------------------------------------------------------ | --------------------------------------------------------------------------------------- | ------------------------------------ |
| (none)                                                         | queued                                                       | `create_account_deletion_request` (:151-157), idempotent on the one-active unique index | service role after OTP/reauth        |
| queued, retry_scheduled, waiting_*, processing (lease expired) | processing                                                   | `claim_due_account_deletions` (:191-219), `for update skip locked`, fresh `lock_token`  | service role (cron-driven processor) |
| processing                                                     | waiting_*, manual_review, retry_scheduled, completed, failed | Edge Function `account-delete-process` with fencing token (outside this package)        | service role                         |

Observations: `manual_review` is not claimable (exit only by staff
resolution, later migrations). A `processing` row whose run died is reclaimed
without spending the attempt budget (F-DBM-04-010). `completed` and `failed`
drop out of the one-active index, so a new request can be created after either.

#### Account-deletion lock (20260715130000)

While any request is in an active state, BEFORE INSERT on `orders` (except
`payment_status = 'paid'`), `checkout_sessions`, `addresses`, `push_devices`
raises `Account deletion in progress.` Comped `place_order` inserts are `paid`
and pass (F-DBM-04-004).

#### notification_log.send_status (20260714090000:78-79)

`processing` (insert-first claim, unique per order and status) -> `sent` |
`no_targets` (terminal) | `failed` (reclaimable by push-dispatch). Transitions
are made by the Edge Function, outside this package.

<!-- source: notes/state-machines/DBM-05.md -->

### State machines: DBM-05

Drawn from the code of the four DBM-05 files, with the later files that
change the effective behaviour named where they apply.

#### POS sync state (`orders.lazywait_sync_state`)

States (0721a:62-64): `pending`, `syncing`, `synced`, `failed`, `blocked`,
`dead_letter`, `skipped`, `awaiting_payment`, `confirmation_required`.

| From                                       | To                                      | Made by                                                       | Lock                                                        | Notes                                                                                                                        |
| ------------------------------------------ | --------------------------------------- | ------------------------------------------------------------- | ----------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| (insert) / `awaiting_payment`              | `pending`                               | initial-sync trigger / payment confirm (other packages)       | row                                                         | `set_pos_sync_deadline` stamps a 10-minute window the first time a row is `pending` (0721a:112-115)                          |
| `pending` (`failed` until 20260813143000)  | `syncing`                               | `claim_lazywait_sync_batch` / `_one`, service role            | `for update skip locked`                                    | only inside the deadline; effective claims also skip `cancelled` (20261012120000)                                            |
| `syncing`                                  | (marker set)                            | `begin_lazywait_create_attempt`, service role                 | `for update`                                                | returns `ready_to_send` once per token; effective version also parks a cancelled order as `blocked`                          |
| `syncing`                                  | any requested state                     | `record_lazywait_sync` (0721b), service role                  | the row update only, no state or token fence (F-DBM-05-006) | requested `synced` without a usable ref becomes `confirmation_required`                                                      |
| `syncing`, stale 10 min, usable ref        | `synced`                                | reaper (a)                                                    | row update                                                  | `pos_confirmed` only if a prior failure                                                                                      |
| `syncing`, stale, unusable ref             | `confirmation_required`                 | reaper (a2)                                                   | row update                                                  | `pos_confirmation_required`                                                                                                  |
| `syncing`, stale, no ref, marker set       | `confirmation_required`                 | reaper (b)                                                    | row update                                                  | `pos_confirmation_required`                                                                                                  |
| `syncing`, stale, no ref, no marker        | `failed` or `dead_letter` (attempt cap) | reaper (c)                                                    | row update                                                  | `pos_failed` only for `dead_letter`; since 20260813143000 the schedule is nulled, so `failed` is inert until a manual resend |
| `pending`/`failed` past deadline           | `dead_letter`                           | reaper (d)                                                    | row update                                                  | `pos_failed`; no `status` test, so a cancelled order is included (F-DBM-05-003)                                              |
| `failed`/`blocked`/`dead_letter`/`skipped` | `pending`                               | `requeue_lazywait_order`, admin (`is_admin()`)                | `for update`                                                | superseded twice; 0721a's version refused delivery and an expired deadline, did not check `status`                           |
| `failed`/`dead_letter`/`blocked`           | `pending`                               | `request_customer_pos_resend` (20260813143000, other package) | `for update`                                                | owner only                                                                                                                   |

Exits: `synced` and `confirmation_required` have no automatic exit (manual
verification); `dead_letter` and `blocked` exit only through a manual
resend; `skipped` only through the admin requeue. A `syncing` row whose
worker died exits only through the reaper, after 10 minutes of no
`updated_at` change (F-DBM-05-007).

#### POS sync notification (`notification_log`, kind `pos_sync`)

Statuses carried: `pos_confirmed`, `pos_retrying`, `pos_confirmation_required`,
`pos_failed`; one row per (order, status) (0721a:817-819).

| From         | To                           | Made by                                      | Guard                                                                        |
| ------------ | ---------------------------- | -------------------------------------------- | ---------------------------------------------------------------------------- |
| (none)       | `pending`                    | `record_lazywait_sync`, reaper               | `on conflict do nothing`; `pos_confirmed` only when synced with a usable ref |
| `pending`    | `processing`                 | `claim_pos_sync_notification`                | locks order then row; requires `pos_sync_status_matches`                     |
| `pending`    | `superseded`                 | same                                         | predicate false (terminal)                                                   |
| `processing` | `superseded`                 | `validate_pos_sync_notification_before_send` | token, predicate false                                                       |
| `processing` | `sent`/`no_targets`/`failed` | `finalize_pos_sync_notification`             | token                                                                        |
| `processing` | `pending`                    | `release_pos_sync_notification`              | token                                                                        |

Terminal: `sent`, `no_targets`, `failed`, `superseded`. No `processing`
lease expiry exists in these files: a dispatcher that dies between claim and
finalize leaves the row `processing` for ever (the claim answers
`in_progress` to everyone else). Not raised as a finding here because the
dispatcher is outside this package; recorded for the push-dispatch package.

`pos_failed` matches only `blocked`/`dead_letter` (0721a:863-864), which with
20260813143000's rewrite makes every non-final failure's event superseded
(F-DBM-05-001).

#### Scheduler run ledger (`lazywait_sync_requests.outcome`)

`starting` -> `pending` (request queued) -> one of `success_2xx`,
`auth_failed`, `rate_limited`, `client_error_4xx`, `server_error_5xx`,
`timeout`, `transport_error` (reconciled from `net._http_response`), or
`expired_unknown` after 15 minutes with no response. `starting` ->
`preflight_failed` or `driver_error` directly. Only rows in `starting`/`pending`
are ever updated (0720:191, :197), so terminal rows do not regress. Rows are
deleted after 14 days (0720:159-160).

<!-- source: notes/state-machines/DBM-06.md -->

### State machines from DBM-06

#### order_integrity_incidents.status (20260721170000:170-171, CHECK)

States: `open` (initial), `acknowledged`, `suppressed`, `resolved` (terminal
for that row; a new detection opens a new row, enforced by the partial unique
index at :189-190).

| From                           | To           | Where                                                                             | Who                          | Lock                             |
| ------------------------------ | ------------ | --------------------------------------------------------------------------------- | ---------------------------- | -------------------------------- |
| (none)                         | open         | watchdog step (b), :578-586                                                       | cron (service role)          | transaction advisory lock (:260) |
| open                           | acknowledged | `order_integrity_acknowledge_incident`, :905-911                                  | `is_admin()` (role and AAL2) | row update, no explicit lock     |
| open or acknowledged           | suppressed   | `order_integrity_suppress_incident`, :935-941                                     | `is_admin()`                 | row update                       |
| suppressed (until passed)      | open         | watchdog step (a), :567-569, only when re-detected                                | cron                         | advisory lock                    |
| open, acknowledged, suppressed | resolved     | watchdog step (c), :590-604, after two consecutive clean scans of an enabled rule | cron                         | advisory lock                    |

No exit from `resolved`. An incident of a disabled rule never resolves (step
(c) skips it, :601) and never updates. A `suppressed` incident whose
suppression expired and that is no longer detected stays `suppressed` until
step (c) resolves it. Acknowledgement and suppression race the watchdog
without a lock; the watchdog then overwrites `safe_details` (F-DBM-06-001).

#### order_integrity_runs.status (20260721170000:141)

`running` (insert first, :256) → `success` (:645-650) or `failed` (overlap
:261-266 with code `overlap_skipped`; any other error :660-667 with the
SQLSTATE). A `query_canceled` error (statement timeout) is not caught by
`when others`, so the whole transaction, including the `running` row, rolls
back and the run is visible only as staleness in the health summary.

#### order_integrity_alert_outbox.status (20260721170000:210)

Only `pending` is ever written. `sent`, `failed`, `cancelled` are unreachable
(F-DBM-06-006). Alert types written: `opened` (critical after two consecutive
detections, warning after 15 minutes), `recovery` (when a previously alerted
incident resolves this run); `escalated` only from 20261016120000.

#### Derived health states (not stored)

- `lazywait_sync_health_summary().overall_state` (20260721150000:236-259):
  `configuration_error` > `failing` > `degraded` > `idle` > `healthy`, first
  match wins. Rules as in the header :37-63; executed transitions in the
  schema-state note.
- `order_integrity_health_summary().overall_state` (20260721170000:773-784,
  effective 20260810113000): `configuration_error` (latest decisive run
  failed, including scan-stage failures despite the name) > `failing` >
  `degraded` > `healthy`.

<!-- source: notes/state-machines/DBM-09.md -->

### State machines: DBM-09

#### Scheduled-job health classification (derived state, not a lifecycle)

From `supabase/migrations/20260723140000_operations_automation_cron_health.sql:207-225`,
evaluated in order for each allowlisted job on every snapshot. No stored
state, no lock; recomputed from `cron.job` and `cron.job_run_details`.

| Order | Condition                                                              | State    |
| ----- | ---------------------------------------------------------------------- | -------- |
| 1     | no `cron.job` row, or `active` false                                   | failing  |
| 2     | latest completed run is not `succeeded` and ended within `stale_after` | failing  |
| 3     | no completed `succeeded` run at all                                    | degraded |
| 4     | latest success older than `stale_after`                                | failing  |
| 5     | schedule differs from the expected schedule                            | degraded |
| 6     | otherwise                                                              | healthy  |

`stale_after`: 6 minutes for the three critical jobs, 15 minutes for
`operations-alerts-evaluator`, 130 minutes for `operations-digest-generator`.
Rollups: `database_jobs` state uses critical jobs only; `automation_state`
uses the two automation jobs only and yields a warning attention item.

Scenarios executed on `audit_dbm_09_2`: no runs gives `degraded` for all five;
fresh successes give `healthy`; evaluator success 20 minutes old gives
evaluator `failing`, `database_jobs` still `healthy`, attention
`OPERATIONS_AUTOMATION_JOBS_FAILING` (warning), per-job alert `stale_success`
at warning.

Gap: the input is pg_cron's status only. An engine run that fails inside and
returns normally is `succeeded` to pg_cron, so it never reaches rows 2 or 4
(F-DBM-09-001). Rows 1 for the evaluator itself are never observed by an
alert, because only the evaluator derives alerts (F-DBM-09-002).

#### Activation (one-shot, `20260723120000`)

Settings flags `alert_evaluation_enabled` and `digest_generation_enabled`:
false to true, made once by the migration (owner-applied), afterwards changed
only through `operations_alert_settings_update` (staff/admin gate defined in
20260723090000 and 20260903120000, not in this package). `baseline_completed_at`
null with no evaluator history is allowed; the first enabled evaluator run sets
it.

<!-- source: notes/state-machines/DBM-10.md -->

### State machines: DBM-10

#### Order refund state (`orders.refund_state`)

Defined by 20260724120000_order_confirmation_state_machine.sql. The guard
(`enforce_refund_state_transition`, :573-596) is the effective one; it fires
only on `UPDATE OF refund_state` (:598-601), so a BEFORE trigger that sets the
column without it being in the SET list is not checked (the enrolment trigger
is the only such writer, and it only does `none -> pending`).

| From       | To         | Allowed by guard | Who makes it (in this file)                                                                                                                |
| ---------- | ---------- | ---------------- | ------------------------------------------------------------------------------------------------------------------------------------------ |
| none       | pending    | yes              | `set_order_refund_enrollment` BEFORE trigger when `order_refund_due` is true (:500-506); later also cancelled paid orders (20261018120000) |
| pending    | processing | yes              | `claim_order_refund` (:675-676), service role                                                                                              |
| pending    | failed     | yes              | nothing in this file                                                                                                                       |
| processing | refunded   | yes              | `finalize_order_refund` succeeded (:723-730); stamps `refund_completed_at`                                                                 |
| processing | failed     | yes              | `finalize_order_refund` failed                                                                                                             |
| processing | pending    | yes              | `finalize_order_refund` release                                                                                                            |
| failed     | processing | yes              | `claim_order_refund` when the ledger row was reset by hand                                                                                 |
| failed     | pending    | yes              | nothing; and it opens no ledger row (F-DBM-10-002), so it is a dead end                                                                    |
| refunded   | anything   | no               | terminal                                                                                                                                   |

No lock is taken on `orders` by the finalize path beyond the UPDATE's row
lock; the ledger row is fenced by `claim_token`. In this file a `processing`
row whose worker died has no exit (no lease expiry); the effective claim and
the R18 `REFUND_STUCK` watchdog are in 20261016120000 (other package).

#### Refund ledger status (`order_refunds.status`)

pending -> processing (claim, `for update skip locked`, :647-673);
processing -> succeeded | failed | pending (finalize, fenced on
`status = 'processing' and claim_token = p_claim_token`, :716). No path from
failed in code; a manual edit is the only retry.

#### Customer resend of a POS send (`request_customer_pos_resend`, superseded)

Eligible only when: refund_state none; channel active; online orders paid; no
`lazywait_ref`; not `synced`; not `confirmation_required`; no
`pos_create_attempted_at`; state in failed/dead_letter/blocked; not an
automatic retry still queued; `pos_customer_retry_count < 3`. On success:
state -> `pending`, counter + 1, deadline extended by 5 minutes, blocked
reason cleared. Lock: `select … for update` on the order. Effective rule is in
20260813143000 / 20261012120000 (manual-only, NULL-safe owner, refuses
cancelled).

#### Customer-visible order state (`customer_order_state`, superseded)

Precedence in this file: refund states; online unpaid -> payment_pending; no
POS channel -> accepted_no_pos_channel(_unpaid); synced with usable ref ->
confirmed_by_branch; confirmation_required / synced / ref / marker ->
verifying_with_branch; pending/syncing/awaiting_payment or queued retry ->
sending_to_branch; retries left -> (unpaid_)branch_failed_retry_available;
else final failure. The marker arm before the in-flight arm is F-DBM-10-004;
20260828090000 reorders it.

<!-- source: notes/state-machines/DBM-12.md -->

### State machines: DBM-12

#### Order status (`admin_set_order_status`, 20260810100000:58-66; unchanged in the effective 20260918120000)

Caller: `is_admin()` (role admin **and** AAL2), checked before the row is read.
The order row is locked `for update` first. A same-state call returns without
effect.

| From             | Allowed to                             |
| ---------------- | -------------------------------------- |
| received         | preparing, cancelled                   |
| preparing        | ready, cancelled                       |
| ready            | out_for_delivery, delivered, cancelled |
| out_for_delivery | delivered, cancelled                   |
| delivered        | none (terminal)                        |
| cancelled        | none (terminal)                        |

- The ladder does not depend on `order_type`. A pickup order can reach
  `out_for_delivery`, and a delivery order can skip it (F-DBM-12-003).
- Cancellation side effects in this definition: earn reversal clamped at the
  balance, a full redemption refund, and one coupon usage returned.
- This RPC writes no POS sync state. A cancelled order's POS ticket is handled
  elsewhere (20261012120000, 20261015120000; not in this package).

#### Health card states (order_flow, 20260807150000:773-781)

`idle` when no branch is active, or fewer than 3 positive samples exist.
`idle` when the baseline is below 1, an arm that can never be reached.
`failing` when the current window is 0. `degraded` when the current window is
below 0.4 × the baseline. `healthy` otherwise. `unavailable` on any error. In
the alert mapping, failing gives `flow_stopped` (critical), degraded gives
`flow_below_baseline` (warning) and unavailable gives `unavailable` (warning);
idle and healthy give nothing.

#### Order Integrity card (20260810113000:128-140)

`configuration_error` when the latest decisive watchdog run failed. `failing`
when the cron is inactive, no success has ever been recorded, the last success
is more than 6 minutes old, a critical incident is open, or a stranded order
exists. `degraded` when a warning is open or the last success is more than 4
minutes old. `healthy` otherwise. A stranded order is any order not cancelled
whose POS sync is `blocked` or `dead_letter` for a reason other than
`delivery_schema_unconfirmed`. That set includes delivered orders, which have
no exit (F-DBM-12-002).

<!-- source: notes/state-machines/DBM-13.md -->

### State machines: DBM-13

#### Account deletion: the exit from `manual_review`

Defined by 20260810120000_account_deletion_manual_review_resolution.sql
(effective, only definition). States come from the table CHECK on
`account_deletion_requests.status`: queued, waiting_for_active_order,
waiting_for_financial_process, processing, completed, retry_scheduled,
manual_review, failed.

| From          | To               | Who                                                                  | Condition                                                                                                   | Lock                                              |
| ------------- | ---------------- | -------------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------- | ------------------------------------------------- |
| manual_review | queued           | admin at aal2, `resolve_account_deletion_request(id, 'retry', note)` | `user_id` not null and `identity_verified_at` not null; resets attempt_count, failure fields, reason, lease | `select … for update` on the request row (:67-70) |
| manual_review | failed           | admin at aal2, `resolve_account_deletion_request(id, 'fail', note)`  | none; failure_code `manual_review_resolved_failed`, lease cleared, `manual_review_reason` kept              | same                                              |
| any other     | (refused, 22023) |                                                                      |                                                                                                             |                                                   |

Every successful call inserts one `account_deletion_resolution_audit` row. The
retry hands the request back to `claim_due_account_deletions`, whose claim
predicate includes `queued`. `failed` is terminal for that request; a new
request needs fresh identity verification.

#### POS sync, manual-only resend (`orders.lazywait_sync_state`)

Defined by 20260813143000_manual_only_pos_resend.sql. The resend RPC and both
claims are superseded by 20261012120000, which adds "never a cancelled order"
to all three; the triggers and eligibility function here are effective.

| From                                                   | To               | Who                                                         | Condition                                                                                                                                                                                                                                                       |
| ------------------------------------------------------ | ---------------- | ----------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| pending                                                | syncing          | worker (service role), `claim_lazywait_sync_batch` / `_one` | due (`sync_next_attempt_at` null or past), before `pos_sync_deadline_at`; `for update skip locked`; clears the may-have-sent marker. Effective version also requires status <> cancelled                                                                        |
| (worker classification) → failed, dead_letter, blocked |                  | worker                                                      | BEFORE trigger `aa_normalize_known_pos_failure_for_manual_resend` clears `sync_next_attempt_at`; on a fresh transition with `sync_last_error` set it also clears the marker                                                                                     |
| failed                                                 | dead_letter      | BEFORE trigger `enforce_customer_manual_resend_limit`       | retry count at the limit, no ref, no marker, confirmation channel active                                                                                                                                                                                        |
| failed, dead_letter, blocked                           | pending          | customer, `request_customer_pos_resend`                     | eligibility `eligible`: no refund in progress, channel active, paid if online, no ref, not confirmation_required, no marker, under the limit. Row locked `for update`. Effective version refuses a cancelled order and is NULL-safe on ownership (F-DBM-13-002) |
| confirmation_required                                  | (none from here) |                                                             | never resendable: Lazywait create has no idempotency key                                                                                                                                                                                                        |

Exits: `dead_letter` and an exhausted `failed` have no customer exit here;
staff paths are outside this file. A failed row no longer has an automatic
exit, which is the purpose of the file.

Notification side: a `pos_sync`/`pos_retrying` row inserted into
`notification_log` while the order is failed/dead_letter/blocked with no
schedule is rewritten to `pos_failed` (BEFORE INSERT trigger).

#### Branch item availability (`branch_product_availability`)

Defined by 20260820110000_branch_availability_snooze.sql. No row means
available.

| From                  | To                                                  | Event written                                                                | Who                                                     |
| --------------------- | --------------------------------------------------- | ---------------------------------------------------------------------------- | ------------------------------------------------------- |
| (no row) or available | closed (is_available false, optional snoozed_until) | `closed`                                                                     | admin by upsert; later the snooze RPCs (20260820110500) |
| closed                | closed with a different timer                       | `closed`                                                                     | snooze RPCs                                             |
| closed                | available                                           | `opened_manual` (auth.uid set) or `opened_auto` (auth.uid null, the sweeper) | operators, sweeper                                      |
| closed                | (row deleted)                                       | none (F-DBM-13-003)                                                          | admin by DELETE; cascades from branch or product        |

The BEFORE normalizer clears `snoozed_until` and `reason_code` whenever the
row is available, so an available row never carries a timer.

<!-- source: notes/state-machines/DBM-14.md -->

### State machines: DBM-14

Drawn from the code of the eight files, with the effective sweeper
(`20260923120000`) checked for the same rules. Effective definitions of every
RPC below are the ones in this package (no later redefinition).

#### Item, option and branch-delivery closure (one shape, three tables)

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

| From             | To                | Who                                                                                   | Path                                                                            |
| ---------------- | ----------------- | ------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------- |
| OPEN             | TIMED             | admin or own-branch operator (items, options); admin or call centre (delivery, areas) | `set_*_snooze`, `set_branch_delivery_pause`, `set_delivery_area_disabled`       |
| OPEN             | UNTIMED           | admin only                                                                            | direct table write under `*_admin_write` RLS, or `branchPatchToDb` for delivery |
| TIMED            | TIMED (new timer) | same as OPEN to TIMED                                                                 | same RPC; audit action `closed` / `delivery_paused` again                       |
| TIMED or EXPIRED | OPEN              | same roles                                                                            | `clear_*` RPC                                                                   |
| EXPIRED          | OPEN              | sweeper (service_role via pg_cron)                                                    | `branch_availability_sweep()`                                                   |
| UNTIMED          | TIMED             | **operator or call centre**                                                           | `set_*` RPC upserts over the untimed row (F-DBM-14-001)                         |
| UNTIMED          | OPEN              | **operator or call centre**                                                           | `clear_*` RPC (F-DBM-14-001)                                                    |
| any              | any               | admin                                                                                 | direct write                                                                    |

No state lacks an exit. Every transition is a single-row UPDATE or upsert, so
the row lock serialises a cashier against the sweeper: the sweeper's
`snoozed_until <= now()` predicate is re-evaluated after the lock under READ
COMMITTED, so a re-snooze racing the sweep is not reopened.

Audit: every transition writes one event row from the AFTER trigger. Source is
`manual` when `auth.uid()` is non-null and `automatic` otherwise, so a
service-role or SQL write is recorded as the timer (F-DBM-14-005).

#### Sweeper run (`branch_availability_runs.status`)

`running` (inserted first) then exactly one of: `failed` with
`overlap_skipped` (advisory lock busy), `success`, or `failed` with a SQLSTATE
(inner block raised; all reopen updates of that run roll back together). The
function returns normally in every case, so pg_cron records success; only the
ledger shows failure, which is what the 20260820160000 health card reads.

<!-- source: notes/state-machines/DBM-16.md -->

### State machines: DBM-16

`branch_availability` card state (`operations_health_snapshot_internal`,
`20260820160000:880-893`), evaluated fresh on every call, no stored state:

| Condition, first match wins                                                                 | State       | Alert (`:1414-1434`)         |
| ------------------------------------------------------------------------------------------- | ----------- | ---------------------------- |
| the card's begin/exception block raised                                                     | unavailable | `unavailable`, warning       |
| worst overdue restore, floored minutes, > 30                                                | failing     | `restores_stalled`, critical |
| any restore more than 5 minutes past due                                                    | degraded    | `restores_overdue`, warning  |
| newest ledger row (by id) has status `failed` (any error code, including `overlap_skipped`) | degraded    | `sweep_failing`, warning     |
| no ledger row, and no timed product/option closure, no paused branch, no disabled area      | idle        | none                         |
| otherwise                                                                                   | healthy     | none                         |

All alertable states share fingerprint `branch_availability:health`, so moving
between them escalates or downgrades one alert. The card is excluded from the
platform rollup (`:1156-1162`). No transition writes anything; the function is
`stable`.

<!-- source: notes/state-machines/DBM-18.md -->

### State machines: DBM-18

These files create orders; they change no state machine's transitions.

- **Order status.** Every order written by these definitions starts at
  `received` (20260824130000:316 and :663; 20260826050000:317;
  20260826070000:379). No transition is made here.
- **Payment status.** The cash path forces `payment_status = 'pending'` and
  `payment_method` to the resolved `online` or `cash` (20260824130000:317).
  The snapshot path takes `p_payment_status` from its service-role caller,
  cast to `public.payment_status`, and sets `paid_at = now()` only when it is
  `paid` (20260824130000:666-668). The callers pass `paid`.
- **Loyalty ledger.** Created rows: `redeem` and, in these superseded bodies,
  `earn` at creation (later deferred to `earn_pending` until delivery by
  20260918120000 and 20260921120000). The snapshot path can leave an order
  claiming a redemption with no `redeem` row (F-DBM-18-001); the cancellation
  transition in `admin_set_order_status` then refunds it.
- **Locks.** `place_order` locks the customer's profile row (`for update`,
  20260824130000:110) before reading the balance, so two cash orders
  serialise. `insert_order_from_snapshot` locks it only when writing
  (:707). There is no lock or reservation spanning the time between a card
  charge being opened and the snapshot order being written.

<!-- source: notes/state-machines/DBM-19.md -->

### State machines: DBM-19

- **Payment status at order creation (comp).** `place_order` now writes one of
  two values: `paid` with `paid_at = now()` for a comped customer, `pending`
  with `paid_at` null for everyone else (20260826100000:404, :411). A comped
  order therefore enters the payment state machine already settled, with no
  `payment_records` row and no provider. Downstream consequences checked:
  `set_lazywait_initial_sync` sends it to the POS (`lazywait_sync_state`
  `pending` measured on the clone); `order_refund_due`
  (20260724120000) requires `total > 0`, and the cancellation enrolment added
  by 20261018120000:211 requires `total > 0` and a `paid` `payment_records`
  row, so cancelling a comped order enrols no refund.
- **Snapshot path.** `insert_order_from_snapshot` takes `payment_status` from
  its service-role caller (20260826100000:811) and copies `is_comped` and
  `comp_discount_amount` from the snapshot (:823-824); it does not re-read
  `comp_members`.
- **Comp membership.** States: absent, active, inactive. Transitions only
  through `admin_set_comp_member` (admin, AAL2): absent/inactive → active,
  active → inactive; a no-op raises (20260826090000:179-185). Every transition
  writes one `comp_member_audit` row in the same transaction. The superseded
  3-argument version takes no lock, so two concurrent activations can both
  pass the `v_was` check (F-DBM-19-006); the effective 4-argument version
  (20260827100000) fails the second caller on `comp_members_profile_uidx`
  instead, measured on the clone (one audit row).
- **Catalog option state.** `modifiers.is_active` is set from the add-on's
  `active` flag on every import and set false when the add-on leaves the
  group (20260826080000:189, :208-213); links are created per item reference
  and removed when no item references the group (:218-225, :246-261). Group
  rows are never deactivated or deleted. Lazywait's group-level `active` and
  `show_online` and the add-on's `show_online` are never read (F-DBM-19-002).

<!-- source: notes/state-machines/DBM-20.md -->

### State machines: DBM-20

#### POS sync state (`orders.lazywait_sync_state`), as these files define it

| From                                          | To                                         | Where                                                                                                                                        | Who                   | Lock                 |
| --------------------------------------------- | ------------------------------------------ | -------------------------------------------------------------------------------------------------------------------------------------------- | --------------------- | -------------------- |
| (insert)                                      | `awaiting_payment`                         | `set_lazywait_initial_sync`, 20260827120000:56-59: online and not paid, any order type                                                       | BEFORE INSERT trigger | row being inserted   |
| (insert)                                      | `pending` (`sync_next_attempt_at = now()`) | 20260827120000:60-64: cash, or already paid, pickup **and delivery** since this file                                                         | BEFORE INSERT trigger | row being inserted   |
| `awaiting_payment`                            | `pending`                                  | `confirm_order_payment`, 20260827120000:250-253 (superseded by 20261003120000)                                                               | service_role          | `for update` at :222 |
| `failed`, `blocked`, `dead_letter`, `skipped` | `pending`                                  | `requeue_lazywait_order`, 20260827120000:179-187 (superseded by 20261015120000), only when `lazywait_requeue_eligibility` answers `requeued` | admin at AAL2         | `for update` at :156 |

`blocked` with `sync_blocked_reason = 'delivery_schema_unconfirmed'` has no
exit by design. Eligibility refuses it by name (20260827120000:123), and the
watchdog excludes it from R1 (20260827130000:166). The reason can no longer be
produced: the trigger no longer sets it. The four historical rows named in
20260827130000:30 are the whole population.

The cancelled-order gap in both transitions above is F-DBM-20-005.

#### Checkout session (`checkout_sessions.status`), zero-total path

| From                                  | To                          | Where                                                     |
| ------------------------------------- | --------------------------- | --------------------------------------------------------- |
| `pending_payment` (past `expires_at`) | `expired`                   | 20260826110000:74-76, the caller's own sessions only      |
| (insert)                              | `pending_payment`           | 20260826110000:109-121                                    |
| `pending_payment`                     | `consumed`, with `order_id` | 20260826110000:176-179, same transaction, total 0 or less |
| `pending_payment` (loser of a race)   | deleted                     | 20260826110000:172                                        |

A session with `order_id` set is returned as-is to any retry with its key
(:93). The concurrent path was exercised locally (F-DBM-20-010).

#### Comp membership

| From                | To                                                         | Where                                                                                                                                                                                   | Who                          |
| ------------------- | ---------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------- |
| none                | pending row (`phone_e164`, `profile_id` null) or bound row | `admin_set_comp_member`, 20260827100000:380-383                                                                                                                                         | admin at AAL2                |
| pending             | bound (`profile_id` set)                                   | `claim_comp_membership`, :172-175, from `handle_new_user` (only if already confirmed), `on_auth_user_phone_confirmed` (null to not-null only), and `mark_phone_verified` (service_role) | Auth trigger or service_role |
| active and inactive | toggled                                                    | :387-394, refuses a no-op (:372-378), writes audit (:397-399)                                                                                                                           | admin at AAL2                |
| any                 | deleted                                                    | `anonymize_account_data`, 20260827110000:88 and :104-106                                                                                                                                | service_role                 |

There is no transition that unbinds a row when the account's phone changes
(F-DBM-20-007).

<!-- source: notes/state-machines/DBM-21.md -->

### State machines: DBM-21

#### Customer order state (derived, not stored)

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

#### OTP send reservation

`otp_send_reservations` row lifecycle (20260831130000):

- created by `otp_reserve_send` (login path) or `otp_begin_send` (verification path), under the per-phone advisory lock, after cooldown/hour/day checks;
- deleted by `otp_release_send` (login path only, after a failed delivery). The verification path never releases;
- deleted by the per-phone purge inside either function when older than 2 days, and since 20260911120000 by the daily `purge_expired_otp_records` sweep.

No row is updated. No state has no exit. The concurrency claim was measured: a
second caller for the same number blocks on the lock and then sees the first
caller's committed reservation.

#### Watchdog incident (unchanged by this file)

R12/R13 feed the existing incident machine: open → (re-detected) open/acknowledged
→ resolved after two consecutive clean scans. A suppressed incident reopens on
re-detection once suppression expires. F-DBM-21-004 records an input (a cash order
delivered while `blocked` or `dead_letter`) that keeps an incident open with no
automatic exit.

<!-- source: notes/state-machines/DBM-22.md -->

### State machines: DBM-22

#### Operations alert outbox, email channel (20260903120000, effective)

States allowed for `channel = 'email'` by `operations_alert_outbox_v2_dispatch`
(20260903120000:170-175): `pending`, `processing`, `sent`, `failed`,
`cancelled`, `blocked`. Every transition below is made by a SECURITY DEFINER
function executable by `service_role` only.

| From                         | To           | Made by                                                            | Guard                                                              |
| ---------------------------- | ------------ | ------------------------------------------------------------------ | ------------------------------------------------------------------ |
| (insert)                     | `pending`    | `operations_alerts_outbox_for_event`, `operations_digest_generate` | flag on, language match, severity floor (events)                   |
| `pending`                    | `processing` | `claim_operations_alert_emails`                                    | `attempt_count < cap`; `for update skip locked`; attempt +1        |
| `failed`                     | `processing` | `claim_operations_alert_emails`                                    | `attempt_count < cap`                                              |
| `processing` (lease expired) | `processing` | `claim_operations_alert_emails`                                    | `claimed_at` older than lease and `attempt_count < cap`; new token |
| `processing`                 | `sent`       | `finalize_operations_alert_email`                                  | token matches                                                      |
| `processing`                 | `failed`     | `finalize_operations_alert_email`                                  | token matches                                                      |
| `processing`                 | `pending`    | `release_operations_alert_email`                                   | token matches; attempt NOT given back                              |

States with no exit: `sent` (terminal, intended); `failed` at the cap (terminal,
intended, but nothing marks it as exhausted); `pending` at the cap and
`processing` at the cap with an expired lease (unintended, never claimed again,
and still counted by the driver: F-DBM-22-002); `cancelled` and `blocked`
(nothing in these files writes them for email).

Driver condition (20260903130000:174-180) counts only `pending` and
`processing`, so a queue holding only `failed` rows under the cap is never
driven (F-DBM-22-001).

#### Loyalty channel gate (20260907120000, superseded but carried forward)

Not a state machine; recorded here because it changes which loyalty transitions
an order can make. With `loyalty_pickup_only` true, a delivery order makes no
`redeem` and no earn transition; a pickup order makes both. With it false, both
channels make both. Measured in worked orders 1-3 (results/findings/DBM-22.md).

<!-- source: notes/state-machines/DBM-23.md -->

### State machines: DBM-23

#### Loyalty expiry schedule (`app_settings.loyalty_expiry_next_run_on`)

Drawn from supabase/migrations/20260909120000_loyalty_expiry.sql:182-217 (trigger)
and 220-297 (driver). Who may move it: an administrator, by updating
`app_settings` (RLS `app_settings_admin_update`, `is_admin()`); the cron job
`loyalty-expiry` (runs as the job owner); `service_role`.

| State                                   | Meaning                                       | Transitions                                                                                                                                                                                                     |
| --------------------------------------- | --------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| Disabled (`enabled = false`, date null) | No schedule                                   | Admin sets `enabled = true` → Scheduled (trigger computes the next anchor date strictly after the UTC `current_date`). Any other update keeps it disabled and forces the date to null.                          |
| Scheduled (date in the future)          | Waiting                                       | Admin changes anchor month/day/period, or writes the date directly → Scheduled with a recomputed date (a supplied value is discarded). Admin disables → Disabled. Tick before the date → no change ("not due"). |
| Due (`current_date >= date`)            | A reset is owed (on the day, or a missed day) | Tick → expires every positive balance (one `expire` row each, balance 0) and advances the date in the same transaction → Scheduled. Admin changes anchor or disables first → the owed reset is skipped.         |
| Enabled with null date                  | Should not occur (trigger fills it)           | Tick → schedules and stops ("scheduled"), never expires.                                                                                                                                                        |

No state lacks an exit. Ticks serialise on `select ... from app_settings for update`
(line 238); a second tick on the same day sees "not due" (measured). Points held
on open orders at the moment of a reset are outside this machine (F-DBM-23-007).
Dates are UTC dates (F-DBM-23-004).

#### Loyalty ledger row types after this package

`earn`, `redeem`, `adjustment`, `expire` (20260909120000:81); later
`earn_pending` (20260918120000:62). `expire` rows carry `order_id` null,
`created_by` null, `points` = minus the balance, `balance_after` 0.

<!-- source: notes/state-machines/DBM-24.md -->

### State machines: DBM-24

#### Operations alert email row (outbox, `channel = 'email'`), as read by the pairing predicate

States (from 20260903120000): `pending`, `processing`, `sent`, `failed`,
`cancelled`, `blocked`. This package writes only `pending` (insert at
20260913120000:204-215, attempt_count 0). It reads the states to decide whether a
`recovered` event may write an email row:

| Opening row state                             | Pairs a recovery? (this file) | Can it actually still be delivered?           |
| --------------------------------------------- | ----------------------------- | --------------------------------------------- |
| `sent`                                        | yes                           | already delivered                             |
| `pending`, attempt_count < 5                  | yes                           | yes                                           |
| `processing`, attempt_count < 5               | yes                           | yes (lease expiry reclaims)                   |
| `failed`, attempt_count < 5                   | yes                           | only if the driver runs (F-DBM-22-001)        |
| `failed`, attempt_count >= 5                  | no                            | no                                            |
| `pending` or `processing`, attempt_count >= 5 | **yes**                       | **no** (F-DBM-22-002; measured, F-DBM-24-003) |
| `cancelled`, `blocked`                        | no                            | no                                            |

#### OTP challenge retention (20260911120000)

A challenge row, once `expires_at` is more than 24 hours in the past, is deleted
by the daily 00:40 UTC job whether or not it was consumed. A reservation row is
deleted 2 days after `created_at`. No state transition in either table is
otherwise changed by this package.

#### Loyalty earn (20260910120000, superseded)

This file's `place_order` writes `earn` (spendable) at creation; the effective
chain writes `earn_pending` and promotes on delivery (20260918120000). The
campaign multiplier changes only the amount, not the states.

<!-- source: notes/state-machines/DBM-25.md -->

### State machines: DBM-25

#### Branch delivery request (`branch_delivery_requests.status`)

Drawn from supabase/migrations/20260916120000_branch_delivery_requests.sql:41-66
(table), 117-199 (request), 204-240 (cancel), 251-346 (resolve). No client role
can write the table (no write policy, no write grant); every transition goes
through one of the three SECURITY DEFINER RPCs or the service role.

| State     | Meaning                                                           | Transitions                                                                                                                                                                                                                                                                                                                    |
| --------- | ----------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| (none)    | No open request for the branch                                    | Branch operator of that branch, or admin, calls request → pending. Refused if delivery is already closed, if a pending row exists (unique partial index, `23505`), or on bad bounds.                                                                                                                                           |
| pending   | Waiting for the call centre; `expires_at = requested_at + 60 min` | Call centre or admin resolve(accept) → accepted (pause applied through `set_branch_delivery_pause`). Resolve(decline) → declined. Branch operator or admin cancel → cancelled. Resolve after `expires_at` → expired (returned, not raised). The same branch filing again after `expires_at` → expired, then a new pending row. |
| accepted  | Pause applied; `applied_minutes` set                              | Terminal.                                                                                                                                                                                                                                                                                                                      |
| declined  | Refused by the call centre                                        | Terminal.                                                                                                                                                                                                                                                                                                                      |
| cancelled | Withdrawn by the branch                                           | Terminal.                                                                                                                                                                                                                                                                                                                      |
| expired   | Timed out                                                         | Terminal.                                                                                                                                                                                                                                                                                                                      |

Every non-terminal transition takes `for update` on the row (cancel 221,
resolve 285); two call-centre operators answering at once serialise and the
second gets `22023`. A pending row past `expires_at` is not retired until
someone touches it (no sweeper, by design, header 23-29); clients receive
`expires_at` and must treat it as dead (src/lib/opsApi.ts:494, 507).

The accept transition does not re-check the branch's delivery state and
overwrites an untimed or longer closure (F-DBM-25-001).

#### Branch delivery pause (`branches.delivery_temporarily_closed`, `delivery_closed_until`)

Only the edge this package adds: resolve(accept) moves the branch to
"closed, timed, until now + minutes" from any prior state, including
"closed, untimed" (admin toggle) and "closed, timed, later". The sweeper
(effective body in 20260923120000) then resumes it when the timer passes.

<!-- source: notes/state-machines/DBM-26.md -->

### State machines: DBM-26

#### Order status, as `public.admin_set_order_status` (20260918120000:601-798, effective)

Who: AAL2 administrators only (`is_admin()`, line 618). The order row is
locked `for update` (625-628) before any decision. An unchanged status returns
without effect (636-638).

| From             | Allowed to                             |
| ---------------- | -------------------------------------- |
| received         | preparing, cancelled                   |
| preparing        | ready, cancelled                       |
| ready            | out_for_delivery, delivered, cancelled |
| out_for_delivery | delivered, cancelled                   |
| delivered        | none (terminal)                        |
| cancelled        | none (terminal)                        |

The table is not order-type aware: a pickup order may go to
`out_for_delivery`. It matches `src/context/AppContext.tsx:256-263`
(`ORDER_STATUS_TRANSITIONS`). No other writer of `orders.status` was found
except the rolled-back fixture in 20261018120000:351; the POS webhook writes
`lazywait_status` only.

#### Loyalty earn per order (since 20260918120000)

| State                                 | Entered by                                                                                            | Left by                                                                                                             |
| ------------------------------------- | ----------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------- |
| none                                  | order earns 0 (comped, delivery while pickup-only, loyalty off, nothing eligible)                     | never                                                                                                               |
| pending (`earn_pending` row)          | `place_order` (effective 20260924120000) or `insert_order_from_snapshot` (20260921120000) at creation | `delivered` transition with payment_method not 'online' or payment_status 'paid', and no `earn` row yet -> credited |
| credited (`earn` row, balance moved)  | promotion above                                                                                       | none: `delivered` is terminal                                                                                       |
| forfeited (pending row left in place) | `cancelled` before delivery; or `delivered` while an online order is unpaid                           | none                                                                                                                |

Exits missing: a pending row whose order is never marked delivered stays
pending for ever (F-DBM-26-001). Forfeited rows are not marked; the ledger
cannot distinguish "still pending" from "forfeited" without joining the order.

Redemption: debited at creation (`redeem` row); restored in full on
`cancelled` (adjustment +N), after any earn reversal, under the profile row
lock (670-674).

<!-- source: notes/state-machines/DBM-27.md -->

### State machines: DBM-27

#### Snapshot-path loyalty ledger for one order (`loyalty_transactions.type` by order)

Drawn from supabase/migrations/20260921120000_loyalty_earn_snapshot_path.sql:195-222
(creation) and the effective `admin_set_order_status`
(20260918120000, body lines 57-192).

| State                       | Entered by                                                          | Exits                                                                                                                                                                                                                            |
| --------------------------- | ------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| no rows                     | order inserted with loyalty off, comped, or earned 0 and redeemed 0 | none from this order (cancel refunds `orders.loyalty_points_redeemed` if > 0, see F-DBM-27-001)                                                                                                                                  |
| `redeem` (+ `earn_pending`) | creation, when the clamped redemption is > 0                        | cancel → `adjustment +redeemed`; delivered → `earn` if paid or not online                                                                                                                                                        |
| `earn_pending` only         | creation, earned > 0                                                | delivered (admin, `payment_method is distinct from 'online' or payment_status = 'paid'`) → `earn` added, balance credited once (guarded by "no `earn` row yet"); cancel → nothing (pending is not reversed, stays as a dead row) |
| `earn`                      | delivery promotion                                                  | terminal for the order (delivered and cancelled are terminal in `admin_set_order_status`)                                                                                                                                        |

Gap: the clamp at :197 can reach 0 while `orders.loyalty_points_redeemed`
keeps the snapshot value (:158, :212 only runs when > 0). Cancel then moves
`no rows` → `adjustment +N` with no `redeem` row to undo (F-DBM-27-001).
Transitions are made under `for update` on the order (admin) and on the
profile row (both), so two admins cannot double-apply.

#### Per-branch price tier availability (`branch_variant_availability`)

Drawn from supabase/migrations/20260923120000_branch_variant_availability.sql.

| State                                                                           | Entered by              | Exits                                                                                                                                                                                                       |
| ------------------------------------------------------------------------------- | ----------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| no row (available)                                                              | default; admin DELETE   | `set_variant_snooze` (admin or own-branch operator, active tier, 1..1440 min) → closed timed; admin direct INSERT → closed (timed or untimed)                                                               |
| closed, timed (`is_available false`, `snoozed_until` set)                       | snooze RPC, admin write | `clear_variant_snooze` → available row; sweeper after `snoozed_until <= now()` → available row (`opened_auto`); snooze again → re-windowed (`closed` event); admin DELETE → no row (no event, F-DBM-27-006) |
| closed, untimed (`snoozed_until` null)                                          | admin direct write only | `clear_variant_snooze`, admin write; the sweeper never reopens it                                                                                                                                           |
| available row (`is_available true`, snooze and reason nulled by the normalizer) | clear RPC, sweeper      | snooze RPC → closed                                                                                                                                                                                         |

No state is without an exit for an admin. A row whose tier was deactivated can
still be cleared (clear does not require an active tier) and is reopened by the
sweeper. The snooze upsert is a single `insert ... on conflict do update`, so
two operators at once serialise on the primary key.

<!-- source: notes/state-machines/DBM-28.md -->

### State machines touched: DBM-28

The file makes no transition of an existing order. It creates orders only.

- **Order status.** `place_order` inserts at `status = 'received'` (:536). No
  other transition here.
- **Payment status at creation.** `pending` for every customer, `paid` (with
  `paid_at = now()`) for an active comp member (:544, :551). The payment method
  is `online` or `cash`, resolved from `app_settings` (:204-226).
- **Loyalty ledger at creation.** `redeem` (balance debited now) and
  `earn_pending` (not spendable; promoted on delivery by
  `admin_set_order_status`, defined elsewhere). Both written under the profile
  row lock taken at :193.
- **Coupon usage.** `usage_count` incremented once per order, refused at the
  limit, in the same transaction as the order.
- **Branch tier availability** (read only): a tier is closed when its row has
  `is_available = false` and `snoozed_until` is null or in the future; a lapsed
  timer is treated as open by both functions before the sweeper reopens it.

<!-- source: notes/state-machines/DBM-30.md -->

### State machines: DBM-30

#### `admin_push_outbox.status`

States: `pending`, `processing`, `sent`, `failed`, `skipped`
(`supabase/migrations/20260928120000_admin_push_closure_notifications.sql:122-123`).

| From                                  | To                            | Made by                                         | Condition                                       | Lock                                                                      |
| ------------------------------------- | ----------------------------- | ----------------------------------------------- | ----------------------------------------------- | ------------------------------------------------------------------------- |
| (none)                                | `pending`                     | enqueue triggers (definer)                      | closure event inserted, flag on, copy not NULL  | unique `(source_table, source_id)`, `on conflict do nothing`              |
| `pending`                             | `processing`                  | `claim_admin_push_notifications` (service_role) | `attempt_count < p_max_attempts`                | `for update skip locked`; writes token, `claimed_at`, `attempt_count + 1` |
| `processing` (lease older than 5 min) | `processing`                  | claim, new token                                | same budget check                               | same                                                                      |
| `processing`                          | `sent`                        | `finalize_admin_push_notification`              | token matches                                   | row update fenced by token only                                           |
| `processing`                          | `pending`                     | finalize with `failed`                          | token matches, `attempt_count < p_max_attempts` | same                                                                      |
| `processing`                          | `failed`                      | finalize with `failed`                          | token matches, budget spent                     | same                                                                      |
| `pending`, `processing`               | `skipped`                     | `invoke_admin_push_dispatch` expiry             | `created_at` older than 2 hours                 | none; token left in place                                                 |
| `skipped`                             | `sent` / `pending` / `failed` | finalize                                        | token still matches (no status fence)           | F-DBM-30-006                                                              |
| `sent`, `failed`, `skipped`           | deleted                       | driver prune                                    | older than 14 days                              | none                                                                      |

No state without an exit: a `processing` row whose third attempt died is not
reclaimable (budget spent) but is expired to `skipped` after two hours and then
pruned. Verified on the clone: three failed attempts end at `failed` with
`attempt_count = 3`, and a fourth claim returns nothing.

#### `admin_push_subscriptions` row lifecycle

Created or reassigned by `save_admin_push_subscription` (admin at AAL2, upsert
on `endpoint`); deleted by `delete_admin_push_subscription` (admin, own rows),
by profile deletion (cascade), or by the sender on 404/410 (`index.ts:377,389`,
another package). No transition on loss of the admin role (F-DBM-30-001).

<!-- source: notes/state-machines/DBM-35.md -->

### State machines: DBM-35

Transitions this file adds or guards (`orders.status = 'cancelled'`):

| Machine         | Transition                                                              | Before this file                   | After                                                                                  |
| --------------- | ----------------------------------------------------------------------- | ---------------------------------- | -------------------------------------------------------------------------------------- |
| POS sync        | `pending` -> `syncing` (claims)                                         | any status                         | never when cancelled; the row stays `pending`/`failed`                                 |
| POS sync        | `pending`/`failed` -> `dead_letter` (deadline sweep, unchanged)         | reached by cancelled orders rarely | the exit for every unclaimed cancelled order, with a `pos_failed` event (F-DBM-35-002) |
| POS sync        | `syncing` -> POST (worker)                                              | not guarded                        | still not guarded here; guarded by `20261015120000`                                    |
| POS sync        | `failed`/`dead_letter` -> `pending` (customer Resend)                   | owner check NULL-unsafe            | refused for cancelled; NULL-safe owner check                                           |
| Refund          | `none` -> `pending` (trigger, POS-failure rule)                         | any status                         | never when cancelled (later amended by `20261018120000`)                               |
| Payment attempt | none -> `initiated`, or reuse                                           | any unpaid online order            | refused for cancelled before reuse lookup                                              |
| Order creation  | -> `received` with `payment_method 'online'` via `place_customer_order` | allowed                            | refused (asked for or resolved)                                                        |

All guarded transitions run under the row lock taken by `select … for update`
(resend, attempt) or `for update skip locked` (claims).

<!-- source: notes/state-machines/DBM-37.md -->

### State machines: DBM-37

#### POS sync state (`orders.lazywait_sync_state`), transitions added or guarded

From `supabase/migrations/20261015120000_cancelled_order_followups.sql`.

| From                                                         | To                                                                                                                                                                                                                       | Made by                                                                   | Guard                                                                                                                                                                                                                                         | Lock                                   |
| ------------------------------------------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ | ------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | -------------------------------------- |
| `syncing`, no ref, no attempt marker, `status = 'cancelled'` | `blocked` / `sync_blocked_reason = 'order_cancelled'`, `sync_last_error = 'order_cancelled_before_send'`, `sync_next_attempt_at = null`, `sync_status = 'failed'`; one `skipped` log row; gate answers `order_cancelled` | `begin_lazywait_create_attempt` (service role, called by `lazywait-sync`) | after the ref check (ref present -> `already_synced` / `ref_present_unverified`), the `syncing` check (-> `invalid_state`), and the marker check (same token -> `ready_to_send`, other token -> `invalid_state`); before both deadline checks | `select … for update` on the order row |
| `syncing`, not cancelled                                     | unchanged state, marker + token stamped, `ready_to_send`                                                                                                                                                                 | same                                                                      | as before                                                                                                                                                                                                                                     | same                                   |
| any state, `status = 'cancelled'`                            | no change; P0001 `order_cancelled: …`                                                                                                                                                                                    | `requeue_lazywait_order` (authenticated, `is_admin()` first)              | after admin gate and row lock, before `lazywait_requeue_eligibility`                                                                                                                                                                          | `for update`                           |

Exits from `blocked` / `order_cancelled`: none automatic. The customer resend
(`request_customer_pos_resend`) refuses `status = 'cancelled'` before its
eligibility; the admin Retry refuses it; the reaper does not touch `blocked`;
the claims skip cancelled orders (since `20261012120000`). It is a terminal
parked state by design. `pos_confirmation_channel_active` still returns true
for it (only `delivery_schema_unconfirmed` is excluded), so `order_refund_due`
could in principle consider it, but only with retry count at the limit, which
a cancelled parked order does not reach through this path.

Residual window, not a defect of this file: a cancellation that commits after
the gate answered `ready_to_send` (marker stamped) is still sent; the gate is
the last database check before the POST.

#### Data-subject export

`export_my_data()` is read-only; it writes no state.

<!-- source: notes/state-machines/DBM-39.md -->

### State machines: DBM-39

#### Refund state (`orders.refund_state`), as of `20261018120000`

Transitions permitted by `enforce_refund_state_transition` (fires only on
`UPDATE OF refund_state`, so a trigger-made change is not checked by it):
none → pending; pending → processing | failed; processing → refunded | failed |
pending; failed → processing | pending. `refunded` is terminal.

Enrolment (none → pending), both made inside the BEFORE trigger
`set_order_refund_enrollment`, under the row lock the writing UPDATE holds:

| Case                            | Condition                                                                                                                                                      | Writer that can cause it                                                                                                                                                                          | Reason recorded by `open_order_refund_record` |
| ------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------------------- |
| POS failure (unchanged)         | `status <> 'cancelled'` and `order_refund_due(…)` (paid, total > 0, `refund_state` none, no ref, no attempt marker, dead_letter/blocked, retries at the limit) | POS sync functions (service role), customer resend path                                                                                                                                           | `pos_delivery_failed_after_customer_retries`  |
| Cancelled paid card order (new) | UPDATE; new row cancelled and paid; old row not both; `payment_method = 'online'`; `total > 0`; `refund_state` none; a `paid` payment record exists            | `admin_set_order_status` (the only function that sets `status = 'cancelled'`; `is_admin()`, AAL2), or `confirm_order_payment` (service role) confirming a capture onto an order already cancelled | `order_cancelled`                             |

Never enrolled: an order inserted cancelled; any later write to a cancelled
paid order (no backfill); a cash, unpaid, comped (total 0) or no-paid-record
order; an order whose `refund_state` is not `none` (an order already refunding
keeps its one refund and reason). Duplicate rows are excluded by
`refund_state`, `order_refunds_idem_uq` (idempotency key
`refund_<order id hex>`) and `order_refunds_one_active_uq` (one
pending/processing/succeeded row per order).

Exit from `failed` for a cancellation refund: only the worker's back-off on the
`order_refunds` row (`20261016120000`); neither enrolment branch re-enrols a
cancelled order whose `refund_state` is `failed`.

Concurrency: `admin_set_order_status` and `confirm_order_payment` both take
`select … for update` on the order row, so cancel and capture serialize; in
either order exactly one refund is opened (cases 1 and 10 of
`refund_cancelled_paid_orders_test.sql`).

<!-- source: notes/state-machines/DOC-09.md -->

### Lazywait sync state machine as the pilot runbook should describe it (DOC-09)

Derived from the code at the pinned commit, to contrast with
`docs/LAZYWAIT_PILOT.md` section 6. Not executed (database down).

| From                                          | Event                                                                           | To                                                                                | Source                                                                                             |
| --------------------------------------------- | ------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------- |
| (insert)                                      | cash or paid order                                                              | `pending`, deadline +10 min set once                                              | `set_lazywait_initial_sync` (`20260827120000`), `set_pos_sync_deadline` (`20260721120000:106-118`) |
| (insert)                                      | unpaid online order                                                             | `awaiting_payment`                                                                | `20260827120000...:55-62`                                                                          |
| `pending`                                     | claim (batch or one)                                                            | `syncing`, marker cleared                                                         | `20260813143000...:12-31`                                                                          |
| `syncing`                                     | gate answers `ready_to_send`, marker stamped                                    | `syncing` (marker set)                                                            | `begin_lazywait_create_attempt` (`20261015120000...:172-239`)                                      |
| `syncing`                                     | 2xx with usable ref                                                             | `synced`                                                                          | `lazywait-sync/index.ts:571-600`                                                                   |
| `syncing`                                     | 2xx without ref, 5xx, timeout, network error                                    | `confirmation_required` (never auto-retried)                                      | `lazywait.ts:323-347`; `index.ts:643-659`                                                          |
| `syncing`                                     | 429                                                                             | `failed` with next attempt, up to 5 attempts and the deadline, then `dead_letter` | `index.ts:603-639`; `lazywait.ts:363-373`                                                          |
| `syncing`                                     | 401, 403, other 4xx, build blocked                                              | `blocked` with reason                                                             | `lazywait.ts:349-351`; `index.ts:661-674`                                                          |
| `failed`, `blocked`, `dead_letter`            | any                                                                             | inert: `sync_next_attempt_at` forced null, not claimable                          | `20260813143000...:64-84`                                                                          |
| `pending` / `failed`                          | deadline passed (reaper d, runs only when enabled)                              | `dead_letter` + `pos_failed` notification                                         | `20260721120000...:633-651`                                                                        |
| `syncing` > 10 min, ref usable                | reaper                                                                          | `synced`                                                                          | `:497-517`                                                                                         |
| `syncing` > 10 min, marker set, no ref        | reaper                                                                          | `confirmation_required`                                                           | `:557-584`                                                                                         |
| `syncing` > 10 min, no marker                 | reaper                                                                          | `failed` or `dead_letter`                                                         | `:586-631`                                                                                         |
| `failed`, `blocked`, `dead_letter`, `skipped` | admin Retry inside the deadline, attempts < 5, no marker, no ref, not cancelled | `pending`                                                                         | `20261015120000...:253-306`; `20260827120000...:121-133`                                           |
| `confirmation_required`                       | admin Retry                                                                     | refused                                                                           | eligibility                                                                                        |

<!-- source: notes/state-machines/DOC-14.md -->

### State machines described by DOC-14 (`docs/PAYMENTS.md`)

Transitions as the document states them, with the code or migration that was read for each. Cross-package ends (order lifecycle, POS sync) are the concern of the order-lifecycle audit.

#### Payment attempt (`payment_records`, one open attempt per checkout session)

- opened by `begin_session_attempt` or `begin_payment_attempt` (`initiated`), invoice id stored after the Moyasar create.
- a declined or failed payment does not close it; only a closed invoice (`expired`, `canceled`) or the attempt's own expiry does (188-198; `moyasar.ts` `closedInvoiceOutcome`).
- confirmed only on `paid` or `captured` with the binding matching (150-156), then `finalize_checkout_session` (session flow) or `confirm_order_payment` (order flow).
- a second paying payment for one checkout becomes `failed` with `failure_code = 'duplicate_payment'` (1197-1216).
- a TEST-mode attempt that reaches confirmation becomes `failed` with `test_mode_attempt` unless the testing switch is on (374-379; `moyasarVerify.ts:341-351`).
- abandon (541-569): `cancellable` invoice, cancel confirmed, then attempt `failed` with `invoice_canceled`; any other verdict refuses.

#### Refund (`order_refunds`)

- enrolled by `set_order_refund_enrollment` on an order write: POS failure after three resends (`order_refund_due()`), or, after `20261018120000`, an order that becomes cancelled and paid (691-713).
- `pending` to `processing` by `claim_order_refund` (attempt counted at claim); `processing` back to `pending` with `next_attempt_at = now() + refund_retry_delay(attempts)`; to `succeeded` or `failed` by `finalize_order_refund`.
- cap: the tenth unsuccessful attempt becomes `failed` (`20261016120000:380-396`); alert R18 while pending and tried, R14 when failed (777-782, 760-766).
- first attempt posts directly; attempts after the first read the payment first (`payment-refund/index.ts:231-247`). A 4xx other than 429 is definitive `failed` (`moyasarRefund.ts:119-124`). This asymmetry is why a hand refund during the retry window ends differently from one before the first attempt (F-DOC-14-007).

#### Customer checkout session as the app sees it (455-462)

`paid` clears and opens the receipt; `pending` is kept; `failed`, `cancelled`, `expired` are terminal and cleared; `refunded` is never sent (mapped to `failed`, `moyasar.ts:1137-1141`).

<!-- source: notes/state-machines/EFA-01.md -->

### Account-deletion queue, decision half (from EFA-01)

States (`supabase/functions/_shared/accountDeletion.ts:9-17`): `queued`,
`waiting_for_active_order`, `waiting_for_financial_process`, `processing`,
`completed`, `retry_scheduled`, `manual_review`, `failed`. Terminal:
`completed`, `failed` (`isTerminal`, `:102-104`).

Transitions decided here and written by `account-delete-process` under a
`lock_token` fence (`interpretTransition`, `:170-172`):

| From (claimed row) | Condition                                                         | To                                          | Next attempt             |
| ------------------ | ----------------------------------------------------------------- | ------------------------------------------- | ------------------------ |
| any claimed        | `user_id` is null (Auth user already deleted)                     | `completed`                                 | none                     |
| any claimed        | active order exists                                               | `waiting_for_active_order`                  | +6 h                     |
| any claimed        | no active order, online pending order or pending checkout session | `waiting_for_financial_process`             | +6 h                     |
| any claimed        | blocked and requested more than 30 days ago                       | `manual_review` (`blocked_<kind>_over_sla`) | none                     |
| any claimed        | no blocker                                                        | anonymise, delete Auth user, `completed`    | none                     |
| any claimed        | stage throws, attempts+1 below 5                                  | `retry_scheduled`                           | 1, 2, 4, 8 min (cap 1 h) |
| any claimed        | stage throws, attempts+1 at least 5                               | `manual_review`                             | none                     |
| any                | fenced update matched no row                                      | unchanged (reported `lost_lease`)           | n/a                      |

`failed` is not produced here; it is written by the manual-review resolution
RPC (`supabase/migrations/20260810120000_account_deletion_manual_review_resolution.sql:115`).
`queued` is written by `account-delete-request`.

Stuck path: a cancelled unpaid online order keeps `payment_status = 'pending'`
for ever, so `waiting_for_financial_process` loops every 6 hours until the
30-day SLA moves it to `manual_review` (F-EFA-01-001).

<!-- source: notes/state-machines/EFP-08.md -->

### Payment attempt transitions made in EFP-08

Only `payment-verify`'s abandon action writes attempt state directly; every
other transition in these two functions goes through `_shared/moyasarVerify.ts`
(EFP-04).

| From                                                  | To                           | Where                             | Who                                                                                                           | Guard                                                                                                                                                                                    |
| ----------------------------------------------------- | ---------------------------- | --------------------------------- | ------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `initiated` with an invoice                           | `failed`, `invoice_canceled` | `payment-verify/index.ts:218-224` | any caller who can read the session under RLS (customer, or admin/accountant at AAL2) via `action: 'abandon'` | the verify answer was `pending`; every open invoice judged `cancellable`; Moyasar's cancel answer shows it closed with nothing in flight; update filtered `status = 'initiated'`         |
| `initiated` without an invoice, past its `expires_at` | `failed`, `expired`          | `payment-verify/index.ts:228-232` | the same                                                                                                      | abandon refuses while any ref-less attempt has not expired (`:195-199`); filtered `status = 'initiated'`; an invoice opened later cannot outlive the attempt (`invoiceExpiryForAttempt`) |

No lock is taken; the `status = 'initiated'` filter is the only concurrency
guard, and a confirmation racing the abandon writes `paid`, which the filter
then skips. The session row is never written by either function.

<!-- source: notes/state-machines/MCA-03.md -->

### MCA-03 state machines

#### Category chip focus (`apps/mobile/src/features/menu/categoryFocus.ts`)

State: `{ activeCatId: string | null, awaitingSettle: boolean }`, initial
`{ null, false }`.

| Event      | awaitingSettle false                            | awaitingSettle true |
| ---------- | ----------------------------------------------- | ------------------- |
| `tap(c)`   | `{ c, true }`                                   | `{ c, true }`       |
| `spy(c)`   | `{ c, false }` (same object if unchanged)       | unchanged           |
| `rescroll` | `{ id, true }` if `id` not null, else unchanged | unchanged           |
| `drag`     | unchanged                                       | `{ id, false }`     |
| `settled`  | unchanged                                       | `{ id, false }`     |

Dispatch sites (`HomeMenuScreen.tsx`): `spy` from `onViewableItemsChanged`
(`:130-134`); `tap` from `scrollToCategory` (`:187-201`), which also starts a
700 ms settle timer; `rescroll` from `onScrollToIndexFailed` (`:203-238`),
whose re-issued scroll restarts that timer; `drag` from `dragBegan`
(`:178-186`); `settled` from `settleNow` (`:166-172`), suppressed while a
re-issue is pending. Every transition is covered by `categoryFocus.test.ts`
except `rescroll` while already held (returns the same values in a new
object; harmless).

<!-- source: notes/state-machines/MCO-02.md -->

### MCO-02 state machines: the saved checkout session on the device

States of the AsyncStorage slot `sm.pendingCheckoutSession` (one per device):

- **empty** → **saved(S, cartKey)**: `runOnlinePayment` before payment-initiate
  (`CheckoutScreen.tsx:921`), or the deep link (`app/payment/return.tsx:65`,
  cart key null, replaces whatever was there).
- **saved** → **empty**: verify or abandon answers `paid`+orderId (receipt),
  or a terminal status (`failed`, `cancelled`, `expired`; the client also
  accepts `refunded`, which the server never sends); payment-initiate refuses
  with `amount_below_minimum`; `already_paid`; `retryFresh`.
- **saved** → **saved**: verify answers `pending`, `unknown`, `paid` without an
  order id, or THROWS (any non-2xx, including 404 for a session the signed-in
  customer cannot see). While saved, no order of any kind can be placed:
  recovery resumes S first.
- No transition on sign-out, sign-in or account deletion.

The missing exit: a saved S that the current account cannot see (another
account's, or a UUID planted by a link) has no path to empty except clearing
app data (F-MCO-02-001).

<!-- source: notes/state-machines/MOR-01.md -->

### Order-context selection (client), from MOR-01

States of the in-memory order context (`store/OrderContextProvider.tsx`,
`features/order/orderContext.ts`):

| From             | Event                                                     | To                                                                                     | Who               |
| ---------------- | --------------------------------------------------------- | -------------------------------------------------------------------------------------- | ----------------- |
| none             | launch on a tab route, catalog loaded, no valid context   | launch chooser shown (`app/(tabs)/_layout.tsx:56-58,74`)                               | app               |
| chooser          | Pickup                                                    | `/select?type=pickup`                                                                  | customer or guest |
| chooser          | Delivery, signed in                                       | `/select?type=delivery`                                                                | customer          |
| chooser          | Delivery, guest                                           | login, then `/select?type=delivery` (`returnPath.ts:70`)                               | guest             |
| `/select`        | open pickup branch tapped, cart valid                     | pickup context, dismiss to tabs                                                        | customer or guest |
| `/select`        | saved address in a zone, valid description, cart valid    | delivery context                                                                       | customer          |
| `/select`        | saved address with invalid description                    | new-address mode (a new row will be inserted, F-MOR-01-001)                            | customer          |
| `/select`        | new pin, valid guidance, in a zone, cart valid            | insert address, then delivery context                                                  | customer          |
| `/select`        | cart conflict                                             | conflict sheet: remove and continue (removes first, F-MOR-01-002), review cart, cancel | customer          |
| delivery context | user id changes (incl. sign-out)                          | none                                                                                   | app               |
| pickup context   | user id changes                                           | unchanged                                                                              | app               |
| any context      | catalog makes it invalid (branch inactive, toggles, zone) | `valid = false`, chooser on next tab visit                                             | admin data change |

No persistence; every cold start begins at none. `/select` has no exit on
Android back while the context is invalid (`OrderTypeSelectScreen.tsx:86-95`).

<!-- source: notes/state-machines/MOR-02.md -->

### MOR-02 state machines

#### Customer order state (client)

`orderConfirmationState` (`apps/mobile/src/features/orders/orderConfirmation.ts:205-216`):

1. `status = 'cancelled'`: refund `refunded` → `cancelled_refunded`; `failed`
   → `cancelled_refund_failed`; `pending`/`processing` →
   `cancelled_refund_pending`; anything else → `order_cancelled`.
2. Otherwise `deriveCustomerOrderState` (`:68-126`), which matches
   `public.customer_order_state` (`20260828090000…`) clause for clause:
   refund failed / refunded / pending-or-processing → `final_failure_*`;
   online and not paid → `payment_pending`; channel inactive (null,
   `skipped`, or `blocked` + `delivery_schema_unconfirmed`) →
   `accepted_no_pos_channel[_unpaid]`; `synced` + usable ref →
   `confirmed_by_branch`; `confirmation_required`, `synced`, or any ref →
   `verifying_with_branch`; `syncing` → `sending_to_branch`; marker present →
   `verifying_with_branch`; `pending`/`awaiting_payment` →
   `sending_to_branch`; retries below 3 → `[unpaid_]branch_failed_retry_available`;
   else `final_failure_refund_pending` / `unpaid_final_failure`.

Only the two `*_retry_available` states set `canResend`; only
`confirmed_by_branch` sets `success`; `sending_to_branch` is shown as the
waiting window (`receiptGate.ts`). Sixteen states in total; the test suite's
`ALL` list covers thirteen (F-MOR-02-003).

#### Loyalty earn display (client)

`loyaltyEarnState` (`loyaltyEarnState.ts:39-50`): points ≤ 0 or cancelled →
`forfeited`; not delivered → `pending`; delivered and method not online →
`credited`; delivered online → `credited` if paid now, else `pending`. The
server decides once at the delivered transition (F-MOR-02-001).

<!-- source: notes/state-machines/WAD-04.md -->

### WAD-04: order status machine as the Live Orders panel uses it

Source of truth read: `src/context/AppContext.tsx:254-267` (`ORDER_STATUS_TRANSITIONS`, `canTransitionOrder`).

| From             | May move to                            |
| ---------------- | -------------------------------------- |
| received         | preparing, cancelled                   |
| preparing        | ready, cancelled                       |
| ready            | out_for_delivery, delivered, cancelled |
| out_for_delivery | delivered, cancelled                   |
| delivered        | nothing (terminal)                     |
| cancelled        | nothing (terminal)                     |

What the panel adds on top:

- A status choice reaches `updateOrderStatus` only after `handleUpdateStatus` (`LiveOrdersPanel.tsx:99-119`). The only confirmation is `needsPaymentConfirm` (`ordersView.ts:184-187`): target in preparing, ready, out_for_delivery or delivered while the payment state is `pending_online` or `unpaid`. Cancelling has its own confirmation inside the receipt modal.
- `updateOrderStatus` is optimistic on the list and rolled back on a server error, but returns silently when the local transition is refused. The receipt copy in `LiveOrdersPanel` is updated unconditionally (F-WAD-04-003).
- Each accepted status fires `admin_set_order_status` and then, fire-and-forget, the live `push-dispatch` customer push (`src/lib/api.ts:983-996`). `delivered` also promotes pending loyalty points (`20260918120000_loyalty_earn_on_settlement.sql:4-5`).
- The status machine has no undo from a terminal state, so the panel's lack of a confirmation on Delivered (F-WAD-04-004) is permanent in effect.

<!-- source: notes/state-machines/WAV-03.md -->

### WAV-03 state machines

Order status as offered by the receipt (`OrderReceiptModal.tsx:40-46`, `:168-193`), from `ORDER_STATUS_TRANSITIONS` (`AppContext.tsx:256-263`), which matches the server's `admin_set_order_status` case table (20260918120000):

| from             | offered in select                            | cancel button | prompt                                                          |
| ---------------- | -------------------------------------------- | ------------- | --------------------------------------------------------------- |
| received         | preparing                                    | yes           | cancel only; unpaid-online prompt in `LiveOrdersPanel`          |
| preparing        | ready                                        | yes           | as above                                                        |
| ready            | out_for_delivery, delivered (any order type) | yes           | as above; `delivered` is terminal with no prompt (F-WAV-03-001) |
| out_for_delivery | delivered                                    | yes           | as above                                                        |
| delivered        | none                                         | no            | select still enabled, all other options disabled                |
| cancelled        | none                                         | no            | select disabled                                                 |

Integrity incident triage (`orderIntegrityTriage.ts`, server 20260721170000): `open` offers Ack and Suppress; `acknowledged` offers Suppress; `suppressed` and `resolved` offer nothing. Suppression has no maximum duration (F-WAV-03-007).
