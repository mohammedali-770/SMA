# Cross-references from EFL-04

For other packages. Each item was read at the cited lines but not audited
here.

- **EFL-05, `lazywait-sync/index.ts:545-551`.** The retry without
  `order_payments` runs a second POST of up to 15 s without re-checking the
  local deadline guard at `:507-524`. A first POST that took about 15 s and
  returned 400 just before `pos_sync_deadline_at` sends the second one after
  it. The ten-minute bound is documented as "never POST past the absolute
  deadline" (`:472-473`). Small window. Worth a look with F-EFL-04-005.
- **EFL-05, same lines.** On the retry path `orderPaymentsOutcome` records
  `dropped_after_400` even when the second POST also fails for an unrelated
  reason. `lazywaitOrderPayments.test.ts:182-190` pins that wording, so the log
  reads as if the payment line caused a refusal it may not have caused.
- **DBM (importer), `20260826080000_import_lazywait_addon_groups.sql:352-353`,
  `:407-408`.** The raw-payload boolean fallback casts unparsed vendor values
  and can abort the import (F-EFL-04-001). The fix probably belongs there.
- **EFA-02, `webhookReliabilityWiring.test.ts:97`.** The test is named "logs
  through syncLogOutcome, so no phone number can reach the log line", and
  `whatsapp-webhook/index.ts:73-74` says the same. `syncLogOutcome` bounds
  the message but does not redact it (`syncLog.ts:18-20` says a message can
  quote the offending row). For `record_whatsapp_message`, a plain insert into
  text columns, no Postgres `message` quoting the phone was found, so the
  practical risk looks nil. The test name claims a barrier that does not
  exist.
- **EFL-03, `__fixtures__/lazywait/items.json`.** `IT_JUICE` carries a flat
  `price`, which contradicts `lazywaitCatalog.ts:191-192` (F-EFL-04-002). The
  fixtures are synthetic, not captured responses, so they cannot settle the
  real envelope shapes (F-EFL-04-006).
