# Schema state: DBM-18

Every object the four package files create, alter or grant on. Effective was
decided by grepping all of `supabase/migrations/` for
`function +(public\.)?(place_order|compute_order_snapshot|insert_order_from_snapshot|admin_list_orders_with_items) *\(`;
the package's own definitions were found first, as the known positive. ACLs,
security mode, `search_path` and `md5(prosrc)` were read on `audit_dbm_18_1`
(clone of `sma_chain_template`). The package files emit no `grant` or `revoke`,
and create no table, column, policy, trigger, index or cron job. Each
`create or replace` keeps the signature, so the ACL in force is the one set
earlier (place_order: `20260724200000`; the snapshot pair:
`20260712160000` / `20260712170000`).

| Kind | Name | File:line | Effective |
| --- | --- | --- | --- |
| function | `public.place_order(uuid, order_type, jsonb, uuid, text, text, integer, uuid, text)`, plpgsql, volatile, SECURITY DEFINER, `search_path=public`; tier resolution, refusal when no tier named | 20260824130000:42 | no; later 20260826050000, 20260826070000, 20260826100000, 20260907120000, 20260908120000, 20260910120000, 20260918120000, 20260924120000 (effective). Clone ACL: service_role and owner only |
| function | `public.compute_order_snapshot(uuid, uuid, order_type, jsonb, uuid, text, integer)`, plpgsql, volatile, SECURITY DEFINER, `search_path=public`; tier carried in the snapshot | 20260824130000:408 | no; later 20260826060000, 20260826100000, 20260907120000, 20260908120000, 20260910120000, 20260924120000 (effective). Clone ACL: service_role and owner only |
| function | `public.insert_order_from_snapshot(uuid, jsonb, text, text, uuid, text)`, plpgsql, volatile, SECURITY DEFINER, `search_path=public`; writes variant columns | 20260824130000:625 | no; later 20260826100000, 20260921120000 (effective). Clone ACL: service_role and owner only |
| function | `public.admin_list_orders_with_items(integer)`, plpgsql, `stable`, SECURITY DEFINER, `search_path=public`; gate `is_staff()` (admin or accountant, AAL2) before the read; projects variant columns | 20260824130000:735 | no; effective 20261006120000. Clone ACL: authenticated, service_role, owner |
| function | `public.place_order(...)`, cheapest-active-tier fallback in both passes | 20260826050000:26 | no (see above) |
| function | `public.compute_order_snapshot(...)`, cheapest-active-tier fallback | 20260826060000:50 | no (see above) |
| function | `public.place_order(...)`, write pass replays `v_lines` | 20260826070000:62 | no (see above) |

Writes made by these bodies (none on apply; all at call time): `orders`
insert; `order_items` insert (and, in 20260824130000 and 20260826050000, an
`update` of `unit_price`/`line_total`); `order_item_modifiers` insert;
`coupons.usage_count` increment (cash path guarded by `usage_limit`, snapshot
path unguarded by design, comment at 20260824130000:698-699); `profiles.loyalty_points`
update; `loyalty_transactions` `redeem` and `earn` rows (the earn-at-creation
behaviour is the audit finding 1.1 later fixed by 20260918120000 and
20260921120000); and, on the snapshot path, `orders.loyalty_points_redeemed`
corrected only when the clamp leaves a positive value (F-DBM-18-001).

Columns read that must exist: `product_variants.{id, product_id, is_active, price, sort_order, name_en, name_ar}`,
`order_items.{variant_id, variant_name_en, variant_name_ar}` (created by
20260824120000). All resolved: every package definition was applied to a clone
and called.

## Fingerprints, recomputed

`md5(prosrc)` after applying each file on `audit_dbm_18_2`:

| After file | place_order | compute_order_snapshot | insert_order_from_snapshot | admin_list_orders_with_items |
| --- | --- | --- | --- | --- |
| 20260824130000 | `dcd117de2c3a` (15,287) | `a37ee8931406` (8,631) | `60b753bc57ef` (4,617) | `4d2b5d10d9d8` (2,454) |
| 20260826050000 | `080be48e5588` (16,915) | unchanged | unchanged | unchanged |
| 20260826060000 | unchanged | `f99ed9f7c3bb` (10,229) | unchanged | unchanged |
| 20260826070000 | `8bcc3354ac57` (17,937) | unchanged | unchanged | unchanged |

All match the records: `docs/MIGRATIONS.md:4711-4714` (first row),
`20260826060000:43` and `docs/MIGRATIONS.md:4980` (`a37ee893…`, 8,631),
`20260826070000:55` and `docs/MIGRATIONS.md:4883` (`080be48e…`, 16,915),
`docs/MIGRATIONS.md:5111-5112` and `20260826100000:50-52` (`f99ed9f7…`,
`8bcc3354…`, `60b753bc…`). The `skel` fingerprint for 20260824130000
(definition at `docs/MIGRATIONS.md:1628-1633`) recomputes to `bbe1a916bc9a`
over 22,947 normalised chars, matching ledger row 60. Rows 61-63 record no
`skel`. File sha256 prefixes: `9a4d4401fce5`, `96c949e523a3`, `462aff3b5f70`,
`20e157d60654` (none recorded in the documents, searched by prefix; known
positive: the `prosrc` hashes above were found by the same search).

Header claims checked by diff (comments excluded):

- 20260824130000:21-24 "copied VERBATIM ... with only the tier edits": each of
  the four bodies differs from its 20260821170000 pre-image only in tier lines.
- 20260826050000:18-20: only the two fallback blocks differ from 20260824130000.
- 20260826060000:40-43: one hunk (the refusal replaced by the fallback).
- 20260826070000:47-52: no refusal, validation or arithmetic changed; pass 2's
  three re-queries and the insert-then-update are replaced by the `v_lines`
  replay. Its trigger claim (lines 38-43) holds on the clone:
  `trg_enforce_order_item_note` is the only BEFORE trigger on `order_items`;
  `validate_new_order_item_modifiers_on_item` and `..._on_modifier` are
  constraint triggers, AFTER INSERT, DEFERRABLE INITIALLY DEFERRED.

## Worked orders (money path)

Fixture on both clones: branch fee 15.00, delivery minimum 30.00, VAT 15%,
loyalty on, 1 point per riyal earned, 0.10 SAR per point, minimum 100 points to
redeem; customer balance 500. Product "Wings" (`products.price` 20.00) with
tiers Small 20.00 (sort 1) and Large 28.50 (sort 2); option "Hot" +3.25.
Product "Fries" 9.99, no tiers. Coupon `SAVE10`: 10%, cap 50.

**A, pickup**: 2 × (Large 28.50 + Hot 3.25) = 2 × 31.75 = 63.50; 1 × Fries
9.99. Subtotal 73.49, fee 0, total 73.49. VAT = round(73.49 − 73.49 / 1.15) =
round(73.49 − 63.9043) = 9.59. Earned floor(73.49 × 1) = 73.

**B, delivery**: 2 × Small 20.00 = 40.00 (≥ 30.00 minimum); fee 15.00; total
55.00. VAT = round(55.00 − 47.8261) = 7.17. Earned 55. The same cart with no
`variant_id` (B-no-tier): refused by 20260824130000 in both functions
("Please choose an option"); refused by `compute_order_snapshot` after
20260826050000 (which fixed only `place_order`); priced at Small 20.00 by
`place_order` after 20260826050000 and by both after 20260826060000, with the
line recording tier "Small".

**C, pickup, coupon and loyalty** (no comp member: the comp path does not exist
until 20260826100000, so it is not applicable to these definitions): 1 × (Large
28.50 + Hot 3.25) = 31.75; 2 × Fries = 19.98. Subtotal 51.73. Coupon 10% =
round(5.173) = 5.17. Pre-loyalty 46.56. Requested 150 points: least(150, 500,
floor(46.56 / 0.10) = 465) = 150 ≥ 100, discount round(150 × 0.10) = 15.00.
Total 51.73 − 5.17 − 15.00 = 31.56. VAT = round(31.56 − 27.4435) = 4.12. Earned
floor(31.56) = 31. Balance 500 − 150 + 31 = 381; ledger `redeem −150` with
balance_after 381 − 31 = 350, `earn +31` with balance_after 381. Coupon
`usage_count` 0 → 1.

Executed results, identical on every package state where the cart is accepted
(after 20260824130000, 20260826050000 and 20260826070000):

| Order | Function | subtotal | fee | coupon | loyalty | VAT | total | earned | redeemed |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| A | place_order, compute_order_snapshot | 73.49 | 0.00 | 0.00 | 0.00 | 9.59 | 73.49 | 73 | 0 |
| B | place_order, compute_order_snapshot | 40.00 | 15.00 | 0.00 | 0.00 | 7.17 | 55.00 | 55 | 0 |
| C | place_order, compute_order_snapshot | 51.73 | 0.00 | 5.17 | 15.00 | 4.12 | 31.56 | 31 | 150 |
| C | insert_order_from_snapshot (from C's snapshot, `paid`) | 51.73 | 0.00 | 5.17 | 15.00 | 4.12 | 31.56 | 31 | 150 |

Line rows for A: Wings / Large, unit 31.75, qty 2, line 63.50; Fries, 9.99, 1,
9.99. For C via the snapshot: Large 31.75 × 1; Fries 9.99 × 2 = 19.98. Balance
after C on either path: 381, ledger rows as computed. All match the hand
arithmetic.

The shortfall case (F-DBM-18-001) was run on the effective definitions, not
these: snapshot C-like order with 150 points priced at 42.00 / 15.00 discount,
cash order spending 500, then the snapshot written: discount 15.00 kept,
0 points debited, order still says 150 redeemed; cancellation restores 150.
