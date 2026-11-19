# Schema state: DBM-17 (migrations 20260821170000 to 20260824120000)

Method. For every object these four files create, alter, drop or grant on, all
of `supabase/migrations/*.sql` was searched for a later definition
(`function public.<name>(`, the policy, trigger and index names, and the table
names), and the result was checked against the catalog of `audit_dbm_17_1`, a
clone of `sma_chain_template`. "Effective here" means this package's definition
is still the one in force at the end of the chain.

## Functions

| Function | Defined at | Security / search_path / EXECUTE | Effective here? | Last definition / note |
| --- | --- | --- | --- | --- |
| `order_item_note_is_acceptable(text)` | 20260821170000:93 | invoker, sql, immutable, pinned; revoked from public, anon, authenticated | yes | no later definition (F-DBM-17-011) |
| `enforce_order_item_note()` | 20260821170000:110 | invoker trigger fn, pinned; revoked from public, anon, authenticated | yes | no later definition (F-DBM-17-001) |
| `place_order(...)` 9 args | 20260821170000:136 | definer, `search_path = public`; ACL not re-issued (service_role only on the chain) | no | 20260924120000; worked orders W1-W3 in the findings file |
| `compute_order_snapshot(...)` 7 args | 20260821170000:464 | definer, pinned | no | 20260924120000:655 (F-DBM-17-001, F-DBM-14-002) |
| `insert_order_from_snapshot(...)` 6 args | 20260821170000:655 | definer, pinned | no | 20260921120000:110 (F-DBM-17-001) |
| `admin_list_orders_with_items(integer)` | 20260821170000:772 | definer, stable, pinned; gate `is_staff()` before the read | no | 20261006120000 (still projects `'note', i.note`) |
| `branch_availability_sweep()` | 20260822090000:77 | definer, pinned; service_role only | no | 20260923120000 (keeps the 14-day prune and `rows_pruned`) |
| `begin_payment_attempt(uuid, text, text, integer)` | 20260824100000:94 | definer, pinned; service_role only | no | 20261003120000:346, then 20261012120000:506 (F-DBM-17-009, F-DBM-17-010) |
| `begin_session_attempt(uuid, text, text, integer)` | 20260824100000:186 | definer, pinned; service_role only | no | 20261003120000:225 (F-DBM-17-008, F-DBM-17-010) |
| `set_lazywait_mapping(text, uuid, text, jsonb)` | 20260824120000:151 | definer, pinned; revoked from public, anon; granted authenticated; gate `is_admin()` first | **yes** | no later definition (F-DBM-17-005) |
| `clear_lazywait_mapping(text, uuid)` | 20260824120000:208 | definer, pinned; as above | **yes** | no later definition; no row-count check (unlike `set_`) |
| `import_lazywait_catalog()` | 20260824120000:272 | definer, pinned; as above; gate `is_admin()` first | no | 20260826080000 (F-DBM-17-002 to F-DBM-17-005 reproduced on it) |

## Tables, columns, indexes, triggers, policies, grants

| Object | Kind | Defined at | Effective here? | Note |
| --- | --- | --- | --- | --- |
| `order_items.note` | column | 20260821170000:50 | yes | erasure added later at 20260919120000:77-78 (F-DBM-17-015) |
| `select (notes) on orders` to authenticated | column grant | 20260821170000:80 | yes | |
| `select (note) on order_items` to authenticated | column grant | 20260821170000:81 | yes | |
| `trg_enforce_order_item_note` on `order_items` | trigger, BEFORE INSERT OR UPDATE OF note, row | 20260821170000:128-131 | yes | only bound on the note; nothing on `checkout_sessions` (F-DBM-17-001) |
| `branch_availability_runs.rows_pruned` | column `integer not null default 0` | 20260822090000:71 | yes | (F-DBM-17-012) |
| `payment_records.provider_checkout_ref` | column | 20260824100000:70 | yes | |
| `payment_records_provider_checkout_ref_idx` | partial index `(provider, provider_checkout_ref)` | 20260824100000:81 | yes | |
| `lazywait_catalog_items` description_en/ar, show_online, active | columns | 20260824120000:49 | yes | |
| `product_variants` | table, RLS on | 20260824120000:66, :100 | yes | FK product_id on delete cascade; created without revoke all (F-DBM-17-006) |
| `product_variants_product_id_idx` | index | 20260824120000:83 | yes | |
| `product_variants_lazywait_price_id_key` | partial unique index | 20260824120000:89 | yes | (F-DBM-17-004 on its comment) |
| `set_product_variants_updated_at` | trigger BEFORE UPDATE | 20260824120000:93-96 | yes | |
| `product_variants_admin_write` | policy ALL to authenticated, `is_admin()` | 20260824120000:104-107 | yes | |
| `product_variants_select_public` | policy SELECT to anon, authenticated, `is_active or is_staff()` | 20260824120000:109-112 | no | dropped and split by 20260930120000:46-56 (F-DBM-17-007) |
| `select on product_variants` to anon, authenticated; `insert, update, delete` to authenticated | grants | 20260824120000:101-102 | partly | anon writes revoked 20260919120000:198; truncate/trigger/references revoked 20260929120000:88 |
| `order_items.variant_id` (FK on delete set null), `variant_name_en`, `variant_name_ar` | columns | 20260824120000:126-129 | yes | |
| `order_items_variant_id_idx` | index | 20260824120000:131 | yes | |
| `select (variant_id, variant_name_en, variant_name_ar) on order_items` to authenticated | column grant | 20260824120000:141 | yes | |

No cron jobs, no `net.http_*` calls, no Vault reads and no `execute format` in
this package.

## Money path

This package redefines `place_order`, `compute_order_snapshot` and
`insert_order_from_snapshot` (20260821170000). Each body was extracted and
diffed against the definer the header names; each differs by the note hunk
only. Three worked orders were recomputed by hand and executed; the arithmetic
is in `results/findings/DBM-17.md`. No comp branch exists in these definitions
(comp arrives in 20260826090000). The product-variant pricing these orders do
not use arrives in 20260824130000; between the two applies (06:10:46 to
06:15:02 UTC on 2026-08-25, `docs/MIGRATIONS.md:1715-1716`) a tiered product
would have been priced at its "from" price by this file's `place_order`.
