# DBM-13 findings

Package: fourteen migrations, 1,914 lines, each read in full from line 1 to the
last from the pinned working copy:

- `20260810113500_stranded_order_alert_and_index.sql` (1-134)
- `20260810120000_account_deletion_manual_review_resolution.sql` (1-152)
- `20260810130000_security_performance_hardening.sql` (1-102)
- `20260810132000_order_modifier_contract.sql` (1-166)
- `20260810140000_staff_role_administration.sql` (1-157)
- `20260810141000_staff_access_directory.sql` (1-103)
- `20260810142000_staff_mfa_aal2.sql` (1-73)
- `20260810143000_remove_anon_role_helper_rpcs.sql` (1-100)
- `20260812114500_revoke_refund_trigger_rpc_execute.sql` (1-13)
- `20260813143000_manual_only_pos_resend.sql` (1-247)
- `20260819120000_order_note_length_limit.sql` (1-182)
- `20260820100000_ops_roles_enum.sql` (1-33)
- `20260820100500_ops_branch_scoping.sql` (1-215)
- `20260820110000_branch_availability_snooze.sql` (1-237)

Executed on local clones of `sma_chain_template` only: `audit_dbm_13_1` for
catalog reads and probes (every probe inside a transaction that was rolled
back), `audit_dbm_13_2` to `_15` for one paired suite each, `_20` to `_22` for
mutation runs. All clones were dropped afterwards. The template itself was not
modified.

Important about the template: the CI harness (`.github/sql-ci/harness.sql`)
replaces `public.jwt_has_aal2()` with `select true` and `public.current_app_role()`
with a `test.*` setting override. On `audit_dbm_13_1` both were put back to
their migration bodies (`20260810142000:23-30`, `20260707120100:27-32`)
before any MFA or role probe, so the gate results below are for the production
composition, not the harness stubs.

Paired suites run, all exit 0: `order_integrity_stranded_health_test`,
`account_deletion_manual_review_resolution_test`,
`account_deletion_resolution_note_privacy_test`,
`security_performance_hardening_test`, `order_modifier_contract_test`,
`staff_role_administration_test`, `staff_access_directory_test`,
`staff_mfa_aal2_test`, `anon_role_helper_exposure_test`,
`refund_trigger_execute_privilege_test`, `manual_only_pos_resend_test`,
`order_note_length_test`, `ops_roles_test`, `branch_availability_snooze_test`.

No critical or high findings.

Money path (§5.2): no definition in this package prices an order.
`assert_order_item_modifier_contract` decides whether a cash order is admitted,
not what it costs. The three worked orders §5.2 asks for therefore have nothing
in this package to be recomputed against. The one money-relevant measurement is
in F-DBM-13-001: on the card path, a cart for a 20.00 product whose required
one-choice group offers 5.00 and 8.00 options was priced 20.00 with no choice
(at least 25.00 through the app) and 33.00 = 20.00 + 5.00 + 8.00 with both
choices, where the group allows one.

### F-DBM-13-001 The modifier-group rule (required, min, max, no duplicates) is enforced only for cash orders; the card path prices and admits carts the rule forbids

- Severity: medium
- Aspect: money, inputs, correctness, tests
- Where: supabase/migrations/20260810132000_order_modifier_contract.sql:53-55 (`public.assert_order_item_modifier_contract` returns early for any payment method other than cash), :13-18 (header); the card path's pricing is `public.compute_order_snapshot` (effective body on the chain, modifier loop at its lines 195-209), which checks only that each modifier exists, is active and belongs to a group linked to the product
- Effective: yes (`assert_order_item_modifier_contract` has one definition; no later migration adds a cardinality check to `compute_order_snapshot`, `begin_checkout_session` or `place_order`: a search of the chain for `min_select|max_select|is_required` in function bodies returns only `assert_order_item_modifier_contract` and `import_lazywait_addon_groups`, which proves the search works)
- What is wrong: the header explains why a captured online order must not be revalidated at finalize time. But the rule is not applied at the earlier, safe point either: `compute_order_snapshot`, which prices the checkout session before any money moves, accepts a cart that skips a required group and a cart that picks more choices than a group allows. The app enforces the rule; the server does not, on the card path.
- Evidence: on `audit_dbm_13_1`, a product priced 20.00 with one required group (`min_select 1, max_select 1, is_required true`) holding modifiers priced 5.00 and 8.00. `compute_order_snapshot(customer, branch, 'pickup', '[{"product_id":…,"quantity":1}]')` returned `subtotal 20.00, total 20.00`. The same call with both modifier ids returned `subtotal 33.00`. The equivalent cash insert is refused at commit by `validate_new_order_item_modifiers_on_item` (covered by `order_modifier_contract_test`).
- How to reproduce or confirm: on a chain clone, insert the fixtures above inside a transaction and call `compute_order_snapshot` as `postgres` (it is service-role only); roll back.
- Impact: a forged client paying by card can order a product without a required priced choice and pay only the base price, or stack choices the menu allows one of. The kitchen receives an item with the required choice missing. Reachable only where a required group has priced options and card payment is enabled; product sizes moved to `product_variants`, so the exposure depends on how add-on groups are configured. Customer harm is nil; the loss is the restaurant's, per forged order.
- Confidence: confirmed (executed); whether any live required group has priced options is unknown (Production was not read).
- Suggested fix: apply the same cardinality and duplicate rule inside `compute_order_snapshot`, so it runs when the session is created and before payment. That is a money-path change.
- Live step implied: a migration apply redefining `compute_order_snapshot` (money path; §6 checkout boundary, so an owner decision first).

### F-DBM-13-002 The resend RPC and both sync claims in this file let a stranger resend an ownerless order and handled cancelled orders like live ones (superseded)

- Severity: low
- Aspect: authorization, correctness, order lifecycle
- Where: supabase/migrations/20260813143000_manual_only_pos_resend.sql:149 (`public.request_customer_pos_resend`: `if not found or v_order.customer_id <> auth.uid() then raise`), :10-33 (`public.claim_lazywait_sync_batch`), :37-59 (`public.claim_lazywait_sync_one`), :119-130 (eligibility has no status test)
- Effective: no (all three are redefined by supabase/migrations/20261012120000_cancelled_orders_guard.sql, whose :191 reads `v_order.customer_id is distinct from auth.uid()` and whose claims refuse a cancelled order; `docs/MIGRATIONS.md:1773` records it applied 2026-11-14, a claim not verified live here)
- What is wrong: `orders.customer_id` is nullable (`ON DELETE SET NULL` from `profiles`). For an order with no customer, `customer_id <> auth.uid()` is NULL, the IF does not fire, and any signed-in caller passes the ownership test. Separately, nothing on this path read `orders.status`, so a cancelled order that failed to reach the POS could be resent and claimed. Both defects are the ones 20261012120000:24-31 describes as PG-03 and the NULL-safety fix.
- Evidence: the superseded body (lines 136-183 of this file) installed on `audit_dbm_13_1` inside a rolled-back transaction. An order with `customer_id null`, `lazywait_sync_state 'failed'`, `sync_last_error 'http_500'`, `payment_method 'cash'`. Calling as an unrelated authenticated user returned `{"state": "sending_to_branch", "outcome": "accepted"}` and left the order `pending` with `pos_customer_retry_count 1`. The effective body on the same fixture raised `Order not found`. `select (null::uuid <> '…'::uuid) is null` returned true.
- How to reproduce or confirm: as above. The id of an ownerless order must be known; ids are random UUIDs.
- Impact: while this definition was live (2026-08-13 until the 2026-11-14 apply), a signed-in user holding the id of an erased customer's failed order could send it to the kitchen; a cancelled order could be resent and printed. Closed on the chain.
- Confidence: confirmed (executed); the Production apply date comes from the repository's own ledger.
- Suggested fix: none needed on the chain. Keep the NULL-safe pattern (`is distinct from`) in every ownership test.
- Live step implied: none.

### F-DBM-13-003 Deleting a branch_product_availability row reopens the item with no audit event, though the audit table says no write path can escape it

- Severity: low
- Aspect: data, truth of comments, authorization
- Where: supabase/migrations/20260820110000_branch_availability_snooze.sql:231-234 (`emit_branch_availability_event` is `after insert or update` only), :122-123 (table comment "Written exclusively by the trigger … so no write path can escape it"), :108-111; the DELETE path is the `branch_product_availability_admin_write` policy (`for all … using (is_admin())`) plus the table-level DELETE grant to `authenticated`
- Effective: yes (the trigger and function have one definition; the final chain has the same trigger set: `normalize_branch_availability`, `emit_branch_availability_event`, `signal_availability_change`, `set_branch_product_availability_updated_at`)
- What is wrong: the table stores only exceptions, so deleting a closed row makes the item available again. That transition writes nothing to `branch_availability_events`. Cascades from `branches` or `products` also delete rows silently, but those remove the item too; the admin delete does not.
- Evidence: on `audit_dbm_13_1` as an aal2 admin (`set local role authenticated`), inserting `is_available false` produced one `closed` event; `delete from branch_product_availability where …` returned `DELETE 1`, and the event count stayed 1 with actions `closed` only.
- How to reproduce or confirm: as above, in a rolled-back transaction.
- Impact: an administrator calling PostgREST directly (the console uses upsert, `src/lib/api.ts:1096-1099`, and never deletes) can reopen a closed item without a trace in the availability history the branch and call-centre screens read. Admin-only, at aal2.
- Confidence: confirmed (executed).
- Suggested fix: add `after delete` to the trigger with an `opened_manual` event for a deleted closed row, or revoke DELETE from `authenticated` on this table if no client needs it.
- Live step implied: a migration apply.

### F-DBM-13-004 The header's limit on what the non-MFA ops predicates may gate no longer holds: is_branch_operator now gates the reveal of stored branch credentials

- Severity: low
- Aspect: authorization, truth of comments
- Where: supabase/migrations/20260820100500_ops_branch_scoping.sql:14-26 ("they must never be used to gate orders, customers, profiles, pricing, payments, reports or integration settings. Their intended blast radius is branch availability and branch delivery state — nothing else."), :86-104 (`public.is_branch_operator`), :106-114 (`public.is_call_center`); the later use is `public.branch_reference_reveal` (supabase/migrations/20260917120000_branch_reference_entries.sql), which authorizes `is_admin() or is_branch_operator(v_entry.branch_id)`
- Effective: yes (both predicates have one definition and neither requires aal2)
- What is wrong: on the final chain the predicates gate six SELECT policies (`bae_select_ops`, `bda_select_ops`, `bde_select_ops`, `bdr_select_ops`, `bre_select_ops`, `oce_select_ops`) and fourteen functions. Thirteen of the functions are availability or delivery controls, as the header intends. The fourteenth, `branch_reference_reveal`, returns secret values held in Vault, and a branch operator reaches it with email and password only. That may be an accepted owner decision (CLAUDE.md §8 records it as "admin or branch operator only, call centre deliberately excluded"), but this file's header, which states the safety argument for skipping MFA, still says the blast radius is availability and delivery and "nothing else".
- Evidence: `select … from pg_policies where qual ~ 'is_call_center|is_branch_operator|is_ops_operator|current_staff_branch_id'` listed the six policies; `select proname from pg_proc where prosrc ~ …` listed the fourteen functions, including `branch_reference_reveal`, whose body line 17 reads `if not (public.is_admin() or public.is_branch_operator(v_entry.branch_id)) then`.
- How to reproduce or confirm: the two queries above on a chain clone.
- Impact: a reader relying on this header to judge the non-MFA carve-out underestimates it: a compromised branch password also reveals that branch's stored credentials.
- Confidence: confirmed (catalog read); whether the owner weighed the credential reveal against the no-MFA decision is unknown.
- Suggested fix: record the widened scope where the carve-out is justified, or require aal2 for the reveal.
- Live step implied: an owner decision; a migration apply only if aal2 is required.

### F-DBM-13-005 Branch assignment changes leave no history: a reassignment overwrites the row and a clear deletes it

- Severity: low
- Aspect: data, authorization
- Where: supabase/migrations/20260820100500_ops_branch_scoping.sql:184-189 (`public.admin_set_staff_branch`: `on conflict (user_id) do update set branch_id = excluded.branch_id, assigned_by = …`), :208 (`public.admin_clear_staff_branch`: `delete from public.staff_branch_assignments`)
- Effective: yes (one definition each; the final chain has no trigger on `staff_branch_assignments` except `set_staff_branch_assignments_updated_at`, and `20261007120000_audit_trail.sql` does not cover the table)
- What is wrong: role changes go through `role_change_audit` with a mandatory reason (20260810140000). Branch assignment, which decides which branch's delivery and items an operator controls, keeps only the latest `assigned_by` and `assigned_at`. The previous branch and the clearing admin are lost.
- Evidence: the two statements quoted; `select tgname from pg_trigger where tgrelid = 'public.staff_branch_assignments'::regclass` returned only the `updated_at` trigger; a search of `20261007120000_audit_trail.sql` for `staff_branch_assignments` found no match, while the same search for `branch_staff` matched its line 721, which proves the search reads the file.
- How to reproduce or confirm: the catalog query above on a chain clone.
- Impact: after an incident on a branch, nobody can say from the database which operator was pinned to it at the time, or who moved them.
- Confidence: confirmed (read and catalog query).
- Suggested fix: write an audit row per set and clear, as `admin_set_user_role` does.
- Live step implied: a migration apply.

### F-DBM-13-006 The paired MFA suite cannot fail when is_admin drops the aal2 requirement but keeps the name in a comment

- Severity: low
- Aspect: tests, authorization
- Where: supabase/migrations/20260810142000_staff_mfa_aal2.sql:38-64 (`public.is_admin`, `public.is_staff`); the assertion is supabase/tests/staff_mfa_aal2_test.sql (`position('jwt_has_aal2' in v_admin) = 0`), and supabase/tests/ops_roles_test.sql:57-60 uses the same check
- Effective: yes (both functions' bodies on the chain are this file's)
- What is wrong: the harness stubs `jwt_has_aal2()` to true, so the dedicated suite checks wiring by searching the function text for the helper's name. A comment satisfies that check (§3.2).
- Evidence: on `audit_dbm_13_20`, `is_admin` and `is_staff` were redefined without the aal2 term but with `-- jwt_has_aal2 dropped` in the body. `staff_mfa_aal2_test`, `anon_role_helper_exposure_test` and `staff_role_administration_test` all passed. Over the eleven suites that mention aal2 (`audit_dbm_13_21`), `ops_roles_test`, `audit_trail_test` and `drop_push_devices_admin_select_test` also passed; seven others failed, including `advisor_fixes_test`, which restores the production `jwt_has_aal2` (its lines 120-122). That suite passes on an unmutated clone (`audit_dbm_13_22`).
- How to reproduce or confirm: as above.
- Impact: none today, because later suites catch the mutant. The suite that names the MFA rule is not the one that protects it.
- Confidence: confirmed (mutation run).
- Suggested fix: in `staff_mfa_aal2_test`, restore the production helper inside the transaction and assert aal1 false and aal2 true, as `advisor_fixes_test` does.
- Live step implied: none.

### F-DBM-13-007 When stranded orders exist, the wrapper deletes the generic order_integrity:health alert, so a configuration_error cause is reported only as stranded_orders

- Severity: info
- Aspect: failure, truth of comments
- Where: supabase/migrations/20260810113500_stranded_order_alert_and_index.sql:102-110 (`public.operations_alerts_derive`), carried unchanged into supabase/migrations/20260914120000_platform_rollup_suppression.sql:273
- Effective: yes (this file's definition is superseded, but the effective body removes the same fingerprint the same way)
- What is wrong: the comment says the generic fingerprint is replaced "with the precise stranded-order condition". The generic alert can carry a different cause (`condition_code configuration_error`, from a failed watchdog run), which the replacement drops; only `safe_evidence.state` keeps it.
- Evidence: on `audit_dbm_13_1`, `operations_alerts_derive_pre_stranded` with an `order_integrity` system in `configuration_error` returned `order_integrity:health` with `condition_code configuration_error`; `operations_alerts_derive` on the same snapshot with `stranded_order_count 2` returned only `order_integrity:stranded_orders`, `condition_code stranded_orders`, evidence `state configuration_error`. `platform:health` was also absent, through the 20260914120000 correlation rule.
- How to reproduce or confirm: the two calls above on a chain clone.
- Impact: a responder sees one critical alert about stranded orders and may not notice that the watchdog itself is failing. After the queue is cleared the generic alert returns under its own fingerprint, so the condition is not lost, only delayed.
- Confidence: confirmed (executed).
- Suggested fix: remove `order_integrity:health` only when its `condition_code` is `failing`.
- Live step implied: a migration apply, if changed.

### F-DBM-13-008 The role-candidate search does not escape LIKE wildcards, so two percent signs satisfy the two-character minimum and match every profile

- Severity: info
- Aspect: inputs
- Where: supabase/migrations/20260810141000_staff_access_directory.sql:28-41 (`public.admin_search_role_candidates`); unchanged in the effective body, supabase/migrations/20260827090000_admin_search_phone_normalization.sql:101-102
- Effective: yes
- What is wrong: `v_query` goes into `ilike '%' || v_query || '%'` unescaped, so `%` and `_` act as wildcards and `%%` passes `length(v_query) < 2` while matching every profile, up to the 50-row cap.
- Evidence: the lines quoted; the function is admin-only (`is_admin()` first, :24-26).
- How to reproduce or confirm: call it as an aal2 admin with `p_query => '%%'`.
- Impact: none beyond intent. Admins already read all profiles through `profiles_select_own_or_staff`.
- Confidence: confirmed (read).
- Suggested fix: escape `\`, `%` and `_` before building the pattern, if the minimum is meant as a bound.
- Live step implied: none.

### F-DBM-13-009 The note migration's header says lazywait-sync does not forward notes; it now sends them as order_details

- Severity: info
- Aspect: truth of comments
- Where: supabase/migrations/20260819120000_order_note_length_limit.sql:19-23 ("`lazywait-sync` does not forward notes today"), :9-10
- Effective: yes (the functions and triggers are this file's; the comment is stale)
- What is wrong: supabase/functions/lazywait-sync/index.ts:340 sends `orderDetails: (order.notes as string | null) ?? null`, and supabase/functions/_shared/lazywait.ts:934 prefixes the comp label. The 280-character bound is therefore now a POS input bound too, with the comp label added in front.
- Evidence: the lines quoted.
- How to reproduce or confirm: read the two files.
- Impact: a reader sizing the limit against the POS is told the POS is not involved.
- Confidence: confirmed (read).
- Suggested fix: none in the migration (history); keep the current rule documented where the limit is owned.
- Live step implied: none.

### F-DBM-13-010 Three trigger-only functions in the resend migration keep EXECUTE for anon and authenticated

- Severity: info
- Aspect: authorization
- Where: supabase/migrations/20260813143000_manual_only_pos_resend.sql:68-85 (`normalize_known_pos_failure_for_manual_resend`), :191-206 (`enforce_customer_manual_resend_limit`), :226-243 (`normalize_manual_pos_sync_notification`); no revoke follows any of them
- Effective: yes (one definition each; on the final chain `has_function_privilege('anon', …, 'execute')` is true for all three)
- What is wrong: the rest of the package revokes client EXECUTE on trigger functions (20260810130000:18-20, 20260812114500:9). These three are `security invoker` and are refused when called directly.
- Evidence: as `anon`, `select public.enforce_customer_manual_resend_limit()` raised `trigger functions can only be called as triggers`.
- How to reproduce or confirm: as above.
- Impact: none; it is an inconsistency an advisor will report.
- Confidence: confirmed (executed).
- Suggested fix: revoke from `public, anon, authenticated` with the next privilege sweep.
- Live step implied: none.

### F-DBM-13-011 A stored source of lazywait survives later manual writes, so source can name the wrong writer

- Severity: info
- Aspect: correctness, truth of comments
- Where: supabase/migrations/20260820110000_branch_availability_snooze.sql:145-150 (`public.normalize_branch_availability`: `new.source := coalesce(new.source, 'manual')`), comment :72-73 ("Who set the current state")
- Effective: yes (one definition)
- What is wrong: an upsert that omits `source` carries the stored value into `NEW`, so after a `lazywait` write every later manual change keeps `source = 'lazywait'`.
- Evidence: on `audit_dbm_13_1` as an aal2 admin, a row inserted with `source 'lazywait'` kept it (`source kept|lazywait|t`); the console's upsert (`src/lib/api.ts:1096-1099`) never sends `source`.
- How to reproduce or confirm: as above, then upsert without `source` and read it back.
- Impact: none today: no POS stock writer exists, so nothing writes `lazywait`. It matters once one does.
- Confidence: confirmed (executed).
- Suggested fix: set `source` explicitly in every writer, or reset it to `manual` when `auth.uid()` is not null.
- Live step implied: none.

## Reconciliation

Reconciler: third session, read-only. All fourteen files of the package were compared byte for byte with the current tree (default-branch tip of 2026-11-24, 50a2241) and are identical there, so "present at the current tip" below is a statement about later migrations, not about these files. File names are cited as the 8-digit date plus name, so this section has no long digit runs. Nothing was executed; every row was settled by reading the quoted lines in both trees, plus arithmetic where stated.

Totals: 7 findings made by both readers (F-DBM-13-001/S001, 002/S002, 003/S005, 005/S003, 008/S011, 010/S009, 011/S006), 4 made only by the first (004, 006, 007, 009), 4 made only by the second (S004, S007, S008, S010), 0 refuted, 1 severity change (S006, low to info). No critical or high finding stands.

| id            | made by | outcome                  | one-line evidence                                                                                                                                                                                                                                                                                                                                                                                                                                                                                 |
| ------------- | ------- | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F-DBM-13-001  | both    | confirmed (medium)       | 20260810_order_modifier_contract.sql:53 `if v_payment_method is distinct from 'cash' then return;`; the last `compute_order_snapshot` (20260924_place_order_variant_availability.sql:866) only checks the modifier is active and linked; no later definition at the tip. Both readers priced the same bypass; effects agree.                                                                                                                                                                      |
| F-DBM-13-S001 | both    | confirmed (medium)       | Same lines as 001; `min_select`/`max_select` appear in no function body other than the contract assert and the add-on importer (grep over the tip, only `admin_select` look-alikes besides). Agrees with 001.                                                                                                                                                                                                                                                                                     |
| F-DBM-13-002  | both    | confirmed (low)          | 20260813_manual_only_pos_resend.sql:149 `v_order.customer_id <> auth.uid()`; the tip's 20261012_cancelled_orders_guard.sql:191 reads `is distinct from`. Superseded, closed.                                                                                                                                                                                                                                                                                                                      |
| F-DBM-13-S002 | both    | confirmed (low)          | Same line 149 and same fix at :191; also the earlier 20260724 copy at :389, which the first read did not name. Agrees with 002.                                                                                                                                                                                                                                                                                                                                                                   |
| F-DBM-13-003  | both    | confirmed (low)          | 20260820_branch_availability_snooze.sql:231-234 `after insert or update` only; no later trigger on DELETE (the only later migrations touching the table add a signal trigger, again insert/update, and revoke grants). Present at the tip.                                                                                                                                                                                                                                                        |
| F-DBM-13-S005 | both    | confirmed (low)          | Same trigger lines; the table comment at :123 says "no write path can escape it". Adds that `branch_id ... on delete cascade` (:80, :119) also removes a deleted branch's events; that addition is correct by the DDL and stands as part of S005.                                                                                                                                                                                                                                                 |
| F-DBM-13-004  | first   | confirmed (low)          | Header 20260820_ops_branch_scoping.sql:20-23 "never ... gate ... integration settings ... nothing else"; 20260917_branch_reference_entries.sql:150 `if not (public.is_admin() or public.is_branch_operator(v_entry.branch_id))` guards the credential reveal. Still so at the tip (only definition of `is_branch_operator`). The fourteen-function count was not re-run; the reveal is the point and is verified.                                                                                 |
| F-DBM-13-005  | both    | confirmed (low)          | 20260820_ops_branch_scoping.sql:184-189 upsert overwrites `branch_id`/`assigned_by`; :208 `delete from public.staff_branch_assignments`; no audit insert in either; no later migration adds one (only an index on `assigned_by` in 20261017_advisor_fixes.sql).                                                                                                                                                                                                                                   |
| F-DBM-13-S003 | both    | confirmed (low)          | Part (a) is 005. Part (b) is real and not in 005: `admin_set_user_role` (20260810_staff_role_administration.sql:104-112) updates the role and audits it but never touches `staff_branch_assignments`; `is_branch_operator` checks role then row, so re-promotion revives the old pin. Stands as S003(b).                                                                                                                                                                                          |
| F-DBM-13-006  | first   | confirmed (low)          | supabase/tests/staff_mfa_aal2_test.sql:36-40 `position('jwt_has_aal2' in pg_get_functiondef(...)) = 0`; `pg_get_functiondef` returns body comments, so a comment satisfies it. Test file identical at the tip.                                                                                                                                                                                                                                                                                    |
| F-DBM-13-007  | first   | confirmed (info)         | 20260810_stranded_order_alert_and_index.sql:102-106 filters out `fingerprint <> 'order_integrity:health'` whenever `stranded_order_count > 0`; same filter at 20260914_platform_rollup_suppression.sql:271-273 at the tip. The pre-stranded derivation emits that fingerprint for `configuration_error` too (20260723 derivation, :708). Condition survives only as `safe_evidence.state`.                                                                                                        |
| F-DBM-13-008  | both    | confirmed (info)         | `ilike '%'                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |     | v_query |     | '%'`unescaped behind a`length(v_query) < 2` guard; effective body is 20260827_admin_search_phone_normalization.sql:102-103 (first read cited 101-102, a one-line offset). Admin-only; no escalation. |
| F-DBM-13-S011 | both    | confirmed (info)         | Same defect; correctly marks the pinned file's body superseded and the behaviour kept at :102-103. Agrees with 008 on severity.                                                                                                                                                                                                                                                                                                                                                                   |
| F-DBM-13-009  | first   | confirmed (info)         | 20260819_order_note_length_limit.sql:21-22 "`lazywait-sync` does not forward notes today"; supabase/functions/lazywait-sync/index.ts:340 `orderDetails: (order.notes ...)` (index.ts:411 at the tip). Stale header in an applied file.                                                                                                                                                                                                                                                            |
| F-DBM-13-010  | both    | confirmed (info)         | The three trigger functions in 20260813_manual_only_pos_resend.sql have no revoke (the file's revokes are at :34, :60, :132, :184 only); no later file revokes them (grep over the tip). A direct call is refused by PostgreSQL.                                                                                                                                                                                                                                                                  |
| F-DBM-13-S009 | both    | confirmed (info)         | Same three functions; agrees with 010.                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| F-DBM-13-011  | both    | confirmed (info)         | 20260820_branch_availability_snooze.sql:145-150 `new.source := coalesce(new.source, 'manual')` keeps a stored value on UPDATE; the only writer path is the console upsert and no function writes `lazywait` (grep of migrations and functions at the tip).                                                                                                                                                                                                                                        |
| F-DBM-13-S006 | both    | downgraded (low to info) | Both defects are real: the stale `source` (as 011) and :176 `v_source := case when auth.uid() is null then 'automatic' else 'manual' end`, which labels a service-role write as automatic. But nothing writes `lazywait`, no edge function writes this table, and no client reads `source`, so the effect is nil today. Info, matching 011.                                                                                                                                                       |
| F-DBM-13-S004 | second  | confirmed (low)          | 20260810_staff_role_administration.sql:94-98 counts `profiles` rows with `role = 'admin'`, not admins who can satisfy `is_admin()` (role and aal2). The guard is the only definition and is unchanged at the tip. Confidence stays "likely": the lockout needs a second admin who never enrolled, which was not driven end to end.                                                                                                                                                                |
| F-DBM-13-S007 | second  | confirmed (info)         | 20260820_branch_availability_snooze.sql:215-217 `ceil(...)::int` with no bound on `snoozed_until` (constraints at :45-62 cover only `reason_code` and `source`). Arithmetic: minutes from now to 9999-01-01 is about 4.19 billion, above the integer maximum of 2.147 billion. The RPC caps at 1440 minutes (20260820_branch_availability_rpcs.sql:45), so only a direct admin write reaches it.                                                                                                  |
| F-DBM-13-S008 | second  | confirmed (low)          | The pinned definition (20260813_..._resend.sql:156-158) is superseded, so "Effective: yes" in S008 should read "behaviour only"; the effective body is 20261022_pos_resend_refund_guards.sql:345, :361, :368, which still inserts a `skipped` row per refused call. No `delete from ... integration_sync_logs` exists in the migrations (a search for `delete from public.otp_challenges` finds its known positive); 20261013_payment_refund_visibility.sql:272 says the table "is never pruned". |
| F-DBM-13-S010 | second  | confirmed (low)          | 20260819_order_note_length_limit.sql:85-98 trims only space, tab, LF, VT, FF, CR, U+00A0 and bounds `char_length` at 280; no control, zero-width or bidi filter anywhere in the migration, in orderNote.ts or in lazywait.ts (searched at the tip). The header at :73-75 already concedes the rarer separators; the unconceded parts are the control and bidi characters and the code-point versus UTF-16 count.                                                                                  |

**What the disagreements say about the package.**

The two reads agree on the one finding that matters (the modifier rule is cash-only, medium) and on every superseded or hygiene point, and neither contradicts the other on any fact, so the package is stable under a second look. The gaps are all in the margins of the same files: the first read found three truth-of-comment or test-strength defects (004, 006, 009) and one alert-shadowing detail (007), which come from reading what the header says against what later code does and from mutating a suite; the second found the operational and input defects that need a role-sequence or a boundary value to see (S003(b) re-promotion, S004 last-admin lockout, S007 integer overflow, S008 unthrottled logging, S010 control characters). Both sets stand under their own ids: 004, 006, 007 and 009 under their first-read ids, and F-DBM-13-S003 (part b), S004, S007, S008 and S010 under their F-DBM-13-S ids, with S005's branch-cascade point folded into S005. The only judgement difference is severity on the `source` column (011 info, S006 low), settled at info. S008 is the one second-read entry that needs a correction of record: its behaviour is live, but the cited pinned function is not the effective one. The package's real exposure is therefore one money-path gap (no card-path cardinality check) plus audit-completeness gaps around branch assignment and availability, none of them an access-control escalation at the tip.
