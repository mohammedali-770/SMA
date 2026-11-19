# Cross-references: DBM-24

- `loyalty_multiplier_for` is called by `place_order` and `compute_order_snapshot`
  (effective 20260924120000:410 and :886) and, through the snapshot, by
  `preview_loyalty_points` (20260908120000). It is granted to service_role only,
  so any future client call fails; all three callers are DEFINER (measured).
- The admin console writes `loyalty_multipliers` through
  `src/lib/loyaltyCampaignsApi.ts` (not audited here). Its time-window handling
  (Riyadh vs UTC for `starts_at`/`ends_at`, compared with `now()`) belongs to
  that package. F-DBM-24-001 becomes reachable as soon as it creates a row.
- The points ratio expression (F-DBM-24-001) lives in the effective
  20260924120000 bodies at :519 and :987; the auditor of DBM for that file should
  see it.
- `export_my_data` is called by `apps/mobile/src/services/api.ts:752`
  (`supabase.rpc('export_my_data')`) and rendered by
  `apps/mobile/src/features/profile/dataExport.ts`; the effective body is
  20261014120000_export_my_data_payments.sql. Whatever the app or the privacy
  policy says about completeness should be checked against F-DBM-24-002.
- `operations_alerts_outbox_for_event` is called by the evaluator
  (`operations_alerts_evaluate`) and digest paths defined in 20260723090000 and
  20260903120000. Its attempt cap literal 5 mirrors
  `claim_operations_alert_emails` (20260903120000) and the dispatcher's use of
  the default (`supabase/functions/operations-alert-dispatch/index.ts`).
  F-DBM-24-003 depends on F-DBM-22-002.
- `purge_expired_otp_records` deletes the same tables that
  `anonymize_account_data` (20260919120000:104) and `otp_reserve_send`
  (20260831130000:121, :192) delete from. `whatsapp_message_logs` is not swept by
  anything in this package (F-DBM-03-007).
