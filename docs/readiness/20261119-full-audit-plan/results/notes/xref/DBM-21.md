# Cross-references: DBM-21

- `public.order_integrity_watchdog` defined in 20260831120000 is superseded by
  20261013120000_payment_refund_visibility.sql and then by
  20261016120000_refund_retry_backoff.sql (effective). Those packages should check
  that R12/R13 are carried forward unchanged, and that F-DBM-21-004 (status
  `delivered` not excluded) still holds in the effective body. It did on the
  local chain.
- `public.customer_order_state` (20260828090000) is effective. It is called by
  `request_customer_pos_resend` (20260813143000:159,181) and by the cancelled-order
  guard (20261012120000:199,213,235). TypeScript mirror:
  `apps/mobile/src/features/orders/orderConfirmation.ts:68-125`; parity tripwire:
  `apps/mobile/src/features/orders/orderConfirmationSqlParity.test.ts`.
- `otp_reserve_send` / `otp_release_send` are called by
  `supabase/functions/auth-send-sms-whatsapp/index.ts:117,150`. `otp_begin_send` is
  called by `supabase/functions/_shared/whatsappSend.ts:150` (through
  `sendOtpViaWhatsApp`, used by `whatsapp-send-otp` and `account-delete-request`).
  For the EFA/EFN packages: the hook treats a missing row as allowed
  (`if (gate && gate.allowed === false)`, index.ts:138), which is safe only
  because the RPC always returns exactly one row.
- `otp_send_reservations` is swept by `purge_expired_otp_records`
  (20260911120000:86).
- docs/MIGRATIONS.md row 75's skel value does not reproduce (F-DBM-21-001), for
  the DMG packages.
- docs/WHATSAPP_LOGIN.md:339-344 does not state the cross-number residual of the
  OTP limiter (F-DBM-21-003), for the DOC packages.
