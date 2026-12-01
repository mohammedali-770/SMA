# DBM-20 second read: findings

Independent second read of package DBM-20 (eight migrations, 2026-08-26 to 2026-08-27), lenses PLAN 5.1 on every line and 5.2 for each statement. Pinned tree: the audit plan working copy. Current tree: the default-branch copy of 2026-11-24 (50a2241). I did not open anything under `results/` other than my two files.

Conventions. Migration paths are written as `supabase/migrations/<date>…_<name>.sql`: the six-digit time part is replaced by an ellipsis so the file holds no run of nine or more digits. The name after the ellipsis is unique. Line numbers refer to the file itself. No fixture phone numbers are written; they are described. All eight files are byte-identical in the current tree, so "present today" depends only on whether a later migration redefines the object.

What I executed. Local clones of the chain template only (`audit_dbm_20_1`, `_2`, `_3`, dropped at the end). Note the template already carries post-pin migrations, so for objects redefined after the pin I applied the pinned file's text to a clone before testing it, and said so. Nothing live was touched.

Checked and found sound (no finding): the `is_admin()` gate runs before any read or write in every admin function of the package; `claim_comp_membership`, `mark_phone_verified`, `confirm_order_payment` and `anonymize_account_data` are executable by `service_role` only (`proacl` read from the clone); `authenticated` holds column UPDATE on `profiles.email` and `profiles.full_name` only, so the "phone cannot be self-asserted" premise of the comp-by-phone design holds; `comp_members` client SELECT is limited to `profile_id` and `is_active`, with own-row RLS; the concurrent-retry branch of `begin_checkout_session` that its own comment says is untested works (two overlapping sessions produced one session and one order); the three watchdog changes the header claims (only two filter lines differ from the 20260721 body) hold by diff; the 20260827 `anonymize_account_data` body equals the 20260806 body plus exactly the comp statements, as its header says; the delivery trigger, the TS mirror `src/lib/lazywaitRequeue.ts` and the SQL predicate agree; no file contains dynamic SQL; `search_path` is pinned on every definer function.

### F-DBM-20-S001 begin_checkout_session returns an existing session without comparing the call's inputs, so a changed coupon, points, branch, order type, address or note is silently ignored

- Severity: high
- Aspect: correctness, money path, idempotency, inputs
- Where: `supabase/migrations/20260826…_checkout_zero_total_idempotency.sql:91-98` (`public.begin_checkout_session`); client key rule `apps/mobile/src/store/CartProvider.tsx:50-58` and `apps/mobile/src/features/cart/cartOrderBody.ts:44`
- Effective: yes (last definition at the pinned commit; superseded after the pin, see Fixed since)
- What is wrong: the retry lookup matches on customer and idempotency key only (`and (order_id is not null or (status = 'pending_payment' and expires_at > now()))`) and returns the row before the cart is priced. The app rotates the key only when `cartOrderSignature(items)` changes, and that signature covers the item list alone. So the same items with another coupon, loyalty points, order type, branch, address or note reuse the key and receive the earlier session, with the earlier total and snapshot. This file also widens the match to every settled session (`order_id is not null`), which never expires, so a key stays bound to its first order forever. The lookup also runs above the online-payment gate and above branch validation.
- Evidence: lines 91-98 `select * into v_existing from public.checkout_sessions where customer_id = v_customer and idempotency_key = p_idempotency_key and (order_id is not null or (status = 'pending_payment' and expires_at > now())) order by created_at desc limit 1; if found then return v_existing;`. CartProvider.tsx:53-58 `const orderSignature = useMemo(() => cartOrderSignature(items), [items]); useEffect(() => { ... setIdempotencyKey(uuidv4()); }, [orderSignature]);`. Local run (pinned function applied to a clone, one customer, two items): first call, no coupon, note "first": session total 64.00. Second call, same key, coupon SEEDPCT15, note "second": the SAME session id came back, total 64.00, coupon empty, note "first". A fresh key with the coupon priced 54.40.
- How to reproduce or confirm: apply the pinned file to a clone of the chain template; as an authenticated customer call `begin_checkout_session(branch, 'pickup', items, null, null, 'first', 0, K)` then the same call with `p_coupon_code => 'SEEDPCT15'` and `p_notes => 'second'`; compare the two returned rows and the row for a fresh key.
- Impact: once online payment is switched on, payment-initiate invoices `checkout_sessions.total` and the order is built from `checkout_sessions.snapshot`, so a customer who changes order type, address, coupon or points after opening a card payment pays the old total and the kitchen receives the old order (for example a pickup ticket for a delivery order). Reachable today only on the comped zero-total path and on any path that calls this RPC; the card path is dormant while online payment is off.
- Confidence: confirmed (reproduced locally; the key rule is read from the client source). The money consequence beyond the returned row follows from reading payment-initiate and finalize, which are outside this package.
- Suggested fix: compare a fingerprint of every priced input and refuse or replace on mismatch; keep the key rotation but do not rely on it for correctness.
- Live step implied: a new migration (apply is a section 5 action) and a client release if the key rule changes.
- Fixed since the pinned commit: yes. `supabase/migrations/20261020…_checkout_session_input_match.sql` adds `checkout_sessions.input_fingerprint` (:126), compares it (:215) and raises `checkout_session_mismatch: order_placed` (:220) or `payment_open` (:235). A later file (20261024…_cash_order_input_match_expired_session_lookup) reuses the fingerprint. Present in the current tree: no, for the function; this file is unchanged but superseded.

### F-DBM-20-S002 admin_search_role_candidates matches a digit fragment of any query against every phone, so a name or e-mail containing a digit floods the result and the real match falls past the limit

- Severity: medium
- Aspect: correctness, inputs, regression
- Where: `supabase/migrations/20260827…_admin_search_phone_normalization.sql:77-85` and `:107` (`public.admin_search_role_candidates`)
- Effective: yes
- What is wrong: `v_digits` is the digits of the whole query, whatever the query is. Line 107 `or (v_digits <> '' and ph.hay like '%' || v_digits || '%')` then matches every profile whose normalized phone contains those digits. The previous definition (`20260810…_staff_access_directory.sql:34-37`) matched the phone column against the whole query string, so a query that was not a phone matched no phone. Results are ordered by name and cut at the limit (maximum 50), so the intended person can be dropped. A query such as a bare "05" reduces to one digit and matches any Saudi mobile.
- Evidence: lines 77-85 strip non-digits and prefixes; line 107 as quoted. Local run on a clone with 300 customers holding phones and one customer with no phone and the e-mail "zed7@example.com": `admin_search_role_candidates('zed7@example.com', 20)` returned 20 rows and the target was NOT among them; with limit 50 the target was still absent; the control `select count(*) from profiles where email ilike '%zed7@example.com%'` returned 1. The query without a digit returned 0 rows (no phone noise), so the noise comes from the digit alone.
- How to reproduce or confirm: on a clone, insert a few hundred profiles with phones, one with an e-mail containing a digit, set the admin test settings, call the function with that e-mail and limit 20 or 50.
- Impact: administrators searching by e-mail or name containing a digit (common) on the comped-customers panel and the staff-role picker see unrelated customers and may not see the person they typed, with their e-mails and phones displayed. Grows with the customer base. Workaround: type only a letters-only fragment.
- Confidence: confirmed.
- Suggested fix: apply the phone arms only when the query looks like a phone (digits, plus, spaces, hyphens only), and keep the text arms otherwise; or rank exact matches first before applying the limit.
- Live step implied: a new migration (section 5).
- Fixed since the pinned commit: no. The function is not redefined after this file; the current tree still holds it at `supabase/migrations/20260827…_admin_search_phone_normalization.sql:77-107`.

### F-DBM-20-S003 claim_comp_membership can raise a unique violation inside the Auth triggers, which have no exception handler, so a sign-in or phone confirmation can fail

- Severity: low
- Aspect: concurrency, failure
- Where: `supabase/migrations/20260827…_comp_members_by_phone.sql:164-175` (`public.claim_comp_membership`), callers at `:210` (`handle_new_user`), `:232` (`handle_auth_user_phone_confirmed`) and `:268` (`mark_phone_verified`)
- Effective: yes (the claim; `handle_new_user` is later redefined by `20261005…_server_input_bounds.sql:231-264` with the same unprotected call at :260)
- What is wrong: the function checks `exists (select 1 from comp_members where profile_id = p_user_id)` and then updates the pending row. Under READ COMMITTED an administrator's concurrent `admin_set_comp_member` for the same account inserts a row the check cannot see; the claim's update then collides with `comp_members_profile_uidx` and raises 23505. None of the three callers wraps the call, so the error aborts the Auth update (or the user insert) that fired the trigger.
- Evidence: line 164 `if exists (select 1 from public.comp_members where profile_id = p_user_id) then return false;`, lines 172-175 the update. Local two-session run on a clone: a pending row existed for a number; session A (uncommitted) comped the account by id; session B called `claim_comp_membership(account, number)`; B waited for A to commit and then failed with `duplicate key value violates unique constraint "comp_members_profile_uidx"`.
- How to reproduce or confirm: as above, with A holding its transaction open for a few seconds.
- Impact: one failed phone confirmation or login for a customer who is being comped at that same moment; a retry succeeds (the exists check then returns false). A perk lookup should not be able to block authentication.
- Confidence: confirmed (race reproduced); likelihood in production is very low.
- Suggested fix: catch `unique_violation` in the claim and return false, or take a per-profile advisory lock in both writers.
- Live step implied: a new migration (section 5).
- Fixed since the pinned commit: no. Current tree: `supabase/migrations/20260827…_comp_members_by_phone.sql:164-175` unchanged, call at `20261005…_server_input_bounds.sql:260` unchanged.

### F-DBM-20-S004 a pending comp row can become impossible to deactivate: the claim skips it and the admin RPC refuses with an instruction that has no tool

- Severity: low
- Aspect: correctness, state machine, data
- Where: `supabase/migrations/20260827…_comp_members_by_phone.sql:164-166` and `:359-365` (`claim_comp_membership`, `admin_set_comp_member`)
- Effective: yes
- What is wrong: if an account already has its own membership row, the claim returns false and the pending row for the same number stays unclaimed and active. Once the account's number is confirmed, an admin call by phone resolves the account, finds two matching rows and raises "That number and that customer are already two separate comped entries. Remove one first." There is no function that removes a comp row (the only statement deleting from the table is inside the erasure function). A call by account touches only the account's own row.
- Evidence: lines 359-365 `select count(*) into v_hits ... if v_hits > 1 then raise exception 'That number and that customer are already two separate comped entries. Remove one first.'`. Local run on a clone: number comped while the account's phone was unconfirmed (pending row), the account comped by id (second row), the phone confirmed through the Auth update, then a deactivate-by-phone call: `ERR P0001 : That number and that customer are already two separate comped entries. Remove one first.`; a deactivate-by-account call changed only the account's row; the pending row stayed `is_active = true`. A catalog query found exactly one function body that deletes from `comp_members` (the erasure function).
- How to reproduce or confirm: steps above; all through the public RPCs.
- Impact: an administrator who believes both entries are off leaves an active pending comp. It matters only if the account is later deleted and the number re-registered, or the number passes to another person: the next confirmation of that number is comped. Account erasure does remove such a row.
- Confidence: confirmed.
- Suggested fix: let the by-phone path act on the pending row when the account row is the other match, or provide a delete RPC, or make the claim merge the two rows.
- Live step implied: a new migration (section 5).
- Fixed since the pinned commit: no. Current tree: same lines, no later redefinition of `admin_set_comp_member`.

### F-DBM-20-S005 the claim runs only when phone_confirmed_at first becomes non-null, so a customer who later changes to a comped number is not claimed by the Auth trigger

- Severity: info
- Aspect: correctness
- Where: trigger `on_auth_user_phone_confirmed` (defined before this package, read from the chain: `AFTER UPDATE OF phone_confirmed_at ... WHEN (old.phone_confirmed_at IS NULL AND new.phone_confirmed_at IS NOT NULL)`); `supabase/migrations/20260827…_comp_members_by_phone.sql:216-235`
- Effective: yes
- What is wrong: the header calls the confirmation "the one moment the number becomes trustworthy" and wires the claim to it. For an account whose phone was already confirmed, a later change of number does not move `phone_confirmed_at` from null, so this trigger would not fire; only the WhatsApp verification path (`mark_phone_verified`) claims on a later date.
- Evidence: trigger definition read from `pg_trigger` on the clone (quoted above). I did not run Supabase Auth, so whether Auth clears `phone_confirmed_at` during a number change is not verified.
- How to reproduce or confirm: a Supabase Auth integration run of a phone change on a confirmed account, with a pending comp for the new number.
- Impact: late, not wrong: the comp applies at the next WhatsApp verification. Information for the owner, no known live case.
- Confidence: suspected; settled by an Auth integration run.
- Suggested fix: also claim on a phone change, or document that a number change claims at the next verification.
- Live step implied: none unless changed.
- Fixed since the pinned commit: no. Current tree unchanged.

### F-DBM-20-S006 erasure clears comp_member_audit.target_phone only for the customer's current number, so an earlier number stays on the permanent trail

- Severity: medium
- Aspect: data, retention, privacy
- Where: `supabase/migrations/20260827…_comp_erasure.sql:54-59` and `:109-113` (`public.anonymize_account_data`)
- Effective: no for this copy (superseded by `20260919…_security_audit_db_hardening.sql`, then redefined again after the pin); the same logic is the effective one and is still present today
- What is wrong: the number to purge (`v_phone`) comes from the account's current Auth phone, and the audit update matches rows by that value only (`where public.normalize_ksa_e164(target_phone) = v_phone`). Audit rows carry both `target_user_id` and `target_phone`, but the update never uses `target_user_id = p_user_id`. If the customer changed number after being comped by phone, or if no phone resolves at erasure time, the older number stays in `comp_member_audit` after the account is gone (the user id is nulled by the foreign key). The header of this file calls that column "precisely the field that re-identifies a customer who asked to be forgotten". The free-text `reason` is not touched either.
- Evidence: lines 59, 110-112 `v_phone := public.normalize_ksa_e164(v_raw_phone); ... update public.comp_member_audit set target_phone = null where public.normalize_ksa_e164(target_phone) = v_phone;`. Local run using the effective function on the clone: an account with a confirmed phone, comped by account then by phone (audit rows with the phone), the Auth phone then changed, `anonymize_account_data` returned `comp_audit_phones_cleared` 0 and both audit rows kept `target_phone` and `target_user_id`.
- How to reproduce or confirm: as above; query `comp_member_audit` after the call.
- Impact: a retained personal number linked to a comp decision after an erasure request, in a table described as permanent. Narrow trigger (a changed number, or an account whose phone is gone) but a privacy-compliance gap.
- Confidence: confirmed.
- Suggested fix: also `update comp_member_audit set target_phone = null where target_user_id = p_user_id`, and decide whether `reason` needs the same treatment.
- Live step implied: a new migration (section 5); the function is on the account-deletion path.
- Fixed since the pinned commit: no. Current tree: `supabase/migrations/20261023…_payment_records_retention_and_limits.sql:329-331` carries the same value-only match.

### F-DBM-20-S007 none of the eight files enforces the earlier file it depends on or verifies its own outcome; for the erasure function the missing guard fails silently

- Severity: low
- Aspect: migration file, failure
- Where: `supabase/migrations/20260827…_comp_erasure.sql:61-114` (reads `comp_members.phone_e164` and `comp_member_audit.target_phone`, created by `20260827…_comp_members_by_phone.sql:58-59` and `:134-135`); the other seven files have no verification block
- Effective: yes (property of the files)
- What is wrong: the erasure body is stored without name resolution. Applied before the comp-by-phone file it would install cleanly and then raise an undefined-column error for every call, on the deletion path. The comp-by-phone file does fail loudly if `comp_members` is missing, and the others apply in any order. None has a `do $$` block asserting the stored body, grants or counts, so a transcription slip in an inline apply would pass silently.
- Evidence: full read of the eight files: no `to_regclass`, `information_schema` or `raise exception` precondition in `comp_erasure`; no `do $$` block anywhere except the two small idempotency guards at `comp_members_by_phone:77-85` and `:101-122`. Docs ledger row 70 records the order as a human fact.
- How to reproduce or confirm: apply the erasure file to a database that lacks the new columns, then call the function.
- Impact: none in production (applied in order, rows 69 then 70); a replay or a fresh rebuild out of order would break erasure unseen. The account-delete worker would retry and then park the request for manual review.
- Confidence: likely (reasoned from how plpgsql stores bodies; not run).
- Suggested fix: add a leading precondition block and a closing assertion to files that touch the deletion or money paths.
- Live step implied: none for the applied files; a convention for future ones.
- Fixed since the pinned commit: no. Current tree unchanged.

### F-DBM-20-S008 requeue_lazywait_order in this file re-queues a cancelled order

- Severity: low
- Aspect: correctness, state machine
- Where: `supabase/migrations/20260827…_lazywait_delivery_sync.sql:142-190` (`public.requeue_lazywait_order`) and `:107-134` (`lazywait_requeue_eligibility`, which takes no order status)
- Effective: no (redefined by `20261015…_cancelled_order_followups.sql`, before the pin)
- What is wrong: the function locks the order and asks the eligibility predicate, which sees only sync fields. A cancelled order in `failed`, `blocked`, `dead_letter` or `skipped` is therefore reported `requeued` and set to `pending`.
- Evidence: lines 156-166 contain no `status` check. Local run with this file applied to a clone: an order set to status `cancelled`, sync state `failed`, then `requeue_lazywait_order(id)` returned status `cancelled` with sync state `pending`; the stored body does not contain `order_cancelled`.
- How to reproduce or confirm: as above.
- Impact: while this definition ran (2026-08-27 until the later file was applied), an administrator pressing Retry on a cancelled failed order re-entered the POS queue. The later file's own header says such an order then sat pending until the stale sweep dead-lettered it and the customer received a false "could not send your order" push.
- Confidence: confirmed.
- Suggested fix: already made in the later file.
- Live step implied: none.
- Fixed since the pinned commit: yes (before the pin): `supabase/migrations/20261015…_cancelled_order_followups.sql:272-275` refuses with `order_cancelled`.

### F-DBM-20-S009 confirm_order_payment inserts a 'failed' payment record and then raises, so the record is always rolled back

- Severity: low
- Aspect: failure, data
- Where: `supabase/migrations/20260827…_lazywait_delivery_sync.sql:234-238` (`public.confirm_order_payment`)
- Effective: no for this copy (redefined by `20261003…_moyasar_only_payments.sql:2205-2209`, unchanged logic)
- What is wrong: on an amount mismatch the function inserts a `failed` row into `payment_records` and then `raise exception`; the exception aborts the call's transaction, so the row never persists and no trace of the mismatching confirmation remains in the table.
- Evidence: lines 234-238 `if p_amount is distinct from v_order.total then insert into public.payment_records (...) values (..., 'failed', coalesce(p_amount, 0), p_raw); raise exception 'Payment amount % does not match order total %', ...`. Local run with this file applied to a clone: a call with amount 5.00 against a 0.00 order raised the mismatch error; afterwards `select count(*) from payment_records where order_id = <order> and provider_ref = 'ref-mismatch-1'` returned 0.
- How to reproduce or confirm: as above.
- Impact: any reconciliation that expects a `failed` record for a mismatching capture finds none; the watchdog rule PAYMENT_AMOUNT_MISMATCH reads only `paid` rows, so it is unaffected. Payment code is frozen (section 6), so this is recorded only.
- Confidence: confirmed.
- Suggested fix: record the mismatch in a way that survives the raise (return a result instead of raising, or log in an autonomous step), when payment work is next approved.
- Live step implied: payment migration, frozen under section 6.
- Fixed since the pinned commit: no. Current tree: `supabase/migrations/20261003…_moyasar_only_payments.sql:2205-2209` still inserts then raises.

### F-DBM-20-S010 the watchdog fix is announced as covering failed delivery orders, but R1 and R7 still need payment_status = 'paid', so the real (cash) population stayed blind

- Severity: info
- Aspect: truth of comments, monitoring
- Where: `supabase/migrations/20260827…_watchdog_delivery_coverage.sql:12-18` (header) and `:163`, `:279` (the `payment_status = 'paid'` filters kept in R1 and R7)
- Effective: no (redefined by `20260831…_watchdog_cash_order_coverage.sql` and later)
- What is wrong: after removing the pickup filter the two rules still require a paid order. Cash orders keep `payment_status = 'pending'` for life, so a cash delivery order that stuck in `syncing`, `blocked` or `dead_letter` raised no critical incident. The header presents the change as closing the delivery blind spot.
- Evidence: line 163 `where o.payment_status = 'paid' and o.status <> 'cancelled'` and line 279 `where o.payment_status = 'paid' and o.lazywait_sync_state = 'dead_letter'`; the follow-up file header (`20260831…_watchdog_cash_order_coverage.sql:1-20`) measures 63 of 65 orders as cash and lists the uncovered states.
- How to reproduce or confirm: read of the two filters plus the follow-up header; not run.
- Impact: none now (closed before the pin); the file's own claim was incomplete for four days.
- Confidence: confirmed by reading.
- Suggested fix: already made.
- Live step implied: none.
- Fixed since the pinned commit: yes (before the pin) by `supabase/migrations/20260831…_watchdog_cash_order_coverage.sql`.

### F-DBM-20-S011 the delete policy on the product-images bucket cannot work alone, because Storage deletes under RLS with RETURNING and the file adds no SELECT policy

- Severity: low
- Aspect: correctness, comments
- Where: `supabase/migrations/20260827…_product_images_bucket.sql:36-41` (comment) and `:58-61` (`product_images_admin_delete`)
- Effective: no (this file's policies alone are ineffective; at the pinned commit deletes work only through the SELECT policy added in `20261005…_server_input_bounds.sql:365-372`)
- What is wrong: the comment says no SELECT policy is needed and the policies are described as admin-only "uploads / replacements / deletes". A DELETE whose rows are filtered or returned is subject to SELECT policies; with none, the administrator's delete matches nothing and `remove()` silently removes nothing. The client treats a failed removal as an orphan, never an error (`src/lib/api.ts:1296-1299`), so nothing surfaced.
- Evidence: local run on a clone with this file's policies only (the later SELECT policy dropped inside a transaction): `delete from storage.objects where bucket_id = 'product-images' and name = ... returning 1` as `authenticated` with the admin test setting returned 0 rows and the object was still present; the control with the later policy and `storage.operation` set returned 1 row. The later file's own text (`:340-364`) gives the same cause. I did not run the Storage server; the reliance on RETURNING is taken from that file's description of its source.
- How to reproduce or confirm: as above.
- Impact: between 2026-08-27 and the later apply, replaced or removed product images were never deleted from the bucket (orphans, storage growth only). No exposure.
- Confidence: likely for the Storage behaviour (SQL semantics confirmed, server not run).
- Suggested fix: already made.
- Live step implied: none.
- Fixed since the pinned commit: yes (before the pin): `supabase/migrations/20261005…_server_input_bounds.sql:365-372`.

### F-DBM-20-S012 the FOR UPDATE in reorder_products does not do what its comment says: a concurrent insert or a product moved into the category is not blocked

- Severity: low
- Aspect: truth of comments, concurrency
- Where: `supabase/migrations/20260827…_menu_display_order.sql:116-121` (`public.reorder_products`)
- Effective: yes
- What is wrong: the comment says that without the lock "a concurrent insert or a product moved into this category between the count and the update would slip past both checks". `select ... for update` locks only rows that exist in the category when it runs; a new row, or a row moved in from another category, is not locked. It does serialize two reorders and blocks edits to existing rows of the category.
- Evidence: local two-session run on a clone: session A ran `select id from products where category_id = <Burgers> for update` and held it for 5 seconds; session B, 1.5 seconds later, moved a product from another category into Burgers and inserted a new Burgers product; both statements completed in under 5 ms while A held the lock, and Burgers then held 4 products instead of 2.
- How to reproduce or confirm: as above.
- Impact: small. In the window between the count and the update, a late product keeps its inherited rank (typically 0, sorting first) and the completeness check can pass for a list that is already stale. The ordering recovers on the next reorder.
- Confidence: confirmed.
- Suggested fix: correct the comment, or take a category-scoped advisory lock in both the reorder and the writers that move products.
- Live step implied: none for a comment; a migration for a lock.
- Fixed since the pinned commit: no. Current tree: file unchanged, function not redefined.

### F-DBM-20-S013 recorded body fingerprints for these files are correct but use two different bases under the same label

- Severity: info
- Aspect: documentation, fingerprints
- Where: `docs/MIGRATIONS.md:1723` (ledger row 67), `:1724` (row 68), `:1725` (row 69) and `:1726` (row 70)
- Effective: yes (documentation)
- What is wrong: rows 67 to 70 each record a function-body md5 and a length as "Body ... chars". Row 67 uses `md5(prosrc)` with the `prosrc` length; rows 68, 69 and 70 use `md5(pg_get_functiondef(oid))` with the full-definition length. The basis is not stated, which is the trap PLAN 3.2 names.
- Evidence: after applying the files to clones: `begin_checkout_session` `md5(prosrc)` starts 1cc3338f with 6408 characters, matching row 67, while its `md5(pg_get_functiondef)` starts 11931d25; `admin_search_role_candidates` `md5(pg_get_functiondef)` starts 9d476656 with 3028 characters, matching row 68, while `md5(prosrc)` starts 5812e65f with 2812; `anonymize_account_data` `md5(pg_get_functiondef)` starts 37e0162c with 4282, matching row 70. Row 69's six values (starts 0ae53f5a, 2df644c0, 526ad4d1, 55009930, 5184b90d, fc71ade7) all match `md5(pg_get_functiondef)`. File-level sha256 prefixes recorded for comp_erasure (ab22ecc4), watchdog (0298a4d9), product_images (606d06ed) and menu_display_order (d89df6be) recompute equal. Every blob id in `ledger.tsv` equals `git hash-object` of the file.
- How to reproduce or confirm: the two md5 expressions on a clone; `sha256sum` on the files.
- Impact: none today (no mismatch). A future reader comparing a live hash to row 67 with the wrong expression would see a false mismatch.
- Confidence: confirmed. Not recomputed: the "skeleton transform" hashes in rows 73 and 74 (bcf06b00 and 7975fabd), which need a transform not written down in the rows.
- Suggested fix: state the basis in the ledger header and in each row.
- Live step implied: none.
- Fixed since the pinned commit: no. Current tree: `docs/MIGRATIONS.md` rows unchanged.
