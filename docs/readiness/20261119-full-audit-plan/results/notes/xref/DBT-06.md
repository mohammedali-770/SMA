# DBT-06 cross-references

Suite to migration map, and what each suite does not exercise.

- `checkout_session_address_fk_test.sql` covers `20260801120100` (FK
  `checkout_sessions_address_id_fkey` ON DELETE SET NULL, trigger
  `trg_addresses_guard_live_checkout`, function
  `guard_address_delete_live_checkout`, index `checkout_sessions_address_idx`).
  The guard is SECURITY INVOKER, so its EXISTS runs under
  `checkout_sessions_select_own` RLS as the customer. That is sound only while
  a session's address always belongs to the session's customer, which the
  effective `compute_order_snapshot` enforces (`where id = p_address_id and
customer_id = p_customer`) and `authenticated` holds only SELECT on
  `checkout_sessions`. Unexercised: the `order_id is null` clause.
- `comp_members_test.sql` covers `20260826090000`, `20260826100000`,
  `20260826110000`, `20260827100000`, `20260827110000`, and exercises the
  effective `place_order`, `compute_order_snapshot`,
  `insert_order_from_snapshot`, `begin_checkout_session`,
  `admin_set_comp_member` (4-argument form), `claim_comp_membership` (via
  `handle_new_user`, the phone-confirmed trigger and `mark_phone_verified`)
  and `anonymize_account_data`. Not called: `admin_list_comp_members`,
  `admin_list_comp_member_audit` (existence only, case 1).
- `coupon_code_identity_guard_test.sql` covers `20260810100500`
  (`guard_used_coupon_identity`). Not exercised: case/space normalization, and
  a referenced coupon whose `usage_count` is 0.
- `customer_push_device_counts_test.sql` covers `20261010120000`
  (`customer_push_device_counts`). It restores the production
  `jwt_has_aal2` body from `20260810142000` inside its transaction.
- For DBM readers: the effective `finalize_checkout_session` still carries a
  comment about "the Tap charge window" although Tap code was removed; not
  checked further here.
