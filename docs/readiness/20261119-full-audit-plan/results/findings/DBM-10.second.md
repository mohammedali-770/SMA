# DBM-10 second read: findings

Second, independent read of package DBM-10 (six migrations dated 2026-07-24), lenses PLAN.md 5.1 on every line and 5.2 for the SQL. Pinned tree: `fe53628`. Current tree compared: `50a2241` (default-branch tip of 2026-11-24).

Method. Every line of the six files was read from disk in one consecutive range per file. The effective (last) definition of each object was read from the local chain template `sma_chain_template` (never modified), and anything that could be executed was run on a throwaway clone (`audit_dbm_10_s1`, dropped afterwards), inside transactions that were rolled back. The harness stubs `auth.uid()`, `current_app_role()` and `jwt_has_aal2()`, so results about the AAL2 half of `is_admin()` and `is_staff()` are not claimed.

Independence note. I did not open, list or read any finding or coverage file of another reader. Once, near the end, I ran a directory listing of the top level of `results/` by mistake when checking my clone was gone; it printed three entry names (`INTERIM.md`, `coverage`, `cross`) and nothing else, and no finding content was seen.

All six files are byte-identical in the current tree, so for every finding about them the line numbers below are the same in both trees. Where a finding depends on a later migration, the "Fixed since" field says so.

Overall picture. Five of the six files were superseded in part by later migrations, and several defects below are the first versions of bodies that later migrations already corrected. Those are recorded with `Effective: no` because the first versions ran in Production from the 2026-07-29 apply until their replacements (`docs/MIGRATIONS.md` lines 1426-1433), and because the corrections are the evidence. No critical or high finding.

### F-DBM-10-S001 Owner check in the first `request_customer_pos_resend` passes for an order with no owner

- Severity: low
- Aspect: Authorization; Correctness (NULL logic)
- Where: `supabase/migrations/20260724120000_order_confirmation_state_machine.sql:389` (function `public.request_customer_pos_resend(uuid)`, lines 373-443)
- Effective: no (redefined by `20260813143000_manual_only_pos_resend.sql`, then `20261012120000_cancelled_orders_guard.sql:191`; the last definition is NULL-safe)
- What is wrong: the ownership test is `if not found or v_order.customer_id <> auth.uid() then raise ...`. When the order exists, `not found` is false, and when `customer_id` is NULL the comparison is NULL, so `false or NULL` is NULL and plpgsql treats the `if` as not taken. Any signed-in caller therefore passed the owner gate for an order whose `customer_id` is NULL. `orders.customer_id` is nullable and is set to NULL by `on delete set null` when a profile is deleted (`20260707120500_orders.sql:15`).
- Evidence: line 389 reads `if not found or v_order.customer_id <> auth.uid() then`. The later fix is `20261012120000_cancelled_orders_guard.sql:191`: `if not found or v_order.customer_id is distinct from auth.uid() then raise exception 'Order not found' using errcode='P0002'; end if;`, and its header (lines 29-32) records the same defect. On a clone of the chain I installed the first body from this file (lines 373-443) in a rolled-back transaction, created an order with `customer_id` NULL in `dead_letter`, and called it as a second, unrelated authenticated user: the result was `{"state": "sending_to_branch", "outcome": "accepted"}` and the order row changed to `pending` with `pos_customer_retry_count = 1`. The same call against the effective function raised `Order not found`.
- How to reproduce or confirm: local only. Clone `sma_chain_template`, run lines 373-443 of this file, insert an order with a NULL customer in `dead_letter` with no ref and no phase marker, set `test.auth_uid` to any other profile, `set local role authenticated`, call `public.request_customer_pos_resend(<order id>)`. Roll back.
- Impact: while the first body was live (from the 2026-07-29 apply until the 2026-08-13 and 2026-10-12 redefinitions), a signed-in user who knew the UUID of an orphaned, proven-not-sent paid order could spend its three resends and so enrol it for an automatic refund, and read its derived state. UUIDs are not guessable and the set of orphaned orders is small, so exposure was narrow.
- Confidence: confirmed (reproduced against the original body; fix read in the later file)
- Suggested fix: none needed for the effective code. Note for future reviews: every `<>` or `=` against `auth.uid()` in an authorization test should be `is distinct from` or `is not distinct from`.
- Live step implied: none
- Fixed since the pinned commit: yes, already fixed inside the pinned tree at `20261012120000_cancelled_orders_guard.sql:191`; unchanged in the current tree (`20261022120000_pos_resend_refund_guards.sql:342`)

### F-DBM-10-S002 Address landmark rule: server accepts invisible and Unicode whitespace, and the stored value is trimmed with a narrower set than the one that was tested

- Severity: low
- Aspect: Inputs; Truth of comments and names; Correctness
- Where: `supabase/migrations/20260724170000_require_address_description.sql:35-46` (`address_description_is_usable`, superseded) and `:74` (`new.description := btrim(new.description);`, effective); effective predicate at `supabase/migrations/20261005120000_server_input_bounds.sql:326-337`
- Effective: yes for the trigger body and for the Unicode gap; no for the original tab-and-newline gap (fixed by `20260802120000_address_description_trim_all_whitespace.sql`)
- What is wrong: three separate things. (1) The first predicate used `btrim(p_description)`, whose default character set is a single space, while its comment says it removes "spaces/tabs/newlines"; a landmark of five tabs or newlines passed. That was fixed on 2026-08-02. (2) The effective predicate trims `E' \t\r\n\f\x0B'` only, so a description made of five no-break spaces, five zero-width spaces, five ideographic spaces or five right-to-left marks is "usable" on the server although the mobile rule (`apps/mobile/src/features/order/locationDescription.ts`, which says the backend "mirrors" it) uses JavaScript trimming and rejects at least the no-break and ideographic spaces. (3) The trigger stores `btrim(new.description)`, which trims spaces only, so leading and trailing tabs and newlines that the predicate ignored when measuring are kept in the stored row, contradicting the comment on line 73 ("Store the trimmed value so no row carries padding the client would show").
- Evidence: effective function on the clone: `select public.address_description_is_usable(repeat(U&'\00A0',5))` returns true; the same for U+200B, U+3000 and U+200F; five tabs returns false. Insert of `E'\n\nnear the mosque\n\t'` into `public.addresses` stored `[<LF><LF>near the mosque<LF><TAB>]` (19 characters). Line 74 of this file is `new.description := btrim(new.description);`; line 336 of `20261005120000_server_input_bounds.sql` is `and char_length(btrim(p_description, E' \t\r\n\f\x0B')) >= 5`.
- How to reproduce or confirm: local only; the two statements above in a rolled-back transaction on a clone, after inserting a profile for the foreign key.
- Impact: a customer (or a direct PostgREST insert) can satisfy the "landmark required" rule with invisible text, and stored landmarks can carry stray control whitespace into the kitchen ticket and the courier view. No money or access impact. Five dots or five identical letters also pass, so the server rule can only ever be a floor.
- Confidence: confirmed
- Suggested fix: use one trim set in both the predicate and the stored value, and add the Unicode space separators and zero-width and bidi format characters to it, with a test that pairs each with the mobile rule.
- Live step implied: a migration that redefines two function bodies, owner-approved apply; no data is touched
- Fixed since the pinned commit: partly (original tab and newline gap fixed by `20260802120000`, inside the pinned tree); the Unicode and storage gaps are unchanged in the current tree (same files, same lines)

### F-DBM-10-S003 Every rejected customer resend writes a permanent log row, with no throttle and no retention

- Severity: low
- Aspect: Failure; Data; Concurrency (abuse)
- Where: `supabase/migrations/20260724120000_order_confirmation_state_machine.sql:401-404` (rejection log insert in `request_customer_pos_resend`); the same pattern persists in the effective body at `supabase/migrations/20261012120000_cancelled_orders_guard.sql` and in the current tree at `20261022120000_pos_resend_refund_guards.sql:346,362,369`
- Effective: yes (the pattern, not this exact body)
- What is wrong: each call by the order's owner that is not eligible inserts one `integration_sync_logs` row (`'resend_rejected_' || v_elig`) before returning, and nothing limits how often it can be called. No retention routine in the chain touches `integration_sync_logs`: `20260720120000_lazywait_sync_scheduler.sql:65-66` states for its own prune that the table is "NEVER touched", and no function in the chain deletes from it.
- Evidence: on the clone, 2000 calls to the effective `request_customer_pos_resend` on one pending order by its owner produced 2000 rows, all `resend_rejected_not_failed`, averaging 160 bytes each before index overhead. Search for a deleter: `select proname from pg_proc where prosrc ~* '(delete\s+from|truncate)\s+(table\s+)?(public\.)?integration_sync_logs'` returned no rows, and the same style of search for `delete from public.order_integrity_runs` returned `prune_operational_run_history`, so the search works. `docs/SECURITY_REVIEW.md:265` lists a retention policy for this table as an open item.
- How to reproduce or confirm: local only; the loop above in a rolled-back transaction.
- Impact: one signed-in customer can grow a table that is read by the Lazywait monitor and the watchdog without bound, and each call also takes a row lock on the caller's own order. Cost is storage and slower monitor queries rather than data exposure.
- Confidence: confirmed (rows written); impact on production volume is likely, not measured
- Suggested fix: write the rejection log only when the reason changes, or at most once per order per minute, and add `integration_sync_logs` to the retention job.
- Live step implied: migration (function body and retention), owner-approved apply
- Fixed since the pinned commit: no (current tree still inserts per rejected call, `20261022120000_pos_resend_refund_guards.sql:362`)

### F-DBM-10-S004 `admin_list_orders` has no caller, returns every order with customer name, phone, address and notes, and has no default limit

- Severity: low
- Aspect: Dead and duplicate code; Data; Authorization
- Where: `supabase/migrations/20260724200000_order_read_contracts.sql:132-173` (`public.admin_list_orders(integer)`); limit expression at line 166
- Effective: yes (never redefined; present in the chain template with `execute` for `authenticated`)
- What is wrong: the function is gated on `is_staff()` but calls with the default `p_limit` NULL return the whole table in one `jsonb`, including `customer_name`, `customer_phone`, `notes` and `address_snapshot`. The client no longer calls it: `src/lib/api.ts:897-904` says "There is deliberately no `list()` here any more. It read `admin_list_orders` ... without a limit it returned every order (63 MB at 50 000 orders)", and `src/context/consoleLoadWiring.test.ts:81` asserts the string is absent from the client. The database object was left behind.
- Evidence: line 166 `limit case when p_limit is null then null else greatest(1, p_limit) end`. A search of the tree for callers (`grep -rIn admin_list_orders` outside migrations, tests and docs) finds only comments and that test. Positive control: the same search for `admin_list_orders_with_items` finds its real caller at `src/lib/api.ts:948`. On the clone, `admin_list_orders(null)` and `admin_list_orders(-5)` both execute for an admin (empty table, no error).
- How to reproduce or confirm: as above; `select has_function_privilege('authenticated','public.admin_list_orders(integer)','execute')` returns true.
- Impact: an extra PII-returning entry point for any administrator or accountant session at AAL2 (and for any client that script-calls it), kept alive only by two tests. It also means a mistaken future caller reintroduces the 63 MB response.
- Confidence: confirmed
- Suggested fix: drop the function, or at least cap `p_limit` and remove the PII columns; update `order_read_contracts_test.sql` (lines 307-317) accordingly.
- Live step implied: migration, owner-approved apply
- Fixed since the pinned commit: no (no drop in the current tree)

### F-DBM-10-S005 Two statements that the resend budget and POS internals are hidden from customers are contradicted by the grants

- Severity: low
- Aspect: Truth of comments and names; Data
- Where: `supabase/migrations/20260724120000_order_confirmation_state_machine.sql:67-69,313-315` (claims); `:96-97` (grant of `customer_pos_resend_limit()` to `authenticated`); `supabase/migrations/20260724200000_order_read_contracts.sql:43-46` (claim), `:59-69` (column grant), `:325-332` (wrapper projection)
- Effective: yes
- What is wrong: the state-machine header says the budget of three "is deliberately not disclosed to the customer in any payload" and that the RPC collapses every ineligible outcome "so the 3-attempt budget is not disclosed in any client-visible payload". The read-contract header says POS and integration diagnostics and refund internals are "no longer selectable". But the customer column grant includes `pos_customer_retry_count`, `lazywait_ref`, `sync_blocked_reason`, `sync_next_attempt_at`, `pos_create_attempted_at`, `lazywait_sync_state` and `refund_state`; the wrapper `place_customer_order` returns the same fields; and `customer_pos_resend_limit()` is executable by `authenticated`, so a customer can read both the count and the limit.
- Evidence: line 68 `-- the client. The budget (3) is deliberately not`; line 97 `grant execute on function public.customer_pos_resend_limit() to authenticated, service_role;`; lines 65-68 of the 200000 file list the columns. On the clone as `authenticated`: `select public.customer_pos_resend_limit()` returns 3 and `has_column_privilege('authenticated','public.orders','pos_customer_retry_count','select')` is true.
- How to reproduce or confirm: as above.
- Impact: low. The client genuinely needs these columns to mirror `customer_order_state`, and knowing that three attempts exist harms nobody. The harm is a documented design property that is false: a reviewer relying on it, or a store-review answer about data minimisation, would be wrong. `sync_blocked_reason` and `lazywait_ref` are internal values shown to the customer's own session.
- Confidence: confirmed
- Suggested fix: correct the two headers and `docs/ORDER_CONFIRMATION_FLOW.md`; if the budget really should be hidden, expose a derived `resends_remaining` boolean instead of the counter and revoke `customer_pos_resend_limit()` from `authenticated`.
- Live step implied: none for the wording; a migration if the grant is narrowed
- Fixed since the pinned commit: no (grant unchanged, `customer_pos_resend_limit` still executable by `authenticated`)

### F-DBM-10-S006 The refund ledger table, with provider references and the lease token, is readable by every staff session; a comment says the references are never exposed

- Severity: low
- Aspect: Data; Authorization; Truth of comments
- Where: `supabase/migrations/20260724120000_order_confirmation_state_machine.sql:158-162` (`revoke all`, policy `order_refunds_staff_read`, `grant select ... to authenticated`); claim at `:739-740` and `:761`
- Effective: yes (no later migration narrows the grant)
- What is wrong: `list_failed_order_refunds` is described as returning "Safe fields only: no phone, no card data, no provider payloads, no full charge references" and "Fingerprint only; the full provider reference is never exposed". But the table itself is selectable by `authenticated` with the policy `is_staff()`, and the grant is table-wide, so any administrator or accountant session can read `charge_ref`, `provider_ref`, `idempotency_key` and `claim_token` of every refund through the REST interface. No client reads the table: `grep` for `from('order_refunds')` in `src` and `apps` finds nothing.
- Evidence: line 162 `grant select on public.order_refunds to authenticated;`; lines 739-740 and 761 as quoted. On the clone, `has_column_privilege('authenticated','public.order_refunds','claim_token','select')` and the same for `charge_ref` are true and the only policy is `order_refunds_staff_read` on `is_staff()`.
- How to reproduce or confirm: the two catalog queries above.
- Impact: low. `finalize_order_refund` and `claim_order_refund` are `service_role` only (verified: `authenticated` execute is false), so the lease token cannot be replayed from a staff session, and an accountant may legitimately see charge references. The defect is an unused privilege that is wider than the documented contract and includes a fencing secret.
- Confidence: confirmed
- Suggested fix: grant `select` on explicit safe columns (or none, given nobody reads the table), or change the comment.
- Live step implied: migration (grants only), owner-approved apply
- Fixed since the pinned commit: no

### F-DBM-10-S007 The 9-argument resend eligibility predicate has no caller but is still granted, and only a test keeps it alive

- Severity: info
- Aspect: Dead and duplicate code; Tests
- Where: `supabase/migrations/20260724120000_order_confirmation_state_machine.sql:316-357` (`customer_pos_resend_eligibility`), tests at `supabase/tests/order_confirmation_state_machine_test.sql:191-231`
- Effective: yes (it exists; nothing calls it)
- What is wrong: since `20260813143000_manual_only_pos_resend.sql` the live rule is `customer_manual_pos_resend_eligibility` (8 arguments, no automatic-retry arm). The old function remains executable by `authenticated` and `service_role`, and the paired test asserts the old rule, including the `auto_retry_pending` arm that no longer exists in the live one. A reader or a test that trusts the name tests a rule that does not run. `docs/MIGRATIONS.md:2887` already records it as superseded.
- Evidence: `select proname from pg_proc where prosrc ilike '%customer_pos_resend_eligibility%' and proname <> 'customer_pos_resend_eligibility'` returned no function (positive control: the same query for `order_refund_due` returned `set_order_refund_enrollment` and `guard_order_progress_refund`).
- How to reproduce or confirm: as above.
- Impact: none beyond maintenance risk; it is a pure function that reads no rows.
- Confidence: confirmed
- Suggested fix: drop it and move the test's assertions onto the live predicate.
- Live step implied: migration, owner-approved apply
- Fixed since the pinned commit: no

### F-DBM-10-S008 The documented historical-remediation procedure ends with a statement that fails, and its header points at the wrong section

- Severity: low
- Aspect: Truth of comments and names; Failure
- Where: `docs/ORDER_CONFIRMATION_FLOW.md:1652,1684` (current tree `:1732`); `supabase/migrations/20260724130000_loyalty_reason_no_order_number.sql:43` (pointer); `supabase/migrations/20260724190000_loyalty_reason_history_safe.sql:74-75` (the drop)
- Effective: yes (the document is current; the constraint no longer exists)
- What is wrong: `20260724190000` drops `loyalty_transactions_reason_no_order_number`, but the document still says "A `NOT VALID` CHECK constraint is the backstop for future writes" (line 1652) and gives the owner a remediation script whose last step is `validate constraint loyalty_transactions_reason_no_order_number;` (line 1684). Separately the 130000 header tells the reader to look in "docs/ORDER_CONFIRMATION_FLOW.md §11" for the statement; §11 is "Known gaps" (line 2579) and the statement is in §10a (line 1633).
- Evidence: on the clone, `select count(*) from pg_constraint where conname='loyalty_transactions_reason_no_order_number'` returned 0 and `alter table public.loyalty_transactions validate constraint loyalty_transactions_reason_no_order_number;` failed with `constraint ... does not exist`. The migration `20260724130000` line 43 reads `-- action — see docs/ORDER_CONFIRMATION_FLOW.md §11 for the exact statement and`.
- How to reproduce or confirm: the two commands above.
- Impact: when the owner runs the approved remediation of the customer-readable historical rows (which still carry the internal order number, by design; `docs/MIGRATIONS.md:3046`: "still present, unmodified"), the update succeeds and the final step errors; an operator may read the error as a failed remediation. Whether the remediation has been run in Production is unknown to me.
- Confidence: confirmed
- Suggested fix: remove the validate step and the backstop sentence from the document and fix the section pointer.
- Live step implied: none for the fix; the remediation itself is a separate owner-approved Production data write
- Fixed since the pinned commit: no (the line is still in the current document at `:1732`)

### F-DBM-10-S009 Two migration headers state things the code does not do

- Severity: info
- Aspect: Truth of comments and names
- Where: `supabase/migrations/20260724180000_tap_reference_order_opaque.sql:5-6`; `supabase/migrations/20260724120000_order_confirmation_state_machine.sql:50,107-108,119`
- Effective: yes (comments only)
- What is wrong: (a) the Tap file says "Migration 20260724130000 already replaced the Tap charge description with a constant"; that migration is the loyalty-reason change and contains no payment text; the constant description lives in `supabase/functions/payment-initiate/index.ts` (`description: 'Spicy Meal order'`). (b) The refund header calls `order_refunds` an "append-only refund attempt ledger", but rows are updated in place by `claim_order_refund` and `finalize_order_refund` (lines 669-673 and 706-717 of the same file) and cascade-deleted with their order (line 119, `on delete cascade`), so it is neither append-only nor independent of order deletion.
- Evidence: line 5 of the Tap file reads `-- Tap as `reference.order`. Migration 20260724130000 already replaced the Tap charge`; `grep -in tap` over the 130000 file finds no match.
- How to reproduce or confirm: as above.
- Impact: a reader audits the wrong file for a payment property; a reader assumes the refund ledger survives order deletion, which matters if an order is ever hard-deleted.
- Confidence: confirmed
- Suggested fix: correct the two comments; decide whether the refund ledger should instead reference orders with `on delete restrict`.
- Live step implied: none
- Fixed since the pinned commit: no

### F-DBM-10-S010 `caller_can_read_order` was created executable by `anon`

- Severity: info
- Aspect: Authorization (function grants)
- Where: `supabase/migrations/20260724200000_order_read_contracts.sql:100` (`revoke all on function public.caller_can_read_order(uuid) from public;`)
- Effective: no (closed by `20260729091000_caller_can_read_order_anon_revoke.sql`; the clone shows `anon` execute false)
- What is wrong: on this project `revoke ... from public` does not remove `anon`, so the `SECURITY DEFINER` predicate stayed callable by the anonymous role. Every other function in the same migration was revoked from `public, anon`.
- Evidence: line 100 as quoted; the later file's header states the omission and that exposure was none because `auth.uid()` is NULL for anon, so the predicate is false for every id. I confirmed the body: `o.customer_id = auth.uid() or public.is_staff()` cannot be true for `anon`.
- How to reproduce or confirm: `select has_function_privilege('anon','public.caller_can_read_order(uuid)','execute')` returns false on the chain.
- Impact: none (no disclosure of existence or contents).
- Confidence: confirmed
- Suggested fix: none; already fixed.
- Live step implied: none
- Fixed since the pinned commit: yes, inside the pinned tree (`20260729091000`)

### F-DBM-10-S011 Re-applying section 1 of the read-contract migration on a later database silently removes columns the customer app needs

- Severity: info
- Aspect: The migration as a file (idempotence)
- Where: `supabase/migrations/20260724200000_order_read_contracts.sql:53-69`
- Effective: yes (only if the file is ever re-run)
- What is wrong: a table-level `revoke select on public.orders from authenticated` also removes every column-level grant, and the `grant select (...)` that follows lists only the 24 original columns. Columns granted by later migrations (`notes`, `is_comped`, `comp_discount_amount`) are lost.
- Evidence: on the clone, in a rolled-back transaction, running lines 53-69 changed the count of `SELECT` column grants for `authenticated` on `orders` from 27 to 24, and `has_column_privilege` became false for those three columns.
- How to reproduce or confirm: as above.
- Impact: none today, because migrations are applied once by name. It would matter for a repair or a disaster-recovery replay of the files out of order.
- Confidence: confirmed
- Suggested fix: none required; note it in `docs/MIGRATIONS.md` next to the replay guidance.
- Live step implied: none
- Fixed since the pinned commit: no (file unchanged)

### F-DBM-10-S012 The staff change feed writes an event for every update of an order, which is more than its comments say

- Severity: info
- Aspect: Concurrency; Truth of comments
- Where: `supabase/migrations/20260724200000_order_read_contracts.sql:377-402` (trigger `emit_orders_change_event` is `after insert or update`, with no column or change filter); comment at `src/context/AppContext.tsx:705-706` ("Every order INSERT and every status advance writes an `order_change_events` row")
- Effective: yes (the trigger function body is unchanged by `20260810130000_security_performance_hardening.sql`, which only revokes client execute on it, lines 18-20)
- What is wrong: the trigger fires on every `UPDATE` of `public.orders`, including worker bookkeeping that changes no status. The retention rule only runs when the inserted id is a multiple of 500 (`if v_event_id % 500 = 0`), and only deletes rows older than a day.
- Evidence: on the clone, one insert and three non-status updates (`sync_last_error` twice and `updated_at`) produced four events (`insert,update,update,update`). The staff console throttles its refetch to one per three seconds (`src/context/AppContext.tsx:54`), so the user-visible effect is bounded.
- How to reproduce or confirm: as above.
- Impact: write amplification on the hottest table and a larger signal table than the comment implies; no data exposure (rows hold an order id and an event kind only).
- Confidence: confirmed (behaviour); production volume unknown
- Suggested fix: add a `when` clause or compare `old.status` and the few columns the console shows, or correct the comment.
- Live step implied: migration, owner-approved apply
- Fixed since the pinned commit: no

## What I checked and found sound

- `order_refunds` unique indexes: `order_refunds_one_active_uq` counts `succeeded` as occupying the slot, so a refund cannot be issued twice; the deterministic idempotency key `refund_<order id without dashes>` collides on the unique index instead of opening a second row (the later retry path is a different migration).
- `enforce_refund_state_transition`: every transition the later code needs (`none` to `pending`, `pending` to `processing` or `failed`, `processing` to `refunded`, `failed` or `pending`, `failed` to `processing` or `pending`) is allowed and `refunded` is terminal. It fires only when `refund_state` is named in the `SET` list, which is correct because the enrollment trigger only moves `none` to `pending`, a legal step.
- `claim_order_refund` and `finalize_order_refund` first versions: unqualified column names do not collide with the `returns table` output names (checked name by name); both are `service_role` only. The first `claim` had no lease expiry; a later migration adds `expire_stale_order_refund_claims`, which the chain's `invoke_payment_refund_processor` calls, and the `payment-refund-worker` cron job (every five minutes) runs that driver.
- `pos_confirmation_channel_active`, `order_refund_due` and the first `customer_order_state` agree with each other on which orders are in the gate; the refund gate needs a spent budget, no stored ref, no phase marker and a proven-failed state, and `enforce_customer_manual_resend_limit` (later) turns `failed` with a spent budget into `dead_letter` so the refund gate is reachable under the manual-only rule.
- Money units: `order_refunds.amount` and `payment_records.amount` are both `numeric(10,2)` in riyals and `orders.total` is `numeric`; no halala conversion is involved in this package.
- `text_has_internal_order_number` matches `SM-[0-9]{4}-[0-9]{4,}`, which matches the generated shape `SM-<year>-<6 or more digits>`; the redaction is case-sensitive, and a lower-case `sm-` typed by an administrator is not redacted (administrator-typed text only, and the generator is upper-case).
- `set_loyalty_safe_reason` after `20260724190000`: normalises on insert and on a real reason change only. I ran the effective `loyalty_safe_reason` over earn-pending, expiry, adjustment and null inputs and the results are as designed.
- `tap_begin_payment_attempt`: gated to `service_role`, row-locks the order, reuse and expiry logic correct, opaque reference `ORD-` plus 12 hex characters of the order id (48 bits, as the header says). The function no longer exists in the chain (dropped by `20261003120000_moyasar_only_payments.sql`), so `Effective: no` for everything in that file. Note that the reuse path returns a stored attempt whatever mode the caller asked for; the caller must compare `mode`.
- `caller_can_read_order` and the two rewritten policies preserve the previous meaning (own order or staff); I enumerated all policies, views and invoker functions that reference `orders` and found none that would now fail for lack of a column grant.
- The staff and customer clients select only granted columns (`apps/mobile/src/lib/orderSelect.ts`, `payment-verify`, `payment-initiate`), so the column narrowing does not break the callers I could find.
- Recorded fingerprints: `docs/MIGRATIONS.md:9771` records for the first `finalize_order_refund` body a content hash `0d64407adc77` and an md5(prosrc) of `522174f64e77` (1 481 characters); recomputed from `20260724120000...sql` lines 699-733 on the stated bases, both match. The citation `20260724120000:519-556` for `open_order_refund_record` (`docs/MIGRATIONS.md:7752`) matches the function's lines. The git blob ids in the ledger match all six files.
- No `\u` escapes and no non-ASCII characters outside comments and one `comment on` string literal.

## What I could not verify

- The AAL2 half of `is_admin()` and `is_staff()`, because the local harness stubs `jwt_has_aal2()` to true.
- Whether the historical loyalty rows that still carry an internal order number have been remediated in Production (a live read is outside this audit).
- Whether the production cron jobs are enabled and healthy (the cron list read here is the local chain's, not Production's).
- Behaviour of Supabase Realtime row-level filtering for `order_change_events`; only the SQL side was read.
