# Cross-references from DBM-26

For later packages; each item names where to look.

- `apps/mobile/src/features/orders/loyaltyEarnState.ts:47-48` and its test
  at `:46` re-derive the server's promotion gate from current state and
  disagree with the server for online orders paid after delivery
  (F-DBM-26-003). The mobile package should confirm the receipt copy.
- `apps/mobile/src/services/api.ts:727` documents `deactivate_push_device` as
  "sign-out path; works across owners"; false since 20260919120000
  (F-DBM-26-004). `usePushDeviceSync.ts` does not call it.
- `apps/mobile/src/types/db.ts:251` types `DbLoyaltyTransaction.type` as
  `'earn' | 'redeem' | 'adjustment'`, missing `expire` and `earn_pending`.
  No caller was found (`grep -rn "DbLoyaltyTransaction"` finds only the
  declaration), so it is dead code or a stale type.
- `public.admin_set_order_status` (20260918120000) is the only status writer
  that refunds redeemed points and returns a coupon slot on cancellation.
  Packages covering 20261012120000, 20261015120000 and 20261018120000 should
  confirm that every cancellation path they add goes through it, or repeats
  both compensations.
- `public.place_order` in 20260924120000 is the effective definition; its
  package should recompute the worked orders again, because 20260918120000's
  body (this package) is superseded.
- `public.anonymize_account_data` (20260919120000, effective) does not purge
  `otp_send_reservations` or `payment_records.raw`; the account-deletion
  cross audit should decide whether either holds personal data
  (F-DBM-26-005).
- `compute_campaign_discount` is not called by any money-path function at the
  pinned commit; if a later package wires campaigns into ordering, re-read
  F-DBM-26-008.
