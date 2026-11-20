# Cross-references from DBT-14

## Suite to migration map

| Suite | Migrations it exercises | Functions called or inspected |
| --- | --- | --- |
| `moyasar_only_payments_test.sql` | 20261003120000 (refund gate, label, one-payment refusal); 20261018120000 (current `open_order_refund_record`) | `invoke_payment_refund_processor`, `open_order_refund_record` and `set_order_refund_enrollment` (via an UPDATE), `operations_alerts_render_event`, `confirm_order_payment` |
| `operations_alert_email_dispatch_test.sql` | 20260903120000, 20260903130000 | `claim_operations_alert_emails`, `finalize_operations_alert_email`, `release_operations_alert_email`, `operations_alerts_outbox_for_event`, `operations_alert_settings_update`, `operations_alerts_dispatch_recipients`, `invoke_operations_alert_dispatch`, `verify_operations_alert_dispatch_signature` |
| `operations_alerts_activation_test.sql` | 20260723120000, 20260903120000 (case C) | `operations_alert_settings_update`, `operations_alerts_admin_summary`, `operations_digest_generate`; ACL and `proconfig` reads of six more |

## Notes for other packages

- **DBM-22 / X-alerts.** The release fence, two-sided freshness, recipient
  scope and `last_error_safe` handling have no SQL test anywhere (mutants E3,
  E4, E6, E7, E8 survive; F-DBT-14-004). The driver ignoring claimable
  `failed` rows is F-DBM-22-001 and was reproduced again here.
- **DBM-22 (20260903130000).** `verify_operations_alert_dispatch_signature`
  keeps no nonce store, so a captured header set is honoured for up to 10
  minutes in either direction; replaying it only triggers a dispatcher run.
- **DBM (20260723120000).** The activation migration no longer re-applies on
  the current chain: its first guard requires `operations_alert_outbox_v1_dormancy`,
  which 20260903120000 replaced. The report-only idempotence step in `run.sh`
  should list it; its dispatch-flag and baseline guards are untested
  (F-DBT-14-005 b).
- **EFP / X02 (payment verify).** The `status = 'paid'` filter in
  `confirm_order_payment`'s replay early-return is what lets the stamped
  `initiated` attempt (`moyasarVerify.ts:455-470`) be paid; no SQL suite
  models that row (F-DBT-14-001, mutant M4). Check whether a Deno test does.
- **DBT (all ACL suites).** `aclexplode(p.proacl) join pg_roles` misses PUBLIC
  and NULL ACLs (F-DBT-14-003). Grep other suites for the same shape; the
  correct form is at `db_advisor_hardening_test.sql:117`.
- **X01.** Current function privileges measured on a clone: the four dispatch
  functions, the driver, the verifier, both engines, `invoke_payment_refund_processor`,
  `confirm_order_payment`, `operations_alerts_render_event` and
  `operations_alerts_outbox_for_event` are `service_role` only;
  `operations_alert_settings_update` is executable by `authenticated` and gated
  on `is_admin()` in its body.
- **SQH-01.** These suites rely on three harness stubs: the cron stub never
  runs jobs (activation case A's empty-ledger branch depends on it),
  `net.http_post` records into `net.http_request_queue` (moyasar CASE 1), and
  `vault.create_secret` (both). `bootstrap.sql:267,282,324,336,497`.
- **Refund driver.** `invoke_payment_refund_processor` reads the project URL
  from the Vault name `lazywait_sync_project_url`, coupling the refund worker to
  the Lazywait secret's existence.
