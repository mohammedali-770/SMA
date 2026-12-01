# DBM-02 second read: findings

Second, independent read of the eight migrations in package DBM-02 (pinned
tree, every line 1 to the last), against PLAN.md 5.1 and 5.2. Current-tree
comparison made against the 2026-11-24 checkout: all eight package files are
byte-identical there (`cmp`), and seven newer migration files exist beyond the
pinned set.

Independence note: while checking whether my output file existed I ran one
`ls ... | grep -c .` against `results/coverage/` that printed only a count, and
a `head` on my own (then absent) file. I saw no file name and no content from
any first-reader record.

Local evidence came from a throwaway clone of the chain template. Every
mutation ran inside a transaction that was rolled back, and the clone was
dropped at the end. The eight `skel` fingerprints recorded in
`docs/MIGRATIONS.md` ledger rows 15 to 22 were recomputed from the files (comments,
whitespace and semicolons stripped, lowercased, md5, first 12 hex) and all eight
match (`cea1fcd356d9`, `8e64b42ebad9`, `3c593d8609e2`, `2ef5934d7d7d`,
`c6a0d4a1ed84`, `c71a95910669`, `101b0d01f74b`, `ee630dfd7d28`).

Worked orders, recomputed by hand for the three `place_order` definitions in this
package (their pricing arithmetic is identical; settings: VAT 15 percent,
0.10 per point, 1 point per riyal): pickup 2 x (25.00 + 3.00 modifier) = 56.00,
VAT round(56 - 56/1.15, 2) = 7.30, points 56. Delivery 40.00 + 10.00 fee = 50.00,
VAT 6.52, points 50. Pickup 80.00 with a 10 percent coupon (8.00), 300 points
redeemed (least of 500 requested, 300 held, floor(72.00/0.10) = 720) = 30.00,
total 42.00, VAT 5.48, points earned 42, ledger rows redeem -300 with balance
after 0 and earn 42 with balance after 42. All three confirmed with SQL
arithmetic on the local clone. No comp member exists in these versions.

### F-DBM-02-S001 import_lazywait_catalog deactivates the whole menu when the pulled cache is empty or partial

- Severity: medium
- Aspect: correctness, failure, data
- Where: supabase/migrations/20260709130000_import_lazywait_catalog.sql:139-153 (function public.import_lazywait_catalog, step 4); effective definition in the pinned tree supabase/migrations/20260826080000_import_lazywait_addon_groups.sql:542-558 (still "not in (select ... from lazywait_catalog_items)")
- Effective: yes
- What is wrong: Step 4 ("REPLACE") deactivates every active product whose `lazywait_item_id` is null or is not present in `lazywait_catalog_items` (entity_type 'item'), and every active category likewise. Nothing checks that the cache holds the result of a successful, complete pull: no look at `lazywait_catalog_pulls.status`, no minimum row count, no age check. With an empty cache the `not in (empty subquery)` is true for every row, so one click on Import removes the entire menu from customers. A pull whose item endpoint failed (status 'partial' or 'error') leaves the same effect for whatever is missing from the cache. The admin console calls the RPC directly, so no caller-side check exists either.
- Evidence: 20260709130000:142-145 `update public.products set is_active = false, updated_at = now() where is_active = true and (lazywait_item_id is null or lazywait_item_id not in (select lazywait_id from public.lazywait_catalog_items where entity_type = 'item'));` and 148-152 the same for categories. Client call: auditcur3 src/lib/api.ts:814 `supabase.rpc('import_lazywait_catalog')`, no pre-check. Reproduced on the clone (effective function, `test.is_admin` harness setting, cache empty): before = 4 active products and 3 active categories, result JSON `"products": {"deactivated": 4}` and `"categories": {"deactivated": 3}`, after = 0 and 0, rolled back.
- How to reproduce or confirm: on a clone of the chain template: `begin; select set_config('test.is_admin','true',true); select count(*) from products where is_active; select public.import_lazywait_catalog(); select count(*) from products where is_active; rollback;` with `lazywait_catalog_items` empty (it is empty in the template). Tests that exist (supabase/tests/lazywait_variant_import_test.sql:114 and :194) assert deactivation of products that are absent from a non-empty pull; none covers an empty or partial cache.
- Impact: an administrator (admin and AAL2 only) pressing Import after a failed or partial pull, or before the first pull, takes every product and category off the customer menu until a good pull is imported. It is reversible (rows are deactivated, never deleted) but it also deactivates hand-made products with no Lazywait id and any item an admin had disabled on purpose is re-evaluated from the pull. No customer data or money is touched; ordering stops for as long as the menu stays empty.
- Confidence: confirmed (behaviour reproduced on the local clone; the effective definition and the current tip carry the same statement)
- Suggested fix: have the RPC refuse (or require an explicit flag) unless the latest `lazywait_catalog_pulls` row is 'success' and the item and category counts in the cache are above zero; at minimum return a dry-run count first.
- Live step implied: a migration redefining the function (owner-approved apply); no deploy. Applying it changes no data.
- Fixed since the pinned commit: no. Current tip supabase/migrations/20261124130000_catalog_image_url_checks.sql:454-470 redefines the function with the same step 4 and no guard.

### F-DBM-02-S002 confirm_order_payment inserts a 'failed' payment record and then raises, so the record is rolled back

- Severity: low
- Aspect: failure, data, correctness
- Where: supabase/migrations/20260709140000_payment_methods.sql:410-414 (function public.confirm_order_payment); the same text is the effective body at supabase/migrations/20261003120000_moyasar_only_payments.sql:2204-2208
- Effective: yes
- What is wrong: on an amount mismatch the function inserts a `payment_records` row with status 'failed' and on the next statement raises an exception. A raise in a plpgsql function aborts the whole call, so the insert never commits. The evident intent (record the bad payment, then refuse) is not achieved: nothing persists.
- Evidence: 20260709140000:410-413 `if p_amount is distinct from v_order.total then insert into public.payment_records (order_id, provider, provider_ref, status, amount, raw) values (p_order_id, p_provider, p_provider_ref, 'failed', coalesce(p_amount, 0), p_raw); raise exception 'Payment amount % does not match order total %', ...`. Reproduced on the clone with the effective function: an unpaid online order of total 10.00, `confirm_order_payment(..., 9.00, ...)` caught the exception, and a count of payment_records rows for that reference afterwards was 0. The paired suite asserts only the exception: auditcur3 supabase/tests/moyasar_only_payments_test.sql:261-269.
- How to reproduce or confirm: insert a branch and an online pickup order (total 10) in a transaction, call the function with 9.00 inside a plpgsql block with an exception handler, then count rows with that provider_ref. Roll back.
- Impact: if a provider ever reports a settled amount that differs from the order total, the only trace the database keeps of that charge is whatever the caller logs; the order stays unpaid, with no failed-payment row for finance or the watchdog to see. In today's code the Moyasar verify path rejects mismatches before calling this function (auditcur3 supabase/functions/_shared/moyasarVerify.ts:794-795, `amount_mismatch`), so the database branch is a second line of defence that does not do what it says. Payments are frozen (CLAUDE.md section 6), so nothing is exposed today.
- Confidence: confirmed
- Suggested fix: direction only: record the mismatch in a way that survives the raise (return a result code instead of raising, or write the record from the caller after catching the error), and add the assertion to the paired suite.
- Live step implied: a migration redefining the function plus the payment-freeze exception from the owner (CLAUDE.md section 6); no deploy unless the caller changes.
- Fixed since the pinned commit: no. The same lines are in the current tree at supabase/migrations/20261003120000_moyasar_only_payments.sql:2204-2208.

### F-DBM-02-S003 20260708130000_lazywait_integration claims to be safe to re-apply, but one unguarded UPDATE would drop queued orders

- Severity: low
- Aspect: correctness, truth of comments
- Where: supabase/migrations/20260708130000_lazywait_integration.sql:17 (header) and :62-63 (the UPDATE)
- Effective: no (only on a re-apply of an already-applied file; the file was applied once)
- What is wrong: the header says "Idempotent: guarded so it can be re-applied safely." Section 2 ends with `update public.orders set lazywait_sync_state = 'skipped' where lazywait_sync_state = 'pending';`, intended for orders that pre-date the integration. It has no guard, so on a second run every order that is legitimately `pending` (queued for the kitchen) is marked `skipped` and silently leaves the queue. The same re-run also `create or replace`s the functions back to their 2026-07-08 bodies and recreates the trigger with the delivery-always-blocked version, undoing later redefinitions.
- Evidence: 20260708130000:17 and 62-63. Reproduced on the clone inside a transaction: an order inserted as pickup + cash (state `pending`, next attempt set), then the file was run with `\i`; the order read `skipped` afterwards and the final `UPDATE 0` of the file shows the integration_settings seed re-ran without effect. Rolled back.
- How to reproduce or confirm: as above (`begin`, insert a pickup order, `\i supabase/migrations/20260708130000_lazywait_integration.sql`, select the state, `rollback`).
- Impact: a replay of the file (a restore from the migration folder, or `supabase db reset` style rebuild followed by this file run again) would skip every order awaiting the POS and reintroduce superseded function bodies. CLAUDE.md section 8 forbids `db push` and `migration repair` against Production, so the realistic exposure is a replay on a copy or a mistaken manual apply.
- Confidence: confirmed
- Suggested fix: direction only: guard the UPDATE by a one-time condition (for example only orders created before the migration timestamp), and drop the idempotency claim from the header of files that redefine functions.
- Live step implied: none (history file; a fix would be a comment or guard edit that must not change the applied fingerprint, so it is probably better left as a recorded limitation).
- Fixed since the pinned commit: no (file byte-identical in the current tree).

### F-DBM-02-S004 The 2026-07-08 reaper re-sends an order that has no ref on the claim that no POS ticket can exist

- Severity: medium
- Aspect: concurrency and idempotency, failure, truth of comments
- Where: supabase/migrations/20260708140000_lazywait_stale_reap.sql:12-14, :75-77 and :78-107 (function public.reap_stale_lazywait_syncs, branch (b))
- Effective: no (reaper redefined by supabase/migrations/20260721120000_lazywait_confirmation_lifecycle.sql, same file that adds the `pos_create_attempted_at` phase marker)
- What is wrong: branch (b) moves a stale `syncing` order with no `lazywait_ref` to `failed` (or `dead_letter`) and schedules a retry, with the comment "The next attempt is safe to send because no POS ticket was created (we have no ref)." The ref is only known after the Create Order response is read and recorded. If the POST reached the POS and the worker timed out at its 15 s budget, or died between the response and `record_lazywait_sync`, the ticket exists and the row has no ref. The same file's header says Create Order has no idempotency key, so the retry creates a second kitchen ticket. `record_lazywait_sync` (20260708130000:132-176) also writes unconditionally with no check of the current state, so a late original worker can overwrite what the reaper decided.
- Evidence: 20260708140000:12-14 "NEVER re-POST — Create Order has no idempotency key" against :75-77 "(b) Stale 'syncing' WITHOUT a ref: the create never confirmed. ... The next attempt is safe to send because no POS ticket was created (we have no ref)." The replacement reaper treats the may-have-sent case separately: 20260721120000_lazywait_confirmation_lifecycle.sql:298 and :573 (`pos_create_attempted_at is not null` routes to confirmation_required instead of a resend).
- How to reproduce or confirm: read-only. Settle by running the pre-2026-07-21 pair on a clone: claim an order, set no ref, age `updated_at` past the cutoff, call the reaper, observe state `failed` with a next attempt time while a (simulated) ticket exists. Not executed against the superseded body here: the clone holds only the effective definitions. Marked likely rather than confirmed on that account.
- Impact: between 2026-07-08 and the 2026-07-21 redefinition, a timed-out or crashed send could be re-sent and print twice in a branch kitchen (food made twice). Not reachable today. Whether any production order was affected is unknown from the repository.
- Confidence: likely (the logic and the later fix are quoted; the superseded body was not executed)
- Suggested fix: already addressed by the phase marker in the later migration; nothing further except noting the window.
- Live step implied: none.
- Fixed since the pinned commit: yes, before the pinned commit (superseded in the pinned tree at supabase/migrations/20260721120000_lazywait_confirmation_lifecycle.sql:298, :573); the current tree carries the same.

### F-DBM-02-S005 The queue claim and the admin retry ignore orders.status = 'cancelled'

- Severity: medium
- Aspect: correctness, concurrency
- Where: supabase/migrations/20260708130000_lazywait_integration.sql:110-120 (function public.claim_lazywait_sync_batch), :198-208 (public.requeue_lazywait_order); supabase/migrations/20260708140000_lazywait_stale_reap.sql:138-149 (requeue redefined, same predicate)
- Effective: no (claim guarded by supabase/migrations/20261012120000_cancelled_orders_guard.sql:266 and :297; retry by supabase/migrations/20261015120000_cancelled_order_followups.sql)
- What is wrong: the claim selects any order in `pending` or `failed` that is due; it never looks at `orders.status`. The requeue accepts any order whose state is failed, blocked, dead_letter or skipped, cancelled or not. An order cancelled while it waited (online payment held, a retry backoff, a blocked or dead-lettered row an admin later cancelled) can still be sent to the kitchen, or re-queued by an administrator and then sent.
- Evidence: 20260708130000:114-118 `where lazywait_sync_state in ('pending','failed') and (sync_next_attempt_at is null or sync_next_attempt_at <= now()) order by ... limit ... for update skip locked`; :205-207 `where id = p_order_id and order_type <> 'delivery' and lazywait_sync_state in ('failed','blocked','dead_letter','skipped')`. The fix's own header, 20261012120000:1-12, describes it: "Nothing on the way to the kitchen looked at orders.status ... both sync claims handed one to the worker".
- How to reproduce or confirm: read-only. On a clone, the effective claim now contains `and status <> 'cancelled'` (verified in the catalog); the superseded body in the package does not.
- Impact: a cancelled order, possibly one already refunded, could print a kitchen ticket. Reachable in the window from 2026-07-08 until the 2026-10-12 guard; not reachable today.
- Confidence: confirmed (superseded bodies read; effective guard confirmed in the clone catalog)
- Suggested fix: already addressed by the later guard.
- Live step implied: none.
- Fixed since the pinned commit: yes, before the pinned commit (20261012120000 and 20261015120000 are in the pinned tree and the current tree).

### F-DBM-02-S006 The three place_order versions in this package accept inputs that later migrations bound (modifier cardinality, duplicates, note length)

- Severity: low
- Aspect: inputs, correctness
- Where: supabase/migrations/20260707121400_order_idempotency.sql:132-145, 207; supabase/migrations/20260708160000_sec_coupon_usage_race.sql:132-145, 207; supabase/migrations/20260709140000_payment_methods.sql:230-243, 302 (function public.place_order, pass 1 and the orders insert)
- Effective: no (cardinality and duplicates enforced by the deferred trigger in supabase/migrations/20260810132000_order_modifier_contract.sql; note length by trigger `trg_orders_note_length`, present in the clone catalog)
- What is wrong: pass 1 checks only that each supplied modifier id belongs to the product and is active. It does not enforce the group's `min_select`, `max_select` or `is_required` (columns exist from the catalog migration, supabase/migrations/20260707120200_catalog.sql:58-60), nor reject the same modifier id repeated. `p_notes` is stored without a length bound and the cart has no item-count bound. A forged client can omit a required choice, choose more than a group allows, or repeat a paid modifier.
- Evidence: 20260707121400:132-145 (loop with only `m.id = v_mod_id and m.is_active and pmg.product_id = v_product.id`). The later migration states it: 20260810132000:2-6 "historically did not enforce modifier-group min/max/required cardinality or duplicate modifier IDs".
- How to reproduce or confirm: read-only; the superseded bodies are not callable in the clone (only the last definition exists).
- Impact: orders the app UI would never produce, mainly an order missing a required choice that the kitchen cannot make as written; repeated modifiers only raise the customer's own price. No money is lost by the business through these paths. Window: 2026-07-07 until 2026-08-10 for cardinality.
- Confidence: confirmed (code read; later fix quoted)
- Suggested fix: already addressed. The cart-size and quantity bounds in the effective `place_order` were not checked by me and remain unknown.
- Live step implied: none.
- Fixed since the pinned commit: yes, before the pinned commit; the current tree carries the same.

### F-DBM-02-S007 New columns on public menu tables and app_settings inherit table-level SELECT, so anonymous callers read an administrator's user id and POS identifiers

- Severity: low
- Aspect: data, authorization
- Where: supabase/migrations/20260709140000_payment_methods.sql:30-31 (`app_settings.payment_updated_at`, `payment_updated_by`); supabase/migrations/20260708130000_lazywait_integration.sql:21-28 and supabase/migrations/20260708150000_lazywait_catalog_mapping.sql:28 (`lazywait_*` columns and `products.lazywait_price_ref` on tables with anonymous read)
- Effective: yes
- What is wrong: columns added by `alter table ... add column` pick up the table-level SELECT grant and the permissive policies. `app_settings` has the policy `app_settings_select_public` (roles anon and authenticated, `using (true)`); `products` and `branches` are readable for active rows by anon. So anyone with the public anon key can read `payment_updated_by` (the profile id of the administrator who last changed payment settings), `payment_updated_at`, and the Lazywait branch, category, item, price ids and `lazywait_price_ref` (POS price snapshot).
- Evidence: clone catalog, role `anon`: `has_column_privilege('anon','public.app_settings','payment_updated_by','select')` = true; with a non-null value set, `set local role anon; select payment_updated_by is not null from public.app_settings` returned `t` (rolled back). Same check true for `products.lazywait_item_id`, `lazywait_price_id`, `lazywait_price_ref`, `branches.lazywait_branch_id`, `categories.lazywait_category_id`, `modifiers.lazywait_addon_id`. The repository already knows: auditcur3 apps/mobile/src/lib/catalogSelect.ts:7-8 and :154 (`APP_SETTINGS_NEVER_SELECTED = ['payment_updated_by']`) stop the app from asking for them, but the grant is unchanged, so a direct PostgREST request still returns them.
- How to reproduce or confirm: the catalog queries above on a clone; no live call needed.
- Impact: low. An admin account identifier and POS internal ids become public. They are not credentials; the admin id helps target phishing or a profile lookup attempt, and the POS ids tell an outsider how the catalog is mapped. Nothing is writable through this.
- Confidence: confirmed
- Suggested fix: direction only: column-level revoke of these columns from anon (and authenticated where not needed), or move them to a staff-only table; keep the client select lists as they are.
- Live step implied: a migration (owner-approved apply); no deploy, but the customer app already omits the columns so no build is implied.
- Fixed since the pinned commit: partly. The app stopped selecting them (catalogSelect.ts above); the database grant is unchanged in the current tree (no revoke of these columns in any newer migration).

### F-DBM-02-S008 Orders gained internal POS sync columns while customers held table-level SELECT on orders

- Severity: low
- Aspect: data, authorization
- Where: supabase/migrations/20260708130000_lazywait_integration.sql:38-45 (`sync_last_error`, `sync_blocked_reason`, attempt counters, `lazywait_*`), against supabase/migrations/20260707120500_orders.sql:107 (`grant select on public.orders to authenticated;`)
- Effective: no (column-level contract in supabase/migrations/20260724200000_order_read_contracts.sql; in the clone `authenticated` cannot read `orders.sync_last_error`, `lazywait_order_id` or `sync_attempt_count`)
- What is wrong: with the table-level grant and a policy that lets a customer see their own order, each new column was readable by that customer from 2026-07-08 until the read-contract migration. `sync_last_error` is free text recorded from the POS client and can include upstream response text.
- Evidence: orders.sql:107 `grant select on public.orders to authenticated;`; 20260708130000:43 `alter table public.orders add column if not exists sync_last_error text;`. Clone check of the end state: sync_last_error false, sync_blocked_reason true, lazywait_ref true, lazywait_sync_state true for authenticated.
- How to reproduce or confirm: read-only; the historical grant state cannot be rebuilt in the clone (only the end state exists).
- Impact: low, own rows only; internal error text and POS references visible to the customer who owns the order for about two weeks, during which there were few real customers.
- Confidence: likely (the grant and the column are quoted; the window is inferred from file order)
- Suggested fix: already addressed. Pattern worth keeping: pair every `alter table orders add column` with an explicit column-grant decision.
- Live step implied: none.
- Fixed since the pinned commit: yes, before the pinned commit.

### F-DBM-02-S009 set_order_number truncates the sequence at one million and numbers 31 December evening orders with the old year

- Severity: low
- Aspect: money and time, correctness
- Where: supabase/migrations/20260709120000_sec_trigger_search_path.sql:36-38 (function public.set_order_number)
- Effective: no (replaced by supabase/migrations/20261006120000_rls_initplan_live_board_order_year.sql, which uses `at time zone 'Asia/Riyadh'` and `greatest(6, length(v_seq))`)
- What is wrong: `lpad(nextval('public.order_number_seq')::text, 6, '0')` truncates on the right once the number reaches seven digits, so order 1,000,000 becomes the suffix of order 100,000 and violates the unique index on `order_number`; `place_order` then catches `unique_violation` and returns an empty row when no idempotency key was supplied. The year comes from `now()` in the session time zone (UTC), so an order placed between 00:00 and 03:00 Riyadh time on 1 January is numbered with the previous year.
- Evidence: 20260709120000:36-38 `'SM-' || to_char(now(), 'YYYY') || '-' || lpad(nextval('public.order_number_seq')::text, 6, '0')`. Local check: `select lpad('1000000',6,'0')` returned `100000`; `show timezone` returned `Etc/UTC`. The later migration's header (20261006120000:60-64) records both.
- How to reproduce or confirm: the two SQL expressions above on any clone.
- Impact: low. A million orders is far away; the year label is cosmetic but appears on the receipt, console and POS ticket for a three-hour window each year.
- Confidence: confirmed
- Suggested fix: already addressed in the later migration. Related, still present in the effective `place_order` (unchanged from the three versions here): the `exception when unique_violation` handler returns `v_existing`, which is a null row when no idempotency key was passed; a unique violation from any other index would reach the client as an order with null fields. Only the order-number index could trigger it today.
- Live step implied: none.
- Fixed since the pinned commit: yes, before the pinned commit; the current tree carries the same.

### F-DBM-02-S010 set_payment_settings turns a NULL argument into "off" and can leave no payment method

- Severity: low
- Aspect: inputs, failure
- Where: supabase/migrations/20260709140000_payment_methods.sql:70-77 (function public.set_payment_settings)
- Effective: yes
- What is wrong: `online_payment_enabled = coalesce(p_online_enabled, false)` and `cash_payment_enabled = coalesce(p_cash_enabled, false)` turn a missing value into a disable, with no check that at least one method stays enabled. Both off makes `place_order` raise "No payment method is currently available" for every customer. The `payment_outage_mode_enabled` flag is stored but nothing in this package reads it.
- Evidence: 20260709140000:70-77. Local run with the harness admin setting: `select public.set_payment_settings(null, null)` left `online_payment_enabled = f, cash_payment_enabled = f`, rolled back. The audit trail added later (supabase/migrations/20261007120000_audit_trail.sql:383-388 lists these columns) records who changed them, which limits the damage to a mistake that can be reversed.
- How to reproduce or confirm: as above, in a transaction on a clone.
- Impact: an admin (admin role and AAL2) calling the RPC with nulls, or a client bug sending nulls, stops all ordering until corrected. Not data loss.
- Confidence: confirmed
- Suggested fix: direction only: reject NULL arguments and reject a combination with both methods off unless an explicit flag says so.
- Live step implied: a migration redefining the function; payment settings are inside the freeze (CLAUDE.md section 6), so this needs an owner exception.
- Fixed since the pinned commit: no (only definition; current tree unchanged).

### F-DBM-02-S011 confirm_order_payment accepted a second, different payment for an already paid order

- Severity: medium
- Aspect: money, concurrency and idempotency
- Where: supabase/migrations/20260709140000_payment_methods.sql:398-432 (function public.confirm_order_payment)
- Effective: no (supabase/migrations/20261003120000_moyasar_only_payments.sql:2200-2204 adds `if v_order.payment_status = 'paid' then raise exception 'order_already_paid_by_another_payment'` under the same row lock)
- What is wrong: after locking the order, the function returns early only if a paid record already carries the same (provider, provider_ref). It does not look at `orders.payment_status`. A second successful payment with a different reference passed the amount check, inserted a second `paid` record and rewrote `paid_at` and `payment_provider`, and the caller was told the order was paid. The customer is charged twice with nothing in the database marking the second charge for refund.
- Evidence: 20260709140000:403-408 (early return keyed on this payment only) and :416-432 (insert and update with no payment_status test). The replacement's header describes the same defect and says it was "Reproduced on the local chain (two paid rows, MULTIPLE_SUCCESSFUL_CAPTURES opened by the watchdog)" (20261003120000:2116-2129).
- How to reproduce or confirm: read-only here; reproduced by the author of the later migration. Not run by me because only the effective body exists in the clone.
- Impact: money wrongly taken, but only once online payment is enabled; online payment has never been enabled in production and the freeze (CLAUDE.md section 6) is in force.
- Confidence: confirmed (superseded code read; the later migration records its own reproduction)
- Suggested fix: already addressed.
- Live step implied: none.
- Fixed since the pinned commit: yes, before the pinned commit (20261003120000 is in the pinned tree and the current tree).

### F-DBM-02-S012 info: duplicate Lazywait mappings are allowed and the header calls the index a dedupe

- Severity: info
- Aspect: correctness, truth of comments
- Where: supabase/migrations/20260708130000_lazywait_integration.sql:31-33 (non-unique indexes on `branches.lazywait_branch_id` and `products.lazywait_item_id`), supabase/migrations/20260708150000_lazywait_catalog_mapping.sql:108-124 (public.set_lazywait_mapping)
- Effective: yes
- What is wrong: the comment says "Fast admin lookups / dedupe of the mapping", but the indexes are not unique and `set_lazywait_mapping` does not check for an existing holder of the id. Two local products can be mapped to one POS item, after which the importer's `update ... where lazywait_item_id = ...` updates both.
- Evidence: local run as the harness admin: mapping product 1 and then product 2 to the same id both succeeded; `count(*) where lazywait_item_id = 'lw-1'` returned 2 (rolled back). The mapping RPC itself is correct for missing rows (a miss raises P0002; the boolean receives 0 or 1 from a primary-key update, which converts cleanly).
- How to reproduce or confirm: as above.
- Impact: none observed; possibly intended for variants, which the effective importer now handles in `product_variants`.
- Confidence: confirmed
- Suggested fix: reword the comment or add a unique partial index once variants are the only fan-out.
- Live step implied: none.
- Fixed since the pinned commit: no (comment unchanged).
