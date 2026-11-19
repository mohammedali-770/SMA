# Schema state: DBM-34

Every object the five package files create, alter, drop or grant on.
"Effective" was decided by `grep -ln` over all of `supabase/migrations/*.sql`
for each object name (only this package's files match, except
`push_devices_admin_select`, which also matches the earlier 20260714_090000 and
20260810_143000) and confirmed on the template catalog. Versions are written
`YYYYMMDD_HHMMSS`.

## 20261007_120000 audit_trail

| Kind                                                    | Name                                                                                                                                          | Line    | Effective                                                                              |
| ------------------------------------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------- | ------- | -------------------------------------------------------------------------------------- |
| table                                                   | `public.order_status_audit` (identity PK, no FK, CHECK source in manual/automatic)                                                            | 131     | yes (only definition)                                                                  |
| index                                                   | `order_status_audit_order_idx (order_id, changed_at)`                                                                                         | 142     | yes                                                                                    |
| RLS enable                                              | `order_status_audit`                                                                                                                          | 148     | yes                                                                                    |
| revoke / grant                                          | all from public, anon, authenticated; SELECT to authenticated                                                                                 | 150-151 | yes; ACL `{service_role=arwdDxt, root=arwdDxt, authenticated=r}`                       |
| policy                                                  | `order_status_audit_staff_read` SELECT to authenticated using `(select is_staff())`                                                           | 153-156 | yes; the only policy                                                                   |
| function (plpgsql trigger, definer, search_path public) | `public.audit_order_status_change()`                                                                                                          | 158     | yes; ACL `{service_role=X, root=X}`                                                    |
| trigger                                                 | `audit_order_status_change` AFTER UPDATE OF status ON `public.orders` FOR EACH ROW WHEN old.status IS DISTINCT FROM new.status                | 183-188 | yes                                                                                    |
| alter table add column                                  | `public.notification_log.sent_by uuid`, `.content jsonb` (nullable, no FK)                                                                    | 195-196 | yes; notification_log keeps one policy `notification_log_admin_select` on the template |
| table                                                   | `public.admin_action_audit` (identity PK, no FK, no CHECK on action)                                                                          | 208     | yes                                                                                    |
| index                                                   | `admin_action_audit_target_idx (target_table, target_id, at)`, `admin_action_audit_at_idx (at desc)`                                          | 220-223 | yes                                                                                    |
| RLS enable                                              | `admin_action_audit`                                                                                                                          | 228     | yes                                                                                    |
| revoke / grant                                          | all from public, anon, authenticated; SELECT to authenticated                                                                                 | 230-231 | yes; ACL as above (service_role keeps INSERT: F-DBM-34-002)                            |
| policy                                                  | `admin_action_audit_admin_read` SELECT to authenticated using `(select is_admin())`                                                           | 233-236 | yes                                                                                    |
| function (plpgsql, definer, search_path public)         | `public.record_admin_action(uuid, text, text, text, jsonb)`                                                                                   | 239     | yes; one overload; EXECUTE service_role only                                           |
| function (plpgsql trigger, definer, search_path public) | `public.audit_admin_table_change()`                                                                                                           | 295     | yes; ACL `{service_role=X, root=X}`                                                    |
| trigger                                                 | `audit_admin_action` AFTER INSERT OR UPDATE OR DELETE FOR EACH ROW on `products`, `product_variants`, `coupons`, `categories`, `app_settings` | 353-388 | yes                                                                                    |
| function (plpgsql trigger, invoker, search_path public) | `public.audit_rows_are_append_only()`                                                                                                         | 395     | yes                                                                                    |
| trigger                                                 | `append_only_rows` BEFORE UPDATE OR DELETE per row, `append_only_truncate` BEFORE TRUNCATE per statement, on both audit tables                | 407-423 | yes                                                                                    |

## 20261008_120000 admin_loyalty_stats

| Kind                                                    | Name                                        | Line  | Effective                                            |
| ------------------------------------------------------- | ------------------------------------------- | ----- | ---------------------------------------------------- |
| function (plpgsql, stable, definer, search_path public) | `public.admin_loyalty_stats()`              | 49    | yes (only definition)                                |
| revoke / grant                                          | from public, anon; EXECUTE to authenticated | 72-73 | yes; ACL `{authenticated=X, service_role=X, root=X}` |

## 20261009_120000 admin_lazywait_sync_monitor

| Kind                                                    | Name                                                     | Line  | Effective                                            |
| ------------------------------------------------------- | -------------------------------------------------------- | ----- | ---------------------------------------------------- |
| function (plpgsql, stable, definer, search_path public) | `public.admin_lazywait_sync_monitor(integer default 50)` | 42    | yes (only definition)                                |
| revoke / grant                                          | from public, anon; EXECUTE to authenticated              | 74-75 | yes; ACL `{authenticated=X, service_role=X, root=X}` |

## 20261010_120000 customer_push_device_counts

| Kind                                                    | Name                                        | Line  | Effective                                            |
| ------------------------------------------------------- | ------------------------------------------- | ----- | ---------------------------------------------------- |
| function (plpgsql, stable, definer, search_path public) | `public.customer_push_device_counts()`      | 49    | yes (only definition)                                |
| revoke / grant                                          | from public, anon; EXECUTE to authenticated | 72-73 | yes; ACL `{authenticated=X, service_role=X, root=X}` |

## 20261011_120000 drop_push_devices_admin_select

| Kind        | Name                                                 | Line | Effective                                                                                                                                    |
| ----------- | ---------------------------------------------------- | ---- | -------------------------------------------------------------------------------------------------------------------------------------------- |
| drop policy | `push_devices_admin_select` on `public.push_devices` | 43   | yes: dropped, never recreated. Last definition 20260810_143000 lines 81-84. Remaining policy on the template: `push_devices_select_own` only |

No money-path function is defined here. Each file asserts `place_order`
`12b6816d256c` and `compute_order_snapshot` `22e2d4293545`
(`md5(pg_get_functiondef)`); both recompute on the template, and the last
definitions of those functions are earlier (20260924_120000 and before).
