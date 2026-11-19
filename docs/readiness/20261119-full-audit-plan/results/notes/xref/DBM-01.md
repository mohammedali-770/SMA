# Cross-references from DBM-01

- `confirm_order_payment`: effective body is 20261003120000 (section 7, line
  2170). Its only caller is `supabase/functions/_shared/moyasarVerify.ts:472`,
  which stamps `provider_ref` on its own attempt row first (`:455-470`). The
  package owning 20261003120000 should carry F-DBM-01-001 and F-DBM-01-002
  forward.
- `record_order_sync`: no caller; `supabase/functions/_shared/supabaseClient.ts:16-20`
  says so. Replacement is `record_lazywait_sync` (20260721130000).
- `adjust_loyalty_points(uuid, integer, text)` and `list_integration_settings()`:
  defined only here; called from `src/lib/api.ts:431` and `:456`.
- `validate_coupon`: effective body 20260920120000; callers in
  `apps/mobile/src/services/api.ts`, `apps/mobile/src/features/checkout/*`,
  `src/lib/api.ts`, `src/lib/couponsApi.ts`. F-DBM-01-012 (no throttling) is
  still true of the effective body.
- `place_order`: the three bodies here are superseded; effective 9-argument body
  last written by 20260924120000, EXECUTE `service_role` only in the clone.
- docs/MIGRATIONS.md row 10 (line 1663) claims later migrations carried the
  `loyalty_audit` edits to Production; this does not hold for
  `adjust_loyalty_points`, which no later file redefines (F-DBM-01-013). For
  Phase 7.
