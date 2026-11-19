# Schema state: DBM-02

Every object the eight DBM-02 migrations create, alter, drop or grant on.
"Effective" was decided by grepping all of `supabase/migrations/*.sql` for
later definitions (`grep -ln "function public.<name>(" supabase/migrations/*.sql`,
and the object name for indexes, constraints and triggers) and, where useful,
by reading the object back from a clone of `sma_chain_template`.

Prefix `M/` is `supabase/migrations/`.

## Functions

| Name | Defined here | Security, search_path | EXECUTE here | Effective definition |
| --- | --- | --- | --- | --- |
| `place_order(uuid,order_type,jsonb,uuid,text,text,integer,uuid)` (8-arg) | `M/20260707121400_order_idempotency.sql:20`, redefined `M/20260708160000_sec_coupon_usage_race.sql:20` | definer, `public` | revoke `public, anon`; grant `authenticated` | Dropped by `M/20260709140000_payment_methods.sql:91`. Not effective. |
| `place_order(... ,text)` (9-arg) | `M/20260709140000_payment_methods.sql:93` | definer, `public` | revoke `public, anon`; grant `authenticated` | Last defined `M/20260924120000_place_order_variant_availability.sql`; grant to `authenticated` removed by `20260724200000` (clone ACL: `service_role` only). Not effective here. |
| `set_lazywait_initial_sync()` | `M/20260708130000_lazywait_integration.sql:68`, redefined `M/20260709140000_payment_methods.sql:441` | invoker, `public` | none here (default ACL) | `M/20260827120000_lazywait_delivery_sync.sql`; EXECUTE revoked in `20260714130000`. Not effective. |
| `claim_lazywait_sync_batch(integer)` | `M/20260708130000_lazywait_integration.sql:102` | definer, `public` | revoke `public, anon, authenticated`; grant `service_role` | `M/20261012120000_cancelled_orders_guard.sql`. Not effective. |
| `record_lazywait_sync(uuid,jsonb,text,text,jsonb,jsonb,text)` | `M/20260708130000_lazywait_integration.sql:132` | definer, `public` | service_role only | Later 8-arg form in `20260721120000`/`20260721130000` (clone has the 8-arg). Not effective. |
| `requeue_lazywait_order(uuid)` | `M/20260708130000_lazywait_integration.sql:186`, redefined `M/20260708140000_lazywait_stale_reap.sql:126` | definer, `public`, gate `is_admin()` first | revoke `public, anon`; grant `authenticated` | `M/20261015120000_cancelled_order_followups.sql`. Not effective. |
| `reap_stale_lazywait_syncs(integer,integer)` | `M/20260708140000_lazywait_stale_reap.sql:39` | definer, `public` | service_role only | `M/20260721120000_lazywait_confirmation_lifecycle.sql`. Not effective. |
| `set_lazywait_mapping(text,uuid,text,jsonb)` | `M/20260708150000_lazywait_catalog_mapping.sql:86` | definer, `public`, gate `is_admin()` first | revoke `public, anon`; grant `authenticated` | `M/20260824120000_product_variants.sql`. Not effective. |
| `clear_lazywait_mapping(text,uuid)` | `M/20260708150000_lazywait_catalog_mapping.sql:142` | definer, `public`, gate `is_admin()` first | revoke `public, anon`; grant `authenticated` | `M/20260824120000_product_variants.sql`. Not effective. |
| `lazywait_mapping_status()` | `M/20260708150000_lazywait_catalog_mapping.sql:180` | definer, `public`, gate `is_staff()` first | revoke `public, anon`; grant `authenticated` | **Effective here** (no later definition). |
| `set_updated_at()` | `M/20260709120000_sec_trigger_search_path.sql:19` | invoker, `public` | unchanged (clone ACL: PUBLIC, anon, authenticated; a trigger function, so a direct call errors) | **Effective here** (last `create or replace function public.set_updated_at` is this file; other hits are trigger references). |
| `set_order_number()` | `M/20260709120000_sec_trigger_search_path.sql:29` | invoker, `public` | unchanged (same ACL as above) | `M/20261006120000_rls_initplan_live_board_order_year.sql` (Riyadh-time year, same `lpad(…, 6, '0')`). Not effective; the lpad defect is (F-DBM-02-001). |
| `import_lazywait_catalog()` | `M/20260709130000_import_lazywait_catalog.sql:20` | definer, `public`, gate `is_admin()` first | revoke `public, anon`; grant `authenticated` | `M/20260826080000_import_lazywait_addon_groups.sql`. Not effective; the empty-cache defect is (F-DBM-02-003). |
| `set_payment_settings(boolean,boolean,text,boolean)` | `M/20260709140000_payment_methods.sql:50` | definer, `public`, gate `is_admin()` first | revoke `public, anon`; grant `authenticated` | **Effective here**. Note `app_settings_admin_update` lets an admin update the same columns directly; the CHECK on `default_payment_method` is the real validation. |
| `confirm_order_payment(uuid,text,text,numeric,jsonb)` | `M/20260709140000_payment_methods.sql:383` | definer, `public`, no caller gate (service_role only) | revoke `public, anon, authenticated`; grant `service_role` | `M/20261003120000_moyasar_only_payments.sql`. Not effective; the rolled-back failed record is (F-DBM-02-002). |

## Tables, columns, constraints

| Object | Where | Effective |
| --- | --- | --- |
| `orders.idempotency_key uuid` | `M/20260707121400_order_idempotency.sql:12` | yes |
| `orders_idempotency_idx` unique partial `(customer_id, idempotency_key) where idempotency_key is not null` | `M/20260707121400_order_idempotency.sql:14` | yes (also named in `20260826110000`, present on clone) |
| `branches.lazywait_branch_id`, `categories.lazywait_category_id`, `products.lazywait_item_id`, `products.lazywait_price_id`, `modifier_groups.lazywait_group_id`, `modifiers.lazywait_addon_id`, `profiles.lazywait_customer_id` | `M/20260708130000_lazywait_integration.sql:21-29` | yes |
| `branches_lazywait_branch_id_idx`, `products_lazywait_item_id_idx` (partial, not unique) | `M/20260708130000_lazywait_integration.sql:32-33` | yes (on clone) |
| `orders.lazywait_sync_state` (default `pending`), `lazywait_order_number`, `lazywait_status`, `sync_attempt_count`, `sync_next_attempt_at`, `sync_last_error`, `sync_blocked_reason`, `synced_at` | `M/20260708130000_lazywait_integration.sql:38-45` | yes |
| `orders_lazywait_sync_state_check` | added `M/20260708130000_lazywait_integration.sql:55`, replaced `M/20260709140000_payment_methods.sql:44-47` | replaced again in `20260721120000` (clone adds `confirmation_required`) |
| data write: `orders.lazywait_sync_state = 'skipped' where 'pending'` | `M/20260708130000_lazywait_integration.sql:62` | ran once (F-DBM-02-004) |
| trigger `set_orders_lazywait_initial_sync` BEFORE INSERT on `orders` | `M/20260708130000_lazywait_integration.sql:86-89` | re-created in `20260721120000` |
| `orders_lazywait_queue_idx` `(sync_next_attempt_at) where state in ('pending','failed')` | `M/20260708130000_lazywait_integration.sql:93` | present on clone; named in `20260902120000` but not dropped there |
| data write: `integration_settings.public_config.base_url` seed | `M/20260708130000_lazywait_integration.sql:221-225` | ran once |
| `orders_lazywait_syncing_idx` `(updated_at) where state = 'syncing'` | `M/20260708140000_lazywait_stale_reap.sql:26` | yes |
| `products.lazywait_price_ref jsonb` | `M/20260708150000_lazywait_catalog_mapping.sql:28` | yes |
| table `lazywait_catalog_items` (unique `(entity_type, lazywait_id)`) + `lazywait_catalog_items_entity_idx` | `M/20260708150000_lazywait_catalog_mapping.sql:31-49` | yes; later columns added by other files (the pull writes `description_en`, `show_online`, `active`) |
| table `lazywait_catalog_pulls` + `lazywait_catalog_pulls_created_idx` | `M/20260708150000_lazywait_catalog_mapping.sql:52-60` | yes |
| RLS on both cache tables; `revoke all from anon, authenticated`; `grant select to authenticated`; policies `<table>_staff_read` (select, authenticated, `is_staff()`) | `M/20260708150000_lazywait_catalog_mapping.sql:65-78` | yes (clone: policies and grants exactly as written; no TRUNCATE/TRIGGER/REFERENCES for client roles) |
| `app_settings.online_payment_enabled` (default false), `cash_payment_enabled` (default true), `default_payment_method` (CHECK), `payment_outage_mode_enabled`, `payment_updated_at`, `payment_updated_by` (FK profiles, on delete set null) | `M/20260709140000_payment_methods.sql:25-31` | yes; all readable by anon through `app_settings_select_public` (F-DBM-02-007) |
| data write: `app_settings.default_payment_method = 'cash'` | `M/20260709140000_payment_methods.sql:33` | ran once |
| `orders.payment_method` (CHECK, nullable), `payment_provider`, `paid_at` | `M/20260709140000_payment_methods.sql:38-41` | yes |

## Money path: worked orders, by hand

The three `place_order` definitions in this package share one pricing body
(`20260708160000` differs from `20260707121400` only at the coupon bump; the
9-arg adds the payment-method block; verified by `diff`). Settings are the
table defaults (`M/20260707120600_app_settings.sql:16-20`): VAT 15,
`points_per_riyal` 1, `discount_per_point` 0.10, `min_points_to_redeem` 100;
`loyalty_enabled` assumed true. Fixture prices from the clone: branch 1
delivery fee 15.00, minimum delivery order 40.00; P1 32.00 (modifier
+2.00), P3 12.00, P4 6.00. VAT is inclusive:
`round(total - total / 1.15, 2)`. The roundings were re-checked in psql on
`numeric(10,2)` values.

**A. Pickup, cash, no coupon, no redemption.** P1 x2 with the +2.00
modifier: unit 34.00, line 68.00. P4 x1: 6.00. Subtotal 74.00, delivery 0,
discount 0, loyalty discount 0, total 74.00. VAT 74.00 - 64.347826 = 9.652174,
rounded 9.65. Points earned `floor(74.00 x 1)` = 74, credited at creation.

**B. Delivery, branch 1.** P3 x3 = 36.00 is refused (below minimum 40.00;
the check uses the pre-discount subtotal, `:159`/`:256`). P3 x4 = 48.00.
Delivery fee 15.00. Total 63.00. VAT 63.00 - 54.782609 = 8.217391, rounded
8.22. Points earned 63, so the delivery fee earns points.

**C. Pickup, 10% coupon, 100 points redeemed, balance 250; comp member N/A.**
P1 x1 (32.00) + P3 x2 (24.00) = 56.00. Coupon
(`M/20260707120400_coupons.sql:93-101`): `round(56.00 x 10 / 100, 2)` = 5.60,
no cap. Pre-loyalty 56.00 - 5.60 = 50.40. Redeemed
`least(100, 250, floor(50.40 / 0.10) = 504)` = 100, which meets the minimum
100. Loyalty discount `least(round(100 x 0.10, 2), 50.40)` = 10.00. Total
56.00 - 5.60 - 10.00 = 40.40. VAT 40.40 - 35.130435 = 5.269565, rounded 5.27.
Points earned `floor(40.40)` = 40. New balance 250 - 100 + 40 = 190; ledger
rows: redeem -100 with `balance_after` 190 - 40 = 150, earn +40 with
`balance_after` 190. Coupon `usage_count` +1 (conditional on the limit in
`20260708160000` and the 9-arg). There is no comp-member logic in these
definitions (comp members arrive in `20260826090000`), so the third leg of
case C cannot be computed for them.

Observations from the arithmetic, none a separate finding: earning uses the
post-discount total including the delivery fee; redemption may cover the
delivery fee; a request below `min_points_to_redeem` silently redeems 0; the
9-arg credits points for an unpaid online order at creation (F-DBM-02-009,
fixed later).

## Not executed

The superseded bodies were not run: the effective schema adds triggers
(modifier contract on `order_items`) and columns that the July bodies do not
satisfy, so the worked orders above are hand computations only.
