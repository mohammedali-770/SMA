# WLB-04 cross-references

- **For X04 / WAD-03 (Lazywait Retry):** `src/lib/lazywaitRequeue.ts` mirrors `lazywait_requeue_eligibility` only. The server Retry `requeue_lazywait_order` refuses more (cancelled since `20261015120000…sql:272`; refund lifecycle and any status other than `received` in the current tree, `20261022120000_pos_resend_refund_guards.sql:49-52`). `admin_lazywait_sync_monitor` / `LazywaitMonitorRow` (`src/lib/api.ts:136-149`) return neither `status` nor `refund_state`, so the console cannot mirror those refusals. F-WLB-04-001.
- **For WAD-03 (mapping table):** the scorer behind F-WAD-03-004's preselection rates unrelated short names `medium` via raw character substrings (`Ice`/`Rice` 0.825). F-WLB-04-002.
- **For WAD (Settings → Loyalty) and X02:** `discountPerPoint || 0.1` appears in `src/lib/loyaltyStats.ts:44` and `src/components/admin/LoyaltyLedgerSection.tsx:58`; the server substitutes 0.10 only for NULL and refuses redemption at 0 (`place_order`, checked on the template). `SettingsPanel.tsx:675` saves 0 when the field is cleared. F-WLB-04-003.
- **For X16 / X01 (audit trail):** `loyalty_multipliers.updated_by` is never written by any client or trigger. F-WLB-04-004.
- **For the mobile legal package:** `apps/mobile/src/lib/legal.ts` is a second hand-kept copy of `src/lib/legal.ts` with no parity test. F-WLB-04-007.
- **For X06 (privacy):** `prepareImageForUpload` uploads the picked file unchanged (metadata included) on its keep, not-smaller, over-5-MB and error paths, to public buckets. F-WLB-04-006.
