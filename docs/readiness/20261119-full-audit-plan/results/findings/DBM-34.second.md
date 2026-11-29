# DBM-34 second read: findings

Second, independent read of package DBM-34 (the audit trail, loyalty stats,
Lazywait sync monitor, push device counts and the push_devices admin policy
drop). Every line of the five files was read against PLAN 5.1 and 5.2, and the
effective state was executed on a clone of the local chain template
(`audit_dbm_34_s1`, dropped afterwards). No critical or high finding. The five
files are well built: every allowlisted column in the audit triggers exists, the
gates run before any read, grants hold for `anon`, the paired suites cover the
main outcomes, and the five recorded sha256 prefixes match the files.

Independence: the first reader's output was not opened. While starting I ran
`ls` on `results/`, `results/coverage` and `results/findings` (first three
entries each, other packages' names only); no first-reader content was seen.

Current tree: `auditcur3` (50a2241). All five files are byte-identical there
(`cmp`), and no later migration touches the audit tables, the triggers or the
policy (`grep` over 169 files), so every "Effective: yes" below also holds at
the current tip.

### F-DBM-34-S001 Append-only audit tables are bypassable by replica mode and by the owner, against a header that says "every role, owner included"

- Severity: low
- Aspect: X01 access control; X06 audit integrity; truth of comments
- Where: supabase/migrations/20261007120000_audit_trail.sql:100-103 (claim), :407-423 (append_only_rows, append_only_truncate), :558-565 (check 8 requires `tgenabled = 'O'`); objects `order_status_audit`, `admin_action_audit`, `audit_rows_are_append_only`
- Effective: yes
- What is wrong: The header says both audit tables refuse UPDATE, DELETE and TRUNCATE "from every role, service_role and the owner included". The guards are ordinary triggers created enabled-on-origin (`tgenabled = 'O'`), and check 8 insists on exactly that. An ordinary trigger does not fire when `session_replication_role = replica`, and the owner can `ALTER TABLE ... DISABLE TRIGGER` or drop them. The same applies to `audit_order_status_change` on `orders` and to the five `audit_admin_action` triggers: a session in replica mode changes orders and menu rows with no audit row.
- Evidence: `20261007120000_audit_trail.sql:100-101` "APPEND-ONLY IS ENFORCED, not intended. Both audit tables refuse UPDATE and DELETE (a BEFORE row trigger) and TRUNCATE ... from every role, service_role and the owner included." Local run as the superuser role, in a rolled-back transaction: `insert into public.admin_action_audit(action,target_table) values ('probe','t1'); set local session_replication_role = replica; update ... set action='tampered' where target_table='t1'; delete ... where target_table='t1';` printed `UPDATE 1`, `DELETE 1`, then `rows_left 0`. Without replica mode the same UPDATE raised `order_status_audit is append-only: UPDATE is not allowed`.
- How to reproduce or confirm: On a clone of the chain, as a superuser: begin; insert one `admin_action_audit` row; `set local session_replication_role = replica`; update and delete it; roll back. Whether the hosted `postgres` role may set `session_replication_role` is unknown from the repository (it depends on the platform's privileged-role configuration); confirm with a read-only `select has_parameter_privilege(current_user, 'session_replication_role', 'SET')` as that role, and `pg_trigger.tgenabled` for the guards.
- Impact: Anyone with dashboard SQL access (the owner or a developer) can alter or erase audit rows, or write orders and menu data without a trace, and nothing records that they did. For an insider-accountability control this is the one threat the append-only design is meant to meet. It is also why no retention purge of these tables is possible without disabling the guards, which the owner must be aware of. No customer data is exposed.
- Confidence: likely (local behaviour confirmed with a superuser; hosted reachability of replica mode not checked)
- Suggested fix: Direction only: `ALTER TABLE ... ENABLE ALWAYS TRIGGER` on the two guards (and ideally on the audit triggers), an event trigger or catalog check that reports a disabled audit trigger, and soften the header to what is enforced (DML by ordinary sessions).
- Live step implied: A new owner-approved migration to change trigger enablement; nothing else.
- Fixed since the pinned commit: no. The file is identical at auditcur3 and no later migration contains `enable always` (grep over 169 files).

### F-DBM-34-S002 service_role keeps INSERT, UPDATE, DELETE and TRUNCATE on both audit tables, so audit rows can be forged; the table comment says "written only by the trigger"

- Severity: low
- Aspect: X01 access control; X06 audit integrity; truth of comments
- Where: supabase/migrations/20261007120000_audit_trail.sql:145-146 (comment), :150, :230 (`revoke ... from public, anon, authenticated` names no `service_role`); check 3 at :479-495 tests only `anon` and `authenticated`
- Effective: yes
- What is wrong: The revokes cover three roles. The project's default ACL gives `service_role` every table privilege, and nothing removes them, so any holder of the service key (every Edge Function) can insert an audit row with any `changed_by`, `actor_role` and `source`. UPDATE, DELETE and TRUNCATE are blocked only by the trigger (see S001). The comment on `order_status_audit` says "Written only by the audit_order_status_change trigger". `record_admin_action` is SECURITY DEFINER, so `service_role` has no need of a table INSERT on `admin_action_audit` either.
- Evidence: `:145-146` "Written only by the audit_order_status_change trigger (20261007120000)". Local `information_schema.role_table_grants` for both tables lists, for `service_role`: DELETE, INSERT, REFERENCES, SELECT, TRIGGER, TRUNCATE, UPDATE. Local run: `set local role service_role; insert into public.order_status_audit(order_id,new_status,source,changed_by,actor_role) values (gen_random_uuid(),'delivered','manual',gen_random_uuid(),'admin'); select count(*) ...` returned 1; a following `update ... set source='automatic'` raised the append-only error.
- How to reproduce or confirm: As above on a clone; or `select grantee, privilege_type from information_schema.role_table_grants where table_name in ('order_status_audit','admin_action_audit') and grantee = 'service_role'`.
- Impact: A bug or compromise in any service-role code path can fabricate a status or admin-action history that looks authentic, which weakens the audit's value as evidence. Nothing customer-facing changes.
- Confidence: confirmed
- Suggested fix: Direction only: revoke INSERT, UPDATE, DELETE and TRUNCATE on both tables from `service_role` (the trigger and the definer function write as the owner), add `service_role` to check 3, and correct the comment.
- Live step implied: A new owner-approved migration (grants only).
- Fixed since the pinned commit: no (same file at auditcur3; no later migration mentions these tables other than a comment in the loyalty reservation file).

### F-DBM-34-S003 record_admin_action's credential denylist is narrow and also rejects some harmless values

- Severity: info
- Aspect: X07 secrets; inputs
- Where: supabase/migrations/20261007120000_audit_trail.sql:269-274 (`record_admin_action`)
- Effective: yes
- What is wrong: The refusal is `v_detail::text ~* '"[^"]*(password|secret|token)[^"]*"[[:space:]]*:'`. Keys such as `api_key`, `apikey`, `pwd`, `passwd`, `authorization`, `otp` and `bearer` pass. A string value that contains an escaped `"password":` also matches and is refused, because the pattern runs over the serialised text rather than over keys. The header says "password-, secret- or token-like key", which is accurate; the audit.ts comment ("refuses a detail with a password-, secret- or token-like key anywhere") reads as broader protection than it is.
- Evidence: Local, as `service_role`: `record_admin_action(gen_random_uuid(),'staff_password_reset','auth.users','x', jsonb_build_object('pwd','hunter2','api_key','k','authorization','Bearer x','otp','123456'))` returned a row id and stored all four keys; `jsonb_build_object('note','he said "password": x')` raised `record_admin_action: detail may not carry a credential-like key`; nested `{"a":{"Token":"x"}}` and an array element `refresh_token` were refused (case-insensitive, any depth, as intended).
- How to reproduce or confirm: The three calls above on a clone.
- Impact: None today: the only caller (`supabase/functions/staff-accounts/audit.ts`, `staffAuditArgs`) sends `{ target_role }` and no free text, and only `service_role` can call the function. The guard is a backstop for a later caller.
- Confidence: confirmed
- Suggested fix: Direction only: an allowlist of detail keys per action instead of a denylist.
- Live step implied: None unless the function is redefined (owner-approved migration).
- Fixed since the pinned commit: no (same file at auditcur3).

### F-DBM-34-S004 The audit trail does not cover integration settings, so provider enables, the push master flag and credential edits keep no history

- Severity: low
- Aspect: X01 access control; X16 observability; coverage against CLAUDE.md section 5
- Where: supabase/migrations/20261007120000_audit_trail.sql:113-119 (explicit exclusion), :353-388 (five audited tables); object `public.integration_settings`, function `public.upsert_integration_settings`
- Effective: yes
- What is wrong: The header scopes the trail to products, variants, coupons, categories and `app_settings`, and says it adds "nothing on integration_settings". That table holds the provider enable flags, `provider_name` and `secret_config` for payment, push, Lazywait, WhatsApp, SMS and email, and `upsert_integration_settings` overwrites the whole row, leaving only `updated_by` and `updated_at` of the last write. CLAUDE.md section 5 lists the push master flag, payment provider configuration and credentials as owner-approval actions, yet a change to any of them cannot be attributed after a second edit. `operations_alert_settings` (the external dispatch switch), `loyalty_multipliers`, `campaigns` and `comp_members` also carry only an `updated_at` trigger here (comp members have their own `comp_member_audit`, roles have `role_change_audit`).
- Evidence: Local `pg_trigger` on `integration_settings`: only `set_integration_settings_updated_at`. Definition of `upsert_integration_settings`: `updated_by = auth.uid(), updated_at = now()` on conflict, no insert into any history table. Header `:117` "nothing on integration_settings".
- How to reproduce or confirm: `select tgname from pg_trigger where tgrelid = 'public.integration_settings'::regclass and not tgisinternal;` on the chain.
- Impact: If the push flag or a payment provider is switched on or off wrongly, or a credential is replaced, there is no record of who did it beyond the latest editor. The existing allowlist mechanism could record `enabled` and `provider_name` values and column names only for `public_config` and `secret_config`, without exposing a secret.
- Confidence: confirmed (the gap); whether it is acceptable is an owner decision
- Suggested fix: Direction only: attach `audit_admin_table_change` to `integration_settings` with a value allowlist of `provider_type`, `provider_name` and `enabled`, and consider the same for `operations_alert_settings`.
- Live step implied: A new owner-approved migration.
- Fixed since the pinned commit: no (no later migration touches `integration_settings` triggers; grep over the 169 files at auditcur3).

### F-DBM-34-S005 The apply-time check that "every remaining SELECT policy is owner-scoped" passes a policy that lets any signed-in user read every row

- Severity: low
- Aspect: test quality (PLAN 3.2: a check a word can satisfy); X01 access control
- Where: supabase/migrations/20261011120000_drop_push_devices_admin_select.sql:60-70
- Effective: yes
- What is wrong: The block counts SELECT or ALL policies whose `qual` matches a staff predicate or does not contain the word `customer_id`. Any policy that merely mentions the column passes. The comment promises "keyed to the caller's own customer_id"; the predicate only checks the text.
- Evidence: `:66-67` `coalesce(qual, '') ~ '(is_admin|is_staff|is_call_center|is_branch_operator)' or coalesce(qual, '') !~ 'customer_id'`. Local run in a rolled-back transaction: `create policy leaky on public.push_devices for select to authenticated using (customer_id is not null);` then the file's own count query returned 0 (passes), and `set local role authenticated; select count(*) from public.push_devices` returned 1 for an admin session, a token row it must not see.
- How to reproduce or confirm: The statements above on a clone. The outcome is covered in CI by `supabase/tests/drop_push_devices_admin_select_test.sql` CASE 1 (an AAL2 admin reads no row) and CASE 4, which is the stronger check; the apply-time block does not repeat it.
- Impact: None today (only `push_devices_select_own` exists, qual `((SELECT auth.uid()) = customer_id)`, and an admin and `anon` both read zero rows locally). It matters only if the file is applied on a database with an extra policy, where the guard would stay silent.
- Confidence: confirmed
- Suggested fix: Direction only: assert the outcome (read as an AAL2 admin under `set local role`) or match the exact `customer_id = auth.uid()` shape. Related: `anon` still holds the table SELECT grant on all `push_devices` columns including `expo_push_token` (local `column_privileges`), so RLS is the only barrier; the header's "no client role can read a token" holds by policy, not by grant.
- Live step implied: None for the test; a grant change would be an owner-approved migration.
- Fixed since the pinned commit: no (file identical at auditcur3).

### F-DBM-34-S006 The paired suite never fires the product_variants or categories audit triggers

- Severity: low
- Aspect: tests (PLAN 5.1 lens 10); X12
- Where: supabase/tests/audit_trail_test.sql (no `product_variants` or `categories` anywhere); triggers at supabase/migrations/20261007120000_audit_trail.sql:359-363 and :372-376
- Effective: yes
- What is wrong: Of the five `audit_admin_action` triggers, the suite fires products, coupons and `app_settings` (cases 7, 8). The migration asserts the other two only structurally (five attached, enabled, AFTER, ROW, three events), and its own probe uses temporary tables. A mistake in a per-table allowlist argument would go unnoticed by every check except reading it.
- Evidence: `grep -c "product_variants" supabase/tests/audit_trail_test.sql` is 0 and `grep -c "categories"` is 0 (a positive control: `grep -c "coupons"` finds the case 8 lines). Local run as an admin: an update to `categories` and an insert, update and delete on `product_variants` wrote rows 18 to 21 with the expected `changed_columns` and allowlisted values, so the triggers work today.
- How to reproduce or confirm: The grep above; the local statements in a rolled-back transaction.
- Impact: Low: a future edit to either trigger's argument list is not caught by CI.
- Confidence: confirmed
- Suggested fix: Direction only: add one insert/update/delete per table to the suite.
- Live step implied: None.
- Fixed since the pinned commit: no (the suite is unchanged at auditcur3; same zero counts).

### F-DBM-34-S007 admin_lazywait_sync_monitor is described as having "no customer field" but returns sync_last_error, free text from the POS

- Severity: info
- Aspect: X06 privacy; inputs; truth of comments
- Where: supabase/migrations/20261009120000_admin_lazywait_sync_monitor.sql:17-18, :62 (`o.sync_last_error`), :165-169 (name check); writer at supabase/functions/lazywait-sync/index.ts:617, :631, :670 (`safeErr(res.error)`) and :825-828
- Effective: yes
- What is wrong: The projection has no named customer column, and the stored-body regex confirms that. But `sync_last_error` is filled with the provider's error message, cut to 500 characters, with only bearer tokens scrubbed (`safeErr`). A POS validation message can echo a phone number, name or address from the request.
- Evidence: `lazywait-sync/index.ts:825-827` `msg.replace(/Bearer\s+[A-Za-z0-9._-]+/gi, 'Bearer ***').slice(0, 500)`; the `error` it stores is the provider response's `message` field (`supabase/functions/_shared/lazywait.ts:1197`). Whether Lazywait messages echo input is not known from the repository.
- How to reproduce or confirm: A sample of real `sync_last_error` values would be a Production read of customer-adjacent text and was not done (not allowed here); locally only the key set was run, and it matches the twelve expected keys.
- Impact: Staff who can already read the same column through `admin_list_orders` (same `is_staff()` audience) see the text; no new audience. Low.
- Confidence: suspected (needs a sample of real POS error strings to settle)
- Suggested fix: Direction only: store a short reason code in `sync_last_error`, or truncate and strip digits and addresses before storing, and word the header as "no customer column".
- Live step implied: None for the wording; any change to what is stored is a function deploy (owner action).
- Fixed since the pinned commit: no (`safeErr` unchanged at auditcur3, `lazywait-sync/index.ts:919-922`).

### F-DBM-34-S008 All five files pin the money-path hashes, so none can be re-applied once the money path moves; they fail closed

- Severity: info
- Aspect: migration as a file (idempotency); drift
- Where: 20261007120000_audit_trail.sql:606-629; 20261008120000_admin_loyalty_stats.sql:140-165; 20261009120000_admin_lazywait_sync_monitor.sql:171-196; 20261010120000_customer_push_device_counts.sql:143-168; 20261011120000_drop_push_devices_admin_select.sql:86-111
- Effective: yes
- What is wrong: Each verification block asserts `md5(pg_get_functiondef(...))` of `place_order` equals the then-current value (12b6816d256c...) and `compute_order_snapshot` equals 22e2d4293545.... At the chain tip `place_order` hashes 7078c7ddc36e..., so a re-run raises `place_order moved to ...`. This is correct for the first apply and for in-order replay, and it fails closed, but a re-apply (for example to repair a dropped grant) needs the pins edited.
- Evidence: Local re-apply of the loyalty stats, drop-policy and audit-trail files on a clone of the tip each ended with `ERROR: place_order moved to 7078c7ddc36eb5eb0f7b0fc86b26dc8d, expected 12b6816d256c...`. The pinned `compute_order_snapshot` hash still matches at the tip.
- How to reproduce or confirm: `psql -v ON_ERROR_STOP=1 -f <file>` against a clone of the template.
- Impact: Recovery and drift repair cannot reuse these files. No effect on first apply or on a full in-order rebuild.
- Confidence: confirmed
- Suggested fix: Direction only: record in `docs/MIGRATIONS.md` that these files are one-shot, or pin a relation ("unchanged since") rather than an absolute hash in future files.
- Live step implied: None.
- Fixed since the pinned commit: no (by design; same blocks at auditcur3).

### F-DBM-34-S009 Nothing reads the two audit tables: no console view, no alert

- Severity: info
- Aspect: X16 observability; dead code
- Where: supabase/migrations/20261007120000_audit_trail.sql:148-156 and :228-236 (staff and admin SELECT policies)
- Effective: yes
- What is wrong: The SELECT policies and grants exist, but no code in `src` or `apps` reads `order_status_audit` or `admin_action_audit`, and no alert rule watches them. The rows can be read only through the database console or a SQL client, so the trail records without anyone being shown it.
- Evidence: `grep -rn "order_status_audit\|admin_action_audit" supabase/functions src apps` (excluding tests) found only `staff-accounts/index.ts`, `staff-accounts/audit.ts` and `push-dispatch/broadcastLog.ts` (writers); a positive control: the same grep over `supabase/migrations` finds the creating file. Same result at auditcur3.
- How to reproduce or confirm: The grep above.
- Impact: The control's value depends on someone querying it. The hardening checklist already lists "read the first real audit rows" as an open owner action.
- Confidence: confirmed
- Suggested fix: Direction only: a read-only console view, or an alert on unexpected `automatic` status changes or on settings edits outside business hours.
- Live step implied: A console deploy and, if an RPC is needed, an owner-approved migration.
- Fixed since the pinned commit: no (grep at auditcur3 finds no reader).
