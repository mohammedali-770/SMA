# Cross-references: DBM-37

- `export_my_data()` (effective at `20261014120000…:214`) maps
  `order_refunds.reason` to text with a two-way `case`. `20261018120000…:264`
  adds the stored reason `order_cancelled`; it falls to the generic sentence.
  See F-DBM-37-003. DBM-39 should read the export with that in mind.
- `export_my_data()` reads `payment_records.raw` using only fields
  `sanitizeMoyasarPayment` / `sanitizeMoyasarInvoice` keep
  (`supabase/functions/_shared/moyasar.ts:783-825`). An EFP auditor should
  confirm every writer of `payment_records.raw` stores the sanitized shape;
  the export's exclusion of raw fields relies on the named-field reads, not on
  that.
- `export_my_data()` does not read `comp_members`, `campaign_redemptions`,
  `notification_log` or the phone-keyed `whatsapp_message_logs` /
  `otp_challenges` (F-DBM-37-002 covers `comp_members`).
- `begin_lazywait_create_attempt` answer `order_cancelled` is handled by the
  generic not-ready branch of `supabase/functions/lazywait-sync/index.ts:488-499`
  (no write, one JSON log line). EFL auditors: the header cites
  `supabase/functions/_shared/lazywaitCancelledGate.test.ts` as proof.
- The `pos_sync` push half of this change lives in
  `supabase/functions/push-dispatch/index.ts` (deployed as v10 per
  `docs/MIGRATIONS.md` row 120); not audited here.
- The app selects `orders.sync_status` (`apps/mobile/src/lib/orderSelect.ts:111`)
  but no code branches on it.
