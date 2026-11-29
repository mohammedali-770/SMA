# DBM-24 second read: findings

Second, independent read of DBM-24 (four migrations: loyalty multipliers, OTP retention sweep, export_my_data, alert recovery email pairing), lenses PLAN 5.1 and 5.2, pinned commit fe53628. Every line of the four files was read from disk. I did not open the first reader's results; the only files I read under `results/` are the two I wrote. Local checks ran on a clone of the chain template (dropped afterwards). The current tree (50a2241) holds byte-identical copies of all four files.

Effective state of what these files define, taken from the migration chain in the pinned tree: `place_order` and `compute_order_snapshot` in `20260910120000` are superseded (last definition `20260924120000`; in the current tree `place_order` is again redefined by `20261019120000`). The table `loyalty_multipliers`, `loyalty_multiplier_for`, `purge_expired_otp_records` and `operations_alerts_outbox_for_event` are the last definitions. `export_my_data` is superseded by `20261014120000`.

### F-DBM-24-S001 Campaign earning drops one point when the weighted/eligible ratio does not terminate

- Severity: low
- Aspect: correctness, money and time
- Where: supabase/migrations/20260910120000_loyalty_multipliers.sql:593-596 (place_order) and :1026-1029 (compute_order_snapshot); same expression carried at 20260924120000_place_order_variant_availability.sql:519 and :987, and at 20261019120000_loyalty_points_reservation.sql:647-649
- Effective: yes (the expression is unchanged in the last definition of both functions in the pinned tree, and in the current tree's place_order)
- What is wrong: points are computed as `floor(v_earn_base * (v_weighted / v_eligible) * v_per_riyal)`. `v_weighted / v_eligible` is a numeric division that is truncated to 16 decimal places, and it is evaluated before the multiplication. When the ratio is a repeating decimal, for example 4/3, the product lands just under the true integer and `floor` rounds down by one point. The header claims the ratio form is exact ("arithmetically identical"), which holds only when the ratio is exactly 1 or terminates.
- Evidence: `with v as (select 30.00::numeric(10,2) elig, 40.00::numeric(12,2) wt, 30.00::numeric(10,2) base) select wt/elig, base*(wt/elig), floor(base*(wt/elig))::int, floor(base*wt/elig)::int from v` returns 1.3333333333333333, 39.99999999999999900000, 39, 40. End to end on the local chain (effective compute_order_snapshot): pickup cart of one 32.00 item with a 1.5x product campaign plus two 6.00 items without one, loyalty on, rate 1 point per riyal, gives total 44.00 and `loyalty_points_earned` 59; the expected figure is 48 + 12 = 60.
- How to reproduce or confirm: on a clone of the chain, enable loyalty, insert one `loyalty_multipliers` row (1.50, product scope), call `compute_order_snapshot` for a pickup cart with that product (32.00, quantity 1) and the 6.00 product (quantity 2), and read `loyalty_points_earned`. Roll back. `supabase/tests/loyalty_multipliers_test.sql` cases 3 and 4 use a uniform multiplier, case 5 tests only the resolver, and no case covers a mixed cart, so the suite cannot see this.
- Impact: a customer in a cart that mixes boosted and unboosted lines can be short by one point (about 0.10 riyal at the default redemption value). Preview and order agree with each other, so there is no mismatch at checkout. Small, and only when a campaign is live; no campaign rows exist at apply.
- Confidence: confirmed (executed on the local chain)
- Suggested fix: multiply before dividing, or round the ratio-scaled base to two places before the floor, and add a mixed-cart case to the multiplier suite.
- Live step implied: a function redefinition migration (owner-approved apply, section 5); money-path hashes would move.
- Fixed since the pinned commit: no. Current tree: supabase/migrations/20261019120000_loyalty_points_reservation.sql:647-649 and 20260924120000_place_order_variant_availability.sql:987 carry the same expression.

### F-DBM-24-S002 The online snapshot path still lacks the lazy-expiry rule and any modifier-availability check

- Severity: medium
- Aspect: correctness, concurrency, truth of comments
- Where: supabase/migrations/20260910120000_loyalty_multipliers.sql:841-846 (compute_order_snapshot, `branch_product_availability`) against :387-395 (place_order, same check with lazy expiry) and :457-465 (place_order modifier availability, absent from the snapshot function); carried at 20260924120000_place_order_variant_availability.sql:775-780 and absent from :655-1000
- Effective: yes (the last definition of compute_order_snapshot, 20260924120000, has the same two gaps; this file's own bodies are superseded)
- What is wrong: `place_order` refuses a product only while `bpa.snoozed_until is null or bpa.snoozed_until > now()` and refuses a modifier the branch marked unavailable. `compute_order_snapshot`, the function the online checkout prices and stores, tests `bpa.is_available = false` with no expiry clause, and has no modifier availability test at all. The two money-path twins therefore disagree. The file's own self-verification block (lines 1053-1115) counts `v_weighted`, `v_loyalty_channel_ok`, `v_earn_base` between the twins but does not compare availability rules.
- Evidence: 20260910120000_loyalty_multipliers.sql:841-846 `where bpa.branch_id = p_branch_id and bpa.product_id = v_product.id and bpa.is_available = false`, with nothing after it; place_order at :392 `and (bpa.snoozed_until is null or bpa.snoozed_until > now())`. `grep -n branch_modifier_availability` in 20260924120000 hits only :382 (place_order); nothing between :655 and :1000. 20260820140500_place_order_modifier_availability.sql:26-31 records the gap as deliberate ("modifier availability is enforced for cash orders and NOT for online checkout sessions until that freeze lifts"); docs/OWNER_ACTIONS.md:944 mentions it.
- How to reproduce or confirm: on a clone, mark a modifier unavailable for a branch and call both functions with a cart that selects it: `place_order` raises, `compute_order_snapshot` returns a priced snapshot. For the product rule, set `snoozed_until` in the past with `is_available = false` and compare.
- Impact: dormant while online payment is off (`place_customer_order` refuses an online method and the card path is the only user of the snapshot). Once online payment is enabled, a customer can pay for a modifier the branch cannot supply, and a product whose snooze timer has lapsed stays blocked until the sweeper runs, which is the exact window the cash path was fixed to remove. Documented as accepted under the section 6 freeze, but nothing in a test or migration check stops the gap surviving the freeze being lifted.
- Confidence: confirmed by reading; the behaviour difference was not executed (settings and fixtures not built)
- Suggested fix: apply the same two rules to compute_order_snapshot when the payment freeze is lifted, and make the twins' parity check compare the availability clauses; record the item in the pre-launch list so lifting the freeze does not skip it.
- Live step implied: a function redefinition (payment-adjacent, freeze exception and owner apply needed).
- Fixed since the pinned commit: no. Current tree: supabase/migrations/20260924120000_place_order_variant_availability.sql:775-780 is still the last definition of compute_order_snapshot (no later file defines it).

### F-DBM-24-S003 The multiplier file's self-verification cannot detect what it claims to guard, and refuses a legitimate re-run

- Severity: low
- Aspect: tests, truth of comments, idempotency
- Where: supabase/migrations/20260910120000_loyalty_multipliers.sql:1090-1096 (check c), :1098-1105 (check d), :1107-1112 (check e)
- Effective: yes (the block is the file's own apply-time guard)
- What is wrong: (c) is introduced as an "ORDERING property" check ("THE CLAMP MUST STILL PRECEDE THE MULTIPLIER") but the code is a regex that the clamp text exists, in `place_order` only. Moving the clamp after the points computation, or deleting it from `compute_order_snapshot`, still passes. (e) asserts only that `anon` cannot execute `loyalty_multiplier_for`; the regression this function's own comment records (lines 181-189, review on #338) was a grant to `authenticated`, which the block does not test. (d) raises when `loyalty_multipliers` is not empty, so re-applying the file after an administrator has created a campaign fails; that is a replay hazard, not a protection.
- Evidence: `!~ 'greatest\(0, least\(v_earn_base, v_total\)\)'` is the whole of check (c); `has_function_privilege('anon', ...)` is the whole of (e). Mutation on a clone: `grant execute on function public.loyalty_multiplier_for(uuid,uuid,uuid,timestamptz) to authenticated;` gives `anon=f`, `authenticated=t`, so the file's check (e) would pass. The ordering of the clamp relative to line 593 is not examined by any statement in the block.
- How to reproduce or confirm: run the DO block at lines 1053-1115 after the grant above, or after swapping the order of lines 583 and 593-596 in a scratch copy.
- Impact: a later edit of this function body, which is derived by copy, could land with the stated guarantee broken and the apply still reports OK. The authenticated-grant regression would pass. Re-applying on a copy of production fails at (d).
- Confidence: confirmed for (e) and (d) (executed or read); (c) confirmed by reading the regex
- Suggested fix: assert `has_function_privilege` for `authenticated` and `public`, compare clamp and ratio positions by `position()` on comment-stripped source in both functions, and drop or relax (d).
- Live step implied: none for the file already applied; matters for any replacement migration.
- Fixed since the pinned commit: no change to this file in the current tree.

### F-DBM-24-S004 The recovery-pairing file's checks for its undeliverable-status exclusion cannot fail; two others pass on NULL

- Severity: low
- Aspect: tests, correctness of verification, idempotency
- Where: supabase/migrations/20260913120000_alert_recovery_email_pairing.sql:275-277 (`%cancelled%` / `%blocked%`), :268-273 (claim default check), :295-298 (flag check)
- Effective: yes (the producer function body is the last definition and is what runs; the verification block is the file's own guard)
- What is wrong: the check meant to prove the exclusion `o.status in ('cancelled','blocked') or (failed and attempt_count >= 5)` is present tests `v_src like '%cancelled%'` and `like '%blocked%'`. `blocked` is satisfied by the column name `blocked_reason` in both inserts (lines 164 and 206) and both words appear in the comment at lines 139-143, so deleting the whole exclusion still passes. The mirrored-constant check selects `pg_get_function_arguments` of `claim_operations_alert_emails` with a scalar subquery; if that function does not exist the subquery is NULL, `NULL not like ...` is NULL, and no exception is raised. The last check raises if `external_dispatch_enabled` is true, which makes the file un-replayable after dispatch is turned on, although re-applying would not enable anything.
- Evidence: mutation on a clone: removing lines 152-155 (the whole `and not (...)` clause) and applying the whole file gave CREATE FUNCTION ... DO with no exception. A second mutation, renaming `claim_operations_alert_emails` and running only the verification block (lines 233-299), completed with no exception.
- How to reproduce or confirm: `sed '152,155d'` the file into a scratch copy and apply it to a clone; separately rename the claim function inside a transaction and run the DO block.
- Impact: the one rule this migration adds (do not announce the end of an incident whose beginning was never mailed, and do not pair with an opening that can never arrive) can be lost from a future derived copy without the apply failing. The constant 5 can drift unnoticed if the claim function is renamed. No effect on current behaviour: dispatch is off and the body is correct today.
- Confidence: confirmed (both mutants executed)
- Suggested fix: match the exclusion with a statement-shaped regex on comment-stripped source, treat NULL from the argument lookup as a failure, and key the flag check to "unchanged by this migration" rather than "false".
- Live step implied: none for the applied file.
- Fixed since the pinned commit: no change to this file in the current tree.

### F-DBM-24-S005 export_my_data says it returns everything personal, and omits tables the erasure path deletes

- Severity: medium
- Aspect: data, truth of comments and names
- Where: supabase/migrations/20260912120000_export_my_data.sql:73-76 (the `about` text) and :71-183 (the document); effective copy supabase/migrations/20261014120000_export_my_data_payments.sql:235-238 and the select list at :250-343
- Effective: yes (the effective function, 20261014120000, carries the same text and still omits these tables)
- What is wrong: the document tells the customer "Everything Spicy Meal holds about you that is personal to you", excluding only operational records and the push token. It contains no row from `comp_members` (the customer's comp membership and its phone), `whatsapp_message_logs` (phone, message type, template, provider status, sent records), `campaign_redemptions` (user_id, discount, time), or the customer name and phone snapshots stored on each order (`orders.customer_name`, `orders.customer_phone`, which can differ from today's profile). The repository's own erasure function treats the first two as personal data: `delete from public.comp_members where profile_id = p_user_id` and `delete from public.whatsapp_message_logs where phone_e164 = ...` (20260919120000_security_audit_db_hardening.sql:97, :108). Access and erasure therefore cover different sets of data.
- Evidence: export file lines 71-183 select from profiles, addresses, orders, order_items, order_item_modifiers, loyalty_transactions and push_devices only. On the local chain, `information_schema.columns` shows `comp_members.profile_id`, `whatsapp_message_logs.phone_e164`, `campaign_redemptions.user_id`; `grep -n "from public\\.\\(comp_members\\|whatsapp_message_logs\\|campaign_redemptions\\)" 20261014120000_export_my_data_payments.sql` finds nothing. `docs/OWNER_ACTIONS.md:4020` separately records that sign-in send records are kept without a time limit. I ran this file's version of the function on a clone as an authenticated user: it returns seven keys (about, account, generated_at, loyalty_history, notification_devices, orders, saved_addresses), so every referenced column resolves, and as anon it raises 42501.
- How to reproduce or confirm: on a clone, add a `comp_members` row and `whatsapp_message_logs` row for a test customer's phone, call `export_my_data()` as that customer, and search the JSON for either.
- Impact: a customer who asks for their data under the access right receives a document headed as complete that is not. Exposure is regulatory and trust rather than technical; no cross-account data is involved. Customers who are comp members, which is the group the file's own order-level `comped` field was added for, are told nothing about the membership itself.
- Confidence: confirmed
- Suggested fix: add the three tables (keyed on the caller, same no-argument design) and the order snapshot name and phone, or reword `about` so it does not claim completeness; add a test that compares the export's table list with the erasure function's.
- Live step implied: a function redefinition (owner-approved apply); no deploy.
- Fixed since the pinned commit: partly. 20261014120000 added checkouts, payments and refunds; comp membership, WhatsApp send records, campaign redemptions and the order snapshots are still absent in the current tree (same file, lines 235-238 unchanged).

### F-DBM-24-S006 export_my_data's grant check passes on a PUBLIC grant and on a NULL ACL

- Severity: low
- Aspect: authorization, tests
- Where: supabase/migrations/20260912120000_export_my_data.sql:215-220
- Effective: yes (the file's own apply-time guard; the function ACL itself is correct)
- What is wrong: the block tests `array_to_string(proacl, ' | ') like '%anon=X%'`. A grant to PUBLIC appears in the ACL as `=X/owner`, which does not contain `anon=X`, so the check passes while anon can execute. If `proacl` is NULL (all defaults) the value is NULL and `if NULL` does not raise. The comment (lines 201-203) names zero arguments as the security property and the check list does not assert the ACL through `has_function_privilege`.
- Evidence: mutation on a clone: `grant execute on function public.export_my_data() to public;` then the DO block at lines 198-221 ran without error, and `has_function_privilege('anon','public.export_my_data()','execute')` returned true. Without the mutation the ACL is `{authenticated=X/root,service_role=X/root,root=X/root}`, and anon gets 42501.
- How to reproduce or confirm: as above.
- Impact: none today. With zero arguments an anonymous call would reach the explicit `auth.uid()` refusal at lines 66-69 and raise 42501, so the second guard holds even if the first fails. The weak check would only matter for a future overload.
- Confidence: confirmed
- Suggested fix: use `has_function_privilege('anon', ...)` and fail on NULL.
- Live step implied: none.
- Fixed since the pinned commit: no change to this file in the current tree.

### F-DBM-24-S007 Campaign edits leave no trace of who made them

- Severity: low
- Aspect: data, authorization, truth of names
- Where: supabase/migrations/20260910120000_loyalty_multipliers.sql:93 (`updated_by`), :113-116 (the only trigger, `set_updated_at`), :131-141 (admin write policies)
- Effective: yes
- What is wrong: `updated_by uuid references auth.users` exists, but the only trigger on the table is `set_updated_at`, whose body (read from the local chain) sets `new.updated_at := now()` and nothing else. Nothing populates `updated_by`, so it is whatever the client sends, and no row goes to `admin_action_audit`. A multiplier can be up to 10x points on the whole menu, so a change is a change to what the business owes customers.
- Evidence: `pg_get_functiondef('public.set_updated_at'::regproc)` returns only the `updated_at` assignment; `select tgname from pg_trigger where tgrelid='public.loyalty_multipliers'::regclass and not tgisinternal` returns `set_loyalty_multipliers_updated_at` only. The only writer is the console API module src/lib/loyaltyCampaignsApi.ts (insert at :79, update at :88, delete at :93), which does not send `updated_by`; the pinned and current copies are the same.
- How to reproduce or confirm: as an admin session insert a row and read `updated_by` (null), or supply another user id (accepted).
- Impact: no attribution for who started or ended a points campaign; an administrator can write someone else's id into `updated_by`. No customer data exposed.
- Confidence: confirmed
- Suggested fix: set `updated_by := auth.uid()` in a trigger (or write to the existing admin audit table) and drop client control of the column.
- Live step implied: a migration apply when fixed; none otherwise.
- Fixed since the pinned commit: no. Current tree: same definitions; `supabase/migrations/20260910120000_loyalty_multipliers.sql` is byte-identical.

### F-DBM-24-S008 The OTP retention sweep leaves the WhatsApp send records that name the same phone numbers

- Severity: low
- Aspect: data, truth of comments
- Where: supabase/migrations/20260911120000_otp_retention_sweep.sql:4-24 (the claim the gap is closed), :78-88 (the two deletes); `public.whatsapp_message_logs` written by `record_whatsapp_message` (20260710140000_whatsapp_otp.sql:261-271)
- Effective: yes
- What is wrong: the header frames the retention gap as the policy's "Verification codes: a short period, then deleted" and the retained identifiers as `phone_e164` and `ip_hash`. The sweep deletes `otp_challenges` and `otp_send_reservations`. Every OTP send also writes a `whatsapp_message_logs` row carrying `phone_e164`, template name, provider status and the raw provider response. That table has no sweep and is cleared only by account erasure.
- Evidence: the table's columns on the local chain are `phone_e164, message_type, template_name, provider_message_id, provider_status, error_code, error_message_safe, raw_provider_response, created_at`. `grep -n "cron.schedule" supabase/migrations/*.sql` shows no job touching it; `docs/OWNER_ACTIONS.md:4020` records "sign-in send records (`whatsapp_message_logs`), which today are kept until the account is deleted, with no time limit" as an open owner decision.
- How to reproduce or confirm: call the sweep on a clone after inserting an old `whatsapp_message_logs` row; it is untouched. Calling `purge_expired_otp_records()` on the clone ran cleanly (columns `expires_at` and `created_at` resolve) and returned `{"ran": true, "challenges_deleted": 0, "reservations_deleted": 0}`.
- Impact: the personal-data retention statement is met for codes and rate-limit rows and not for sign-in send metadata; known and tracked, so this is a pointer rather than a new discovery.
- Confidence: confirmed
- Suggested fix: decide the period, as `docs/OWNER_ACTIONS.md` already asks, and add the delete to the same sweep; word the header so it does not read as covering all sign-in records.
- Live step implied: an owner decision and a migration apply (section 5).
- Fixed since the pinned commit: no. Current tree: no later file defines or schedules a sweep of `whatsapp_message_logs`.

### F-DBM-24-S009 A unique violation other than the idempotency key returns an empty order row

- Severity: info
- Aspect: failure, concurrency and idempotency
- Where: supabase/migrations/20260910120000_loyalty_multipliers.sql:636-639 (place_order); same handler at 20260924120000_place_order_variant_availability.sql:560
- Effective: yes (carried into the last definition)
- What is wrong: the handler `exception when unique_violation then select * into v_existing ... where customer_id = v_customer and idempotency_key = p_idempotency_key; return v_existing;` assumes the violated constraint is the idempotency index. `orders` has two other unique indexes (`orders_pkey`, `orders_order_number_key`). If the insert violates one of those, or the key is NULL, the select finds nothing and the function returns an all-null composite as though the order existed.
- Evidence: `pg_indexes` on the local chain: `orders_order_number_key`, `orders_idempotency_idx` (partial, key not null), `orders_pkey`. `order_number` is assigned by a trigger from a sequence, so a collision needs the sequence to be reset or reused.
- How to reproduce or confirm: not reproduced; would need a sequence reset on a clone.
- Impact: negligible today; the failure would be a "successful" call with a null order id.
- Confidence: likely
- Suggested fix: test `found` after the select and re-raise otherwise.
- Live step implied: a function redefinition if ever fixed.
- Fixed since the pinned commit: no. Current tree: handler present at 20260924120000_place_order_variant_availability.sql:560 and in the later place_order definitions.
