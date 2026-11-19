# Cross-references from EFP-08

- **EFP-04 (`_shared/moyasarVerify.ts`)**: payment-webhook's 503 contract covers
  `stamp_failed`, `readback_failed` and a failed retrieve, but not its own
  attempt lookup (F-EFP-08-001) nor `finalize_failed`/`confirm_failed`
  (F-EFP-04-001). Any fix should classify all five together.
- **EFP-04 F-EFP-04-006**: the webhook passes the envelope `live` flag as a
  binding input (`payment-webhook/index.ts:201`), a second way to reach the
  mismatch write (F-EFP-08-005).
- **EFP-03 (`resolveMoyasarConfig`)**: the webhook secret uses `??`, so an
  empty-string mode slot (`''`) blocks the fallback to
  `moyasar_webhook_secret_token`. Whether the admin card can save an empty
  string into a mode slot was not checked here.
- **EFP-07 F-EFP-07-005 and F-EFP-07-004**: payment-verify and payment-webhook
  have the same staff-reachability and pre-auth-disclosure shapes
  (F-EFP-08-002, F-EFP-08-004).
- **DBM owners of `finalize_checkout_session`**: whether a payment_records row
  left `failed`/`verification_mismatch` can still be picked and finalized by a
  later verify of the same payment decides the impact of F-EFP-08-005.
- **Watchdog owners**: no rule reads `integration_sync_logs` rows with
  `error = 'unknown payment'` (status `skipped`), so a paid invoice whose
  webhook found no attempt is visible to nobody (F-EFP-08-001).
- **Mobile checkout owners**: the app calls payment-verify with
  `checkoutSessionId` only (`apps/mobile/src/services/api.ts:491`, `:499`); the
  legacy `orderId` path (`payment-verify/index.ts:58-73`) has no caller in this
  tree. Installed builds were not checked.
