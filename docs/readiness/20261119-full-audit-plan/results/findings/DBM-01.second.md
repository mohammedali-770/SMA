# DBM-01 second read: findings

Package DBM-01, the first fourteen migrations (foundation to payments and sync). Second, independent read against PLAN.md section 5.1 on every line and section 5.2 on every statement. Pinned tree `fe53628`; current tree `50a2241` (the `auditcur3` checkout).

## How this read was done

- Every line of the fourteen files was read from disk in one range each (1 to the last line), after checking that each git blob prefix equals ledger column 6.
- Executed locally only: a clone `audit_dbm_01_s1` of `sma_chain_template` (dropped at the end). That chain was built from the current tree: it contains the seven migrations merged after the pinned commit, and its `set_order_number` already carries the post-pin fix. Where a finding depends on that, it says so.
- Harness caveat that affects every AAL2 gate: `.github/sql-ci/harness.sql:61` replaces `jwt_has_aal2()` with a stub that returns true (the clone's definition is `select true;`). Any SQL suite that calls an `is_admin()` gate therefore cannot see an AAL1 admin refused. I restored the real definition inside a transaction on my clone to test the gates, and nothing else.
- Recorded fingerprints: `docs/MIGRATIONS.md` rows 1 to 14 record a `skel` value for each file (MD5 of the file with comments, whitespace and semicolons removed, lowercased). I recomputed all fourteen on that stated basis: all fourteen match.
- Rows 8 and 9 (`place_order`, `loyalty`) are class H (no live row matches the file), and row 10 (`loyalty_audit`) records that the live row is an earlier, smaller edition. So the three `place_order` bodies below were read as superseded definitions that never ran as written in Production. Live comparison is not possible in this task: unknown.
- Re-apply safety (PLAN 5.2, "idempotent on re-apply"): see F-DBM-01-S011.
- `\u` escapes: none in any of the fourteen files. The only non-ASCII text is em dashes, arrows and one Arabic default (`app_settings.brand_name_ar`), all raw UTF-8.

#### Worked orders (PLAN 5.2, money path)

Settings: VAT 15 inclusive, 0.10 SAR per point, 1 point per riyal, minimum 100 points, loyalty on. Product 25.00, modifier +3.00, branch delivery fee 10.00, delivery minimum 30.00. The third definition (`20260707120900_loyalty_audit.sql` lines 59-299) was extracted, renamed into a scratch schema and executed on the clone inside a rolled-back transaction as an authenticated customer. Hand arithmetic first, then the result.

| Order | Hand arithmetic | Executed |
| ----- | --------------- | -------- |
| A, pickup, 2 x (25 + 3) | subtotal 56.00; total 56.00; VAT 56 - 56/1.15 = 56 - 48.695652 = 7.30; earned floor(56) = 56 | 56.00 / 7.30 / 56.00 / 56 points |
| B, delivery, 1 x 28 + 1 x 25 | subtotal 53.00 + fee 10.00 = 63.00; VAT 63 - 54.782609 = 8.22; earned 63 | 53.00 / fee 10.00 / VAT 8.22 / total 63.00 / 63 points |
| C, delivery, 4 x 28 + 1 x 25, coupon 10 percent capped at 5.00, 300 points, balance 500 | subtotal 137.00; coupon min(13.70, 5.00) = 5.00; pre-loyalty 137 + 10 - 5 = 142.00; redeem min(300, 500, floor(142/0.10) = 1420) = 300, discount 30.00; total 112.00; VAT 112 - 97.391304 = 14.61; earned 112; balance 500 - 300 + 112 = 312; ledger rows redeem balance_after 312 - 112 = 200, earn 312 | 137.00 / coupon 5.00 / loyalty 30.00 / VAT 14.61 / total 112.00 / earned 112 / balance 312 / ledger redeem -300 with 200, earn 112 with 312 |

Every figure agreed. The comp-member leg of the plan's third order does not exist in these definitions (comp members arrive in a later file, other package). The two earlier definitions (`20260707120700`, `20260707120800`) compute the same figures with no loyalty, respectively no ledger; I did not execute them, only read them.

## Findings

### F-DBM-01-S001 No test covers the admin loyalty adjustment, the integration-settings RPC gates, or record_order_sync, and the harness hides AAL1

- Severity: medium
- Aspect: Tests; Access control
- Where: `supabase/migrations/20260707120900_loyalty_audit.sql:310-339` (`public.adjust_loyalty_points`); `supabase/migrations/20260707121000_integration_settings.sql:55-139` (`list_integration_settings`, `upsert_integration_settings`; the effective upsert is a later redefinition that keeps the same gate); `supabase/migrations/20260707121300_payments_and_sync.sql:130-156` (`record_order_sync`); `.github/sql-ci/harness.sql:61`
- Effective: yes
- What is wrong: no SQL suite in `supabase/tests/` exercises `adjust_loyalty_points` (which moves a customer's spendable balance), `list_integration_settings` or `upsert_integration_settings` (the only client path to the payment, POS, SMS and WhatsApp enable flags and secrets), or `record_order_sync`. The only TypeScript test that names the integration RPCs (post-pin) checks the console's stale-form handling, not the server gate. Separately, the harness stubs the AAL2 predicate to true (its comment says a dedicated staff-MFA suite tests the predicate on its own), so a test written for these gates could not fail on an AAL1 administrator unless it restores the real predicate.
- Evidence: `grep -l "adjust_loyalty_points\|upsert_integration_settings\|list_integration_settings\|record_order_sync" supabase/tests/*.sql` prints nothing; positive control, the same search for `confirm_order_payment` prints `lazywait_delivery_sync_test.sql`, `moyasar_only_payments_test.sql`, `refund_cancelled_paid_orders_test.sql`. `.github/sql-ci/harness.sql:54-61` documents the stub. On the clone, `select pg_get_functiondef('public.jwt_has_aal2()'::regprocedure)` returns `select true;`.
- How to reproduce or confirm: run the grep above in the pinned tree. To see the gates behave when the real predicate is present: on a clone, `create or replace function public.jwt_has_aal2() returns boolean language sql stable set search_path=public as $$ select public.aal_claim_satisfies_staff_mfa(auth.jwt() ->> 'aal'); $$;`, set `request.jwt.claims` to an admin with `"aal":"aal1"`, call `adjust_loyalty_points` and `list_integration_settings` (both raised SQLSTATE 42501 at AAL1), then repeat `list_integration_settings` with `"aal":"aal2"` (it succeeded). I did this; the gates are correct today.
- Impact: nothing is wrong today (I verified the gates by hand), so the exposure is regression risk: a later redefinition of `is_admin()` or either RPC could drop the gate or the ledger insert with no failing check, on paths that control customer value and every integration secret.
- Confidence: confirmed (the absence of tests and the stub); the gates themselves behave as designed.
- Suggested fix: add a SQL suite for the three RPC families (non-admin refused, admin refused at AAL1 using the real predicate, clamp at zero with the ledger row recording the applied delta, secret never returned), and let one harness mode use the real `jwt_has_aal2()`.
- Live step implied: none.
- Fixed since the pinned commit: partly. `src/lib/integrationsUpsertStale.test.ts` exists in `50a2241` (compare-and-set in the console), but `grep -l` over `auditcur3/supabase/tests/*.sql` for the four names is still empty and the stub is unchanged.

### F-DBM-01-S002 The early place_order bodies credit spendable loyalty points when the order is placed, unpaid, with no reversal on cancel

- Severity: medium
- Aspect: Money path; Concurrency and reliability
- Where: `supabase/migrations/20260707120800_loyalty.sql:177-180,237-242`; `supabase/migrations/20260707120900_loyalty_audit.sql:214-216,276-296` (`public.place_order`); `supabase/migrations/20260707120500_orders.sql:108` (status update grant, no side effects)
- Effective: no (superseded: the earn is deferred to settlement in `20260918120000_loyalty_earn_on_settlement.sql` and the snapshot path in `20260921120000_loyalty_earn_snapshot_path.sql`, both in the pinned tree)
- What is wrong: `v_points_earned := floor(v_total * v_per_riyal)` is added to `profiles.loyalty_points` and written as an `earn` ledger row inside the same transaction that inserts the order, while `payment_status` is `'pending'`. Redeemed points are deducted at the same moment. Nothing in these files returns redeemed points or claws back earned points when an admin later sets the status to `cancelled` through the column grant.
- Evidence: `20260707120900_loyalty_audit.sql:214-216` `if v_loyalty_on then v_points_earned := floor(v_total * v_per_riyal)::int;`; `:280-296` the balance update and the two ledger inserts; `20260707120500_orders.sql:108` `grant update (status) on public.orders to authenticated;` with no trigger on `orders.status` anywhere in the fourteen files. Executed on the clone: order C left `payment_status = 'pending'` and a balance of 312, of which 112 points came from the unpaid order.
- How to reproduce or confirm: the scratch-schema run described under "Worked orders"; the final `select loyalty_points` shows the earn applied to an order whose `payment_status` is still `pending`.
- Impact: at the default 1 point per riyal and 0.10 per point, each cash or unpaid order returned about 10 percent of its value as a spendable discount before the food was collected, and an abandoned or cancelled order kept both the credit and the deduction. Per MIGRATIONS.md rows 8 and 9 these exact files were never applied to Production as written; the same behaviour lived in the later `place_order` definitions until the two files named above.
- Confidence: confirmed (read and executed on a clone).
- Suggested fix: none needed for the pinned tree; it is recorded so the fix files are checked against this definition.
- Live step implied: none.
- Fixed since the pinned commit: yes, before the pinned commit (the two files above).

### F-DBM-01-S003 confirm_order_payment inserts a 'failed' payment record and then raises, so the record is never stored

- Severity: low
- Aspect: Payments and refunds; Truth of comments and names
- Where: `supabase/migrations/20260707121300_payments_and_sync.sql:103-108`; the effective body is `supabase/migrations/20261003120000_moyasar_only_payments.sql:2204-2208`, unchanged in the current tree
- Effective: yes
- What is wrong: on an amount mismatch the function writes a `status = 'failed'` row (`insert into public.payment_records ... 'failed' ...`) and immediately `raise exception`. The exception aborts the surrounding transaction, so the audit row is rolled back and `payment_records` never shows the mismatched attempt. The code reads as if the mismatch is recorded.
- Evidence: `20261003120000_moyasar_only_payments.sql:2207-2208`: `values (p_order_id, p_provider, p_provider_ref, 'failed', coalesce(p_amount, 0), p_raw);` then `raise exception 'Payment amount % does not match order total %', ...`. Executed on the clone: an order with total 10.00, `confirm_order_payment(..., 9.00, ...)` raised `Payment amount 9.00 does not match order total 10.00`; afterwards `select count(*) from public.payment_records where order_id = ...` returned 0, both inside a savepoint and as a separate autocommit call. The only SQL test that reaches this branch (`supabase/tests/moyasar_only_payments_test.sql:266`) asserts the message and does not look for the row (and its `begin ... exception` block would roll it back anyway).
- How to reproduce or confirm: insert a branch and an order with total 10, call the RPC as above, count rows. Local only.
- Impact: a settled-but-mismatched gateway payment, which `moyasarVerify.ts` treats as possible tampering, leaves no row in the finance table that reconciliation reads. The edge function logs `confirm_failed` to `integration_sync_logs` in its own write, so the event is not wholly invisible, but `payment_records` understates the attempts.
- Confidence: confirmed.
- Suggested fix: record the mismatch outside the aborting transaction (return a status instead of raising, or write the row from the caller), or delete the dead insert and say where the record lives.
- Live step implied: a migration redefining the function; no deploy.
- Fixed since the pinned commit: no (`auditcur3/supabase/migrations/20261003120000_moyasar_only_payments.sql:2170` is the last definition; the clone, which is built from the current tree, shows the same body).

### F-DBM-01-S004 confirm_order_payment's upsert is not bound to the order, so a reused provider reference flips another order's record

- Severity: low
- Aspect: Payments and refunds; Concurrency and reliability
- Where: `supabase/migrations/20260707121300_payments_and_sync.sql:110-113`; effective at `supabase/migrations/20261003120000_moyasar_only_payments.sql:2210-2214`
- Effective: yes
- What is wrong: `insert ... on conflict (provider, provider_ref) where provider_ref is not null do update set status = 'paid', amount = excluded.amount, raw = excluded.raw`. The conflict target ignores `order_id` and the update does not touch it. If a row with that reference exists for order A in any non-paid status, a confirmation for order B with the same reference and a matching amount marks order B paid, and flips order A's record to `paid`; order B ends with no payment record.
- Evidence: executed on the clone: a `failed` record for order A with reference X1; `confirm_order_payment(B, 'moyasar', 'X1', 10, ...)` returned `payment_status = paid`; afterwards the X1 row was owned by A with status `paid` and order B owned 0 records.
- How to reproduce or confirm: as above, local only.
- Impact: needs a service-role caller to pass an inconsistent (order, reference) pair. The one production caller binds the reference to the attempt's own order (`supabase/functions/_shared/moyasarVerify.ts:455-483`, which stamps the reference onto `attempt.order_id` first), so I rate it latent: an inconsistent ledger rather than a reachable theft.
- Confidence: confirmed (behaviour); likely latent (caller reading, not a live run).
- Suggested fix: add `and order_id = excluded.order_id` semantics (or raise when the existing row belongs to another order) in the conflict branch.
- Live step implied: a migration redefining the function.
- Fixed since the pinned commit: no.

### F-DBM-01-S005 set_order_number truncates to six digits with lpad, so order numbers repeat from the millionth order

- Severity: low
- Aspect: Input handling and injection; Concurrency and reliability
- Where: `supabase/migrations/20260707120500_orders.sql:79-81` (`public.set_order_number`); later definition `supabase/migrations/20261006120000_rls_initplan_live_board_order_year.sql` repeats the same lpad
- Effective: yes at the pinned commit; fixed afterwards (see below)
- What is wrong: `lpad(nextval('public.order_number_seq')::text, 6, '0')`. `lpad` shortens its input to the requested length by cutting characters from the right, so once the sequence passes 999999 the visible number is the first six digits of the value. 1000000 becomes `100000`, which already belongs to an earlier order, and `orders.order_number` is `unique` (`:14`), so insertions fail from that point. The sequence also advances on every failed insert, so the true order count is lower than the sequence.
- Evidence: `select lpad('1000000',6,'0'), lpad('1234567',6,'0')` on the clone returns `100000` and `123456`. The current-tree migration states the same defect: `auditcur3/supabase/migrations/20261023120000_payment_records_retention_and_limits.sql:84` ("lpad TRUNCATES") and replaces the expression at `:376` with `lpad(v_seq, greatest(6, length(v_seq)), '0')`.
- How to reproduce or confirm: the two `lpad` calls above, local only.
- Impact: ordering stops entirely (unique violation on every insert that collides) after roughly one million sequence values. At the volume the repository records (tens to low hundreds of orders) it is far away; severity low because of that, but the failure would be total.
- Confidence: confirmed.
- Suggested fix: pad to at least six digits without truncating, as the later file does.
- Live step implied: the post-pin fix is a migration apply; none for this finding.
- Fixed since the pinned commit: yes, in `auditcur3/supabase/migrations/20261023120000_payment_records_retention_and_limits.sql:376` (merged after the pinned commit).

### F-DBM-01-S006 validate_coupon still confirms that an active, minimum-spend coupon code exists, with no throttle, against its own header

- Severity: low
- Aspect: Access control; Privacy and data protection
- Where: `supabase/migrations/20260707120400_coupons.sql:3-4,46-104`; effective body `supabase/migrations/20260920120000_promo_disclosure_hardening.sql:73-104` (message lines 93, 97, 101)
- Effective: yes (the original also disclosed type and value for every state; the later file removed that for switched-off and not-yet-started codes only)
- What is wrong: the header promises the RPC "never exposes the coupon table or other codes". Any authenticated caller can submit guesses; an unknown code answers `Coupon not found`, while an active code with a minimum answers `Order is below the coupon minimum`, an expired one `Coupon has expired`, an exhausted one `Coupon usage limit reached`. The code length minimum is 3 (`:10`) and nothing limits call rate.
- Evidence: executed on the clone as `authenticated` with seeded coupons: `validate_coupon('PRIVATE50', 0)` returned `Order is below the coupon minimum`; `'NOSUCH'` returned `Coupon not found`; expired and exhausted codes returned their own messages; a switched-off code returned `Coupon not found` (the later hardening working as designed).
- How to reproduce or confirm: seed a coupon with a minimum and call with subtotal 0 versus an unknown code.
- Impact: a customer account can enumerate short or guessable active codes, including codes meant for a limited audience, and then use them. The usual exposure for a promo code, but the header and the 2026-09 hardening describe a stronger property than the code has.
- Confidence: confirmed.
- Suggested fix: answer the below-minimum case from the code lookup only after the caller supplies a subtotal that meets the minimum, or rate-limit the RPC per customer; correct the header.
- Live step implied: a migration if the body changes.
- Fixed since the pinned commit: no.

### F-DBM-01-S007 app_settings grants table-level SELECT to anon, so every column added later is public, including an administrator's profile id

- Severity: low
- Aspect: Privacy and data protection; Access control
- Where: `supabase/migrations/20260707120600_app_settings.sql:34-40`
- Effective: yes
- What is wrong: `grant select on public.app_settings to anon, authenticated;` plus `using (true)`. A table-level grant covers columns added afterwards, so each later column became anonymous-readable without a decision. `payment_updated_by` (an administrator's profile id, added by `20260709140000_payment_methods.sql:31`) and operational flags such as `payment_outage_mode_enabled` and `admin_push_enabled` are readable by an unauthenticated caller.
- Evidence: on the clone, as `anon`: `has_column_privilege('anon','public.app_settings','payment_updated_by','select')`, `...'admin_push_enabled'...` and `...'payment_outage_mode_enabled'...` all return true, and a `select payment_updated_by, payment_outage_mode_enabled, admin_push_enabled, order_limit_open, order_limit_per_hour, loyalty_expiry_enabled from public.app_settings` succeeds (values on the clone: null, f, t, 5, 10, f).
- How to reproduce or confirm: the query above as `anon` on a clone. Whether Production's `payment_updated_by` is currently set: unknown (no live reads in this task).
- Impact: low. It discloses which administrator last changed payment settings (an identifier, not a credential) and internal switches. The point is the pattern: any future secret-bearing column added to this table is public the moment it exists.
- Confidence: confirmed.
- Suggested fix: grant anon and authenticated SELECT on an explicit column list, or move non-storefront columns to an admin-only table.
- Live step implied: a migration.
- Fixed since the pinned commit: no.

### F-DBM-01-S008 profiles.email is writable by its owner, unverified, and is now the address list for operations alert mail

- Severity: low
- Aspect: Privacy and data protection; Access control
- Where: `supabase/migrations/20260707120100_profiles.sql:82` (`grant update (full_name, phone_number, email)`); consumer `supabase/migrations/20260903120000_operations_alert_email_dispatch.sql:599-612` (`operations_alerts_dispatch_recipients`)
- Effective: yes
- What is wrong: `phone_number` was removed from the grant on 2026-08-06 (`20260806120000_erasure_phone_normalization.sql:210`) because a user-writable field was being trusted. `email` was left, and it is a free-text field with no verification and no link to `auth.users.email`. `operations_alerts_dispatch_recipients()` returns `p.email` for every `role = 'admin'` profile.
- Evidence: on the clone as an authenticated customer with a JWT claim: `update public.profiles set email='someone-else@example.invalid' where id = <own id>` reported `UPDATE 1` and read back the new value. The recipients function is `select p.email from public.profiles p where p.role = 'admin' and p.email is not null and btrim(p.email) <> ''`, executable by `service_role` only.
- How to reproduce or confirm: the update above on a clone.
- Impact: an administrator (who can already change any profile through the `is_admin()` policy) can redirect, or mistype, the address that receives operational alert mail, and nothing records it. Alert dispatch was documented as disabled; its current state is unknown here. A customer's own email field is used for display only as far as I could find.
- Confidence: confirmed (writable and unverified); likely (impact, dispatch state unknown).
- Suggested fix: derive recipients from `auth.users.email` or a verified list, or revoke the column grant and write the field through a function.
- Live step implied: a migration.
- Fixed since the pinned commit: no.

### F-DBM-01-S009 integration_settings changes leave no history, secrets sit as plaintext jsonb, and the upsert replaces public_config wholesale

- Severity: low
- Aspect: Secrets; Observability and operations
- Where: `supabase/migrations/20260707121000_integration_settings.sql:23-24,119-133`; absence in `supabase/migrations/20261007120000_audit_trail.sql:117-118`
- Effective: yes
- What is wrong: (a) the only trigger on the table is `set_integration_settings_updated_at`; `updated_by` and `updated_at` keep the last writer only, so enabling or disabling a provider, changing a base URL or rotating a secret is not recorded, while coupons, products and `app_settings` now are. The audit-trail file states it adds "nothing on integration_settings". (b) `secret_config` is stored as plaintext jsonb (readable by the service role and anyone with a database backup). (c) `public_config = excluded.public_config` replaces the whole object, with the default `'{}'`, while `secret_config` is merged (`old || new` in the effective body): a call that omits `p_public_config` erases the stored URLs and ids.
- Evidence: `select tgname from pg_trigger where tgrelid='public.integration_settings'::regclass and not tgisinternal` on the clone returns only `set_integration_settings_updated_at`. `pg_get_functiondef` of the effective upsert on the clone shows `public_config = excluded.public_config` and `secret_config = case when p_secret_config is not null then coalesce(s.secret_config, '{}'::jsonb) || p_secret_config else s.secret_config end` (the original, at `:130`, replaced the secret instead of merging).
- How to reproduce or confirm: the trigger query above; for (c), call the RPC without `p_public_config` on a clone and read back `public_config`.
- Impact: low. The administrator console always sends the whole form (`src/lib/api.ts:458-464`), so (c) needs a different caller; (a) matters if an integration is changed by a compromised or careless administrator and the owner needs to know when and to what.
- Confidence: confirmed.
- Suggested fix: add an append-only audit trigger that records names, never values, of changed columns (as the audit-trail file does for other tables); consider moving secrets to Vault.
- Live step implied: a migration.
- Fixed since the pinned commit: partly. The console's lost-update problem on the whole-form save is addressed client-side by `src/lib/integrationsUpsertStale.test.ts` in the current tree; the RPC itself, the missing history and the plaintext storage are unchanged.

### F-DBM-01-S010 addresses_staff_read gives accountants every customer's saved addresses and coordinates, and no staff reader uses it

- Severity: low
- Aspect: Privacy and data protection; Access control
- Where: `supabase/migrations/20260707120300_addresses.sql:40-45`
- Effective: yes
- What is wrong: the policy lets `is_staff()` (admin or accountant, "read/reporting staff" per `20260707120100_profiles.sql:41`) select the whole `addresses` table, including landmark descriptions and latitude/longitude, for customers who may have no orders. The stated reason ("to view an order's delivery target") is already served by `orders.address_snapshot`, which `place_order` writes (`20260707120900_loyalty_audit.sql:233`).
- Evidence: effective policy on the clone: `addresses_staff_read | SELECT | {authenticated} | is_staff()`. The only table readers in the clients are `addresses.listMine()` calls, and the console loads them only `if (user.role === 'customer')` (`src/context/AppContext.tsx:515-519`).
- How to reproduce or confirm: `select policyname, cmd, qual from pg_policies where tablename='addresses'` on a clone.
- Impact: low; an accountant's compromised session would expose every saved home address in the base.
- Confidence: likely (no staff reader found; I cannot see every console path).
- Suggested fix: drop the policy, or narrow it to addresses referenced by an order the staff member can read.
- Live step implied: a migration.
- Fixed since the pinned commit: no.

### F-DBM-01-S011 Re-applying the early files silently downgrades later security hardening, and nothing guards against it

- Severity: low
- Aspect: Change control and CI; Access control
- Where: `supabase/migrations/20260707120100_profiles.sql:27-47,52-71,80-82`; same pattern in `20260707120700`, `20260707120800`, `20260707120900` (`drop function if exists` plus `create or replace` of `place_order`)
- Effective: yes (a property of the files, not a live fault)
- What is wrong: these files are written as re-runnable (`create or replace`, `drop ... if exists`, unconditional `revoke all` then `grant`), but replaying one restores its old definitions over later ones, with no assertion that a newer version exists.
- Evidence: on the clone, inside a rolled-back transaction, I ran `20260707120100_profiles.sql` again. Before: `is_admin()` references `jwt_has_aal2` (true), `authenticated` cannot update `phone_number` (false). After: `is_admin()` and `is_staff()` no longer reference `jwt_has_aal2` (false, false), `authenticated` can update `phone_number` again (true), and `handle_new_user` no longer mentions `claim_comp_membership` (false).
- How to reproduce or confirm: `begin; \i supabase/migrations/20260707120100_profiles.sql; select prosrc ilike '%jwt_has_aal2%' from pg_proc where proname='is_admin'; rollback;` on a clone.
- Impact: `docs/MIGRATIONS.md` already rates replay risk "high if db push" and CLAUDE.md section 8 forbids `db push` and `migration repair`; the hook denies them. So this is guarded by process, not by the files. A single mistaken replay of one early file would remove the MFA requirement from every `is_admin()` and `is_staff()` policy at once.
- Confidence: confirmed (behaviour); the likelihood depends on process.
- Suggested fix: no file change is cheap; if the owner wants defence in depth, add a leading guard to the highest-risk early files that raises when a later definition is present, or squash the baseline.
- Live step implied: none for the finding itself.
- Fixed since the pinned commit: no.

### F-DBM-01-S012 The catalog tables never revoked the default privileges, so anon held write and TRUNCATE grants until two later files

- Severity: low
- Aspect: Access control
- Where: `supabase/migrations/20260707120200_catalog.sql:119-121` (compare `20260707120100_profiles.sql:80`, `20260707120300_addresses.sql:30`, which do `revoke all`)
- Effective: no (removed by `20260919120000_security_audit_db_hardening.sql:195-205` and `20260929120000_db_advisor_hardening.sql:85-89`, both in the pinned tree)
- What is wrong: the loop grants SELECT to anon and DML to authenticated but never revokes, unlike every other table in the package. This project's default ACL gives `anon` and `authenticated` all table privileges on new tables, so the seven catalog tables carried INSERT, UPDATE, DELETE, TRUNCATE, TRIGGER and REFERENCES for `anon`.
- Evidence: `pg_default_acl` on the clone: `{anon=arwdDxt/root,authenticated=arwdDxt/root,service_role=arwdDxt/root}` for tables. `grep -c revoke supabase/migrations/20260707120200_catalog.sql` prints 0; positive control, the same count for `20260707120100_profiles.sql` prints 1. The current effective grants on the clone: anon holds SELECT only on these tables.
- How to reproduce or confirm: the two greps and the ACL query.
- Impact: not exploitable through the API (no policy matches anon, and PostgREST does not expose TRUNCATE); the hardening file says the same. Recorded because a later permissive policy would have become an anonymous write.
- Confidence: confirmed.
- Suggested fix: none (already applied).
- Live step implied: none.
- Fixed since the pinned commit: yes, before the pinned commit.

### F-DBM-01-S013 The superseded place_order bodies check the coupon limit without a lock and bump the counter unconditionally

- Severity: low
- Aspect: Concurrency and reliability; Money path
- Where: `supabase/migrations/20260707120400_coupons.sql:84-87` (unlocked read of `usage_count`); `supabase/migrations/20260707120700_place_order.sql:188-192`; `supabase/migrations/20260707120800_loyalty.sql:231-235`; `supabase/migrations/20260707120900_loyalty_audit.sql:270-274`
- Effective: no (`supabase/migrations/20260708160000_sec_coupon_usage_race.sql` makes the bump conditional)
- What is wrong: two concurrent orders using a coupon one use below its limit both pass the read-only check, and both then run `usage_count = usage_count + 1` with no `where usage_count < usage_limit`, so the limit is exceeded. The comment "Count coupon usage atomically" overstates what the increment guarantees.
- Evidence: the cited lines, and the fix file's own header (`20260708160000_sec_coupon_usage_race.sql:1-15`) describing exactly this TOCTOU. I did not reproduce the race with two sessions; the conclusion rests on reading and on that header.
- How to reproduce or confirm: two sessions calling the function with the same near-limit coupon.
- Impact: revenue loss on capped coupons, until the next day's fix; those exact files were not applied to Production as written (MIGRATIONS.md rows 8 and 9).
- Confidence: likely (read, not raced).
- Suggested fix: none (fixed).
- Live step implied: none.
- Fixed since the pinned commit: yes, before the pinned commit.

### F-DBM-01-S014 Publishing public.orders to Realtime sent whole order rows to subscribers

- Severity: info
- Aspect: Privacy and data protection
- Where: `supabase/migrations/20260707121100_realtime_orders.sql:11-20`
- Effective: no (`supabase/migrations/20260724200000_order_read_contracts.sql:405-422` drops `orders` from the publication and publishes a staff-only id-and-kind signal table instead)
- What is wrong: Realtime applies row-level security but streams the whole changed row to a subscriber that passes it, and column-level SELECT grants do not narrow that stream. For a customer, their own order row therefore reached them with the columns the REST contract later withheld (`customer_phone`, `address_snapshot`, POS fields).
- Evidence: the later file's comment at `:405`: "Replaces public.orders in the supabase_realtime publication so customer subscribers can no longer receive full order rows". I could not test Realtime itself locally (the harness has a publication but no Realtime server): unknown beyond that statement.
- How to reproduce or confirm: not locally reproducible.
- Impact: a customer saw their own data in columns they could not select; no cross-customer exposure through RLS.
- Confidence: suspected for the mechanism, confirmed that the repository's own later fix describes it.
- Suggested fix: none (fixed).
- Live step implied: none.
- Fixed since the pinned commit: yes, before the pinned commit.

### F-DBM-01-S015 record_order_sync is dead code with no state guard, still defined in Production

- Severity: low
- Aspect: Dead code and drift; Order lifecycle and POS
- Where: `supabase/migrations/20260707121300_payments_and_sync.sql:130-159`; signpost `supabase/functions/_shared/supabaseClient.ts:17-21`
- Effective: yes (the function exists and is executable by `service_role`)
- What is wrong: the function overwrites `orders.sync_status`, `lazywait_order_id` and `lazywait_ref` with no transition rule and no row lock, writes a log row, and has been superseded by the Lazywait state machine (`record_lazywait_sync`). The client comment states it has zero call sites and still exists.
- Evidence: `supabaseClient.ts:17-21`: "That RPC still exists in Production but has ZERO call sites anywhere". A search of `supabase/functions`, `src` and `apps` for the name finds only that comment. On the clone: `has_function_privilege('service_role','public.record_order_sync(...)','execute')` is true, `anon` and `authenticated` false.
- How to reproduce or confirm: `grep -rn record_order_sync supabase/functions src apps` (positive control: the signpost comment is found).
- Impact: low. A service-role caller can already write the table directly; the cost is a legacy writer of a superseded status column that could confuse a later maintainer.
- Confidence: confirmed.
- Suggested fix: drop it in a later migration.
- Live step implied: a migration.
- Fixed since the pinned commit: no.

### F-DBM-01-S016 integration_sync_logs and payment_records.raw grow without a retention rule and are readable by accountants

- Severity: low
- Aspect: Privacy and data protection; Observability and operations
- Where: `supabase/migrations/20260707121300_payments_and_sync.sql:22,47-67`
- Effective: yes
- What is wrong: both tables keep free-form jsonb (`request`, `response`, `raw`) and rows are never deleted; `is_staff()` (including accountants) can read all of them.
- Evidence: `supabase/migrations/20261013120000_payment_refund_visibility.sql:272` ("integration_sync_logs is written on every POS sync and is never pruned"); `supabase/migrations/20261001120000_prune_operational_run_history.sql:130,165,192` prunes `cron.job_run_details`, `order_integrity_runs` and `operations_alert_runs` only; `docs/SECURITY_REVIEW.md:265` leaves the retention item unchecked. What the current writers put into those columns I did not audit in this package (the sync worker now passes request metadata, `lazywait-sync/index.ts:596`): unknown.
- How to reproduce or confirm: `grep -n "integration_sync_logs" supabase/migrations/20261001120000_prune_operational_run_history.sql` finds nothing (positive control: the same grep for `order_integrity_runs` finds lines 14, 40 and the delete at 165).
- Impact: low; unbounded growth and an open-ended retention of any personal data a writer logs.
- Confidence: confirmed (no pruning); likely (low impact, content not audited).
- Suggested fix: add a retention sweep, as the OTP and run-history sweeps do.
- Live step implied: a migration and its cron job.
- Fixed since the pinned commit: no. The current tree adds a retention file for `payment_records` ownership (`20261023120000_payment_records_retention_and_limits.sql`, other package), not for these logs.

## Independence disclosures

- A recursive `grep -rln` I ran over the repository root, while checking test coverage, listed one path under the results directory (`results/dynamic/effective-schema.sql`). Only the file name was printed; I did not open it or read its content, and it did not shape any finding.
- I ran `ls` on the results directory with its output discarded and `ls -d` on the coverage and findings subdirectories to confirm they exist. No file was listed or read.
- While comparing the current tree, I read a header in a current-tree migration and a current-tree test that name two audit identifiers from other packages (one DBM-04 finding, one cross-cutting finding). They belong to other packages and I did not search for any identifier of this package.

## What I could not verify

- Everything live: whether Production's `app_settings.payment_updated_by` is set, whether alert-mail dispatch is on, and what the applied `loyalty_audit` actually contained (MIGRATIONS.md row 10 says an earlier, smaller edition).
- Realtime behaviour (no Realtime server in the harness).
- The coupon race (read, not raced) and any concurrent behaviour of the three early `place_order` bodies other than the one I executed.
