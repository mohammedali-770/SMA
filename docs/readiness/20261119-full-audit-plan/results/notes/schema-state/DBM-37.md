# Schema state: DBM-37

Files: `supabase/migrations/20261014120000_export_my_data_payments.sql` (A) and
`supabase/migrations/20261015120000_cancelled_order_followups.sql` (B). Neither
creates, alters or drops a table, column, policy, index, trigger or cron job.

Later redefinitions were searched with
`grep -n "function public.<name>(" supabase/migrations/*.sql`. The search finds
the known earlier definitions (`20260912120000…:52`,
`20260721120000…:254`, `20260827120000…:142`), so it can find a positive. Only
three files sort after B (`20261016120000`, `20261017120000`,
`20261018120000`), and none redefines these three functions.

| Kind                                                                                                                                     | Name                                                          | File:line | Effective?      | Later definition |
| ---------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------- | --------- | --------------- | ---------------- |
| function (definer, `stable`, `search_path = public`, 0 args)                                                                             | `public.export_my_data()`                                     | A:214     | yes             | none             |
| revoke from `public, anon` / grant to `authenticated`                                                                                    | `export_my_data()`                                            | A:566-567 | yes             | none             |
| comment on function                                                                                                                      | `export_my_data()`                                            | A:569     | yes             | none             |
| do block (self-verification; writes `branches` if empty, `auth.users` x2, `checkout_sessions` x2, `payment_records` x2, all rolled back) | —                                                             | A:585-920 | n/a, apply-time |                  |
| do block (preconditions: money-path hashes, pre-image md5(prosrc) or own marker)                                                         | —                                                             | B:110-161 | n/a, apply-time |                  |
| function (definer, `search_path = public`)                                                                                               | `public.begin_lazywait_create_attempt(uuid, text)`            | B:172     | yes             | none             |
| revoke from `public, anon, authenticated` / grant to `service_role`                                                                      | `begin_lazywait_create_attempt(uuid, text)`                   | B:241-242 | yes             | none             |
| comment on function                                                                                                                      | `begin_lazywait_create_attempt(uuid, text)`                   | B:243     | yes             | none             |
| function (definer, `search_path = public`)                                                                                               | `public.requeue_lazywait_order(uuid)` returns `public.orders` | B:253     | yes             | none             |
| revoke from `public, anon` / grant to `authenticated`                                                                                    | `requeue_lazywait_order(uuid)`                                | B:307-308 | yes             | none             |
| comment on function                                                                                                                      | `requeue_lazywait_order(uuid)`                                | B:309     | yes             | none             |
| do block (self-verification; writes `branches`, 10 `orders` with explicit numbers, `integration_sync_logs`, all rolled back)             | —                                                             | B:316-521 | n/a, apply-time |                  |

Template ACLs (`pg_proc.proacl` on a clone): `export_my_data`
`{authenticated, service_role, owner}`; `begin_lazywait_create_attempt`
`{service_role, owner}`; `requeue_lazywait_order`
`{authenticated, service_role, owner}`. No `anon`, no PUBLIC. One overload each.

Template `md5(prosrc)` equals the body in these files: `26eba36676ba` (15 861),
`365fcc1b8d82` (1 854), `5b83a99cb110` (2 062).

Money path: neither file defines `place_order`, `compute_order_snapshot`,
`insert_order_from_snapshot`, `place_customer_order`, `validate_coupon` or any
loyalty/comp/refund-writing function, so no worked orders are recomputed for
this package. Both files assert, and the template confirms,
`md5(pg_get_functiondef)` `place_order` `12b6816d256c` and
`compute_order_snapshot` `22e2d4293545`. `export_my_data` only reads money
columns (`payment_records.amount`, `order_refunds.amount`, checkout totals, all
`numeric(10,2)` riyals) and reads no halala amount out of `raw`.

Non-transactional side effects of the self-checks: B inserts orders, so the
AFTER trigger `emit_orders_change_event` draws ids from the
`order_change_events` sequence, which the rollback does not return (harmless;
no SM- order number is drawn because `set_order_number` skips a supplied
number). A's `auth.users` insert fires `handle_new_user`, which writes a
profile (rolled back) and calls `claim_comp_membership` only for a confirmed
phone, which the fixture has not.
