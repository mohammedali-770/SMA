# Cross-references: DBM-34

- `src/components/admin/LazywaitPanel.tsx:30` keeps `'skipped'` in `RETRYABLE`,
  and `src/lib/lazywaitRequeue.ts:70` treats `skipped` as retryable, but
  `admin_lazywait_sync_monitor` (20261009_120000 lines 65-66) never returns a
  `skipped` row. The panel's skipped branch is unreachable from this feed. For
  the console package auditor: confirm whether skipped orders should be
  retryable from anywhere.
- `push-dispatch` writes `notification_log.sent_by` / `.content` for broadcasts
  (see `supabase/functions/push-dispatch/broadcastLog.ts`); `staff-accounts`
  calls `record_admin_action` at `supabase/functions/staff-accounts/index.ts:220`
  and `:236` with `{ target_role }` only (`audit.ts:39-51`). For the EFA/EFP
  auditors: check the fallback on PGRST204 and that no other caller exists.
- `admin_action_audit` and `order_status_audit` refuse DELETE from every role.
  Any later erasure or retention work (account deletion, `prune_operational_run_history`)
  cannot remove their rows without disabling the guard. Today no customer
  identifier lands in either table (verified for this package); a later
  migration that audits a customer-written table would change that.
- `service_role` holds INSERT on both audit tables (F-DBM-34-002). For X01
  (access): the trail is not tamper-evident against the service key.
- `operations_*` health snapshots read `public.push_devices` (counts only) as
  definer functions; not affected by the policy drop, since they are definer.
