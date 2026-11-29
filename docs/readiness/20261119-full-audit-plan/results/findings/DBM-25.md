# DBM-25 findings

Package: `supabase/migrations/20260914120000_platform_rollup_suppression.sql`
(1-388), `20260915120000_digest_external_delivery_line.sql` (1-423),
`20260916120000_branch_delivery_requests.sql` (1-452) and
`20260917120000_branch_reference_entries.sql` (1-379), each read in full.
Execution was done on a clone of `sma_chain_template` (`audit_dbm_25_1`), every
probe inside a transaction that was rolled back, and the clone was dropped
afterwards. Scratch scripts were kept outside the repository.

No critical or high finding. None of the four files touches the money path, so
the §5.2 worked orders do not apply (recorded in
`results/notes/schema-state/DBM-25.md`). Every sha256 and `md5(prosrc)` that
`docs/MIGRATIONS.md` rows 88-91 record for these files reproduces on the pinned
tree and the chain.

### F-DBM-25-001 Accepting a branch delivery request overwrites an existing closure, turning an untimed pause into a timed one or shortening a longer one

- Severity: medium
- Aspect: correctness, state machines, failure
- Where: supabase/migrations/20260916120000_branch_delivery_requests.sql:316-337 (`public.resolve_branch_delivery_request`, accept path); the write it reaches, supabase/migrations/20260820120500_branch_delivery_rpcs.sql:64-69 (`public.set_branch_delivery_pause`); the resume rule in the effective `public.branch_availability_sweep` (supabase/migrations/20260923120000_branch_variant_availability.sql, body lines 77-83 on the chain)
- Effective: yes (all three are the only or the last definitions on the local chain)
- What is wrong: filing refuses a request while delivery is already closed (20260916:164-169, "Delivery is already closed at this branch"), but resolving does not look at the branch again. Between filing and answering, an administrator may close delivery with the untimed toggle (`delivery_closed_until` null, which the sweeper treats as "never auto-resume") or the call centre may close it for longer. Accepting then calls `set_branch_delivery_pause`, which sets `delivery_closed_until = now() + p_minutes` unconditionally. The untimed closure becomes a timed one, and a 24-hour closure becomes whatever the branch asked for. The sweeper then reopens delivery when the shorter timer runs out.
- Evidence: on the clone, branch 001 open; the branch operator filed 30 minutes (`pending`); the branch was then set `delivery_temporarily_closed = true, delivery_closed_until = null`; the call centre accepted. Before: `t |` (null until). After: `t | now_timed t | mins_left 30`. Second run: the call centre closed the branch for 1440 minutes with `set_branch_delivery_pause`, then accepted an earlier 30-minute request: `mins_left 30`. The sweeper body on the chain reads "a null delivery_closed_until is the admin's untimed pause" and resumes only `delivery_closed_until is not null and delivery_closed_until <= now()`. `supabase/tests/branch_delivery_requests_test.sql` has no case that closes the branch between filing and accepting (its CASE 12 covers filing only).
- How to reproduce or confirm: clone `sma_chain_template`; impersonate through `request.jwt.claim.sub` as in `branch_delivery_requests_test.sql`; file as a branch operator, close the branch untimed, accept as the call centre, read `branches.delivery_closed_until`.
- Impact: delivery reopens automatically, up to 1440 minutes earlier than the person who closed it intended, or at all when they meant "until I reopen it". Customers can then place delivery orders at a branch that was closed for a reason (no driver, incident). Needs a pending request to exist while someone closes delivery by another path, which is plausible when the branch also phones the call centre. Workaround: close again after accepting.
- Confidence: confirmed on the local chain. Whether the console warns the call centre that delivery is already closed when it shows the request is unknown (the console code was not read in this package).
- Suggested fix: on accept, re-read the branch under lock; if delivery is already closed, retire the request (for example as accepted with no pause applied, or a distinct status) and never shorten or time an existing closure.
- Live step implied: a migration apply, with owner approval.

### F-DBM-25-002 Deleting a reference entry, or its branch, erases the audit trail of who revealed that credential

- Severity: medium
- Aspect: data, authorization (audit), truth of comments
- Where: supabase/migrations/20260917120000_branch_reference_entries.sql:81-82 (`branch_reference_reveals.entry_id ... on delete cascade`, `branch_id ... on delete cascade`), 299 (`delete from public.branch_reference_entries` in `public.admin_delete_branch_reference`); claims at 87-88 and 168-169
- Effective: yes (the foreign keys on `entry_id` and `branch_id` were not changed later; `20261002120000_staff_actor_fk_set_null.sql` altered only `revealed_by`; measured `confdeltype = c` for both on the chain)
- What is wrong: the table comment says the reveal log "answers 'who looked at that credential, and when', which is the question an incident asks". The natural response to a leaked branch credential is to delete or replace the entry, and deleting it cascades and removes every reveal row for it. There is no other copy: `admin_delete_branch_reference` writes no audit record of its own.
- Evidence: on the clone, as admin, created a secret entry; as the branch operator revealed it twice (`audited true` each); `select count(*) from branch_reference_reveals where entry_id = <id>` returned 2; as admin called `admin_delete_branch_reference`; the count for the branch then returned 0. Catalog: `branch_reference_reveals_entry_id_fkey | c`, `branch_reference_reveals_branch_id_fkey | c`.
- How to reproduce or confirm: as above on a chain clone (the harness Vault stub is enough), inside a rolled-back transaction.
- Impact: after an incident, an administrator who removes the compromised credential destroys the evidence of which branch accounts viewed it. The same happens if a branch row is deleted. Requires an admin delete, which is the expected step during rotation.
- Confidence: confirmed on the local chain. No user trigger exists on `branch_reference_entries`, `branch_reference_reveals` or `branch_delivery_requests` on the full chain (`select tgname from pg_trigger where not tgisinternal and tgrelid in (...)` returned no rows), so nothing else records the delete.
- Suggested fix: keep reveal rows when an entry is deleted (`on delete set null` with the entry id copied into a plain column, or soft-delete entries), and record the delete itself.
- Live step implied: a migration apply, with owner approval.

### F-DBM-25-003 Two self-verification checks cannot fail on the change they are meant to catch

- Severity: low
- Aspect: tests, the migration as a file
- Where: supabase/migrations/20260916120000_branch_delivery_requests.sql:425-431 (do block, check (e)); supabase/migrations/20260917120000_branch_reference_entries.sql:360-362 (do block, check (e))
- Effective: no (the blocks ran once at apply)
- What is wrong: (1) check (e) in 20260916 asserts the widened constraint still admits `delivery` with `pg_get_constraintdef(oid) like '%delivery%'`, which the new value `delivery_request` satisfies by itself, so dropping `'delivery'` from the list passes. (2) check (e) in 20260917 refuses a notice with `v_src like '%raise notice%'`; `LIKE` is case-sensitive, so a body containing `RAISE NOTICE '%', v_value;` passes. The function's own comment at line 173 is written as "RAISE NOTICE", which is why the check does not trip on it.
- Evidence: `select 'CHECK ((kind = ANY (ARRAY[''availability''::text, ''area''::text, ''delivery_request''::text])))' like '%delivery%'` returned `t`; `select '  RAISE NOTICE ''%'', v_value;' like '%raise notice%'` returned `f` (both on the clone).
- How to reproduce or confirm: run the two expressions above.
- Impact: small. The paired suites cover the first case (`branch_delivery_requests_test.sql` checks the existing kinds still insert) only indirectly; nothing else checks for a notice in the reveal path.
- Confidence: confirmed.
- Suggested fix: match quoted literals (`'%''delivery''%'`) and use `ilike` or `~*` for keyword checks.
- Live step implied: none.

### F-DBM-25-004 File headers misstate the Vault call shapes and point at moved manual lines

- Severity: low
- Aspect: truth of comments
- Where: supabase/migrations/20260917120000_branch_reference_entries.sql:28-30 against 240-241 and 249; supabase/migrations/20260916120000_branch_delivery_requests.sql:10
- Effective: no (file comments, not stored in any body)
- What is wrong: 20260917:28-30 says "The calls below pass THREE arguments. The harness stub takes three; real Vault takes four". Only `vault.create_secret` (240-241) passes three. `vault.update_secret` (249) passes two; the harness stub takes four (`.github/sql-ci/bootstrap.sql:517-521`), and CLAUDE.md §8 records that the live function takes five, four defaulted. 20260916:10 cites `docs/STAFF_MANUAL.md` "§133-138" for the phone-the-call-centre remedy; at the pinned commit those lines are about per-size closing, and the delivery text is at 164-165.
- Evidence: the quoted lines; `pg_get_function_arguments` on the chain: `update_secret | secret_id uuid, new_secret text DEFAULT NULL::text, new_name text DEFAULT NULL::text, new_description text DEFAULT NULL::text`; `sed -n 128,140p docs/STAFF_MANUAL.md`.
- How to reproduce or confirm: read the lines.
- Impact: a maintainer could reason about the Vault binding from the header and get it wrong. The calls bind correctly in both places.
- Confidence: confirmed for the file and the harness; the five-argument live signature is taken from CLAUDE.md and was not read live.
- Suggested fix: correct the headers in the next change to these files.
- Live step implied: none.

### F-DBM-25-005 admin_upsert_branch_reference ignores the branch id on update and echoes the caller's value

- Severity: info
- Aspect: correctness, inputs
- Where: supabase/migrations/20260917120000_branch_reference_entries.sql:224-235, 249-254, 266-271, 275 (`public.admin_upsert_branch_reference`)
- Effective: yes (only definition)
- What is wrong: with `p_entry_id` set, the function checks that `p_branch_id` exists but not that it is the entry's branch. The row keeps its branch, and the return value reports `p_branch_id`.
- Evidence: on the clone, updating an entry of branch 001 with another branch's id returned `returned_real_branch f` while the stored `branch_id` stayed branch 001.
- How to reproduce or confirm: as above.
- Impact: admin-only; a client that trusts the returned branch id could file the entry under the wrong branch in its cache. No data moves.
- Confidence: confirmed.
- Suggested fix: refuse a mismatched branch id, or return the stored one.
- Live step implied: none beyond the next change to this function.

### F-DBM-25-006 The rollup correlation silently drops any condition without a fingerprint when it suppresses

- Severity: info
- Aspect: correctness, failure
- Where: supabase/migrations/20260914120000_platform_rollup_suppression.sql:167-171 (`public.operations_alerts_apply_rollup_correlation`)
- Effective: yes (only definition; called by the effective `operations_alerts_derive`)
- What is wrong: the suppress path keeps rows `where c ->> 'fingerprint' <> 'platform:health'`. For a condition with no fingerprint the comparison is NULL, so the row is dropped, not kept. The same pattern already exists in the wrapper at 270-273.
- Evidence: on the clone, `apply_rollup_correlation` with conditions `platform:health`, `order_flow:health` (critical) and one object with no fingerprint returned only `order_flow:health`.
- How to reproduce or confirm: call the function as above.
- Impact: none today: every producer in the effective `_pre_stranded` and wrapper sets a fingerprint. A future producer that omits one would lose its alert only when the rollup is suppressed.
- Confidence: confirmed (behaviour); reachability judged from the effective bodies on the chain.
- Suggested fix: use `is distinct from`.
- Live step implied: none.

## Reconciliation

Reconciled by re-reading the code in the pinned tree and re-running every probe on a fresh clone of `sma_chain_template` (`audit_dbm_25_r1`, every write inside a rolled-back transaction, clone dropped afterwards). Current tip check: all four migrations are byte-identical at `auditcur3` (`cmp` on each), and no migration after `20260917120000` redefines any function or table in this package. The seven migrations that exist only in the current tree (`20261019120000` to `20261124130000`) do not mention these objects. Every finding below is therefore Effective: yes or no exactly as its author said, and "Fixed since the pinned commit: no" for all of them.

| id            | made by | outcome                    | one-line evidence                                                                                                                                                                                                                                                                  |
| ------------- | ------- | -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F-DBM-25-001  | both    | confirmed                  | Same defect as S002. Re-run: a 30-minute request accepted after an untimed closure left `delivery_closed_until` null to `00:30:00`; accepted after a 480-minute closure, `08:00:00` became `00:30:00`. `resolve` (20260916:327-331) never reads `branches`; `set_branch_delivery_pause` (20260820120500:64-69) overwrites. |
| F-DBM-25-002  | both    | confirmed                  | Same defect as S003. Re-run: 2 reveal rows before `admin_delete_branch_reference`, 0 after; `confdeltype` is `c` on `entry_id` and `branch_id` (`branch_reference_reveals`, 20260917:81-82).                                                                                       |
| F-DBM-25-003  | first   | confirmed                  | `'...delivery_request...' like '%delivery%'` returns `t` (20260916:425-431); `'RAISE NOTICE' like '%raise notice%'` returns `f` while the lowercase form returns `t` (20260917:360-362). Both checks cannot fail on the change they guard.                                          |
| F-DBM-25-004  | first   | confirmed                  | 20260917:28 says "THREE arguments"; `vault.update_secret(v_exist.secret_id, v_value)` at 249 passes two, `create_secret` at 240 passes three. `docs/STAFF_MANUAL.md` 128-140 is per-size closing; the delivery text is at 164-165.                                                  |
| F-DBM-25-005  | both    | upgraded (info to low)     | Same defect as S004. Re-run: update with another branch's id returned that other id while the stored `branch_id` stayed on the entry's branch. A wrong value in an admin API's return is a small correctness defect, so I rate it low, as the second reader did.                       |
| F-DBM-25-006  | first   | confirmed                  | Re-run: with `platform:health` suppressed, a condition with no fingerprint is dropped (`<>` on NULL, 20260914:170); kept when not suppressed. Unreachable today: the effective bodies have 19 of 19 and 1 of 1 `'subsystem'` literals matched by `'fingerprint'` literals.         |
| F-DBM-25-S001 | second  | downgraded (medium to low) | Mechanism confirmed: `operations_alerts_derive(...)` with `order_integrity` in `configuration_error` and `open_critical_count` 1 returned only `order_integrity:incidents`, no `platform:health`. But `order_integrity_health_summary` also yields `failing` whenever `v_open_crit > 0`, so in the common case suppression is right; only the `configuration_error` case (latest decisive run failed) loses its sole signal, and an open critical incident alert is already up. |
| F-DBM-25-S002 | second  | confirmed                  | Same defect as 001; the second reader found the longer-closure case, the first also found the untimed case.                                                                                                                                                                         |
| F-DBM-25-S003 | second  | confirmed, with a caveat   | Cascade reproduced (above) and zero user triggers on the three tables, so create or delete leave no record. `service_role` holds DELETE on the audit table. Caveat: rotating a secret does not need delete and recreate, since `admin_upsert_branch_reference` updates in place with `vault.update_secret` (20260917:249); only removal and a kind change destroy rows. |
| F-DBM-25-S004 | second  | confirmed                  | Same defect as 005 (upsert returns `p_branch_id`, 20260917:275, the row keeps its branch).                                                                                                                                                                                          |
| F-DBM-25-S005 | second  | confirmed                  | Re-run: 50 file-then-cancel cycles by one branch operator succeeded, left 50 request rows and 100 `delivery_request` signal rows. No migration in either tree prunes the table (a search for the table name finds the FK migration, so the search works).                           |
| F-DBM-25-S006 | second  | confirmed                  | `cancel` selects the row `for update` before its `is_admin() or is_branch_operator(...)` check (20260916:218-228); `branch_reference_reveal` reads the entry before its gate (20260917:143-152). Info as rated.                                                                    |
| F-DBM-25-S007 | second  | refuted                    | The header (20260915:21-24) scopes its claim to Arabic ("introduces no engineering-drafted Arabic"). The Arabic strings at 220-221 match `OperationsAlertsPanel.tsx:256-257` (modulo the final full stop). The English footer differs from the panel, but the header never says otherwise. |
| F-DBM-25-S008 | second  | confirmed                  | Closing blocks raise `the request table must be created empty, found % rows` (20260916:445-448) and `entries table must start empty` (20260917:331-332). Info as rated; apply-once is the documented workflow.                                                                  |

Both-read findings agree on effect. The only severity disagreement is 005 (info) against S004 (low), settled at low above. Nothing in the first read was refuted, so no "Refuted at reconciliation" lines appear above this section.

Findings the second read has and the first lacks, and that stand under their S ids: F-DBM-25-S001 (at low, not medium), F-DBM-25-S005 (low), F-DBM-25-S006 (info), F-DBM-25-S008 (info). F-DBM-25-S003 also stands for a second point the first read did not make: credential create, rotate and delete leave no audit row. F-DBM-25-S007 does not stand. Findings the first read has and the second lacks: F-DBM-25-003, F-DBM-25-004 and F-DBM-25-006, all confirmed.

What the disagreements say about the package: the two readers found the same two real defects, both medium and both in the new request and reference tables (an accepted request overwriting an existing closure, and a delete that erases the reveal audit), and neither reader found a critical or high issue, which matches the money path being untouched. The differences are about edges rather than substance. The first read spent effort on the files' own self-checks and headers (003, 004), the second on a state-correlation flaw in the rollup helper (S001), on abuse limits (S005) and on replay (S008). Neither lens alone would have produced the full list, so the pairing earned its cost here. Neither read could verify real Vault behaviour (decryption, who can read `vault.decrypted_secrets`), because the local chain uses a plaintext stub, and I could not either; that remains unknown.
