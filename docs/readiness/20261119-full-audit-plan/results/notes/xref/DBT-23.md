# DBT-23 cross-references

## Suites to migrations

| Suite                                  | Migrations and objects it exercises                                                                                                                                                                                                   |
| -------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| `server_input_bounds_test.sql`         | `20261005120000_server_input_bounds`: `place_customer_order` (quantity cap, phone gate, open and hourly limits, advisory lock), `enforce_profile_text_bounds`, `handle_new_user`, `enforce_address_bounds`, `address_description_is_usable`, storage policies `*_admin_delete_select`, `app_settings.order_limit_*` CHECKs; also `admin_set_user_role`, `comp_members` |
| `staff_access_directory_test.sql`      | `20260810141000_staff_access_directory`: `admin_search_role_candidates`, `admin_list_role_change_audit`; `20260810140000`: `admin_set_user_role`, `role_change_audit` FK SET NULL                                                        |
| `staff_account_deletion_test.sql`      | `20261002120000_staff_actor_fk_set_null`: actor FKs on `branch_delivery_requests`, `branch_reference_entries`, `branch_reference_reveals`; calls `request_branch_delivery_pause`, `resolve_branch_delivery_request`, `admin_upsert_branch_reference`, `branch_reference_reveal` |
| `staff_mfa_aal2_test.sql`              | `20260810142000_staff_mfa_aal2`: `aal_claim_satisfies_staff_mfa`, the text of `is_admin`/`is_staff`, EXECUTE on `jwt_has_aal2` and the parser                                                                                         |
| `staff_role_administration_test.sql`   | `20260810140000_staff_role_administration`: `admin_set_user_role`, `admin_list_staff`, `role_change_audit` RLS policy and FK                                                                                                          |

## For other packages

- SQH-01: `harness.sql` replaces `auth.uid()`, `current_app_role()` and
  `jwt_has_aal2()` after the chain, so no suite can see the chain bodies of
  those three (F-DBT-23-001). `bootstrap.sql:229` grants `authenticated` DML on
  `auth.users` (F-DBT-23-008).
- `ops_roles_test.sql:57-67` uses the same comment-satisfiable `position()`
  wiring check as `staff_mfa_aal2_test.sql` (F-DBT-23-002).
- DBM package for `20260810141000_staff_access_directory` (or its latest
  redefinition of `admin_search_role_candidates`): unescaped `ilike` wildcards
  (F-DBT-23-006).
- Untested in this package: the post-lock `is_admin()` re-read in
  `admin_set_user_role`; the `preparing`/`ready`/`out_for_delivery` arms of the
  open-order count; the live read of `order_limit_per_hour`.
