# Schema state: DBM-23

Every object the two files create, alter, drop or grant on. "Effective" was
decided by grepping all of `supabase/migrations/*.sql` for later definitions
(`grep -ln "function public.<name>(" supabase/migrations/*.sql`, which finds the
known positives 20260907120000 and 20260908120000 for `place_order`), then
checked on a clone of `sma_chain_template`.

| Kind                | Name                                                                                        | File:line                                    | Effective here?                                                                                                                                                                                   |
| ------------------- | ------------------------------------------------------------------------------------------- | -------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| column              | `public.products.earns_loyalty_points boolean not null default true`                        | 20260908120000_loyalty_item_exclusion.sql:79 | Yes. No later `alter`. Inherits table grants: anon SELECT; authenticated SELECT/INSERT/UPDATE/DELETE, gated by RLS `products_admin_write` (`is_admin()`). Written by the web admin menu panel.       |
| comment             | on column `products.earns_loyalty_points`                                                   | 20260908120000:82                            | Yes.                                                                                                                                                                                              |
| function (plpgsql)  | `public.place_order(uuid, order_type, jsonb, uuid, text, text, integer, uuid, text)`, SECURITY DEFINER, search_path pinned | 20260908120000:87      | **No.** Redefined by 20260910120000, 20260918120000, 20260924120000 (effective). Effective EXECUTE on the chain: service_role only.                                                                |
| function (plpgsql)  | `public.compute_order_snapshot(uuid, uuid, order_type, jsonb, uuid, text, integer)`, SECURITY DEFINER, search_path pinned | 20260908120000:581    | **No.** Redefined by 20260910120000 and 20260924120000 (effective). EXECUTE service_role only (measured). The availability gap of F-DBM-23-001 survives in the effective body.                     |
| writes (in bodies)  | `orders`, `order_items`, `order_item_modifiers`, `coupons.usage_count`, `profiles.loyalty_points`, `loyalty_transactions` | 20260908120000:459, 527, 542, 552, 562, 568, 573 | Superseded with the body.                                                                                                                                                                        |
| function (plpgsql)  | `public.preview_loyalty_points(uuid, order_type, jsonb, uuid, text, integer)`, SECURITY DEFINER, search_path pinned | 20260908120000:899          | **Yes**, only definition. Calls the effective `compute_order_snapshot`. Writes nothing.                                                                                                           |
| revoke              | ALL on `preview_loyalty_points` from public, anon                                           | 20260908120000:935                           | Yes. Measured: anon gets `permission denied`.                                                                                                                                                     |
| grant               | EXECUTE on `preview_loyalty_points` to authenticated                                        | 20260908120000:937                           | Yes. Measured: as authenticated with a uid it returns the four fields; with no uid it raises `28000`.                                                                                             |
| do block            | self-verification                                                                           | 20260908120000:944                           | Ran at apply. Weakness: F-DBM-23-003.                                                                                                                                                             |
| constraint          | `loyalty_transactions_type_check` (`earn`, `redeem`, `adjustment`, `expire`)                | 20260909120000_loyalty_expiry.sql:77-81      | **No.** Re-created by 20260918120000:59-62 adding `earn_pending`.                                                                                                                                 |
| columns             | `app_settings.loyalty_expiry_enabled`, `_anchor_month`, `_anchor_day`, `_period_months`, `_next_run_on` | 20260909120000:84-97              | Yes. Table-level grants: anon/authenticated SELECT, authenticated UPDATE gated by `app_settings_admin_update` (`is_admin()`).                                                                    |
| constraint          | `app_settings_loyalty_expiry_anchor_ck` (month 1-12, day 1-28, period in 1,2,3,4,6,12)       | 20260909120000:99-107                        | Yes (measured: day 29 refused).                                                                                                                                                                   |
| comment             | on column `app_settings.loyalty_expiry_next_run_on`                                         | 20260909120000:109                           | Yes.                                                                                                                                                                                              |
| function (plpgsql)  | `public.loyalty_next_expiry_on(date, integer, integer, integer)`, immutable, invoker         | 20260909120000:118                           | Yes for the body; `search_path` set later by 20260919120000:215. EXECUTE: default (anon, authenticated, service_role).                                                                           |
| function (trigger)  | `public.set_loyalty_expiry_next_run()`, invoker                                             | 20260909120000:182                           | Yes for the body; `search_path` set later by 20260919120000:216. EXECUTE default grants remain (harmless for a trigger function).                                                                |
| trigger             | `set_app_settings_loyalty_expiry_next_run` BEFORE INSERT OR UPDATE on `app_settings`        | 20260909120000:214-217                       | Yes. Other triggers on the table: `set_app_settings_updated_at`, `audit_admin_action`.                                                                                                            |
| function (plpgsql)  | `public.run_loyalty_expiry()`, SECURITY DEFINER, volatile, search_path pinned               | 20260909120000:220                           | **Yes**, only definition.                                                                                                                                                                         |
| revoke              | ALL on `run_loyalty_expiry()` from public, anon, authenticated                              | 20260909120000:299                           | Yes. Measured: anon false, authenticated false, service_role true.                                                                                                                                |
| cron job            | `loyalty-expiry`, `20 0 * * *`, `select public.run_loyalty_expiry();`                       | 20260909120000:307-311                       | Yes, only definition (measured in `cron.job`). No Vault secret, no `net.http_*`.                                                                                                                  |
| do block            | self-verification                                                                           | 20260909120000:314                           | Ran at apply. F-DBM-23-006.                                                                                                                                                                       |

## Recorded fingerprints, recomputed

- `20260908120000`: sha256 `5e7fd42da422…`, 1 038 lines, 49 965 bytes; matches
  CLAUDE.md §8. Bodies installed on the clone and hashed: `place_order`
  `md5(prosrc)` `5ea2f60ec874…` (22 727 chars), `md5(pg_get_functiondef)`
  `ed2ced01871e…`; `compute_order_snapshot` `adfbf151b178…` (13 913),
  functiondef `6c667b4b8301…`; `preview_loyalty_points` `bc9f91350c26…` (852).
  All match docs/MIGRATIONS.md row 83 and CLAUDE.md on the stated basis.
- `20260909120000`: sha256 `7606d27a05e7…`, 384 lines, 18 546 bytes; matches.
  `md5(prosrc)` on the chain: `run_loyalty_expiry` `473da6651bda…`,
  `loyalty_next_expiry_on` `6e50b5603a76…`, `set_loyalty_expiry_next_run`
  `d337cf9ee2d3…`; all three appear in row 84.

## Money path: worked orders for this file's definitions

Fixtures: branch 001 (delivery fee 15.00, minimum 40.00), beef 32.00 (earns),
cola 6.00 (`earns_loyalty_points = false`), balance 500, `points_per_riyal` 1,
`discount_per_point` 0.10, `min_points_to_redeem` 0, VAT 15 % inclusive, coupon
SEEDPCT15 (15 %). This file's `compute_order_snapshot` and `place_order` were
installed on the clone; the arithmetic sections of the two bodies differ only in
whitespace (word-level diff of lines 377-456 against 790-864).

1. **Pickup**, beef 1 + cola 2, redeem 50. Subtotal 32 + 12 = 44.00. Pre-loyalty
   44.00. Redeemed `least(50, 500, floor(44 / 0.10) = 440)` = 50, discount
   5.00. Total 39.00. VAT `round(39 - 39 / 1.15, 2)` = `round(5.0870, 2)` =
   5.09. Eligible 32.00; base `32 - round(5.00 × 32/44, 2)` = `32 - 3.64` =
   28.36; `least(28.36, 39)`; earned `floor(28.36)` = **28**. Snapshot and
   `place_order` both returned 44.00 / 5.00 / 5.09 / 39.00 / 28 / 50; ledger
   `redeem -50` (balance 450), `earn 28` (478).
2. **Delivery**, beef 2, request 100, `loyalty_pickup_only` on. Subtotal 64.00,
   fee 15.00, total 79.00, VAT `round(79 - 68.6957, 2)` = 10.30. Channel gate
   closed: redeemed **0**, earned **0**. Matched. Variant with the switch off:
   redeemed 100 (10.00), total 69.00, VAT 9.00, base `64 - 10.00` = 54, earned
   **54**. Matched. Variant, switch off, beef 1 + cola 2, redeem 400: discount
   40.00, total `44 + 15 - 40` = 19.00, base `32 - round(40 × 32/44, 2)` =
   `32 - 29.09` = 2.91, earned **2**. Matched (the fee never earns).
3. **Coupon, loyalty and comp**, beef 1 + cola 1 = 38.00, SEEDPCT15, redeem 50.
   Non-comp: coupon 5.70, pre-loyalty 32.30, redeemed 50 (5.00), total 27.30,
   VAT `round(27.30 - 23.7391, 2)` = 3.56, base `32 - round(10.70 × 32/38, 2)` =
   `32 - 9.01` = 22.99, earned **22**. Matched in both functions. Comp member,
   same request: coupon skipped (0.00, `coupon_code` null), redemption skipped
   (0), `comp_discount_amount` 38.00, total 0.00, VAT 0.00, earned **0**,
   `payment_status` `paid`. Matched in both functions.

`preview_loyalty_points` (effective) returned the same four figures as the
snapshot it wraps for a one-beef cart (total 32.00, 32 points).

## Effective state worth carrying

- Effective `compute_order_snapshot` lacks modifier availability and the
  product snooze-expiry clause (F-DBM-23-001).
- Expiry is off by default; the cron job is live on the chain and returns
  `{"ran": false, "reason": "disabled"}`.
