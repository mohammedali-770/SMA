# Cross-references from DBT-08

- `export_my_data()`: effective body is `20261014…_export_my_data_payments.sql`.
  Only `supabase/tests/export_my_data_test.sql` exercises it. An order's
  `delivered_to` (line 273) carries the address row's `id` and `customer_id`,
  while a checkout's `deliver_to` (376-379) strips them; the header (137-140)
  says this is deliberate. The package owning that migration may want to
  record it.
- `operations_alerts_derive_pre_stranded`: effective body is
  `20260925…_health_card_variant_coverage.sql`. A second-fingerprint mutant
  is not caught by `health_card_variant_coverage_test.sql`, but is caught by
  `branch_availability_health_card_test.sql:164` and
  `platform_rollup_suppression_test.sql:227`.
- `import_lazywait_addon_groups()`: defined only in
  `20260826…_import_lazywait_addon_groups.sql`, called from
  `import_lazywait_catalog` (same file, line 592). EXECUTE is held by
  `service_role` only (checked on a template clone). Its net-to-gross VAT
  arithmetic (line 178) is pinned by no suite exactly; the same rule in
  `import_lazywait_catalog` (line 452) was not checked here. The partial-cache
  question in F-DBT-08-008 depends on how the catalog pull prunes
  `lazywait_catalog_items`. The package auditing the pull should answer it.
- Harness: `auth.uid()` in `.github/sql-ci/bootstrap.sql:189-197` turns an
  empty `request.jwt.claim.sub` into NULL. `export_my_data_test.sql` case 3b
  depends on that. For `SQH-01`.
