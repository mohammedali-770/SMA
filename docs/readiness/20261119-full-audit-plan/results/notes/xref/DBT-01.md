# DBT-01 cross-references: suite to function map

Read from the template (`sma_chain_template`) definitions at the pinned tree.

| Suite | Functions and objects it exercises | Branches not exercised by this suite |
| --- | --- | --- |
| `account_deletion_fencing_test.sql` | `create_account_deletion_request`, `claim_due_account_deletions` (stale `processing` reclaim is killed-tested here) | runs under `session_replication_role = replica`, so no trigger on `account_deletion_requests` fires (only `set_updated_at` exists) |
| `account_deletion_lock_test.sql` | `enforce_account_deletion_lock` on orders, addresses, push_devices, checkout_sessions; `has_active_account_deletion` | statuses `waiting_for_active_order`, `waiting_for_financial_process`, `processing`; release on `failed` (F-DBT-01-003) |
| `account_deletion_manual_review_resolution_test.sql` | `resolve_account_deletion_request` (gate, retry, queued refusal, fail), `create_account_deletion_request` after `failed` | retry refusal when `user_id` or `identity_verified_at` is null; `P0002` not found; null request id; invalid action |
| `account_deletion_resolution_note_privacy_test.sql` | resolver fail path, 500-character note bound, RLS on `account_deletion_resolution_audit` | customer read of their own request row (stated at line 62, not asserted) |
| `account_deletion_test.sql` | `create_account_deletion_request` (idempotence), one-active index, `anonymize_account_data` (orders, addresses, push devices), `claim_due_account_deletions` | `order_items.note` (no suite at all, F-DBT-01-004); checkout_sessions, loyalty, comp and phone-keyed purges here (other suites: `checkout_session_address_fk_test`, `comp_members_test`, `erasure_phone_normalization_test` call `anonymize_account_data`; not verified by this package) |
| `address_single_default_test.sql` | `enforce_single_default_address`, `trg_addresses_single_default`, `addresses_one_default_per_customer` | promotion as `authenticated` under RLS (probed by hand: works); concurrent promotions |
| `admin_lazywait_sync_monitor_test.sql` | `admin_lazywait_sync_monitor` (projection, filter, order, clamp, gate, grants) | `branch_staff`, `call_center` callers (F-DBT-01-005); explicit `p_limit => null` |
| `admin_loyalty_stats_test.sql` | `admin_loyalty_stats`, `profiles_select_own_or_staff` paging | `branch_staff`, `call_center` callers (F-DBT-01-005) |

Other notes for later packages:

- `supabase/migrations/20260801120000_address_single_default.sql:77-78` says
  `customer_id` "is never writable by the customer API". On the template,
  `authenticated` holds column UPDATE on `addresses.customer_id`; the
  `addresses_own_all` WITH CHECK (`customer_id = auth.uid()`) is what stops a
  reassignment. The comment overstates the barrier; the outcome holds. For the
  DBM package owning that migration.
- Both admin suites restore `jwt_has_aal2()` to the body in
  `20260810142000_staff_mfa_aal2.sql:23-30`. It is identical, so their aal1
  cases test the production predicate.
- No suite in this package is in `.github/sql-ci/known-failing.txt`.
