# Schema state: DBM-19

Every object the three package files create, alter, drop or grant on.
Effective was decided by grepping all of `supabase/migrations/` for
`function public.<name>(` and for each index, policy and table name; the
package's own definitions were found first, as the known positive. ACLs,
security mode, `search_path` and `md5(prosrc)` were read on two clones of
`sma_chain_template`: `audit_dbm_19_2` (the whole chain, effective state) and
`audit_dbm_19_1` (the chain with `20260826100000` re-applied on top, to run the
superseded money-path bodies as they were). Both were dropped afterwards.

## 20260826080000_import_lazywait_addon_groups.sql

| Kind | Name | File:line | Effective |
| --- | --- | --- | --- |
| unique index (partial) | `modifier_groups_lazywait_group_id_key` on `modifier_groups(lazywait_group_id) where not null` | :78 | yes (no later definition; present on the clone) |
| unique index (partial) | `modifiers_group_lazywait_addon_key` on `modifiers(group_id, lazywait_addon_id) where not null` | :82 | yes |
| function | `public.import_lazywait_addon_groups()`, plpgsql, volatile, SECURITY DEFINER, `search_path=public`, no gate of its own | :86 | yes (only definition). Clone ACL: service_role and owner only |
| revoke | `all on function import_lazywait_addon_groups() from public, anon, authenticated` | :275 | yes |
| function | `public.import_lazywait_catalog()`, plpgsql, SECURITY DEFINER, `search_path=public`, gate `is_admin()` first | :295 | yes (earlier 20260709130000, 20260824120000). Clone ACL: authenticated, service_role, owner (ACL kept from earlier files by `create or replace`) |

Writes made at call time (none on apply): `modifier_groups` insert/update,
`modifiers` insert/update/deactivate, `product_modifier_groups` insert and
delete (Lazywait-owned groups only, guarded on the cache holding an item),
plus everything `import_lazywait_catalog` already wrote (categories, products,
variants, branches, and the deactivation passes).

Fingerprints recomputed from the file (text between the `$$` delimiters) and
read back from the clone: `import_lazywait_addon_groups` `ed5e10237e45` (8,109
chars), `import_lazywait_catalog` `8ccdc8cf8230` (14,816); both match
`docs/MIGRATIONS.md:1720`. The pre-image claim at :284 (`58d2b732f11c`, 14,387
chars, from 20260824120000) recomputes to the same value; a diff of the two
bodies shows only the `v_addons` declaration, the call and the `addons` key.

## 20260826090000_comp_members.sql

| Kind | Name | File:line | Effective |
| --- | --- | --- | --- |
| table | `public.comp_members` (PK `profile_id` → `profiles` on delete cascade; `added_by` → `auth.users` set null; note length check) | :34 | altered by 20260827100000 (new `id` PK, `phone_e164`, `profile_id` nullable, identity and phone checks), 20261017120000 (index on `added_by`) |
| index (partial) | `comp_members_active_idx` on `(profile_id) where is_active` | :44 | yes, still present; redundant with `comp_members_profile_uidx` (20260827100000) and, before that, with the PK |
| trigger | `set_comp_members_updated_at` BEFORE UPDATE → `set_updated_at()` | :47-50 | yes |
| RLS | enabled on `comp_members` | :52 | yes |
| revoke | `all on comp_members from public, anon, authenticated` | :53 | yes (clone: no table grant to either client role) |
| column grant | `select (profile_id, is_active) on comp_members to authenticated` | :67 | yes (clone: exactly those two columns) |
| policy | `comp_members_read_own`, SELECT, authenticated, `profile_id = auth.uid() or is_admin()` | :72-76 | yes |
| table | `public.comp_member_audit` (identity PK, FKs set null, `was_active <> now_active`, reason 3-500) | :91 | altered by 20260827100000 (`target_phone`), 20260919120000 / 20260827110000 (erasure updates), 20261002120000 (FK set null review) |
| index | `comp_member_audit_target_idx`, `comp_member_audit_actor_idx` | :103, :105 | yes |
| RLS | enabled on `comp_member_audit` | :108 | yes |
| revoke / grant | revoke all from public, anon, authenticated; grant select to authenticated | :109-110 | yes |
| policy | `comp_member_audit_admin_read`, SELECT, authenticated, `is_admin()` | :112-116 | yes |
| column | `orders.is_comped boolean not null default false` | :125-126 | yes; no column grant until 20260922120000 (F-DBM-19-001) |
| column | `orders.comp_discount_amount numeric(10,2) not null default 0 check (>= 0)` | :127-129 | yes; same |
| index (partial) | `orders_comped_idx` on `orders(created_at desc) where is_comped` | :131 | yes (listed as kept by 20260902120000:62) |
| function | `public.admin_set_comp_member(uuid, boolean, text)`, SECURITY DEFINER, gate `is_admin()` first | :140 | no; dropped and replaced by the 4-argument version in 20260827100000:277-279 |
| revoke / grant | execute: revoke from public, anon; grant to authenticated | :205-206 | no (signature dropped) |
| function | `public.admin_list_comp_members()`, SECURITY DEFINER, gate first | :211 | no; dropped and recreated by 20260827100000:419-421 |
| revoke / grant | :237-238 | | no |
| function | `public.admin_list_comp_member_audit(integer)`, SECURITY DEFINER, gate first, limit clamped 1-500 | :240 | no; 20260827100000:454-456 |
| revoke / grant | :268-269 | | no |

Fingerprints from the file: `admin_set_comp_member` `e8c329d99d36` (2,138),
`admin_list_comp_members` `030c6f416fd9` (409), `admin_list_comp_member_audit`
`5c07f2d3e3dc` (484). The documents record none for these functions
(searched `docs/MIGRATIONS.md` for each prefix; known positive: the
`ed5e10237e45` prefix above is found by the same search).

Access measured on `audit_dbm_19_2` as `authenticated` with a comped customer:
own row visible (1 of 2), `select note` raises `42501`, `update` raises
`42501`, `comp_member_audit` returns 0 rows, the effective
`admin_set_comp_member` raises `Only admins may change comped membership`;
as `anon`, any select on `comp_members` raises `42501`.

## 20260826100000_comp_order_totals.sql

| Kind | Name | File:line | Effective |
| --- | --- | --- | --- |
| function | `public.place_order(uuid, order_type, jsonb, uuid, text, text, integer, uuid, text)`, SECURITY DEFINER, `search_path=public`; comp resolved at :137 | :55 | no; later 20260907120000, 20260908120000, 20260910120000, 20260918120000, 20260924120000 (effective, comp block unchanged in substance at 20260924120000:196, :433, :458, :477, :544) |
| function | `public.compute_order_snapshot(uuid, uuid, order_type, jsonb, uuid, text, integer)`, SECURITY DEFINER | :507 | no; effective 20260924120000 (comp at :721, :906, :931, :946, :1007) |
| function | `public.insert_order_from_snapshot(uuid, jsonb, text, text, uuid, text)`, SECURITY DEFINER | :770 | no; effective 20260921120000 (comp columns at :144, :163) |

No grant or revoke: each `create or replace` keeps the signature, so the ACL
in force is the earlier one (clone after re-apply: service_role and owner
only, for all three).

Fingerprints: after re-applying the file on `audit_dbm_19_1`, `place_order`
`b3d00f382d44` (20,186), `compute_order_snapshot` `e98d309a9b3a` (11,372),
`insert_order_from_snapshot` `da8c457bade0` (4,911); all three match
`docs/MIGRATIONS.md:1722`, and the last matches `docs/MIGRATIONS.md:749`. The
header's pre-images (:50-52) recompute from 20260826070000, 20260826060000 and
20260824130000 to `8bcc3354ac57`, `f99ed9f7c3bb`, `60b753bc57ef` with the
stated lengths. A body diff against each pre-image shows only the comp edits
listed in the header (:21-29) plus comments: the comp declarations and lookup,
the `not v_is_comp` guard on the coupon and loyalty blocks, the zeroing before
VAT, `paid_at` and the `paid` case in `place_order`, and the two new columns.

File sha256 prefixes: `aba32e8b9b55` (080000), `53509e5d0eab` (090000),
`824153cf6a53` (100000). The ledger rows 64-66 record none (`—`).

## Worked orders (money path, superseded definitions of 20260826100000)

Fixture on `audit_dbm_19_1`: branch fee 15.00, delivery minimum 30.00, VAT
15%, loyalty on, 1 point per riyal, 0.10 SAR per point, minimum 100 points;
customer C balance 500 (not comped); customer K balance 500, comped
(`comp_members` row, active). Product "Wings" with tiers Small 20.00 and Large
28.50, option "Hot" +3.25; "Fries" 9.99 untiered. Coupon `SAVE10` 10%, cap 50.

**A, pickup, C**: 2 × (28.50 + 3.25) = 63.50; + 9.99 = 73.49. Fee 0. VAT =
round(73.49 − 73.49 / 1.15) = round(73.49 − 63.9043) = 9.59. Earned
floor(73.49) = 73. Executed: subtotal 73.49, VAT 9.59, total 73.49, `pending`,
not comped, earned 73. Snapshot: same.

**B, delivery, C**: 2 × 20.00 = 40.00 ≥ 30.00; fee 15.00; total 55.00. VAT =
round(55.00 − 47.8261) = 7.17. Earned 55. Executed: identical, both functions.

**C, pickup, coupon and loyalty, C (no comp)**: 31.75 + 2 × 9.99 = 51.73.
Coupon 10% = 5.17. Pre-loyalty 46.56. Points least(150, 500, 465) = 150 ≥ 100 →
15.00. Total 31.56. VAT = round(31.56 − 27.4435) = 4.12. Earned 31. Balance 500
− 150 + 31 = 381. Executed: identical on `place_order`, the snapshot, and
`insert_order_from_snapshot` from that snapshot (balance 381 on both paths).

**Ck, delivery, coupon, loyalty and comp, K**: the same cart, delivery.
Subtotal 51.73 ≥ 30.00 (minimum still applies). Coupon skipped → 0.00. Loyalty
skipped → 0 points, 0.00. Pre-comp total 51.73 + 15.00 = 66.73 →
`comp_discount_amount` 66.73, total 0.00. VAT = round(0 − 0 / 1.15) = 0.00.
Earned floor(0) = 0. Executed on `place_order` (method cash): subtotal 51.73,
fee 15.00, discount 0.00, loyalty 0.00, VAT 0.00, total 0.00, `paid`,
`paid_at` set, `coupon_code` null, `is_comped` true, comp 66.73, earned 0,
redeemed 0, `lazywait_sync_state` `pending` (goes to the POS, not
`awaiting_payment`). K's balance stays 500, `SAVE10.usage_count` stays 0, no
ledger row. Snapshot: same figures, `is_comped` true, comp 66.73, coupon null.
`insert_order_from_snapshot(..., 'online', 'paid')` from that snapshot writes
the same row and leaves the balance at 500.

Further cases executed: K with an invalid coupon string → accepted, total
0.00, no error (the coupon block is skipped entirely); K delivering 1 × Fries
(9.99) → refused, "below the branch delivery minimum of 30.00". All results
matched the hand arithmetic.
