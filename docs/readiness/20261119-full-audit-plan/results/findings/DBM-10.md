# DBM-10 findings

Package: six migrations, read in full from the pinned working copy:

- `20260724120000_order_confirmation_state_machine.sql` 1-260, 261-520, 521-780
- `20260724130000_loyalty_reason_no_order_number.sql` 1-133
- `20260724170000_require_address_description.sql` 1-92
- `20260724180000_tap_reference_order_opaque.sql` 1-154
- `20260724190000_loyalty_reason_history_safe.sql` 1-80
- `20260724200000_order_read_contracts.sql` 1-220, 221-435

Executed on one local clone of `sma_chain_template` (`audit_dbm_10_1`, dropped
afterwards). Every probe ran inside `begin ... rollback`; superseded bodies
were installed under new names (`dbm10_resend`, `dbm10_pco`, `dbm10_claim`,
`dbm10_fin`) so the chain's effective objects were never replaced.

Effective state (grep over all of `supabase/migrations`, then confirmed on the
clone): see `results/notes/schema-state/DBM-10.md`. In short, the effective
definitions still owned by this package are `customer_pos_resend_limit`,
`customer_pos_resend_window`, `pos_confirmation_channel_active`,
`customer_pos_resend_eligibility` (dead), `order_refund_due`,
`enforce_refund_state_transition`, `list_failed_order_refunds`, the
`order_refunds` table, its indexes and policy, `text_has_internal_order_number`,
`loyalty_safe_reason`, `set_loyalty_safe_reason` (20260724190000),
`admin_list_orders` (dead), `emit_order_change_event` and the
`order_change_events` table. Everything else is redefined or dropped later.

Money path: `place_customer_order` is defined here (superseded by
`20261005120000` then `20261012120000`). Its body is a pass-through over
`place_order`, so the worked orders below were run through THIS file's body
(`dbm10_pco`) against the chain's effective `place_order`, as `authenticated`,
on the seed branch `b0000000…001` (delivery fee 15.00, minimum 40.00) and
product `a0000000…001` at 32.00, VAT 15 % inclusive, 1 point per riyal, 0.10
per point redeemed, loyalty pickup-only:

| Order                                     | Inputs                                     | Hand arithmetic                                                                                                                                                                   | Server result                                                                                                             |
| ----------------------------------------- | ------------------------------------------ | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------- |
| A pickup                                  | 2 x 32.00                                  | subtotal 64.00; total 64.00; VAT 64 x 15/115 = 8.3478, 8.35; earns floor(64) = 64 pending                                                                                         | subtotal 64.00, total 64.00, VAT 8.35, earned 64 (`earn_pending` 64)                                                      |
| B delivery                                | 2 x 32.00, address in zone                 | 64.00 + 15.00 = 79.00; VAT 79 x 15/115 = 10.3043, 10.30; no loyalty (pickup-only)                                                                                                 | total 79.00, fee 15.00, VAT 10.30, earned 0                                                                               |
| D pickup, coupon + loyalty                | 2 x 32.00, `SEEDPCT15`, 100 points         | coupon 15 % of 64 = 9.60; points 100 x 0.10 = 10.00; total 64 - 9.60 - 10.00 = 44.40; VAT 44.40 x 15/115 = 5.7913, 5.79; earns floor(44.40) = 44 pending; balance 500 - 100 = 400 | discount 9.60, loyalty 10.00, total 44.40, VAT 5.79, earned 44, balance 400                                               |
| C comp member, coupon + loyalty requested | same as D, caller is an active comp member | comp covers 64.00; coupon and redemption not applied; total 0.00; VAT 0.00; earns 0; balance unchanged 500                                                                        | comp 64.00, is_comped true, discount 0.00, loyalty 0.00, total 0.00, VAT 0.00, earned 0, balance 500, payment_status paid |

All four agree. The wrapper's projection omits `is_comped` and
`comp_discount_amount`; the effective wrapper is in another package.

No critical or high finding.

### F-DBM-10-001 request_customer_pos_resend let any signed-in caller re-queue an orphaned order, and re-queued cancelled orders

- Severity: low
- Aspect: authorization, correctness, state machines
- Where: supabase/migrations/20260724120000_order_confirmation_state_machine.sql:388-393 (`request_customer_pos_resend`, `if not found or v_order.customer_id <> auth.uid() then`) and :395-429 (no `orders.status` test before the re-queue update)
- Effective: no (redefined by 20260813143000 with the same test, then fixed by 20261012120000:189, `customer_id is distinct from auth.uid()`, and a cancelled-order refusal at :192-201; applied live 2026-11-14 per docs/MIGRATIONS.md:1773)
- What is wrong: `customer_id <> auth.uid()` is NULL when `orders.customer_id` is NULL (ON DELETE SET NULL after an account deletion, 20260707120500_orders.sql:15), and `IF NULL` does not raise, so the owner check passed for any authenticated caller. Separately the body never looked at `status`, so a cancelled order in a proven-not-sent failed state was re-queued to the kitchen.
- Evidence: on `audit_dbm_10_1`, this file's body installed as `dbm10_resend`; an order with `customer_id = null`, `lazywait_sync_state = 'failed'`, called by an unrelated user, returned `{"state": "sending_to_branch", "outcome": "accepted"}`; the caller's own `status = 'cancelled'` order returned the same. The effective function on the same orphaned order raised `Order not found`.
- How to reproduce or confirm: script in the auditor's scratchpad `dbm10_t4.sql`: clone the template, install lines 373-443 under a new name, create the two orders, `set local role authenticated` with `test.auth_uid` set, call both.
- Impact: between 2026-07-29 and 2026-11-14 a signed-in customer who knew an orphaned order's UUID could spend its resend budget and send it to the branch; UUIDs are not enumerable, so practical exposure was small. A cancelled order could be sent to the kitchen by its own customer.
- Confidence: confirmed (executed); already recorded and fixed by the project (20261012120000 header lines 25-31).
- Suggested fix: none needed now; the effective body is correct. Keep the NULL-safe form in any future redefinition.
- Live step implied: none.

### F-DBM-10-002 A failed refund moved back to pending on the order opens no new refund attempt; the comment promising one is false

- Severity: low
- Aspect: correctness, state machines, truth of comments
- Where: supabase/migrations/20260724120000_order_confirmation_state_machine.sql:141-145 (`-- A 'failed' row does not occupy the slot, so an operator-driven retry can open a fresh attempt.`), :139-140 (`order_refunds_idem_uq` on `idempotency_key`), :549 (`'refund_' || replace(new.id::text, '-', '')`), :553 (`on conflict do nothing`), :586 (guard permits `failed -> pending`)
- Effective: yes (the unique index and transition guard are only defined here; the effective `open_order_refund_record` in 20261018120000:262 keeps the same deterministic key and `on conflict do nothing`, and its comment at :274 still says it opens a row on `none/failed -> pending`)
- What is wrong: the idempotency key is fixed per order and globally unique, and the failed ledger row keeps it, so the only order-side retry the transition guard allows (`failed -> pending`) inserts nothing. The order then reads `refund_state = 'pending'` (customer state `final_failure_refund_pending`) while no `order_refunds` row is `pending`, so no worker claim can ever pick it up.
- Evidence: on `audit_dbm_10_1` (`dbm10_t1.sql`): a paid pickup order driven to `dead_letter` with 3 retries enrolled one `pending` row `refund_2222…`, amount 57.50; after the ledger row and order were moved to `failed`, `update orders set refund_state='pending'` left the order `pending` and `order_refunds` holding only `failed | 1`. No client code or migration sets an order from `failed` to `pending` (grep of supabase, src, apps for `refund_state.*'pending'` assignments found only the enrolment triggers).
- How to reproduce or confirm: as above on a template clone.
- Impact: an operator following the comment would believe a retry was queued; the customer would be told a refund is in progress indefinitely. A real manual retry has to edit the ledger row instead, which the comment does not say.
- Confidence: confirmed (executed). Whether the effective watchdog (R18 `REFUND_STUCK`, 20261016120000) flags an order-pending/no-row mismatch was not checked here.
- Suggested fix: either remove `failed -> pending` from the order transition guard and correct the comments, or make a deliberate retry re-open the existing ledger row rather than insert.
- Live step implied: a migration apply if the guard or trigger changes.

### F-DBM-10-003 The "retry budget is never disclosed to the customer" claim is false

- Severity: low
- Aspect: truth of comments, data
- Where: supabase/migrations/20260724120000_order_confirmation_state_machine.sql:68-69, :313-315, :368-369 (claims); :96-97 (`grant execute on function public.customer_pos_resend_limit() to authenticated, service_role`); supabase/migrations/20260724200000_order_read_contracts.sql:68 (`pos_customer_retry_count, refund_state` in the customer column grant) and :331 (same field in `place_customer_order`'s projection)
- Effective: yes (the limit function and its grant are defined only here; `pos_customer_retry_count` is in the effective customer column grant on the clone)
- What is wrong: a customer can read both the counter and the limit, so the budget the comments say is never disclosed is two PostgREST calls away.
- Evidence: on `audit_dbm_10_1`, as `authenticated` with `test.auth_uid` set to an order's owner: `select public.customer_pos_resend_limit()` returned `3`; `select pos_customer_retry_count from orders` returned `2`.
- How to reproduce or confirm: `dbm10_t5.sql` in the scratchpad.
- Impact: none beyond the claim; the count is the customer's own and the limit is not a secret. The risk is that a reviewer relies on the stated property.
- Confidence: confirmed (executed).
- Suggested fix: correct the comments, or revoke the limit function from `authenticated` (no client calls it) if non-disclosure matters.
- Live step implied: a migration apply only if the grant changes.

### F-DBM-10-004 customer_order_state showed "verifying with branch" for an order still being sent

- Severity: low
- Aspect: correctness, state machines
- Where: supabase/migrations/20260724120000_order_confirmation_state_machine.sql:281 (`when p_marker_at is not null then 'verifying_with_branch'`) evaluated before :285 (`when p_sync_state in ('pending','syncing','awaiting_payment') then 'sending_to_branch'`)
- Effective: no (superseded by 20260828090000_customer_order_state_inflight.sql, which the file's own header at :203-205 records)
- What is wrong: a row in `syncing` carries the send-phase marker, so the marker arm wins and an in-flight send is shown as ambiguous.
- Evidence: on `audit_dbm_10_1` (`dbm10_t6.sql`), this body installed as `dbm10_cos` and called with `('pickup','cash','pending','syncing',null,null,null,now(),0,'none')` returned `verifying_with_branch`; the effective `customer_order_state` with the same arguments returned `sending_to_branch`. The file's header lines 203-217 state the supersession.
- How to reproduce or confirm: as above on a template clone.
- Impact: historical only, from 2026-07-29 to the 2026-08-28 replacement.
- Confidence: confirmed (executed); the project already recorded and fixed it.
- Suggested fix: none.
- Live step implied: none.

### F-DBM-10-005 address_description_is_usable accepted whitespace-only landmarks, and its comment said btrim strips tabs and newlines

- Severity: low
- Aspect: inputs, truth of comments
- Where: supabase/migrations/20260724170000_require_address_description.sql:41-45 (`-- btrim with the default character set removes spaces/tabs/newlines.` and `char_length(btrim(p_description)) >= 5`)
- Effective: no (replaced by 20260802120000_address_description_trim_all_whitespace.sql, then 20261005120000)
- What is wrong: one-argument `btrim` strips spaces only.
- Evidence: on the clone, `select char_length(btrim(E'\t\n\n\t\n'))` returned `5`; the effective function returns `f` for `E'\t\n\n\t\n\n'`. The 20260802120000 header lines 1-30 describe the same defect.
- How to reproduce or confirm: as quoted.
- Impact: historical; a courier could receive a pin with an invisible landmark between 2026-07-29 and the August fix.
- Confidence: confirmed (executed); already fixed by the project.
- Suggested fix: none. Note: the effective rule still counts a zero-width space as a character (`'abcd' || chr(8203)` returns `t`), which matches the JavaScript `trim()` the client uses.
- Live step implied: none.

### F-DBM-10-006 The Tap reference migration cites the wrong migration for the charge-description change

- Severity: low
- Aspect: truth of comments
- Where: supabase/migrations/20260724180000_tap_reference_order_opaque.sql:6-7 (`Migration 20260724130000 already replaced the Tap charge *description* with a constant`)
- Effective: no (`tap_begin_payment_attempt` is dropped by 20261004120000_drop_tap_payment_rpcs.sql:92)
- What is wrong: 20260724130000 is the loyalty-reason migration and contains no Tap text; the constant description lives in the Edge Function (supabase/functions/payment-initiate/index.ts:482, `description: 'Spicy Meal order'`).
- Evidence: `grep -ci tap supabase/migrations/20260724130000_loyalty_reason_no_order_number.sql` returns 0; the same term matches 20260724180000 itself (known positive).
- How to reproduce or confirm: as quoted.
- Impact: a reader tracing the Tap exposure fix is sent to an unrelated file.
- Confidence: confirmed.
- Suggested fix: none needed for a dropped function; correct the reference if the file is ever annotated.
- Live step implied: none.

### F-DBM-10-007 caller_can_read_order was revoked from PUBLIC only, leaving anon able to execute it

- Severity: low
- Aspect: authorization
- Where: supabase/migrations/20260724200000_order_read_contracts.sql:100 (`revoke all on function public.caller_can_read_order(uuid) from public;`)
- Effective: no (20260729091000_caller_can_read_order_anon_revoke.sql re-defines and revokes from anon; on the clone `anon` cannot execute it)
- What is wrong: this project's default ACL grants EXECUTE on new public functions to `anon` directly, so revoking from PUBLIC leaves anon's grant.
- Evidence: on the clone, `pg_default_acl` for `public` functions is `{anon=X/root,authenticated=X/root,service_role=X/root}`; a probe function created and `revoke all ... from public` still showed `has_function_privilege('anon', …) = t`.
- How to reproduce or confirm: `dbm10_t5.sql`.
- Impact: none practical: for anon `auth.uid()` is null and `is_staff()` is false, so the function only ever returned false. Already fixed.
- Confidence: confirmed (executed reproduction of the ACL behaviour).
- Suggested fix: none.
- Live step implied: none.

### F-DBM-10-008 admin_list_orders is dead and, with a null limit, returns every order with phone, address and notes

- Severity: low
- Aspect: data, dead code
- Where: supabase/migrations/20260724200000_order_read_contracts.sql:132-173 (`admin_list_orders`, projection at :147 `o.customer_name, o.customer_phone`, :154 `o.notes`, :161 `o.address_snapshot`, :166 `limit case when p_limit is null then null else greatest(1, p_limit) end`)
- Effective: yes (defined only here; executable by `authenticated` on the clone, gate `is_staff()` = admin or accountant at AAL2)
- What is wrong: no client calls it any more (src/lib/api.ts:897 says the read was removed; src/context/consoleLoadWiring.test.ts:81 asserts the console no longer names it; no effective function body references it), yet it remains granted and unbounded.
- Evidence: the quoted lines; `select proname from pg_proc where prosrc like '%admin_list_orders(%'` returned no rows (the same query for `customer_manual_pos_resend_eligibility(` returned `request_customer_pos_resend`, a known positive).
- How to reproduce or confirm: as quoted.
- Impact: an admin or accountant session can pull the whole customer order history with personal data in one call, which no screen needs. Gated, so not an exposure to customers.
- Confidence: confirmed.
- Suggested fix: drop it, or bound the limit like `admin_list_orders_with_items`.
- Live step implied: a migration apply.

### F-DBM-10-009 Trigger functions and a sequence created here keep client-role privileges they never need

- Severity: info
- Aspect: authorization (least privilege)
- Where: supabase/migrations/20260724120000_order_confirmation_state_machine.sql:573 (`enforce_refund_state_transition`); supabase/migrations/20260724130000_loyalty_reason_no_order_number.sql:107 and supabase/migrations/20260724190000_loyalty_reason_history_safe.sql:39 (`set_loyalty_safe_reason`); supabase/migrations/20260724170000_require_address_description.sql:35, :51 (`address_description_is_usable`, `enforce_address_description`); supabase/migrations/20260724200000_order_read_contracts.sql:352-353 (`order_change_events.id bigserial`, so `order_change_events_id_seq`)
- Effective: yes for `enforce_refund_state_transition`, `set_loyalty_safe_reason`, the sequence; `enforce_address_description`/`address_description_is_usable` are redefined later but still anon-executable on the clone
- What is wrong: none of these is revoked from `anon`/`authenticated`; on the clone `anon` can execute all four functions and holds `rwU` (including UPDATE, so `setval`) on `order_change_events_id_seq`.
- Evidence: `has_function_privilege('anon', …)` returned `t` for the four; calling `enforce_refund_state_transition()` as anon raised `trigger functions can only be called as triggers`; `relacl` of the sequence is `{anon=rwU/root,authenticated=rwU/root,…}`.
- How to reproduce or confirm: the queries above on a clone.
- Impact: none reachable through PostgREST (trigger functions cannot be invoked, `setval` is not in an exposed schema). If a client role ever reached SQL, a backwards `setval` would make every order write fail in `emit_order_change_event` on a duplicate key.
- Confidence: confirmed for the grants; reachability judged from PostgREST's exposed schemas, not tested against Production.
- Suggested fix: revoke as 20261012120000 did for `set_order_refund_enrollment`; revoke sequence UPDATE from client roles.
- Live step implied: a migration apply.

### F-DBM-10-010 The order-number redaction misses lowercase and non-ASCII-hyphen variants

- Severity: info
- Aspect: inputs, data
- Where: supabase/migrations/20260724130000_loyalty_reason_no_order_number.sql:62 (`~ 'SM-[0-9]{4}-[0-9]{4,}'`) and :96
- Effective: yes
- What is wrong: the match is case-sensitive and ASCII-hyphen only, so an admin note containing `sm-2026-000057` or `SM‑2026‑000057` (U+2011) is stored unredacted in the customer-readable `loyalty_transactions.reason`.
- Evidence: on the clone, `loyalty_safe_reason('adjust', null, 'see sm-2026-000057')` returned it unchanged; likewise the U+2011 form.
- How to reproduce or confirm: as quoted.
- Impact: only free text typed by an admin; automatic writers use the canonical form, which is redacted. The customer sees their own order number.
- Confidence: confirmed.
- Suggested fix: match case-insensitively and normalise dash variants if the rule is to be strict.
- Live step implied: a migration apply.

### F-DBM-10-011 order_refunds is directly readable by staff with full provider references, unlike the fingerprinted RPC

- Severity: info
- Aspect: data
- Where: supabase/migrations/20260724120000_order_confirmation_state_machine.sql:160-162 (`create policy order_refunds_staff_read … using (public.is_staff())`, `grant select on public.order_refunds to authenticated`) against :739-740 and :761-762 (`-- Fingerprint only; the full provider reference is never exposed.`)
- Effective: yes (policy and grant unchanged on the clone; `is_staff()` is admin or accountant at AAL2)
- What is wrong: the RPC hides `charge_ref` behind `md5`, but the same callers can `select charge_ref, provider_ref from order_refunds` directly, so the "never exposed" comment describes the RPC, not the data.
- Evidence: the quoted policy and grant; clone grants show `authenticated|SELECT` on the table and the single policy.
- How to reproduce or confirm: on a template clone, `set local role authenticated` with `test.is_staff` (admin or accountant at AAL2) and `select charge_ref, provider_ref from public.order_refunds`; compare with the `charge_fingerprint` the RPC returns.
- Impact: none for customers; provider ids are not secrets. Recorded so the comment is not relied on.
- Confidence: confirmed.
- Suggested fix: align the comment, or narrow the table grant if minimisation is wanted.
- Live step implied: none unless the grant changes.

### F-DBM-10-012 admin_set_order_status accepted any status transition

- Severity: low
- Aspect: state machines, authorization
- Where: supabase/migrations/20260724200000_order_read_contracts.sql:242-259 (`update public.orders set status = p_status, updated_at = now() where id = p_order_id;`)
- Effective: no (redefined by 20260810100000_order_status_cancellation_integrity.sql, whose header lines 5-6 record this exact defect, then 20260918120000)
- What is wrong: no lifecycle check and no compensation, so an admin could move `delivered` back to `received`, or cancel without reversing loyalty or coupon usage.
- Evidence: the quoted body; 20260810100000:5-8.
- How to reproduce or confirm: install lines 242-259 of 20260724200000 under a new name on a clone and call it as an admin on a `delivered` order with `p_status = 'received'`; the update succeeds. The effective function refuses the same transition.
- Impact: historical, 2026-07-29 to the August replacement, admin-only.
- Confidence: confirmed by reading; already fixed by the project.
- Suggested fix: none.
- Live step implied: none.

### F-DBM-10-013 customer_pos_resend_eligibility is dead but still granted to authenticated

- Severity: info
- Aspect: dead code
- Where: supabase/migrations/20260724120000_order_confirmation_state_machine.sql:316-357
- Effective: yes (never dropped; on the clone `authenticated` can execute it)
- What is wrong: since 20260813143000 the resend RPC calls `customer_manual_pos_resend_eligibility`; no function body, Edge Function or client references the old predicate. Only supabase/tests/order_confirmation_state_machine_test.sql:200-221 still calls it, so a test keeps exercising a rule nothing uses.
- Evidence: `select proname from pg_proc where prosrc like '%customer_pos_resend_eligibility(%'` returned no rows; the manual variant returned `request_customer_pos_resend` (known positive); grep of src, apps and supabase/functions found nothing.
- How to reproduce or confirm: run the two `pg_proc` queries quoted above on a template clone, and grep `src`, `apps` and `supabase/functions` for the function name.
- Impact: two copies of the resend rule; a reader can audit the wrong one.
- Confidence: confirmed.
- Suggested fix: drop it and move the test to the manual predicate.
- Live step implied: a migration apply.

## Reconciliation

Reconciled by a third reader who re-opened the code for every finding in the
table below, re-ran the catalog and function probes on a throwaway clone of
`sma_chain_template` (`audit_dbm_10_r1`, dropped afterwards, nothing written),
and compared against the current tree `auditcur3` (tip 50a2241). The six
migrations are byte-identical there, so every line number in this package holds
in both trees. No finding was refuted. No critical or high finding exists in
either read.

Pairing: the second read's S001, S002 (first component), S004, S005, S006, S007,
S009 (first half) and S010 are the first read's 001, 005, 008, 003, 011, 013, 006
and 007.

| id                     | made by | outcome                     | one-line evidence                                                                                                                                                                                                                                                                                                                 |
| ---------------------- | ------- | --------------------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F-DBM-10-001 / S001    | both    | confirmed (low, low)        | `20260724120000:389` tests `customer_id <> auth.uid()`, NULL for an orphaned order, so the `if` is not taken; current tree `20261022120000:342` reads `is distinct from`.                                                                                                                                                         |
| F-DBM-10-002           | first   | confirmed (low)             | Guard `:586` allows `failed -> pending`; `open_order_refund_record` inserts a fixed key `'refund_' \|\| replace(new.id::text, '-', '')` with `on conflict do nothing` (`:549,:553`); the 20261018120000 copy (`:257-266`) keeps both, and `order_refunds_idem_uq` plus the failed row make the insert a no-op. Still present now. |
| F-DBM-10-003 / S005    | both    | confirmed (low, low)        | `:96-97` grants `customer_pos_resend_limit()` to `authenticated`; `pos_customer_retry_count` is in the customer column grant (`20260724200000:65-68`); the comments at `:68-69` claim non-disclosure. Present now.                                                                                                                |
| F-DBM-10-004           | first   | confirmed (low, historical) | Marker arm `:281` precedes the in-flight arm `:285`; 20260828090000 moves `syncing` first (`:112` before `:115`). Superseded, so effect is historical only.                                                                                                                                                                       |
| F-DBM-10-005 / S002    | both    | confirmed (low, low)        | `20260724170000:41-45` uses one-argument `btrim`; clone `address_description_is_usable(repeat(E'\t',5))` is `f` now, confirming the tab gap is closed. Second read's extra components are listed below.                                                                                                                           |
| F-DBM-10-006 / S009(a) | both    | downgraded (low to info)    | `20260724180000:6` names 20260724130000, which holds no Tap text; the function is dropped, so the error misleads a reader but needs no action. The first read said low, the second info; info matches the PLAN 3.3 definition.                                                                                                    |
| F-DBM-10-007 / S010    | both    | downgraded (low to info)    | `20260724200000:100` revokes from `public` only; fixed by 20260729091000; the predicate is false for `anon`, so there was no exposure. The first read said low, the second info; info (no impact, already closed).                                                                                                                |
| F-DBM-10-008 / S004    | both    | confirmed (low, low)        | `20260724200000:166` allows a null limit; clone: `authenticated` can execute `admin_list_orders(integer)`; `src/lib/api.ts:897` records the client no longer calls it. Not dropped in the current tree.                                                                                                                           |
| F-DBM-10-009           | first   | confirmed (info)            | Clone: `anon` can execute `enforce_refund_state_transition`, `set_loyalty_safe_reason`, `address_description_is_usable`, `enforce_address_description`; `order_change_events_id_seq` ACL is `anon=rwU`, `has_sequence_privilege('anon', …, 'update')` is true. No later revoke in the current tree.                               |
| F-DBM-10-010           | first   | confirmed (info)            | Clone: `loyalty_safe_reason('adjust', null, 'see sm-2026-000057')` returns the text unchanged, the upper-case form returns `see [order]`. The second read saw the same case sensitivity and filed it under "found sound".                                                                                                         |
| F-DBM-10-011 / S006    | both    | upgraded (info to low)      | `:158-162` grants table-wide select; clone: `authenticated` can select `charge_ref`, `provider_ref`, `idempotency_key` and `claim_token`. The first read missed `claim_token` (a lease fencing token), which is the reason to rate it above info; `claim`/`finalize` stay `service_role`-only, so no replay. Present now.         |
| F-DBM-10-012           | first   | confirmed (low, historical) | `20260724200000:253` is a bare `update ... set status = p_status`; 20260810100000 header lines 5-6 record the same defect and replace it. Admin-only, superseded.                                                                                                                                                                 |
| F-DBM-10-013 / S007    | both    | confirmed (info, info)      | Clone: both `customer_pos_resend_eligibility` (9 arguments) and `customer_manual_pos_resend_eligibility` (8) exist; only the 9-argument one is dead and only a SQL test calls it. Present now.                                                                                                                                    |
| S002 parts 2 and 3     | second  | confirmed (low)             | Clone: `address_description_is_usable` returns `t` for five no-break spaces and five zero-width spaces; the trigger line `20260724170000:74` stores `btrim(new.description)` (spaces only), and no later migration changes that line; `20261005120000:336` trims `E' \t\r\n\f\x0B'`. Stands as F-DBM-10-S002.                     |
| S003                   | second  | confirmed (low)             | Current `20261022120000:362` inserts `'resend_rejected_' \|\| v_elig` on every rejected owner call; no migration deletes from `integration_sync_logs`, and `20261013120000:272` says it "is never pruned". Not fixed. Stands as F-DBM-10-S003.                                                                                    |
| S008                   | second  | confirmed (low)             | Clone: the constraint count is 0, so the documented `validate constraint` step fails; `docs/ORDER_CONFIRMATION_FLOW.md:1732` (pinned `:1684`) still lists it, and `20260724130000:43` points to §11, which is "Known gaps". Stands as F-DBM-10-S008.                                                                              |
| S009(b)                | second  | confirmed (info)            | `:50,:107` say "append-only" but `:669,:706` update rows in place and `:119` is `on delete cascade`. Stands as part of F-DBM-10-S009.                                                                                                                                                                                             |
| S011                   | second  | confirmed (info)            | Clone, rolled back: `revoke select on public.orders from authenticated` takes the column-grant count from 27 to 0; the file re-grants only 24 columns (`:59-69`), so a replay loses later columns. Replay-only. Stands as F-DBM-10-S011.                                                                                          |
| S012                   | second  | confirmed (info)            | `20260724200000:400-402`: trigger is `after insert or update` with no `when` clause (clone `tgtype` 21), so every order update writes an event. Stands as F-DBM-10-S012.                                                                                                                                                          |

Severity changes made here: 006 low to info, 007 low to info, 011 info to low.
No other severity changed, and the paired findings that agree (001, 003, 005,
008, 013) have the same described effect in both reads.

Counts: eight findings made by both (001, 003, 005, 006, 007, 008, 011, 013),
five first only (002, 004, 009, 010, 012), four second only in full (S003, S008,
S011, S012) plus the extra components of S002 and S009, zero refuted. All of the
second read's extra findings are real and stand under their F-DBM-10-S ids in
`DBM-10.second.md`: S002 (Unicode and storage gaps in the landmark rule), S003
(unthrottled rejection log writes), S008 (failing remediation step in a
document), S009(b), S011 and S012.

What the disagreements say about the package. Both readers found the same
hazards in the superseded first versions (NULL owner check, wrong comments,
missing `anon` revoke), so those are solid. The readers split along the line of
live versus historical: the first read executed more of the superseded bodies
and found the refund retry dead end (002), the grant leaks (009) and the
redaction gap (010), while the second read followed the effective objects into
the current tree and found the problems that are still live and have an
operational cost (S003 unbounded log growth, S008 a failing runbook step, S002
the landmark rule still passing invisible text). Neither read alone covers the
package: 002 and S003 are the two items most worth acting on, and each was
found by only one reader. Not verified here: the AAL2 half of `is_admin()` and
`is_staff()` (the harness stubs it), production volumes for S003 and S012, and
whether the historical loyalty rows were remediated in Production.
