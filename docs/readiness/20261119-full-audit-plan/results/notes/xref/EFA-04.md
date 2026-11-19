# Cross-references from EFA-04

- `apps/mobile/src/services/api.ts:692-693` claims `whatsapp-send-otp` keeps a caller in the admin test send (`src/lib/api.ts`). False: `src/lib/api.ts:490` invokes `whatsapp-test-config`. The package owning the mobile `api.ts` should cite F-EFA-04-003.
- `mark_phone_verified` (latest body in the chain template) calls `claim_comp_membership(p_user_id, p_phone)`. Any path that marks a phone verified also binds unclaimed comp-by-phone rows; X02 (money) should include `whatsapp-verify-otp` among comp-claim entry points (F-EFA-04-001).
- `_shared/whatsappSend.ts:83-93` `resolvePepper` generates and writes a pepper when none exists, with `{ ...secretConfig, otp_hmac_secret }` and an unchecked update: two concurrent first sends can each hash with a different pepper (one challenge then never verifies), and the spread can overwrite a concurrent edit to other `secret_config` keys. Reached from `whatsapp-verify-otp` through `getOtpPepper` too. For the package that owns `whatsappSend.ts`.
- `_shared/whatsappSend.ts:209-214` does not read the `record_whatsapp_message` error, unlike `whatsapp-webhook/index.ts:60-77`.
- `otp_begin_send` and `otp_reserve_send` share `pg_advisory_xact_lock(hashtext(p_phone)::bigint)` and the `otp_send_reservations` table; every send from this package spends the login budget (F-EFA-04-011).
- `whatsapp_message_logs` has no retention job; `anonymize_account_data` is its only deleter (F-EFA-04-008). The data-retention cross audit should take it.
- `staff-accounts` relies on `profiles.id -> auth.users ON DELETE CASCADE` and `staff_branch_assignments.user_id -> profiles ON DELETE CASCADE`; `role_change_audit` FKs are `ON DELETE SET NULL`, so deleting a staff account keeps its audit rows with a null target.
- Console callers: `src/lib/staffAccountsApi.ts:33-67` (surfaces only `error`), `src/components/admin/StaffAccountsSection.tsx:88-136`; `src/lib/api.ts:489-497` for `whatsapp-test-config`.
