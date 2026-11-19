# DBM-20 findings

Package: eight migrations, `20260826110000_checkout_zero_total_idempotency.sql`
through `20260827150000_menu_display_order.sql`. All eight read in full from
disk, in the ranges recorded in `results/coverage/DBM-20.tsv`. Execution was
done on a clone of `sma_chain_template` (`audit_dbm_20_1`), dropped afterwards.

No critical or high finding. One medium (a missing automated test on a
money-path idempotency branch, whose behaviour this audit confirmed correct by
running it), five low, four info.

Money path: `begin_checkout_session` is defined here and is the effective
definition. Five worked orders were predicted by hand and then run against it;
all five matched (arithmetic in `results/notes/schema-state/DBM-20.md`).

### F-DBM-20-010 The concurrent-retry recovery branch of begin_checkout_session has no automated test

- Severity: medium
- Aspect: tests, money, concurrency and idempotency
- Where: supabase/migrations/20260826110000_checkout_zero_total_idempotency.sql:133-174 (`public.begin_checkout_session`, the `exception when unique_violation` block)
- Effective: yes (no later `create or replace function public.begin_checkout_session` in supabase/migrations; grep of every file mentioning the name found definitions only in 20260712160000, 20260712170000 and this file)
- What is wrong: The branch that stops two free orders, or two settled sessions, being created for one cart key when two calls overlap is not exercised by any suite. The file says so itself: "NOT COVERED BY THE SUITE, and said plainly rather than left to be assumed" (line 158), and `supabase/tests/comp_members_test.sql` case 11 (lines 543-636) covers only the sequential retry. Under the severity table, a missing test on a money path is medium.
- Evidence: This audit ran the branch with two real connections on the clone. Connection A: `begin; begin_checkout_session(..., key K)` for a comped customer, then `pg_sleep(4)` before commit. Connection B, started 1.5 s later in autocommit, called it with the same key. B blocked, then returned A's session (`d4d2c400…`, `consumed`, order `5ddf4c56…`), identical to A's. Afterwards `select count(*) from checkout_sessions where idempotency_key = K` gave 1, and the same count on `orders` gave 1. So the code is correct today. Nothing will catch a regression in it.
- How to reproduce or confirm: on a clone, set up a comped customer with `online_payment_enabled = true`. Run the two connections as described: A holds its transaction open after the call, B issues the same call.
- Impact: A later edit to this block (for example, dropping the `delete` at line 172 or the key on line 132) would pass CI. It would then create duplicate free orders, or duplicate settled sessions, for flaky-network retries by comped customers or fully covered carts.
- Confidence: confirmed (no suite reaches the branch; the branch works as of the pinned commit)
- Suggested fix: add a two-connection case to the SQL harness, using `dblink` or a shell-driven second `psql` the way this audit did. Assert one session and one order per key.
- Live step implied: none

### F-DBM-20-001 A zero-total checkout can consume a new session against an order produced by a different call shape on the same key

- Severity: low
- Aspect: correctness, money, idempotency, data
- Where: supabase/migrations/20260826110000_checkout_zero_total_idempotency.sql:137-179 (`public.begin_checkout_session`)
- Effective: yes
- What is wrong: The recovery block finds the order that holds the idempotency key (lines 138-140). It then looks for a checkout session already linked to that order (lines 167-170). When none exists, it does not stop: it falls out of the block and marks the session it just inserted as `consumed` with `order_id` set to that order (lines 176-179). The order may have been created by `place_order` (cash) with the same cart key and a different cart. The session's snapshot and totals then describe an order that does not exist, and the comment above the block (lines 142-144, "Another call won the race, and its session is already settled") does not mention this path.
- Evidence: on the clone, as a comped customer: `place_order(branch, 'pickup', 1 x product 001, ..., key K, 'cash')` created order `837bed2e…` (`payment_method` cash, subtotal 32.00). `begin_checkout_session(branch, 'pickup', 2 x product 001, ..., key K)` then returned `status consumed`, `order_id 837bed2e…`, `total 0.00`. `select count(*), string_agg(payment_method::text, ','), max(subtotal) from orders where idempotency_key = K` gave `1|cash|32.00`. The mobile cart shares one key across both flows: `apps/mobile/src/store/CartProvider.tsx:31` (`useState<string>(() => uuidv4())`), rotated only when the item signature changes (lines 52-57). So switching payment method or order type keeps the key.
- How to reproduce or confirm: the two calls above, in one transaction on a clone, with `test.auth_uid` set to a customer who has an active `comp_members` row.
- Impact: No money is taken twice and no second order is made. The idempotency index holds. But a `checkout_sessions` row is left claiming a two-item online order it did not produce, which misleads anyone reconciling sessions against orders. The same can happen for a non-comped cart that is zero only through coupon plus points.
- Confidence: confirmed (reproduced locally); how often a real customer reaches it is unknown.
- Suggested fix: when the recovery finds the winning order but no session linked to it, delete this call's session and raise or return a clear "already placed" result. Do not bind the session to an order it did not create.
- Live step implied: migration apply (owner approval, §5)

### F-DBM-20-002 Erasure comment says auth.users.phone is proven; the comp migration says it is not, and erasure keys deletions on it

- Severity: low
- Aspect: truth of comments, data, account deletion
- Where: supabase/migrations/20260827110000_comp_erasure.sql:50-59, 94-113 (`public.anonymize_account_data`); the same comment carried into the effective definition at supabase/migrations/20260919120000_security_audit_db_hardening.sql:51; the contradicting statement at supabase/migrations/20260827100000_comp_members_by_phone.sql:334-336
- Effective: yes (the effective body in 20260919120000 keeps the comment, the `auth.users` precedence and the comp deletes, per grep at its lines 51, 71, 87, 93)
- What is wrong: `comp_erasure.sql:50` says "auth.users.phone FIRST: it is set by verified OTP". `comp_members_by_phone.sql:334-336` says "`auth.users.phone` is set when an OTP is REQUESTED and confirmed only when it is answered, so a row can legitimately hold an unproven number". The second is consistent with how Auth's phone sign-in creates a user before verification. The erasure function reads `auth.users.phone` without checking `phone_confirmed_at` (line 54). It then deletes every `otp_challenges`, `whatsapp_message_logs` and unclaimed `comp_members` row for that number, and blanks matching audit phones (lines 95-112).
- Evidence: the quoted lines. `comp_members_by_phone.sql:344-347` applies `u.phone_confirmed_at is not null` when resolving a phone to an account, for the reason the erasure comment denies.
- How to reproduce or confirm: on a clone, insert an `auth.users` row with `phone` set and `phone_confirmed_at` null. Add an unclaimed comp row for that number, call `anonymize_account_data` for the user, and the comp row is deleted.
- Impact: Small and probably unreachable through the product. Deletion needs a session for the account, and an account that holds an unconfirmed phone normally has no session. If one did, its erasure would delete another person's OTP and WhatsApp log rows and an administrator's pending comp for that number. The main defect is a false safety claim in the comment, repeated in the current definition.
- Confidence: likely (comment contradiction confirmed; reachability of an unconfirmed-phone account with a live session is unknown)
- Suggested fix: correct the comment. Consider preferring `auth.users.phone` only when `phone_confirmed_at` is set, as `admin_set_comp_member` does.
- Live step implied: migration apply (owner approval, §5) if the predicate changes; none for a comment-only fix in a new file

### F-DBM-20-003 reorder_products' lock does not stop the concurrent insert or move-in its comment says it stops

- Severity: low
- Aspect: concurrency, truth of comments
- Where: supabase/migrations/20260827150000_menu_display_order.sql:116-121, 141-151 (`public.reorder_products`); also docs/MIGRATIONS.md:1730 (ledger row 74, "additionally takes `FOR UPDATE` on the category before counting")
- Effective: yes (no other definition of `reorder_products` in supabase/migrations)
- What is wrong: The comment at lines 116-118 reads: "Lock the category's rows ... BEFORE counting. Without it, a concurrent insert or a product moved into this category between the count and the update would slip past both checks below." `select ... for update` locks only the rows already in the category. It does not block an INSERT of a new product, or an UPDATE that moves a product in from another category. Either can commit between the `count(*)` at line 123 and the `update` at line 157, which is the collision lines 141-148 say is refused. Separately, a NULL element in `p_ids` is reported as `duplicate_ids` (line 112, since `count(distinct)` ignores NULL), and `reorder_categories` does the same (line 67).
- Evidence: on the clone, connection A held `select id from products where category_id = 'c0000000…01' for update` for 5 s. Connection B, with `statement_timeout = 2s`: an `insert into products (category_id, ...)` into that category returned "insert did not wait". An `update products set category_id = 'c0000000…01'` moving a row in returned "move-in did not wait". Only a move-out of a locked row timed out ("while locking tuple (0,1)"). Separately, `reorder_categories(array[null, gen_random_uuid()])` and `reorder_products(c, array[null])` both raised `22023 duplicate_ids`.
- How to reproduce or confirm: the two-connection probe above.
- Impact: Cosmetic: in a millisecond window two products can share a rank, so menu order within one category falls back to the tie-break. The guard is weaker than documented, in both the comment and ledger row 74.
- Confidence: confirmed
- Suggested fix: lock the category row (`select ... from categories where id = p_category_id for update`) and have product writes that change `category_id` take the same lock. Otherwise reword the comment and ledger row to say what the lock covers (deletes and moves out). Report NULL ids as their own error.
- Live step implied: migration apply (owner approval, §5) for a lock change; none for a doc correction

### F-DBM-20-004 Product-image delete policy could not work without a SELECT policy, contrary to the file's note

- Severity: low
- Aspect: correctness, truth of comments, data retention
- Where: supabase/migrations/20260827140000_product_images_bucket.sql:36-41, 58-61 (policy `product_images_admin_delete` on `storage.objects`)
- Effective: no (fixed by `product_images_admin_delete_select`, supabase/migrations/20261005120000_server_input_bounds.sql:365-372)
- What is wrong: The note at lines 36-41 says no SELECT policy is needed, and the file creates only insert, update and delete policies. Supabase Storage deletes only rows the caller can also SELECT. So from this apply until 20261005120000, an administrator's `remove()` matched nothing and reported success, and replaced product photos stayed publicly served.
- Evidence: 20261005120000_server_input_bounds.sql:36-40: "storage.objects has no SELECT policy for the two image buckets. Supabase Storage deletes only rows the caller can also SELECT, so an administrator's remove() matched nothing and returned success. Old banner and product images stayed public." The client calls remove from `src/lib/api.ts` (`productImages.removeByUrl`, after line 1285).
- How to reproduce or confirm: needs a running Storage server, not available on the local harness (unknown locally); the later migration's own analysis is the evidence.
- Impact: Photos an administrator believed deleted stayed reachable at their public URL. They are menu images, not personal data, so the impact is retention and cost.
- Confidence: likely (taken from the later migration's measured analysis; not reproduced here)
- Suggested fix: none needed now; already fixed. Orphans uploaded before 20261005120000 may still exist in the bucket.
- Live step implied: optional read-only listing of the bucket to find orphans (owner decision)

### F-DBM-20-005 Payment release and admin Retry defined here did not refuse a cancelled order

- Severity: low
- Aspect: state machines, order lifecycle
- Where: supabase/migrations/20260827120000_lazywait_delivery_sync.sql:142-190 (`public.requeue_lazywait_order`), 207-259 (`public.confirm_order_payment`)
- Effective: no (`requeue_lazywait_order` redefined at 20261015120000_cancelled_order_followups.sql:253, whose comment at line 310 says it "Refuses a cancelled order ... (since 20261015120000)"; `confirm_order_payment` redefined at 20261003120000_moyasar_only_payments.sql:2170)
- What is wrong: Neither body reads `v_order.status`. `confirm_order_payment` moves any `awaiting_payment` order to `pending` for the POS (lines 250-253), even if it was cancelled while waiting. `requeue_lazywait_order` re-queues a failed, blocked or dead-letter order whatever its status (lines 179-187). This file is what widened both to delivery orders.
- Evidence: the quoted bodies; neither contains `status` outside `lazywait_sync_state`, `sync_status` and `payment_status` (grep of lines 142-259).
- How to reproduce or confirm: on a chain truncated at this migration, cancel an `awaiting_payment` online order and call `confirm_order_payment` as `service_role`. The order becomes `pending` for the POS.
- Impact: While these definitions were live (2026-08-27 to October), online payment was disabled, so the payment path could not be reached. The admin Retry path could send a ticket to the kitchen for a cancelled failed order. Both are closed in the effective definitions, which were not re-audited here; DBM packages covering 20261003120000 and 20261015120000 should confirm.
- Confidence: confirmed for these bodies; whether the effective ones close it fully is left to their packages.
- Suggested fix: none here; superseded.
- Live step implied: none

### F-DBM-20-006 Admin customer search treats LIKE metacharacters and short prefixes as match-all

- Severity: info
- Aspect: inputs
- Where: supabase/migrations/20260827090000_admin_search_phone_normalization.sql:77-85, 102-107 (`public.admin_search_role_candidates`)
- Effective: yes (no later definition)
- What is wrong: `v_query` goes into `ilike '%' || v_query || '%'` unescaped, so `%` and `_` act as wildcards. The partial-phone arm keeps a bare country code: `+966` reduces to `966`, length 3, not stripped (line 80 needs more than 3). That matches every stored Saudi mobile. Arabic-Indic digits are not recognised by `normalize_ksa_e164`, so a number typed with them finds nobody.
- Evidence: on the clone, as an administrator, with two synthetic customer profiles (one mobile stored without `+`, one with): `'+966'` returned 2 rows, `'05'` 2, `'%%'` 3 (every profile), and the complete trunk-zero form of the first mobile 1. `normalize_ksa_e164` returned null for a synthetic `05…` mobile written in Arabic-Indic digits. (Test numbers omitted here per the format rules.)
- How to reproduce or confirm: the calls above with `test.auth_uid` and `test.is_admin` set.
- Impact: Admin-only, and the result is capped at 50 rows. An administrator can see more customers than intended for a query; there is no cross-role exposure.
- Confidence: confirmed
- Suggested fix: escape `%`, `_` and `\` in `v_query`. Map Arabic-Indic digits before normalizing.
- Live step implied: migration apply if changed

### F-DBM-20-007 A claimed comp follows the account, not the number, after a phone change

- Severity: info
- Aspect: correctness, money
- Where: supabase/migrations/20260827100000_comp_members_by_phone.sql:172-175 (`claim_comp_membership`), 216-235 (`handle_auth_user_phone_confirmed`), 323-354 and 387-394 (`admin_set_comp_member`)
- Effective: yes
- What is wrong: The claim runs only on the trigger `on_auth_user_phone_confirmed`, whose `WHEN` is `old.phone_confirmed_at is null and new.phone_confirmed_at is not null` (measured on the clone with `pg_get_triggerdef`). An account that claimed number X keeps the comp after changing its phone to Y. A later owner of X is not comped, and re-adding X by phone updates the old account's row: `profile_id = coalesce(profile_id, v_profile)` at line 391 keeps the old holder. `admin_set_comp_member` also accepts `p_user_id` and `p_phone` together without checking that the phone belongs to that account (lines 323-326).
- Evidence: the quoted lines and the measured trigger definition.
- How to reproduce or confirm: on a clone, comp X, sign up as A with X confirmed, then update A's `auth.users.phone` to Y with `phone_confirmed_at` already set. The comp stays on A.
- Impact: The owner asked for "the number" to be comped. After a phone change the comp sits with the wrong person until an administrator notices. `admin_list_comp_members` shows `phone_e164` beside the account's current `phone_number`, so it is visible.
- Confidence: likely (follows from the trigger predicate; Auth's exact phone-change column behaviour was not exercised)
- Suggested fix: decide whether a comp is keyed on the number or the account. If on the number, unbind on phone change.
- Live step implied: owner decision

### F-DBM-20-008 Adjacent ledger rows record body hashes on two different bases without naming either

- Severity: info
- Aspect: recorded fingerprints, documentation truth
- Where: docs/MIGRATIONS.md:1723 (row 67) and 1724-1726 (rows 68-70)
- Effective: yes (current documentation)
- What is wrong: Row 67 gives `begin_checkout_session` as `1cc3338fa229…` (6 408 chars), which is `md5(prosrc)`. Rows 68-70 give `9d476656ccdf…` (3 028), `55009930c7bf…` (5 579), `37e0162ca97f…` (4 282) and others, which are `md5(pg_get_functiondef(oid))`. Neither row states its basis, and the skel column for rows 67-72 is `—` while the live column says `=`.
- Evidence: on the clone, each file was applied in a rolled-back transaction and both bases computed. `begin_checkout_session` md5(prosrc) `1cc3338fa229…`/6408 and functiondef `11931d256328…`/6828. `admin_search_role_candidates` prosrc `5812e65f82e9…`/2812 and functiondef `9d476656ccdf…`/3028. All ten recorded values in rows 67-70 reproduce on the basis given above. The sha256 prefixes recorded for 20260827110000 (`ab22ecc4807c`), 20260827130000 (`0298a4d9294f`), 20260827140000 (`606d06ed9466`) and 20260827150000 (`d89df6be3b2f`) recompute, as do the skels for rows 73-74.
- How to reproduce or confirm: as above.
- Impact: Every value is correct. A reader re-checking row 67 on the functiondef basis used by its neighbours would get a mismatch: the trap §3.2 names.
- Confidence: confirmed
- Suggested fix: state the basis on each recorded hash.
- Live step implied: none

### F-DBM-20-009 lazywait_requeue_eligibility keeps a parameter no branch reads

- Severity: info
- Aspect: dead code
- Where: supabase/migrations/20260827120000_lazywait_delivery_sync.sql:113, 121-133 (`public.lazywait_requeue_eligibility`); mirror src/lib/lazywaitRequeue.ts (`RequeueRow.order_type`)
- Effective: yes (20261015120000 mentions the function only in comments and calls; no redefinition)
- What is wrong: With the delivery branch removed, `p_order_type` is unused in the `case`. The parameter was kept, so callers still pass it at line 163.
- Evidence: lines 121-133 contain no reference to `p_order_type`.
- How to reproduce or confirm: read the body.
- Impact: none; a signature that suggests order type matters when it does not.
- Confidence: confirmed
- Suggested fix: leave it, or drop it in a later signature change together with the client mirror.
- Live step implied: none
