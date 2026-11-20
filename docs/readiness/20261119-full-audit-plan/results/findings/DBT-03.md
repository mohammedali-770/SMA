# DBT-03 findings: SQL test suites (alert pairing, anon helpers, audit trail, branch availability)

Package files, all read in full from disk at the pinned tree (blobs match
`ledger.tsv`, recomputed with `git hash-object`):
`alert_recovery_email_pairing_test.sql` (1-324),
`anon_role_helper_exposure_test.sql` (1-99), `audit_trail_test.sql` (1-300,
301-579), `branch_availability_health_card_test.sql` (1-210, 210-412),
`branch_availability_retention_test.sql` (1-224). For context, not as part of
this package: `.github/sql-ci/harness.sql` (1-77), `.github/sql-ci/run.sh`
(100-220), `.github/sql-ci/known-failing.txt` (1-69), and the template
definitions (`pg_get_functiondef`) of `operations_alerts_outbox_for_event`,
`branch_availability_sweep`, `audit_admin_table_change`,
`audit_order_status_change`, `audit_rows_are_append_only`, plus the
`pg_policies` rows of nine catalog tables and every `audit_admin_action`
trigger definition.

Method. Everything executed ran on the local socket Postgres in clones of
`sma_chain_template` named `audit_dbt_03_<x>`, all dropped afterwards (`psql -l`
shows none left). The template was not modified. Nothing live was read or
written.

- All five suites run as `run.sh` runs them (`psql -v ON_ERROR_STOP=1 -f`)
  exit 0. None is in `known-failing.txt`. None of the five sets
  `\set ON_ERROR_STOP` itself (`grep -c ON_ERROR_STOP` = 0 for each), so a
  manual `psql -f` would report exit 0 after a failed case.
- Mutants, each on a fresh clone, target suite run:

| Mutant | Change                                                                                                        | Suite                                  | Result            |
| ------ | ------------------------------------------------------------------------------------------------------------- | -------------------------------------- | ----------------- |
| A1     | `operations_alerts_outbox_for_event`: `v_lang = coalesce(v_s.dispatch_language,'en')` becomes `v_lang = 'en'` | `alert_recovery_email_pairing_test`    | survives (exit 0) |
| A2     | same function: cap `o.attempt_count >= 5` becomes `>= 2`                                                      | `alert_recovery_email_pairing_test`    | survives          |
| A3     | same function: terminal list gains `'processing'`                                                             | `alert_recovery_email_pairing_test`    | survives          |
| B1     | `product_variants` back to one `anon, authenticated` policy `is_active or is_staff()`                         | `anon_role_helper_exposure_test`       | survives          |
| B1     | same                                                                                                          | `product_variants_guest_read_test`     | killed (exit 3)   |
| B2     | `grant execute` on `is_branch_operator(uuid)` and `is_call_center()` to `anon`                                | `anon_role_helper_exposure_test`       | survives          |
| B3     | `branches_select_inactive_staff` renamed and widened to `anon, authenticated`                                 | `anon_role_helper_exposure_test`       | killed (exit 3)   |
| C1     | drop `audit_admin_action` on `categories` and `product_variants`                                              | `audit_trail_test`                     | survives          |
| C2     | `products` audit trigger reduced to `AFTER UPDATE` (insert and delete arms gone)                              | `audit_trail_test`                     | survives          |
| D1     | `operations_alerts_derive` returns `[]` whenever any `system_rule_overrides.branch_availability` is set       | `branch_availability_health_card_test` | survives          |

- Every grep relied on was first checked on a known positive: `product_variants`
  matches 7 suites, `admin_action_audit` matches `audit_trail_test.sql`,
  `outbox_for_event` with `recovered` matches 3 suites.

No critical or high findings.

### F-DBT-03-001 The recovery-pairing suite leaves three branches of the email producer unpinned, including the in-flight opening it calls the dangerous direction

- Severity: low
- Aspect: tests, correctness
- Where: `supabase/tests/alert_recovery_email_pairing_test.sql:32-36,208-213,252-265,304-318`; function `public.operations_alerts_outbox_for_event` (effective definition `20260913120000_alert_recovery_email_pairing.sql`)
- Effective: yes
- What is wrong: the producer's comment says "'sent', 'pending', 'processing', and 'failed' with budget remaining all still pair". The suite tests `sent` (10e), `pending` (10d) and `failed` at `attempt_count = 1` (10c) and at 5 (10b), but never `processing`, never the cap boundary at 4, and never a dispatch language other than `en` (line 34 fixes `dispatch_language = 'en'`; case 8 at lines 209-213 only checks that no email row has `language <> 'en'`).
- Evidence: mutants A1, A2 and A3 above all exit 0. A3 makes the producer drop the recovery of an opening the dispatcher has already claimed (`processing`), which is the failure the suite's own text at lines 105-107 and 267-270 calls "the one that matters more": "a responder is left believing an outage is still open". A grep for `dispatch_language` across `supabase/tests/*.sql` finds only this file and one `'fr'` refusal in `operations_alerts_digest_test.sql:301`, so the `ar` email path is not exercised by any suite.
- How to reproduce or confirm: `createdb -T sma_chain_template x`; dump the function with `pg_get_functiondef`, apply the one-line `sed` change for A3 (`o.status in ('cancelled', 'blocked')` to add `'processing'`), then `psql -v ON_ERROR_STOP=1 -d x -f supabase/tests/alert_recovery_email_pairing_test.sql`; it exits 0.
- Impact: none today by itself; a future edit to the terminal-status list, the cap or the language match can ship green. The email channel reaches operations responders, not customers.
- Confidence: confirmed (three surviving mutants).
- Suggested fix: add a case forcing the opening's email row to `processing` and asserting the recovery pairs; a case at `attempt_count = 4`; and one run with `dispatch_language = 'ar'` asserting exactly one `ar` email row.
- Live step implied: none (test-only change).

### F-DBT-03-002 The anon role-helper suite checks five named tables and two of the four helpers, so the product_variants regression it exists to prevent passed it

- Severity: low
- Aspect: tests, authorization
- Where: `supabase/tests/anon_role_helper_exposure_test.sql:15-29,34-58,62-71`
- Effective: yes
- What is wrong: the structural check iterates `array['branches','categories','products','modifiers','branch_delivery_zones']` (line 39), so any other table whose anon policy calls `is_staff()` is invisible. `product_variants` is exactly that case: `CLAUDE.md` §8 records that `20260824120000` brought back `is_active OR is_staff()` for anon and that it stayed broken until `20260930120000`. The privilege check (lines 17-19) covers `current_app_role`, `is_admin`, `is_staff` but not `is_branch_operator(uuid)` or `is_call_center()`. The runtime anon read (lines 63-71) is on `branches` only.
- Evidence: mutant B1 (the pre-`20260930120000` product_variants policy) passes this suite and is killed by `product_variants_guest_read_test.sql`; mutant B2 passes. On the template today no policy with `anon` or `public` in `roles` references any helper (query over `pg_policies` returned 0 rows; known positive: the same query without the role filter returns the five `*_inactive_staff` policies), and `anon` cannot execute any of the six helpers.
- How to reproduce or confirm: on a clone, apply B1's three statements (`drop policy product_variants_select_inactive_staff …; drop policy product_variants_select_active_public …; create policy … to anon, authenticated using (is_active or public.is_staff())`) and run the suite; exit 0.
- Impact: a guest-menu regression of the same class on any table other than the five, or a re-grant of the two unlisted helpers to `anon`, would not fail this suite. `product_variants` itself now has its own suite.
- Confidence: confirmed.
- Suggested fix: make the structural check schema-wide (every `pg_policies` row whose roles include `anon` or `public`, any qual or with_check referencing a helper fails) and enumerate helpers from `pg_proc` rather than by name.
- Live step implied: none.

### F-DBT-03-003 The audit-trail suite exercises only the UPDATE arm, and only on three of the five audited tables

- Severity: low
- Aspect: tests
- Where: `supabase/tests/audit_trail_test.sql:305-406`; trigger `audit_admin_action` on `products`, `product_variants`, `coupons`, `categories`, `app_settings`; function `public.audit_admin_table_change` (`20261007120000_audit_trail.sql`)
- Effective: yes
- What is wrong: every trigger is `AFTER INSERT OR DELETE OR UPDATE` (from `pg_get_triggerdef`), and the function has separate `INSERT` and `DELETE` arms building `detail` from `new` or `old`. The suite performs only updates (lines 310, 353-359, 391, 398) on `products`, `app_settings` and `coupons`. An admin creating or deleting a product, or changing a price tier or category, is never asserted to leave a row.
- Evidence: mutant C1 (no audit trigger on `categories` or `product_variants`) and mutant C2 (`products` trigger update-only) both exit 0. `grep -l admin_action_audit supabase/tests/*.sql` returns only this file, so no other suite covers them.
- How to reproduce or confirm: on a clone, `drop trigger audit_admin_action on public.products; create trigger audit_admin_action after update on public.products for each row execute function audit_admin_table_change('price,is_active,earns_loyalty_points,category_id,sort_order', '');` and run the suite; exit 0.
- Impact: a price-tier (`product_variants.price`) change or a product deletion could stop being audited with CI green. Price edits are the audit trail's stated purpose (header line 27-28).
- Confidence: confirmed.
- Suggested fix: add one insert and one delete case on `products`, and one update each on `product_variants.price` and `categories.is_active`.
- Live step implied: none.

### F-DBT-03-004 "Append-only for every role, the owner included" holds only for plain DML; the owner can disable the trigger

- Severity: low
- Aspect: truth of comments, data
- Where: `supabase/tests/audit_trail_test.sql:38,551-577`; `supabase/migrations/20261007120000_audit_trail.sql:100-102`; triggers `append_only_rows`, `append_only_truncate` on `order_status_audit` and `admin_action_audit`
- Effective: yes
- What is wrong: the suite header item 11 says "Both audit tables are append-only for every role, the owner included", and the migration says "APPEND-ONLY IS ENFORCED, not intended … from every role, service_role and the owner included". Enforcement is a trigger (`audit_rows_are_append_only` raises 42501). The table owner can `ALTER TABLE … DISABLE TRIGGER`, and a session with `session_replication_role = replica` skips it. Case 11 tries only `update`, `delete`, `truncate` as the owner.
- Evidence: on a clone, with a temporary NOSUPERUSER role made the table owner (`alter table public.admin_action_audit owner to audit_dbt03_owner`; role dropped afterwards): a plain `delete` as that role raised `admin_action_audit is append-only: DELETE is not allowed`, as the suite expects; then `alter table public.admin_action_audit disable trigger append_only_rows; delete … where action='probe'` returned `DELETE 1` and 0 rows left. Separately, as the local superuser, `set local session_replication_role = replica; delete …` deleted the row. All rolled back. The local owner is `root` (superuser); which role owns the tables in Supabase, and whether it may set `session_replication_role`, was not verified (no live reads in this package).
- How to reproduce or confirm: the transactions above on any clone.
- Impact: an operator or reviewer reading the claim may treat the audit tables as tamper-evident against the owner or a service-key holder with DDL. They are tamper-resistant against ordinary DML only.
- Confidence: confirmed locally for a non-superuser owner; the Supabase owner is unknown, settled by a read-only `pg_class.relowner` lookup.
- Suggested fix: reword the claim to "refuses UPDATE, DELETE and TRUNCATE; the owner can still disable the trigger", or add an event trigger or periodic check that alerts on `pg_trigger.tgenabled` changing.
- Live step implied: none for the wording; a monitoring check would be a migration (owner approval).

### F-DBT-03-005 Two health-card cases assert less than they claim: the overall-state check cannot fail, and the mute check only asserts the result is an array

- Severity: low
- Aspect: tests
- Where: `supabase/tests/branch_availability_health_card_test.sql:244-280,285-312,317-339`
- Effective: yes
- What is wrong: (1) Case F computes `base := pg_temp.bah_overall()` (line 292) and asserts the failing card does not change it (lines 301-304). On the CI fixture `overall_state` is already `failing` before the card fails, because `order_integrity` reads `failing` on a fresh database, so a non-critical card leaking into the rollup would leave it `failing` too. (2) Case G says "Muting one card must not silence the rest" (line 330) but only checks `jsonb_typeof(conds) = 'array'` (line 334). (3) Case E's header says "delivery/area timers are overdue too" (line 244) but only the delivery pause is made overdue (lines 272-277); overdue modifier and area timers are never asserted.
- Evidence: probe on a clone with the suite's own reset (all crons healthy, one success run, nothing closed): `overall|failing`, `order_integrity|failing|true`, `lazywait|degraded|true`, and `operations_alerts_derive` returned 2 conditions. Mutant D1 (mute returns `[]`) exits 0.
- How to reproduce or confirm: run the suite's `bah_crons_healthy`, `bah_reset` and one success insert on a clone, then `select public.operations_health_summary()->>'overall_state'`.
- Impact: a change that silences every alert when one card is muted, or that lets this non-critical card drive the platform state, would pass. Partial guard: lines 298-309 still check the `critical` flag and `critical_systems`.
- Confidence: confirmed.
- Suggested fix: in F, make the baseline healthy (or assert `base` is not `failing` as a precondition); in G, assert the two other fingerprints are still present; in E, add overdue modifier and area rows.
- Live step implied: none.

### F-DBT-03-006 NULL-blind `<>` assertions recur across the package, so a missing value passes silently where no later check backstops it

- Severity: info
- Aspect: tests
- Where: `supabase/tests/branch_availability_health_card_test.sql:87,99,122,129,133,136,156,191,195,223,226,230,233,261,264-266,275,295,301`; `supabase/tests/alert_recovery_email_pairing_test.sql:294`
- Effective: yes
- What is wrong: `if pg_temp.bah_state() <> 'idle'` is NULL, not true, when the card is absent, so case A (lines 82-107) passes with no `branch_availability` card in the snapshot at all (`bah_cond()` is then also NULL, satisfying lines 91 and 102). The compound checks at 133, 156 and 195 are `c is null or c->>'condition_code' <> … or c->>'severity' <> …`: with the right code and a missing `severity` key the expression is `false or false or null`, which does not raise. At alert line 294, a missing email row leaves `v_status` NULL and the precondition passes; line 300 then fails with a misleading message.
- Evidence: `select (null::text <> 'idle'), (false or false or null)` returns NULL for both. Case B line 132-134 does raise when the whole card is missing (`c is null`), so the suite as a whole still fails in that scenario; the silent cases are a missing `severity` key and case A on its own.
- How to reproduce or confirm: read; or evaluate the expressions above.
- Impact: small; most branches are backstopped by a later assertion.
- Confidence: confirmed by reading; a card-removal mutant was not built.
- Suggested fix: use `is distinct from` throughout, as `audit_trail_test.sql` already does.
- Live step implied: none.

### F-DBT-03-007 Retention case 5 has a text check a comment satisfies, and case 4 counts rows instead of naming the row

- Severity: info
- Aspect: tests
- Where: `supabase/tests/branch_availability_retention_test.sql:120-137,149-161`; function `public.branch_availability_sweep` (effective definition `20260923120000_branch_variant_availability.sql`)
- Effective: yes
- What is wrong: line 155 checks `position('snoozed_until is not null' in v_def)`; the effective body contains that phrase in a comment ("-- Items. `snoozed_until is not null` excludes untimed admin closures."), so removing all three code predicates leaves the check green. (Removing them is also behaviour-neutral today because `snoozed_until <= now()` is NULL for NULL, so this is a weak check, not a hidden defect.) Case 4 compares `count(*)` before and after (lines 129-136); `branch_product_availability` carries an `emit_branch_availability_event` trigger, so a sweep that reopened one item while deleting one audit row would leave the count equal. In case 4 nothing is due to reopen, so it discriminates today.
- Evidence: `grep -n "snoozed_until is not null"` on the dumped effective definition finds line 47 (comment) and lines 52, 63, 76 (code). Trigger list on `branch_product_availability`: `set_branch_product_availability_updated_at`, `normalize_branch_availability`, `emit_branch_availability_event`, `signal_availability_change`.
- How to reproduce or confirm: dump `pg_get_functiondef('public.branch_availability_sweep()'::regprocedure)` from a clone and grep.
- Impact: none today.
- Confidence: confirmed.
- Suggested fix: strip comments before the position check, or test untimed closures behaviourally; in case 4 assert the inserted row's id still exists.
- Live step implied: none.
