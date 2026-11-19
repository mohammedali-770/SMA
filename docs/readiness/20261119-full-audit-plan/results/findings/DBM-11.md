# DBM-11 findings

Package: eight migrations, 1,727 lines, each read in full from line 1 to the
last from the pinned working copy:

- `20260728120000_discounts_campaigns.sql` (1-325)
- `20260729090000_payment_refund_scheduler.sql` (1-313)
- `20260729091000_caller_can_read_order_anon_revoke.sql` (1-56)
- `20260801120000_address_single_default.sql` (1-112)
- `20260801120100_checkout_session_address_fk_set_null.sql` (1-296)
- `20260802120000_address_description_trim_all_whitespace.sql` (1-82)
- `20260806120000_erasure_phone_normalization.sql` (1-221)
- `20260806130000_admin_ranged_orders_and_stats.sql` (1-322)

Executed on local clones of `sma_chain_template` only (`audit_dbm_11_1` for
catalog state and probes, `audit_dbm_11_2` to `_8` for one paired suite each),
all dropped afterwards. Every probe ran inside a transaction that was rolled
back. Paired suites run, all exit 0: `address_single_default_test`,
`checkout_session_address_fk_test`, `erasure_phone_normalization_test`,
`admin_ranged_orders_and_stats_test`, `discounts_campaigns_test`,
`require_address_description_test`, `promo_disclosure_test`.

No critical or high findings.

Money path (§5.2): no definition in this package prices an order.
`compute_campaign_discount` is the only arithmetic, and it is a preview that no
order path calls (`src/lib/campaigns.ts:15-19`: "`place_order` has no campaign
awareness either, so `campaign_redemptions` is never written"). Its worked
examples are recorded in `results/notes/schema-state/DBM-11.md`. The third
worked order §5.2 asks for (coupon, loyalty and a comp member together) cannot
be built against this function, because it composes with none of the three.

### F-DBM-11-001 The whitespace trim set wrote the vertical tab as E'\v', which PostgreSQL reads as the letter v, so this definition stripped the letter v from landmarks and kept vertical tabs

- Severity: low
- Aspect: correctness, inputs, truth of comments
- Where: supabase/migrations/20260802120000_address_description_trim_all_whitespace.sql:67-68 (`public.address_description_is_usable`), comment at :57-61 and :71-72
- Effective: no (superseded by supabase/migrations/20261005120000_server_input_bounds.sql:324-341, whose body writes `E' \t\r\n\f\x0B'`; the effective body on the chain clone carries that set)
- What is wrong: PostgreSQL escape strings have no `\v` escape; an unrecognised escape yields the character itself. The set `E' \t\r\n\f\v'` is therefore space, tab, CR, LF, form feed and the letter `v`. A landmark that begins or ends in a lowercase `v` lost those letters before its length was measured, and a landmark of vertical tabs was not trimmed at all. The comment ("This is the ASCII whitespace set") and the function comment ("trimming ASCII whitespace") were false for this body.
- Evidence: on `audit_dbm_11_1`, `select encode(convert_to(E' \t\r\n\f\v','UTF8'),'hex')` returned `20090d0a0c76` (last byte 0x76, the letter v). `select char_length(btrim('villa', E' \t\r\n\f\v'))` returned 4, so the five-character landmark `villa` measured below the minimum of 5 and was refused; `btrim(E'\x0b\x0b\x0bab\x0b\x0b', E' \t\r\n\f\v')` kept length 7.
- How to reproduce or confirm: on any local Postgres, run the two selects above.
- Impact: while this definition was effective, a few real Latin-script landmarks of five or six characters starting or ending in `v` were refused by the server although the app accepted them; Arabic landmarks were unaffected. Already corrected by the later migration.
- Confidence: confirmed (executed).
- Suggested fix: none needed; the later definition is correct.
- Live step implied: none.

### F-DBM-11-002 compute_campaign_discount resolves a coded (secret) campaign by its id without the code, and the valid answer returns the secret code

- Severity: low
- Aspect: authorization, data, correctness
- Where: supabase/migrations/20260728120000_discounts_campaigns.sql:232-235 and :318-319 (`public.compute_campaign_discount`); unchanged in the effective definition, supabase/migrations/20260920120000_promo_disclosure_hardening.sql:162-165 and :248-249
- Effective: yes (the effective body on the chain clone resolves `p_campaign_id` before `p_code` and returns `c.code` on the success path)
- What is wrong: the RLS policy `campaigns_select_public` (:126-133) hides every campaign with a code, and the header says coded campaigns are "reachable only through compute_campaign_discount(), exactly like coupons" (:13-15). But the RPC accepts `p_campaign_id` and, when it is given, never checks the code at all: a coded campaign addressed by id validates and its discount is computed. The success row then returns `c.code`. The 20260920120000 hardening states "A campaign addressed by id must not have its secret promo code read back" (:31-32), but it changed only the refusal branches; the success branch still reads the row's code back.
- Evidence: on `audit_dbm_11_1`, as `authenticated` with a customer `sub`, a fixed campaign with code `FIX30` addressed by `p_campaign_id` and no code returned `valid = t`, `code = FIX30`.
- How to reproduce or confirm: insert a coded campaign on a chain clone, set `request.jwt.claims` to a customer, `set local role authenticated`, call `compute_campaign_discount(p_campaign_id => <id>, p_subtotal => 10)`.
- Impact: today none in practice: ids are random UUIDs that the policy hides from customers, and no order path applies a campaign. It becomes a real bypass if campaigns are wired into the order path by id, or if an id reaches a customer by another route.
- Confidence: confirmed (executed).
- Suggested fix: for a campaign with a code, require that `p_code` matches it even when `p_campaign_id` is supplied, or accept `p_campaign_id` only for codeless campaigns; never return `c.code` for a campaign the caller did not address by code.
- Live step implied: a migration apply, when campaigns work resumes.

### F-DBM-11-003 normalize_ksa_e164 is described as a faithful mirror of normalizeSaudiPhoneE164 but diverges on letters and on Arabic-Indic digits

- Severity: low
- Aspect: inputs, truth of comments, duplicate code
- Where: supabase/migrations/20260806120000_erasure_phone_normalization.sql:70-103 (`public.normalize_ksa_e164`), claim at :42-43, :76 and :106; mirror source supabase/functions/_shared/whatsapp.ts:53-68
- Effective: yes (only definition; called by the effective `anonymize_account_data`, `claim_comp_membership`, `admin_set_comp_member` and `admin_search_role_candidates`)
- What is wrong: the TypeScript normalizer converts Arabic-Indic digits (`toAsciiDigits`, :55) and refuses any input with characters other than digits, `+`, space, parentheses, dot or dash (:57). The SQL removes every character that is not an ASCII digit or `+` (:86), so it accepts input with letters and silently deletes Arabic-Indic digits.
- Evidence: on `audit_dbm_11_1`, `normalize_ksa_e164('abc 0501234567')` returned `+966501234567` (the TypeScript returns not-ok for that input), and `normalize_ksa_e164('٠٥٠١٢٣٤٥٦٧')` returned null (the TypeScript returns `+966501234567`). Both are fictitious example numbers.
- How to reproduce or confirm: run the two calls on a chain clone; read whatsapp.ts:53-68.
- Impact: small. In erasure both sides are stored values written by the TypeScript normalizer or by Auth, so the divergence does not change which rows are purged. In `admin_set_comp_member`, a phone typed with Arabic-Indic digits is refused ("Enter a Saudi mobile number"), a workaround exists (retype in Latin digits).
- Confidence: confirmed for the divergence (executed); the console's own input handling was not checked.
- Suggested fix: translate Arabic-Indic and Extended Arabic-Indic digits before stripping, and refuse letters, or reword the comment so it does not claim a mirror.
- Live step implied: a migration apply if the function is changed.

### F-DBM-11-004 admin_order_stats counts cancelled orders in per-branch sales and in the average-ticket numerator

- Severity: low
- Aspect: correctness, money
- Where: supabase/migrations/20260806130000_admin_ranged_orders_and_stats.sql:188-204 (`public.admin_order_stats`), rationale at :160-172; consumer src/components/admin/StatsPanel.tsx:80-98
- Effective: yes (only definition)
- What is wrong: `total_amount = sum(total)` and each branch's `sales = sum(total)` span every status, cancelled included (:190, :199). The console divides `total_amount` by `total_orders` for the average ticket (StatsPanel.tsx:84) and shows the per-branch figure as branch sales (:98). A cancelled order adds its full value to a branch's sales. The comment states the choice was made on purpose to keep the tiles unchanged, so this is a retained defect, not a regression.
- Evidence: line 199 `coalesce(sum(o.total), 0) as sales` with only `where o.branch_id is not null` (:202); line 170-171 "`total_amount` deliberately spans every status, including cancelled".
- How to reproduce or confirm: on a chain clone with staff claims at AAL2, insert one delivered and one cancelled order at one branch and call `admin_order_stats()`; the branch's `sales` is the sum of both.
- Impact: an operator reading branch sales or the average ticket overstates both by the value of cancelled orders. `delivered_revenue` is correct. Not a VAT figure.
- Confidence: confirmed by reading; the suite `admin_ranged_orders_and_stats_test` asserts the current definition.
- Suggested fix: exclude cancelled orders from branch sales and from the average ticket, or label the figures as "including cancelled".
- Live step implied: a migration apply and a console change.

### F-DBM-11-005 An address behind an abandoned or expired card checkout stays undeletable by the customer for ever

- Severity: low
- Aspect: state machines, failure, data
- Where: supabase/migrations/20260801120100_checkout_session_address_fk_set_null.sql:249-266 (`public.guard_address_delete_live_checkout`), trigger :277-280, known limitation :58-78
- Effective: yes (only definition; the effective `finalize_checkout_session` still accepts `pending_payment` and `expired` with `order_id` null, so the guard's predicate still matches its gate)
- What is wrong: the guard refuses a customer delete while any session referencing the address has `order_id is null and status in ('pending_payment','expired')`. `finalize_checkout_session` accepts an expired session with no time bound, nothing writes `cancelled`, and no sweep removes old sessions. Every abandoned or declined card checkout therefore pins its address permanently. The header documents this and defers the fix to the owner.
- Evidence: effective `begin_checkout_session` and `begin_session_attempt` write only `expired` (bodies on the chain clone); `finalize_checkout_session` line 18 of its body: `if v_session.status not in ('pending_payment', 'expired') then raise`; the checkout_sessions CHECK admits `cancelled` but no function writes it.
- How to reproduce or confirm: `checkout_session_address_fk_test` exercises the refusal; on a chain clone, begin a session for an address, let it expire, and delete the address as `authenticated`: SQLSTATE 55006.
- Impact: a customer who ever abandoned a card checkout cannot remove that address; the workaround is editing it or asking support (a server-side delete is exempt).
- Confidence: confirmed by reading and by the suite.
- Suggested fix: a session-cancellation transition (or an age bound tied to the payment provider's own expiry) that finalize refuses; owner decision under CLAUDE.md §6.
- Live step implied: payment state-machine work, frozen under §6; owner decision.

### F-DBM-11-006 A refund stuck in 'processing' is surfaced only by the reaper, whose failures are swallowed, and no monitor covers that state

- Severity: low
- Aspect: failure, tests, queues
- Where: supabase/migrations/20260729090000_payment_refund_scheduler.sql:201-207 (driver calls the reaper inside `exception when others then null`), :255-261 (driver swallows every error), :125-175 (`public.expire_stale_order_refund_claims`); effective driver supabase/migrations/20261003120000_moyasar_only_payments.sql (same two handlers)
- Effective: yes (the effective driver body on the chain clone keeps both handlers; the reaper is the only definition)
- What is wrong: a refund left in `order_refunds.status = 'processing'` becomes visible only after the reaper moves it to `failed / lease_expired`. If the reaper raises on every tick, the driver discards the error and the cron tick still succeeds. No other surface reads `processing`: watchdog R14 reads `failed`, R18 reads `pending`, and `payments_needing_attention_internal` reads failed refunds; each mentions `processing` only inside a `not exists` exclusion. `operations_health_snapshot_internal` does not list `payment-refund-worker`. The reaper has no SQL test.
- Evidence: effective `order_integrity_watchdog` R18 `where r.status = 'pending' and r.attempt_count >= 1`; R14 `where fr.status = 'failed'`; `select position('payment-refund-worker' in prosrc)>0 from pg_proc where proname='operations_health_snapshot_internal'` returned false; `grep -rl expire_stale_order_refund_claims supabase/tests` found nothing (the same grep for `normalize_ksa_e164` finds its suite). Reaper executed on the clone: a 31-minute lease went to `failed / lease_expired` and cleared `claim_token`, an 11-minute lease was kept, and `p_stale_after => 1 second` was clamped to 10 minutes.
- How to reproduce or confirm: on a chain clone, make the reaper fail (for example rename `order_refunds.claim_token` in a rolled-back transaction), seed a stale `processing` refund, call `invoke_payment_refund_processor()`: it returns normally and the row stays `processing`; no watchdog rule opens.
- Impact: the customer sees "refund in progress" indefinitely and no operator is told, under the condition that the reaper breaks (the class of a renamed column in a `plpgsql` body). Not reachable in normal operation.
- Confidence: likely; the silent path was traced in the code and the reaper itself was executed, but a failing reaper was not staged end to end.
- Suggested fix: a watchdog rule for `processing` older than the lease window, and a suite for the reaper.
- Live step implied: a migration apply.

### F-DBM-11-007 The refund driver's header says the trigger secret is never copied into any table, but pg_net queues the request headers in a table until sent

- Severity: info
- Aspect: data, truth of comments, outbound requests
- Where: supabase/migrations/20260729090000_payment_refund_scheduler.sql:74 and :270 (claim), :244-251 (`net.http_post` with header `x-refund-secret`); same call in the effective driver (20261003120000)
- Effective: yes
- What is wrong: `net.http_post` inserts the request, headers included, into `net.http_request_queue`, and the pg_net worker deletes it after sending. The secret therefore sits in a table for the seconds before the worker picks the request up. The claim "never copied into cron.job, Vault, logs or any table" is too strong.
- Evidence: the local pg_net model on the clone, `net.http_post` body: `insert into net.http_request_queue (method, url, headers, body, timeout_ms)`; `net.http_request_queue` has a `headers` column. The real extension's queue behaviour is from its public design, not observed live.
- How to reproduce or confirm: on a project with real pg_net, call the driver with the worker paused and select from `net.http_request_queue`.
- Impact: negligible: the table is not readable by client roles; a database owner already holds the secret in `integration_settings`.
- Confidence: likely (local model plus pg_net design; not observed on Production, which this audit may not read).
- Suggested fix: reword the comment to "not stored durably".
- Live step implied: none.

### F-DBM-11-008 campaigns.updated_by is never stamped by the server, so the attribution is whatever the writing client sends

- Severity: info
- Aspect: data, truth of comments
- Where: supabase/migrations/20260728120000_discounts_campaigns.sql:56 (`updated_by`), :84-87 (trigger sets only `updated_at`), :143-156 (admin write policies)
- Effective: yes
- What is wrong: the column exists for attribution, but `set_updated_at` writes only `updated_at`, and the insert/update policies do not pin `updated_by` to `auth.uid()`. An admin's write can leave it null or name anyone.
- Evidence: the effective triggers on `public.campaigns` are `set_campaigns_updated_at` only; `src/lib/campaigns.ts` contains no `updated_by` (grep returned nothing; the same grep finds `updated_by` in the migration).
- How to reproduce or confirm: as an admin at AAL2 on a clone, update a campaign with `updated_by` set to another user's id; it is stored.
- Impact: none today (no console surface writes campaigns); misleading audit attribution once one does.
- Confidence: confirmed by reading.
- Suggested fix: stamp `updated_by = auth.uid()` in a trigger when campaigns work resumes.
- Live step implied: a migration apply.

### F-DBM-11-009 The demotion trigger's comment says customer_id is never writable by the customer API; it is, and RLS is what protects it

- Severity: info
- Aspect: truth of comments, authorization
- Where: supabase/migrations/20260801120000_address_single_default.sql:77-78 (`public.enforce_single_default_address`)
- Effective: yes (only definition)
- What is wrong: on the chain clone `has_column_privilege('authenticated','public.addresses','customer_id','UPDATE')` is true (table-level UPDATE). The conclusion still holds: the trigger is SECURITY INVOKER, so its sibling update runs under the `addresses_own_all` policy, and that policy's WITH CHECK pins `customer_id` to `auth.uid()`.
- Evidence: executed as `authenticated` for customer A: `update addresses set customer_id = <B>, is_default = true where id = <A's address>` raised "new row violates row-level security policy", and B's default address stayed `is_default = t`.
- How to reproduce or confirm: as above, on a chain clone in a rolled-back transaction.
- Impact: none; a future change to SECURITY DEFINER on this trigger function would lose the protection the comment assumes comes from the grant.
- Confidence: confirmed (executed).
- Suggested fix: correct the comment to name the RLS WITH CHECK as the guard.
- Live step implied: none.

### F-DBM-11-010 Erasure does not purge otp_send_reservations, a phone-keyed table added later; the daily sweep removes those rows after two days

- Severity: info
- Aspect: data, retention
- Where: supabase/migrations/20260806120000_erasure_phone_normalization.sql:167-178 (the phone-keyed purge block of `public.anonymize_account_data`); effective definition supabase/migrations/20260919120000_security_audit_db_hardening.sql (same block plus comp tables); table from 20260831130000_otp_login_rate_limit.sql
- Effective: yes (the effective body on the chain clone purges `otp_challenges`, `whatsapp_message_logs`, `comp_members` and `comp_member_audit` by phone, not `otp_send_reservations`)
- What is wrong: this file set the rule that erasure finds phone-keyed rows by normalized value. `otp_send_reservations.phone_e164` was added later and was not added to that block. The rows outlive an erasure until `purge_expired_otp_records` deletes them (`created_at < now() - interval '2 days'`, daily cron `otp-retention-sweep`).
- Evidence: `information_schema.columns` on the clone lists `phone_e164` on `comp_members`, `otp_challenges`, `otp_send_reservations` and `whatsapp_message_logs`; only `otp_send_reservations` is absent from the effective erasure body; `purge_expired_otp_records` body lines 17-18.
- How to reproduce or confirm: read the effective `anonymize_account_data` on a chain clone.
- Impact: a deleted customer's phone stays in the rate-limit table for up to about three days after erasure. Bounded and short.
- Confidence: confirmed by reading.
- Suggested fix: add the table to the erasure block, or record the bounded retention in the erasure documentation.
- Live step implied: a migration apply if changed.
