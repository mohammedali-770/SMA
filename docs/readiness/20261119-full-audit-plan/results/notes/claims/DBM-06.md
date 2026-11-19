# Claims checked in DBM-06

| Claim | Where | Verdict |
| --- | --- | --- |
| The trigger secret is read live from `integration_settings.secret_config.sync_trigger_secret`; Vault holds only the project URL | 20260721150000:66-69 | true: `20260720120000_lazywait_sync_scheduler.sql:224` and :233 |
| The summary never reads or exposes `secret_config`, response bodies or PII | 20260721150000:69, :75-76 | true: the body reads only ledger ids, timestamps, outcomes, statuses, error codes and order sync columns |
| A fresh ledger reads `degraded`, never green unproven | 20260721150000:31-34 | true (executed) |
| sha256 `0f4de301255c…` for file A | docs/MIGRATIONS.md row 42 and section 14 | true (recomputed) |
| sha256 `8f8392bc6b81…`, 53991 bytes for file B | docs/MIGRATIONS.md section 15 | true (recomputed; ledger bytes match) |
| Watchdog changes no order, payment or POS state | 20260721170000:4-10 | true for this file: it writes only the four watchdog tables |
| Malformed exclusion entries never inject NULL (fail closed) | 20260721170000:312-322 | true: blank ids skipped; an invalid uuid fails the whole run (`22P02`), visible as `configuration_error` (executed) |
| No incident is resolved on a failed run | 20260721170000:654-659 | true: the inner block's changes roll back to its savepoint |
| R4 is a "currency-safe numeric compare" | 20260721170000:403 | false: currency is not compared (F-DBM-06-003) |
| Config is "auditable (updated_by/updated_at)" | 20260721170000:134; docs/ORDER_INTEGRITY_WATCHDOG.md:278 | false: nothing maintains either column (F-DBM-06-005) |
| Suppression is "audited, time-bounded" | 20260721170000:920 | partly false: actor not always recorded, no upper bound (F-DBM-06-002) |
| R1 excludes "intentionally-blocked" orders | 20260721170000:29 | loose: state `blocked` is included; only reason `delivery_schema_unconfirmed` is excluded, and that is unreachable in this pickup-only version (F-DBM-06-008) |
| Acknowledge/suppress never remove an incident from health | 20260721170000:695-701 | true: counts use `status <> 'resolved'` |
