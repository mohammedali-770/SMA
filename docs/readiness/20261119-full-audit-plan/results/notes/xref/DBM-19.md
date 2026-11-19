# Cross-references: DBM-19

- `import_lazywait_catalog()` is called from the staff console
  (`src/lib/api.ts:761`, `supabase.rpc('import_lazywait_catalog')`), gated by
  `is_admin()` at 20260826080000:334. Its TypeScript result type
  `LazywaitImportResult` (`src/lib/api.ts:289-293`) declares only
  `categories`, `products` and `branches`; the function also returns
  `variants` and, since this package, `addons`. For whoever audits the console
  catalog screen: the add-on counts, including `missing_from_cache`, are not
  typed and may not be shown.
- The importer reads the cache written by `supabase/functions/lazywait-catalog/index.ts:64-107`.
  That function prunes an entity's rows only after a non-empty successful
  pull of that entity (:101-106), so an empty or failed endpoint leaves the
  previous rows; the importer's own item-less guard (20260826080000:246) is a
  second line. The parser (`supabase/functions/_shared/lazywaitCatalog.ts:297`)
  stores `active` and `show_online` for every entity, groups included, which
  is what F-DBM-19-002 relies on. `pickStr` trims (`lazywaitCatalog.ts:72`), so
  the importer's untrimmed `p->>'price_id'` comparison at 20260826080000:549
  (stored value is trimmed at :446) cannot misfire on data from this parser;
  with a padded id written by hand it deactivates the tier and its product on
  every import (measured on the clone).
- `place_order`, `compute_order_snapshot` and `insert_order_from_snapshot` as
  written here carry F-DBM-18-001, -002 and -003 unchanged; the effective
  definitions are in 20260924120000 and 20260921120000 (F-DBM-19-004).
- The comp columns' missing grant (F-DBM-19-001) was fixed by
  20260922120000; that file's header (:14) and `docs/MIGRATIONS.md:1752` say
  `20260826100000_comp_order_totals.sql` added the columns, but they are added
  by `20260826090000_comp_members.sql:125-129`.
- Comp refund interaction for X03: a comped order is `paid` with total 0 and
  no payment record; both refund enrolment paths exclude it on `total > 0`
  (20260724120000 `order_refund_due`; 20261018120000:211).
- `admin_set_comp_member` writes `comp_members` through SECURITY DEFINER; the
  table has no client write grant and no write policy, but `service_role`
  holds full privileges, so the admin gate is a convention against anyone
  holding the service key (§3.2).
