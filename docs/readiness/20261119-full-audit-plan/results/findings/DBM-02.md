# DBM-02 findings

Package: eight migrations, `20260707121400` to `20260709140000`, read in full
(ranges in `results/coverage/DBM-02.tsv`). Local executions ran on a clone of
`sma_chain_template` (`audit_dbm_02_1`, dropped afterwards), which holds the
whole chain, so every execution below exercises the EFFECTIVE definition, not
the superseded one in this package. Worked orders for the three `place_order`
definitions are in `results/notes/schema-state/DBM-02.md`.

### F-DBM-02-001 Order numbers wrap at six digits, and place_order turns the collision into a silent empty result; failed customer calls burn numbers, so any customer can force it

- Severity: high
- Aspect: correctness, failure, concurrency and idempotency, availability, money path
- Where: `supabase/migrations/20260709120000_sec_trigger_search_path.sql:36-38` (`public.set_order_number`, same `lpad` in the effective `20261006120000_rls_initplan_live_board_order_year.sql`); `supabase/migrations/20260707121400_order_idempotency.sql:214-219`, `20260708160000_sec_coupon_usage_race.sql:214-219`, `20260709140000_payment_methods.sql:309-312` (`public.place_order` handler; effective copy `20260924120000_place_order_variant_availability.sql:560-563`); `public.insert_order_from_snapshot` (effective `20260921120000`) has no handler and raises.
- Effective: yes. `set_order_number` effective body is `20261006120000` with the same `lpad(..., 6, '0')`; the `place_order` handler is unchanged in the effective `20260924120000` definition (read back from the clone with `pg_get_functiondef`).
- What is wrong: (1) `lpad(nextval('public.order_number_seq')::text, 6, '0')` truncates on the right once the sequence passes 999,999, so ten consecutive values (1000000-1000009) all produce `SM-YYYY-100000`, and `orders.order_number` is `unique`. (2) `place_order` wraps the insert in `exception when unique_violation then select ... where customer_id = v_customer and idempotency_key = p_idempotency_key; return v_existing;`. That handler was written for the idempotency index but catches the order-number collision too; the select finds nothing (key null, or a key with no order) and the function returns a composite whose every field is NULL, with no error and no log. (3) The sequence is not transactional, so every `place_customer_order` call that reaches the insert and then fails (for example the modifier-contract trigger on `order_items`) consumes a number while creating nothing, and the 20261005120000 abuse limits count committed orders only.
- Evidence: `20260709120000_sec_trigger_search_path.sql:37-38` `'SM-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('public.order_number_seq')::text, 6, '0');`. Local clone: `select lpad('1000000',6,'0'), lpad('1000001',6,'0')` returned `100000|100000`. With the sequence set to 2999999, twelve consecutive `place_order` calls for a valid pickup cart returned: call 1 `SM-2026-300000`, calls 2-10 an all-NULL row, call 11 `SM-2026-300001`, call 12 NULL; `last_value` 3000011. With `p_idempotency_key` supplied the result was also an all-NULL row. Burn test as role `authenticated` through `place_customer_order` with a cart missing a required modifier: three refused calls moved `order_number_seq.last_value` 5000 to 5003 and left the order count unchanged. `supabase/functions/order-intake/index.ts:326-327` maps the NULL row to `400 'Order was not created.'`. A search for the defect in docs (`lpad|999999|six digits`) found only the known positive `docs/SECURITY_REVIEW.md:326` (which names `lpad` without the wrap) and no test pins the width.
- How to reproduce or confirm: `createdb -T sma_chain_template x`; create an `auth.users` row, set `test.auth_uid`; `select setval('public.order_number_seq', 2999999)`; call `public.place_order('b0000000-0000-0000-0000-000000000001','pickup','[{"product_id":"a0000000-0000-0000-0000-000000000003","quantity":1}]', p_payment_method=>'cash')` twelve times and inspect `id is null`.
- Impact: once the sequence passes 999,999, about nine of every ten orders fail for every customer, permanently and in every later year (the sequence never resets, so the truncated numbers keep repeating within each year), with a generic message and nothing in the database log. On the online path the same collision raises inside `insert_order_from_snapshot`, which runs after the card is captured, so a paid checkout can fail to produce an order (the payment path's recovery was not traced here; X03). Natural growth reaches it after one million orders; deliberate abuse reaches it sooner, since one phone-verified account can draw numbers with refused calls without hitting the order limits. Recovery needs a migration.
- Confidence: confirmed for the truncation, the NULL return and the burn on the local chain; likely for exhaustion by abuse in Production (the request volume needed, about one million calls, and any gateway rate limit in front of PostgREST were not measured).
- Suggested fix: make the number width grow (no `lpad` truncation, or a wider pad), narrow the `place_order` handler to the idempotency constraint (check `constraint_name`, or re-raise when no existing order is found), and count refused attempts in the abuse limit or draw the number only after validation.
- Live step implied: a migration redefining `set_order_number` and `place_order` (owner-approved apply under CLAUDE.md §5 and §8); a read-only check of `order_number_seq.last_value` in Production.

### F-DBM-02-002 confirm_order_payment writes a 'failed' payment record and then raises, so the record is always rolled back

- Severity: low
- Aspect: correctness, failure, payments, auditability
- Where: `supabase/migrations/20260709140000_payment_methods.sql:410-414` (`public.confirm_order_payment`); same lines persist in the effective `20261003120000_moyasar_only_payments.sql`
- Effective: yes
- What is wrong: on an amount mismatch the function inserts a `payment_records` row with `status 'failed'` and then `raise exception`, which aborts the transaction and discards the insert. The mismatch is therefore never recorded in `payment_records`; the only trace is the caller's `integration_sync_logs` row (`_shared/moyasarVerify.ts:486-489`, error `confirm_failed`). The function also does not check `payment_method = 'online'` or the order status before marking it paid (it relies on the caller), which was not traced further here.
- Evidence: lines 410-414: `if p_amount is distinct from v_order.total then insert into public.payment_records (...) values (..., 'failed', coalesce(p_amount, 0), p_raw); raise exception 'Payment amount % does not match order total %', ...`. Local clone: `payment_records` count 0; `select public.confirm_order_payment(<order with total 12.00>, 'moyasar', 'pay_audit_1', 1.00, null)` raised `Payment amount 1.00 does not match order total 12.00`; afterwards `count(*)` 0 and `failed` rows 0.
- How to reproduce or confirm: as in Evidence, on any clone with one order.
- Impact: a possible tampering or amount-binding signal is lost from the payments table that reconciliation reads; an operator looking at `payment_records` sees nothing for the attempt.
- Confidence: confirmed (executed).
- Suggested fix: return an error result instead of raising, or record the mismatch from the caller in a separate transaction; decide which is intended and make the comment match.
- Live step implied: a migration to the payment path, which is under the CLAUDE.md §6 rules and needs owner approval.

### F-DBM-02-003 import_lazywait_catalog deactivates the whole menu when the cache holds no items

- Severity: low
- Aspect: correctness, failure, operator safety
- Where: `supabase/migrations/20260709130000_import_lazywait_catalog.sql:142-153` (`public.import_lazywait_catalog`, replace step); effective `20260826080000_import_lazywait_addon_groups.sql:542-587`
- Effective: yes
- What is wrong: the replace step deactivates every active product whose `lazywait_item_id` is null or absent from `lazywait_catalog_items`, and every category likewise, with no check that the cache holds any items. An empty item cache (never pulled, or only non-item endpoints succeeded) makes one call hide the entire menu. The console disables the Import button only when the cache is entirely empty (`src/components/admin/LazywaitCatalogMapping.tsx:236`, `items.length === 0`), which does not cover a cache with branches or categories but no items.
- Evidence: local clone, `test.is_admin = true`, cache rows 0, 4 active products and 3 active categories; `select public.import_lazywait_catalog()` returned `"products": {"deactivated": 4}`, `"categories": {"deactivated": 3}`; afterwards 0 active products, 0 active categories.
- How to reproduce or confirm: as in Evidence.
- Impact: customers see an empty menu until an admin pulls and imports again; reversible (deactivation, not deletion), and only an admin at AAL2 can trigger it.
- Confidence: confirmed (executed on the effective definition).
- Suggested fix: refuse the replace step when the cache has no `item` rows, or when the latest pull is not `success`.
- Live step implied: a migration (owner-approved apply).

### F-DBM-02-004 The header says the migration can be re-applied safely; re-applying it would mark every pending POS order skipped

- Severity: low
- Aspect: truth of comments, the migration as a file, order lifecycle
- Where: `supabase/migrations/20260708130000_lazywait_integration.sql:17` and `:61-63`
- Effective: no (the statement ran once at apply; the defect is only reachable on a re-apply)
- What is wrong: line 17 says `Idempotent: guarded so it can be re-applied safely.` Line 62 runs `update public.orders set lazywait_sync_state = 'skipped' where lazywait_sync_state = 'pending';` unconditionally. On a re-apply every order queued for the kitchen would be dropped from the queue without a log row. A re-apply would also replace the effective `set_lazywait_initial_sync`, `claim_lazywait_sync_batch`, `requeue_lazywait_order` and the trigger with the July bodies (delivery blocked again).
- Evidence: the two quoted lines.
- How to reproduce or confirm: read the file; on a clone, insert a pending order and run the file again.
- Impact: none today; a misleading claim for anyone replaying migrations by hand.
- Confidence: confirmed by reading.
- Suggested fix: correct the header (or guard the update on the column having just been added).
- Live step implied: none.

### F-DBM-02-005 The reaper's safety comment considers one order, but a claimed batch can outlast the 10-minute lease

- Severity: low
- Aspect: concurrency and idempotency, truth of comments, POS duplicate
- Where: `supabase/migrations/20260708140000_lazywait_stale_reap.sql:35-37`, `:78-93` (`public.reap_stale_lazywait_syncs` branch b); claim in `20260708130000_lazywait_integration.sql:110-120`
- Effective: no. The effective reaper (`20260721120000_lazywait_confirmation_lifecycle.sql`) routes a stale row it cannot prove unsent to `confirmation_required` instead of requeuing it, and `20260813143000` narrowed the claim to `pending`.
- What is wrong: the comment says the 10-minute lease is "comfortably longer than the worker's per-order network budget (8s CRM + 15s Create Order)". `claim_lazywait_sync_batch` flips up to `least(p_limit, 100)` rows to `syncing` at once with one `updated_at`, and the worker processes them one by one, so rows late in a large batch can pass the lease while still in the worker's hands. Branch b then requeued them as `failed` with a 30 s back-off, after which another run could claim and send them while the first worker still sent its copy: a duplicate kitchen ticket.
- Evidence: lines 35-37 as quoted; claim limit `limit greatest(1, least(coalesce(p_limit, 10), 100))` at `20260708130000_lazywait_integration.sql:117`; branch b `where o.lazywait_sync_state = 'syncing' and o.updated_at < v_cutoff and o.lazywait_ref is null`.
- How to reproduce or confirm: not executed; the worker as it stood on 2026-07-08 (batch size and whether it re-checked state before sending) was not read, so whether the window was reachable then is unknown.
- Impact: historical only; possible duplicate POS tickets while this definition was live (2026-07-08 to 2026-07-21).
- Confidence: suspected; settled by reading the July lazywait-sync worker revision.
- Suggested fix: none needed for the current code; the comment is superseded.
- Live step implied: none.

### F-DBM-02-006 The enqueue trigger sends an order with a NULL payment_method straight to the POS queue

- Severity: info
- Aspect: correctness, fail-open default
- Where: `supabase/migrations/20260709140000_payment_methods.sql:452-463` (`public.set_lazywait_initial_sync`); effective `20260827120000_lazywait_delivery_sync.sql`, same predicate
- Effective: yes
- What is wrong: the gate is `new.payment_method = 'online' and new.payment_status <> 'paid'`; `orders.payment_method` is nullable (`:38-39`, no `not null` added later; searched `payment_method ... not null` across migrations, the only hit is `checkout_sessions`), so an insert that leaves it NULL falls to the `else` branch and is queued as if paid. `place_order` always sets it and `insert_order_from_snapshot` writes its `p_payment_method` argument, so nothing reaches it today unless a service-role caller passes NULL there (callers not traced here; other later files that insert into `orders` were not enumerated).
- Evidence: the quoted predicate; `20260712160000_checkout_sessions.sql:34` is the only `payment_method text not null`.
- How to reproduce or confirm: on a clone insert an order with `payment_method` null and read `lazywait_sync_state` (`pending`).
- Impact: none today; a future insert path that forgets the column would send unpaid orders to the kitchen.
- Confidence: likely (read, not executed).
- Suggested fix: fail closed (treat anything other than `cash` or a paid order as held), or make the column NOT NULL.
- Live step implied: none unless fixed.

### F-DBM-02-007 app_settings.payment_updated_by, an administrator's user id, is readable by anon

- Severity: info
- Aspect: data exposure
- Where: `supabase/migrations/20260709140000_payment_methods.sql:31`
- Effective: yes
- What is wrong: the new column inherits the table-level SELECT that `app_settings_select_public` (`{anon,authenticated}`, `true`) opens to everyone, so the profile UUID of the last admin to change payment settings is public.
- Evidence: local clone: `has_column_privilege('anon','public.app_settings','payment_updated_by','select')` = `t`; `set role anon; select payment_updated_by from public.app_settings` succeeded (NULL on the fixture).
- How to reproduce or confirm: as in Evidence.
- Impact: discloses an internal identifier; profiles are RLS-protected, so it grants nothing by itself.
- Confidence: confirmed.
- Suggested fix: revoke column SELECT on the audit columns from anon and authenticated, or move them to the audit trail.
- Live step implied: a migration.

### F-DBM-02-008 The comment on the mapping indexes says "dedupe", but the indexes are not unique

- Severity: info
- Aspect: truth of comments
- Where: `supabase/migrations/20260708130000_lazywait_integration.sql:31-33`
- Effective: yes (both indexes exist unchanged on the clone; no later file names them)
- What is wrong: `-- Fast admin lookups / dedupe of the mapping.` precedes two plain partial indexes; nothing prevents two local branches or products from carrying the same Lazywait id, and `import_lazywait_catalog` then updates all of them.
- Evidence: the quoted lines; `grep -l branches_lazywait_branch_id_idx` finds only this file.
- How to reproduce or confirm: read; on a clone set the same `lazywait_item_id` on two products.
- Impact: small; duplicate mappings are possible if an admin maps by hand.
- Confidence: confirmed by reading.
- Suggested fix: correct the comment, or add unique partial indexes after checking live data.
- Live step implied: none for the comment.

### F-DBM-02-009 The 9-arg place_order of this package awarded spendable loyalty points at creation for unpaid online orders

- Severity: info
- Aspect: money path, loyalty
- Where: `supabase/migrations/20260709140000_payment_methods.sql:283-285`, `:354-370` (`public.place_order`)
- Effective: no. Fixed by `20260918120000_loyalty_earn_on_settlement` (and `20260921120000` for the snapshot path); recorded in CLAUDE.md §8 as audit finding 1.1.
- What is wrong: points are computed on the total and credited (`'earn'` row, balance raised) at creation for an order whose `payment_method` is `online` and `payment_status` `pending`.
- Evidence: lines 283-285 `if v_loyalty_on then v_points_earned := floor(v_total * v_per_riyal)::int;` and the unconditional balance update at 355-358.
- How to reproduce or confirm: read; not executed (superseded).
- Impact: historical only. Online payment was disabled for the life of this definition (default `online_payment_enabled false`, `:25`), so it most likely never ran for an online order; not verified against Production.
- Confidence: confirmed by reading; whether it ran is unknown.
- Suggested fix: none (already fixed).
- Live step implied: none.
