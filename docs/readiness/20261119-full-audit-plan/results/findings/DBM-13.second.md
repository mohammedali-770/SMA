# DBM-13: second, independent read

Second read of the 14 migrations of package DBM-13 (stranded-order alert wrapper, account-deletion resolution, advisor hardening, modifier contract, staff role administration, staff MFA, anon helper removal, refund-trigger revoke, manual-only POS resend, order-note limit, operations roles, branch scoping, branch availability snooze), written without opening the first reader's results.

Method. Every file was read from line 1 to the last. The chain database (a clone of the template) was used to read the effective definitions and grants, and to execute the paths below as the roles concerned. The package's own SQL suites for these files (modifier contract, staff roles, deletion resolution and its note privacy, ops roles, snooze, order note, manual resend, anon helper exposure) were run on the clone and all passed. The clone was dropped afterwards. The current tree (default-branch tip of 2026-11-24) was compared file by file: all 14 files are byte-identical there.

Citation convention. File names are cited by their 8-digit date prefix and name, with the 6-digit time part omitted, so that this file has no run of 9 or more digits. The full paths are in `results/coverage/DBM-13.second.tsv`. Test fixtures used phone-free, fixed placeholder identities and were rolled back.

Recorded fingerprints. Three recorded md5 values in `docs/MIGRATIONS.md` (the 2026-08-21 table, rows 1 to 3, for the ops roles, branch scoping and snooze files) were recomputed on the stated basis (file with its single trailing newline stripped) and match: `94cd6fdb63ee`, `76cad20a77c2`, `a20a4d2f5547` (first 12 characters each). No fingerprint is recorded for the other eleven files in a form that can be recomputed.

### F-DBM-13-S001 Online checkout snapshots are never checked for modifier required, minimum, maximum or duplicate rules

- Severity: medium
- Aspect: X02 money path; X10 input handling; X04 order lifecycle (client and server contracts)
- Where: supabase/migrations/20260810_order_modifier_contract.sql:50-55 (`assert_order_item_modifier_contract` returns at once when `payment_method` is not `cash`); same file lines 9-18 (header reasoning); supabase/migrations/20260924_place_order_variant_availability.sql:858-868 (`compute_order_snapshot`, the last definition of the function that builds the online snapshot); `insert_order_from_snapshot` then writes the snapshot's modifiers as given, with no check of its own.
- Effective: yes
- What is wrong: The migration closes the "forged client" hole for cash orders only. Its header justifies leaving online orders alone by saying their "authorized snapshot" was validated when the session was created. It was not: `compute_order_snapshot` checks only that each modifier id is active and linked to the product. It does not count modifiers per group, does not apply `min_select`, `max_select` or `is_required`, and does not reject the same modifier twice. The deferred contract trigger then skips the order because it is not cash. So a direct caller can place an online order with a required group omitted, with more modifiers than a group allows, or with one modifier repeated, a combination the app UI would never allow and the cash path refuses.
- Evidence: 20260810_order_modifier_contract.sql:53 `if v_payment_method is distinct from 'cash' then return; end if;`. 20260924_place_order_variant_availability.sql:861-868: `select m.* into v_modifier from public.modifiers m join public.product_modifier_groups pmg on pmg.group_id = m.group_id where m.id = v_mod_id and m.is_active and pmg.product_id = v_product.id; if not found then raise exception 'An invalid modifier was supplied for a product';` followed by `v_unit_price := v_unit_price + v_modifier.price;` and nothing else. Search check: `min_select` and `max_select` appear in function bodies only in `assert_order_item_modifier_contract` and the Lazywait add-on importer (known positive found), never in `compute_order_snapshot`, `begin_checkout_session` or `insert_order_from_snapshot`. Executed on the clone with one product (price 10), one required group (min 1, max 1) and two modifiers (prices 2 and 3): `compute_order_snapshot(...)` with an empty `modifier_ids` returned total 10.00 (required group omitted, accepted); with `modifier_ids` = the first modifier twice plus the second returned total 17.00 (duplicate and over-maximum, accepted).
- How to reproduce or confirm: On a clone of the chain template create a branch, category, product, one `modifier_groups` row (`min_select 1, max_select 1, is_required true`), two `modifiers` and the `product_modifier_groups` link, then call `public.compute_order_snapshot(<user>, <branch>, 'pickup', '[{"product_id":"<p>","quantity":1,"modifier_ids":[]}]'::jsonb)` as a superuser and read `->>'total'`. Repeat with the modifier list `[m1, m1, m2]`. Then insert the same selection through the cash path and observe that the deferred trigger rejects it at commit (this is what `order_modifier_contract_test.sql` asserts for cash). No test in the package or in `supabase/tests` exercises the online arm against these rules.
- Impact: Once online checkout is on, a signed-in customer using the publishable key can order a product without a mandatory choice (size, doneness), or add several items from a "pick one" group that carry no price (free extras), producing a kitchen ticket the cashier cannot make or that gives away extras. The customer pays the stored modifier prices, so the loss is operational and small per order rather than a payment bypass. The ticket is also wrong for Lazywait. Cash orders are protected, so today's exposure depends on whether online payment is reachable in Production; that is not verified here.
- Confidence: confirmed (executed locally, both cases). What would settle live exposure: whether `begin_checkout_session` is callable with an online payment method in Production today (not read).
- Suggested fix: Apply the same group cardinality, duplicate and required rules inside `compute_order_snapshot` (the one place both online and cash price a cart), so the snapshot is refused at session creation, before any money moves. Keep the deferred trigger as the second line. Add a suite case for the online arm.
- Live step implied: A migration redefining `compute_order_snapshot` (money path, so owner approval, version-named apply and re-hash of the money-path pair). No deploy.
- Fixed since the pinned commit: no. The current tree has no later definition of `compute_order_snapshot` than 20260924_place_order_variant_availability.sql, and `min_select`/`max_select` still appear in no other function body there.

### F-DBM-13-S002 Historical `request_customer_pos_resend` let any signed-in user act on an order that has no customer

- Severity: low
- Aspect: X01 access control; X04 order lifecycle
- Where: supabase/migrations/20260813_manual_only_pos_resend.sql:149 (function `request_customer_pos_resend`, the `if not found or v_order.customer_id <> auth.uid()` ownership test); the same expression existed earlier at 20260724_order_confirmation_state_machine.sql:389.
- Effective: no. Superseded by 20261012_cancelled_orders_guard.sql:191, which uses `is distinct from`; the effective definition on the chain is the later one (confirmed by reading the stored body, where the test reads `v_order.customer_id is distinct from auth.uid()`).
- What is wrong: `orders.customer_id` is nullable and goes to NULL when an account is deleted. For such an order, `NULL <> auth.uid()` is NULL, so `not found or NULL` is NULL and the `if` does not raise. Any authenticated caller who knew the order id passed the ownership check. The function is `security definer` and granted to `authenticated`.
- Evidence: line 149 `if not found or v_order.customer_id <> auth.uid() then raise exception 'Order not found' using errcode='P0002'; end if;`. The later migration's own header says the same (20261012_cancelled_orders_guard.sql:26-32). Column check on the clone: `orders.customer_id` is_nullable YES.
- How to reproduce or confirm: Not run against this old body, because it is no longer the effective definition. Reading is sufficient: with a NULL `customer_id`, the boolean expression is NULL.
- Impact: Narrow. The caller needs the order's UUID, which is not guessable. If the order was failed and otherwise eligible, the caller could queue a resend to the POS for an erased customer's order (a kitchen ticket for food nobody is waiting for), and read back the order's customer state. This ran in Production from the apply of this file until the apply of the later one; the apply date of the later file is not verified here.
- Confidence: confirmed by reading (three-valued logic); not executed.
- Suggested fix: None needed for the effective chain. Record that NULL-owner tests of this shape (`col <> auth.uid()`) should be searched for in other definer functions.
- Live step implied: none (already superseded).
- Fixed since the pinned commit: yes, before it, at 20261012_cancelled_orders_guard.sql:191.

### F-DBM-13-S003 Branch assignments are unaudited and survive a role demotion, silently re-pinning on re-promotion

- Severity: low
- Aspect: X01 access control; X16 observability (audit)
- Where: supabase/migrations/20260820_ops_branch_scoping.sql:184-189 (`admin_set_staff_branch` upsert), :194-210 (`admin_clear_staff_branch`), :38-44 (table has no history); supabase/migrations/20260810_staff_role_administration.sql:104-112 (`admin_set_user_role` changes the role and writes `role_change_audit`, but never touches `staff_branch_assignments`).
- Effective: yes
- What is wrong: (a) The file's own comment says assignment "mirrors admin_set_user_role" but, unlike that function, it writes no audit row. The upsert overwrites `branch_id`, `assigned_by` and `assigned_at`, so the previous branch and the previous assigner are lost; the clear function deletes the row with no trace. The assignment decides which branch an operator may close items and pause delivery for. (b) Changing a `branch_staff` user to another role leaves the assignment row. The predicate `is_branch_operator` checks the role first, so it is inert, but when the same account is later made `branch_staff` again, the old branch pin applies at once with no admin action naming a branch.
- Evidence: 20260820_ops_branch_scoping.sql:184-189 `insert into public.staff_branch_assignments (user_id, branch_id, assigned_by) values (...) on conflict (user_id) do update set branch_id = excluded.branch_id, assigned_by = excluded.assigned_by, assigned_at = now();` with no `insert into` any audit table anywhere in the file. Executed on the clone as an AAL2 admin: pinned a `branch_staff` user to a branch; demoted that user to customer (`changed: true`); the assignment row count was still 1; re-promoted to `branch_staff`; `is_branch_operator(<old branch>)` returned true for that user at AAL1 without any new assignment call.
- How to reproduce or confirm: Fixture of three profiles (admin, branch_staff user, customer) and a branch; set `request.jwt.claims` to the admin with `aal2` and call `admin_set_staff_branch`, `admin_set_user_role(...,'customer', ...)`, `admin_set_user_role(...,'branch_staff', ...)`; then switch the claims to the operator with `aal1` and call `is_branch_operator`.
- Impact: A branch move (an operator sent to a different shop, or a revoked pin) cannot be reconstructed afterwards; a returning operator is bound to a branch nobody chose this time. Branch-scoped powers are limited to availability and delivery pauses, and operators work without MFA by owner decision, so the audit gap matters more than usual.
- Confidence: confirmed (executed).
- Suggested fix: Write an audit row (old branch, new branch, actor, time) on set and clear, and delete the assignment (or require re-assignment) when a user leaves `branch_staff`.
- Live step implied: a migration (owner-approved apply). No deploy.
- Fixed since the pinned commit: no (current tree: only `20261017_advisor_fixes.sql` touches the table, for an index).

### F-DBM-13-S004 The last-administrator guard counts nominal admins, not admins who can reach AAL2

- Severity: low
- Aspect: X01 access control; X05 authentication (AAL2)
- Where: supabase/migrations/20260810_staff_role_administration.sql:94-102 (`admin_set_user_role`, last-admin count).
- Effective: yes
- What is wrong: The guard counts `profiles` rows with `role = 'admin'`. Since 20260810_staff_mfa_aal2.sql an admin who has no enrolled TOTP factor can never satisfy `is_admin()`, so such an account is an admin in name only. An admin can therefore demote the only functioning administrator while another nominal admin (promoted but never enrolled) remains, and the guard allows it. After that nobody can call any admin RPC, including `admin_set_user_role`; the only repair is a direct database write by the owner.
- Evidence: lines 94-102 `if v_target.role = 'admin' and p_role <> 'admin' then select count(*)::integer into v_admin_count from public.profiles where role = 'admin'; if v_admin_count <= 1 then raise exception 'The last administrator cannot be demoted' ...`. The factor store (`auth.mfa_factors`) is not consulted. Executed: with two admin profiles the demotion of one succeeded; with one it raised 23514 (the guard works as coded).
- How to reproduce or confirm: Two admin profiles, only the first with an AAL2 session; demote the first from its own session.
- Impact: Self-inflicted admin lockout during staff changes. Rare, recoverable by the database owner, but it happens exactly when staff change.
- Confidence: likely (the lockout follows from reading; the demotion with an un-enrolled second admin was not driven end to end).
- Suggested fix: Count only admins with a verified factor, or require the target of an `admin` grant to have one, or at least warn in the console.
- Live step implied: a migration redefining the function. No deploy.
- Fixed since the pinned commit: no.

### F-DBM-13-S005 "Append-only audit, no write path can escape it" is false for DELETE and for branch deletion

- Severity: low
- Aspect: X16 observability; truth of comments
- Where: supabase/migrations/20260820_branch_availability_snooze.sql:122-123 (table comment), :231-234 (trigger is `after insert or update` only), :80 (`branch_id ... references public.branches(id) on delete cascade`).
- Effective: yes
- What is wrong: The table comment says the audit is "Written exclusively by the trigger on branch_product_availability, so no write path can escape it". Deleting a closure row reopens the item (the order-path guards read the row's presence and `is_available`), but no trigger fires on DELETE, so the reopening leaves no event. Deleting a branch cascades to its availability rows and also to its `branch_availability_events`, so the "append-only" history of a branch disappears with it.
- Evidence: line 232-234 `create trigger emit_branch_availability_event after insert or update on public.branch_product_availability for each row ...`. The table grants (clone): `authenticated` holds DELETE, INSERT, SELECT and UPDATE on `branch_product_availability`, with an `is_admin()` write policy. Executed as superuser on the clone: inserted a closed row (1 event), then `delete from public.branch_product_availability where ...` (row gone, event count still 1, no `opened_*` event).
- How to reproduce or confirm: Insert a closed row, count `branch_availability_events`, delete the row, count again.
- Impact: An admin using the API (the console only upserts) can reopen an item with no trace; a branch deletion (possible only when it owns no orders) removes its closure history. Both need admin privilege, so this is an audit-completeness gap, not an escalation.
- Confidence: confirmed (executed).
- Suggested fix: Add a DELETE arm to the audit trigger (or a separate trigger), and make the events table `branch_id` a plain column without cascade (or archive before delete).
- Live step implied: a migration. No deploy.
- Fixed since the pinned commit: no (the trigger is unchanged in the current tree).

### F-DBM-13-S006 `source` on the public availability table can be stale, and every service-role write is labelled "automatic"

- Severity: low
- Aspect: truth of comments and names; X01 (what the public sees)
- Where: supabase/migrations/20260820_branch_availability_snooze.sql:145-150 (`normalize_branch_availability` sets `source` only when it is NULL), :176 (`v_source := case when auth.uid() is null then 'automatic' else 'manual' end`), :72-73 (column comment: "Who set the current state").
- Effective: yes
- What is wrong: `source` is public to anonymous callers and is documented as who set the current state. The trigger only fills it when NULL, so a row first written as `lazywait` keeps that value after a staff member later closes it by hand, and the audit event for the same write says `manual` while the row says `lazywait`. Separately, the event's `source` is derived from `auth.uid() is null`, which is also true for every service-role call (edge functions and operators of the database), not only for the cron sweeper, so a human-driven service-role change is recorded as `automatic` with no actor.
- Evidence: executed on the clone. Service-role insert of a closed row with `source = 'lazywait'`: event `closed / automatic / no actor`. Then an AAL2 admin reopened and closed the item: the row's `source` read back `lazywait`, while the new events read `opened_manual / manual / admin` and `closed / manual / admin`.
- How to reproduce or confirm: As above, with `set local role service_role` and then `authenticated` with admin claims.
- Impact: Misleading provenance in a column the customer app may show, and an audit trail that cannot tell a service-role operator from the sweeper. No access or money effect.
- Confidence: confirmed (executed).
- Suggested fix: Set `source` on every state transition, not only when NULL, and carry an explicit actor or channel setting for service-role writers instead of inferring it from the JWT.
- Live step implied: a migration. No deploy.
- Fixed since the pinned commit: no.

### F-DBM-13-S007 `snoozed_until` is unbounded and a far-future value makes the audit trigger overflow

- Severity: info
- Aspect: inputs; failure
- Where: supabase/migrations/20260820_branch_availability_snooze.sql:215-217 (`duration_minutes` computed with `ceil(...)::int`), :45-62 (the only constraints added are on `reason_code` and `source`).
- Effective: yes
- What is wrong: Nothing limits `snoozed_until` (past, near or year 9999). The audit trigger casts the minutes to `integer`; beyond about 4,000 years the cast overflows and the write fails. The RPC path caps closures at 24 hours (`20260820_branch_availability_rpcs.sql:45`), so only a direct admin table write reaches it.
- Evidence: executed on the clone as an AAL2 admin: `update public.branch_product_availability set snoozed_until = '9999-01-01', reason_code = 'other' ...` raised `integer out of range` from `emit_branch_availability_event()` line 35; the whole statement was rolled back.
- How to reproduce or confirm: As above.
- Impact: A loud, harmless failure for a value nobody sets; shown because a closure with a very distant timer would otherwise never auto-restore and the sweeper treats a NULL timer as an untimed delisting.
- Confidence: confirmed (executed).
- Suggested fix: Add a CHECK that `snoozed_until` is within a sane window of `now()` when `is_available = false`, and compute `duration_minutes` as `bigint` or clamp it.
- Live step implied: a migration.
- Fixed since the pinned commit: no.

### F-DBM-13-S008 Every rejected customer resend writes a log row, with no throttle

- Severity: low
- Aspect: failure; data (retention, growth); X15 performance and cost
- Where: supabase/migrations/20260813_manual_only_pos_resend.sql:156-158 (`request_customer_pos_resend`, the `insert into public.integration_sync_logs(...)` in the not-eligible branch); the latest definition, which exists only in the current tree, keeps the same behaviour (20261022_pos_resend_refund_guards.sql:345 and :361).
- Effective: yes
- What is wrong: A signed-in customer can call the function on their own order as often as they like; each refused call inserts a `skipped` row into `integration_sync_logs` and no limit, back-off or de-duplication exists. The table is never pruned: a search for `delete from ... integration_sync_logs` in the migrations finds none (the same search finds a known positive for `otp_challenges`), and 20261013_payment_refund_visibility.sql:272 states it "is written on every POS sync and is never pruned". Growth is therefore permanent.
- Evidence: executed on the clone: an owned order in the `synced` state, 200 calls of `request_customer_pos_resend(order)` gave 200 new `integration_sync_logs` rows (before 0, after 200).
- How to reproduce or confirm: As above, in a transaction that is rolled back.
- Impact: One customer with a script can add table rows at API speed; each row is small, so this is storage and noise in the very log operators read when a POS order fails. No access or money effect.
- Confidence: confirmed (executed).
- Suggested fix: Log the first rejection per order and reason only, or rate-limit per order, and add retention for `integration_sync_logs`.
- Live step implied: a migration redefining the function; retention is a separate owner decision.
- Fixed since the pinned commit: no.

### F-DBM-13-S009 Three trigger functions of the resend migration keep EXECUTE for `anon` and `authenticated`

- Severity: info
- Aspect: X01 access control (hygiene)
- Where: supabase/migrations/20260813_manual_only_pos_resend.sql:68-85 (`normalize_known_pos_failure_for_manual_resend`), :191-206 (`enforce_customer_manual_resend_limit`), :226-243 (`normalize_manual_pos_sync_notification`); contrast supabase/migrations/20260810_security_performance_hardening.sql:18-20, 20260812_revoke_refund_trigger_rpc_execute.sql:9 and 20260819_order_note_length_limit.sql:161, which revoke exactly this on other trigger functions "to reduce attack surface".
- Effective: yes
- What is wrong: These three `returns trigger` functions were created without a revoke, so PUBLIC, `anon` and `authenticated` hold EXECUTE through the project's default privileges. They are security invoker and PostgreSQL refuses a direct call, so there is no exposure today.
- Evidence: clone: `has_function_privilege('anon', ...)` is true for all three; `set role anon; select public.normalize_manual_pos_sync_notification();` fails with `trigger functions can only be called as triggers`.
- How to reproduce or confirm: As above.
- Impact: None now. It is inconsistent with the stated pattern, and would matter only if one of the functions were later changed to `security definer`.
- Confidence: confirmed.
- Suggested fix: Revoke EXECUTE from `public, anon, authenticated` and grant `service_role`, as the sibling migrations did.
- Live step implied: a migration (privileges only).
- Fixed since the pinned commit: no.

### F-DBM-13-S010 Order-note rule accepts control, zero-width and bidi characters, and does not match the client on length or trimming

- Severity: low
- Aspect: inputs; truth of comments and names; X14 internationalisation
- Where: supabase/migrations/20260819_order_note_length_limit.sql:85-102 (`order_note_normalized`, comment "Mirrors String.prototype.trim()"), :108-118 (`order_note_is_acceptable`, `char_length`); apps/mobile/src/features/order/orderNote.ts:68-70 (`value.length > ORDER_NOTE_MAX_LENGTH`, UTF-16 units).
- Effective: yes
- What is wrong: (a) The rule bounds length only. A note may carry C0 control characters, zero-width characters and a right-to-left override, and the note is printed on the cashier ticket. (b) The migration comment and the function comment say the stored form mirrors the client's trim; the server trims only ASCII whitespace and U+00A0, while JavaScript also trims U+3000 and other separators. A note consisting only of U+3000 is "no note" on the client and a stored one-character note on the server. (c) The server counts code points (`char_length`) and the client counts UTF-16 units, so a note of 280 emoji passes the server and is refused by the client; the server is the looser side, which is safe, but "mirrors" is not exact.
- Evidence: executed on the clone: `order_note_normalized(chr(12288)) = chr(12288)` is true; `order_note_normalized(chr(8203)||'x'||chr(8238)) is not null` is true; `order_note_is_acceptable(repeat(chr(128512), 280))` is true while `char_length` is 280 (client length would be 560 units). `repeat('v',280)` accepted, `repeat('v',281)` refused, and `order_note_normalized(' v ')` returns `v` (the E'\v' hazard the header warns about is correctly avoided).
- How to reproduce or confirm: Call the two functions as the superuser on the clone with the values above.
- Impact: A hostile or careless customer can place a note that reorders text or hides characters on a printed ticket or kitchen screen. Low: the note is customer-authored text shown to staff, but a bidi override can make an instruction read differently from what was typed.
- Confidence: confirmed (executed).
- Suggested fix: Reject or strip C0 controls (other than line breaks), zero-width characters and bidi controls in `order_note_normalized`, and either trim the same set as JavaScript or reword the comment.
- Live step implied: a migration; the same normaliser is reused for item notes in a later file.
- Fixed since the pinned commit: no (this file is byte-identical in the current tree).

### F-DBM-13-S011 Admin candidate search treats `%` and `_` as wildcards

- Severity: info
- Aspect: inputs
- Where: supabase/migrations/20260810_staff_access_directory.sql:37-39 (`ilike '%' || v_query || '%'`); the defect is carried into the effective definition at 20260827_admin_search_phone_normalization.sql:102-104 (which fixed the phone arm only).
- Effective: no for this file's body (superseded); yes for the behaviour, which the later definition keeps for name and email.
- What is wrong: The two-character minimum is meant to stop a "list everyone" search, but `%%` or `__` satisfies it and matches every row. The later migration's own comment names the same hazard for phone and fixed only that.
- Evidence: line 28 `if length(v_query) < 2 then raise exception ...`; lines 37-39 build the pattern without escaping. Executed on the clone as an AAL2 admin: `admin_search_role_candidates('%%', 50)` and `('__', 50)` each returned every profile (5 of 5 in the fixture).
- How to reproduce or confirm: As above.
- Impact: An admin lists up to 50 profiles per call. Admins can already read all profiles through `is_staff()`, so there is no escalation; only the minimum-query guard is hollow.
- Confidence: confirmed.
- Suggested fix: Escape `\`, `%` and `_` in the query (or use `strpos`).
- Live step implied: a migration.
- Fixed since the pinned commit: no.
