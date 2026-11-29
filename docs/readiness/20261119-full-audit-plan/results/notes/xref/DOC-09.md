# Cross-references from DOC-09

- `docs/LAZYWAIT.md:1338-1339` repeats the `cron.schedule('lazywait-sync', ...)`
  example that F-DOC-09-001 rejects. The package that owns `LAZYWAIT.md` should
  check it against `20260720120000_lazywait_sync_scheduler.sql:310-314`.
- `supabase/migrations/20260720120000_lazywait_sync_scheduler.sql:24-25` says
  the trigger secret can be rotated "in the Admin UI". The Lazywait card has no
  such field (`src/components/admin/IntegrationCard.tsx:101-104`). A migration
  comment, so for DBM-03 / DBM-04 as an untrue comment.
- `lazywait.ts:44` `MAX_SYNC_ATTEMPTS = 8` is used only by a backoff unit test
  (`lazywait.test.ts:871`). Dead constant for the EFL package; it is the source
  of the "8 attempts" in the pilot runbook.
- `20260721120000_lazywait_confirmation_lifecycle.sql:695-721` still defines the
  six-argument eligibility with a delivery refusal; it was dropped and replaced
  by `20260827120000_lazywait_delivery_sync.sql:105-134` (seven arguments).
  Effective definition: the later one.
- The reaper's only production caller is `lazywait-sync` after its enabled check
  (`lazywait-sync/index.ts:35`, `:147`). With the integration off nothing sweeps
  or notifies. For X09 (concurrency and reliability) and X04.
- `whatsapp_message_logs` holds phone numbers with no retention job
  (`RECORD_OF_PROCESSING.md:55`, `:106`); `operational-history-prune`
  (`20261001120000_prune_operational_run_history.sql`) does not cover it. For X06.
- Legal rows named by `LEGAL_DOCUMENTS_AUDIT.md` need a Phase 7 read of
  `legal_documents` (document_type, version, effective_date, md5 of each
  language, no content copied): all nine, and the live value of
  `app_settings.online_payment_enabled`.
