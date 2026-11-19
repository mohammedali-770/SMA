# Cross-references: DBM-29

- `operations_health_snapshot_internal()` as defined at
  20260925_120000:113 is **superseded** three times, by 20261003_120000:589,
  20261013_120000:984 and 20261016_120000:1163. Whoever audits those packages
  should confirm that each later body still carries the four variant sites
  (counter, UNION arm, idle term, payload key). Grep shows all four are present
  in each, for example 20261016_120000:1953, :1982, :2016, :2156. Only the
  bodies were compared to 20260925_120000, not every line.
- `operations_alerts_derive_pre_stranded(jsonb, jsonb)` at
  20260925_120000:1224 is the **effective** definition. Its only caller is the
  wrapper `operations_alerts_derive` (20260810_113500, :63; re-emitted by
  20260914_120000, :226).
- Consumers of the new `closed_sizes` key:
  `src/components/admin/view/health/HealthSystemCard.tsx:156-180` renders it,
  and `HealthSystemCard.test.tsx` pins it. No other TypeScript reads it.
- The `variant_closing_enabled` flag is read by `src/lib/opsApi.ts:267-271`
  (`Boolean(...)`, so a missing value is false). The `BranchConsole.tsx:73` and
  `VariantSheet.tsx:30,77` comments refer to it. No server function reads it.
  `set_variant_snooze` and `clear_variant_snooze` (20260923_120000:262, :330)
  do not read it (F-DBM-29-001). The DBM package for 20260923_120000 should
  carry that.
- The sweeper's variant arm, which the overdue UNION depends on, is the
  `update public.branch_variant_availability` at 20260923_120000:448. It was
  not audited here.
- SQL test `supabase/tests/health_card_variant_coverage_test.sql`, 6 cases, all
  pass on a clone with this file applied. With the 20260820_160000 pre-image
  installed it fails at CASE A, so the test can fail. No SQL test exercises
  20260926_120000. Its own `do` block is the only check, plus
  `src/lib/opsVariantClosing.test.ts` on the client side (not read here).
