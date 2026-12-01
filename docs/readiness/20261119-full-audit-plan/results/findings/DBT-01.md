# DBT-01 findings: SQL test suites (account deletion, addresses, admin monitors)

Package files, all read in full from disk at the pinned tree (blobs match
`ledger.tsv`): `account_deletion_fencing_test.sql` (1-75),
`account_deletion_lock_test.sql` (1-80),
`account_deletion_manual_review_resolution_test.sql` (1-160),
`account_deletion_resolution_note_privacy_test.sql` (1-75),
`account_deletion_test.sql` (1-123), `address_single_default_test.sql`
(1-290), `admin_lazywait_sync_monitor_test.sql` (1-256),
`admin_loyalty_stats_test.sql` (1-248). For context, not as part of this
package: `.github/sql-ci/harness.sql` (1-77), `.github/sql-ci/run.sh`
(125-200), `known-failing.txt`, `supabase/migrations/20260801120000_address_single_default.sql`
(1-112), `supabase/migrations/20260810142000_staff_mfa_aal2.sql` (1-70), and the
live template definitions of every function the suites call.

Method. Everything executed ran on the local socket Postgres in clones of
`sma_chain_template` named `audit_dbt_01_<n>`, all dropped afterwards. The
template was not modified. Nothing live was read or written.

- All eight suites were run exactly as `run.sh` runs them (`psql -v
  ON_ERROR_STOP=1 -f`): all eight exit 0. None is in `known-failing.txt`.
- Nine one-line mutants of the functions under test were built from
  `pg_get_functiondef` on the template, applied to a fresh clone each, and the
  target suite run. Results:

| Mutant | Function changed                                                       | Suite                                     | Result                     |
| ------ | ---------------------------------------------------------------------- | ----------------------------------------- | -------------------------- |
| M1     | `claim_due_account_deletions`: drop `'processing'` from status list    | `account_deletion_test`                   | survives (exit 0)          |
| M1     | same                                                                   | `account_deletion_fencing_test`           | killed, `FAIL(3)`          |
| M2     | `resolve_account_deletion_request`: audit `previous_reason` = null     | `account_deletion_manual_review_resolution_test` | survives            |
| M3     | resolver fail branch also sets `manual_review_reason = null`           | `account_deletion_resolution_note_privacy_test`  | survives            |
| M4     | resolver returns key `resolved_actn` instead of `resolved_action`      | `account_deletion_manual_review_resolution_test` | survives            |
| M5     | `has_active_account_deletion`: drop `'manual_review'`                  | `account_deletion_lock_test`              | killed (control)           |
| M6     | `admin_lazywait_sync_monitor` gate also admits branch_staff, call_center | `admin_lazywait_sync_monitor_test`      | survives                   |
| M7     | `anonymize_account_data`: remove the `order_items.note` erasure        | `account_deletion_test`                   | survives                   |
| M8     | `admin_loyalty_stats` gate also admits branch_staff, call_center       | `admin_loyalty_stats_test`                | survives                   |
| M9     | `has_active_account_deletion`: drop both `waiting_for_*` statuses      | `account_deletion_lock_test`              | survives                   |

- Every grep relied on was first checked on a known positive:
  `anonymize_account_data` matches 4 suites, `order_items` matches 9.

No critical or high findings.

### F-DBT-01-001 `account_deletion_test` case 5 cannot fail on the branch it names: a fresh request elsewhere in the same transaction satisfies its count

- Severity: low
- Aspect: tests
- Where: `supabase/tests/account_deletion_test.sql:104,106-115`; function `public.claim_due_account_deletions`
- Effective: yes
- What is wrong: case 5 claims to prove that a request stuck in `processing`
  with an expired lease is reclaimed. It asserts only
  `if v_claimed < 1 then raise exception 'FAIL(5): stale processing lease was not reclaimed'`
  (line 115). Line 104 has just created a new `otp` request for the first
  customer, with `next_attempt_at = now()`; inside one transaction `now()` is
  constant, so that request is also due and is claimed. The count is satisfied
  whether or not the stale row is reclaimed.
- Evidence: mutant M1 (status list without `'processing'`) passes this suite,
  exit 0. Direct probe on a clone with M1 applied, one fresh request plus one
  expired `processing` request: `claimed:1 stale_row_claimed:false`. The same
  mutant is killed by `account_deletion_fencing_test.sql:62` (`FAIL(3)`), where
  only one request exists, so the behaviour itself is guarded, by the other
  suite.
- How to reproduce or confirm: clone the template, apply the M1 body, run the
  suite; it passes.
- Impact: none today, since the fencing suite guards the branch. The suite's
  own claim is unearned, and it would not survive the fencing suite being
  quarantined or removed.
- Confidence: confirmed (mutant and probe).
- Suggested fix: assert that the returned set contains `v_req5.id`, not a count.
- Live step implied: none.

### F-DBT-01-002 NULL comparisons in the two resolver suites let three resolver regressions pass

- Severity: low
- Aspect: tests, truth of comments
- Where: `supabase/tests/account_deletion_manual_review_resolution_test.sql:77,83-86`; `supabase/tests/account_deletion_resolution_note_privacy_test.sql:50`; function `public.resolve_account_deletion_request`
- Effective: yes
- What is wrong: the assertions use `<>`, which yields NULL rather than true
  when the value under test is NULL, so the `raise` is skipped.
  `if v->>'resolved_action' <> 'retry'` (line 77) passes if the key is missing.
  `if v_audit.action <> 'retry' or v_audit.previous_reason <> '...' or v_audit.resolution_note <> '...'`
  (lines 83-85) passes if any one field is NULL and the others match. In the
  privacy suite, `if v_reason <> 'safe_server_reason'` (line 50) passes if the
  fail path clears the reason, although the header (lines 1-3) says the row must
  "retain only its original server-generated safe reason".
- Evidence: mutants M2 (audit `previous_reason` written as null), M3 (fail
  branch also sets `manual_review_reason = null`) and M4 (response key renamed)
  each pass their suite, exit 0. Probe with M3 applied:
  `reason_after_fail:NULL`, and `select null::text <> 'safe_server_reason'`
  returns NULL. CASE 3's row count (line 108) still catches a missing audit
  row, so only field-level regressions slip through.
- How to reproduce or confirm: apply M2, M3 or M4 to a clone and run the suite.
- Impact: the audit trail's `previous_reason`, and the customer-visible reason
  the privacy suite exists to pin, can regress unnoticed. Nulling the reason is
  not itself a leak; replacing it with the admin note would still be caught.
- Confidence: confirmed.
- Suggested fix: use `is distinct from` in every comparison, as the other
  suites in this package already do.
- Live step implied: none.

### F-DBT-01-003 The deletion-lock suite tests three of the six active statuses; dropping the two waiting statuses from the lock goes unnoticed

- Severity: low
- Aspect: tests, authorization
- Where: `supabase/tests/account_deletion_lock_test.sql:23,56-70,72-75`; functions `public.has_active_account_deletion`, `public.enforce_account_deletion_lock`
- Effective: yes
- What is wrong: `has_active_account_deletion` treats six statuses as active
  (`queued`, `waiting_for_active_order`, `waiting_for_financial_process`,
  `processing`, `retry_scheduled`, `manual_review`). The suite exercises
  `queued` (line 23), `retry_scheduled` (line 57) and `manual_review` (line
  65), and the release only on `completed` (line 74). `waiting_for_active_order`,
  `waiting_for_financial_process`, `processing` and the release on `failed` are
  not exercised. The header (lines 6-10) says the lock holds "from ANY path";
  that part is accurate (BEFORE INSERT triggers, and `register_push_device`'s
  upsert fires them), but the status coverage is partial.
- Evidence: mutant M9 (both `waiting_for_*` statuses removed) passes, exit 0.
  Control M5 (`manual_review` removed) is killed with
  `FAIL: manual_review did not keep the account locked`.
- How to reproduce or confirm: apply M9 to a clone and run the suite.
- Impact: if the lock list regressed, a customer whose deletion is waiting for
  an active order could place further orders and keep the deletion waiting.
- Confidence: confirmed.
- Suggested fix: loop the blocked-insert case over every active status, and
  add `failed` to the release case.
- Live step implied: none.

### F-DBT-01-004 No suite exercises the `order_items.note` erasure added to `anonymize_account_data` on 2026-09-14

- Severity: low
- Aspect: tests, data
- Where: `supabase/tests/account_deletion_test.sql:41-47,76-94`; function `public.anonymize_account_data` (the `update public.order_items oi set note = null` statement)
- Effective: yes
- What is wrong: the erasure function clears `order_items.note`, the per-item
  free text that "in practice often [holds] an address or a phone number"
  (function comment). `account_deletion_test` seeds an order but no order item,
  and checks only the order columns, addresses and push devices.
- Evidence: mutant M7 (the `order_items` update removed) passes, exit 0.
  `grep -l anonymize_account_data supabase/tests/*.sql | xargs grep -ln order_items`
  returns nothing; each term alone has known positives (4 and 9 files).
  `order_item_notes_test.sql` has no `anonym` or `erasure` match.
- How to reproduce or confirm: apply M7 and run `account_deletion_test`; or
  run the grep above.
- Impact: a regression in one erasure step for customer free text would ship
  green. The code is correct today.
- Confidence: confirmed for this tree's suites.
- Suggested fix: seed one `order_items` row with a note and assert it is null
  after anonymization.
- Live step implied: none.

### F-DBT-01-005 The monitor and loyalty-stats refusal matrices omit `branch_staff` and `call_center`

- Severity: low
- Aspect: tests, authorization
- Where: `supabase/tests/admin_lazywait_sync_monitor_test.sql:89-94,209-229`; `supabase/tests/admin_loyalty_stats_test.sql:114-121,167-185`; functions `public.admin_lazywait_sync_monitor`, `public.admin_loyalty_stats`
- Effective: yes
- What is wrong: `public.user_role` has five values
  (`{customer,admin,accountant,branch_staff,call_center}` on the template).
  Both suites test admin, accountant and customer only. The two roles that are
  staff-shaped but must be refused are never callers.
- Evidence: mutants M6 and M8 change each gate to
  `if not (public.is_staff() or public.current_app_role() in ('branch_staff','call_center'))`;
  both suites pass, exit 0.
- How to reproduce or confirm: apply M6 or M8 and run the suite.
- Impact: a widened gate would expose every branch's sync state, or the
  loyalty totals, to branch operators and the call centre. The monitor carries
  no customer columns, so the exposure is limited.
- Confidence: confirmed.
- Suggested fix: add a `branch_staff` and a `call_center` actor at aal2 to each
  refusal case.
- Live step implied: none.

### F-DBT-01-006 Three suite headers say they are not run in CI or were never executed

- Severity: low
- Aspect: truth of comments
- Where: `supabase/tests/account_deletion_fencing_test.sql:3-4`; `supabase/tests/account_deletion_lock_test.sql:2-4`; `supabase/tests/account_deletion_test.sql:9-11,13-18`
- Effective: no
- What is wrong: the headers say "NOT part of the Vitest/CI suite (needs a
  database)", and `account_deletion_test.sql:10-11` says "It was authored but
  not executed in the implementation environment". `.github/sql-ci/run.sh:35,189`
  runs every `supabase/tests/*.sql`, and `.github/workflows/sql-suites.yml:223`
  runs `run.sh`. `account_deletion_test.sql:13-18` lists four cases; the file
  has five (case 5 at line 106).
- Evidence: the lines quoted; all three suites pass under `run.sh`'s invocation
  on a clone.
- How to reproduce or confirm: read the lines cited.
- Impact: a reader may think the suite is unguarded and skip it, or think a
  failure would not block CI.
- Confidence: confirmed.
- Suggested fix: update the headers.
- Live step implied: none.

### F-DBT-01-007 Address suite: case 8 tests its own DROP statements, and two comments describe steps the code does not take

- Severity: low
- Aspect: tests, truth of comments
- Where: `supabase/tests/address_single_default_test.sql:218-221,260-267`
- Effective: no
- What is wrong: case 8 is headed "ROLLBACK leaves no partial schema, then
  restores the objects so any later file in the suite sees the migrated state"
  (lines 260-261). It runs three `drop ... if exists` statements written in the
  test (lines 265-267) and asserts the objects are gone. It cannot fail unless a
  DROP fails, and it restores nothing; the file's final `rollback` does that.
  The case 7 comment says "both triggers and the index come off for the seed"
  (line 219), but only `trg_addresses_single_default` is disabled (line 220);
  the landmark trigger stays on, which the fixture satisfies. The suite also runs
  only as the superuser. A probe on a clone as `authenticated` with RLS showed
  the SECURITY INVOKER trigger works under the customer's own-row policy (two
  default inserts leave one default), so this is untested rather than broken.
- Evidence: the lines quoted; probe output `defaults_as_authenticated:1`.
- How to reproduce or confirm: read lines 260-267; run the probe in the notes.
- Impact: case 8 counts as coverage of the migration's rollback block but tests
  nothing in the product.
- Confidence: confirmed.
- Suggested fix: drop case 8 or reword it as a smoke check, fix the two
  comments, and add one promotion as `authenticated`.
- Live step implied: none.

### F-DBT-01-008 Some cases test SQL statements the test writes itself, not the product code they name

- Severity: info
- Aspect: tests
- Where: `supabase/tests/account_deletion_fencing_test.sql:37-53`; `supabase/tests/admin_loyalty_stats_test.sql:72-94,212-246`
- Effective: no
- What is wrong: fencing cases 1 and 2 run hand-written
  `update ... where id = ... and lock_token = <token>` statements and assert
  their row counts. That proves Postgres WHERE semantics, not the Edge
  processor's `transition()` helper. The processor uses the same shape
  (`supabase/functions/account-delete-process/index.ts:72-75`,
  `.eq('id', id).eq('lock_token', token)`). Loyalty case 4 pages a query the
  test builds (`order by full_name, id`). Ordering by a unique key is total by
  construction, and there is no negative control showing a name-only order
  failing. The client does use the same order (`src/lib/api.ts:413-414`,
  `.order('full_name').order('id')`). Its RLS halves (customer `1:1:1`, aal1
  admin `0:0:0`) are real checks.
- Evidence: the lines quoted.
- How to reproduce or confirm: read the lines.
- Impact: none. The mirrors were checked by hand, and no test checks them.
- Confidence: confirmed.
- Suggested fix: none needed. Optionally, a client-side unit test that pins
  the two `.order` calls.
- Live step implied: none.

### F-DBT-01-009 The monitor's "nothing about the customer" check cannot cover `sync_last_error`, which carries upstream error text

- Severity: info
- Aspect: data, tests
- Where: `supabase/tests/admin_lazywait_sync_monitor_test.sql:4-10,113,136`; `supabase/functions/lazywait-sync/index.ts:617,631,670,692,709,825-828`
- Effective: unknown
- What is wrong: the suite proves that no seeded customer value appears in the
  response, but the fixture sets `sync_last_error = 'monitor fixture'` (line
  113). In production that column holds `safeErr(res.error)` or an exception
  message, and `safeErr` only masks `Bearer` tokens and truncates to 500
  characters. Whether the POS echoes a phone number or name in an error body
  is not known from this tree.
- Evidence: the lines quoted.
- How to reproduce or confirm: unknown without a sample of real Lazywait error
  bodies. A read-only aggregate in Production (for example, a count of
  `sync_last_error` matching a phone pattern) would settle it, and needs owner
  approval under §7.2.
- Impact: if the POS echoes customer fields, the monitor's no-PII claim is
  weaker than its header states. It is staff-only (aal2).
- Confidence: suspected; settled by the live aggregate above.
- Suggested fix: none until measured.
- Live step implied: a read-only Production aggregate, owner-approved.
