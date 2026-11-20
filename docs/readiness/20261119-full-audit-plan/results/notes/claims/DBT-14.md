# Claims checked in DBT-14

| Claim | Where | Result |
| --- | --- | --- |
| Loyalty multi-spend guard covered by `moyasar_begin_attempt_test.sql`, payment card by `operations_health_center_test.sql` | moyasar_only_payments_test.sql:7-8 | True: case 11 at moyasar_begin_attempt_test.sql:421; Moyasar payment cases at operations_health_center_test.sql:238-243 |
| The race was driven concurrently by `order_race_repro.ts` | moyasar_only_payments_test.sql:185-186 | Not verifiable: no such tracked file. The property itself held in a two-session run (F-DBT-14-006) |
| The claim must be at-most-once under a stale owner | operations_alert_email_dispatch_test.sql:10-11 | False: the claim function is at-least-once by design (F-DBT-14-005 a) |
| The CI harness gates `is_admin()` on `test.is_admin` | operations_alert_email_dispatch_test.sql:179-180 | True: harness.sql:37-40 |
| The driver no-ops without touching Vault while disabled | operations_alert_email_dispatch_test.sql:289-291 | True: gate 1 returns before the Vault reads |
| Negative re-apply and repeated re-application are exercised by the harness | operations_alerts_activation_test.sql:6-10 | False (F-DBT-14-005 b) |
| The dblink advisory-lock overlap test lives in the main alerts suite | operations_alerts_activation_test.sql:10 | True in substance: operations_alerts_digest_test.sql:208-216 |
| A job that smuggles an outbound call fails the scan | operations_alerts_activation_test.sql:110-112 | Overstated: text scan only (F-DBT-14-005 c) |
| Dispatch functions not executable by anon/authenticated | operations_alerts_activation_test.sql:198-211 | True today by `has_function_privilege`; the suite's check cannot detect a PUBLIC grant (F-DBT-14-003) |
| Each rejected outbox insert fails on the dormancy rule, not the ref rule | operations_alert_email_dispatch_test.sql:23-28; activation:185-187 | True: all four raise on `operations_alert_outbox_v2_dispatch` |
