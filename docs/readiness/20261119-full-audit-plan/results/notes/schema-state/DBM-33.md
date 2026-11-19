# Schema state: DBM-33

Every object the three package files create, alter, drop or grant on. "Effective"
was decided by grepping all of `supabase/migrations/*.sql` for later definitions
(`grep -ln -iE "function +(public\.)?<name> *\(" *.sql`, and the policy, trigger
and column names), then confirmed on the template catalog. Versions are written
`YYYYMMDD_HHMMSS`.

## 20261004_120000 drop_tap_payment_rpcs

| Kind | Name | Line | Effective |
| --- | --- | --- | --- |
| drop function | `public.tap_begin_payment_attempt(uuid, text, integer)` | 92 | yes: dropped, never recreated (last definition 20260724_180000) |
| drop function | `public.tap_begin_session_attempt(uuid, text, integer)` | 93 | yes: dropped, never recreated (last definition 20260712_170000) |
| reads only | `public.begin_payment_attempt`, `public.begin_session_attempt` (asserted service_role only), `place_order`, `compute_order_snapshot` (hash asserted), `cron.job` | 57-157 | n/a |

## 20261005_120000 server_input_bounds

| Kind | Name | Line | Effective |
| --- | --- | --- | --- |
| function (sql, immutable, invoker, search_path public,pg_temp) | `public.profile_name_normalized(text)` | 131 | yes (only definition) |
| revoke / grant | `profile_name_normalized` from public, anon; to authenticated | 149-150 | yes; template ACL `{authenticated=X, service_role=X, root=X}` |
| function (sql, immutable, invoker) | `public.profile_name_has_control_chars(text)` | 157 | yes (only definition) |
| revoke / grant | same pattern | 171-172 | yes; same ACL |
| function (plpgsql trigger, invoker) | `public.enforce_profile_text_bounds()` | 174 | yes (only definition) |
| revoke | from public, anon, authenticated | 217 | yes; ACL `{service_role=X, root=X}` |
| trigger | `trg_profiles_text_bounds` BEFORE INSERT OR UPDATE OF full_name, email ON `public.profiles` | 219-222 | yes |
| function (definer, search_path public) | `public.handle_new_user()` | 231 | yes (previous 20260827_100000; no later) |
| function (plpgsql trigger, invoker) | `public.enforce_address_bounds()` | 274 | yes (only definition) |
| revoke | from public, anon, authenticated | 310 | yes |
| trigger | `trg_addresses_bounds` BEFORE INSERT OR UPDATE OF label, latitude, longitude ON `public.addresses` | 312-315 | yes |
| function (sql, immutable) | `public.address_description_is_usable(text)` | 326 | yes (previous 20260802_120000; no later). ACL unchanged by this file: public/anon/authenticated/service_role X |
| policy | `product_images_admin_delete_select` on `storage.objects`, SELECT, TO authenticated | 365-372 | yes |
| policy | `banner_images_admin_delete_select` on `storage.objects`, SELECT, TO authenticated | 374-381 | yes |
| column | `app_settings.order_limit_open integer not null default 5` | 391 | yes; read by the effective wrapper (20261012_120000), and listed by audit trail 20261007_120000:387 |
| column | `app_settings.order_limit_per_hour integer not null default 10` | 392 | yes |
| constraint | `app_settings_order_limit_open_check` (1..100) | 394-398 | yes |
| constraint | `app_settings_order_limit_per_hour_check` (1..100) | 399-403 | yes |
| column grant (inherited) | both columns: anon SELECT, authenticated SELECT and UPDATE (UPDATE under RLS `is_admin()`) | n/a | measured from `information_schema.column_privileges` |
| function (definer, search_path public) | `public.place_customer_order(uuid, order_type, jsonb, uuid, text, text, integer, uuid, text)` | 423 | NO: superseded by 20261012_120000 (guard kept verbatim, online refusal added) |
| revoke / grant | wrapper from public, anon; to authenticated | 549-554 | ACL on template `{authenticated=X, service_role=X, root=X}` |

## 20261006_120000 rls_initplan_live_board_order_year

| Kind | Name | Line | Effective |
| --- | --- | --- | --- |
| temp table | `rls_initplan_20261006_pre` (created, dropped at 565) | 195 | n/a (session-local) |
| alter policy | `profiles_select_own_or_staff` on `public.profiles` | 226 | yes; template qual `((id = ( SELECT auth.uid() AS uid)) OR ( SELECT is_staff() AS is_staff))` |
| alter policy | `orders_select_own_or_staff` on `public.orders` | 229 | yes (same shape, `customer_id`) |
| alter policy | `loyalty_tx_select_own_or_staff` on `public.loyalty_transactions` | 232 | yes (same shape, `profile_id`) |
| function (plpgsql, stable, definer, search_path public) | `public.admin_list_orders_with_items(integer)` | 240 | yes; md5(prosrc) `7f2f3803b60e` on template |
| function (plpgsql trigger, invoker) | `public.set_order_number()` | 315 | yes; md5(prosrc) `ed203eebfde6` on template |
| temp function and table | `pg_temp.rls_initplan_20261006_probe` | 537-552 | n/a (dropped in block) |

20261017_120000_advisor_fixes alters only `checkout_sessions_select_own`, and
asserts that every other policy is unchanged, so the three policies above are
effective.

## Money-path pair

All three files assert `place_order` `12b6816d256c` and
`compute_order_snapshot` `22e2d4293545` (`md5(pg_get_functiondef)`). The
template matches. None of the three redefines either function. The worked
orders for `place_customer_order` are in `results/findings/DBM-33.md`.
