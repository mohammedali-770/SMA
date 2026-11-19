# Schema state: DBM-27

Every object the three files create, alter, drop or grant on. "Effective" was
decided by grepping all of `supabase/migrations/*.sql` for later definitions
(`grep -ln "function public.<name>(" supabase/migrations/*.sql`, which finds the
known positives 20260712160000 ... 20260826100000 for
`insert_order_from_snapshot`, and five files for `branch_availability_sweep`),
also with a looser `function[^(]*<name>` pattern, then checked on a clone of
`sma_chain_template` (`pg_proc`, `pg_policy`, `pg_trigger`,
`information_schema.role_table_grants`, `has_column_privilege`).

| Kind | Name | File:line | Effective here? |
| --- | --- | --- | --- |
| do block | ordering guard (CHECK admits `earn_pending`; `place_order` and `admin_set_order_status` carry the 20260918120000 markers) | 20260921120000:70 | Ran at apply. |
| function (plpgsql) | `public.insert_order_from_snapshot(uuid, jsonb, text, text, uuid, text)`, SECURITY DEFINER, search_path pinned | 20260921120000:110 | Yes, last of six (20260712160000, 20260712170000, 20260821170000, 20260824130000, 20260826100000, this). prosrc md5 `0a3dcc0c6c6e`, 5 555 chars. ACL kept by `create or replace`: service_role and owner (asserted at :288-295). Writes `orders`, `order_items`, `order_item_modifiers`, `coupons.usage_count`, `profiles.loyalty_points`, `loyalty_transactions`. Callers: `begin_checkout_session` (20260826110000:130, zero-total, `'online','paid'`) and `finalize_checkout_session` (20260712170000:352, `'online','paid'`). F-DBM-27-001, -004, -005. |
| do block | self-verification | 20260921120000:235 | Ran at apply. Checks (a)-(e) are statement-shaped LIKE tests; (f) has_function_privilege for anon, authenticated, service_role. |
| grant | SELECT (`is_comped`, `comp_discount_amount`) on `public.orders` to authenticated | 20260922120000:59 | Yes; no later revoke (`grep -n "comp_discount_amount" supabase/migrations/*.sql \| grep -i "grant\|revoke"` finds only this file). Measured: authenticated t, anon f. |
| do block | self-verification | 20260922120000:63 | Ran at apply. F-DBM-27-007 (name only). |
| table | `public.branch_variant_availability` (PK branch_id, variant_id; FKs cascade to branches and product_variants; reason and source CHECKs, both admit NULL) | 20260923120000:51 | Yes, only definition. Read later by `place_order`/`compute_order_snapshot` (20260924120000) and the health snapshot (20260925120000, 20261003120000, 20261013120000, 20261016120000). |
| index | `bva_variant_id_idx`, partial `bva_snoozed_until_idx` | 20260923120000:66, 69 | Yes. |
| RLS | enabled | 20260923120000:76 | Yes. |
| revoke / grant | revoke all from public, anon, authenticated; SELECT to anon, authenticated; INSERT, UPDATE, DELETE to authenticated | 20260923120000:98-99, 111 | Yes. Measured: anon SELECT only; authenticated DELETE, INSERT, SELECT, UPDATE; service_role all (default privileges, not named). |
| policy | `bva_select_public` SELECT to anon, authenticated using true | 20260923120000:104-107 | Yes. |
| policy | `bva_admin_write` ALL to authenticated using/with check `is_admin()` | 20260923120000:112-115 | Yes. Measured: a customer's direct UPDATE affected 0 rows. |
| trigger | `set_branch_variant_availability_updated_at` BEFORE UPDATE → `set_updated_at()` | 20260923120000:117-120 | Yes. |
| column | `branch_availability_events.variant_id` FK on delete set null | 20260923120000:126-127 | Yes (measured `ON DELETE SET NULL`). |
| constraint | `bae_one_target` `num_nonnulls(product_id, modifier_id, variant_id) <= 1` | 20260923120000:135-137 | Yes (measured). |
| index | `bae_variant_id_idx` partial | 20260923120000:139 | Yes. |
| function (trigger) | `public.normalize_variant_availability()`, SECURITY DEFINER, search_path pinned | 20260923120000:144 | Yes, only definition. md5 `317e2bdd2097`. F-DBM-27-006. |
| trigger | `normalize_variant_availability` BEFORE INSERT OR UPDATE | 20260923120000:166-169 | Yes. |
| function (trigger) | `public.emit_variant_availability_event()`, SECURITY DEFINER | 20260923120000:171 | Yes. md5 `5c45017e8f4f`. Inserts `branch_availability_events`. |
| trigger | `emit_variant_availability_event` AFTER INSERT OR UPDATE | 20260923120000:224-227 | Yes. No DELETE (F-DBM-27-006). |
| function (trigger) | `public.signal_variant_availability_change()`, SECURITY DEFINER | 20260923120000:233 | Yes. md5 `dd7f73e7e700`. Calls `emit_ops_change_event(branch, 'availability')`. |
| trigger | `signal_variant_availability_change` AFTER INSERT OR UPDATE | 20260923120000:248-251 | Yes. |
| revoke | ALL on the three trigger functions from public, anon, authenticated | 20260923120000:253-255 | Yes. Measured ACL: service_role and owner. |
| function (plpgsql) | `public.set_variant_snooze(uuid, uuid, integer, text, text)`, SECURITY DEFINER | 20260923120000:262 | Yes, only definition. md5 `4fbd45189f4c`. Gate first (`is_admin() or is_branch_operator(p_branch_id)`), then bounds, active tier, branch exists. Does not consult `app_settings.variant_closing_enabled` (added later by 20260926120000; CLAUDE.md §8 records this). |
| function (plpgsql) | `public.clear_variant_snooze(uuid, uuid)`, SECURITY DEFINER | 20260923120000:330 | Yes. md5 `c14ba219ad8b`. |
| revoke / grant | ALL from public, anon; EXECUTE to authenticated, for both RPCs | 20260923120000:358-361 | Yes. Measured ACL: authenticated, service_role, owner. anon got `42501 permission denied`. |
| comment | on `set_variant_snooze` | 20260923120000:363 | Yes. |
| column | `branch_availability_runs.variants_reopened` integer not null default 0 | 20260923120000:367-368 | Yes. |
| function (plpgsql) | `public.branch_availability_sweep()`, SECURITY DEFINER | 20260923120000:376 | Yes, last of five (20260820111000, 20260820121000, 20260820140000, 20260822090000, this). md5 `0872a5680f2b`. Writes `branch_availability_runs`, `branch_product_availability`, `branch_modifier_availability`, `branch_variant_availability`, `branches`, `branch_delivery_areas`. Advisory lock taken after the run row is inserted. |
| revoke / grant | ALL from public, anon, authenticated; EXECUTE to service_role | 20260923120000:505-506 | Yes. Measured ACL: service_role and owner. |
| do block | self-verification | 20260923120000:513 | Ran at apply. F-DBM-27-002, F-DBM-27-003. |

## Money path: worked orders for the effective `insert_order_from_snapshot`

Settings on the clone: VAT 15 % inclusive, `points_per_riyal` 1.00,
`discount_per_point` 0.10, `loyalty_pickup_only` true, `min_points_to_redeem`
set to 0 for the run. Product a0..01 is 32.00, branch delivery fee 15.00. Each
snapshot came from the effective `compute_order_snapshot` (20260924120000) and
was inserted with `insert_order_from_snapshot(..., 'online', 'paid', ...)`.
Starting balances: W 500, comp member M 200. Coupon `AUDTEN` 10 %.

| Order | By hand | Stored |
| --- | --- | --- |
| A pickup, W, 2 x 32.00 | subtotal 64.00; total 64.00; VAT 64 x 15/115 = 8.348 → 8.35; earn floor(64.00 x 1) = 64 pending; balance unchanged 500 | 64.00, 0.00, 0.00, 0.00, VAT 8.35, total 64.00, earned 64; ledger `earn_pending 64 balance_after 500` |
| B delivery, W, 2 x 32.00 | 64.00 + 15.00 = 79.00; VAT 79 x 15/115 = 10.304 → 10.30; pickup-only so earn 0; no ledger row | 64.00, fee 15.00, VAT 10.30, total 79.00, earned 0; no ledger row |
| C pickup, comped M, 2 x 32.00, AUDTEN, 100 points requested | comp covers 64.00; coupon and loyalty moot (0); total 0; VAT 0; earn 0; no debit; coupon not consumed | discount 0.00, loyalty 0.00, VAT 0.00, total 0.00, comped, comp 64.00, earned 0, redeemed 0; no ledger row; balance 200 |
| D pickup, W, 2 x 32.00, AUDTEN, 100 points | coupon 6.40; loyalty 100 x 0.10 = 10.00; total 64 − 6.40 − 10.00 = 47.60; VAT 47.60 x 15/115 = 6.209 → 6.21; earn floor(47.60) = 47 pending; balance 500 − 100 = 400 | discount 6.40, loyalty 10.00, VAT 6.21, total 47.60, earned 47, redeemed 100; ledger `redeem -100 400`, `earn_pending 47 400`; balance 400; `AUDTEN.usage_count` 1 |

All four match. The race in F-DBM-27-001 is the fifth worked case: balance
100, card session redeeming 100 (54.00), cash order redeeming the same 100
(54.00, balance 0), card finalize (54.00, no debit, order row still says 100),
cancel card order (+100 → 100), cancel cash order (+100 → 200).
