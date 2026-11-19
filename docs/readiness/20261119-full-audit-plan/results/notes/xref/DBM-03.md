# Cross-references from DBM-03

- **OTP verify race (F-DBM-03-001).** EFA package for `whatsapp-verify-otp`
  should confirm the read-compare-increment order at `index.ts:40-55` and
  whether any other function calls `otp_consume` / `otp_increment_attempt`
  (grep found only this one). `account-delete-request` uses `getOtpPepper` and
  `sendOtpViaWhatsApp`; check how it verifies its code.
- **`mark_phone_verified` now claims comp membership** (effective
  `20260827100000`). Any new caller that verifies a number not already on
  `auth.users.phone` turns F-DBM-03-001 into a money-path issue.
- **Trigger function ACLs.** `handle_new_user()` still grants EXECUTE to anon
  and authenticated on the clone (default ACL). Harmless (trigger functions
  cannot be called directly); DBM-04 (`20260714130000`) should say whether it
  was deliberately left out of the hardening.
- **Harness stub.** `public.jwt_has_aal2()` is `select true` in the chain
  template, so no local test can tell an AAL1 admin from an AAL2 one. SQH-01
  should record this as a difference from Supabase.
- **`whatsapp_message_logs` retention (F-DBM-03-007).** DOC packages should
  compare with the privacy policy's retention text; X07/X-privacy should
  decide the period.
- **Zone columns unused.** `branch_delivery_zones.delivery_fee`, `min_order`,
  `estimated_delivery_minutes` are read by no migration; the console type
  `src/lib/api.ts:49` carries `estimated_delivery_minutes` (branch-level).
  WAD packages: check whether the console writes the per-zone columns.
- **Banner bucket (F-DBM-03-005).** Possible orphaned images from before
  `20261005120000`; a read-only live listing would settle it (Phase 7).
- **Legal documents (F-DBM-03-004, F-DBM-03-006).** `requires_acceptance` has
  no customer reader; MCO/MLB packages should confirm. No version history
  table exists anywhere in the chain.
- **Delivery-zone coordinates** come from the customer-writable
  `addresses.latitude/longitude` (clone: authenticated has INSERT/UPDATE on
  both; no range CHECK). The check validates the stored pin, which is also the
  delivery point; X04 should confirm the POS and driver use the same pin.
