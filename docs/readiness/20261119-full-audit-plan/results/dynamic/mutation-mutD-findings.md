### F-DYN-mutD-001

- Severity: medium
- Aspect: test coverage (mutation survivor, access gate)
- Where: `upsert_integration_settings` in `20260710xxxxxx_email_integration.sql:39` (mutants M115, M116, `results/dynamic/mutants.tsv`)
- Effective: effective definition at 6220ee3 (last migration that redefines it), installed in the local chain database
- What is wrong: `if not public.is_admin()` inverted (M115) or widened to `is_staff()` (M116) survives every suite in `supabase/tests` (named suites and a full run of the directory).
- Evidence: No suite in `supabase/tests` mentions the function, so neither mutant fails anything. The function is executable by `authenticated` and writes provider settings (including the email and push integration rows). Run records: `mutation-mutD.md` and `mutation-mutD.log`.
- How to reproduce or confirm: clone `sma_chain_template`, install the mutated function from `pg_get_functiondef` with the single change, run the suites the way `.github/sql-ci/run.sh` does; all pass.
- Impact: a regression of this gate would ship with a green CI.
- Confidence: high that the mutant survives; the severity judgement assumes the function is reachable by `authenticated`, which was checked with `has_function_privilege`.
- Suggested fix: A suite that calls it as customer, accountant and admin: customer and accountant get `42501`, admin succeeds and the row changes.
- Live step implied: none (local only)

### F-DYN-mutD-002

- Severity: medium
- Aspect: test coverage (mutation survivor, access gate)
- Where: `list_integration_settings` in `20260707xxxxxx_integration_settings.sql:70` (mutants M117, M118, `results/dynamic/mutants.tsv`)
- Effective: effective definition at 6220ee3 (last migration that redefines it), installed in the local chain database
- What is wrong: `if not public.is_admin()` replaced by `if false` (M117) or inverted (M118) survives every suite in `supabase/tests` (named suites and a full run of the directory).
- Evidence: No suite mentions the function. It is executable by `authenticated`; with the gate removed any signed-in customer can list integration settings. Run records: `mutation-mutD.md` and `mutation-mutD.log`.
- How to reproduce or confirm: clone `sma_chain_template`, install the mutated function from `pg_get_functiondef` with the single change, run the suites the way `.github/sql-ci/run.sh` does; all pass.
- Impact: a regression of this gate would ship with a green CI.
- Confidence: high that the mutant survives; the severity judgement assumes the function is reachable by `authenticated`, which was checked with `has_function_privilege`.
- Suggested fix: A suite asserting a customer gets `42501` and an admin gets the rows.
- Live step implied: none (local only)

### F-DYN-mutD-003

- Severity: medium
- Aspect: test coverage (mutation survivor, access gate)
- Where: `set_payment_settings` in `20260709xxxxxx_payment_methods.sql:64` (mutants M119, M120, M121, `results/dynamic/mutants.tsv`)
- Effective: effective definition at 6220ee3 (last migration that redefines it), installed in the local chain database
- What is wrong: `if not public.is_admin()` removed (M119), inverted (M120) or widened to `is_staff()` (M121) survives every suite in `supabase/tests` (named suites and a full run of the directory).
- Evidence: No suite mentions the function. It is executable by `authenticated` and writes the payment-method switches. (This finding is about the missing gate test only and implies no payment change. (Corrected 2026-12-01: the payment freeze this assumed was lifted on 2026-11-11, CLAUDE.md §6; the original text said payment work was frozen.) Run records: `mutation-mutD.md` and `mutation-mutD.log`.
- How to reproduce or confirm: clone `sma_chain_template`, install the mutated function from `pg_get_functiondef` with the single change, run the suites the way `.github/sql-ci/run.sh` does; all pass.
- Impact: a regression of this gate would ship with a green CI.
- Confidence: high that the mutant survives; the severity judgement assumes the function is reachable by `authenticated`, which was checked with `has_function_privilege`.
- Suggested fix: A suite asserting customer and accountant are refused and admin can change the flags.
- Live step implied: none (local only)

### F-DYN-mutD-004

- Severity: low
- Aspect: test coverage (mutation survivor, access gate)
- Where: `admin_set_user_role` in `20260810xxxxxx_staff_role_administration.sql:56` (mutants M122, M124, `results/dynamic/mutants.tsv`)
- Effective: effective definition at 6220ee3 (last migration that redefines it), installed in the local chain database
- What is wrong: the first `is_admin()` check (fast reject before the advisory lock) removed (M122) or widened to `is_staff()` (M124) survives every suite in `supabase/tests` (named suites and a full run of the directory).
- Evidence: Both survive because the same predicate is checked a second time after `pg_advisory_xact_lock`, so the outcome is unchanged; the first check only avoids queuing behind the lock. Behaviourally equivalent, so this is a redundancy and not an exposure. Run records: `mutation-mutD.md` and `mutation-mutD.log`.
- How to reproduce or confirm: clone `sma_chain_template`, install the mutated function from `pg_get_functiondef` with the single change, run the suites the way `.github/sql-ci/run.sh` does; all pass.
- Impact: a regression of this gate would ship with a green CI.
- Confidence: high that the mutant survives; the severity judgement assumes the function is reachable by `authenticated`, which was checked with `has_function_privilege`.
- Suggested fix: To kill them a test would need to observe lock contention (an unauthorised caller must not block behind an admin holding the lock). Reasonable to record as an accepted equivalent mutant.
- Live step implied: none (local only)

### F-DYN-mutD-005

- Severity: medium
- Aspect: test coverage (mutation survivor, access gate)
- Where: `set_branch_delivery_pause` in `20260820xxxxxx_branch_delivery_rpcs.sql:36` (mutants M129, `results/dynamic/mutants.tsv`)
- Effective: effective definition at 6220ee3 (last migration that redefines it), installed in the local chain database
- What is wrong: gate widened from `is_admin() or is_call_center()` to also admit `is_staff()` (admin or accountant) survives every suite in `supabase/tests` (named suites and a full run of the directory).
- Evidence: The branch_delivery suites and `ops_change_events_test.sql` never call it as an accountant, so letting accountants close delivery for a branch is undetected. Executable by `authenticated`. Run records: `mutation-mutD.md` and `mutation-mutD.log`.
- How to reproduce or confirm: clone `sma_chain_template`, install the mutated function from `pg_get_functiondef` with the single change, run the suites the way `.github/sql-ci/run.sh` does; all pass.
- Impact: a regression of this gate would ship with a green CI.
- Confidence: high that the mutant survives; the severity judgement assumes the function is reachable by `authenticated`, which was checked with `has_function_privilege`.
- Suggested fix: Add an accountant (and a branch operator and customer) caller to `branch_delivery_control_test.sql` and assert `42501`.
- Live step implied: none (local only)

### F-DYN-mutD-006

- Severity: medium
- Aspect: test coverage (mutation survivor, access gate)
- Where: `resolve_branch_delivery_request` in `20260916xxxxxx_branch_delivery_requests.sql:268` (mutants M131, `results/dynamic/mutants.tsv`)
- Effective: effective definition at 6220ee3 (last migration that redefines it), installed in the local chain database
- What is wrong: `is_call_center()` replaced by `true`, which removes the gate (`not (is_admin() or true)`) survives every suite in `supabase/tests` (named suites and a full run of the directory).
- Evidence: `branch_delivery_requests_test.sql` never calls resolve as a role that is neither admin nor call centre, so any signed-in user could answer a delivery request, and accept it closes delivery for a branch through `set_branch_delivery_pause` (which keeps its own gate, so the accept path stays protected but decline and expiry paths do not). Run records: `mutation-mutD.md` and `mutation-mutD.log`.
- How to reproduce or confirm: clone `sma_chain_template`, install the mutated function from `pg_get_functiondef` with the single change, run the suites the way `.github/sql-ci/run.sh` does; all pass.
- Impact: a regression of this gate would ship with a green CI.
- Confidence: high that the mutant survives; the severity judgement assumes the function is reachable by `authenticated`, which was checked with `has_function_privilege`.
- Suggested fix: Assert that a branch operator and a customer calling resolve get `42501`.
- Live step implied: none (local only)

### F-DYN-mutD-007

- Severity: medium
- Aspect: test coverage (mutation survivor, access gate)
- Where: `list_failed_order_refunds` in `20260724xxxxxx_order_confirmation_state_machine.sql:751` (mutants M134, `results/dynamic/mutants.tsv`)
- Effective: effective definition at 6220ee3 (last migration that redefines it), installed in the local chain database
- What is wrong: gate replaced by `if false` survives every suite in `supabase/tests` (named suites and a full run of the directory).
- Evidence: No suite mentions the function. It is executable by `authenticated` and lists failed refunds, which include order and customer references. Run records: `mutation-mutD.md` and `mutation-mutD.log`.
- How to reproduce or confirm: clone `sma_chain_template`, install the mutated function from `pg_get_functiondef` with the single change, run the suites the way `.github/sql-ci/run.sh` does; all pass.
- Impact: a regression of this gate would ship with a green CI.
- Confidence: high that the mutant survives; the severity judgement assumes the function is reachable by `authenticated`, which was checked with `has_function_privilege`.
- Suggested fix: Assert a customer gets `42501` and an admin gets the list.
- Live step implied: none (local only)

### F-DYN-mutD-008

- Severity: low
- Aspect: test coverage (mutation survivor, access gate)
- Where: `register_push_device` in `20260714xxxxxx_push_notifications.sql:137` (mutants M142, `results/dynamic/mutants.tsv`)
- Effective: effective definition at 6220ee3 (last migration that redefines it), installed in the local chain database
- What is wrong: `if auth.uid() is null` replaced by `if false` survives every suite in `supabase/tests` (named suites and a full run of the directory).
- Evidence: No suite mentions the function. Not an exposure: `push_devices.customer_id` is NOT NULL, so an unauthenticated call still fails (with a not-null violation instead of `not authenticated`), and `anon` has no EXECUTE. The error text and the first line of defence are untested. Run records: `mutation-mutD.md` and `mutation-mutD.log`.
- How to reproduce or confirm: clone `sma_chain_template`, install the mutated function from `pg_get_functiondef` with the single change, run the suites the way `.github/sql-ci/run.sh` does; all pass.
- Impact: a regression of this gate would ship with a green CI.
- Confidence: high that the mutant survives; the severity judgement assumes the function is reachable by `authenticated`, which was checked with `has_function_privilege`.
- Suggested fix: Call it with no `auth.uid()` and assert the `not authenticated` message; also assert a second user registering the same token takes the row over as designed.
- Live step implied: none (local only)

### F-DYN-mutD-009

- Severity: medium
- Aspect: test coverage (mutation survivor, access gate)
- Where: `deactivate_push_device` in `20260919xxxxxx_security_audit_db_hardening.sql:179` (mutants M143, `results/dynamic/mutants.tsv`)
- Effective: effective definition at 6220ee3 (last migration that redefines it), installed in the local chain database
- What is wrong: owner scoping `and customer_id = auth.uid()` replaced by `and true` survives every suite in `supabase/tests` (named suites and a full run of the directory).
- Evidence: No suite mentions the function, although the migration exists to close exactly this hole (any signed-in customer deactivating another customer device by token). The scoping is the whole fix and it is untested; mutation does not change any test result. Run records: `mutation-mutD.md` and `mutation-mutD.log`.
- How to reproduce or confirm: clone `sma_chain_template`, install the mutated function from `pg_get_functiondef` with the single change, run the suites the way `.github/sql-ci/run.sh` does; all pass.
- Impact: a regression of this gate would ship with a green CI.
- Confidence: high that the mutant survives; the severity judgement assumes the function is reachable by `authenticated`, which was checked with `has_function_privilege`.
- Suggested fix: Insert a device for user A, call as user B, assert `is_active` is still true; then call as A and assert false.
- Live step implied: none (local only)

### F-DYN-mutD-010

- Severity: medium
- Aspect: test coverage (mutation survivor, access gate)
- Where: `import_lazywait_catalog` in `20261124xxxxxx_catalog_image_url_checks.sql:234` (mutants M150, `results/dynamic/mutants.tsv`)
- Effective: effective definition at 6220ee3 (last migration that redefines it), installed in the local chain database
- What is wrong: `if not public.is_admin()` replaced by `if false` survives every suite in `supabase/tests` (named suites and a full run of the directory).
- Evidence: The named suites (`lazywait_variant_import_test.sql`, `catalog_image_url_checks_test.sql`, `loyalty_item_exclusion_test.sql`) call it only as admin or service context, never as a non-admin. Executable by `authenticated`, and the function rewrites the catalogue (categories, products, prices). Run records: `mutation-mutD.md` and `mutation-mutD.log`.
- How to reproduce or confirm: clone `sma_chain_template`, install the mutated function from `pg_get_functiondef` with the single change, run the suites the way `.github/sql-ci/run.sh` does; all pass.
- Impact: a regression of this gate would ship with a green CI.
- Confidence: high that the mutant survives; the severity judgement assumes the function is reachable by `authenticated`, which was checked with `has_function_privilege`.
- Suggested fix: Add a case calling it as a customer and as an accountant and assert `42501`.
- Live step implied: none (local only)
