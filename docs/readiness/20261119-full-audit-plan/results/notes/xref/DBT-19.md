# DBT-19 cross-references: suite to function map

Read from template-clone definitions at the pinned tree (`audit_dbt_19_*` clones, dropped afterwards).

| Suite | Functions and objects it exercises | Not exercised by this suite |
| --- | --- | --- |
| `order_note_length_test.sql` | `order_note_is_acceptable`, `order_note_normalized`, `enforce_order_note` via `trg_orders_note_length` (INSERT, UPDATE) and `trg_checkout_sessions_note_length` (INSERT) | UPDATE of `checkout_sessions.notes` (F-DBT-19-005); Unicode spaces beyond chr(9)-chr(13), chr(160); astral-plane characters |
| `order_read_contracts_test.sql` | `orders` column grant to `authenticated` (27 columns, exact, complement of 28 exact), `orders_select_own_or_staff`, `admin_list_orders`, `admin_list_orders_with_items`, `admin_set_order_status`, `place_customer_order` (identity, projection, pricing, idempotency), `order_change_events` publication, policy and grants | `order_items_select` and `order_item_modifiers_select` row scoping (F-DBT-19-001); `admin_list_orders` projection for the fencing token (it uses an explicit column list without it, verified by reading); `place_order` EXECUTE for `anon` |
| `order_refund_claim_liveness_test.sql` | `claim_order_refund` skipping a row locked by a second session, single-claim safety | the loop-and-recheck liveness fix (F-DBT-19-002); `next_attempt_at`, the exclusion list and the `orders.refund_state` update are killed by `order_confirmation_state_machine`, `payment_refund_visibility` and `refund_retry_backoff` |
| `otp_login_rate_limit_test.sql` | `otp_reserve_send`, `otp_release_send`, `otp_begin_send` (shared budget both ways), per-phone advisory lock (killed-tested), grants on both reserve functions, RLS flag on `otp_send_reservations` | `otp_begin_send` EXECUTE grants; a global (non per-phone) lock would pass the concurrency case; insert/update/delete privileges on `otp_send_reservations` |
| `otp_retention_sweep_test.sql` | `purge_expired_otp_records` (challenge grace, reservation retention, idempotence, `authenticated` refusal) | the exact 24-hour and 2-day edges (F-DBT-19-004); `anon` EXECUTE (verified false by catalog read) |

## For other packages

- The `cancelled_orders_guard` migration dated 2026-10-12 (lines 459-461): the `place_customer_order` comment says its projection is "identical to the §1 column grant". It is not. The grant has 27 columns. The projection omits `notes`, `is_comped` and `comp_discount_amount`, so it carries 24. That matters only if a client renders the wrapper result directly rather than re-reading the order.
- `otp_reserve_send` and `otp_begin_send` carry two copies of the same cooldown, hourly and daily rule, including the opportunistic 2-day purge. Check both copies whenever either is changed. `otp_login_rate_limit_test.sql` case 5 pins the shared budget in both directions, but not the equality of the two rule copies.
- Harness: locally, dblink from the server process authenticates through the socket by peer, so `test.dblink_conninfo` must name `user=postgres`. CI uses TCP (`.github/sql-ci/run.sh:165`). `server_input_bounds_test.sql` builds its own conninfo and fails locally at line 827 for that reason.
