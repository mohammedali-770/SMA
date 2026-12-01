# DBM-25 second read: findings

Second, independent read of package DBM-25 (four migrations, 1,642 lines, every line read). One accident to record against the independence rule: I ran a directory listing of the top level of `results/` (folder names only: coverage, findings, notes and so on) while checking the verifier's file names. I opened no file in it and saw no first-reader finding. Execution evidence comes from a clone of the chain template database (dropped afterwards). The "current tree" is the default-branch tip at 50a2241: all four files are byte-identical there, and no later migration redefines any function or table in this package.

### F-DBM-25-S001 The platform rollup is dropped when a driver has any critical condition, even one that does not express the driver's state

- Severity: medium
- Aspect: correctness, failure visibility, truth of comments, tests
- Where: supabase/migrations/20260914120000_platform_rollup_suppression.sql:158-172 (public.operations_alerts_apply_rollup_correlation); header claim at lines 74-76 and 5-17
- Effective: yes
- What is wrong: The helper treats a driver as "explained" when ANY condition with severity critical and the driver's subsystem exists. It never checks that the condition expresses the state that makes the subsystem a driver. For order_integrity the arm in operations_alerts_derive_pre_stranded emits order_integrity:incidents at critical whenever open_critical_count is above 0, whatever the card state is. The card state is configuration_error when the watchdog's latest decisive run failed, and failing when the watchdog cron is inactive or has not succeeded for 6 minutes (order_integrity_health_summary). So a failed or stopped watchdog together with one older open critical incident drops the platform alert, and the only trace left is the word state inside that incident alert's evidence. This is the same class as the review finding the file records as #354 P1 (an alert about a different thing explaining this one), one level down: the test is on subsystem plus severity, not on subsystem plus state. Before this migration both alerts opened.
- Evidence: Quoted: `where c ->> 'severity' = 'critical' and c ->> 'subsystem' = any(v_drivers)` (lines 158-162) then `if v_drivers <@ v_explained then ... where c ->> 'fingerprint' <> 'platform:health'` (164-171). Quoted from the effective _pre_stranded: `if v_crit_ct > 0 or v_warn_ct > 0 then ... 'severity', case when v_crit_ct > 0 then 'critical' else 'warning' end` and the `elsif v_state in ('failing','configuration_error',...)` health branch that is only reached when both counts are 0. Ran on the clone: operations_alerts_derive(snapshot with overall_state configuration_error, one system order_integrity in state configuration_error with open_critical_count 1 and stranded_order_count 0, settings {}) returned exactly one condition, order_integrity:incidents at critical, and no platform:health. Contrast: the same snapshot with open_critical_count 0 and open_warning_count 1 keeps the rollup (warning does not explain). The paired suite supabase/tests/platform_rollup_suppression_test.sql has no case with order_integrity in configuration_error or failing alongside open_critical_count above 0 (cases at lines 107-112, 157-171 and 204-219 cover other shapes).
- How to reproduce or confirm: Clone sma_chain_template, then run `select public.operations_alerts_derive(jsonb_build_object('overall_state','configuration_error','systems',jsonb_build_array(jsonb_build_object('id','order_integrity','state','configuration_error','details',jsonb_build_object('open_critical_count',1,'open_warning_count',0,'stranded_order_count',0)))),'{}'::jsonb);` and check that no element has fingerprint platform:health. To confirm the real-state reachability, read order_integrity_health_summary: v_dec_status = 'failed' gives configuration_error regardless of open incidents.
- Impact: The operations team loses the only distinct alert saying the order-integrity watchdog itself is misconfigured or stopped, in exactly the situation where new stranded orders would go undetected, while an old critical incident keeps the card looking "already reported". Needs a watchdog fault coinciding with an open critical incident, so uncommon but realistic; no money or data effect.
- Confidence: confirmed for the mechanism (executed on the clone); the real-world co-occurrence is likely rather than observed (no live read made).
- Suggested fix: Decide "explained" by a condition that carries the driver's state (for example compare the condition's evidence state, or emit a state-keyed fingerprint), or exclude order_integrity:incidents from the explaining set, and add a suite case for order_integrity configuration_error with open critical incidents.
- Live step implied: A new migration to apply on owner approval (function body only, signature unchanged, no deploy).
- Fixed since the pinned commit: no. Current tree supabase/migrations/20260914120000_platform_rollup_suppression.sql:158-172 is identical, and order_integrity_health_summary and operations_alerts_derive_pre_stranded are not redefined by any later migration.

### F-DBM-25-S002 Accepting a delivery request can shorten a closure the call centre already set

- Severity: medium
- Aspect: correctness, concurrency, state machine
- Where: supabase/migrations/20260916120000_branch_delivery_requests.sql:327-331 (public.resolve_branch_delivery_request); the only "already closed" guard is at 164-169 (public.request_branch_delivery_pause)
- Effective: yes
- What is wrong: Filing refuses when delivery is already closed, but accepting does not re-check. resolve calls set_branch_delivery_pause(branch, v_minutes, ...), and that function unconditionally sets delivery_closed_until to now() plus the minutes. If the call centre (or an admin) closed the branch for longer after the request was filed, accepting the pending request overwrites the longer closure with the shorter requested one. Requests live for 60 minutes, which is the window.
- Evidence: Quoted: `v_minutes := coalesce(p_minutes, v_req.requested_minutes); v_paused := public.set_branch_delivery_pause(v_req.branch_id, v_minutes, ...)` with no read of branches. Quoted from the effective set_branch_delivery_pause: `update public.branches set delivery_temporarily_closed = true, delivery_closed_until = v_until`. Ran on the clone as roles: branch operator filed a 30 minute request; call centre then paused the same branch for 480 minutes (remaining 08:00:00); call centre accepted the request; remaining became 00:30:00 and delivery_closed_until moved back 7.5 hours. The paired suite's CASE 12 (filing refused when closed) is the only coverage of the closed state; none covers accept-while-closed.
- How to reproduce or confirm: Local clone; as branch_staff call request_branch_delivery_pause(branch, 30, 'no_driver', null); as call_center call set_branch_delivery_pause(branch, 480, 'weather', null), then resolve_branch_delivery_request(id, true); select delivery_closed_until from branches.
- Impact: Delivery reopens hours early at a branch that staff had deliberately closed (no driver, weather), so customers can place delivery orders nobody can serve. Needs a request pending while someone else closes the branch, which is the normal "call centre was on another line" case the feature exists for.
- Confidence: confirmed (executed on the clone).
- Suggested fix: In resolve, when the branch is already closed, either refuse with a clear message and retire the request, or keep the later of the two reopen times. State the rule in the RPC comment and add a suite case.
- Live step implied: A new migration (function body, same signature, no deploy) on owner approval.
- Fixed since the pinned commit: no. Current tree file is identical (lines 327-331); set_branch_delivery_pause is not redefined by any later migration.

### F-DBM-25-S003 Reveal audit rows are deleted with their entry, and credential writes leave no audit at all

- Severity: medium
- Aspect: data, truth of comments, authorization (audit integrity)
- Where: supabase/migrations/20260917120000_branch_reference_entries.sql:81 (branch_reference_reveals.entry_id on delete cascade), 299 and 304 (admin_delete_branch_reference), 244-266 (admin_upsert_branch_reference); header claim at lines 8-11 and 86-88
- Effective: yes
- What is wrong: The audit table that answers "who looked at that credential" holds `entry_id uuid not null references branch_reference_entries(id) on delete cascade`, and admin_delete_branch_reference deletes the entry. Deleting an entry therefore deletes every reveal row for it. The file also forces "delete and recreate" as the only way to change an entry's kind (lines 229-234), and delete-and-recreate is also the natural way to rotate a credential after an incident, which is the moment the history matters. Separately, creating, rotating and deleting a credential are not recorded anywhere: no trigger exists on either table, and the tables are not append-only (the later audit-trail migration attaches its append-only triggers only to its own two tables).
- Evidence: Quoted line 81 and `delete from public.branch_reference_entries where id = p_entry_id;` (299). Ran on the clone: admin created a secret entry, the branch operator revealed it (reveals_before 1), admin called admin_delete_branch_reference, and the count of branch_reference_reveals rows fell to 0. information_schema.triggers on branch_reference_entries, branch_reference_reveals and branch_delivery_requests returns no rows. The paired suite CASE 13 deletes an entry and checks only the Vault row; no case asserts reveal history survives. The file's own header says the audit is the answer to "an incident asks" (lines 87-88) and that "every reveal is AUDITED" (line 11). That holds only for the RPC path: by the header's own statement service_role also reads vault.decrypted_secrets, and service_role has DELETE on the audit table (checked in the clone's grants); the local Vault stub cannot show how real Vault behaves, so that part is unknown here.
- How to reproduce or confirm: Local clone: as admin call admin_upsert_branch_reference(branch,'secret',...); as that branch's operator call branch_reference_reveal(id); as admin call admin_delete_branch_reference(id); select count(*) from branch_reference_reveals.
- Impact: A credential rotation or a removal by a compromised or careless admin session erases who revealed the old credential, which defeats the stated purpose of the audit. Medium rather than high because only an admin (AAL2) can delete and the credentials are cashier-level.
- Confidence: confirmed for the cascade (executed); the service_role read path is as described by the file and not verified against real Vault.
- Suggested fix: Make the audit independent of the entry (copy branch and a non-secret label or the entry id without a cascading FK, or soft-delete entries), make the reveal table append-only like the later audit tables, and record create, rotate and delete actions.
- Live step implied: A new migration on owner approval; no deploy.
- Fixed since the pinned commit: no. Current tree file is identical and no later migration touches these tables except FK set-null and index changes on the actor columns.

### F-DBM-25-S004 admin_upsert_branch_reference ignores and misreports the branch on update

- Severity: low
- Aspect: correctness, inputs
- Where: supabase/migrations/20260917120000_branch_reference_entries.sql:220-235, 250-254, 266-271, 275 (public.admin_upsert_branch_reference)
- Effective: yes
- What is wrong: When p_entry_id is given, p_branch_id is validated only for existence. The function never checks that the entry belongs to p_branch_id, the UPDATE statements do not touch branch_id, and the return value is `jsonb_build_object('id', v_id, 'branch_id', p_branch_id, ...)`, so the caller is told the entry sits on the branch they named.
- Evidence: Ran on the clone: a link entry was created on branch A; calling the function with that entry id and branch B returned branch_id equal to B; the stored row stayed on A.
- How to reproduce or confirm: Local clone, as admin, create an entry on branch A, then call admin_upsert_branch_reference(B, 'link', ..., entry_id).
- Impact: Admin-only, no data crosses branches, but a console that trusts the returned branch would refresh the wrong list and an admin could believe a credential was moved.
- Confidence: confirmed.
- Suggested fix: Reject a mismatch with 22023, or return v_exist.branch_id.
- Live step implied: A new migration on owner approval.
- Fixed since the pinned commit: no. Current tree file is identical (same lines).

### F-DBM-25-S005 No rate limit or retention on delivery requests

- Severity: low
- Aspect: concurrency, failure, data
- Where: supabase/migrations/20260916120000_branch_delivery_requests.sql:117-199 and 204-240; table at 41-66
- Effective: yes
- What is wrong: The one-open-request index limits concurrency to one pending row, but a branch operator can file, cancel and file again without limit. Every call inserts or updates a row and calls emit_ops_change_event, which wakes every subscribed call-centre console. Nothing prunes branch_delivery_requests (no later migration references it for retention).
- Evidence: Ran on the clone: 50 file-then-cancel cycles by one branch operator succeeded and left 50 request rows and 100 delivery_request signal rows. Quoted the partial index `where status = 'pending'` (71-73), the only structural limit.
- How to reproduce or confirm: Local clone, as a branch_staff user, loop request_branch_delivery_pause then cancel_branch_delivery_request.
- Impact: A faulty client loop or a malicious cashier session can flood the call-centre queue with notifications and grow the table. Low volume population (staff only) and no money effect.
- Confidence: confirmed.
- Suggested fix: A per-branch cooldown after a cancel, and a retention rule in the existing operational prune job.
- Live step implied: A new migration on owner approval.
- Fixed since the pinned commit: no. Current tree file is identical and no later migration adds a limit or pruning for this table.

### F-DBM-25-S006 cancel and reveal read, and cancel locks, a row before checking the caller

- Severity: info
- Aspect: authorization, inputs
- Where: supabase/migrations/20260916120000_branch_delivery_requests.sql:218-228 (cancel_branch_delivery_request); supabase/migrations/20260917120000_branch_reference_entries.sql:143-152 (branch_reference_reveal)
- Effective: yes
- What is wrong: Both definer functions are executable by every authenticated user, including customers, and look the row up before the gate. cancel takes `for update` on the row first. A caller who is not entitled gets P0002 for a missing id and 42501 for an existing one, so ids can be tested for existence, and a cancel call briefly holds a row lock on another branch's request.
- Evidence: Quoted `select branch_id, status into v_branch, v_status from public.branch_delivery_requests where id = p_request_id for update;` followed by the `if not (public.is_admin() or public.is_branch_operator(v_branch))` check; and `select * into v_entry ... if v_entry.id is null then raise ... P0002` before the gate at 150. Ids are random uuids, so I did not exploit it.
- How to reproduce or confirm: Read the two bodies; call each as a customer with a random id and with a real id and compare the SQLSTATE.
- Impact: Negligible: ids are not guessable and the lock lasts one statement. Recorded because the lens asks whether the gate runs before any read or write.
- Confidence: confirmed (by reading); effect not exercised.
- Suggested fix: Evaluate the role check first where possible, or return the same error for both cases.
- Live step implied: None needed for the risk; a migration if ever changed.
- Fixed since the pinned commit: no. Current tree files are identical.

### F-DBM-25-S007 The digest header says both new phrasings are lifted from shipping console copy; the English one is not

- Severity: info
- Aspect: truth of comments
- Where: supabase/migrations/20260915120000_digest_external_delivery_line.sql:21-24 (header), 277-279 (English footer); src/components/admin/OperationsAlertsPanel.tsx:256-257
- Effective: yes
- What is wrong: The header says both replacement phrasings come from `OperationsAlertsPanel.tsx:256-257` and that no engineering-drafted copy is introduced. The Arabic pair matches the panel. The English pair does not: the panel says "External delivery ON (email)" and "External delivery disabled"; the digest says "External delivery is enabled (email)." and "External delivery is disabled." The path also omits its directory (the file is under src/components/admin/).
- Evidence: Quoted panel lines 256-257 (`'External delivery ON (email)'`, `'External delivery disabled'`) against digest lines 278-279. I also diffed digest lines 40-310 against the earlier definition (20260723090000 lines 1889-2141): exactly the four substitutions the header names, and nothing else.
- How to reproduce or confirm: grep the two strings in the two files.
- Impact: None on behaviour. English copy was drafted rather than reused, contrary to what the header states.
- Confidence: confirmed.
- Suggested fix: Correct the header wording in the next edit of the file or leave as history.
- Live step implied: None.
- Fixed since the pinned commit: no. Current tree file is identical.

### F-DBM-25-S008 The two new-table migrations cannot be re-applied once the tables hold rows

- Severity: info
- Aspect: migration as a file (idempotency)
- Where: supabase/migrations/20260916120000_branch_delivery_requests.sql:445-448; supabase/migrations/20260917120000_branch_reference_entries.sql:331-332
- Effective: yes
- What is wrong: Every statement is written to be re-runnable (`if not exists`, `drop policy if exists`, `create or replace`), but each closing verification block asserts the table is empty, so a replay after the first real row raises and rolls the whole file back.
- Evidence: Ran on the clone: with one request row present, re-running the file ended with `ERROR: the request table must be created empty, found 1 rows`.
- How to reproduce or confirm: Insert one row, then run the migration file again in a transaction.
- Impact: Only matters for a replay or repair on a database with data. Apply-once is the documented workflow.
- Confidence: confirmed.
- Suggested fix: Assert emptiness only when the table was created by this run.
- Live step implied: None.
- Fixed since the pinned commit: no. Current tree files are identical.

## What was checked and found sound

- ACLs on the rollup helper, the wrapper and the digest builder: service_role only, no anon or authenticated (read from pg_proc.proacl on the clone). Every definer function pins `search_path = public`. The three request RPCs and three reference RPCs are revoked from public and anon and granted to authenticated, with the gate as the first or near-first statement.
- RLS is on for all three new tables, SELECT only for authenticated, no write policy, and the revoke covers TRUNCATE, TRIGGER and REFERENCES; policies use is_staff() (admin or accountant at AAL2), is_call_center(), is_branch_operator(branch), and is_admin() for the audit table.
- The ops_change_events kind check was widened under its real name (the clone shows a single constraint admitting delivery_request), and emit_ops_change_event has no kind allowlist of its own.
- The five wrapper returns in operations_alerts_derive are all routed through the correlation (the migration's own count of 5 matches the body); drivers are matched on exact state and the helper fails towards keeping the rollup on null, non-array or unknown input (seven synthetic cases run, including a muted configuration_error driver beside a failing order_flow).
- Staff-actor foreign keys are SET NULL and indexed by later migrations (20261002120000, 20261017120000), so the NOT NULL requested_by foreign key does not block staff account removal at the pinned commit.
- link values are not scheme-checked in the database, but the console's BranchReferenceCard uses safeHref, so no finding is raised.
- No money path, no data write, no net.http call and no cron in any of the four files. Fingerprints recorded in the documents for these files were not recomputed here beyond the blob ids in the ledger.

## Could not verify

- Real Supabase Vault behaviour (decryption, who can read vault.decrypted_secrets, whether the function owner can delete from vault.secrets): the local chain uses a plaintext stub.
- Production state of any object: nothing live was read, by rule.
