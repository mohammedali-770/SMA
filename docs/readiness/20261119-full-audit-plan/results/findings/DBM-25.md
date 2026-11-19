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
