# DBT-02 claims checked

| Claim | Where | Outcome |
| --- | --- | --- |
| "EVERY RPC GATES ON is_admin() … the refusal is asserted by CALLING each one" | `admin_push_subscriptions_test.sql:11-14` | False as a description of the test: role-only mutants pass (F-DBT-02-001). The RPC bodies do call `is_admin()`. |
| "a dispatcher whose lease expired must not be able to overwrite the outcome" | `admin_push_closure_notifications_test.sql:22-24` | Not exercised; the expired-lease arm can be removed with the suite green (F-DBT-02-003). The fence itself (`claim_token = p_claim_token`) is real. |
| "the fault is written where somebody will read it" is checked | `admin_push_closure_notifications_test.sql:698-703` | The check cannot fail (F-DBT-02-002). The driver does write it. |
| "A NOTIFICATION CANNOT BLOCK A CLOSURE" (CASE 9) | `admin_push_closure_notifications_test.sql:6-11, 401-472` | True. The run printed the guarded warning and the closure landed; the restored-composer check is a real control. |
| Removing the trigger's modifier filter "changes nothing observable" | `admin_push_closure_notifications_test.sql:250-255` | Consistent with the composer body: with no product or variant it returns null. |
| "Exact, when a whole number was typed: no false positives at all" | `20260827090000_admin_search_phone_normalization.sql:104` | False (F-DBT-02-004). |
| "The fixture order deliberately has all of them populated" | `admin_ranged_orders_and_stats_test.sql:261-262` | Partly false: two of the six banned keys are unpopulated (F-DBT-02-006). |
| CASE 7 literals 235 / 170 / 1 / 4 and CASE 8 branch A 195 | `admin_ranged_orders_and_stats_test.sql:318-321, 378-383` | Recomputed by hand from the fixture: 100+40+25+70 = 235; delivered 100+70 = 170; active 1 (`received`); branch A 100+25+70 = 195. Correct. |
| The restored `jwt_has_aal2` is "the production body" | `advisor_fixes_test.sql:120-125` | True: identical to `20260810142000_staff_mfa_aal2.sql:23-30`, the only definition in the migration chain. |
| Money-path pair `12b6816d…` / `22e2d429…` | `advisor_fixes_test.sql:231, 237` | Matches the baseline in `CLAUDE.md` §8 and the clone (the suite passes). Basis `md5(pg_get_functiondef)`. |
