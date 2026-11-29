# WAD-04: schema objects these panels touch, and where each last changed

| Object | Last defining migration (pinned tree) | Read by |
| --- | --- | --- |
| `public.legal_documents` (table, RLS: public read of active rows, staff read, admin write) | `20260712140000_legal_documents.sql`; index only in `20260810130000_security_performance_hardening.sql` | `LegalDocumentsPanel.tsx` through `legalDocs.list` and `legalDocs.update` |
| `public.loyalty_multipliers` (table; three CHECKs; three `on delete cascade` foreign keys; staff select, admin write) | `20260910120000_loyalty_multipliers.sql`; indexes added by `20261017120000_advisor_fixes.sql:215-217` | `LoyaltyCampaignsPanel.tsx` through `loyaltyCampaigns` |
| `public.adjust_loyalty_points(uuid, integer, text)` (security definer, `is_admin()`, clamp at zero, ledger row) | `20260707120900_loyalty_audit.sql:310-336` | `LoyaltyLedgerSection.tsx` through `loyalty.adjustPoints` |
| `public.admin_loyalty_stats()` (security definer, `is_staff()`) | `20261008120000_admin_loyalty_stats.sql` | `LoyaltyLedgerSection.tsx` through `loyalty.stats` |
| `public.profiles` ledger columns | read with a six-column select, `src/lib/api.ts:396` | `loyalty.loyaltyLedgerPage` |
| `app_settings.discount_per_point` (`check >= 0`, default 0.10) | `20260707120600_app_settings.sql:19` | `loyaltyStats.ts:44`, `LoyaltyLedgerSection.tsx:58` |
| Audit triggers (`audit_admin_action`) | `20261007120000_audit_trail.sql:350-382`: products, product_variants, coupons, categories, app_settings only | not applied to `legal_documents` or `loyalty_multipliers` |

Newer migrations in the current tree that name these objects: `20261019120000_loyalty_points_reservation.sql` (reserved points at checkout; does not redefine `adjust_loyalty_points`) and `20261021120000_catalog_delete_open_checkout_guard.sql` (lists `loyalty_multipliers` among tables it covers). Neither was read in full; neither changes a finding here.
