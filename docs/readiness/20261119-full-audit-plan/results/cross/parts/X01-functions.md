# X01 access control, part "functions"

- Check: X01 (PLAN.md §6), part "functions": every function in the
  application schemas, its security mode, `search_path`, EXECUTE grants and
  gate; trigger functions; pg_cron job commands.
- Pinned commit: `fe53628`. Database: clone `x01fn_1` of
  `sma_chain_template`, dropped at the end. Nothing live was read or written.
- Phase 1 findings are cited by ID and not re-reported.

## Incident: this part reformatted 471 tracked files, not yet restored

At 21:50:40-21:50:50 UTC a shell variable holding this file's path was empty
in one command, so `npx prettier --write ""` ran from the working-copy root and
reformatted **471 tracked files** outside `results/` (whitespace and
line-wrapping only; `git diff --ignore-all-space --stat` still shows 464 files
because Prettier also re-wraps lines). No product file content was otherwise
changed, nothing was staged, committed or pushed, and no file under `results/`
was touched (`*.md` is in `.prettierignore`; `git status` lists none there).
Every one of the 471 has an mtime inside that ten-second window, so none
carries anyone else's work.

**Restoring them was refused by this session's permission classifier**, so the
working copy is dirty and `verify-coverage.mjs` will report `STALE LEDGER`
until someone restores them. The list is in
`/tmp/claude-0/-home-user-SMA/48832ff8-63af-53d9-ba9e-919f6c86d312/scratchpad/x01fn/clobbered.lst`
(NUL-separated, from `git diff --name-only -z`). Restore with, from the working
copy root: `xargs -0 git restore --worktree -- < <that file>`, then confirm
`git status --porcelain` lists only untracked files under `results/`. None of
the measurements in this part depend on those files: they were taken from the
database clone, and every quoted source line was read before 21:50.

## Method

1. **Clone, then undo the harness.** `createdb -T sma_chain_template x01fn_1`.
   The template is NOT the effective schema for the identity helpers:
   `.github/sql-ci/harness.sql` is applied after the chain and replaces
   `auth.uid()` (`:14`, reads `test.auth_uid` first), `public.current_app_role()`
   (`:31`, honours `test.is_admin` / `test.is_staff`) and
   `public.jwt_has_aal2()` (`:61`, returns `true`). On the template, every
   admin is AAL2 regardless of the JWT. Before measuring anything, the clone
   got back the migration definitions: `current_app_role()` from
   `20260707120100_profiles.sql:27-32`, `jwt_has_aal2()` from
   `20260810142000_staff_mfa_aal2.sql:23-30`, and `auth.uid()` from
   `.github/sql-ci/bootstrap.sql:189-200`. `create or replace` keeps the ACL;
   afterwards `has_function_privilege` still reports `current_app_role` and
   `jwt_has_aal2` not executable by `anon` or `authenticated` (as the chain
   left them). Other X01 parts measuring on the template should do the same;
   this is the effect F-SQH-01-006 describes for the suites.
2. **Enumerate** from `pg_proc` for schemas `public`, `auth`, `storage`,
   `vault`, `cron`, `net`: identity arguments, return type, `prosecdef`,
   `proconfig` `search_path`, PUBLIC grant from `aclexplode`, and
   `has_function_privilege` for `anon`, `authenticated`, `service_role`.
   `extensions` (812 functions, PostGIS and friends) is third-party and out of
   this part; `select count(*) … where prosecdef` there returned **0**.
3. **Gate markers** by regex over `prosrc`: `is_admin(`, `is_staff(`,
   `is_branch_operator(`, `is_call_center(`, `is_ops_operator(`,
   `jwt_has_aal2|aal_claim`, `auth.uid()`, plus reach markers `net.http_`,
   `vault.`, `secret_config`. Markers say what a body mentions, not where; the
   gate placement for every client-callable writer was read by hand (below).
4. **Sweep: call every one of the 240 `public` functions** with all-NULL
   typed arguments as eight personas, each in one transaction that is rolled
   back, each call wrapped in a helper `x01.try(sql)` (invoker, created only
   in the clone) that returns `OK:<value>` or `<SQLSTATE>:<message>` as a
   value. Personas, all with real `profiles` rows and JWT claims through
   `request.jwt.claims` (the shape the restored `auth.uid()` reads): `anon`;
   customer A (`customer`, aal1); branch operator of branch 1
   (`branch_staff` + `staff_branch_assignments`, aal1); call centre (aal1);
   accountant (aal2); admin at aal1; admin at aal2; `service_role`.
5. **Targeted cross-boundary probes** with real ids: a second customer's
   order, address and push token; a delivery request and a secret
   branch-reference entry on branch 2 (created through
   `admin_upsert_branch_reference` as admin aal2, value a dummy string).
6. **Gate-before-effect check**: for each client-callable DEFINER function,
   the first `insert into` / `update public.` / `delete from` / `for update`
   position against the first gate call position, comments stripped; every hit
   read by hand.
7. **Dynamic SQL**: `prosrc ~* '\mexecute\s'` over all `public` functions.
8. **Unqualified relation names** (the `pg_temp` shadowing question raised
   by F-DBM-33-006): regex `\m(?:from|join|update|into)\s+([a-z_]+)\M(?!\.)`
   restricted to names of `public` tables and views. The regex matched the
   known positive `select 1 from profiles p` and then found **0** hits across
   all 240 bodies.
9. **Triggers and cron**: `pg_trigger` (non-internal) joined to `pg_proc`;
   `cron.job`; for each cron target, tables written and callees.
10. Compared the function names with `docs/reference/database.md` §Functions.

## Summary of the enumeration

| Measure | Count |
| --- | --- |
| Functions in `public` (signatures) | 240 (239 names; `operations_health_overall_state` has 2 overloads) |
| SECURITY DEFINER / invoker | 182 / 58 |
| `search_path` pinned | 240 of 240 (175 + 44 `public` only; 15 `public, pg_temp`; 6 add `extensions`, `vault`, `net`) |
| DEFINER executable by `service_role` only | 92 |
| DEFINER executable by `authenticated` | 90 (one is the trigger `handle_new_user`) |
| DEFINER executable by `anon` | 2: `whatsapp_login_enabled()` and the trigger `handle_new_user()` |
| Any function executable by `anon` | 16: 13 trigger functions, `address_description_is_usable`, `loyalty_next_expiry_on`, `whatsapp_login_enabled` |
| Trigger functions / trigger bindings | 46 / 93 on 44 relations (all enabled) |
| Client-callable functions containing dynamic SQL | 0 (the only `execute` is in `operations_health_snapshot_internal`, service_role only, two constant strings) |
| Client-callable functions reaching `net.http_*` | 0 |
| Function owners | all 240 owned by the chain's applying role |
| Function names in `docs/reference/database.md` not in the chain | 2 (`tap_begin_payment_attempt`, `tap_begin_session_attempt`, dropped by `20261004120000`; reported as F-SCR-02-008) |

## Client-callable DEFINER functions grouped by gate

Directly callable (89; the trigger excluded):

- **admin at AAL2 only (40):** `adjust_loyalty_points`,
  `admin_add_delivery_area`, `admin_clear_staff_branch`,
  `admin_coupon_usage_counts`, `admin_delete_branch_reference`,
  `admin_delete_delivery_area`, `admin_list_comp_member_audit`,
  `admin_list_comp_members`, `admin_list_role_change_audit`,
  `admin_list_staff`, `admin_push_state`, `admin_search_role_candidates`,
  `admin_set_comp_member`, `admin_set_order_status`, `admin_set_staff_branch`,
  `admin_set_user_role`, `admin_update_delivery_area`,
  `admin_upsert_branch_reference`, `admin_upsert_branch_working_hours`,
  `clear_branch_delivery_zone`, `clear_lazywait_mapping`,
  `customer_push_device_counts`, `delete_admin_push_subscription`,
  `import_lazywait_catalog`, `list_failed_order_refunds`,
  `list_integration_settings`, `list_payments_needing_attention`,
  `list_pos_confirmation_required`, `operations_alert_settings_update`,
  `order_integrity_acknowledge_incident`, `order_integrity_suppress_incident`,
  `reorder_categories`, `reorder_products`, `requeue_lazywait_order`,
  `resolve_account_deletion_request`, `save_admin_push_subscription`,
  `set_branch_delivery_zone`, `set_lazywait_mapping`, `set_payment_settings`,
  `upsert_integration_settings`.
- **staff = admin or accountant at AAL2, read-only (18):**
  `admin_lazywait_sync_monitor`, `admin_list_orders`,
  `admin_list_orders_for_range`, `admin_list_orders_with_items`,
  `admin_loyalty_stats`, `admin_order_stats`, `caller_can_read_order` (also
  the order's own customer), `lazywait_mapping_status`,
  `operations_alert_settings_get`, `operations_alert_timeline`,
  `operations_alerts_admin_summary`, `operations_alerts_list`,
  `operations_digest_list`, `operations_digest_preview`,
  `operations_health_summary`, `order_integrity_admin_summary`,
  `order_integrity_incident_timeline`, `order_integrity_list_incidents`.
  The sweep confirms the accountant succeeds only on these: every
  client-callable DEFINER function whose body inserts, updates or deletes is
  gated by `is_admin()`, an ops predicate, or the caller's own `auth.uid()`
  (customer paths); none by `is_staff()`.
- **admin, or branch operator / call centre WITHOUT AAL2 (15):**
  `branch_reference_reveal`, `cancel_branch_delivery_request`,
  `request_branch_delivery_pause`, `set_product_snooze`,
  `clear_product_snooze`, `set_modifier_snooze`, `clear_modifier_snooze`,
  `set_variant_snooze`, `clear_variant_snooze` (branch operator, scoped to
  the assigned branch); `set_branch_delivery_pause`,
  `clear_branch_delivery_pause`, `set_delivery_area_disabled`,
  `clear_delivery_area_disabled`, `resolve_branch_delivery_request` (call
  centre, every branch); `is_ops_operator` (helper). The no-MFA carve-out is
  an owner decision recorded at
  `20260820100500_ops_branch_scoping.sql:14-26`, which limits these
  predicates to "branch availability and branch delivery state". Tables these
  bodies write: `branch_*_availability`, `branches` (only
  `delivery_temporarily_closed`, `delivery_closed_until`),
  `branch_delivery_areas`, `branch_delivery_requests`,
  `branch_reference_reveals`. The one item outside the stated radius is the
  credential reveal, already F-DBM-13-004; the call-centre reach is
  F-DBM-14-008 and F-DBM-14-001.
- **caller identity from `auth.uid()` (10):** `begin_checkout_session`,
  `compute_campaign_discount`, `current_staff_branch_id`,
  `deactivate_push_device`, `export_my_data`, `is_branch_operator`,
  `place_customer_order`, `preview_loyalty_points`, `register_push_device`,
  `request_customer_pos_resend`. Each sets its customer from `auth.uid()`
  (`v_customer uuid := auth.uid();` in `begin_checkout_session` and
  `preview_loyalty_points`, `v_uid uuid := auth.uid();` in
  `place_customer_order` and `export_my_data`); the address is then matched
  with `where id = p_address_id and customer_id = p_customer` in
  `compute_order_snapshot` and `customer_id = v_customer` in `place_order`.
- **role helpers (2):** `is_admin`, `is_staff`.
- **no caller check (4):** `is_call_center` (answers about the caller),
  `point_in_active_delivery_zone` (active zones are already readable by
  `anon` through policy `bdz_select_active_public`), `validate_coupon`
  (F-DBM-01-011, F-DBM-01-012), `whatsapp_login_enabled` (answers whether
  the WhatsApp sign-in is configured, including whether its access token and
  hook secret are non-empty; it returns one boolean the sign-in screen needs).

## Identity-shaped arguments

Every function with a `p_customer…`, `p_user_id` or `p_actor` argument:
`adjust_loyalty_points`, `admin_clear_staff_branch`, `admin_set_comp_member`,
`admin_set_staff_branch`, `admin_set_user_role` and
`save_admin_push_subscription` are client-callable and gated on `is_admin()`
(probe: customer, branch operator, call centre and admin at aal1 all get
`42501` from `admin_set_user_role(auth.uid(),'admin',…)` and
`adjust_loyalty_points(auth.uid(),1000,…)`). `anonymize_account_data`,
`claim_comp_membership`, `compute_order_snapshot`,
`create_account_deletion_request`, `has_active_account_deletion`,
`insert_order_from_snapshot`, `mark_phone_verified` and
`record_admin_action` are `service_role` only: their trust in the id is the
calling Edge Function's responsibility (X01 Edge Function part).

## Client-callable wrappers over service-only functions

Found by matching `public.<name>(` in each client-callable body against the
service-only set: `begin_checkout_session` and `preview_loyalty_points` call
`compute_order_snapshot`; `begin_checkout_session` also calls
`insert_order_from_snapshot`; `place_customer_order` calls `place_order`;
`cancel_branch_delivery_request`, `request_branch_delivery_pause` and
`resolve_branch_delivery_request` call `emit_ops_change_event`;
`handle_new_user` calls `claim_comp_membership` only when
`new.phone_confirmed_at is not null`; the rest are admin- or staff-gated
readers (`normalize_ksa_e164`, `import_lazywait_addon_groups`,
`payments_needing_attention_internal`, `operations_alert_settings_safe`,
`operations_digest_build`, `operations_health_snapshot_internal`,
`order_integrity_health_summary`, `customer_pos_resend_window`). In each
customer wrapper the identity passed down is `auth.uid()`, not an argument.

## Cross-boundary results

Outcomes are values returned by `x01.try` (SQLSTATE, or `OK` and the value).
Every row ran in a transaction that was rolled back.

## Sweep of all 240 functions with NULL arguments

Count of outcomes per persona (`42804` is the trigger functions refused in a
`FROM` clause; called as `select f()` they return `0A000` "trigger functions
can only be called as triggers"):

| Persona | OK | 42501 | 42804 | other |
| --- | --- | --- | --- | --- |
| anon | 3 | 191 | 46 | 0 |
| customer A | 27 | 160 | 46 | 7 (`22004`, `P0001`, `P0002`) |
| branch operator | 27 | 160 | 46 | 7 |
| call centre | 27 | 155 | 46 | 12 (`22004` from the five call-centre functions) |
| accountant aal2 | 41 | 143 | 46 | 10 |
| admin aal1 | 27 | 160 | 46 | 7 |
| admin aal2 | 58 | 91 | 46 | 45 |
| service_role | 92 | 70 | 46 | 32 |

- **Admin at aal1 produced the same outcome code as customer A on every one of
  the 240 functions** (`diff` of the two outcome columns is empty). The AAL2
  requirement holds on the restored helpers.
- The branch operator's outcomes equal the customer's with NULL arguments,
  because `is_branch_operator(NULL)` is false; branch-scoped behaviour is in
  the probe table.
- The anon `OK` set is exactly the three non-trigger functions `anon` may
  execute. Every other non-trigger function returned `42501` to anon.
- `service_role` gets `42501` from 70 bodies: 69 call `is_admin()` or
  `is_staff()`, which are false without a staff JWT, and `export_my_data`
  refuses a call with no `auth.uid()`. That is the gate working, not a grant
  gap: `service_role` holds EXECUTE on all 240.

## Targeted probes

| Probe | anon | customer A | branch-1 operator | call centre | accountant AAL2 | admin AAL1 | admin AAL2 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| branch_reference_reveal(other branch) | 42501 | 42501 | 42501 | 42501 | 42501 | 42501 | OK json |
| branch_reference_reveal(random id) | 42501 | P0002 | P0002 | P0002 | P0002 | P0002 | P0002 |
| branch_reference_reveal(own branch) | 42501 | 42501 | OK true | 42501 | 42501 | 42501 | OK true |
| set_product_snooze(other branch) | 42501 | 42501 | 42501 | 42501 | 42501 | 42501 | OK json |
| set_product_snooze(own branch) | 42501 | 42501 | OK true | 42501 | 42501 | 42501 | OK true |
| clear_product_snooze(other branch) | 42501 | 42501 | 42501 | 42501 | 42501 | 42501 | OK json |
| set_modifier_snooze(other branch) | 42501 | 42501 | 42501 | 42501 | 42501 | 42501 | OK json |
| set_variant_snooze(other branch, random variant) | 42501 | 42501 | 42501 | 42501 | 42501 | 42501 | P0002 |
| request_branch_delivery_pause(other branch) | 42501 | 42501 | 42501 | 42501 | 42501 | 42501 | 23505 |
| request_branch_delivery_pause(own branch) | 42501 | 42501 | OK true | 42501 | 42501 | 42501 | OK true |
| cancel_branch_delivery_request(other branch) | 42501 | 42501 | 42501 | 42501 | 42501 | 42501 | OK json |
| cancel_branch_delivery_request(random id) | 42501 | P0002 | P0002 | P0002 | P0002 | P0002 | P0002 |
| resolve_branch_delivery_request(other branch) | 42501 | 42501 | 42501 | OK json | 42501 | 42501 | 22023 |
| set_branch_delivery_pause(any branch) | 42501 | 42501 | 42501 | OK true | 42501 | 42501 | OK true |
| set_delivery_area_disabled(random) | 42501 | 42501 | 42501 | P0002 | 42501 | 42501 | P0002 |
| caller_can_read_order(other customer) | 42501 | OK false | OK false | OK false | OK true | OK false | OK true |
| request_customer_pos_resend(other customer) | 42501 | P0002 | P0002 | P0002 | P0002 | P0002 | P0002 |
| deactivate_push_device(other token) | 42501 | OK null | OK null | OK null | OK null | OK null | OK null |
| preview_loyalty_points(other customer's address) | 42501 | P0001 | P0001 | P0001 | P0001 | P0001 | P0001 |
| place_customer_order(other customer's address) | 42501 | P0001 | P0001 | P0001 | P0001 | P0001 | P0001 |
| export_my_data(scope) | 42501 | OK 0 | OK 0 | OK 0 | OK 0 | OK 0 | OK 0 |
| admin_list_orders | 42501 | 42501 | 42501 | 42501 | OK json | 42501 | OK json |
| admin_lazywait_sync_monitor | 42501 | 42501 | 42501 | 42501 | OK json | 42501 | OK json |
| lazywait_mapping_status | 42501 | 42501 | 42501 | 42501 | OK json | 42501 | OK json |
| list_integration_settings | 42501 | 42501 | 42501 | 42501 | 42501 | 42501 | OK 6 |
| operations_alert_settings_update | 42501 | 42501 | 42501 | 42501 | 42501 | 42501 | OK json |
| order_integrity_list_incidents | 42501 | 42501 | 42501 | 42501 | OK json | 42501 | OK json |
| admin_set_user_role(self to admin) | 42501 | 42501 | 42501 | 42501 | 42501 | 42501 | 22023 |
| adjust_loyalty_points(self +1000) | 42501 | 42501 | 42501 | 42501 | 42501 | 42501 | OK row |
| point_in_active_delivery_zone | 42501 | OK false | OK false | OK false | OK false | OK false | OK false |
| whatsapp_login_enabled | OK false | OK false | OK false | OK false | OK false | OK false | OK false |
| trigger fn direct (handle_new_user) | 0A000 | 0A000 | 0A000 | 0A000 | 0A000 | 0A000 | 0A000 |
| trigger fn direct (set_order_number) | 0A000 | 0A000 | 0A000 | 0A000 | 0A000 | 0A000 | 0A000 |

Notes on the probe table:

- "Other branch" means branch 2, for which the branch operator holds no
  assignment. The branch operator was refused (`42501`) on every branch-2
  write and reveal, and succeeded on branch 1. The call centre was refused on
  every branch-scoped operator action and succeeded on the delivery-state
  actions for any branch (by design; F-DBM-14-008).
- `deactivate_push_device` on the second customer's token returns `void` for
  every persona; a superuser read in the same transaction afterwards showed
  the row still owned by that customer and `is_active = true`. The same token
  passed to `register_push_device` by customer A moved the row to customer A
  (`customer_id` read back as A, `promos_enabled` true): that is
  F-DBM-04-006, reproduced.
- `place_customer_order` and `preview_loyalty_points` with the second
  customer's address id: with customer A's `phone_verified` set true in the
  same transaction, `place_customer_order(…, 'cash')` returned `P0001`
  "Delivery address not found for this customer", as `preview_loyalty_points`
  did for every persona except the call centre, whose row reads "Delivery is
  currently closed for this branch." because its earlier probe in the same
  transaction had closed branch 2's delivery.
  `begin_checkout_session` stops earlier at "Online payment is not
  available".
- `request_customer_pos_resend` on another customer's order and on a
  nonexistent id both return `P0002` "Order not found": no existence oracle
  there, although the body takes `for update` on the row before comparing
  owners (the lock ends with the error).
- `caller_can_read_order` is `true` for staff (accountant, admin aal2) and
  `false` for the other personas; for a customer it is `false` for both
  another customer's order and a missing one.
- `branch_reference_reveal` and `cancel_branch_delivery_request` answer
  `P0002` for a missing id and `42501` for an existing one the caller may not
  touch: D-functions-1.

## Trigger functions

46 trigger functions; 26 are DEFINER. 13 keep EXECUTE for `anon` and
`authenticated` (`handle_new_user` and 12 invoker functions; Phase 1
F-DBM-05-008 and F-DBM-13-010 for the ones they cover). EXECUTE on a trigger
function is not a call path: as every persona, `select public.handle_new_user()`
and `select public.set_order_number()` returned `0A000` "trigger functions can
only be called as triggers", and the 46 in a `FROM` clause returned `42804`.
No trigger function calls `net.*`, `vault.*` or an `invoke_*` driver (regex
`net\.|vault\.|invoke_` over the 46 bodies: 0 hits, the same regex matches the
five drivers below), so no client write fires an outbound request. The
DEFINER trigger functions fired by client-writable tables write only audit,
event and outbox rows (`admin_action_audit`, `order_status_audit`,
`branch_availability_events`, `branch_delivery_events`,
`order_change_events`, `admin_push_outbox`, `order_refunds`) or normalise the
row; `handle_new_user` and `handle_auth_user_phone_confirmed` fire on
`auth.users`, which no client role writes in Production (the harness grants
`authenticated` write on `auth.users` only so suites can insert,
`bootstrap.sql:227-229`).

Every non-internal trigger binding (93):

| Table | Trigger | Function | Sec |
| --- | --- | --- | --- |
| `auth.users` | `on_auth_user_created` | `handle_new_user` | DEFINER |
| `auth.users` | `on_auth_user_phone_confirmed` | `handle_auth_user_phone_confirmed` | DEFINER |
| `profiles` | `set_profiles_updated_at` | `set_updated_at` | invoker |
| `profiles` | `trg_profiles_text_bounds` | `enforce_profile_text_bounds` | invoker |
| `branches` | `emit_branch_delivery_event` | `emit_branch_delivery_event` | DEFINER |
| `branches` | `normalize_branch_delivery_pause` | `normalize_branch_delivery_pause` | DEFINER |
| `branches` | `set_branches_updated_at` | `set_updated_at` | invoker |
| `branches` | `signal_delivery_change` | `signal_delivery_change` | DEFINER |
| `categories` | `audit_admin_action` | `audit_admin_table_change` | DEFINER |
| `categories` | `set_categories_updated_at` | `set_updated_at` | invoker |
| `products` | `audit_admin_action` | `audit_admin_table_change` | DEFINER |
| `products` | `set_products_updated_at` | `set_updated_at` | invoker |
| `modifier_groups` | `set_modifier_groups_updated_at` | `set_updated_at` | invoker |
| `modifiers` | `set_modifiers_updated_at` | `set_updated_at` | invoker |
| `branch_product_availability` | `emit_branch_availability_event` | `emit_branch_availability_event` | DEFINER |
| `branch_product_availability` | `normalize_branch_availability` | `normalize_branch_availability` | DEFINER |
| `branch_product_availability` | `set_branch_product_availability_updated_at` | `set_updated_at` | invoker |
| `branch_product_availability` | `signal_availability_change` | `signal_availability_change` | DEFINER |
| `addresses` | `enforce_deletion_lock_addresses` | `enforce_account_deletion_lock` | DEFINER |
| `addresses` | `set_addresses_updated_at` | `set_updated_at` | invoker |
| `addresses` | `trg_addresses_bounds` | `enforce_address_bounds` | invoker |
| `addresses` | `trg_addresses_guard_live_checkout` | `guard_address_delete_live_checkout` | invoker |
| `addresses` | `trg_addresses_require_description` | `enforce_address_description` | invoker |
| `addresses` | `trg_addresses_single_default` | `enforce_single_default_address` | invoker |
| `coupons` | `audit_admin_action` | `audit_admin_table_change` | DEFINER |
| `coupons` | `guard_used_coupon_identity` | `guard_used_coupon_identity` | DEFINER |
| `coupons` | `set_coupons_updated_at` | `set_updated_at` | invoker |
| `orders` | `aa_normalize_known_pos_failure_for_manual_resend` | `normalize_known_pos_failure_for_manual_resend` | invoker |
| `orders` | `audit_order_status_change` | `audit_order_status_change` | DEFINER |
| `orders` | `emit_orders_change_event` | `emit_order_change_event` | DEFINER |
| `orders` | `enforce_customer_manual_resend_limit` | `enforce_customer_manual_resend_limit` | invoker |
| `orders` | `enforce_deletion_lock_orders` | `enforce_account_deletion_lock` | DEFINER |
| `orders` | `enforce_orders_refund_transition` | `enforce_refund_state_transition` | invoker |
| `orders` | `open_orders_refund_record` | `open_order_refund_record` | DEFINER |
| `orders` | `set_orders_lazywait_initial_sync` | `set_lazywait_initial_sync` | invoker |
| `orders` | `set_orders_number` | `set_order_number` | invoker |
| `orders` | `set_orders_refund_enrollment` | `set_order_refund_enrollment` | invoker |
| `orders` | `set_orders_updated_at` | `set_updated_at` | invoker |
| `orders` | `set_pos_sync_deadline` | `set_pos_sync_deadline` | invoker |
| `orders` | `trg_orders_note_length` | `enforce_order_note` | invoker |
| `order_items` | `trg_enforce_order_item_note` | `enforce_order_item_note` | invoker |
| `order_items` | `validate_new_order_item_modifiers_on_item` | `enforce_new_order_item_modifier_contract` | DEFINER |
| `order_item_modifiers` | `validate_new_order_item_modifiers_on_modifier` | `enforce_new_order_item_modifier_contract` | DEFINER |
| `app_settings` | `audit_admin_action` | `audit_admin_table_change` | DEFINER |
| `app_settings` | `set_app_settings_loyalty_expiry_next_run` | `set_loyalty_expiry_next_run` | invoker |
| `app_settings` | `set_app_settings_updated_at` | `set_updated_at` | invoker |
| `loyalty_transactions` | `set_loyalty_transactions_safe_reason` | `set_loyalty_safe_reason` | invoker |
| `integration_settings` | `set_integration_settings_updated_at` | `set_updated_at` | invoker |
| `payment_records` | `set_payment_records_updated_at` | `set_updated_at` | invoker |
| `payment_records` | `stamp_payment_record_ts` | `stamp_payment_record_ts` | invoker |
| `branch_delivery_zones` | `set_branch_delivery_zones_updated_at` | `set_updated_at` | invoker |
| `otp_challenges` | `set_otp_challenges_updated_at` | `set_updated_at` | invoker |
| `homepage_banners` | `set_homepage_banners_updated_at` | `set_updated_at` | invoker |
| `legal_documents` | `set_legal_documents_updated_at` | `set_updated_at` | invoker |
| `checkout_sessions` | `enforce_deletion_lock_checkout_sessions` | `enforce_account_deletion_lock` | DEFINER |
| `checkout_sessions` | `set_checkout_sessions_updated_at` | `set_updated_at` | invoker |
| `checkout_sessions` | `trg_checkout_sessions_note_length` | `enforce_order_note` | invoker |
| `push_devices` | `enforce_deletion_lock_push_devices` | `enforce_account_deletion_lock` | DEFINER |
| `push_devices` | `set_push_devices_updated_at` | `set_updated_at` | invoker |
| `notification_log` | `normalize_manual_pos_sync_notification` | `normalize_manual_pos_sync_notification` | invoker |
| `notification_log` | `set_notification_log_updated_at` | `set_updated_at` | invoker |
| `account_deletion_requests` | `set_account_deletion_requests_updated_at` | `set_updated_at` | invoker |
| `operations_alert_settings` | `set_operations_alert_settings_updated_at` | `set_updated_at` | invoker |
| `operations_alert_state` | `set_operations_alert_state_updated_at` | `set_updated_at` | invoker |
| `operations_alert_outbox` | `set_operations_alert_outbox_updated_at` | `set_updated_at` | invoker |
| `order_refunds` | `set_order_refunds_updated_at` | `set_updated_at` | invoker |
| `campaigns` | `set_campaigns_updated_at` | `set_updated_at` | invoker |
| `staff_branch_assignments` | `set_staff_branch_assignments_updated_at` | `set_updated_at` | invoker |
| `branch_availability_events` | `admin_push_enqueue_availability` | `admin_push_enqueue_availability` | DEFINER |
| `branch_delivery_areas` | `emit_delivery_area_event` | `emit_delivery_area_event` | DEFINER |
| `branch_delivery_areas` | `normalize_delivery_area` | `normalize_delivery_area` | DEFINER |
| `branch_delivery_areas` | `set_branch_delivery_areas_updated_at` | `set_updated_at` | invoker |
| `branch_delivery_areas` | `signal_area_change` | `signal_area_change` | DEFINER |
| `branch_working_hours` | `set_branch_working_hours_updated_at` | `set_updated_at` | invoker |
| `branch_delivery_events` | `admin_push_enqueue_delivery` | `admin_push_enqueue_delivery` | DEFINER |
| `branch_modifier_availability` | `emit_modifier_availability_event` | `emit_modifier_availability_event` | DEFINER |
| `branch_modifier_availability` | `normalize_modifier_availability` | `normalize_modifier_availability` | DEFINER |
| `branch_modifier_availability` | `set_branch_modifier_availability_updated_at` | `set_updated_at` | invoker |
| `branch_modifier_availability` | `signal_modifier_availability_change` | `signal_modifier_availability_change` | DEFINER |
| `product_variants` | `audit_admin_action` | `audit_admin_table_change` | DEFINER |
| `product_variants` | `set_product_variants_updated_at` | `set_updated_at` | invoker |
| `comp_members` | `set_comp_members_updated_at` | `set_updated_at` | invoker |
| `loyalty_multipliers` | `set_loyalty_multipliers_updated_at` | `set_updated_at` | invoker |
| `branch_variant_availability` | `emit_variant_availability_event` | `emit_variant_availability_event` | DEFINER |
| `branch_variant_availability` | `normalize_variant_availability` | `normalize_variant_availability` | DEFINER |
| `branch_variant_availability` | `set_branch_variant_availability_updated_at` | `set_updated_at` | invoker |
| `branch_variant_availability` | `signal_variant_availability_change` | `signal_variant_availability_change` | DEFINER |
| `admin_push_subscriptions` | `set_admin_push_subscriptions_updated_at` | `set_updated_at` | invoker |
| `admin_push_outbox` | `set_admin_push_outbox_updated_at` | `set_updated_at` | invoker |
| `order_status_audit` | `append_only_rows` | `audit_rows_are_append_only` | invoker |
| `order_status_audit` | `append_only_truncate` | `audit_rows_are_append_only` | invoker |
| `admin_action_audit` | `append_only_rows` | `audit_rows_are_append_only` | invoker |
| `admin_action_audit` | `append_only_truncate` | `audit_rows_are_append_only` | invoker |

## pg_cron jobs

| # | Job | Schedule | Command | Target's reach |
| --- | --- | --- | --- | --- |
| 1 | `account-deletion-processor` | every minute | `select public.invoke_account_deletion_processor();` | `net.http_post` to the project URL in Vault `account_deletion_project_url`, secret from Vault `account_deletion_process_secret` |
| 2 | `lazywait-sync` | every minute | `select public.invoke_lazywait_sync_processor();` | writes `lazywait_sync_requests`; reads `net._http_response`; `net.http_post` to Vault `lazywait_sync_project_url` + `/functions/v1/lazywait-sync` with header `x-sync-secret` = `integration_settings.secret_config->>'sync_trigger_secret'` |
| 3 | `order-integrity-watchdog` | every 2 min | `select public.order_integrity_watchdog();` | writes `order_integrity_incidents`, `order_integrity_runs`, `order_integrity_alert_outbox`; no outbound |
| 4 | `operations-alerts-evaluator` | every 5 min | `select public.operations_alerts_evaluate();` | writes `operations_alert_events`, `_runs`, `_settings`, `_state`; no outbound |
| 5 | `operations-digest-generator` | hourly | `select public.operations_digest_generate();` | writes `operations_alert_outbox`, `operations_alert_runs`, `operations_digest_runs`; no outbound |
| 6 | `payment-refund-worker` | every 5 min | `select public.invoke_payment_refund_processor();` | calls `expire_stale_order_refund_claims`; `net.http_post` to Vault `lazywait_sync_project_url` (the same project URL secret) with `secret_config->>'refund_trigger_secret'` |
| 7 | `branch-availability-sweep` | every minute | `select public.branch_availability_sweep();` | writes `branches`, `branch_delivery_areas`, `branch_*_availability`, `branch_availability_runs`; no outbound |
| 8 | `operations-alert-dispatch` | every 5 min | `select public.invoke_operations_alert_dispatch();` | `net.http_post` to Vault `operations_alert_dispatch_project_url`, secret Vault `operations_alert_dispatch_secret` |
| 9 | `loyalty-expiry` | daily 00:20 | `select public.run_loyalty_expiry();` | writes `app_settings`, `loyalty_transactions`, `profiles` (balances); no outbound |
| 10 | `otp-retention-sweep` | daily 00:40 | `select public.purge_expired_otp_records();` | deletes from `otp_challenges`, `otp_send_reservations`; no outbound |
| 11 | `admin-push-dispatch` | every minute | `select public.invoke_admin_push_dispatch();` | writes `admin_push_outbox`; `net.http_post` to Vault `admin_push_dispatch_project_url`, secret Vault `admin_push_dispatch_secret` |
| 12 | `operational-history-prune` | daily 01:10 | `select public.prune_operational_run_history();` | deletes from `operations_alert_runs`, `order_integrity_runs`; no outbound |

- **Who they run as.** Each job runs as the role in `cron.job.username`. On the
  clone that is the role that applied the chain (`root`, the harness's
  superuser), because the harness stub `cron.schedule` (`bootstrap.sql:282`)
  records the current user. In Production it is whichever role ran each
  migration's `cron.schedule`; that is a live read and **unknown** here. All
  twelve targets are SECURITY DEFINER owned by the chain owner, so they run
  with owner rights (RLS bypassed) whichever role the job uses.
- **Who can add or change a job.** On the clone `anon` and `authenticated`
  have no USAGE on schema `cron` (`has_schema_privilege` false); only
  `postgres` and `service_role` were granted it by the harness
  (`bootstrap.sql:317`). Production's pg_cron grants are not modelled by the
  harness and are **unknown** here.
- **Outbound paths from the database.** The five `invoke_*` drivers are the
  only functions that call `net.http_post`. Every destination URL comes from
  Vault (`select decrypted_secret … where name = '<…>_project_url'`), not from
  a column a console user edits, and every one posts to this project's own
  Edge Functions. All five are `service_role` only. No function calls the
  Lazywait, Moyasar, Meta or SMTP hosts directly; the database's
  ability to reach those hosts with the keys in `integration_settings` is a
  property of a SQL session holding `net.http_post`, which is X07's subject.
- **`net` and `vault` grants on the clone are harness stubs**
  (`bootstrap.sql:336-355`, `:497-532`): only `postgres` and `service_role`
  have USAGE on `net`; no client role has USAGE on `vault`. Production values
  are **unknown** here.

## Draft findings

### D-functions-1 Two client-callable DEFINER functions look the row up before authorizing, so any signed-in user can tell an existing id from a missing one

- Severity: info
- Aspect: access control (X01); information disclosure
- Where: `supabase/migrations/20260917120000_branch_reference_entries.sql:143-152` (`public.branch_reference_reveal(uuid)`); `supabase/migrations/20260916120000_branch_delivery_requests.sql:218-228` (`public.cancel_branch_delivery_request(uuid)`)
- Effective: yes (one definition each; the chain clone's bodies match these lines)
- What is wrong: both functions are granted to `authenticated` and read the target row before the role check. A missing id raises `P0002` ("Reference entry not found" / "Request not found"); an existing id on a branch the caller may not act on raises `42501`. So any signed-in caller, a customer included, learns whether a given entry or request id exists. `cancel_branch_delivery_request` also takes `for update` on the row before the check (`:218-221`); the lock is released when the `42501` aborts the call.
- Evidence: `:143-146` `select * into v_entry from public.branch_reference_entries where id = p_entry_id; if v_entry.id is null then raise exception 'Reference entry not found' using errcode = 'P0002';`, then `:150-151` `if not (public.is_admin() or public.is_branch_operator(v_entry.branch_id)) then raise exception 'Not authorized to reveal this entry' using errcode = '42501';`. `:218-228` `select branch_id, status into v_branch, v_status from public.branch_delivery_requests where id = p_request_id for update; if v_branch is null then raise exception 'Request not found' …'P0002'; … 'Not authorized to withdraw this request' …'42501'`. On the clone, as customer A (aal1): `branch_reference_reveal(<branch-2 entry>)` → `42501`, `branch_reference_reveal(gen_random_uuid())` → `P0002`; `cancel_branch_delivery_request(<branch-2 request>)` → `42501`, `cancel_branch_delivery_request(gen_random_uuid())` → `P0002`. Same split for the branch-1 operator, call centre, accountant and admin aal1 (probe table). Contrast `request_customer_pos_resend`, which answers `P0002` "Order not found" both for another customer's order and for a missing one.
- How to reproduce or confirm: on a clone with the harness helpers restored (Method step 1), create a secret entry on a branch as admin aal2 and a pending `branch_delivery_requests` row; then `set local role authenticated`, set `request.jwt.claims` to a customer's `sub` with `aal1`, and call both functions with the real id and with `gen_random_uuid()`; compare the SQLSTATEs.
- Impact: negligible today. The ids are random UUIDs, entry and request ids are already readable by the call centre and the branch's operator through the ops SELECT policies, and the oracle reveals existence only, not branch, kind, value or status. Recorded because it is the one place in the client-callable surface where the gate order differs from the "same answer for not-yours and not-found" pattern the customer functions follow, and a later function copied from these two would inherit it.
- Confidence: confirmed on the local chain (outcomes read back as values).
- Suggested fix: authorize before revealing existence, for example by folding the branch check into the lookup (`where id = p_entry_id and (is_admin() or is_branch_operator(branch_id))`) and raising one error for both cases.
- Live step implied: a migration apply (owner approval, §5); no deploy.

## Full matrix

One row per function signature. Columns: security (`DEFINER` or `invoker`);
pinned `search_path`; EXECUTE held by PUBLIC, `anon`, `authenticated`
(`auth`), `service_role` (`svc`) from `has_function_privilege` (PUBLIC from
`aclexplode`), `Y` or `-`; gate markers found in the body; and the NULL-argument
sweep outcome for anon / customer A / branch-1 operator / call centre /
accountant aal2 / admin aal1 / admin aal2 / service_role (`42804` on a
trigger function is the `FROM`-clause refusal; see Trigger functions). The 14
rows in schemas `auth`, `cron`, `net`, `storage` and `vault` are the harness's
stubs of Supabase-owned schemas, listed for completeness; they are not the
Production objects and were not swept. `auth.uid()` is shown as restored in
Method step 1.

| # | Function (identity arguments) | Returns | Sec | search_path | PUBLIC | anon | auth | svc | Gate | Sweep anon/cust/bop/cc/acct2/adm1/adm2/svc |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `auth.email()` | text | invoker | none | Y | Y | Y | Y | harness stub (not the Production object) | n/a |
| 2 | `auth.jwt()` | jsonb | invoker | none | Y | Y | Y | Y | harness stub (not the Production object) | n/a |
| 3 | `auth.role()` | text | invoker | none | Y | Y | Y | Y | harness stub (not the Production object) | n/a |
| 4 | `auth.uid()` | uuid | invoker | none | Y | Y | Y | Y | harness stub (not the Production object) | n/a |
| 5 | `cron.schedule(job_name text, schedule text, command text)` | bigint | invoker | none | Y | Y | Y | Y | harness stub (not the Production object) | n/a |
| 6 | `cron.unschedule(job_id bigint)` | boolean | invoker | none | Y | Y | Y | Y | harness stub (not the Production object) | n/a |
| 7 | `cron.unschedule(job_name text)` | boolean | invoker | none | Y | Y | Y | Y | harness stub (not the Production object) | n/a |
| 8 | `net.http_post(url text, body jsonb, params jsonb, headers jsonb, timeout_milliseconds integer)` | bigint | invoker | none | Y | Y | Y | Y | harness stub (not the Production object) | n/a |
| 9 | `public.aal_claim_satisfies_staff_mfa(p_aal text)` | boolean | invoker | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 10 | `public.address_description_is_usable(p_description text)` | boolean | invoker | public, pg_temp | Y | Y | Y | Y | none (no caller check in body) | OK/OK/OK/OK/OK/OK/OK/OK |
| 11 | `public.adjust_loyalty_points(p_customer_id uuid, p_delta integer, p_reason text)` | profiles | DEFINER | public | - | - | Y | Y | is_admin auth.uid | 42501/42501/42501/42501/42501/42501/P0001/42501 |
| 12 | `public.admin_add_delivery_area(p_branch_id uuid, p_name_ar text, p_name_en text)` | jsonb | DEFINER | public | - | - | Y | Y | is_admin | 42501/42501/42501/42501/42501/42501/22004/42501 |
| 13 | `public.admin_clear_staff_branch(p_user_id uuid)` | jsonb | DEFINER | public | - | - | Y | Y | is_admin | 42501/42501/42501/42501/42501/42501/22004/42501 |
| 14 | `public.admin_coupon_usage_counts()` | jsonb | DEFINER | public | - | - | Y | Y | is_admin | 42501/42501/42501/42501/42501/42501/OK/42501 |
| 15 | `public.admin_delete_branch_reference(p_entry_id uuid)` | jsonb | DEFINER | public | - | - | Y | Y | is_admin VAULT | 42501/42501/42501/42501/42501/42501/22004/42501 |
| 16 | `public.admin_delete_delivery_area(p_area_id uuid)` | jsonb | DEFINER | public | - | - | Y | Y | is_admin | 42501/42501/42501/42501/42501/42501/22004/42501 |
| 17 | `public.admin_lazywait_sync_monitor(p_limit integer)` | jsonb | DEFINER | public | - | - | Y | Y | is_staff | 42501/42501/42501/42501/OK/42501/OK/42501 |
| 18 | `public.admin_list_comp_member_audit(p_limit integer)` | record | DEFINER | public | - | - | Y | Y | is_admin | 42501/42501/42501/42501/42501/42501/OK/42501 |
| 19 | `public.admin_list_comp_members()` | record | DEFINER | public | - | - | Y | Y | is_admin | 42501/42501/42501/42501/42501/42501/OK/42501 |
| 20 | `public.admin_list_orders(p_limit integer)` | jsonb | DEFINER | public | - | - | Y | Y | is_staff | 42501/42501/42501/42501/OK/42501/OK/42501 |
| 21 | `public.admin_list_orders_for_range(p_from timestamp with time zone, p_to timestamp with time zone, p_branch uuid, p_max_rows integer)` | jsonb | DEFINER | public | - | - | Y | Y | is_staff | 42501/42501/42501/42501/22004/42501/22004/42501 |
| 22 | `public.admin_list_orders_with_items(p_limit integer)` | jsonb | DEFINER | public | - | - | Y | Y | is_staff | 42501/42501/42501/42501/OK/42501/OK/42501 |
| 23 | `public.admin_list_role_change_audit(p_limit integer)` | jsonb | DEFINER | public | - | - | Y | Y | is_admin | 42501/42501/42501/42501/42501/42501/OK/42501 |
| 24 | `public.admin_list_staff()` | jsonb | DEFINER | public | - | - | Y | Y | is_admin | 42501/42501/42501/42501/42501/42501/OK/42501 |
| 25 | `public.admin_loyalty_stats()` | jsonb | DEFINER | public | - | - | Y | Y | is_staff | 42501/42501/42501/42501/OK/42501/OK/42501 |
| 26 | `public.admin_order_stats()` | jsonb | DEFINER | public | - | - | Y | Y | is_staff | 42501/42501/42501/42501/OK/42501/OK/42501 |
| 27 | `public.admin_push_availability_copy(p_branch_id uuid, p_product_id uuid, p_variant_id uuid, p_minutes integer)` | jsonb | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 28 | `public.admin_push_delivery_copy(p_branch_id uuid, p_minutes integer)` | jsonb | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 29 | `public.admin_push_duration_ar(p_minutes integer)` | text | invoker | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 30 | `public.admin_push_duration_en(p_minutes integer)` | text | invoker | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 31 | `public.admin_push_enqueue_availability()` | trigger | DEFINER | public | - | - | - | Y | trigger only (direct call refused) | 42804/42804/42804/42804/42804/42804/42804/42804 |
| 32 | `public.admin_push_enqueue_delivery()` | trigger | DEFINER | public | - | - | - | Y | trigger only (direct call refused) | 42804/42804/42804/42804/42804/42804/42804/42804 |
| 33 | `public.admin_push_state(p_endpoint text)` | jsonb | DEFINER | public | - | - | Y | Y | is_admin auth.uid | 42501/42501/42501/42501/42501/42501/OK/42501 |
| 34 | `public.admin_search_role_candidates(p_query text, p_limit integer)` | jsonb | DEFINER | public | - | - | Y | Y | is_admin | 42501/42501/42501/42501/42501/42501/22023/42501 |
| 35 | `public.admin_set_comp_member(p_user_id uuid, p_active boolean, p_reason text, p_phone text)` | jsonb | DEFINER | public | - | - | Y | Y | is_admin auth.uid | 42501/42501/42501/42501/42501/42501/22023/42501 |
| 36 | `public.admin_set_order_status(p_order_id uuid, p_status order_status)` | void | DEFINER | public | - | - | Y | Y | is_admin auth.uid | 42501/42501/42501/42501/42501/42501/P0002/42501 |
| 37 | `public.admin_set_staff_branch(p_user_id uuid, p_branch_id uuid)` | jsonb | DEFINER | public | - | - | Y | Y | is_admin auth.uid | 42501/42501/42501/42501/42501/42501/22004/42501 |
| 38 | `public.admin_set_user_role(p_user_id uuid, p_role user_role, p_reason text)` | jsonb | DEFINER | public | - | - | Y | Y | is_admin auth.uid | 42501/42501/42501/42501/42501/42501/22004/42501 |
| 39 | `public.admin_update_delivery_area(p_area_id uuid, p_name_ar text, p_name_en text, p_sort_order integer)` | jsonb | DEFINER | public | - | - | Y | Y | is_admin | 42501/42501/42501/42501/42501/42501/22004/42501 |
| 40 | `public.admin_upsert_branch_reference(p_branch_id uuid, p_kind text, p_label_en text, p_label_ar text, p_value text, p_entry_id uuid, p_sort_order integer)` | jsonb | DEFINER | public | - | - | Y | Y | is_admin auth.uid VAULT | 42501/42501/42501/42501/42501/42501/22004/42501 |
| 41 | `public.admin_upsert_branch_working_hours(p_branch_id uuid, p_days jsonb)` | jsonb | DEFINER | public | - | - | Y | Y | is_admin | 42501/42501/42501/42501/42501/42501/22004/42501 |
| 42 | `public.anonymize_account_data(p_user_id uuid)` | jsonb | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/22004 |
| 43 | `public.assert_order_item_modifier_contract(p_order_item_id uuid)` | void | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/22004 |
| 44 | `public.audit_admin_table_change()` | trigger | DEFINER | public | - | - | - | Y | trigger only (direct call refused); body: auth.uid | 42804/42804/42804/42804/42804/42804/42804/42804 |
| 45 | `public.audit_order_status_change()` | trigger | DEFINER | public | - | - | - | Y | trigger only (direct call refused); body: auth.uid | 42804/42804/42804/42804/42804/42804/42804/42804 |
| 46 | `public.audit_rows_are_append_only()` | trigger | invoker | public | - | - | - | Y | trigger only (direct call refused) | 42804/42804/42804/42804/42804/42804/42804/42804 |
| 47 | `public.begin_checkout_session(p_branch_id uuid, p_order_type order_type, p_items jsonb, p_address_id uuid, p_coupon_code text, p_notes text, p_loyalty_points integer, p_idempotency_key uuid)` | checkout_sessions | DEFINER | public | - | - | Y | Y | auth.uid | 42501/P0001/P0001/P0001/P0001/P0001/P0001/28000 |
| 48 | `public.begin_lazywait_create_attempt(p_order_id uuid, p_attempt_token text)` | text | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/22004 |
| 49 | `public.begin_payment_attempt(p_order_id uuid, p_provider text, p_mode text, p_expiry_minutes integer)` | record | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/P0001 |
| 50 | `public.begin_session_attempt(p_session_id uuid, p_provider text, p_mode text, p_expiry_minutes integer)` | record | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/P0001 |
| 51 | `public.branch_availability_sweep()` | bigint | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 52 | `public.branch_reference_reveal(p_entry_id uuid)` | jsonb | DEFINER | public | - | - | Y | Y | is_admin is_branch_operator auth.uid VAULT | 42501/22004/22004/22004/22004/22004/22004/22004 |
| 53 | `public.caller_can_read_order(p_order_id uuid)` | boolean | DEFINER | public | - | - | Y | Y | is_staff auth.uid | 42501/OK/OK/OK/OK/OK/OK/OK |
| 54 | `public.cancel_branch_delivery_request(p_request_id uuid)` | jsonb | DEFINER | public | - | - | Y | Y | is_admin is_branch_operator auth.uid | 42501/22004/22004/22004/22004/22004/22004/22004 |
| 55 | `public.claim_admin_push_notifications(p_claim_token uuid, p_limit integer, p_max_attempts integer)` | record | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 56 | `public.claim_comp_membership(p_user_id uuid, p_phone text)` | boolean | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 57 | `public.claim_due_account_deletions(p_limit integer, p_lease_seconds integer)` | account_deletion_requests | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 58 | `public.claim_lazywait_sync_batch(p_limit integer)` | orders | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 59 | `public.claim_lazywait_sync_one(p_order_id uuid)` | orders | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 60 | `public.claim_operations_alert_emails(p_claim_token uuid, p_limit integer, p_lease_minutes integer, p_max_attempts integer)` | record | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/P0001 |
| 61 | `public.claim_order_refund(p_claim_token text, p_exclude_refund_ids uuid[])` | record | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/22004 |
| 62 | `public.claim_pos_sync_notification(p_order_id uuid, p_status text, p_claim_token text)` | text | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/22004 |
| 63 | `public.clear_branch_delivery_pause(p_branch_id uuid)` | jsonb | DEFINER | public | - | - | Y | Y | is_admin is_call_center | 42501/42501/42501/22004/42501/42501/22004/42501 |
| 64 | `public.clear_branch_delivery_zone(p_branch_id uuid)` | void | DEFINER | public | - | - | Y | Y | is_admin auth.uid | 42501/42501/42501/42501/42501/42501/OK/42501 |
| 65 | `public.clear_delivery_area_disabled(p_area_id uuid)` | jsonb | DEFINER | public | - | - | Y | Y | is_admin is_call_center | 42501/42501/42501/22004/42501/42501/22004/42501 |
| 66 | `public.clear_lazywait_mapping(p_entity text, p_local_id uuid)` | void | DEFINER | public | - | - | Y | Y | is_admin | 42501/42501/42501/42501/42501/42501/22023/42501 |
| 67 | `public.clear_modifier_snooze(p_branch_id uuid, p_modifier_id uuid)` | jsonb | DEFINER | public | - | - | Y | Y | is_admin is_branch_operator | 42501/42501/42501/42501/42501/42501/22004/42501 |
| 68 | `public.clear_product_snooze(p_branch_id uuid, p_product_id uuid)` | jsonb | DEFINER | public | - | - | Y | Y | is_admin is_branch_operator | 42501/42501/42501/42501/42501/42501/22004/42501 |
| 69 | `public.clear_variant_snooze(p_branch_id uuid, p_variant_id uuid)` | jsonb | DEFINER | public | - | - | Y | Y | is_admin is_branch_operator | 42501/42501/42501/42501/42501/42501/22004/42501 |
| 70 | `public.compute_campaign_discount(p_code text, p_campaign_id uuid, p_subtotal numeric, p_delivery_fee numeric, p_branch_id uuid)` | record | DEFINER | public | - | - | Y | Y | auth.uid | 42501/OK/OK/OK/OK/OK/OK/OK |
| 71 | `public.compute_order_snapshot(p_customer uuid, p_branch_id uuid, p_order_type order_type, p_items jsonb, p_address_id uuid, p_coupon_code text, p_loyalty_points integer)` | jsonb | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/P0001 |
| 72 | `public.confirm_order_payment(p_order_id uuid, p_provider text, p_provider_ref text, p_amount numeric, p_raw jsonb)` | orders | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/P0001 |
| 73 | `public.create_account_deletion_request(p_user_id uuid, p_method text)` | account_deletion_requests | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/22004 |
| 74 | `public.current_app_role()` | user_role | DEFINER | public | - | - | - | Y | grant: service_role only; body: auth.uid | 42501/42501/42501/42501/42501/42501/42501/OK |
| 75 | `public.current_staff_branch_id()` | uuid | DEFINER | public | - | - | Y | Y | auth.uid | 42501/OK/OK/OK/OK/OK/OK/OK |
| 76 | `public.customer_manual_pos_resend_eligibility(p_sync_state text, p_ref text, p_blocked_reason text, p_marker_at timestamp with time zone, p_retry_count integer, p_payment_method text, p_payment_status text, p_refund_state text)` | text | invoker | public | - | - | Y | Y | none (no caller check in body) | 42501/OK/OK/OK/OK/OK/OK/OK |
| 77 | `public.customer_order_state(p_order_type text, p_payment_method text, p_payment_status text, p_sync_state text, p_ref text, p_blocked_reason text, p_next_attempt_at timestamp with time zone, p_marker_at timestamp with time zone, p_retry_count integer, p_refund_state text)` | text | invoker | public | - | - | Y | Y | none (no caller check in body) | 42501/OK/OK/OK/OK/OK/OK/OK |
| 78 | `public.customer_pos_resend_eligibility(p_sync_state text, p_ref text, p_blocked_reason text, p_next_attempt_at timestamp with time zone, p_marker_at timestamp with time zone, p_retry_count integer, p_payment_method text, p_payment_status text, p_refund_state text)` | text | invoker | public | - | - | Y | Y | none (no caller check in body) | 42501/OK/OK/OK/OK/OK/OK/OK |
| 79 | `public.customer_pos_resend_limit()` | integer | invoker | public | - | - | Y | Y | none (no caller check in body) | 42501/OK/OK/OK/OK/OK/OK/OK |
| 80 | `public.customer_pos_resend_window()` | interval | invoker | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 81 | `public.customer_push_device_counts()` | jsonb | DEFINER | public | - | - | Y | Y | is_admin | 42501/42501/42501/42501/42501/42501/OK/42501 |
| 82 | `public.deactivate_push_device(p_token text)` | void | DEFINER | public | - | - | Y | Y | auth.uid | 42501/OK/OK/OK/OK/OK/OK/P0001 |
| 83 | `public.delete_admin_push_subscription(p_endpoint text)` | void | DEFINER | public | - | - | Y | Y | is_admin auth.uid | 42501/42501/42501/42501/42501/42501/OK/42501 |
| 84 | `public.emit_branch_availability_event()` | trigger | DEFINER | public | - | - | - | Y | trigger only (direct call refused); body: auth.uid | 42804/42804/42804/42804/42804/42804/42804/42804 |
| 85 | `public.emit_branch_delivery_event()` | trigger | DEFINER | public | - | - | - | Y | trigger only (direct call refused); body: auth.uid | 42804/42804/42804/42804/42804/42804/42804/42804 |
| 86 | `public.emit_delivery_area_event()` | trigger | DEFINER | public | - | - | - | Y | trigger only (direct call refused); body: auth.uid | 42804/42804/42804/42804/42804/42804/42804/42804 |
| 87 | `public.emit_modifier_availability_event()` | trigger | DEFINER | public | - | - | - | Y | trigger only (direct call refused); body: auth.uid | 42804/42804/42804/42804/42804/42804/42804/42804 |
| 88 | `public.emit_ops_change_event(p_branch_id uuid, p_kind text)` | void | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/23502 |
| 89 | `public.emit_order_change_event()` | trigger | DEFINER | public | - | - | - | Y | trigger only (direct call refused) | 42804/42804/42804/42804/42804/42804/42804/42804 |
| 90 | `public.emit_variant_availability_event()` | trigger | DEFINER | public | - | - | - | Y | trigger only (direct call refused); body: auth.uid | 42804/42804/42804/42804/42804/42804/42804/42804 |
| 91 | `public.enforce_account_deletion_lock()` | trigger | DEFINER | public | - | - | - | Y | trigger only (direct call refused) | 42804/42804/42804/42804/42804/42804/42804/42804 |
| 92 | `public.enforce_address_bounds()` | trigger | invoker | public, pg_temp | - | - | - | Y | trigger only (direct call refused) | 42804/42804/42804/42804/42804/42804/42804/42804 |
| 93 | `public.enforce_address_description()` | trigger | invoker | public, pg_temp | Y | Y | Y | Y | trigger only (direct call refused) | 42804/42804/42804/42804/42804/42804/42804/42804 |
| 94 | `public.enforce_customer_manual_resend_limit()` | trigger | invoker | public | Y | Y | Y | Y | trigger only (direct call refused) | 42804/42804/42804/42804/42804/42804/42804/42804 |
| 95 | `public.enforce_new_order_item_modifier_contract()` | trigger | DEFINER | public | - | - | - | Y | trigger only (direct call refused) | 42804/42804/42804/42804/42804/42804/42804/42804 |
| 96 | `public.enforce_order_item_note()` | trigger | invoker | public, pg_temp | - | - | - | Y | trigger only (direct call refused) | 42804/42804/42804/42804/42804/42804/42804/42804 |
| 97 | `public.enforce_order_note()` | trigger | invoker | public, pg_temp | - | - | - | Y | trigger only (direct call refused) | 42804/42804/42804/42804/42804/42804/42804/42804 |
| 98 | `public.enforce_profile_text_bounds()` | trigger | invoker | public, pg_temp | - | - | - | Y | trigger only (direct call refused) | 42804/42804/42804/42804/42804/42804/42804/42804 |
| 99 | `public.enforce_refund_state_transition()` | trigger | invoker | public | Y | Y | Y | Y | trigger only (direct call refused) | 42804/42804/42804/42804/42804/42804/42804/42804 |
| 100 | `public.enforce_single_default_address()` | trigger | invoker | public, pg_temp | Y | Y | Y | Y | trigger only (direct call refused) | 42804/42804/42804/42804/42804/42804/42804/42804 |
| 101 | `public.expire_stale_order_refund_claims(p_stale_after interval)` | integer | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 102 | `public.export_my_data()` | jsonb | DEFINER | public | - | - | Y | Y | auth.uid | 42501/OK/OK/OK/OK/OK/OK/42501 |
| 103 | `public.finalize_admin_push_notification(p_id bigint, p_claim_token uuid, p_status text, p_error_safe text, p_max_attempts integer)` | boolean | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 104 | `public.finalize_checkout_session(p_session_id uuid, p_provider text, p_provider_ref text, p_amount numeric, p_currency text, p_raw jsonb, p_card_scheme text, p_card_last4 text)` | orders | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/P0001 |
| 105 | `public.finalize_operations_alert_email(p_id uuid, p_claim_token uuid, p_status text, p_error_safe text)` | text | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 106 | `public.finalize_order_refund(p_refund_id uuid, p_claim_token text, p_status text, p_provider_ref text, p_failure_code text, p_error_safe text)` | boolean | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 107 | `public.finalize_pos_sync_notification(p_order_id uuid, p_status text, p_claim_token text, p_send_status text, p_targeted integer, p_sent integer, p_failed integer, p_deactivated integer)` | boolean | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 108 | `public.guard_address_delete_live_checkout()` | trigger | invoker | public, pg_temp | Y | Y | Y | Y | trigger only (direct call refused) | 42804/42804/42804/42804/42804/42804/42804/42804 |
| 109 | `public.guard_used_coupon_identity()` | trigger | DEFINER | public | - | - | - | Y | trigger only (direct call refused) | 42804/42804/42804/42804/42804/42804/42804/42804 |
| 110 | `public.handle_auth_user_phone_confirmed()` | trigger | DEFINER | public | - | - | - | Y | trigger only (direct call refused) | 42804/42804/42804/42804/42804/42804/42804/42804 |
| 111 | `public.handle_new_user()` | trigger | DEFINER | public | Y | Y | Y | Y | trigger only (direct call refused) | 42804/42804/42804/42804/42804/42804/42804/42804 |
| 112 | `public.has_active_account_deletion(p_user_id uuid)` | boolean | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 113 | `public.import_lazywait_addon_groups()` | jsonb | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 114 | `public.import_lazywait_catalog()` | jsonb | DEFINER | public | - | - | Y | Y | is_admin | 42501/42501/42501/42501/42501/42501/OK/42501 |
| 115 | `public.insert_order_from_snapshot(p_customer uuid, p_snapshot jsonb, p_payment_method text, p_payment_status text, p_idempotency_key uuid, p_payment_provider text)` | orders | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/23502 |
| 116 | `public.invoke_account_deletion_processor()` | bigint | DEFINER | public, vault, extensions, net | - | - | - | Y | grant: service_role only; body: NET VAULT | 42501/42501/42501/42501/42501/42501/42501/P0001 |
| 117 | `public.invoke_admin_push_dispatch()` | bigint | DEFINER | public | - | - | - | Y | grant: service_role only; body: NET VAULT | 42501/42501/42501/42501/42501/42501/42501/OK |
| 118 | `public.invoke_lazywait_sync_processor()` | bigint | DEFINER | public, vault, extensions, net | - | - | - | Y | grant: service_role only; body: NET VAULT SECRET_CONFIG | 42501/42501/42501/42501/42501/42501/42501/OK |
| 119 | `public.invoke_operations_alert_dispatch()` | bigint | DEFINER | public | - | - | - | Y | grant: service_role only; body: NET VAULT | 42501/42501/42501/42501/42501/42501/42501/OK |
| 120 | `public.invoke_payment_refund_processor()` | bigint | DEFINER | public, vault, extensions, net | - | - | - | Y | grant: service_role only; body: NET VAULT SECRET_CONFIG | 42501/42501/42501/42501/42501/42501/42501/OK |
| 121 | `public.is_admin()` | boolean | DEFINER | public | - | - | Y | Y | aal2 | 42501/OK/OK/OK/OK/OK/OK/OK |
| 122 | `public.is_branch_operator(p_branch_id uuid)` | boolean | DEFINER | public | - | - | Y | Y | auth.uid | 42501/OK/OK/OK/OK/OK/OK/OK |
| 123 | `public.is_call_center()` | boolean | DEFINER | public | - | - | Y | Y | none (no caller check in body) | 42501/OK/OK/OK/OK/OK/OK/OK |
| 124 | `public.is_ops_operator(p_branch_id uuid)` | boolean | DEFINER | public | - | - | Y | Y | is_admin is_branch_operator is_call_center | 42501/OK/OK/OK/OK/OK/OK/OK |
| 125 | `public.is_staff()` | boolean | DEFINER | public | - | - | Y | Y | aal2 | 42501/OK/OK/OK/OK/OK/OK/OK |
| 126 | `public.jwt_has_aal2()` | boolean | invoker | public | - | - | - | Y | grant: service_role only; body: aal2 | 42501/42501/42501/42501/42501/42501/42501/OK |
| 127 | `public.lazywait_mapping_status()` | jsonb | DEFINER | public | - | - | Y | Y | is_staff SECRET_CONFIG | 42501/42501/42501/42501/OK/42501/OK/42501 |
| 128 | `public.lazywait_pos_ref_is_usable(p_ref text)` | boolean | invoker | public | - | - | Y | Y | none (no caller check in body) | 42501/OK/OK/OK/OK/OK/OK/OK |
| 129 | `public.lazywait_requeue_eligibility(p_state text, p_ref text, p_deadline_at timestamp with time zone, p_attempt_count integer, p_marker_at timestamp with time zone, p_order_type text, p_blocked_reason text)` | text | invoker | public | - | - | Y | Y | none (no caller check in body) | 42501/OK/OK/OK/OK/OK/OK/OK |
| 130 | `public.lazywait_sync_health_summary()` | jsonb | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 131 | `public.list_failed_order_refunds(p_limit integer)` | jsonb | DEFINER | public | - | - | Y | Y | is_admin | 42501/42501/42501/42501/42501/42501/OK/42501 |
| 132 | `public.list_integration_settings()` | record | DEFINER | public | - | - | Y | Y | is_admin SECRET_CONFIG | 42501/42501/42501/42501/42501/42501/OK/42501 |
| 133 | `public.list_payments_needing_attention(p_limit integer)` | jsonb | DEFINER | public | - | - | Y | Y | is_admin | 42501/42501/42501/42501/42501/42501/OK/42501 |
| 134 | `public.list_pos_confirmation_required(p_limit integer)` | jsonb | DEFINER | public | - | - | Y | Y | is_admin | 42501/42501/42501/42501/42501/42501/OK/42501 |
| 135 | `public.loyalty_multiplier_for(p_product uuid, p_category uuid, p_branch uuid, p_at timestamp with time zone)` | numeric | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 136 | `public.loyalty_next_expiry_on(p_after date, p_month integer, p_day integer, p_period integer)` | date | invoker | public | Y | Y | Y | Y | none (no caller check in body) | OK/OK/OK/OK/OK/OK/OK/OK |
| 137 | `public.loyalty_safe_reason(p_type text, p_order_id uuid, p_reason text)` | text | invoker | public | - | - | Y | Y | none (no caller check in body) | 42501/OK/OK/OK/OK/OK/OK/OK |
| 138 | `public.mark_phone_verified(p_user_id uuid, p_phone text)` | void | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 139 | `public.normalize_branch_availability()` | trigger | DEFINER | public | - | - | - | Y | trigger only (direct call refused) | 42804/42804/42804/42804/42804/42804/42804/42804 |
| 140 | `public.normalize_branch_delivery_pause()` | trigger | DEFINER | public | - | - | - | Y | trigger only (direct call refused) | 42804/42804/42804/42804/42804/42804/42804/42804 |
| 141 | `public.normalize_delivery_area()` | trigger | DEFINER | public | - | - | - | Y | trigger only (direct call refused) | 42804/42804/42804/42804/42804/42804/42804/42804 |
| 142 | `public.normalize_known_pos_failure_for_manual_resend()` | trigger | invoker | public | Y | Y | Y | Y | trigger only (direct call refused) | 42804/42804/42804/42804/42804/42804/42804/42804 |
| 143 | `public.normalize_ksa_e164(p_input text)` | text | invoker | public, pg_temp | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 144 | `public.normalize_manual_pos_sync_notification()` | trigger | invoker | public | Y | Y | Y | Y | trigger only (direct call refused) | 42804/42804/42804/42804/42804/42804/42804/42804 |
| 145 | `public.normalize_modifier_availability()` | trigger | DEFINER | public | - | - | - | Y | trigger only (direct call refused) | 42804/42804/42804/42804/42804/42804/42804/42804 |
| 146 | `public.normalize_variant_availability()` | trigger | DEFINER | public | - | - | - | Y | trigger only (direct call refused) | 42804/42804/42804/42804/42804/42804/42804/42804 |
| 147 | `public.open_order_refund_record()` | trigger | DEFINER | public | - | - | - | Y | trigger only (direct call refused) | 42804/42804/42804/42804/42804/42804/42804/42804 |
| 148 | `public.operations_alert_settings_get()` | jsonb | DEFINER | public | - | - | Y | Y | is_staff | 42501/42501/42501/42501/OK/42501/OK/42501 |
| 149 | `public.operations_alert_settings_safe(p operations_alert_settings)` | jsonb | invoker | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 150 | `public.operations_alert_settings_update(p_patch jsonb)` | jsonb | DEFINER | public | - | - | Y | Y | is_admin auth.uid | 42501/42501/42501/42501/42501/42501/P0001/42501 |
| 151 | `public.operations_alert_timeline(p_alert_id uuid)` | jsonb | DEFINER | public | - | - | Y | Y | is_staff | 42501/42501/42501/42501/P0001/42501/P0001/42501 |
| 152 | `public.operations_alerts_admin_summary()` | jsonb | DEFINER | public | - | - | Y | Y | is_staff | 42501/42501/42501/42501/OK/42501/OK/42501 |
| 153 | `public.operations_alerts_apply_rollup_correlation(p_snapshot jsonb, p_conditions jsonb)` | jsonb | invoker | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 154 | `public.operations_alerts_derive(p_snapshot jsonb, p_settings jsonb)` | jsonb | invoker | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 155 | `public.operations_alerts_derive_pre_stranded(p_snapshot jsonb, p_settings jsonb)` | jsonb | invoker | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 156 | `public.operations_alerts_dispatch_recipients()` | text | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 157 | `public.operations_alerts_evaluate()` | jsonb | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 158 | `public.operations_alerts_list(p_status text, p_severity text, p_subsystem text, p_limit integer)` | jsonb | DEFINER | public | - | - | Y | Y | is_staff | 42501/42501/42501/42501/OK/42501/OK/42501 |
| 159 | `public.operations_alerts_outbox_for_event(p_event_id uuid, p_event_type text, p_subsystem text, p_condition_code text, p_severity text)` | integer | invoker | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/23502 |
| 160 | `public.operations_alerts_render_event(p_event_type text, p_language text, p_subsystem text, p_condition_code text, p_severity text)` | jsonb | invoker | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 161 | `public.operations_alerts_safe_bool(p jsonb, p_key text)` | boolean | invoker | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 162 | `public.operations_alerts_safe_int(p jsonb, p_key text)` | integer | invoker | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 163 | `public.operations_alerts_sanitize_evidence(p jsonb)` | jsonb | invoker | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 164 | `public.operations_alerts_state_label(p_state text, p_language text)` | text | invoker | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 165 | `public.operations_digest_build(p_language text, p_period_start timestamp with time zone, p_period_end timestamp with time zone, p_digest_date date, p_timezone text, p_preview boolean)` | jsonb | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 166 | `public.operations_digest_generate(p_as_of timestamp with time zone)` | jsonb | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 167 | `public.operations_digest_list(p_limit integer)` | jsonb | DEFINER | public | - | - | Y | Y | is_staff | 42501/42501/42501/42501/OK/42501/OK/42501 |
| 168 | `public.operations_digest_preview(p_language text)` | jsonb | DEFINER | public | - | - | Y | Y | is_staff | 42501/42501/42501/42501/OK/42501/OK/42501 |
| 169 | `public.operations_health_overall_state(p_lazywait text, p_order_integrity text, p_account_deletion text, p_database_jobs text)` | text | invoker | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 170 | `public.operations_health_overall_state(p_lazywait text, p_order_integrity text, p_account_deletion text, p_database_jobs text, p_order_flow text)` | text | invoker | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 171 | `public.operations_health_snapshot_internal()` | jsonb | DEFINER | public | - | - | - | Y | grant: service_role only; body: SECRET_CONFIG | 42501/42501/42501/42501/42501/42501/42501/OK |
| 172 | `public.operations_health_summary()` | jsonb | DEFINER | public | - | - | Y | Y | is_staff | 42501/42501/42501/42501/OK/42501/OK/42501 |
| 173 | `public.order_integrity_acknowledge_incident(p_incident_id uuid, p_note text)` | jsonb | DEFINER | public | - | - | Y | Y | is_admin auth.uid | 42501/42501/42501/42501/42501/42501/P0001/42501 |
| 174 | `public.order_integrity_admin_summary()` | jsonb | DEFINER | public | - | - | Y | Y | is_staff | 42501/42501/42501/42501/OK/42501/OK/42501 |
| 175 | `public.order_integrity_health_summary()` | jsonb | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 176 | `public.order_integrity_incident_timeline(p_incident_id uuid)` | jsonb | DEFINER | public | - | - | Y | Y | is_admin is_staff | 42501/42501/42501/42501/P0002/42501/P0002/42501 |
| 177 | `public.order_integrity_list_incidents(p_status text, p_severity text, p_rule_code text, p_branch_id uuid, p_limit integer)` | jsonb | DEFINER | public | - | - | Y | Y | is_admin is_staff | 42501/42501/42501/42501/OK/42501/OK/42501 |
| 178 | `public.order_integrity_suppress_incident(p_incident_id uuid, p_until timestamp with time zone, p_reason text)` | jsonb | DEFINER | public | - | - | Y | Y | is_admin auth.uid | 42501/42501/42501/42501/42501/42501/P0001/42501 |
| 179 | `public.order_integrity_watchdog()` | bigint | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 180 | `public.order_item_note_is_acceptable(p_note text)` | boolean | invoker | public, pg_temp | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 181 | `public.order_note_is_acceptable(p_notes text)` | boolean | invoker | public, pg_temp | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 182 | `public.order_note_normalized(p_notes text)` | text | invoker | public, pg_temp | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 183 | `public.order_refund_due(p_payment_status text, p_sync_state text, p_ref text, p_blocked_reason text, p_marker_at timestamp with time zone, p_retry_count integer, p_refund_state text, p_total numeric)` | boolean | invoker | public | - | - | Y | Y | none (no caller check in body) | 42501/OK/OK/OK/OK/OK/OK/OK |
| 184 | `public.otp_begin_send(p_phone text, p_channel text, p_purpose text, p_otp_hash text, p_salt text, p_expires_at timestamp with time zone, p_max_attempts integer, p_cooldown_seconds integer, p_max_per_hour integer, p_max_per_day integer, p_ip_hash text, p_device_hash text, p_provider_message_id text)` | record | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/23502 |
| 185 | `public.otp_consume(p_id uuid)` | void | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 186 | `public.otp_get_active_challenge(p_phone text, p_purpose text, p_channel text)` | record | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 187 | `public.otp_increment_attempt(p_id uuid)` | integer | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 188 | `public.otp_release_send(p_reservation_id uuid)` | void | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 189 | `public.otp_reserve_send(p_phone text, p_purpose text, p_cooldown_seconds integer, p_max_per_hour integer, p_max_per_day integer)` | record | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/23502 |
| 190 | `public.payments_needing_attention_internal(p_limit integer)` | jsonb | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 191 | `public.place_customer_order(p_branch_id uuid, p_order_type order_type, p_items jsonb, p_address_id uuid, p_coupon_code text, p_notes text, p_loyalty_points integer, p_idempotency_key uuid, p_payment_method text)` | jsonb | DEFINER | public | - | - | Y | Y | auth.uid | 42501/P0001/P0001/P0001/P0001/P0001/P0001/28000 |
| 192 | `public.place_order(p_branch_id uuid, p_order_type order_type, p_items jsonb, p_address_id uuid, p_coupon_code text, p_notes text, p_loyalty_points integer, p_idempotency_key uuid, p_payment_method text)` | orders | DEFINER | public | - | - | - | Y | grant: service_role only; body: auth.uid | 42501/42501/42501/42501/42501/42501/42501/28000 |
| 193 | `public.point_in_active_delivery_zone(p_branch_id uuid, p_lat double precision, p_lng double precision)` | boolean | DEFINER | public, extensions | - | - | Y | Y | none (no caller check in body) | 42501/OK/OK/OK/OK/OK/OK/OK |
| 194 | `public.pos_confirmation_channel_active(p_sync_state text, p_blocked_reason text)` | boolean | invoker | public | - | - | Y | Y | none (no caller check in body) | 42501/OK/OK/OK/OK/OK/OK/OK |
| 195 | `public.pos_next_attempt_at(p_started_at timestamp with time zone, p_attempt integer)` | timestamp with time zone | invoker | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 196 | `public.pos_sync_status_matches(p_status text, p_state text, p_ref text, p_next_attempt_at timestamp with time zone, p_deadline_at timestamp with time zone)` | boolean | invoker | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 197 | `public.preview_loyalty_points(p_branch_id uuid, p_order_type order_type, p_items jsonb, p_address_id uuid, p_coupon_code text, p_loyalty_points integer)` | jsonb | DEFINER | public | - | - | Y | Y | auth.uid | 42501/P0001/P0001/P0001/P0001/P0001/P0001/28000 |
| 198 | `public.profile_name_has_control_chars(p_name text)` | boolean | invoker | public, pg_temp | - | - | Y | Y | none (no caller check in body) | 42501/OK/OK/OK/OK/OK/OK/OK |
| 199 | `public.profile_name_normalized(p_name text)` | text | invoker | public, pg_temp | - | - | Y | Y | none (no caller check in body) | 42501/OK/OK/OK/OK/OK/OK/OK |
| 200 | `public.prune_operational_run_history(p_batch integer)` | jsonb | DEFINER | public, pg_temp | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 201 | `public.purge_expired_otp_records()` | jsonb | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 202 | `public.reap_stale_lazywait_syncs(p_timeout_minutes integer, p_max_attempts integer)` | jsonb | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 203 | `public.record_admin_action(p_actor uuid, p_action text, p_target_table text, p_target_id text, p_detail jsonb)` | bigint | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/22023 |
| 204 | `public.record_lazywait_sync(p_order_id uuid, p_patch jsonb, p_log_status text, p_direction text, p_request jsonb, p_response jsonb, p_error text, p_notify_status text)` | void | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/23502 |
| 205 | `public.record_order_sync(p_order_id uuid, p_sync_status sync_status, p_lazywait_order_id text, p_lazywait_ref text, p_direction text, p_status text, p_request jsonb, p_response jsonb, p_error text)` | void | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/23502 |
| 206 | `public.record_whatsapp_message(p_phone text, p_message_type text, p_template_name text, p_provider_message_id text, p_provider_status text, p_error_code text, p_error_message_safe text, p_raw jsonb)` | void | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/23502 |
| 207 | `public.refund_retry_delay(p_attempt_count integer)` | interval | invoker | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 208 | `public.register_push_device(p_token text, p_platform text, p_lang text, p_order_updates boolean, p_promos boolean)` | push_devices | DEFINER | public | - | - | Y | Y | auth.uid | 42501/P0001/P0001/P0001/P0001/P0001/P0001/P0001 |
| 209 | `public.release_operations_alert_email(p_id uuid, p_claim_token uuid)` | text | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 210 | `public.release_pos_sync_notification(p_order_id uuid, p_status text, p_claim_token text)` | boolean | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 211 | `public.reorder_categories(p_ids uuid[])` | void | DEFINER | public | - | - | Y | Y | is_admin | 42501/42501/42501/42501/42501/42501/OK/42501 |
| 212 | `public.reorder_products(p_category_id uuid, p_ids uuid[])` | void | DEFINER | public | - | - | Y | Y | is_admin | 42501/42501/42501/42501/42501/42501/OK/42501 |
| 213 | `public.request_branch_delivery_pause(p_branch_id uuid, p_minutes integer, p_reason_code text, p_note text)` | jsonb | DEFINER | public | - | - | Y | Y | is_admin is_branch_operator auth.uid | 42501/42501/42501/42501/42501/42501/22004/42501 |
| 214 | `public.request_customer_pos_resend(p_order_id uuid)` | jsonb | DEFINER | public | - | - | Y | Y | auth.uid | 42501/P0002/P0002/P0002/P0002/P0002/P0002/28000 |
| 215 | `public.requeue_lazywait_order(p_order_id uuid)` | orders | DEFINER | public | - | - | Y | Y | is_admin | 42501/42501/42501/42501/42501/42501/P0002/42501 |
| 216 | `public.resolve_account_deletion_request(p_request_id uuid, p_action text, p_note text)` | jsonb | DEFINER | public | - | - | Y | Y | is_admin auth.uid | 42501/42501/42501/42501/42501/42501/22004/42501 |
| 217 | `public.resolve_branch_delivery_request(p_request_id uuid, p_accept boolean, p_minutes integer, p_note text)` | jsonb | DEFINER | public | - | - | Y | Y | is_admin is_call_center auth.uid | 42501/42501/42501/22004/42501/42501/22004/42501 |
| 218 | `public.run_loyalty_expiry()` | jsonb | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 219 | `public.save_admin_push_subscription(p_endpoint text, p_p256dh text, p_auth text, p_lang text, p_user_agent text)` | void | DEFINER | public | - | - | Y | Y | is_admin auth.uid | 42501/42501/42501/42501/42501/42501/22023/42501 |
| 220 | `public.set_branch_delivery_pause(p_branch_id uuid, p_minutes integer, p_reason_code text, p_note text)` | jsonb | DEFINER | public | - | - | Y | Y | is_admin is_call_center | 42501/42501/42501/22004/42501/42501/22004/42501 |
| 221 | `public.set_branch_delivery_zone(p_branch_id uuid, p_geojson jsonb, p_name text, p_is_active boolean)` | branch_delivery_zones | DEFINER | public, extensions | - | - | Y | Y | is_admin auth.uid | 42501/42501/42501/42501/42501/42501/22023/42501 |
| 222 | `public.set_delivery_area_disabled(p_area_id uuid, p_minutes integer, p_reason_code text, p_note text)` | jsonb | DEFINER | public | - | - | Y | Y | is_admin is_call_center | 42501/42501/42501/22004/42501/42501/22004/42501 |
| 223 | `public.set_lazywait_initial_sync()` | trigger | invoker | public | - | - | - | Y | trigger only (direct call refused) | 42804/42804/42804/42804/42804/42804/42804/42804 |
| 224 | `public.set_lazywait_mapping(p_entity text, p_local_id uuid, p_lazywait_id text, p_price_ref jsonb)` | void | DEFINER | public | - | - | Y | Y | is_admin | 42501/42501/42501/42501/42501/42501/22023/42501 |
| 225 | `public.set_loyalty_expiry_next_run()` | trigger | invoker | public | Y | Y | Y | Y | trigger only (direct call refused) | 42804/42804/42804/42804/42804/42804/42804/42804 |
| 226 | `public.set_loyalty_safe_reason()` | trigger | invoker | public | Y | Y | Y | Y | trigger only (direct call refused) | 42804/42804/42804/42804/42804/42804/42804/42804 |
| 227 | `public.set_modifier_snooze(p_branch_id uuid, p_modifier_id uuid, p_minutes integer, p_reason_code text, p_note text)` | jsonb | DEFINER | public | - | - | Y | Y | is_admin is_branch_operator | 42501/42501/42501/42501/42501/42501/22004/42501 |
| 228 | `public.set_order_number()` | trigger | invoker | public | Y | Y | Y | Y | trigger only (direct call refused) | 42804/42804/42804/42804/42804/42804/42804/42804 |
| 229 | `public.set_order_refund_enrollment()` | trigger | invoker | public | - | - | - | Y | trigger only (direct call refused) | 42804/42804/42804/42804/42804/42804/42804/42804 |
| 230 | `public.set_payment_settings(p_online_enabled boolean, p_cash_enabled boolean, p_default_method text, p_outage_mode boolean)` | app_settings | DEFINER | public | - | - | Y | Y | is_admin auth.uid | 42501/42501/42501/42501/42501/42501/OK/42501 |
| 231 | `public.set_pos_sync_deadline()` | trigger | invoker | public | Y | Y | Y | Y | trigger only (direct call refused) | 42804/42804/42804/42804/42804/42804/42804/42804 |
| 232 | `public.set_product_snooze(p_branch_id uuid, p_product_id uuid, p_minutes integer, p_reason_code text, p_note text)` | jsonb | DEFINER | public | - | - | Y | Y | is_admin is_branch_operator | 42501/42501/42501/42501/42501/42501/22004/42501 |
| 233 | `public.set_updated_at()` | trigger | invoker | public | Y | Y | Y | Y | trigger only (direct call refused) | 42804/42804/42804/42804/42804/42804/42804/42804 |
| 234 | `public.set_variant_snooze(p_branch_id uuid, p_variant_id uuid, p_minutes integer, p_reason_code text, p_note text)` | jsonb | DEFINER | public | - | - | Y | Y | is_admin is_branch_operator | 42501/42501/42501/42501/42501/42501/22004/42501 |
| 235 | `public.signal_area_change()` | trigger | DEFINER | public | - | - | - | Y | trigger only (direct call refused) | 42804/42804/42804/42804/42804/42804/42804/42804 |
| 236 | `public.signal_availability_change()` | trigger | DEFINER | public | - | - | - | Y | trigger only (direct call refused) | 42804/42804/42804/42804/42804/42804/42804/42804 |
| 237 | `public.signal_delivery_change()` | trigger | DEFINER | public | - | - | - | Y | trigger only (direct call refused) | 42804/42804/42804/42804/42804/42804/42804/42804 |
| 238 | `public.signal_modifier_availability_change()` | trigger | DEFINER | public | - | - | - | Y | trigger only (direct call refused) | 42804/42804/42804/42804/42804/42804/42804/42804 |
| 239 | `public.signal_variant_availability_change()` | trigger | DEFINER | public | - | - | - | Y | trigger only (direct call refused) | 42804/42804/42804/42804/42804/42804/42804/42804 |
| 240 | `public.stamp_payment_record_ts()` | trigger | invoker | public | - | - | - | Y | trigger only (direct call refused) | 42804/42804/42804/42804/42804/42804/42804/42804 |
| 241 | `public.text_has_internal_order_number(p_text text)` | boolean | invoker | public | - | - | Y | Y | none (no caller check in body) | 42501/OK/OK/OK/OK/OK/OK/OK |
| 242 | `public.upsert_integration_settings(p_provider_type text, p_provider_name text, p_enabled boolean, p_public_config jsonb, p_secret_config jsonb)` | record | DEFINER | public | - | - | Y | Y | is_admin auth.uid SECRET_CONFIG | 42501/42501/42501/42501/42501/42501/23502/42501 |
| 243 | `public.validate_coupon(p_code text, p_subtotal numeric)` | record | DEFINER | public | - | - | Y | Y | none (no caller check in body) | 42501/OK/OK/OK/OK/OK/OK/OK |
| 244 | `public.validate_pos_sync_notification_before_send(p_order_id uuid, p_status text, p_claim_token text)` | text | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/22004 |
| 245 | `public.verify_account_deletion_process_secret(p_secret text)` | boolean | DEFINER | public, vault, extensions | - | - | - | Y | grant: service_role only; body: VAULT | 42501/42501/42501/42501/42501/42501/42501/OK |
| 246 | `public.verify_admin_push_dispatch_signature(p_nonce text, p_timestamp text, p_signature text)` | boolean | DEFINER | public | - | - | - | Y | grant: service_role only; body: VAULT | 42501/42501/42501/42501/42501/42501/42501/OK |
| 247 | `public.verify_operations_alert_dispatch_signature(p_nonce text, p_timestamp text, p_signature text)` | boolean | DEFINER | public | - | - | - | Y | grant: service_role only; body: VAULT | 42501/42501/42501/42501/42501/42501/42501/OK |
| 248 | `public.whatsapp_login_enabled()` | boolean | DEFINER | public | - | Y | Y | Y | SECRET_CONFIG | OK/OK/OK/OK/OK/OK/OK/OK |
| 249 | `storage.allow_any_operation(expected_operations text[])` | boolean | invoker | none | Y | Y | Y | Y | harness stub (not the Production object) | n/a |
| 250 | `storage.allow_only_operation(expected_operation text)` | boolean | invoker | none | Y | Y | Y | Y | harness stub (not the Production object) | n/a |
| 251 | `storage.operation()` | text | invoker | none | Y | Y | Y | Y | harness stub (not the Production object) | n/a |
| 252 | `vault.create_secret(new_secret text, new_name text, new_description text)` | uuid | invoker | none | Y | Y | Y | Y | harness stub (not the Production object) | n/a |
| 253 | `vault.update_secret(secret_id uuid, new_secret text, new_name text, new_description text)` | void | invoker | none | Y | Y | Y | Y | harness stub (not the Production object) | n/a |
