# WLB-02 cross-references

- `branchDeletion.ts` is the source of the two-table cascade sentence also found in `src/lib/api.ts:1071` and in the delete prompt (`src/components/admin/branchDeletion.ts:21`). The prompt is F-WAD-01-005; this package records the module comment as F-WLB-02-001, now with the cascade set measured on the local chain (fourteen cascading foreign keys, plus `campaign_redemptions` one level down).
- `branchImport.ts` parser defects (F-WLB-02-002) sit under the panel defects F-WAD-01-006 and F-WAD-01-010; the hours they write are advisory only.
- `compute_campaign_discount` comment "SERVER-computed merchandise subtotal" is false in `20260728…_discounts_campaigns.sql:271` and `20260920…_promo_disclosure_hardening.sql:200`; the DBM package that owns those files should carry it if it has not. Client side is F-WLB-02-003.
- The blocked-delete message names a "Close Branch" control; the button is `src/components/admin/view/branches/BranchCard.tsx:281`, English-only (WAV/WAD territory for the label itself).
- `compMembers` callers: only `src/components/admin/CompMembersPanel.tsx`, which validates the reason (minimum 3 only).
