# X11 Client and server contracts

- Check: X11 (cross-cutting, risk-tiered). Code read: default-branch tip `dee0044` (worktree `auditcur`). Date: 2026-11-24.
- Method in one line: the whole migration chain (168 files) was replayed onto a throwaway local Postgres 16 (`.github/sql-ci/bootstrap.sql`, then the chain, then `harness.sql` and `seed.sql`), and the final-state function signatures, grants, column grants and policies were read from the catalog rather than inferred from migration text. Nothing live was touched, no network call was made, and no product file was edited. The database was `x11_chain`, built from `auditcur`, and is not part of the audit tree.

## Scope and method

What was enumerated, each with a script and then read:

1. Every `.rpc(...)` in `src/` (staff console) and `apps/mobile/src/` (customer app): 80 call sites, 74 distinct functions. A balanced-parenthesis scanner pulled the function name and every `p_*` key, so multi-line calls and calls with a generic argument are included. No dynamic function names exist.
2. Every `.from('table')` with its operation: 97 call sites, 74 client, table and operation groups. Dynamic `from(table)` exists only in three private wrappers (`wrapInsert`, `wrapUpdate`, `wrapDelete`, `src/lib/api.ts:1187-1195`), whose callers name `products`, `categories` and `branches`.
3. Every `functions.invoke` in both clients (12 call sites, 11 functions, 24 distinct action bodies) and the fetches to `/rest/v1` (one: `src/legal/main.ts:125`).
4. Every `.rpc(` and `restRpc(` inside `supabase/functions` (73 sites with a literal name, 40 distinct SQL functions; two helper wrappers pass the name through and were read by hand), checked for signature, argument names and the role they call as.
5. Server side with no caller: every `public` function that `anon` or `authenticated` may execute and that is not a trigger (103), matched against the client list, the Edge list, SQL references, policies and CHECK constraints.

How each comparison was made:

- Signature: `pg_get_function_arguments(oid)` on the replayed chain. A call is "names match" when every `p_*` key the client sends is a parameter and every parameter without `DEFAULT` is sent. Argument types were not compared except where a value set matters (reason codes, roles, statuses; section "Constants").
- Grants: `has_function_privilege('anon'|'authenticated'|'service_role', oid, 'execute')` and `has_column_privilege`. `bootstrap.sql` models the project's default ACLs (the file's header says it is read from live `pg_default_acl`); I did not re-read live.
- Return shape: for the console's object-returning RPCs, the function was executed on the local chain as an admin persona (`test.is_admin`), the key set printed, and compared with the TypeScript interface the client uses. Empty-array results prove nothing about row keys, so those rows say so. For order feeds a fixture order with one item and one modifier was inserted inside a transaction that was rolled back.
- `select *` is only accepted where `authenticated` (and `anon` on the guest tables) holds SELECT on every column; `orders` (27 of 55 columns) and `comp_members` (2 of 8) are the only partially granted tables and no client does `select *` on them.
- Edge Functions: the body keys the client sends against the keys the handler reads, the response keys the client reads against the keys the handler returns, `verify_jwt` in `supabase/config.toml` against how the client authenticates, and CORS (all eleven invoked functions answer `OPTIONS` and use the shared headers, which exclude the `x-region` header; the app uses the `forceFunctionRegion` query parameter instead, `apps/mobile/src/lib/functionRegion.ts:34`).

Prior work cited rather than repeated: F-X01-001 to F-X01-011 (access control matrix), F-X02-004 and F-X02-005 (console feeds omit refund and comp fields), F-DBM-10-008 (`admin_list_orders` is dead and unbounded), F-EFA-04-003 (`whatsapp-send-otp` and `whatsapp-verify-otp` have no caller), F-DBM-12-002 (stranded orders hold Order Integrity at `failing`), F-TAA4-010 (banner "category" action unconsumed), F-D2-007 (two customer sentences replaced by the generic message), F-TA2-005 (campaign discount takes a client subtotal).

## Result in one paragraph

The contracts are in good order. Every client RPC exists, is granted to the role that calls it, and is called with the right argument names; every table read is inside the column grant of the role that makes it; the four customer-app Edge calls and the eleven console Edge calls agree with their handlers on body and response keys; every refusal sentence the app matches (seven) is present, character for character, in the SQL that raises it; every limit the app mirrors (50 per line, 280 note, 140 item note, 80 name, 60 label, 500 description, six-digit code) equals the server's. No signed-out customer path calls an Edge Function or an RPC that `anon` cannot execute. What is wrong is at the edges: server capabilities that no client can reach (six findings, one of them with a real consequence for a customer), and a few server results the console drops.

## RPC calls made by the two clients (80 call sites, 74 distinct functions)

Every row: the function exists in the final state of the chain, the argument names the client sends are all parameters of it and every parameter without a default is sent (compared by script on `pg_get_function_arguments`), and the grants are read from `has_function_privilege`. `anon`/`auth` is EXECUTE as the role the client calls as.

| # | Function | Client call sites | Caller | anon | auth | Gate in the body | Argument check | Return shape and verdict |
|---|---|---|---|---|---|---|---|---|
| 1 | `admin_push_state` | `src/lib/adminPushApi.ts:45` | console, authenticated | - | Y | is_admin() (role + AAL2) | names match, required args sent | executed on the local chain, keys compared with the client type: the four fields read are present |
| 2 | `save_admin_push_subscription` | `src/lib/adminPushApi.ts:75` | console, authenticated | - | Y | is_admin() (role + AAL2) | names match, required args sent | result discarded (client reads `error` only) |
| 3 | `delete_admin_push_subscription` | `src/lib/adminPushApi.ts:86` | console, authenticated | - | Y | is_admin() (role + AAL2) | names match, required args sent | result discarded (client reads `error` only) |
| 4 | `adjust_loyalty_points` | `src/lib/api.ts:442` | console, authenticated | - | Y | is_admin() (role + AAL2) | names match, required args sent | executed on the local chain, keys compared with the client type: returns the profile row, match |
| 5 | `admin_loyalty_stats` | `src/lib/api.ts:451` | console, authenticated | - | Y | is_staff() | names match, required args sent | executed on the local chain, keys compared with the client type: match |
| 6 | `list_integration_settings` | `src/lib/api.ts:496`, `src/lib/api.ts:506` | console, authenticated | - | Y | is_admin() (role + AAL2) | names match, required args sent | executed on the local chain, keys compared with the client type: match |
| 7 | `upsert_integration_settings` | `src/lib/api.ts:511` | console, authenticated | - | Y | is_admin() (role + AAL2) | names match, required args sent | same TABLE signature as the list: match |
| 8 | `list_payments_needing_attention` | `src/lib/api.ts:769` | console, authenticated | - | Y | is_admin() (role + AAL2) | names match, required args sent | executed on the local chain, keys compared with the client type: match |
| 9 | `lazywait_mapping_status` | `src/lib/api.ts:795` | console, authenticated | - | Y | is_staff() | names match, required args sent | executed on the local chain, keys compared with the client type: match |
| 10 | `import_lazywait_catalog` | `src/lib/api.ts:814` | console, authenticated | - | Y | is_admin() (role + AAL2) | names match, required args sent | executed on the local chain, keys compared with the client type: client type and message omit `variants` and `addons` (F-X11-003) |
| 11 | `set_lazywait_mapping` | `src/lib/api.ts:818` | console, authenticated | - | Y | is_admin() (role + AAL2) | names match, required args sent | result discarded (client reads `error` only) |
| 12 | `clear_lazywait_mapping` | `src/lib/api.ts:825` | console, authenticated | - | Y | is_admin() (role + AAL2) | names match, required args sent | result discarded (client reads `error` only) |
| 13 | `place_customer_order` | `src/lib/api.ts:937` | console, authenticated | - | Y | caller = auth.uid() | names match, required args sent | body read; the client casts to `DbOrder`, only `id` is used on the live path (Edge `order-intake`) |
| 14 | `admin_lazywait_sync_monitor` | `src/lib/api.ts:966` | console, authenticated | - | Y | is_staff() | names match, required args sent | executed on the local chain, keys compared with the client type: all 12 fields present |
| 15 | `admin_list_orders_with_items` | `src/lib/api.ts:1001` | console, authenticated | - | Y | is_staff() | names match, required args sent | executed on the local chain, keys compared with the client type: every field `mapOrder` reads is present (comp fields absent: F-X02-005) |
| 16 | `admin_list_orders_for_range` | `src/lib/api.ts:1017` | console, authenticated | - | Y | is_staff() | names match, required args sent | executed: envelope `{orders,max_rows,row_count,limit_exceeded}` read as `AdminOrderRange`: match (refund field absent: F-X02-004) |
| 17 | `admin_order_stats` | `src/lib/api.ts:1026` | console, authenticated | - | Y | is_staff() | names match, required args sent | executed on the local chain, keys compared with the client type: match |
| 18 | `admin_set_order_status` | `src/lib/api.ts:1037` | console, authenticated | - | Y | is_admin() (role + AAL2) | names match, required args sent | result discarded (client reads `error` only) |
| 19 | `requeue_lazywait_order` | `src/lib/api.ts:1052` | console, authenticated | - | Y | is_admin() (role + AAL2) | names match, required args sent | result discarded (client reads `error` only) |
| 20 | `list_pos_confirmation_required` | `src/lib/api.ts:1062` | console, authenticated | - | Y | is_admin() (role + AAL2) | names match, required args sent | executed (empty and one-order case): `{items,total}` match; item fields read statically |
| 21 | `validate_coupon` | `src/lib/api.ts:1090`, `m:services/api.ts:578` | console, authenticated | - | Y | none in body (authenticated grant only) | names match, required args sent | executed on the local chain, keys compared with the client type: match (one row always) |
| 22 | `set_payment_settings` | `src/lib/api.ts:1163` | console, authenticated | - | Y | is_admin() (role + AAL2) | names match, required args sent | result discarded (client reads `error` only) |
| 23 | `set_branch_delivery_zone` | `src/lib/api.ts:1173` | console, authenticated | - | Y | is_admin() (role + AAL2) | names match, required args sent | result discarded (client reads `error` only) |
| 24 | `clear_branch_delivery_zone` | `src/lib/api.ts:1182` | console, authenticated | - | Y | is_admin() (role + AAL2) | names match, required args sent | result discarded (client reads `error` only) |
| 25 | `reorder_categories` | `src/lib/api.ts:1302` | console, authenticated | - | Y | is_admin() (role + AAL2) | names match, required args sent | result discarded (client reads `error` only) |
| 26 | `reorder_products` | `src/lib/api.ts:1311` | console, authenticated | - | Y | is_admin() (role + AAL2) | names match, required args sent | result discarded (client reads `error` only) |
| 27 | `customer_push_device_counts` | `src/lib/api.ts:1453` | console, authenticated | - | Y | is_admin() (role + AAL2) | names match, required args sent | executed on the local chain, keys compared with the client type: match |
| 28 | `order_integrity_admin_summary` | `src/lib/api.ts:1506`, `src/lib/api.ts:1511` | console, authenticated | - | Y | is_staff() | names match, required args sent | executed on the local chain, keys compared with the client type: every field the client reads is present; four server fields the client never reads (F-X11-004) |
| 29 | `order_integrity_list_incidents` | `src/lib/api.ts:1517` | console, authenticated | - | Y | is_staff() | names match, required args sent | body read: projection equals `OrderIntegrityIncident` field for field |
| 30 | `order_integrity_incident_timeline` | `src/lib/api.ts:1524` | console, authenticated | - | Y | is_staff() | names match, required args sent | not executed; typed `Record<string, unknown>` |
| 31 | `order_integrity_acknowledge_incident` | `src/lib/api.ts:1527` | console, authenticated | - | Y | is_admin() (role + AAL2) | names match, required args sent | result unused beyond error |
| 32 | `order_integrity_suppress_incident` | `src/lib/api.ts:1532` | console, authenticated | - | Y | is_admin() (role + AAL2) | names match, required args sent | result unused beyond error |
| 33 | `admin_upsert_branch_working_hours` | `src/lib/branchConfigApi.ts:67` | console, authenticated | - | Y | is_admin() (role + AAL2) | names match, required args sent | result discarded (client reads `error` only) |
| 34 | `admin_add_delivery_area` | `src/lib/branchConfigApi.ts:117` | console, authenticated | - | Y | is_admin() (role + AAL2) | names match, required args sent | result discarded (client reads `error` only) |
| 35 | `admin_update_delivery_area` | `src/lib/branchConfigApi.ts:127` | console, authenticated | - | Y | is_admin() (role + AAL2) | names match, required args sent | result discarded (client reads `error` only) |
| 36 | `admin_delete_delivery_area` | `src/lib/branchConfigApi.ts:135` | console, authenticated | - | Y | is_admin() (role + AAL2) | names match, required args sent | result discarded (client reads `error` only) |
| 37 | `compute_campaign_discount` | `src/lib/campaigns.ts:136` | console, authenticated | - | Y | caller = auth.uid() | names match, required args sent | executed on the local chain, keys compared with the client type: match |
| 38 | `admin_list_comp_members` | `src/lib/compMembersApi.ts:81` | console, authenticated | - | Y | is_admin() (role + AAL2) | names match, required args sent | executed on the local chain, keys compared with the client type: match |
| 39 | `admin_list_comp_member_audit` | `src/lib/compMembersApi.ts:86` | console, authenticated | - | Y | is_admin() (role + AAL2) | names match, required args sent | executed on the local chain, keys compared with the client type: match |
| 40 | `admin_search_role_candidates` | `src/lib/compMembersApi.ts:92`, `src/lib/staffAccessApi.ts:46` | console, authenticated | - | Y | is_admin() (role + AAL2) | names match, required args sent | executed on the local chain, keys compared with the client type: match |
| 41 | `admin_set_comp_member` | `src/lib/compMembersApi.ts:106` | console, authenticated | - | Y | is_admin() (role + AAL2) | names match, required args sent | executed on the local chain, keys compared with the client type: match |
| 42 | `admin_coupon_usage_counts` | `src/lib/couponsApi.ts:347` | console, authenticated | - | Y | is_admin() (role + AAL2) | names match, required args sent | executed (empty object); client reads only the keys: match |
| 43 | `operations_alerts_admin_summary` | `src/lib/operationsAlertsApi.ts:269`, `src/lib/operationsAlertsApi.ts:275` | console, authenticated | - | Y | is_staff() | names match, required args sent | executed on the local chain, keys compared with the client type: match |
| 44 | `operations_alerts_list` | `src/lib/operationsAlertsApi.ts:280` | console, authenticated | - | Y | is_staff() | names match, required args sent | executed (empty); `OperationsAlert` fields not compared |
| 45 | `operations_alert_timeline` | `src/lib/operationsAlertsApi.ts:290` | console, authenticated | - | Y | is_staff() | names match, required args sent | not executed; read through `safeObject` |
| 46 | `operations_digest_list` | `src/lib/operationsAlertsApi.ts:300` | console, authenticated | - | Y | is_staff() | names match, required args sent | executed (empty); not compared |
| 47 | `operations_digest_preview` | `src/lib/operationsAlertsApi.ts:306` | console, authenticated | - | Y | is_staff() | names match, required args sent | executed: normalised by `normalizeOperationsDigest`; not compared key by key |
| 48 | `operations_alert_settings_get` | `src/lib/operationsAlertsApi.ts:311` | console, authenticated | - | Y | is_staff() | names match, required args sent | executed on the local chain, keys compared with the client type: match for the fields read; `dispatch_*` settings are not in the client type (F-X11-005) |
| 49 | `operations_alert_settings_update` | `src/lib/operationsAlertsApi.ts:333` | console, authenticated | - | Y | is_admin() (role + AAL2) | names match, required args sent | returns the settings object, normalised by `normalizeOperationsAlertSettings` |
| 50 | `operations_health_summary` | `src/lib/operationsHealthApi.ts:224`, `src/lib/operationsHealthApi.ts:233` | console, authenticated | - | Y | is_staff() | names match, required args sent | executed: object with `jobs[]`; the client normalises defensively; not compared key by key |
| 51 | `set_product_snooze` | `src/lib/opsApi.ts:345` | console, authenticated | - | Y | is_admin() or is_branch_operator(branch) | names match, required args sent | result discarded (client reads `error` only) |
| 52 | `clear_product_snooze` | `src/lib/opsApi.ts:357` | console, authenticated | - | Y | is_admin() or is_branch_operator(branch) | names match, required args sent | result discarded (client reads `error` only) |
| 53 | `set_modifier_snooze` | `src/lib/opsApi.ts:372` | console, authenticated | - | Y | is_admin() or is_branch_operator(branch) | names match, required args sent | result discarded (client reads `error` only) |
| 54 | `clear_modifier_snooze` | `src/lib/opsApi.ts:384` | console, authenticated | - | Y | is_admin() or is_branch_operator(branch) | names match, required args sent | result discarded (client reads `error` only) |
| 55 | `set_variant_snooze` | `src/lib/opsApi.ts:405` | console, authenticated | - | Y | is_admin() or is_branch_operator(branch) | names match, required args sent | result discarded (client reads `error` only) |
| 56 | `clear_variant_snooze` | `src/lib/opsApi.ts:417` | console, authenticated | - | Y | is_admin() or is_branch_operator(branch) | names match, required args sent | result discarded (client reads `error` only) |
| 57 | `set_branch_delivery_pause` | `src/lib/opsApi.ts:438` | console, authenticated | - | Y | is_admin() or is_call_center() | names match, required args sent | result discarded (client reads `error` only) |
| 58 | `clear_branch_delivery_pause` | `src/lib/opsApi.ts:449` | console, authenticated | - | Y | is_admin() or is_call_center() | names match, required args sent | result discarded (client reads `error` only) |
| 59 | `set_delivery_area_disabled` | `src/lib/opsApi.ts:466` | console, authenticated | - | Y | is_admin() or is_call_center() | names match, required args sent | result discarded (client reads `error` only) |
| 60 | `clear_delivery_area_disabled` | `src/lib/opsApi.ts:476` | console, authenticated | - | Y | is_admin() or is_call_center() | names match, required args sent | result discarded (client reads `error` only) |
| 61 | `request_branch_delivery_pause` | `src/lib/opsApi.ts:521` | console, authenticated | - | Y | is_admin() or is_branch_operator(branch) | names match, required args sent | result discarded (client reads `error` only) |
| 62 | `resolve_branch_delivery_request` | `src/lib/opsApi.ts:576` | console, authenticated | - | Y | is_admin() or is_call_center() | names match, required args sent | body read: `status` returned on every path, `expired` handled by the call-centre console |
| 63 | `cancel_branch_delivery_request` | `src/lib/opsApi.ts:588` | console, authenticated | - | Y | is_admin() or is_branch_operator(branch) | names match, required args sent | result discarded (client reads `error` only) |
| 64 | `branch_reference_reveal` | `src/lib/opsApi.ts:642` | console, authenticated | - | Y | is_admin() or is_branch_operator(branch) | names match, required args sent | body read: `value` returned on both paths |
| 65 | `admin_list_staff` | `src/lib/staffAccessApi.ts:42` | console, authenticated | - | Y | is_admin() (role + AAL2) | names match, required args sent | executed on the local chain, keys compared with the client type: match |
| 66 | `admin_set_user_role` | `src/lib/staffAccessApi.ts:53` | console, authenticated | - | Y | is_admin() (role + AAL2) | names match, required args sent | executed on the local chain, keys compared with the client type: match |
| 67 | `admin_list_role_change_audit` | `src/lib/staffAccessApi.ts:61` | console, authenticated | - | Y | is_admin() (role + AAL2) | names match, required args sent | executed on the local chain, keys compared with the client type: match |
| 68 | `whatsapp_login_enabled` | `m:services/api.ts:116` | mobile, anon | Y | Y | none (anon grant, boolean only) | names match, required args sent | boolean: match |
| 69 | `request_customer_pos_resend` | `m:services/api.ts:429` | mobile, authenticated | - | Y | caller = auth.uid() | names match, required args sent | body read: `outcome`/`state`/`reason`/`message`; the screen acts on `reason = order_cancelled` only and re-reads the row |
| 70 | `begin_checkout_session` | `m:services/api.ts:448` | mobile, authenticated | - | Y | caller = auth.uid() | names match, required args sent | returns the `checkout_sessions` row; the app reads `id,total,currency,status,order_id`: match |
| 71 | `preview_loyalty_points` | `m:services/api.ts:555` | mobile, authenticated | - | Y | caller = auth.uid() | names match, required args sent | body read: the two keys the app reads are returned |
| 72 | `register_push_device` | `m:services/api.ts:741` | mobile, authenticated | - | Y | caller = auth.uid() | names match, required args sent | returns the `push_devices` row (own): match |
| 73 | `deactivate_push_device` | `m:services/api.ts:755` | mobile, authenticated | - | Y | caller = auth.uid() | names match, required args sent | result discarded (client reads `error` only) |
| 74 | `export_my_data` | `m:services/api.ts:778` | mobile, authenticated | - | Y | caller = auth.uid() | names match, required args sent | jsonb document, parsed by `dataExport.ts` (not compared key by key) |

## Table reads and writes made through PostgREST (97 call sites)

`select *` was accepted only where `authenticated` (and `anon` for the guest-browsable tables) holds SELECT on every column of the table, because PostgREST expands `*` to all columns and one revoked column fails the whole call. Explicit column lists were checked column by column against `pg_attribute` and `has_column_privilege`.

| # | Client | Table.op | Call sites | What it sends or selects | Column grants and policy | Verdict |
|---|---|---|---|---|---|---|
| 1 | console | `profiles`.select | `src/lib/api.ts:390`, `src/lib/api.ts:421` | `*` | own row or is_staff(); update: columns full_name,email only for authenticated (phone, role, points not granted) | OK: every column granted to the calling role |
| 2 | console | `integration_sync_logs`.select | `src/lib/api.ts:754` | explicit columns | is_staff() | OK: all columns exist and are granted |
| 3 | console | `payment_records`.select | `src/lib/api.ts:776` | explicit columns | is_staff() | OK: all columns exist and are granted |
| 4 | console | `lazywait_catalog_items`.select | `src/lib/api.ts:792` | explicit columns | is_staff() | OK: all columns exist and are granted |
| 5 | console | `branches`.select | `src/lib/api.ts:834`, `src/lib/opsApi.ts:327` | `*` | admin write; anon/auth see active; staff all | OK: every column granted to the calling role |
| 6 | console | `categories`.select | `src/lib/api.ts:835` | `*` | admin write; active public | OK: every column granted to the calling role |
| 7 | console | `products`.select | `src/lib/api.ts:836`, `src/lib/api.ts:1358` | `*` | admin write; active public | OK: every column granted to the calling role |
| 8 | console | `product_variants`.select | `src/lib/api.ts:839` | explicit columns | active public; staff all | OK: all columns exist and are granted |
| 9 | console | `modifier_groups`.select | `src/lib/api.ts:842` | `*` | public read | OK: every column granted to the calling role |
| 10 | console | `modifiers`.select | `src/lib/api.ts:843` | `*` | active public | OK: every column granted to the calling role |
| 11 | console | `product_modifier_groups`.select | `src/lib/api.ts:845` | `*` | public read | OK: every column granted to the calling role |
| 12 | console | `branch_product_availability`.select | `src/lib/api.ts:847`, `src/lib/opsApi.ts:146`, `src/lib/opsApi.ts:167` | `*` | public read; admin write | OK: every column granted to the calling role |
| 13 | console | `app_settings`.select | `src/lib/api.ts:849`, `src/lib/opsApi.ts:266` | `*` | public read; admin update | OK: every column granted to the calling role |
| 14 | console | `branch_delivery_zones`.select | `src/lib/api.ts:854` | explicit columns | anon/auth see active; staff all | OK: all columns exist and are granted |
| 15 | console | `orders`.select | `src/lib/api.ts:976`, `src/lib/api.ts:1206` | explicit columns | own or is_staff(); authenticated holds SELECT on 27 of 55 columns | OK: customer-role path (vestigial, see the no-caller table); the `head:true` count of `id` for branch deletion works because `orders_select_own_or_staff` admits is_staff() |
| 16 | console | `order_items`.select | `src/lib/api.ts:1028` | `*` | caller_can_read_order() | OK: every column granted to the calling role |
| 17 | console | `addresses`.select | `src/lib/api.ts:1071` | `*` | own rows (ALL); staff may read | OK: every column granted to the calling role |
| 18 | console | `addresses`.insert | `src/lib/api.ts:1073` | insert payload | own rows (ALL); staff may read | OK: columns written exist; table-level write grant plus admin/own policy |
| 19 | console | `addresses`.update | `src/lib/api.ts:1076` | update payload | own rows (ALL); staff may read | OK: columns written exist; table-level write grant plus admin/own policy |
| 20 | console | `addresses`.delete | `src/lib/api.ts:1080` | delete payload | own rows (ALL); staff may read | OK: columns written exist; table-level write grant plus admin/own policy |
| 21 | console | `coupons`.select | `src/lib/api.ts:1093`, `src/lib/couponsApi.ts:280` | `*` | admin only (ALL) | OK: every column granted to the calling role |
| 22 | console | `coupons`.insert | `src/lib/api.ts:1094`, `src/lib/couponsApi.ts:304` | insert payload | admin only (ALL) | OK: columns written exist; table-level write grant plus admin/own policy |
| 23 | console | `coupons`.update | `src/lib/api.ts:1096`, `src/lib/couponsApi.ts:315`, `src/lib/couponsApi.ts:382` | update payload | admin only (ALL) | OK: columns written exist; table-level write grant plus admin/own policy |
| 24 | console | `coupons`.delete | `src/lib/api.ts:1098`, `src/lib/couponsApi.ts:406` | delete payload | admin only (ALL) | OK: columns written exist; table-level write grant plus admin/own policy |
| 25 | console | `branches`.delete | `src/lib/api.ts:1143` | delete payload | admin write; anon/auth see active; staff all | OK: columns written exist; table-level write grant plus admin/own policy |
| 26 | console | `branch_product_availability`.upsert | `src/lib/api.ts:1150` | upsert payload | public read; admin write | OK: `is_available` only; trigger `normalize_branch_availability` clears the snooze fields when it becomes true |
| 27 | console | `app_settings`.update | `src/lib/api.ts:1155` | update payload | public read; admin update | OK: keys from `brandPatchToDb`/`loyaltyPatchToDb`/support form all exist as columns; admin policy |
| 28 | console | `checkout_sessions`.select | `src/lib/api.ts:1207` | explicit columns | own or is_staff() | OK: all columns exist and are granted |
| 29 | console | `homepage_banners`.select | `src/lib/api.ts:1242`, `src/lib/api.ts:1359` | `*` | admin write; anon/auth see active in-window rows; staff see all | OK: every column granted to the calling role |
| 30 | console | `homepage_banners`.insert | `src/lib/api.ts:1248` | insert payload | admin write; anon/auth see active in-window rows; staff see all | OK: columns written exist; table-level write grant plus admin/own policy |
| 31 | console | `homepage_banners`.update | `src/lib/api.ts:1250` | update payload | admin write; anon/auth see active in-window rows; staff see all | OK: columns written exist; table-level write grant plus admin/own policy |
| 32 | console | `homepage_banners`.delete | `src/lib/api.ts:1252` | delete payload | admin write; anon/auth see active in-window rows; staff see all | OK: columns written exist; table-level write grant plus admin/own policy |
| 33 | console | `legal_documents`.select | `src/lib/api.ts:1391` | `*` | admin write; anon/auth see active rows; staff all | OK: every column granted to the calling role |
| 34 | console | `legal_documents`.update | `src/lib/api.ts:1393` | update payload | admin write; anon/auth see active rows; staff all | OK: columns written exist; table-level write grant plus admin/own policy |
| 35 | console | `branch_working_hours`.select | `src/lib/branchConfigApi.ts:53` | explicit columns | public read | OK: all columns exist and are granted |
| 36 | console | `branch_delivery_areas`.select | `src/lib/branchConfigApi.ts:81`, `src/lib/branchConfigApi.ts:100` | explicit columns | staff, call centre, branch operator | OK: all columns exist and are granted |
| 37 | console | `campaigns`.select | `src/lib/campaigns.ts:148` | `*` | admin write; anon sees active code-less campaigns; staff read all | OK: every column granted to the calling role |
| 38 | console | `campaigns`.insert | `src/lib/campaigns.ts:150` | insert payload | admin write; anon sees active code-less campaigns; staff read all | OK: columns written exist; table-level write grant plus admin/own policy |
| 39 | console | `campaigns`.update | `src/lib/campaigns.ts:153` | update payload | admin write; anon sees active code-less campaigns; staff read all | OK: columns written exist; table-level write grant plus admin/own policy |
| 40 | console | `campaigns`.delete | `src/lib/campaigns.ts:157` | delete payload | admin write; anon sees active code-less campaigns; staff read all | OK: columns written exist; table-level write grant plus admin/own policy |
| 41 | console | `loyalty_multipliers`.select | `src/lib/loyaltyCampaignsApi.ts:57` | explicit columns | admin write; staff read | OK: all columns exist and are granted |
| 42 | console | `loyalty_multipliers`.insert | `src/lib/loyaltyCampaignsApi.ts:79` | insert payload | admin write; staff read | OK: columns written exist; table-level write grant plus admin/own policy |
| 43 | console | `loyalty_multipliers`.update | `src/lib/loyaltyCampaignsApi.ts:88` | update payload | admin write; staff read | OK: columns written exist; table-level write grant plus admin/own policy |
| 44 | console | `loyalty_multipliers`.delete | `src/lib/loyaltyCampaignsApi.ts:93` | delete payload | admin write; staff read | OK: columns written exist; table-level write grant plus admin/own policy |
| 45 | console | `staff_branch_assignments`.select | `src/lib/opsApi.ts:132` | explicit columns | own row or is_admin() | OK: all columns exist and are granted |
| 46 | console | `branch_variant_availability`.select | `src/lib/opsApi.ts:197`, `src/lib/opsApi.ts:293` | explicit columns | public read; admin write | OK: all columns exist and are granted |
| 47 | console | `branch_modifier_availability`.select | `src/lib/opsApi.ts:217`, `src/lib/opsApi.ts:235` | explicit columns | public read | OK: all columns exist and are granted |
| 48 | console | `branch_delivery_requests`.select | `src/lib/opsApi.ts:492`, `src/lib/opsApi.ts:540` | explicit columns | staff, call centre, branch operator | OK: all columns exist and are granted |
| 49 | console | `branch_reference_entries`.select | `src/lib/opsApi.ts:602` | explicit columns | staff, call centre, branch operator; secrets have no value column content | OK: all columns exist and are granted |
| 50 | mobile | `profiles`.update | `m:features/profile/profileService.ts:9` | update payload | own row or is_staff(); update: columns full_name,email only for authenticated (phone, role, points not granted) | OK: writes `full_name,email`, the only two columns granted for UPDATE |
| 51 | mobile | `profiles`.select | `m:services/api.ts:105` | `*` | own row or is_staff(); update: columns full_name,email only for authenticated (phone, role, points not granted) | OK: every column granted to the calling role |
| 52 | mobile | `branches`.select | `m:services/api.ts:129` | explicit columns | admin write; anon/auth see active; staff all | OK: all columns exist and are granted |
| 53 | mobile | `categories`.select | `m:services/api.ts:131` | explicit columns | admin write; active public | OK: all columns exist and are granted |
| 54 | mobile | `homepage_banners`.select | `m:services/api.ts:135` | explicit columns | admin write; anon/auth see active in-window rows; staff see all | OK: all columns exist and are granted |
| 55 | mobile | `products`.select | `m:services/api.ts:140` | explicit columns | admin write; active public | OK: all columns exist and are granted |
| 56 | mobile | `product_variants`.select | `m:services/api.ts:143` | explicit columns | active public; staff all | OK: all columns exist and are granted |
| 57 | mobile | `modifier_groups`.select | `m:services/api.ts:147` | explicit columns | public read | OK: all columns exist and are granted |
| 58 | mobile | `modifiers`.select | `m:services/api.ts:149` | explicit columns | active public | OK: all columns exist and are granted |
| 59 | mobile | `product_modifier_groups`.select | `m:services/api.ts:151` | `*` | public read | OK: every column granted to the calling role |
| 60 | mobile | `branch_product_availability`.select | `m:services/api.ts:153` | `*` | public read; admin write | OK: every column granted to the calling role |
| 61 | mobile | `branch_modifier_availability`.select | `m:services/api.ts:160` | `*` | public read | OK: every column granted to the calling role |
| 62 | mobile | `branch_variant_availability`.select | `m:services/api.ts:189` | explicit columns | public read; admin write | OK: all columns exist and are granted |
| 63 | mobile | `app_settings`.select | `m:services/api.ts:195`, `m:services/api.ts:225`, `m:services/api.ts:246` | explicit columns | public read; admin update | OK: all columns exist and are granted |
| 64 | mobile | `branch_delivery_zones`.select | `m:services/api.ts:257` | explicit columns | anon/auth see active; staff all | OK: all columns exist and are granted |
| 65 | mobile | `legal_documents`.select | `m:services/api.ts:301`, `m:services/api.ts:305` | explicit columns | admin write; anon/auth see active rows; staff all | OK: all columns exist and are granted |
| 66 | mobile | `orders`.select | `m:services/api.ts:391`, `m:services/api.ts:399` | explicit columns | own or is_staff(); authenticated holds SELECT on 27 of 55 columns | OK: the 27 listed columns are exactly the 27 granted; both embeds have one unambiguous FK |
| 67 | mobile | `checkout_sessions`.select | `m:services/api.ts:467` | explicit columns | own or is_staff() | OK: all columns exist and are granted |
| 68 | mobile | `comp_members`.select | `m:services/api.ts:614` | explicit columns | own row or is_admin(); authenticated holds SELECT on profile_id,is_active only | OK: all columns exist and are granted |
| 69 | mobile | `addresses`.select | `m:services/api.ts:644`, `m:services/api.ts:661` | `*` | own rows (ALL); staff may read | OK: every column granted to the calling role |
| 70 | mobile | `addresses`.insert | `m:services/api.ts:652` | insert payload | own rows (ALL); staff may read | OK: columns written exist; table-level write grant plus admin/own policy |
| 71 | mobile | `addresses`.update | `m:services/api.ts:663`, `m:services/api.ts:689` | update payload | own rows (ALL); staff may read | OK: columns written exist; table-level write grant plus admin/own policy |
| 72 | mobile | `addresses`.delete | `m:services/api.ts:677` | delete payload | own rows (ALL); staff may read | OK: columns written exist; table-level write grant plus admin/own policy |
| 73 | mobile | `push_devices`.select | `m:services/api.ts:731` | `*` | own row | OK: every column granted to the calling role |
| 74 | mobile | `account_deletion_requests`.select | `m:services/api.ts:788` | explicit columns | own row or is_staff() | OK: all columns exist and are granted |

## Edge Function invocations made by the clients

`verify_jwt` is from `supabase/config.toml`. Both clients send the signed-in user's JWT through supabase-js; the customer app is guest-open only for catalog reads, and every call below sits behind `AuthGate` (`apps/mobile/src/app/checkout.tsx`; `features/auth/guestBrowsingWiring.test.ts` lists the gated routes, and I read `app/checkout.tsx`, which is the one that matters).

| # | Client | Function and call site | verify_jwt | Body sent | Handler reads | Response the client reads | Verdict |
|---|---|---|---|---|---|---|---|
| 1 | mobile | `order-intake` (`apps/mobile/src/services/api.ts:352`) | true | `branchId, orderType, items, addressId, couponCode, notes, loyaltyPoints, idempotencyKey, paymentMethod` | the same nine, `index.ts:312-320` | `{order}` or `{error}`; only `order.id` is used (`CheckoutScreen.tsx:937-939`) | OK. The handler's order projection is 24 scalar columns, the app type has more; harmless because only `.id` is read. |
| 2 | mobile | `payment-initiate` (`api.ts:514`, via `invokePaymentFn` `:502`) | true | `checkoutSessionId, language` | `checkoutSessionId` (or `orderId`), `language`, `index.ts:51-54` | `status, reason, mode, invoiceId, checkoutUrl, needsVerify, checkoutSessionId, orderId` | OK. Every key is returned by a branch of the handler (`:91`, `:418`, `:470`, `:583`, `:633-636`). |
| 3 | mobile | `payment-verify` (`api.ts:517`) | true | `checkoutSessionId` | `checkoutSessionId` (or `orderId`), `payment-verify/index.ts:42-43` | `status, messageKey, orderId` | OK for keys. The status vocabulary (`paid`, `pending`, `failed`, `cancelled`, `expired`) is handled in `CheckoutScreen`; not compared exhaustively. |
| 4 | mobile | `payment-verify` abandon (`api.ts:525`) | true | `checkoutSessionId, action: 'abandon'` | `body.action === 'abandon'`, `index.ts:52` | same as 3 | OK. |
| 5 | mobile | `account-delete-request` send (`api.ts:800`) | true | `action: 'send_otp', language` | `body.action`, `body.language`, `index.ts:106-112` | `status, reauthAvailable` | OK. |
| 6 | mobile | `account-delete-request` submit (`api.ts:808`) | true | `action: 'submit', method, code, password` | `method`, `code`, `password`, `index.ts:131-138` | `status, requestId, verified, existing, code` | OK. The "in flight" status list in the client (`api.ts:790`) and in the handler (`index.ts:126`) and the partial unique index are the same six values. |
| 7 | console | `whatsapp-test-config` (`src/lib/api.ts:543`) | true | `action: status` or `test_send, phone, language` | `payload.action, phone, language`, `index.ts:36-52` | the 14 status booleans and `{ok,message,status}` | OK, field for field against `WhatsAppOtpStatus`. |
| 8 | console | `email-test-config` (`api.ts:578`) | true | `action: status` or `test_send, to` | `payload.action, to`, `index.ts:55-62` | `EmailServerStatus` fields | OK. |
| 9 | console | `payment-test-config` (`api.ts:711`) five actions | true | `status, test_connection, verify_order {orderId}, test_checkout, test_checkout_result {invoiceId, chargeId}` | `payload.action, orderId, chargeId, invoiceId`, `index.ts:75, 144-284` | `{status,message}`, `{ok,message,invoiceId,checkoutUrl,...}` | OK. The `chargeId` alias is deliberate and read as a fallback (`index.ts:284`). |
| 10 | console | `lazywait-catalog` (`api.ts:798`) | true | `action: 'pull'` | admin gate only; the body is not read | `{status,counts,errors,pulled_at}` | OK, `index.ts:121`. |
| 11 | console | `push-dispatch` order_status (`api.ts:1046`) fire-and-forget | false | `action, orderId, status` | `body.action, status, orderId`, `index.ts:343-356` | none (`.catch(() => {})`) | OK. The handler answers `unknown status` for a status outside its copy table; failure is swallowed by design. |
| 12 | console | `push-dispatch` test and broadcast (`api.ts:1413`) | false | `action, titleEn, titleAr, bodyEn, bodyAr` | the same four, `index.ts:510-513` | `PushSendResult` | OK. The client reads `error` then `reason` (`pushErrorMessage`), which are the two keys the handler uses for refusals and dependency failures. |
| 13 | console | `staff-accounts` (`src/lib/staffAccountsApi.ts:34`) four actions | true | `list; create {email,password,fullName,role,branchId,reason}; reset_password {userId,password}; delete {userId}` | `payload.email, password, fullName, role, branchId, reason, userId`, `index.ts:101-192` | `{accounts:[{id,fullName,email,role,branchId}]}` etc. | OK. The 12-character minimum password is the same constant on both sides (`guards.ts:20`, `src/components/admin/staffAccounts.ts:18`). |
| 14 | console | `admin-push-dispatch` (`src/lib/adminPushApi.ts:120`) | false | `endpoint, title, body, titleEn, bodyEn, url, tag, ttl` | direct mode, `index.ts:197-205` | error only | OK. A failure throws the transport error and discards the server's diagnosis (F-TAA1-005). |

## Edge Function to SQL calls (service role, or the caller's JWT where stated)

All 40 functions exist, the argument names sent equal the parameters, every required parameter is sent, and every function called with the service key is granted to `service_role` and refused to `anon` and `authenticated` (read from `has_function_privilege`). Only the eight `is_admin` calls and the two `staff-accounts` calls (`admin_set_user_role`, `admin_set_staff_branch`) run as the caller; all three are granted to `authenticated` and gate on `is_admin()`.

| # | Edge Function | SQL functions it calls | Role used | Verdict |
|---|---|---|---|---|
| 1 | `order-intake` | `place_customer_order` (caller JWT, `restRpc`, `index.ts:308-321`); the POS sync is an HTTP kick of `lazywait-sync`, not an RPC | caller | OK. Nine arguments, same names as the client body. |
| 2 | `payment-initiate` | `begin_payment_attempt`, `begin_session_attempt` | service | OK. Return columns `attempt_id, reference_*, provider_ref, provider_checkout_ref, checkout_url, amount, currency, mode, reused` are the ones the handler reads (`index.ts:626-636`). |
| 3 | `payment-verify` and `_shared/moyasarVerify.ts` | `finalize_checkout_session`, `confirm_order_payment` | service | OK. |
| 4 | `payment-refund` | `claim_order_refund`, `finalize_order_refund` | service | OK. Row fields `refund_id, order_id, provider, charge_ref, idempotency_key, amount, currency, attempt_count`. |
| 5 | `lazywait-sync` | `reap_stale_lazywait_syncs`, `claim_lazywait_sync_one`, `claim_lazywait_sync_batch`, `begin_lazywait_create_attempt`, `record_lazywait_sync` (14 sites) | service | OK. |
| 6 | `push-dispatch` | `is_admin` (caller), `claim_pos_sync_notification`, `release_pos_sync_notification`, `finalize_pos_sync_notification`, `validate_pos_sync_notification_before_send` | caller / service | OK. |
| 7 | `account-delete-request`, `account-delete-process`, `account-delete-scheduler` | `otp_get_active_challenge`, `otp_increment_attempt`, `otp_consume`, `create_account_deletion_request`, `claim_due_account_deletions`, `anonymize_account_data`, `verify_account_deletion_process_secret` | service | OK. `resolve_account_deletion_request` is named in a comment (`account-delete-process/index.ts:114`) but called by nothing: F-X11-001. |
| 8 | `whatsapp-send-otp`, `whatsapp-verify-otp`, `whatsapp-test-config`, `whatsapp-webhook`, `auth-send-sms-whatsapp` | `otp_begin_send`, `otp_reserve_send`, `otp_release_send`, `otp_get_active_challenge`, `otp_increment_attempt`, `otp_consume`, `mark_phone_verified`, `record_whatsapp_message` | service | OK. |
| 9 | `staff-accounts` | `is_admin`, `admin_set_user_role`, `admin_set_staff_branch` (caller), `record_admin_action` (service; arguments built by `staffAuditArgs`) | caller / service | OK. `admin_clear_staff_branch` is not called (dead table below). |
| 10 | `operations-alert-dispatch` | `verify_operations_alert_dispatch_signature`, `operations_alerts_dispatch_recipients`, `claim_operations_alert_emails`, `release_operations_alert_email`, `finalize_operations_alert_email`, `is_admin` | service / caller | OK. `operations_alerts_dispatch_recipients` is `SETOF text`, read as `string[]`, `index.ts:208-217`. |
| 11 | `admin-push-dispatch` | `verify_admin_push_dispatch_signature`, `claim_admin_push_notifications`, `finalize_admin_push_notification`, `is_admin` | service / caller | OK. Row fields `id, title_ar, body_ar, title_en, body_en, url, tag, attempt_count`. |
| 12 | `lazywait-catalog`, `email-test-config`, `payment-test-config` | `is_admin` | caller | OK. |
| 13 | cron to Edge, from migrations | `/functions/v1/` + `account-delete-scheduler`, `admin-push-dispatch`, `lazywait-sync`, `operations-alert-dispatch`, `payment-refund` | n/a | OK. All five targets exist under `supabase/functions` and none of the removed Tap or Geidea functions is referenced. |

## Signed-out customer paths

The customer app is guest-open (`app/index.tsx` redirects to the tabs, `app/cart.tsx`, `app/select.tsx` and `app/product/[id].tsx` are not behind `AuthGate`). Everything a guest reaches:

| # | Call | Reached when signed out | `anon` can do it | Verdict |
|---|---|---|---|---|
| 1 | `catalog.all()` : `branches`, `categories`, `products`, `product_variants`, `modifier_groups`, `modifiers`, `product_modifier_groups`, `branch_product_availability`, `branch_modifier_availability`, `branch_variant_availability`, `app_settings`, `branch_delivery_zones` (`api.ts:129-257`) | yes | SELECT granted on every column of all twelve; every policy is `using (is_active)` or `using (true)` with no call to a function `anon` cannot execute | OK. This is the exact class `20260930_120000_product_variants_guest_read` repaired; the final state is clean. |
| 2 | `catalog.banners` (`api.ts:135`) | yes | granted; policy `is_active` and window | OK. |
| 3 | `legal.list`, `legal.byType` (`api.ts:299-308`) | yes | granted; `document_type` is unique so `maybeSingle` cannot see two rows | OK. |
| 4 | `rpc('whatsapp_login_enabled')` (`api.ts:116`) | yes, pre-login | EXECUTE granted to `anon` | OK. It is one of three `anon`-executable non-trigger functions (the other two are pure helpers). |
| 5 | `readLoyaltyRedemption`, `readLoyaltyExpiry` (`app_settings`) | yes | granted | OK. |
| 6 | `auth.signInWithOtp`, `auth.verifyOtp` | yes | GoTrue endpoints, not PostgREST | OK. |
| 7 | `compMembership.readComped` (`api.ts:614`) | called by `CheckoutScreen` only, which is gated; also returns `null` when `getUser()` has no user before it queries | n/a | OK. |
| 8 | `AddressProvider` load (`listMine`) | the effect returns before fetching when `authStatus` is `signed_out` | n/a | OK. |
| 9 | `validate_coupon`, `preview_loyalty_points`, `register_push_device`, `deactivate_push_device`, `export_my_data`, `request_customer_pos_resend`, `begin_checkout_session`, all four Edge calls | no: each sits in a route wrapped in `AuthGate` (`checkout`, `receipt/[id]`, `profile/*`, `account/delete`) | not executable by `anon`, as intended | OK. |
| 10 | web legal pages, `src/legal/main.ts:125` | yes | `legal_documents` granted to `anon` | OK. |

## Constants both sides must agree on

| # | Constant | Client | Server | Verdict |
|---|---|---|---|---|
| 1 | Refusal: phone not verified | `userMessage.ts` regex `verify your phone number before placing an order` | `place_customer_order`: `Please verify your phone number before placing an order.` | match |
| 2 | Refusal: open-order limit | `orders in progress\. please wait` | `You already have %s orders in progress. Please wait until one is ready before placing another.` | match |
| 3 | Refusal: hourly limit | `orders in the last hour\. please try again later` | `You have placed %s orders in the last hour. Please try again later.` | match |
| 4 | Refusal: line quantity | `order_items_quantity_max` | `place_customer_order` and `begin_session_attempt` (the latter reached only at payment start) | match |
| 5 | Refusal: card checkout replaced | `checkout_session_mismatch: payment_open` and `: order_placed` | `begin_checkout_session`, three raise sites | match |
| 6 | Refusal: points held by a card payment | `loyalty points are held by a card payment that is still open` | `place_order` and `insert_order_from_snapshot` (`Some of your loyalty points are held by a card payment that is still open. ...`) | match. The sibling refusal `Your loyalty points balance changed. Please rebuild your order.` (`begin_session_attempt`) is customer-actionable and is not mapped, so it shows the generic message (F-D2-007 is the same class). |
| 7 | Line quantity cap | `MAX_LINE_QUANTITY = 50` (`quantityLimit.ts:13`) | `> 50` refused | match |
| 8 | Order note, item note | 280 and 140 (`orderNote.ts:26,41`) | `enforce_order_note` 280; `order_item_note_is_acceptable` message `Item note is too long` | match |
| 9 | Name, address label, description, email | 80, 60, 500, 254 | `enforce_profile_text_bounds` 80 and 254, `enforce_address_bounds` 60, `enforce_address_description` 5..500 | match |
| 10 | Account-deletion in-flight statuses | six values (`api.ts:790`) | `has_active_account_deletion`, the unique index and the CHECK: the same six, plus `completed` and `failed` terminal | match |
| 11 | Order status, order type, payment status, user role enums | `OrderStatus`, `OrderType`, role unions in `src/types.ts` and `apps/mobile/src/types/db.ts` | `order_status`, `order_type`, `payment_status`, `user_role` | match |
| 12 | `lazywait_sync_state` values | `LazywaitSyncState` (`src/lib/api.ts:174-177`): nine | CHECK `orders_lazywait_sync_state_check`: the same nine | match |
| 13 | Manual-retry eligibility | `lazywaitRequeueEligibility` (`src/lib/lazywaitRequeue.ts`) | `lazywait_requeue_eligibility` | rule for rule and in the same order; the limit 5 is duplicated, `POS_MAX_ATTEMPTS = 5` against a literal 5 |
| 14 | Delivery and availability reason codes | `OpsReasonCode`, `DeliveryReasonCode` (`opsApi.ts:20-33`) | the `case`/`not in` lists in all six `set_*` / `request_*` functions and the four CHECKs | match |
| 15 | Staff password minimum | 12 (`staffAccounts.ts:18`) | `MIN_PASSWORD = 12` | match |
| 16 | Push platform and language | `ios`/`android`, `en`/`ar` | `register_push_device` and the two CHECKs | match |
| 17 | Coupon and campaign code | upper-case, length 32 max (`couponsApi.ts:190`) | CHECK upper-case, 3..32 | match |
| 18 | Realtime tables | `ops_change_events`, `order_change_events` (`useOpsChangeFeed.ts:85`, `AppContext.tsx:755`) | both are in `supabase_realtime` | match |
| 19 | Storage buckets | `banner-images`, `product-images` | both exist, public | match |

## Server objects with no caller

Client-executable non-trigger functions in `public`: 103. Those with no client call site and no Edge call: 27. Each was matched against SQL references (other function bodies), policies, and CHECK constraints; a function used by a policy must stay executable by the role that evaluates it.

| # | Function | Grant | Referenced from | Verdict |
|---|---|---|---|---|
| 1 | `resolve_account_deletion_request` | auth | nothing (a comment in `account-delete-process`) | Dead surface with a purpose nobody can use: F-X11-001. |
| 2 | `admin_upsert_branch_reference`, `admin_delete_branch_reference` | auth | nothing | The write half of a shipped feature has no client: F-X11-002. |
| 3 | `admin_clear_staff_branch` | auth | nothing | Dead. `admin_set_user_role` leaves `staff_branch_assignments` alone, and `is_branch_operator` also requires the `branch_staff` role, so a stale assignment confers nothing until the role is granted again; no finding, noted. |
| 4 | `admin_list_orders` | auth, `is_staff()` | nothing | Already F-DBM-10-008. |
| 5 | `list_failed_order_refunds` | auth, `is_admin()` | comments only; superseded by `list_payments_needing_attention`, which the console calls | Dead, admin-gated, bounded by `p_limit`; info. |
| 6 | `current_staff_branch_id`, `is_ops_operator`, `customer_pos_resend_eligibility` | auth | nothing | Dead helpers. Harmless: each only answers about the caller or its arguments; info. |
| 7 | `is_staff`, `is_call_center`, `is_branch_operator`, `caller_can_read_order` | auth | 31, 6, 6 and 2 policies | Needed: policies evaluate them as the caller. |
| 8 | `address_description_is_usable`, `loyalty_next_expiry_on` | anon and auth | other function bodies | Pure invoker helpers; the `anon` grant is not needed by any anon path (only `whatsapp_login_enabled` is). Info; the `anon` grant exposes nothing. |
| 9 | `customer_order_state`, `customer_manual_pos_resend_eligibility`, `customer_pos_resend_limit`, `lazywait_pos_ref_is_usable`, `lazywait_requeue_eligibility`, `loyalty_safe_reason`, `order_refund_due`, `point_in_active_delivery_zone`, `pos_confirmation_channel_active`, `profile_name_has_control_chars`, `profile_name_normalized`, `text_has_internal_order_number` | auth | other function bodies; two are SQL twins of client code (`lazywait_requeue_eligibility`, `customer_order_state`) | Pure helpers with no table access. The twins are kept in step by tests on the client side; I compared `lazywait_requeue_eligibility` by hand (constants table row 13). |

Edge Functions with no client caller (all have a non-client caller or none): `account-delete-process` and `account-delete-scheduler` (scheduler chain), `auth-send-sms-whatsapp` (Auth hook), `lazywait-sync` (cron and the `order-intake` kick), `lazywait-webhook`, `payment-webhook`, `payment-return`, `payment-admin-test-return`, `payment-refund` (cron), `whatsapp-webhook`, `operations-alert-dispatch` (cron). `whatsapp-send-otp` and `whatsapp-verify-otp` have no caller anywhere (F-EFA-04-003); their comment in `api.ts:717-719` still says the console test-send calls `whatsapp-send-otp`, and it does not (`api.ts:543` calls `whatsapp-test-config`).

Clients calling objects that no longer exist: none. Every RPC, table, bucket, Edge Function and Realtime table named in either client exists in the final chain, and a search of both clients for Tap and Geidea finds only the word "tap" in gesture code and in a sanitiser's key list (`apps/mobile/src/lib/observability/sanitize.ts:23`). No public table or function with `tap`, `geidea` or `charge` in its name remains (the one column, `order_refunds.charge_ref`, holds the Moyasar payment id).

Vestigial customer code in the console (`src/lib/api.ts`): the `orders.place`, `addresses` and `coupons.validate` calls have no screen. `orders.listWithItems` and `addresses.listMine` still RUN, from `AppContext.loadEverything` (`role === 'customer'` branch, `AppContext.tsx:526-531`), when a customer account signs in to the staff console, and their result only feeds the `NonStaffNotice` branch of `App.tsx`. Both are inside the customer's column grant and own-row policy (tables section), so nothing fails; the cost is a pointless order-history download for an account the console turns away. Info only.

## Findings index

| Id | Severity | One line |
|---|---|---|
| F-X11-001 | medium | `resolve_account_deletion_request` has no caller; a request in `manual_review` locks the account and cannot be resolved from any client |
| F-X11-002 | low | the branch reference sheet has no write client and no call-centre read, against the staff manual |
| F-X11-003 | low | the Lazywait import result and confirmation omit the sizes and options it hides |
| F-X11-004 | low | the Order Integrity card drops the four stranded-order fields that explain `failing` |
| F-X11-005 | low | email alert floor and language are server settings no client reads or sends; the owner guide says to change them |
| F-X11-006 | low | accountants poll two admin-only functions and the verification card silently hides |

## Findings

### F-X11-001  A customer or staff account held in manual review has no way out from any client, and the hold locks the account

- Severity: medium
- Aspect: X11 Client and server contracts, X06 Privacy and data protection
- Where: `supabase/migrations/20260810_120000_account_deletion_manual_review_resolution.sql` (`public.resolve_account_deletion_request`, gate `is_admin()`); `supabase/functions/account-delete-process/index.ts:123-126` and `:139-144` (the two ways a request enters `manual_review`); `src/components/admin/view/health/HealthSystemCard.tsx:191` (the only console surface); `supabase/migrations/20260715_130000_account_deletion_lock.sql` (`has_active_account_deletion`)
- Effective: yes
- What is wrong: `account-delete-process` moves a request to `manual_review` when a staff account asks to be deleted (`staff_account_requires_admin`), when an active order or payment still blocks it after the SLA (`blocked_*_over_sla`), and after persistent failures. `docs/account-deletion-scheduler.md:128` says "An administrator resolves it with `resolve_account_deletion_request`". No client calls that function: it is not in `src/`, `apps/mobile/`, any Edge Function or any script. The console shows a count ("Manual review") and nothing else: no list of requests, no id, no action. While a request sits in `manual_review` it counts as in flight, and `enforce_account_deletion_lock` (a BEFORE INSERT trigger on `orders`, `checkout_sessions`, `addresses` and `push_devices`) refuses every new unpaid order, checkout session, address and push-device row for that customer.
- Evidence: the console's only reference is `HealthSystemCard.tsx:191`, `<HealthMetric label={isAr ? 'مراجعة يدوية' : 'Manual review'} value={numberValue(d, 'manual_review_count')} />`. On the replayed chain a customer with a `manual_review` request that inserts a pending cash order gets `P0001 Account deletion in progress.`, and `resolve_account_deletion_request` called as a non-admin staff persona gets `42501 Only admins may resolve account deletion reviews`. The function's gate is `is_admin()`, which needs role `admin` and an AAL2 JWT, so a SQL session with no JWT cannot call it either (and going around that gate is not an option). The only route left is a raw PostgREST call with an administrator's AAL2 access token, which is not a procedure anyone can follow from the staff manual (it does not mention manual review at all).
- How to reproduce or confirm: Search the tree outside migrations, docs and tests for `resolve_account_deletion_request` (no caller). On the replayed local chain insert a `manual_review` request for a customer and try a pending cash order (`P0001`); call the RPC as a non-admin staff persona (`42501`). Local only.
- Impact: a customer whose deletion lands in manual review (an order that stayed open past the SLA is enough) cannot order by cash or save an address until someone resolves it, and their erasure request, a PDPL obligation, stays open. A staff account that asked to be deleted is held with the same lock and no visible reason to the administrator. The alert and the Health card report a number the owner cannot act on.
- Confidence: confirmed (no caller found by search of the whole tree; the lock and the gate executed on the local chain). Whether Production holds any such request is unknown.
- Suggested fix: direction only. A console list of `manual_review` requests (staff can already read the table, `account_deletion_requests_staff_read`) with retry and fail actions that call the existing RPC, and a paragraph in the staff manual.
- Live step implied: Console deploy (Vercel Production), an owner action; no database change. Resolving any real request is a live write needing owner approval.

### F-X11-002  The branch reference sheet can be read but not written from any client, and the manual describes both missing halves

- Severity: low
- Aspect: X11 Client and server contracts, X17 Documentation truth
- Where: `supabase/migrations/20260917_120000_branch_reference_entries.sql:182` and `:278` (`admin_upsert_branch_reference`, `admin_delete_branch_reference`, granted to `authenticated`); `docs/STAFF_MANUAL.md:223` and `:237-238`; `src/lib/opsApi.ts:600` (`branchReference`, the only reader); `src/components/ops/BranchConsole.tsx:126` and `:498` (the only place it is shown)
- Effective: yes
- What is wrong: two statements in the manual have no client behind them. "Administrators add and rotate these entries" (`STAFF_MANUAL.md:237-238`): no client calls either write RPC, and the table has only a SELECT policy (`bre_select_ops`), so the only way to create an entry is a raw API call with an AAL2 admin token. "The call centre can read every branch's entries" (`:223`): the server allows it (`is_call_center()` in the policy), but `CallCentreConsole` never reads or renders them, and the administrator console has no reference surface either, so the sheet is visible to branch operators only.
- Evidence: a search of the tree outside docs, migrations and tests for `upsert_branch_reference` and `delete_branch_reference` finds nothing; `grep branch_reference|BranchReference` in `src/` finds only `components/ops/BranchConsole.tsx`, `BranchReferenceCard.tsx`, `branchReference.ts` and `lib/opsApi.ts`.
- How to reproduce or confirm: Search the tree outside docs, migrations and tests for `upsert_branch_reference` and `delete_branch_reference` (nothing); read the `bre_select_ops` policy and `CallCentreConsole`. Local only.
- Impact: the feature that exists to keep branch credentials in Vault instead of in somebody's notes has no way to put a credential into Vault, so the people it was built for will keep them elsewhere, and `docs/BACKUP_RECOVERY.md:212` already records that no `branch_ref:` entry existed on the audit date it names. The call centre has no reference material while a customer is on the line, contrary to the manual.
- Confidence: confirmed for the missing callers; the intent (a UI planned for later) is unknown.
- Suggested fix: direction only. Either build the administrator editor and the call-centre read, or correct the two manual sentences until it exists.
- Live step implied: Console deploy (owner action) if the editor is built; none if only the manual sentences are corrected.

### F-X11-003  The Lazywait import result drops the sizes and options it hides, and the confirmation does not mention them

- Severity: low
- Aspect: X11 Client and server contracts
- Where: `src/lib/api.ts:289-293` (`LazywaitImportResult`), `src/components/admin/LazywaitCatalogMapping.tsx:125-140`; server `supabase/migrations/20260826_080000_import_lazywait_addon_groups.sql:295` (`import_lazywait_catalog`, which returns `variants` and `addons` as well)
- Effective: yes
- What is wrong: the RPC returns `categories`, `products`, `variants`, `branches` and `addons` (`groups`, `modifiers`, `links`), and deactivates product variants and add-on options that the latest pull does not carry (`UPDATE product_variants SET is_active = false ... WHERE ... lazywait_price_id not in (...)`). The client type has three keys; the message the admin reads is built from products and categories only; the confirm dialog says "categories & products are created/updated ... any local items NOT in Lazywait are hidden".
- Evidence: executed on the local chain, the result is `{"addons": {"links": ..., "groups": ..., "modifiers": {"created":0,"updated":0,"deactivated":0,"missing_from_cache":0}}, "branches": ..., "products": ..., "variants": {"created":0,"updated":0,"deactivated":0}, "categories": ...}`; the message built at `LazywaitCatalogMapping.tsx:135-139` prints only the products and categories lines. A product whose tiers all go inactive is also hidden by a second pass (`import_lazywait_catalog` step 4b), and that increment is folded into the product count.
- How to reproduce or confirm: On the replayed local chain call `import_lazywait_catalog` and read the returned object; compare its keys with `LazywaitImportResult` and the message built at `LazywaitCatalogMapping.tsx:135-139`. Local only.
- Impact: an import that hides a size or a required option (so that item can no longer be ordered, or the product is hidden by the 4b pass) reports "N hidden" only for products and says nothing about sizes or options; the administrator learns from a customer.
- Confidence: confirmed.
- Suggested fix: direction only. Widen the type and the message to the keys the server already returns, and say in the confirm text that sizes and options are included.
- Live step implied: Console deploy (Vercel Production), an owner action; no database change.

### F-X11-004  The Order Integrity card shows `failing` but not the stranded-order counts that cause it

- Severity: low
- Aspect: X11 Client and server contracts, X16 Observability and operations
- Where: `supabase/migrations/20260810_113000_order_integrity_stranded_orders_health.sql:135` and `:161-164` (`order_integrity_health_summary`); `src/lib/api.ts:1463-1477` (`OrderIntegrityHealth`); `src/components/admin/view/integrity/IntegritySummary.tsx:21-32`
- Effective: yes
- What is wrong: the server derives `overall_state = 'failing'` from `v_stranded > 0` and returns `stranded_order_count`, `stranded_dead_letter_count`, `stranded_missing_mapping_count` and `oldest_stranded_order_at`. The console's type and the summary tile list none of them; the tiles show incident counts (`open_critical_count` and others) and the state pill.
- Evidence: executed on the local chain, the summary object carries the four fields; `grep stranded` over `src/` (non-test) returns nothing.
- How to reproduce or confirm: On the replayed local chain call `order_integrity_health_summary` and read the four stranded fields; `grep stranded` over `src/` outside tests finds nothing. Local only.
- Impact: when the card is red because of stranded orders and no incident row exists for them (the delivered-and-blocked case in F-DBM-12-002), it shows `failing` over `Open Critical 0`, with no number to say why and no hint that the cause is orders rather than incidents.
- Confidence: confirmed that the fields are dropped; whether a given red state has no incident beside it depends on live data (unknown).
- Suggested fix: direction only. Add the four fields to the type and one tile or line.
- Live step implied: Console deploy (Vercel Production), an owner action; no database change.

### F-X11-005  The email alert floor and language are accepted by the server and documented as the owner's to change, but no client sends them

- Severity: low
- Aspect: X11 Client and server contracts, X17 Documentation truth
- Where: `supabase/migrations/20260903_120000_operations_alert_email_dispatch.sql:442` (`operations_alert_settings_update`), cases `:490` (`dispatch_language`) and `:499` (`dispatch_min_severity`); `src/lib/operationsAlertsApi.ts:91-103` (`OperationsAlertSettings` has neither) and `:237` (`normalizeOperationsAlertSettings`); `docs/OWNER_ACTIONS.md:2311`
- Effective: yes
- What is wrong: `operations_alert_settings_update` stores `dispatch_min_severity` (`warning` or `critical`, default `critical`) and `dispatch_language` (`en` or `ar`, default `en`). `operations_alert_settings_get` returns both (executed on the local chain: `"dispatch_language": "en"`, `"dispatch_min_severity": "critical"`), the console type has neither, `normalizeOperationsAlertSettings` drops them, no panel sends them, and a search of `src/` for either name finds nothing. `docs/OWNER_ACTIONS.md:2311` tells the owner to "lower `dispatch_min_severity` to `warning` temporarily" to force a faster signal. The RPC is `is_admin()` (role and AAL2), so that sentence can only be carried out by a raw API call with an AAL2 admin token.
- Evidence: the `case v_key` branches `when 'dispatch_language'` and `when 'dispatch_min_severity'` in the function body on the replayed chain; the console's `settingsUpdate` takes an arbitrary patch object but every caller builds it from the typed fields, none of which is either of these.
- How to reproduce or confirm: On the replayed local chain call `operations_alert_settings_get` and read both keys; search `src/` for `dispatch_min_severity` and `dispatch_language`. Local only.
- Impact: once `external_dispatch_enabled` is turned on, only critical alerts are mailed, in English only, and the documented way to widen that is not reachable from the console. The same is true of `app_settings.order_limit_open` and `order_limit_per_hour` (server-enforced customer order limits, documented as owner-set in `docs/OWNER_ACTIONS.md:5041-5042`, no console control).
- Confidence: confirmed for the missing client path. Whether the owner has another way in is unknown.
- Suggested fix: direction only. Add the two fields to the type and the alert settings form, or change the owner instruction to say where they are set.
- Live step implied: Console deploy (owner action), or none if only the owner instruction is reworded; setting the values live is an owner action at AAL2.

### F-X11-006  An accountant's browser calls two administrator-only functions on a timer, and the card silently disappears

- Severity: low
- Aspect: X11 Client and server contracts, X01 Access control
- Where: `src/components/admin/LiveOrdersPanel.tsx:151` (renders `OrdersRequiringVerificationCard` for every role, while `:146-148` wraps its sibling in `role === 'admin'`); `src/components/admin/view/orders/OrdersRequiringVerificationCard.tsx:41-48` and `src/components/admin/view/orders/ordersView.ts:73` (60 s refresh); `src/components/admin/PushToolsPanel.tsx:43`; server `list_pos_confirmation_required` and `customer_push_device_counts` (both `is_admin()`)
- Effective: yes
- What is wrong: `list_pos_confirmation_required` and `customer_push_device_counts` refuse anyone who is not an administrator at AAL2. The live-orders panel renders the verification card for accountants too, which then calls the first function on mount and every 60 seconds; the call fails and the `catch` sets the data to `null`, so the card hides itself.
- Evidence: executed on the local chain as a non-admin staff persona: `list_pos_confirmation_required` and `customer_push_device_counts` both raise `42501`, while `admin_order_stats` returns normally. The code's own comment on the sibling card says "Rendered for the admin role only (the RPC refuses everyone else)".
- How to reproduce or confirm: On the replayed local chain call `list_pos_confirmation_required` and `customer_push_device_counts` as a non-admin staff persona (both raise `42501`); read `LiveOrdersPanel.tsx:146-151`. Local only.
- Impact: an accountant opening Live Orders produces a refused API call a minute for as long as the tab is open, and never sees the ambiguous-POS queue even though the card reads like a shared read-only feed. If the intent is admin-only, the render is the miss; if accountants should see it, the gate is.
- Confidence: confirmed.
- Suggested fix: direction only. Gate the card by role like its sibling, or widen the function's gate to `is_staff()`.
- Live step implied: Console deploy (Vercel Production), an owner action; no database change. Widening the function's gate instead would need a migration applied by version, also an owner action.

## Not covered

- Live state: whether Production has the migrations and function versions the final chain assumes (the audit read the repository, as instructed); whether any account-deletion request is in `manual_review` today; the live `pg_default_acl` behind the grants (taken from `bootstrap.sql`, whose header says it is read from live).
- Argument types: names and arity were compared for all 74 client RPCs and 40 Edge-to-SQL functions; types were compared only where a value set matters (constants table). A type mismatch such as a number sent where `uuid` is expected would show as a run-time error and was not searched for.
- Return shapes not compared key by key: `operations_health_summary` (client normalises defensively), `operations_alerts_list`, `operations_alert_timeline`, `operations_digest_list`, `operations_digest_preview`, `order_integrity_incident_timeline`, `export_my_data` (parsed by `dataExport.ts`), and the item fields of `list_pos_confirmation_required` beyond the empty and the one-order case. Result-discarding calls (most `set_*`, `clear_*`, `reorder_*`) have no shape to compare.
- The status vocabulary `payment-verify` returns (`paid`, `pending`, `failed`, `cancelled`, `expired`) against every branch of `CheckoutScreen`; only the response keys were compared.
- Every `p_items` and `p_patch` JSON payload's inner keys beyond the order-item keys (`product_id`, `quantity`, `variant_id`, `modifier_ids`, `note`), which equal the keys `place_order` and `compute_order_snapshot` read.
- The mobile web export at `/app` runs the same bundle in a browser; CORS was checked only on the handler side (headers and `OPTIONS`), not by a browser.
- Edge Function behaviour beyond the contract (auth, money, retries) belongs to X01, X02, X03 and X09 and was not repeated.
