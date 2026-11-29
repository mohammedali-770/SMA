# WAD-07 cross-references

Package WAD-07: console admin panels, part 1. Items below belong to other packages or need their owners to confirm.

- **Report feed shape (`supabase/migrations/20260806*_admin_ranged_orders_and_stats.sql`, DBM package).** `admin_list_orders_for_range` is gated on `is_staff()` (admin or accountant at AAL2, `20260810*_staff_mfa_aal2.sql`). It returns `discount_amount` and `loyalty_discount_amount` separately, and `lazywait_sync_state`, but `src/lib/reports.ts:64-93` (`mapReportOrder`, WLB package) drops the last two. See F-WAD-07-001 and F-WAD-07-006. The projection has no payment or refund column (F-WAD-07-009).
- **`src/lib/mappers.ts:205-212` (`mapSyncStatus`).** Collapses `pending`, `skipped` and `awaiting_payment` (via the legacy enum kept by `20260721*_lazywait_confirmation_lifecycle.sql:382-387`) into `not_synced`. The Lazywait audit report reads it (F-WAD-07-006).
- **`F-CFG-01-001`** reported the null product key in `ReportsPanel.tsx` from `tsc --strict`; it is recorded here as F-WAD-07-007 and is fixed in the current tree by `buildProductSales` (`src/lib/reports.ts:153`).
- **`supabase/functions/push-dispatch/index.ts:504-543` (EFP package).** The broadcast arm has no idempotency key; the console relies on a client-side confirm (F-WAD-07-012). Its audience (`is_active` and `promos_enabled`, lines 519-522) matches `customer_push_device_counts` (`20261010*_customer_push_device_counts.sql:64-66`), checked.
- **`src/lib/api.ts:1346-1355` (`invokePush`).** Throws on any non-2xx or transport error; no timeout and no distinction between "not sent" and "sent, response lost" (F-WAD-07-012).
- **`src/lib/operationsHealthApi.ts:232-236` and `:156-175`.** `summary()` converts an RPC error into a client-built "unavailable" summary stamped with the current time (F-WAD-07-015). `probeAvailability` (line 223) is the sibling that keeps the error.
- **`src/components/admin/view/integrity/IntegrityTable.tsx:195-199` (WAV package).** Renders the timeline from a bare object with no incident id (F-WAD-07-018). `integrityView.ts:79` has no upper clamp (F-WAD-07-019).
- **`supabase/migrations/20260721*_order_integrity_watchdog.sql:921-949` (DBM package).** `order_integrity_suppress_incident` is `is_admin()`-gated and accepts any future `p_until` (F-WAD-07-019).
- **`src/lib/onlinePaymentGate.ts` (WLB package).** Console-only gate; its header says the settings RPC does not consult it. The server-side half of "online payment may be turned on" was not read in this package (F-WAD-07-021).
- **`src/components/AdminDashboard.tsx:368`.** Mounts `OrderIntegrityPanel` without `adminLang` (F-WAD-07-016); `:353` passes it to `OperationsHealthPanel`.
