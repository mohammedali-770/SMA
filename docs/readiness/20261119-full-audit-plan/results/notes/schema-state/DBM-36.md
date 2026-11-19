# Schema state: DBM-36

Every object `supabase/migrations/20261013120000_payment_refund_visibility.sql`
creates, alters, drops or grants on. "Effective" was decided by grepping all of
`supabase/migrations/*.sql` for later definitions
(`grep -n "function public.<name>(" supabase/migrations/*.sql`, positive control:
the same grep finds this file's own definitions) and by reading the objects
back from clones of `sma_chain_template` (`audit_dbm_36_s1`, `audit_dbm_36_s2`,
dropped afterwards). Consolidated from `results/notes/slices/DBM-36-s1.md` and
`DBM-36-s2.md`.

Prefix `M/` is `supabase/migrations/`; `R/` is `20261016120000_refund_retry_backoff.sql`.

| Kind     | Name                                                                                      | file:line | Effective                                            |
| -------- | ----------------------------------------------------------------------------------------- | --------- | ---------------------------------------------------- |
| do block | `$pre$` pre-image guard (reads `pg_proc` only)                                            | 104       | n/a, runs once at apply                              |
| function | `public.claim_order_refund(text)` (dropped)                                               | 191       | yes (absent after this file; not re-created)         |
| function | `public.claim_order_refund(text, uuid[])` (created)                                       | 193       | no, `M/R:264`                                        |
| revoke   | `claim_order_refund(text, uuid[])` from public, anon, authenticated                       | 266       | no, re-issued `M/R:344`                              |
| grant    | `claim_order_refund(text, uuid[])` execute to service_role                                | 267       | no, re-issued `M/R:345`                              |
| index    | `public.integration_sync_logs_moyasar_unconfirmed_idx`                                    | 276       | yes                                                  |
| function | `public.order_integrity_watchdog()` (R14-R17 added)                                       | 290       | no, `M/R:449`; R14-R17 carried byte-identical        |
| function | `public.operations_health_snapshot_internal()`                                            | 984-2130  | no, `M/R:1163`; PG-25 predicates carried identical   |
| revoke   | `operations_health_snapshot_internal()` from public, anon, authenticated                  | 2132      | no, `M/R:2314`                                       |
| grant    | `operations_health_snapshot_internal()` execute to service_role                           | 2134      | no, `M/R:2316`                                       |
| comment  | `operations_health_snapshot_internal()`                                                   | 2137      | no, `M/R:2319`                                       |
| function | `public.payments_needing_attention_internal(integer)`, SECURITY DEFINER, stable           | 2171      | yes (only definition); `md5(prosrc)` `6dd733ccc74e`  |
| revoke   | `payments_needing_attention_internal(integer)` from public, anon, authenticated           | 2289      | yes                                                  |
| grant    | `payments_needing_attention_internal(integer)` execute to service_role                    | 2290      | yes                                                  |
| comment  | `payments_needing_attention_internal(integer)`                                            | 2292      | yes                                                  |
| function | `public.list_payments_needing_attention(integer)`, SECURITY DEFINER, stable, `is_admin()` | 2295      | yes (only definition); `md5(prosrc)` `9f4ceb05a05d`  |
| revoke   | `list_payments_needing_attention(integer)` from public, anon                              | 2309      | yes                                                  |
| grant    | `list_payments_needing_attention(integer)` execute to authenticated                       | 2310      | yes                                                  |
| comment  | `list_payments_needing_attention(integer)`                                                | 2312      | yes                                                  |
| do block | `$verify$` (catalog reads; one `set local role authenticated` call)                       | 2322      | n/a, runs once at apply                              |
| do block | `$probe$` (fixtures in an aborted sub-transaction, rollback proven)                       | 2524      | n/a, runs once at apply; advances two sequences only |

Clone ACLs: `claim_order_refund`, `order_integrity_watchdog`,
`operations_health_snapshot_internal` and `payments_needing_attention_internal`
are `service_role` only (anon call raised `permission denied`);
`list_payments_needing_attention` adds `authenticated`, called by
`src/lib/api.ts:716`. Only caller of `claim_order_refund` is
`supabase/functions/payment-refund/index.ts:88`.

Money path: untouched. The file's own `$verify$` block, replayed on the clone,
confirmed `place_order` `12b6816d256c` / `compute_order_snapshot`
`22e2d4293545` (`md5(pg_get_functiondef)`).
