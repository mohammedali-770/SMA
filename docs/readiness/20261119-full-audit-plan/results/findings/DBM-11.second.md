# DBM-11 second read: findings

Second, independent read of package DBM-11 (eight migrations, 1,727 lines) at the pinned commit. Every line of every file was read, and every claim in a header was checked against a local database. The local clone (`audit_dbm_11_s1`) was cloned from `sma_chain_template`. That template turned out to hold the chain of the current tip, not of the pinned tree: it contains `checkout_session_may_still_capture` from `20261021120000_catalog_delete_open_checkout_guard.sql`, which is absent from the pinned tree. This does not affect any object in this package, because the eight files are byte-identical in the current tree and only `anonymize_account_data` was redefined later. It is stated so a reader does not take "the chain" to mean the pinned tree. The AAL2 half of `is_staff()` could not be exercised locally, because the harness stubs `jwt_has_aal2()` to true and `current_app_role()` to a test setting.

I did not open, list or read anything else under `results/`. The money path is not touched by this package (it defines no order-creating function), so the three hand-computed orders of PLAN 5.2 do not apply. The one money-shaped function is `compute_campaign_discount`; the percentage, fixed and free-delivery arithmetic was checked by reading and by the NaN probe in F-DBM-11-S003.

### F-DBM-11-S001 The vertical-tab escape is the letter v, so landmarks starting or ending in a lowercase v are trimmed (superseded)

- Severity: low
- Aspect: correctness, input validation, truth of comments
- Where: supabase/migrations/20260802120000_address_description_trim_all_whitespace.sql:67-68 (function public.address_description_is_usable), and the "strictly NARROWING" claim at :43-44
- Effective: no. Superseded by supabase/migrations/20261005120000_server_input_bounds.sql:333-337, which writes the vertical tab as `\x0B`.
- What is wrong: `btrim(p_description, E' \t\r\n\f\v')` is written as if `\v` were the vertical tab. PostgreSQL has no `\v` escape, so `E'\v'` is the letter `v`. The function therefore also strips a leading or trailing lowercase `v` and leaves a real vertical tab in place. Two effects, both measured: a five-letter landmark such as `villa` measures four characters and is refused (the previous body accepted it); and the header's "every value accepted after this change was accepted before" is false at the upper bound, because 500 characters followed by two tabs measured 502 before and 500 after, so it was refused before and is accepted now.
- Evidence: line 67 reads `and char_length(btrim(p_description, E' \t\r\n\f\v')) >= 5`. `select E'\v' = 'v'` returned `t`. With the file's body copied into a scratch schema and the previous body beside it: `villa` gave old=false, prev=true; `vvvvvvvvv` gave old=false, prev=true; 500 `x` plus two tabs gave old=true, prev=false. The test that found the original defect never touches the letter: supabase/tests/require_address_description_test.sql:36-62 (CASE 1) checks tab and newline only, so the defect could not fail it. The fix and its regression test are supabase/tests/server_input_bounds_test.sql:271-301.
- How to reproduce or confirm: in psql on a clone, `create function s1.f(t text) returns boolean language sql immutable as $$ select char_length(btrim(t, E' \t\r\n\f\v')) >= 5 $$;` then `select s1.f('villa');` returns false. The same repository documents the trap at supabase/migrations/20260819120000_order_note_length_limit.sql:73-74.
- Impact: between the apply of this file and the apply of 20261005120000, a customer could not save a landmark of exactly five characters that begins or ends in lowercase v (or six characters that do both). Otherwise harmless. The same trim set is still used for the host and from_email checks in the health-card migrations (for example supabase/migrations/20261016120000_refund_retry_backoff.sql:1761-1762, unchanged in the current tree); those are in other packages and are only a pointer here.
- Confidence: confirmed
- Suggested fix: already done by 20261005120000. For the remaining uses, write the set with `\x0B` or enumerate the characters.
- Live step implied: none for this file. Whether 20261005120000 is applied to Production is a live-comparison question (PLAN 7.2) and is unknown here.
- Fixed since the pinned commit: yes. The fix is already in the pinned tree (20261005120000) and unchanged at the same lines in the current tree.

### F-DBM-11-S002 compute_campaign_discount answers differently for missing, switched-off and not-yet-started campaigns, and returns their names (superseded)

- Severity: low
- Aspect: authorization, data disclosure, enumeration
- Where: supabase/migrations/20260728120000_discounts_campaigns.sql:243-262 (the early returns for not found, not active, not started and expired) and :318-319, function public.compute_campaign_discount; policy campaigns_select_public at :126-133
- Effective: no. Superseded by supabase/migrations/20260920120000_promo_disclosure_hardening.sql:178-186 (one answer for not found, switched off and not started; descriptive fields only when valid).
- What is wrong: the function is security definer and granted to `authenticated`. The row-level policy deliberately hides coded, inactive, future and expired campaigns from customers, but the function resolves a campaign by code, then returns `c.id, c.code, c.type, c.name_en, c.name_ar` with a distinct message for each state (`Campaign not found`, `Campaign is not active`, `Campaign has not started yet`, `Campaign has expired`). Any signed-in user can therefore probe codes (3 to 32 uppercase characters, no rate limit) and read the English and Arabic name and type of an unlaunched campaign. A campaign addressed by id (unguessable) also hands back its secret `code`.
- Evidence: lines 248-251 `if not c.is_active then return query select false, c.id, c.code, c.type, c.name_en, c.name_ar, ...'Campaign is not active'`; lines 253-256 the same for `starts_at`. The follow-up header at supabase/migrations/20260920120000_promo_disclosure_hardening.sql:11-14 states the same defect.
- How to reproduce or confirm: on a clone insert an inactive coded campaign, then as `authenticated` call `select * from public.compute_campaign_discount(p_code => '<code>')` against the pre-20260920120000 body: it returns the names. Against the current body it returns the all-null answer.
- Impact: disclosure of unlaunched promotion names to any customer, only if a campaign exists. `src/lib/campaigns.ts` says nothing in the product creates or consumes campaigns, so the practical exposure is small.
- Confidence: confirmed (by reading both bodies; the superseding file's own verification block asserts the fix)
- Suggested fix: already done.
- Live step implied: none for this file.
- Fixed since the pinned commit: yes, inside the pinned tree (20260920120000, lines 178-186), unchanged in the current tree.

### F-DBM-11-S003 compute_campaign_discount accepts NaN, which skips the minimum-order check and returns the maximum discount

- Severity: low
- Aspect: input validation, money
- Where: supabase/migrations/20260728120000_discounts_campaigns.sql:218-219 and :272; the same lines survive in supabase/migrations/20260920120000_promo_disclosure_hardening.sql:148, :201 and :231-239
- Effective: yes (function public.compute_campaign_discount, last defined by 20260920120000)
- What is wrong: `v_sub numeric(10,2) := round(greatest(0, coalesce(p_subtotal, 0)), 2)` lets the value `'NaN'::numeric` through, because PostgreSQL orders NaN above every number. `if v_sub < c.min_order_amount` is then false, so the minimum-order refusal is skipped, and `least(v_discount, c.max_discount_amount)` returns the cap. A caller who passes NaN as the subtotal therefore gets `valid = true` and the largest possible discount for any campaign.
- Evidence: on a clone, with a 50 percent campaign (minimum 100, cap 30) and a signed-in caller: subtotal 10 returned `f | 0 | Order is below the campaign minimum`; subtotal `'NaN'` returned `t | 30.00 | OK`. (Run against the current-tip body, which is identical to the pinned one for this function.)
- How to reproduce or confirm: call the function with `p_subtotal => 'NaN'` as `authenticated`.
- Impact: none today. The function is a preview, nothing in `place_order` consumes it, and the header says the order path will pass its own server-computed subtotal. The risk is future: whoever wires it must not pass any value that can be NaN, and the preview shown to a customer can be wrong.
- Confidence: confirmed
- Suggested fix: reject non-finite input (`p_subtotal <> p_subtotal`, or compare with `'NaN'`) before clamping, and cast to a bounded type.
- Live step implied: a new migration redefining the function (owner approval under section 5).
- Fixed since the pinned commit: no. Present at supabase/migrations/20260920120000_promo_disclosure_hardening.sql:148, :201, :231 in the current tree.

### F-DBM-11-S004 Anonymous visitors can read internal columns of public campaigns, including the id of the admin who last edited them

- Severity: low
- Aspect: data exposure, least privilege
- Where: supabase/migrations/20260728120000_discounts_campaigns.sql:119-120 (`grant select on public.campaigns to anon, authenticated;`) and policy campaigns_select_public :126-133; column `updated_by` at :56
- Effective: yes
- What is wrong: the grant is table-wide, so a row visible under the public policy (active, in window, codeless) exposes every column to `anon`: `updated_by` (the Auth user id of the last admin to edit it), `per_user_limit`, `global_limit`, `min_order_amount`, `max_discount_amount`, `branch_id`. The header says customers may read only the campaign, not how it is administered.
- Evidence: on a clone, as `anon`, `select updated_by, per_user_limit, global_limit from public.campaigns` returned the admin user id and both limits for an active codeless row. `information_schema.role_table_grants` shows `anon: SELECT` at table level.
- How to reproduce or confirm: insert an active codeless campaign with `updated_by` set, then `set role anon; select updated_by from public.campaigns;`.
- Impact: low. It leaks a staff Auth user id and promotion internals to anyone with the public anon key, and only once a campaign exists. No campaign surface exists in the product today.
- Confidence: confirmed
- Suggested fix: grant column-level SELECT to `anon` for the display columns only, or serve the public list through a view or definer function.
- Live step implied: a new migration (owner approval under section 5).
- Fixed since the pinned commit: no. The file is byte-identical in the current tree and no later migration touches the grants.

### F-DBM-11-S005 The stale-refund reaper has no executing test, and the scheduler's self-verification skips the driver's grants

- Severity: medium
- Aspect: tests, money path, failure handling
- Where: supabase/migrations/20260729090000_payment_refund_scheduler.sql:125-175 (function public.expire_stale_order_refund_claims), :186-262 (public.invoke_payment_refund_processor), verification block :283-313
- Effective: yes (the reaper is unchanged; the driver was redefined by 20261003120000 with the same preflight and the same reaper call)
- What is wrong: the reaper moves a refund lease from `processing` to `failed` and the order from `processing` to `failed`, which is a refund-state write on a money path. No SQL suite executes it: the only repository mentions are comments in supabase/functions/_shared/moyasarRefund.ts:433 and moyasarRefund.test.ts:278 and a test that seeds an already-failed `lease_expired` row (supabase/tests/payment_refund_visibility_test.sql:575). The migration's own block checks that the cron job exists once with the right schedule and that the reaper's grants exclude `anon` and `authenticated`, but it never asserts the driver's grants and never calls either function.
- Evidence: `grep -rn "expire_stale_order_refund_claims" supabase/tests` finds no executing test. I ran the reaper on a clone: a `processing` refund with a one-hour-old `updated_at` and an order in `processing` came back `failed / lease_expired`, claim token cleared, order `failed`; a second call returned 0; a zero-length window still used the 10-minute floor; no new `pending` row appeared (the enrolment trigger requires `refund_state = 'none'`). So the behaviour is correct today; the gap is the absence of anything that would fail if it regressed. Driver grants measured on the clone: anon false, authenticated false. supabase/tests/moyasar_only_payments_test.sql calls the driver, which calls the reaper first, but the driver wraps that call in `begin ... exception when others then null; end;` (migration lines 203-207), so that suite would pass even if the reaper raised.
- How to reproduce or confirm: seed one order and one `processing` refund row in a transaction with `session_replication_role = replica`, call `public.expire_stale_order_refund_claims()`, read both rows back, roll back.
- Impact: a later edit to the reaper or to `enforce_refund_state_transition` could silently strand leases or double-open refunds with no failing test. The consequence of a stranded lease is a customer shown "refund in progress" for ever.
- Confidence: confirmed (the gap); the reaper's current behaviour is also confirmed
- Suggested fix: add a SQL suite for the reaper (stale, fresh, floor, idempotent, no re-enrolment) and extend the verification block to the driver's grants.
- Live step implied: none for the test; a block change in a migration would need a new file.
- Fixed since the pinned commit: no. The current tree has no test that executes it either (searched supabase/tests in the current tree).

### F-DBM-11-S006 normalize_ksa_e164 is not the faithful mirror of the TypeScript normaliser that its header and comment claim

- Severity: low
- Aspect: correctness, duplicate rules, truth of comments
- Where: supabase/migrations/20260806120000_erasure_phone_normalization.sql:42-43, :70-103 (function public.normalize_ksa_e164); the reference is supabase/functions/_shared/whatsapp.ts:32-41 and :53-68
- Effective: yes (never redefined; later erasure functions call it at supabase/migrations/20261023120000_payment_records_retention_and_limits.sql:252, :315, :319)
- What is wrong: the TypeScript version converts Arabic-Indic and Persian digits to ASCII first (`toAsciiDigits`, lines 32-41) and rejects any input containing characters outside digits, `+`, spaces, parentheses, dots and hyphens (line 57). The SQL version discards every character that is not `[0-9+]` (line 86). So a value with Arabic-Indic digits becomes null in SQL where TypeScript returns a number, and a value with stray letters is accepted in SQL where TypeScript rejects it.
- Evidence: on a clone, the function returned null for a string of Arabic-Indic digits and returned the E.164 number for the same national number prefixed by letters; interior `+` returned null in both. The test at supabase/tests/erasure_phone_normalization_test.sql:36-46 covers ASCII forms only.
- How to reproduce or confirm: `select public.normalize_ksa_e164(<Arabic-Indic digits>)` and `select public.normalize_ksa_e164('abc' || <ASCII national number>)`.
- Impact: low. Both writers (GoTrue and the TypeScript normaliser) store ASCII digits, so the Arabic-digit gap is latent. The leniency can only widen an erasure match.
- Confidence: confirmed
- Suggested fix: either convert the Arabic digit ranges in SQL (translate) and reject stray characters, or reword the comment to "same shape for ASCII input" and add a parity test.
- Live step implied: a new migration if changed (owner approval under section 5).
- Fixed since the pinned commit: no (supabase/migrations/20260806120000_erasure_phone_normalization.sql is unchanged in the current tree).

### F-DBM-11-S007 Erasure scans both phone-keyed tables in full and purges only the current number

- Severity: low
- Aspect: performance, data retention, completeness of erasure
- Where: supabase/migrations/20260806120000_erasure_phone_normalization.sql:170-178 (function public.anonymize_account_data); still at supabase/migrations/20261023120000_payment_records_retention_and_limits.sql:315 and :319 in the current tree
- Effective: yes (the predicate is carried verbatim through every later definition)
- What is wrong: `where public.normalize_ksa_e164(phone_e164) = v_phone` wraps the indexed column in a function, so `otp_challenges_lookup_idx` and `whatsapp_message_logs_phone_idx` (both lead with `phone_e164`) cannot serve it, and each erasure reads both tables completely and runs a regular expression per row. The number used is only the one on `auth.users` now (falling back to the profile only when that is empty), so a number the customer held earlier stays in `whatsapp_message_logs` unless a retention sweep removes it. A non-Saudi number resolves to null and the purge is skipped, reported only as `phone_purge_attempted = false`.
- Evidence: the indexes are listed by `pg_indexes` on the clone; the predicate text is at :172 and :176. Not measured at scale: the local tables are empty, so the cost is by reading only.
- How to reproduce or confirm: `explain delete from public.whatsapp_message_logs where public.normalize_ksa_e164(phone_e164) = '<number>'` on a table with many rows shows a sequential scan.
- Impact: erasure time grows with the log tables; completeness for an old number depends on retention. Login is Saudi-only, so the non-Saudi case is unreachable today.
- Confidence: likely (scan cost by reading; not measured at scale)
- Suggested fix: match on the stored value and on the two stored shapes (an `in` list), or add an expression index on the normalised value; record previous numbers or sweep by retention.
- Live step implied: a new migration (owner approval under section 5).
- Fixed since the pinned commit: no.

### F-DBM-11-S008 The dashboard branch-sales figure counts cancelled orders

- Severity: low
- Aspect: money reporting, truth of names
- Where: supabase/migrations/20260806130000_admin_ranged_orders_and_stats.sql:196-204 and :188-194 (function public.admin_order_stats); consumer src/components/admin/StatsPanel.tsx:52-58 and :98
- Effective: yes
- What is wrong: `sales` per branch and `total_amount` are `sum(o.total)` over all orders with no status filter, so cancelled (and never-paid) orders add to "Branch sales" while `delivered_revenue` is correctly filtered. The migration states this is deliberate, to keep the previous client-side number identical.
- Evidence: lines 198-203 `coalesce(sum(o.total), 0) as sales ... group by o.branch_id`; the order status enum has `cancelled` as a terminal state (checked on the clone). The panel shows it under the "Branch sales" heading (src/components/admin/view/stats/BranchSalesSection.tsx:139).
- How to reproduce or confirm: insert one cancelled order and read `admin_order_stats()`; its total appears in `branches[].sales`.
- Impact: overstated branch sales on the operator dashboard; the VAT report uses the other feed. A preserved legacy semantic, recorded so that it is a decision rather than an accident.
- Confidence: confirmed
- Suggested fix: filter `status <> 'cancelled'` (and consider payment status) for `sales`, or rename the label.
- Live step implied: a new migration plus a client label change.
- Fixed since the pinned commit: no (function unchanged, StatsPanel.tsx identical in the current tree).

### F-DBM-11-S009 The range feed's size comment is off by a factor of about 2.5

- Severity: low
- Aspect: truth of comments, capacity
- Where: supabase/migrations/20260806130000_admin_ranged_orders_and_stats.sql:79-82 (`roughly 400 bytes/order, so 10k orders is about 4 MB`) and the ceiling at :83
- Effective: yes
- What is wrong: the comment sizes the 10,000-row ceiling from a per-order figure that the projection does not meet.
- Evidence: one delivery order with three short items, projected exactly as lines 119-135, measured 1,054 characters of JSON. A clone with 10,000 such orders returned a 10.1 MB payload from `admin_list_orders_for_range` in about 0.4 s; the same data through `admin_list_orders_with_items(null)` is 22.1 MB in about 0.75 s. Arabic text is more bytes than characters, and a long `sync_last_error` adds more.
- How to reproduce or confirm: insert 10,000 orders with three items in a transaction (replica mode), call the function as a test admin and take `length(result::text)`.
- Impact: a maximum report payload of about 10 MB or more rather than 4 MB. The server time is fine; the browser and the response size are the limits the comment meant to protect. No data is wrong.
- Confidence: confirmed (measured on synthetic rows)
- Suggested fix: correct the comment, and lower the ceiling or drop fields if 4 MB was the real target.
- Live step implied: none for a comment; a new migration if the ceiling changes.
- Fixed since the pinned commit: no.

### F-DBM-11-S010 An address that ever backed an abandoned online checkout cannot be deleted by the customer

- Severity: low
- Aspect: data rights, failure handling
- Where: supabase/migrations/20260801120100_checkout_session_address_fk_set_null.sql:249-266 (function public.guard_address_delete_live_checkout, predicate at :249-255); the stated limitation at :58-73
- Effective: yes
- What is wrong: the guard refuses a customer delete while any session with `order_id is null` is `pending_payment` or `expired`. Nothing in the schema writes `cancelled` and no reaper removes dead sessions, so an abandoned or declined checkout keeps the address undeletable for ever. The header records this and says narrowing "reopens the captured-payment-with-no-order hole". The current tree has since written a bounded predicate for exactly this question: `public.checkout_session_may_still_capture` (supabase/migrations/20261021120000_catalog_delete_open_checkout_guard.sql, used for catalog deletes) treats a session as capturable only while it is unexpired or inside a 24-hour late-settlement grace. The address guard does not use it.
- Evidence: the predicate text at :249-255; on a clone, a customer delete of an address referenced by a `pending_payment` session raised 55006 "This address is used by a checkout that has not finished", while the same delete as the table owner succeeded and set the session's `address_id` to null. The function on the clone mentions `pr.status in ('initiated','authorized','failed')` and `now() - interval '24 hours'`.
- How to reproduce or confirm: create an address, a `pending_payment` session referencing it, then `delete from public.addresses` as `authenticated`.
- Impact: low. The customer can edit the address (the guard is delete-only), support can delete it, and account deletion is exempt. A customer who wants a saved address erased cannot do it themselves.
- Confidence: confirmed
- Suggested fix: reuse the bounded predicate (or a session-cancel transition) in the address guard, which touches payment-session state and so needs the owner's decision under section 6.
- Live step implied: a new migration (owner approval under section 5; payment-session behaviour sits under the section 6 freeze).
- Fixed since the pinned commit: no (guard unchanged). The bounded predicate exists in the current tree but is not used here.

### F-DBM-11-S011 Two files claim idempotence or a revoke that nothing asserts

- Severity: info
- Aspect: migration as a file, truth of comments
- Where: supabase/migrations/20260801120100_checkout_session_address_fk_set_null.sql:88-94 (header) against :230 and :285-287 (unguarded function and index); supabase/migrations/20260806120000_erasure_phone_normalization.sql:210 (`revoke update (phone_number) on public.profiles from authenticated;`)
- Effective: yes
- What is wrong: the first file's header says it is "safe on both a clean and an existing database" and that an absent `checkout_sessions` table is "skipped", but only the foreign-key and comment blocks are guarded; `create index ... on public.checkout_sessions` at :285 would fail on a database without that table. The second file revokes a customer's update privilege on a verified-phone column and has no block that asserts the outcome, while the repository's later files (for example supabase/migrations/20260729091000_caller_can_read_order_anon_revoke.sql:48-56) assert the grant they change.
- Evidence: re-applying all eight files in a rolled-back transaction on the clone succeeded except the scheduler, which refuses by design (jobid 6 exists). The revoke outcome measured on the clone: `has_column_privilege('authenticated','public.profiles','phone_number','UPDATE')` is false; `authenticated` update columns are `email` and `full_name`. In the pinned chain the table always exists, so the unguarded statements never fail.
- How to reproduce or confirm: apply 20260801120100 to a database lacking `public.checkout_sessions`.
- Impact: none in the chain. A reader trusting the header or an operator replaying on a partial database would be surprised.
- Confidence: confirmed
- Suggested fix: guard section 4 the same way, or soften the header; add an outcome assertion to the revoke if the file is ever replayed.
- Live step implied: none.
- Fixed since the pinned commit: no.

### F-DBM-11-S012 The refund driver's comment says the trigger secret is never stored in any table, but the request queue holds it while pending

- Severity: info
- Aspect: truth of comments, secrets handling
- Where: supabase/migrations/20260729090000_payment_refund_scheduler.sql:73-74 and :270 (`The secret is never stored in cron.job, Vault, logs or any table.`); the send at :244-251
- Effective: yes (the Moyasar redefinition at supabase/migrations/20261003120000_moyasar_only_payments.sql:533 repeats the sentence)
- What is wrong: `net.http_post(... headers := jsonb_build_object('x-refund-secret', v_trigger_secret) ...)` enqueues the request, headers included, in pg_net's request queue until the background worker sends it. The repository's own harness models that queue as a table with a `headers` column and the suite reads the secret back from it (.github/sql-ci/bootstrap.sql:324-331; supabase/tests/moyasar_only_payments_test.sql:63-66). The secret also lives in clear in `integration_settings.secret_config`, which the header does state.
- Evidence: the test reads `v_req.headers ->> 'x-refund-secret'` from `net.http_request_queue`. I could not confirm real pg_net behaviour locally because `net` is a stub here; whether the production queue row is deleted at once or kept is unknown.
- How to reproduce or confirm: read-only, against Production catalog only: check that `net.http_request_queue` rows are removed after dispatch and who can select from the table (PLAN 7.2). Not done.
- Impact: info. The table is internal and readable only by roles with pg_net access; the claim is slightly too absolute.
- Confidence: suspected (needs the Production pg_net version)
- Suggested fix: reword the comment to "not persisted beyond the pending request".
- Live step implied: none.
- Fixed since the pinned commit: no.
