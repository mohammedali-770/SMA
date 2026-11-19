# X04 — Order lifecycle and POS

Cross-cutting audit X04 (PLAN.md §6), Phase 2. Pinned tree `fe53628`.

## Method

1. Read the Phase 1 state-machine fragments
   (`results/notes/state-machines/*.md`, 29 files) and every Phase 1 finding
   whose heading mentions POS, Lazywait, cancel, push, sync, webhook, watchdog,
   resend, refund, intake, deadline or claim (about 130 headings, grepped from
   `results/findings/*.md`). Those findings are cited by ID below and are not
   re-reported.
2. Took the **effective** definitions from a disposable clone of the chain
   (`createdb -T sma_chain_template x04_1`), not from the migration files:
   `pg_get_functiondef` for the 28 functions in §2-§6, and `pg_trigger` for
   the 13 triggers on `public.orders`. The migration that last defines each
   function was located with
   `grep -n -i "create or replace function public\.<name>\s*(" supabase/migrations/*.sql | tail -1`
   and is the file:line cited.
3. Enumerated every writer of each state column: functions with
   `prosrc ~* 'lazywait_sync_state|update\s+public\.orders|refund_state|checkout_sessions'`
   (47 functions, listed in §2-§6), and every Edge Function call to
   `from('orders')` or `.rpc(` (grep over `supabase/functions`, tests and
   fixtures excluded).
4. Drove the transitions on the clone with three scripts, each inside one
   transaction that is rolled back: `scenarios.sql` (cases A to F),
   `cancel_matrix.sql` (cancellation at eight sync states, cash and card) and
   `dedup.sql` (four consecutive POS failures with customer resends), plus a
   continuation of cases B and C that calls the refund claim. Roles
   were impersonated through `request.jwt.claims` (`sub`, `role`, `aal`), the
   mechanism `.github/sql-ci/bootstrap.sql:179-198` gives `auth.uid()`.
   The Lazywait POST itself was not executed; each scenario calls the real
   gate `begin_lazywait_create_attempt` and then records the outcome the
   worker records for that HTTP result (`lazywait-sync/index.ts:571-674`).
5. Read the clients: the console status path (`src/context/AppContext.tsx`,
   `src/lib/api.ts`, `LiveOrdersPanel.tsx`, `OrderReceiptModal.tsx`,
   `OrdersRequiringVerificationCard.tsx`) and the customer receipt
   (`apps/mobile/src/features/orders/orderConfirmation.ts`,
   `ReceiptScreen.tsx`, `view/ConfirmationHero.tsx`).

The scripts are not committed (they live in the session scratchpad); every
result quoted below is their printed output.

## 1. Order status (`orders.status`)

States: `received`, `preparing`, `ready`, `out_for_delivery`, `delivered`,
`cancelled` (`public.order_status`).

| From                                   | To                                        | Who / what                                                                                                  | Where                                                                                               | Guards                                                                                                                                                                                                                                             |
| -------------------------------------- | ----------------------------------------- | ----------------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| (insert)                               | `received`                                | `place_order` / `place_customer_order` (cash, comp), `insert_order_from_snapshot` (card, after the payment) | `20260924120000_place_order_variant_availability.sql:101`; `20260921120000_loyalty_earn_snapshot_path.sql:110` | column default and explicit insert; DBM-18/DBM-28 notes                                                                                                                                                                                            |
| `received`                             | `preparing`, `cancelled`                  | admin at AAL2, `admin_set_order_status`                                                                     | `20260918120000_loyalty_earn_on_settlement.sql:601`, ladder at `:642-648`                           | `is_admin()` before the read; `select … for update`; same-state call returns without effect                                                                                                                                                        |
| `preparing`                            | `ready`, `cancelled`                      | same                                                                                                        | same                                                                                                | same                                                                                                                                                                                                                                               |
| `ready`                                | `out_for_delivery`, `delivered`, `cancelled` | same                                                                                                     | `:645`                                                                                              | not order-type aware (F-DBM-12-003)                                                                                                                                                                                                                |
| `out_for_delivery`                     | `delivered`, `cancelled`                  | same                                                                                                        | same                                                                                                | same                                                                                                                                                                                                                                               |
| `delivered`, `cancelled`               | none                                      | —                                                                                                           | `:647-648`                                                                                          | terminal                                                                                                                                                                                                                                           |

Side effects inside the same transaction: cancellation reverses credited earn,
refunds the redemption, returns one coupon use; delivery promotes
`earn_pending` (DBM-26 note). The `set_orders_refund_enrollment` BEFORE trigger
runs on **every** update of `orders`, including these
(`pg_trigger`: `BEFORE INSERT OR UPDATE ON public.orders`), and can open a
refund (§6). `audit_order_status_change` records each change.

No other writer of `orders.status` exists: the function grep finds only
`admin_set_order_status`; the POS webhook writes `lazywait_status` only
(`lazywait-webhook/index.ts:84-86`); no Edge Function updates `status`.

Clients: the console calls the RPC and then fires
`push-dispatch {action:'order_status'}` without awaiting it
(`src/lib/api.ts:983-996`); the client ladder
`ORDER_STATUS_TRANSITIONS` (`src/context/AppContext.tsx:256-263`) is identical
to the server's. Cancel asks `window.confirm` with "Loyalty movements and any
consumed coupon usage will be compensated by the server."
(`OrderReceiptModal.tsx:90-98`); the dropdown offers no `cancelled` option
(`:40-46`). The other confirm is for advancing an unpaid online order
(`LiveOrdersPanel.tsx:104-112`). The customer app reads `orders.status` for the
status pill and, for the receipt hero, only to special-case `cancelled`
(`orderConfirmation.ts:205-213`).

## 2. POS sync (`orders.lazywait_sync_state`)

States: `pending`, `syncing`, `synced`, `failed`, `blocked`, `dead_letter`,
`skipped`, `awaiting_payment`, `confirmation_required` (CHECK; DBM-05 note).

| From                                                    | To                                                                 | Who / what                                                                                       | Where                                                                                          | Guards and side effects                                                                                                                                                                                  |
| ------------------------------------------------------- | ------------------------------------------------------------------ | ------------------------------------------------------------------------------------------------ | ---------------------------------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| (insert)                                                | `awaiting_payment`                                                 | BEFORE INSERT `set_lazywait_initial_sync`                                                        | `20260827120000_lazywait_delivery_sync.sql:48`                                                 | online and not paid                                                                                                                                                                                      |
| (insert)                                                | `pending`, `sync_next_attempt_at = now()`                          | same                                                                                             | same                                                                                           | cash, comp, or a card order inserted paid; `set_pos_sync_deadline` stamps a 10-minute deadline the first time the row is `pending` (`20260721120000_lazywait_confirmation_lifecycle.sql:106`)                                 |
| `awaiting_payment`                                      | `pending`                                                          | `confirm_order_payment` (service role)                                                           | `20261003120000_moyasar_only_payments.sql:2170`, release at `:2216-2224`                       | `for update` on the order; amount equals total; refuses an order already paid                                                                                                                            |
| `pending` (due, before deadline, not cancelled)         | `syncing`, marker and token cleared                                | `claim_lazywait_sync_batch` (cron) / `claim_lazywait_sync_one` (order-intake kick, payment kick) | `20261012120000_cancelled_orders_guard.sql:250`, `:280`                                        | `for update skip locked`; `status <> 'cancelled'`                                                                                                                                                         |
| `syncing`                                               | `syncing` + marker + token (`ready_to_send`)                       | `begin_lazywait_create_attempt` (worker)                                                         | `20261015120000_cancelled_order_followups.sql:172`                                             | `for update`; ref absent; state `syncing`; marker absent or same token; not cancelled; deadline set and not passed                                                                                       |
| `syncing`, cancelled, no marker                         | `blocked` / `order_cancelled`                                      | same                                                                                             | same                                                                                           | DBM-37 note                                                                                                                                                                                              |
| `syncing` (after the POST)                              | `synced` (usable ref) else coerced to `confirmation_required`      | worker → `record_lazywait_sync`                                                                  | `lazywait-sync/index.ts:571-600`; `20260721130000_lazywait_synced_ref_guard.sql:22`            | ref written first by a direct update (`:576-581`); no state or token fence (F-DBM-05-006); queues `pos_confirmed`                                                                                         |
| `syncing` (HTTP 429)                                    | `failed` or `dead_letter` (budget or deadline)                     | same                                                                                             | `index.ts:604-640`                                                                             | schedule is nulled by the trigger below (F-EFL-05-003)                                                                                                                                                   |
| `syncing` (2xx without ref, 5xx, network, timeout)      | `confirmation_required`                                            | same                                                                                             | `index.ts:643-659`                                                                             | marker kept                                                                                                                                                                                              |
| `syncing` (any other 4xx)                               | `blocked` with `client_error_<n>` / auth / licence reason          | same                                                                                             | `index.ts:662-674`; classifier `_shared/lazywait.ts:345-351`                                   | **marker cleared by the trigger below**, so the row becomes resendable (F-X04-001)                                                                                                                       |
| `syncing` (exception after the gate)                    | `confirmation_required`                                            | same                                                                                             | `index.ts:682-696`                                                                             | write errors swallowed; the reaper is the backstop                                                                                                                                                       |
| `syncing` (exception before the gate, or local deadline) | `failed` / `dead_letter`                                          | same                                                                                             | `index.ts:510-524`, `:697-714`                                                                 |                                                                                                                                                                                                          |
| `syncing`, builder refused the payload                  | `blocked` (`built.blockedReason`)                                  | same                                                                                             | `index.ts:376-385`                                                                             | no customer message (F-EFL-05-002)                                                                                                                                                                       |
| `syncing`, ref already present                          | `synced`                                                           | same                                                                                             | `index.ts:200-217`, `:435-449`                                                                 | never re-POSTs                                                                                                                                                                                           |
| `syncing` stale 10 min, usable ref                      | `synced`                                                           | `reap_stale_lazywait_syncs` (a)                                                                  | `20260721120000_lazywait_confirmation_lifecycle.sql:467`                                                            | clock is `updated_at` (F-DBM-05-007, F-EFL-05-009)                                                                                                                                                       |
| `syncing` stale, unusable ref / marker set              | `confirmation_required`                                            | reaper (a2) / (b)                                                                                | same                                                                                           | queues `pos_confirmation_required`                                                                                                                                                                       |
| `syncing` stale, no ref, no marker                      | `failed` or `dead_letter`                                          | reaper (c)                                                                                       | same                                                                                           | `pos_failed` only for `dead_letter`                                                                                                                                                                      |
| `pending` / `failed`, deadline passed                   | `dead_letter`                                                      | reaper (d)                                                                                       | same                                                                                           | no status test (F-DBM-05-003, F-DBM-35-002)                                                                                                                                                              |
| any → `failed`/`dead_letter`/`blocked` with an error    | same state, schedule nulled, **marker and token cleared**          | BEFORE trigger `aa_normalize_known_pos_failure_for_manual_resend`                                | `20260813143000_manual_only_pos_resend.sql:68`, clearing at `:76-82`                           | fires on `UPDATE OF lazywait_sync_state, sync_next_attempt_at, sync_last_error`                                                                                                                          |
| `failed`, customer retries at the limit                 | `dead_letter`                                                      | BEFORE trigger `enforce_customer_manual_resend_limit`                                            | `20260813143000_manual_only_pos_resend.sql:191`                                                                          | no ref, no marker, channel active                                                                                                                                                                        |
| `failed` / `dead_letter` / `blocked`                    | `pending`, retries +1, deadline +5 min, marker cleared             | customer, `request_customer_pos_resend`                                                          | `20261012120000_cancelled_orders_guard.sql:178`                                                                          | owner, not cancelled (`:194`), eligibility `customer_manual_pos_resend_eligibility` (`20260813143000_manual_only_pos_resend.sql:104-129`); **no other `status` test** (F-X04-001)                                                  |
| `failed` / `blocked` / `dead_letter` / `skipped`        | `pending`                                                          | admin at AAL2, `requeue_lazywait_order`                                                          | `20261015120000_cancelled_order_followups.sql:253`                                                                          | not cancelled; `lazywait_requeue_eligibility` (`20260827120000_lazywait_delivery_sync.sql:107`): no ref, not `confirmation_required`, no marker, attempts below 5, deadline not passed                                             |
| `confirmation_required`                                 | none                                                               | —                                                                                                | every eligibility function refuses it; the console card is read-only                           | terminal in practice (gap PG-16 in `docs/readiness/20261113-card-payments-gaps.md`; F-X04-006)                                                                                                          |
| `synced`                                                | none                                                               | —                                                                                                | —                                                                                              | terminal                                                                                                                                                                                                 |
| `blocked` / `delivery_schema_unconfirmed`, `skipped`    | none automatic                                                     | historical rows only                                                                             | DBM-20 note                                                                                    | by design                                                                                                                                                                                                |

Edge Function writers outside the RPCs: `lazywait-sync` writes the ref columns
directly (`index.ts:576-581`) and `profiles.lazywait_customer_id`
(`:300`, `:318`); `lazywait-webhook` writes `orders.lazywait_status` and
`updated_at` only (`index.ts:84-86`). `order-intake` writes nothing to
`orders` itself; it calls `place_customer_order` and kicks `lazywait-sync`
(`order-intake/index.ts:310`, `:366`).

## 3. Customer messages about the order

**POS-outcome events** (`notification_log`, `kind = 'pos_sync'`; unique on
`(order_id, status)`, `notification_log_pos_sync_uq`):

| From       | To                                     | Who                                                                                     | Where                                                                                    |
| ---------- | -------------------------------------- | --------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------- |
| (none)     | `pending`                              | `record_lazywait_sync`, reaper (a)(a2)(b)(c)(d), `on conflict do nothing`               | `20260721130000_lazywait_synced_ref_guard.sql:22` tail; `20260721120000_lazywait_confirmation_lifecycle.sql:467`                                         |
| `pending`  | `processing` / `superseded`            | `claim_pos_sync_notification` (match on sync state only, `pos_sync_status_matches`)     | `20260721120000_lazywait_confirmation_lifecycle.sql:895`, `:839`                                                            |
| `processing` | `superseded`, `sent`, `no_targets`, `failed`, `pending` | `validate_…_before_send`, `finalize_…`, `release_…`                      | `:969`, `:1024`, `:1053`                                                                 |
| `processing` | (send skipped) for a cancelled order | `push-dispatch` `pos_sync` arm                                                          | `push-dispatch/index.ts:610` (checked before the claim only, F-EFN-01-006)               |

The drain is `lazywait-sync`'s `dispatchPendingPosSync`
(`index.ts:784-822`), on every run. A `pos_retrying`/`pos_failed` row inserted
for a failed row with no schedule is rewritten to `pos_failed`
(`normalize_manual_pos_sync_notification`, `20260813143000_manual_only_pos_resend.sql:226`).

**Order-status pushes** (`kind = 'order_status'`, unique on
`(order_id, status)`): one call per console change, fire-and-forget
(`src/lib/api.ts:993-995`); anti-spoof re-read of `orders.status`
(`push-dispatch/index.ts:364-367`); the reclaim path has no driver
(F-EFN-03-003).

## 4. Checkout session (`checkout_sessions.status`)

| From                              | To                         | Who                                               | Where                                                                             | Guards                                                       |
| --------------------------------- | -------------------------- | ------------------------------------------------- | --------------------------------------------------------------------------------- | ------------------------------------------------------------ |
| (insert)                          | `pending_payment`          | customer, `begin_checkout_session`                | `20260826110000_checkout_zero_total_idempotency.sql:44`, insert `:109-121`        | idempotency key; deletion lock trigger                       |
| `pending_payment` (caller's, stale) | `expired`                | same call                                         | `:74-76`                                                                          | the caller's own rows only                                   |
| `pending_payment`                 | `consumed` (total 0)       | same call                                         | `:176-179`; race loser deleted `:172`                                             | same transaction                                             |
| `pending_payment` past expiry     | `expired` (rolled back)    | `begin_session_attempt`                           | `20261003120000_moyasar_only_payments.sql:225`, `:267-268`                                                 | the RAISE that follows undoes it (F-DBM-32-004)              |
| `pending_payment` / `expired`     | `consumed`, order inserted | `finalize_checkout_session` (service role)        | `20260712170000_checkout_sessions_hardening.sql:313`, `:336-339`, `:344`, `:385` | `for update`; returns the existing order if `order_id` set   |
| `pending_payment`                 | `expired`                  | `payment-initiate`                                | `payment-initiate/index.ts:413`                                                   | EFP-02/03 records                                            |
| any                               | `cancelled`                | nothing writes it                                 | grep of every function body and Edge Function                                     | PG-24                                                        |
| any                               | deleted                    | `anonymize_account_data`, profile cascade         | DBM-04 note                                                                       | F-DBM-04-003                                                 |

One order per session is enforced by `:336-339`, so a racing webhook and
verify cannot create two orders, and therefore two tickets, for one session.

## 5. Payment status and payment attempts

`orders.payment_status`: `pending` → `paid` only by `confirm_order_payment`
(order-first, `:2216`) or at insert by `insert_order_from_snapshot` (card,
`paid`) and `place_order` for an active comp member (DBM-19, DBM-28 notes).
No transition leaves `paid`. Attempt rows (`payment_records.status`):
`initiated` → `paid` (`finalize_checkout_session :363-381`,
`confirm_order_payment :2211-2214`), `initiated` → `failed` (payment-verify
abandon, EFP-08 note; `begin_session_attempt` expiry of a stale attempt,
`20261003120000_moyasar_only_payments.sql:267` area). Every other detail is X03's.

## 6. Refund (`orders.refund_state`, `order_refunds.status`)

| From                    | To                     | Who                                                                                            | Where                                                                  | Guards                                                                                                                 |
| ----------------------- | ---------------------- | ---------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------- |
| `none`                  | `pending`              | BEFORE trigger `set_order_refund_enrollment`, POS-failure arm, on **any** insert or update      | `20261018120000_refund_cancelled_paid_orders.sql:193`, `:199-205`      | `status <> 'cancelled'` and `order_refund_due` (`20260724120000_order_confirmation_state_machine.sql:462`); **no test of `delivered` or any other status** (F-X04-002) |
| `none`                  | `pending`              | same trigger, cancellation arm                                                                 | `:206-216`                                                             | update to cancelled; paid; online; total > 0; a `paid` payment record                                                   |
| (ledger)                | `order_refunds` row    | AFTER trigger `open_order_refund_record`                                                       | `:235`                                                                 | one active row per order; idempotency key                                                                               |
| `pending` / `failed`    | `processing`           | `claim_order_refund` (refund worker)                                                           | `20261016120000_refund_retry_backoff.sql:264`, `:56-63` of the body    | `for update skip locked`; does not read `orders.status`                                                                 |
| `processing`            | `refunded` / `failed` / `pending` | `finalize_order_refund`                                                             | `:356`                                                                 | claim token; attempt cap                                                                                               |
| `processing` (stale)    | `failed`               | `expire_stale_order_refund_claims`                                                             | `20260729090000_payment_refund_scheduler.sql:125`                      | lease                                                                                                                  |
| guard                   | —                      | `enforce_refund_state_transition` (BEFORE UPDATE OF `refund_state`)                            | `20260724120000_order_confirmation_state_machine.sql:573`                                                  | allowed moves in DBM-39 note                                                                                            |

`payment-refund/index.ts` re-reads only the payment record's mode
(`:159`); `grep -c "delivered" payment-refund/index.ts` returns 0 while
`grep -c "status"` returns 13 for the same file. The worker's cron is
inactive (`docs/INCIDENT_RESPONSE.md:172`, PG gaps note line 14).

## 7. Loyalty per order

Unchanged from the DBM-26 and DBM-27 notes: `earn_pending` at creation,
promoted only by the `delivered` transition. With orders not advanced in
practice (PG-21), points are never credited (PG-22, F-DBM-26-001).

## 8. Stranded orders: every state, who sees it, the exit

"Seen" means an `order_integrity_watchdog` rule (effective body
`20261016120000_refund_retry_backoff.sql:449`; rule predicates read from the
clone's `pg_get_functiondef`). All rules except R8 exclude `status = 'cancelled'`.

| Sync state                                   | Payment            | Seen by                                                       | Exit                                                                        |
| -------------------------------------------- | ------------------ | ------------------------------------------------------------- | --------------------------------------------------------------------------- |
| `pending` / `failed`                         | paid               | R1 after 5 min of `paid_at`; R10 after 10 min                 | claim; deadline sweep to `dead_letter`                                       |
| `pending` / `failed`                         | unpaid (cash)      | R10 after 10 min                                              | same                                                                        |
| `syncing`                                    | paid / unpaid      | R1 / R12 (15 min)                                             | reaper                                                                      |
| `blocked` (other than the parked reason)     | paid / unpaid      | R1 / R12                                                      | customer Resend, admin Retry                                                |
| `dead_letter`                                | paid / unpaid      | R7 / R13                                                      | customer Resend while under the limit                                       |
| `awaiting_payment`                           | paid / unpaid      | R2 / R11 (24 h, since `v_since`)                              | payment confirmation                                                        |
| `synced` with unusable ref                   | any                | R8                                                            | none                                                                        |
| usable ref, not `synced`                     | any                | R9                                                            | worker or reaper                                                            |
| `confirmation_required`                      | any                | **none** (deliberate, `:551-563` of the body); verification card only | **none** (PG-16; F-X04-006)                                          |
| `synced`, status never advanced              | any                | none                                                          | an administrator (PG-21); loyalty never credited (PG-22); deletion waits 30 days then manual review (PG-23) |
| `blocked` / `delivery_schema_unconfirmed`, `skipped` | any        | excluded by design                                            | none (historical)                                                           |
| `blocked` / `order_cancelled`                | any (cancelled)    | excluded (cancelled)                                          | none, by design                                                             |
| delivered while `blocked` / `dead_letter`    | any                | R7/R12/R13 for ever                                           | none (F-DBM-12-002, F-DBM-21-004)                                           |
| refund `pending` never claimed               | paid               | none                                                          | the worker, whose cron is off (F-DBM-38-001)                                |
| refund `failed` / stuck `processing`         | paid               | R14 / R18                                                     | manual                                                                      |
| POS voided the ticket at the till            | any                | none                                                          | none (F-X04-004)                                                            |

## 9. Cancellation at every state (measured)

`cancel_matrix.sql` on the clone: an order driven to each state through the
real functions, cancelled by an AAL2 admin through `admin_set_order_status`,
then offered to the worker (`claim_lazywait_sync_one`, then the gate if the
row is `syncing`), then aged past its deadline and reaped once. Output,
verbatim except for column widths:

| Sync before            | Method | After cancel           | Refund  | Worker next                          | After reaper           | POS events          |
| ---------------------- | ------ | ---------------------- | ------- | ------------------------------------ | ---------------------- | ------------------- |
| pending                | cash   | pending                | none    | claimed=0                            | dead_letter            | pos_failed          |
| syncing, no marker     | cash   | syncing                | none    | gate=order_cancelled → blocked       | blocked                | —                   |
| syncing, marker        | cash   | syncing                | none    | gate=ready_to_send (POST goes out)   | syncing                | —                   |
| synced                 | cash   | synced                 | none    | claimed=0                            | synced                 | pos_confirmed       |
| failed                 | cash   | failed                 | none    | claimed=0                            | dead_letter            | pos_failed          |
| blocked                | cash   | blocked                | none    | claimed=0                            | blocked                | pos_failed          |
| dead_letter            | cash   | dead_letter            | none    | claimed=0                            | dead_letter            | pos_failed          |
| confirmation_required  | cash   | confirmation_required  | none    | claimed=0                            | confirmation_required  | pos_confirmation_required |
| (same eight)           | online, paid | as for cash      | pending | as for cash                          | as for cash            | as for cash         |

Reaper output: `{"requeued": 0, "dead_lettered": 0, "deadline_failed": 4, …}`.
The two `syncing` rows were not reaped because the `set_orders_updated_at`
trigger overwrites an aged `updated_at`; their reaper arms are covered by
Phase 1 (DBM-05 note). Both `confirmation_required` rows stayed in the
verification queue after cancellation (`cancelled_in_verification_queue = 2`).

What happens to each consequence of cancelling, by state:

- **Kitchen ticket.** Before the gate: never sent (claims skip cancelled; gate
  parks). Between the gate and the POST: sent (documented residual,
  `docs/LAZYWAIT.md` cancelled-order note; DBM-37 note). After `synced` or
  `confirmation_required`: the ticket stays live in the POS, and nothing in the
  tree tells the POS (F-X04-003).
- **Payment.** Cash: nothing. Paid card: refund enrolled at cancellation in
  every sync state (`refund pending` column), processed only when the worker
  runs.
- **Points and coupon.** Compensated by `admin_set_order_status` (§1).
- **Push.** One `order_status`/`cancelled` push from the console call. Queued
  `pos_failed`/`pos_confirmed` events are skipped by `push-dispatch` for a
  cancelled order (`index.ts:610`), with the fence gap of F-EFN-01-006.

## 10. Duplicate kitchen tickets: every path

| Path                                                         | Result     | Evidence                                                                                                                   |
| ------------------------------------------------------------ | ---------- | -------------------------------------------------------------------------------------------------------------------------- |
| two workers claim one order                                  | prevented  | `for update skip locked` on `pending` only; gate token; `lazywait_presend_concurrency_test.sql`                            |
| reaper reclaims while the worker is preparing                | prevented  | reaper (c) moves to `failed`; the gate then answers `invalid_state` (state ≠ `syncing`)                                    |
| worker dies after the POST                                   | prevented  | marker set → reaper (b) → `confirmation_required`, never resendable                                                        |
| ref persisted but record failed                              | prevented  | reaper (a) → `synced`                                                                                                      |
| ambiguous answer (2xx without ref, 5xx, timeout)             | prevented  | `confirmation_required`, marker kept                                                                                       |
| 400 with `order_payments`, sent again without                | possible   | F-EFL-04-005, F-EFL-05-004                                                                                                 |
| any other 4xx, then customer Resend or admin Retry           | possible   | the trigger clears the marker on the `blocked` write; both resend paths then accept (F-X04-001, scenario A)                |
| customer Resend after the branch made the order by hand      | **yes**    | scenario A: delivered order resent and recorded `synced` a second time (F-X04-001)                                         |
| cancel between the gate and the POST                         | sent once  | documented residual; one ticket for a cancelled order, not two                                                             |
| webhook bumps `updated_at`                                   | no dup     | delays the reaper only (F-EFL-05-009)                                                                                      |
| two orders for one card checkout                             | prevented  | `finalize_checkout_session :336-339`                                                                                       |
| two cash orders from a double submit                         | unknown    | the idempotency key is client-supplied; the mobile checkout (MCO) is a Phase 3 package not yet read                         |

## 11. What the customer is told against what is true

| Message                                                                                             | When it is wrong                                                                  | Record          |
| --------------------------------------------------------------------------------------------------- | --------------------------------------------------------------------------------- | --------------- |
| `received` "sent to the kitchen"                                                                    | reachable only through the console                                                | F-EFN-03-006    |
| `out_for_delivery` "out for delivery" on a pickup order                                             | ladder not order-type aware                                                       | F-DBM-12-003    |
| `pos_retrying` "we will update you shortly"                                                         | automatic retry is off                                                            | F-EFL-05-003    |
| no message for a pre-send block                                                                     | builder refusal                                                                   | F-EFL-05-002    |
| `pos_failed` / `pos_confirmed` for a cancelled order                                                | skip is before the claim only                                                     | F-EFN-01-006    |
| receipt "not sent to the branch, tap Resend" and a later "confirmed" push on a **delivered** order  | the POS story ignores order progress                                              | F-X04-001       |
| receipt "refund pending" on a **delivered** order                                                   | refund enrolment ignores order progress                                           | F-X04-002       |
| silence after every POS failure but the first, including the one that opens the refund             | `(order_id, status)` uniqueness                                                   | F-X04-005       |
| `pos_confirmation_required` "our team is on it and will update you"                                 | nothing in the tree can update that order (PG-16)                                 | F-X04-006       |
| order stays `received` / `confirmed` after the till voids it                                        | nothing reads `lazywait_status`                                                   | F-X04-004       |

## 12. What could not be verified

- The Lazywait HTTP calls: no request was sent. Whether a 4xx ever follows a
  stored ticket, whether Lazywait offers any cancel or void for one order
  (only `void-all` is documented, `docs/integrations/Lazywait_API_Reference.md:49`),
  and whether its webhook is registered at all (GO_LIVE_READINESS X5 says no
  callback has ever arrived) are unknown.
- Live state: which of these migrations and functions are deployed, and
  whether the refund worker's cron is active, were not read (Phase 7).
- The mobile checkout's double-submit protection (MCO packages, Phase 3).
- The timing of the residual cancel-after-gate window under real latency.

## Findings

### F-X04-001 A customer Resend is accepted on an order the branch has already made or delivered, creating a second kitchen ticket; the receipt and pushes ignore the order's progress

- Severity: high
- Aspect: order lifecycle, POS, idempotency, notifications, client and server contracts
- Where: `supabase/migrations/20261012120000_cancelled_orders_guard.sql:178-237` (`public.request_customer_pos_resend`, only status test at `:194`); `supabase/migrations/20260813143000_manual_only_pos_resend.sql:104-129` (`public.customer_manual_pos_resend_eligibility`, no status argument) and `:76-82` (`public.normalize_known_pos_failure_for_manual_resend`, clears the marker); `supabase/migrations/20261015120000_cancelled_order_followups.sql:253` (`public.requeue_lazywait_order`, same gap for the admin Retry); `supabase/functions/_shared/lazywait.ts:345-351`; `supabase/functions/lazywait-sync/index.ts:662-674`; `apps/mobile/src/features/orders/orderConfirmation.ts:205-213`; `apps/mobile/src/features/orders/view/ConfirmationHero.tsx:18-19`
- Effective: yes (effective bodies read from the clone)
- What is wrong: every POS-outcome decision reads the sync columns and treats `orders.status` only as "cancelled or not". When a Create Order is refused with any 4xx other than 429, the worker writes `blocked` with `sync_last_error`, and the BEFORE trigger then clears the may-have-sent marker, so the order becomes resendable. If the branch meanwhile takes the order by hand and staff move it to `preparing`, `ready` or `delivered`, the customer receipt still says the order was not sent and offers Resend, the server accepts the Resend, the worker sends a new Create Order, and a "confirmed" push follows. The admin Retry has the same gap. The server holds the signal that the order is being or has been fulfilled and does not consult it.
- Evidence: `scenarios.sql` case A on clone `x04_1`. A cash order recorded `blocked`/`client_error_409` after the gate (`marker = f` afterwards); an AAL2 admin moved it `preparing → ready → delivered`; then as the customer `request_customer_pos_resend` returned `{"state": "sending_to_branch", "outcome": "accepted"}`, the row read `delivered | pending`, and a second claim and gate returned `sent`, ending `delivered | synced` with `pos_confirmed/pending` queued. Eligibility source: `when p_sync_state not in ('failed','dead_letter','blocked') then 'not_failed'` (`20260813143000_manual_only_pos_resend.sql:127`), no status term. Client: `if(o.status==='cancelled'){` is the only status branch before `deriveCustomerOrderState` (`orderConfirmation.ts:206`).
- How to reproduce or confirm: run `scenarios.sql` case A (the script is reproduced in method step 4) on a fresh clone of `sma_chain_template`.
- Impact: a second ticket for food already made or handed over, and a "confirmed" message for an order that is finished. The realistic trigger is a period of POS refusals (a licence 403, a mapping 400 or 422) during which the branch works from the console, after which customers press the Resend their receipt offers. That is §3.3's "reaching it twice". Every 4xx is also read as proof that no ticket exists, which widens F-EFL-04-005's assumption from the 400 retry to every client error.
- Confidence: confirmed for the mechanism (executed); likely for occurrence, since it needs a POS refusal followed by manual handling.
- Suggested fix: refuse Resend and Retry once `status` has left `received` (or once staff record manual handling), say so in the receipt, and keep the marker on a 4xx whose meaning Lazywait has not confirmed.
- Live step implied: a migration apply, a `lazywait-sync` deploy if the classifier changes, an EAS build and a web deploy for the receipt.

### F-X04-002 The POS-failure refund is enrolled whatever the order's progress, and a delivered order keeps or gains a pending refund

- Severity: high
- Aspect: money path, refunds, order lifecycle
- Where: `supabase/migrations/20261018120000_refund_cancelled_paid_orders.sql:193-219` (`public.set_order_refund_enrollment`, `if new.status <> 'cancelled'` at `:199`); `supabase/migrations/20260724120000_order_confirmation_state_machine.sql:462` (`public.order_refund_due`, no status argument); `supabase/migrations/20260918120000_loyalty_earn_on_settlement.sql:601-648` (`public.admin_set_order_status`, no refund test); `supabase/migrations/20261016120000_refund_retry_backoff.sql:264` (`public.claim_order_refund`); `supabase/functions/payment-refund/index.ts:88-306`
- Effective: yes for the enrolment and the status change; the refund itself runs only when the refund worker runs (its cron is off per `docs/INCIDENT_RESPONSE.md:172`)
- What is wrong: the trigger fires on every insert and update of `orders`. It opens a refund for a paid order whenever the POS sync is `blocked` or `dead_letter` with the customer's resends exhausted, unless the order is cancelled. A delivered order qualifies. `admin_set_order_status` lets staff deliver an order whose refund is pending, and neither the claim nor the worker re-reads the order's status. A card order the branch fulfils by hand during a POS failure is therefore both delivered and refunded.
- Evidence: `scenarios.sql` case B: a paid card order with three resends recorded `blocked`/`client_error_422`, giving `received | blocked | refund pending | 1 refund row`; the admin then moved it to `delivered` without error, ending `delivered | blocked | pending | 1`. Case C: an order delivered first, then failing at the POS with three resends, was enrolled at that moment: `delivered | blocked | pending | 1`. `grep -n "delivered" payment-refund/index.ts` returns nothing; `grep -c "status"` in the same file returns 13, so the term search works. Continuing the same transaction, `claim_order_refund` called repeatedly (excluding each claimed id) printed `claim 2: order status delivered, amount 25.00` and `claim 4: order status delivered, amount 25.00` (cases B and C), and case B then read `delivered | processing`.
- How to reproduce or confirm: run cases B and C of `scenarios.sql` on a fresh clone without the final rollback, then call `claim_order_refund(<token>, <ids already claimed>)` until it returns the delivered orders' rows.
- Impact: the business refunds the full amount of an order the customer received. The receipt also shows "refund pending" on a delivered order. Reachable once the refund worker is switched back on, which is a planned owner action; the enrolment itself is reachable today.
- Confidence: confirmed (executed) through the claim; the Moyasar refund POST was not executed.
- Suggested fix: make the POS-failure enrolment, the claim and the worker refuse an order whose status has left `received`, and make `admin_set_order_status` refuse `delivered` while a refund is pending or done, or require an explicit staff decision.
- Live step implied: a migration apply and a `payment-refund` deploy; the payment freeze in CLAUDE.md §6 governs both.

### F-X04-003 Cancelling an order that has reached the POS never reaches the POS, and neither the console nor the staff manual says so

- Severity: medium
- Aspect: order lifecycle, POS, operator documentation, destructive-action confirmation
- Where: `supabase/migrations/20260918120000_loyalty_earn_on_settlement.sql:601-798` (`public.admin_set_order_status`, no POS write); `supabase/functions/_shared/lazywaitApi.ts:645-657` (only `voidAll` exists; no single-order cancel); `src/components/admin/view/orders/OrderReceiptModal.tsx:90-98`; `docs/STAFF_MANUAL.md:11`
- Effective: yes
- What is wrong: once an order is `synced` (or `confirmation_required`, or past the gate), cancelling it changes only our database. No code in the tree calls Lazywait to cancel or void one order; the API client has a `voidAll` builder with no caller. The cancel confirmation tells staff that loyalty and coupons will be compensated, and says nothing about the kitchen ticket or about the automatic card refund the same click now opens. The staff manual says only that Cancelled is terminal.
- Evidence: `cancel_matrix.sql`: a `synced` order, cash or card, reads `synced` after cancellation with its ref kept (`e_ref_kept = t` in `scenarios.sql` case E), and the card one reads `refund pending`. `grep -rn "voidAll\|void-all\|/pos/orders/" supabase/functions src apps/mobile/src` (tests excluded) finds only the builders in `lazywaitApi.ts` and the create POSTs in `lazywait-sync/index.ts:543,549`. Confirm text: "Cancel this order? Loyalty movements and any consumed coupon usage will be compensated by the server." (`OrderReceiptModal.tsx:95`).
- How to reproduce or confirm: run `cancel_matrix.sql`; read the confirm string and grep as above.
- Impact: the kitchen prepares food for a cancelled order unless somebody walks to the till, and for a card order the customer is refunded while it is being made. Workaround: staff void the ticket at the POS by hand, which nothing prompts.
- Confidence: confirmed for our side; whether Lazywait offers a per-order cancel is unknown (§12).
- Suggested fix: state in the confirm and the staff manual that a ticket already at the branch must be voided at the till, and show the POS number in that prompt; ask Lazywait for a per-order cancel.
- Live step implied: a web deploy for the console text; none for the manual.

### F-X04-004 What the POS reports about an order is stored and read by nothing, so a ticket voided at the till leaves the order live

- Severity: medium
- Aspect: order lifecycle, POS, observability, dead data
- Where: `supabase/functions/lazywait-webhook/index.ts:15-17`, `:83-88`; readers: `src/lib/mappers.ts:275`, `src/types.ts:226`, `apps/mobile/src/lib/orderSelect.ts:116`; the effective watchdog body (`supabase/migrations/20261016120000_refund_retry_backoff.sql:449`)
- Effective: yes
- What is wrong: the webhook writes `orders.lazywait_status` and nothing else. No function body, watchdog rule, console component or customer-app logic reads that column: the console maps it to `lazywaitStatus` and never renders it, and the mobile app selects it and never uses it. A ticket the branch voids or completes at the till therefore changes nothing the staff, the customer or any rule can see: the order stays `received`, a paid card order is not refunded, and the customer receipt keeps "confirmed".
- Evidence: `grep -rn "lazywaitStatus\|lazywait_status" src apps/mobile/src` (tests excluded) returns only the three lines above; on the clone, the functions whose source mentions `lazywait_status` are `admin_list_orders`, `admin_list_orders_with_items` and `record_lazywait_sync`, all writers or pass-through selects; `grep -n "lazywait_status"` over the dumped watchdog body returns nothing.
- How to reproduce or confirm: the two greps and the `pg_proc` query in the method.
- Impact: a voided POS order is invisible. It overlaps PG-21 ("order status never moves past Received"), which is about progress; this one is about cancellation at the till, which also leaves money untouched.
- Confidence: confirmed for the absence of readers; the Lazywait status values for a void are undocumented in the tree.
- Suggested fix: decide which POS statuses matter (void, completed) and surface them: a console badge, a watchdog rule for a paid order voided at the POS, and the customer state.
- Live step implied: depends on the fix; a `lazywait-webhook` deploy at least.

### F-X04-005 After the first POS failure, no later failure is pushed, including the one that opens the refund

- Severity: low
- Aspect: notifications, order lifecycle
- Where: `notification_log_pos_sync_uq` (unique `(order_id, status) where kind = 'pos_sync'`, `supabase/migrations/20260721120000_lazywait_confirmation_lifecycle.sql:817`); `supabase/migrations/20260721130000_lazywait_synced_ref_guard.sql:22` (`public.record_lazywait_sync`, `on conflict do nothing`)
- Effective: yes
- What is wrong: each POS-outcome message is deduplicated per order and status for the order's whole life. A customer whose first send fails gets `pos_failed`; each Resend that fails again inserts nothing, so the customer who pressed Resend and left the app is not told it failed, nor that the third failure opened a refund.
- Evidence: `dedup.sql` on the clone, four sends of one paid card order with three resends: `attempt 0 -> state blocked, refund none, pos_sync rows pos_failed/pending`, then after each resend `pos_failed/sent` only, ending `attempt 3 -> state blocked, refund pending, pos_sync rows pos_failed/sent`.
- How to reproduce or confirm: run `dedup.sql`.
- Impact: the receipt still tells the truth when opened; the push channel does not. The refund itself sends no message (no refund push exists in `push-dispatch`).
- Confidence: confirmed (executed).
- Suggested fix: key the dedup on the attempt (for example `pos_customer_retry_count`) rather than on the order alone, and add a refund message.
- Live step implied: a migration apply and a `push-dispatch` deploy.

### F-X04-006 The verification queue never shrinks: it lists every order ever left `confirmation_required`, cancelled ones included

- Severity: low
- Aspect: operations, order lifecycle
- Where: `supabase/migrations/20260721120000_lazywait_confirmation_lifecycle.sql:1082` (`public.list_pos_confirmation_required`, `where lazywait_sync_state = 'confirmation_required'` with no status filter); `src/components/admin/view/orders/OrdersRequiringVerificationCard.tsx:1-14`
- Effective: yes
- What is wrong: `confirmation_required` has no exit (gap PG-16, already recorded in `docs/readiness/20261113-card-payments-gaps.md`), and the queue's predicate also ignores `orders.status`. An order that staff have verified and cancelled, or verified and delivered, stays in the count and the list for ever. The card's design ("self-hides once the queue is empty") stops working after the first ambiguous order, and the oldest-first list fills with settled orders. The `pos_confirmation_required` push promises "our team is on it and will update you", and nothing in the tree can.
- Evidence: `scenarios.sql` case D: after the admin cancelled the ambiguous order, `d_queue_total_after_cancel = 1`; `cancel_matrix.sql`: `cancelled_in_verification_queue = 2`. Push copy at `supabase/functions/push-dispatch/index.ts:170-178`.
- How to reproduce or confirm: run case D, then call `list_pos_confirmation_required(20)` as an AAL2 admin.
- Impact: the one surface for ambiguous POS outcomes degrades into a permanent backlog, so a new ambiguous order is easy to miss.
- Confidence: confirmed (executed).
- Suggested fix: the settle action PG-16 proposes, and exclude cancelled and delivered orders from the queue meanwhile.
- Live step implied: a migration apply and a web deploy.
