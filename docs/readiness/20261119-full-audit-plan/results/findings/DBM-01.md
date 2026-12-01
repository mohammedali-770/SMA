# DBM-01 findings

Package: the first fourteen migrations, `20260707120000` to `20260707121300`.
Read in full, line 1 to the last, from the pinned working copy. Executed on two
local databases: `audit_dbm_01_1` (a clone of `sma_chain_template`, the whole
chain, for effective state) and `audit_dbm_01_2` (the CI `bootstrap.sql` plus
these fourteen files only, applied one at a time, to run each superseded
`place_order` as it was). Both were dropped afterwards.

No critical or high findings.

Money-path worked orders for the three `place_order` definitions and
`validate_coupon` are recorded in `results/notes/schema-state/DBM-01.md`
("Worked orders"). All matched the hand arithmetic.

### F-DBM-01-001 confirm_order_payment's "failed" payment record is rolled back by the RAISE that follows it

- Severity: low
- Aspect: correctness, failure, money, truth of comments
- Where: supabase/migrations/20260707121300_payments_and_sync.sql:103-107 (`public.confirm_order_payment`); the same two statements persist in the effective definition, supabase/migrations/20261003120000_moyasar_only_payments.sql (section 7, `create or replace function public.confirm_order_payment` at line 2170)
- Effective: yes (the effective body, read from the local chain clone with `pg_get_functiondef`, still inserts the `'failed'` row and then raises)
- What is wrong: on an amount mismatch the function inserts a `payment_records` row with `status = 'failed'` and then raises. The raise aborts the statement and the transaction, so the row never persists. The comment block (lines 69-73, "the amount must match the server-trusted order total") and the insert itself imply an audit record of the mismatch that cannot exist.
- Evidence: lines 104-107: `if p_amount is distinct from v_order.total then` / `insert into public.payment_records (... 'failed', coalesce(p_amount, 0), p_raw);` / `raise exception 'Payment amount % does not match order total %'`. Local run on the chain clone: `select count(*) from payment_records` = 0; `confirm_order_payment(<order total 10.00>, 'moyasar', 'ref-x', 9.00, null)` raised `Payment amount 9.00 does not match order total 10.00`; count afterwards = 0. The suite `supabase/tests/moyasar_only_payments_test.sql:262-269` asserts only the error text, not a persisted row.
- How to reproduce or confirm: clone `sma_chain_template`, insert a branch and an order with total 10, call `confirm_order_payment` with amount 9 in its own statement, then count `payment_records`.
- Impact: a captured payment whose amount disagrees with the order leaves no `payment_records` trace from this function. The Moyasar caller (`supabase/functions/_shared/moyasarVerify.ts:472-492`) stamps its own attempt row first and writes an `integration_sync_logs` row `confirm_failed`, so the event is not invisible today, but finance reconciliation from `payment_records` alone will not see it, and the in-function audit row is dead code.
- Confidence: confirmed (executed locally).
- Suggested fix: either drop the dead insert, or record the mismatch without aborting (return an error result, or write it from the caller as `moyasarVerify.ts` already effectively does).
- Live step implied: a migration apply if the function is changed.

### F-DBM-01-002 confirm_order_payment's upsert does not check that an existing provider_ref row belongs to the order being confirmed

- Severity: low
- Aspect: money, correctness, authorization (service-role caller trust)
- Where: supabase/migrations/20260707121300_payments_and_sync.sql:96-101 and 110-113 (`public.confirm_order_payment`); unchanged in the effective definition (20261003120000_moyasar_only_payments.sql:2170 onward)
- Effective: yes
- What is wrong: idempotency is keyed on `(provider, provider_ref)` only. (a) If that ref is already `paid` for order A, a call for order B returns B unchanged with no error (line 96-101). (b) If the ref exists in a non-paid state for order A, a call for order B with B's total takes the `on conflict ... do update set status = 'paid', amount = excluded.amount` branch: A's record is flipped to `paid` at B's amount, `order_id` stays A, and order B is marked paid with no record of its own.
- Evidence: local run on the chain clone: payment record (order a1, ref `ref-y`, `initiated`, 10.00); `confirm_order_payment(a2, 'moyasar', 'ref-y', 20.00)` returned `payment_status = paid` for a2; afterwards the only `ref-y` row reads `rec_order a1 | paid | 20.00`, order a1 `pending`, order a2 `paid`.
- How to reproduce or confirm: as above, on any clone of the template.
- Impact: today the only caller, `moyasarVerify.ts:455-470`, stamps the ref onto its own attempt row before calling and refuses when the ref already sits on another row (`stamp.kind === 'other'`), so the bad path needs a caller bug. The guarantee is a convention in the Edge Function, not a property of the RPC (§3.2 "ask what an action writes").
- Confidence: confirmed (executed locally); reachability through the current caller is unlikely, per `moyasarVerify.ts`.
- Suggested fix: in the RPC, refuse when an existing `(provider, provider_ref)` row has a different `order_id`, in both the early return and the upsert.
- Live step implied: a migration apply if changed.

### F-DBM-01-003 Coupon usage limit could be exceeded by concurrent orders in these place_order versions

- Severity: low
- Aspect: money, concurrency
- Where: supabase/migrations/20260707120400_coupons.sql:84-87 (`validate_coupon` reads `usage_count` without a lock); supabase/migrations/20260707120700_place_order.sql:120-126 and 188-192; 20260707120800_loyalty.sql:136-142 and 231-235; 20260707120900_loyalty_audit.sql:178-184 and 270-274 (`public.place_order`)
- Effective: no (place_order redefined 17 more times; the race is the subject of 20260708160000_sec_coupon_usage_race.sql; validate_coupon redefined by 20260920120000)
- What is wrong: the limit check (`c.usage_count >= c.usage_limit`) runs in `validate_coupon` with no row lock, and the increment (`set usage_count = usage_count + 1`) runs later, unconditionally. Two orders committed concurrently on the last remaining use both pass the check, and both increment.
- Evidence: the quoted lines; no `for update` on `public.coupons` in any of the four definitions (grep of the four files for `for update` finds only `profiles ... for update` at 20260707120900_loyalty_audit.sql:115 and :325, so the term is a known positive).
- How to reproduce or confirm: two psql sessions on `audit_dbm_01_2` with only these files applied; not run, because the defect is superseded.
- Impact: a limited coupon used more times than configured. Per docs/MIGRATIONS.md rows 8-9, no live history row matches 20260707120700 or 20260707120800, so those two bodies may never have run in Production; the 20260707120900 body has an earlier live edition (row 10) whose content is not in the tree.
- Confidence: likely (read; not executed concurrently).
- Suggested fix: none needed here; the later migration addresses it (to be confirmed by the package that owns 20260708160000).
- Live step implied: none.

### F-DBM-01-004 Loyalty redemption in 20260707120800 read the balance without a lock (double spend)

- Severity: low
- Aspect: money, concurrency
- Where: supabase/migrations/20260707120800_loyalty.sql:72 and 160-164, 238-241 (`public.place_order`, 7 arguments)
- Effective: no (replaced the next migration, 20260707120900_loyalty_audit.sql:115, which adds `for update`)
- What is wrong: `select * into v_profile from public.profiles where id = v_customer;` has no lock, the cap uses that stale balance, and the write is `greatest(0, loyalty_points - v_loyalty_redeemed + v_points_earned)`. Two concurrent orders can each redeem the whole balance; the `greatest(0, …)` floor then hides the overspend instead of failing.
- Evidence: quoted lines; the next file's own comment names the defect (20260707120900_loyalty_audit.sql:112-114).
- How to reproduce or confirm: two concurrent sessions on a database with files up to 20260707120800 only.
- Impact: points spent twice. docs/MIGRATIONS.md row 9 records no live row for this file, so it likely never ran in Production.
- Confidence: likely.
- Suggested fix: none (superseded).
- Live step implied: none.

### F-DBM-01-005 Points were earned at order creation, before payment and regardless of later cancellation

- Severity: low
- Aspect: money, state machines
- Where: supabase/migrations/20260707120800_loyalty.sql:177-180, 238-242; supabase/migrations/20260707120900_loyalty_audit.sql:214-216, 280-296 (`public.place_order`)
- Effective: no (CLAUDE.md §8 records `20260918120000` and `20260921120000` moving earning to settlement on both creation paths; the local chain's effective `place_order` is the 20260924120000 body)
- What is wrong: `v_points_earned := floor(v_total * v_per_riyal)` is credited to `profiles.loyalty_points` and written as a spendable `'earn'` ledger row inside order creation, while `payment_status` is still `'pending'`. Nothing in these files reverses it on cancellation.
- Evidence: quoted lines; worked order W1 in the schema-state note shows `earn 65` written at creation for an unpaid pickup order.
- How to reproduce or confirm: run `orders3.sql` from the worked-order procedure in the schema-state note.
- Impact: unpaid or cancelled orders minted spendable points while these bodies were live. This is the audit finding 1.1 already recorded; it is listed here because these files are where it began.
- Confidence: confirmed (executed locally against the 20260707120900 body).
- Suggested fix: none here (closed later).
- Live step implied: none.

### F-DBM-01-006 These place_order versions did not enforce modifier-group rules and re-read the catalog in a second pass

- Severity: low
- Aspect: correctness, inputs, money
- Where: supabase/migrations/20260707120700_place_order.sql:101-114, 157-185; 20260707120800_loyalty.sql:117-130, 200-228; 20260707120900_loyalty_audit.sql:159-172, 240-268
- Effective: no (group rules are now enforced by `assert_order_item_modifier_contract`, 20260810132000_order_modifier_contract.sql; the effective `place_order` records pass-1 decisions and "Pass 2 writes from this and resolves nothing of its own", read from the local chain clone)
- What is wrong: `modifier_groups.min_select`, `max_select` and `is_required` (20260707120200_catalog.sql:58-60) are never consulted, so a client can skip a required group, exceed `max_select`, or repeat one modifier. Pass 2 re-selects the product and each modifier without checking `found`, so a catalog change between the passes (read committed) makes the stored lines disagree with the stored subtotal.
- Evidence: the quoted lines; `position('max_select' in prosrc)` is false for all three bodies here and true for `assert_order_item_modifier_contract` in the chain clone (known positive).
- How to reproduce or confirm: on `audit_dbm_01_2`, mark the group required and place an order without its modifier.
- Impact: orders accepted that the kitchen menu does not allow; a rare subtotal/line mismatch.
- Confidence: confirmed for the missing group checks (read and searched); likely for the pass-2 race (not executed).
- Suggested fix: none (superseded).
- Live step implied: none.

### F-DBM-01-007 Order-number year was taken from the session time zone (UTC), not Riyadh

- Severity: low
- Aspect: time
- Where: supabase/migrations/20260707120500_orders.sql:73-84 (`public.set_order_number`)
- Effective: no (redefined by 20261006120000_rls_initplan_live_board_order_year.sql; the effective body uses `to_char(now() at time zone 'Asia/Riyadh', 'YYYY')`)
- What is wrong: `to_char(now(), 'YYYY')` follows the session `TimeZone`, which is UTC on Supabase, so an order placed between 00:00 and 03:00 Riyadh on 1 January is numbered with the previous year.
- Evidence: line 80 quoted; effective body read with `pg_get_functiondef('public.set_order_number()')` on the chain clone.
- How to reproduce or confirm: `set timezone = 'UTC'` and insert an order at 2026-12-31 22:00 UTC on a database with only this file.
- Impact: cosmetic numbering error at year boundaries; no year boundary has passed while it was live (2026-07 to 2026-10).
- Confidence: confirmed by reading.
- Suggested fix: none (fixed).
- Live step implied: none.

### F-DBM-01-008 record_order_sync is an unused service-role RPC that can still overwrite an order's legacy sync state

- Severity: low
- Aspect: dead code, state machines
- Where: supabase/migrations/20260707121300_payments_and_sync.sql:130-159 (`public.record_order_sync`)
- Effective: yes (no later migration redefines or drops it; it exists in the chain clone with `service_role=X` only)
- What is wrong: the function sets `orders.sync_status` to any value and appends a log row, outside the `lazywait_sync_state` machine that later migrations built. It has no call site: `grep -rn record_order_sync` over `supabase/functions`, `src` and `apps` finds only the comment at `supabase/functions/_shared/supabaseClient.ts:16-20` ("That RPC still exists in Production but has ZERO call sites anywhere"), while the same grep finds the migration itself (known positive).
- Evidence: as above.
- How to reproduce or confirm: the grep above; `select oid::regprocedure from pg_proc where proname = 'record_order_sync'` on the chain clone.
- Impact: none today; an extra privileged write path that a future caller could use by mistake.
- Confidence: confirmed.
- Suggested fix: drop it in a migration.
- Live step implied: a migration apply.

### F-DBM-01-009 orders_admin_update is a policy with no grant behind it

- Severity: info
- Aspect: dead code, authorization
- Where: supabase/migrations/20260707120500_orders.sql:108 (`grant update (status) on public.orders to authenticated`) and 117-123 (policy `orders_admin_update`)
- Effective: yes for the policy; no for the grant (revoked at 20260724200000_order_read_contracts.sql:57, `revoke update (status) on public.orders from authenticated;`)
- What is wrong: in the chain clone `information_schema.column_privileges` shows only SELECT on `orders` for `authenticated`, yet `pg_policies` still lists `orders_admin_update` (UPDATE, `is_admin()`). The policy cannot take effect; the header comment at lines 3-7 ("admin: update order status") no longer describes how status changes.
- Evidence: the two catalog reads quoted.
- How to reproduce or confirm: the same two queries.
- Impact: none; misleading to a reader of `pg_policies`.
- Confidence: confirmed.
- Suggested fix: drop the policy when next touching `orders` RLS.
- Live step implied: a migration apply.

### F-DBM-01-010 Payment and sync audit tables have no retention rule, and payment records cascade-delete with their order

- Severity: info
- Aspect: data, retention
- Where: supabase/migrations/20260707121300_payments_and_sync.sql:15 (`order_id ... references public.orders(id) on delete cascade`), :22 (`raw jsonb`), :47-57 (`integration_sync_logs` with `request`/`response` jsonb); supabase/migrations/20260707120900_loyalty_audit.sql:23 (`profile_id ... on delete cascade`)
- Effective: yes (FKs read from `pg_constraint` on the chain clone: `payment_records_order_id_fkey ... ON DELETE CASCADE`, `loyalty_transactions_profile_id_fkey ... ON DELETE CASCADE`)
- What is wrong: no migration deletes from `integration_sync_logs` (grep for `delete ... integration_sync_logs` finds nothing; the same pattern finds `delete from public.otp_challenges` at 20260715120000_account_deletion.sql:278, a known positive), so free-form request/response payloads are kept forever. Deleting an order would silently delete its payment trail. No code path deletes orders today (grep for `delete from public.orders` and `from('orders').delete` finds none; `authenticated` lacks DELETE on `orders`).
- Evidence: as above.
- How to reproduce or confirm: the catalog query and greps above.
- Impact: retention and PDPL questions depend on what writers put in `request`/`response` and `raw`, which is outside this package (unknown here); the cascade is a latent audit-trail loss reachable only by a manual service-role delete.
- Confidence: confirmed for the schema; suspected for PII content.
- Suggested fix: decide a retention period for the log tables; prefer `on delete restrict` for financial records.
- Live step implied: owner decision; a migration apply.

### F-DBM-01-011 validate_coupon disclosed type and value of inactive, unstarted and expired codes

- Severity: low
- Aspect: data, authorization
- Where: supabase/migrations/20260707120400_coupons.sql:72-90 (`public.validate_coupon`)
- Effective: no (redefined by 20260920120000_promo_disclosure_hardening.sql; the effective body reports switched-off and not-yet-started codes as "Coupon not found")
- What is wrong: each refusal after the lookup returns `c.code, c.type, c.value` and a message that confirms the code exists ("Coupon is inactive", "is not active yet", "has expired"), contradicting the file header (lines 2-4, "codes are NOT client-readable").
- Evidence: the quoted lines.
- How to reproduce or confirm: call it on `audit_dbm_01_2` with an inactive code.
- Impact: an authenticated customer could confirm an unlaunched promotion and its value.
- Confidence: confirmed by reading.
- Suggested fix: none (fixed).
- Live step implied: none.

### F-DBM-01-012 validate_coupon is an unthrottled existence oracle for coupon codes

- Severity: low
- Aspect: authorization, inputs
- Where: supabase/migrations/20260707120400_coupons.sql:46-107 (`public.validate_coupon`, granted to `authenticated` at :107)
- Effective: yes for the absence of throttling (the effective 20260920120000 body still answers each call, and still returns a different message, "Coupon usage limit reached", for an exhausted code that exists; read from the chain clone)
- What is wrong: any signed-in customer can call the function as often as they like; nothing in the function counts or limits attempts, and the answers distinguish an existing code from a missing one. Codes are 3-32 upper-case characters (`20260707120400_coupons.sql:10`), so short dictionary codes such as brand-plus-number are guessable.
- Evidence: the function bodies; grep of the effective body for `rate|limit|attempt` finds only the `usage_limit` check.
- How to reproduce or confirm: loop `validate_coupon` over a word list as an `authenticated` session on the chain clone.
- Impact: discovery of codes meant for a targeted audience. Bounded by each coupon's `usage_limit`. Whether an API-gateway or Edge-level rate limit applies to `/rest/v1/rpc/validate_coupon` is unknown here.
- Confidence: likely (function-level fact confirmed; platform-level throttling unknown).
- Suggested fix: count failed lookups per caller, or make refusals indistinguishable.
- Live step implied: a migration apply; owner decision on whether codes are secret.

### F-DBM-01-013 The live adjust_loyalty_points body may not be the repository's, and no later migration redefines it

- Severity: low
- Aspect: schema drift, money
- Where: supabase/migrations/20260707120900_loyalty_audit.sql:306-342 (`public.adjust_loyalty_points(uuid, integer, text)`); docs/MIGRATIONS.md:1663 (ledger row 10)
- Effective: unknown
- What is wrong: ledger row 10 says the live `loyalty_audit` row "is an earlier, smaller edition" and that the file's later edits "reached production through subsequently matched migrations". That holds for `place_order`, but not for `adjust_loyalty_points`: a grep of all 162 migrations for `create or replace function public.adjust_loyalty_points(` finds only 20260707120800 and 20260707120900. If the earlier edition lacked the `for update` lock (line 325) or the clamp-aware ledger delta (lines 334-336), Production records the requested delta instead of the applied one when an adjustment clamps at zero.
- Evidence: docs/MIGRATIONS.md:1663 quoted; the grep above.
- How to reproduce or confirm: Phase 7 (read-only): compare `md5(prosrc)` of live `adjust_loyalty_points(uuid,integer,text)` with the body of 20260707120900 lines 315-339.
- Impact: admin point-adjustment ledger rows may misstate the delta on clamped adjustments.
- Confidence: suspected; settled by the live comparison.
- Suggested fix: if they differ, re-issue the function in a new migration.
- Live step implied: a read-only live comparison; possibly a migration apply.

### F-DBM-01-014 Integration secrets are stored as plain jsonb in a table rather than in Vault

- Severity: info
- Aspect: data, secrets
- Where: supabase/migrations/20260707121000_integration_settings.sql:24 (`secret_config jsonb not null default '{}'::jsonb`)
- Effective: yes (`integration_settings` is RLS-on with zero policies and no client grants on the chain clone; `supabase/functions/_shared/secrets.ts:26` reads `secret_config` with the service client)
- What is wrong: provider secrets sit in an ordinary column readable by `service_role`, `postgres`, backups and anyone with SQL access, while other secrets in this project use Vault (for example the alert-dispatch scheduler secrets described in CLAUDE.md §8). The client boundary itself is sound: anon and authenticated have no table privileges, and the two RPCs project `has_secret` only.
- Evidence: as above.
- How to reproduce or confirm: `select has_table_privilege('authenticated','public.integration_settings','SELECT')` returns false on the chain clone.
- Impact: wider exposure of payment, SMS and POS credentials to database-level access than Vault would give.
- Confidence: confirmed for storage; the operational risk is a design choice.
- Suggested fix: move secret values to Vault and keep references in the table.
- Live step implied: migration apply, secret rotation, function deploys; each an owner action.

## Not verified

- Whether Supabase Realtime drops columns that `authenticated` cannot select from `postgres_changes` payloads on `orders` (20260707121100_realtime_orders.sql). The local harness has no `supabase_realtime` publication. Unknown.
- Concurrency findings F-DBM-01-003 and F-DBM-01-004 were read, not raced.
- Which edition of each file ran in Production (docs/MIGRATIONS.md rows 8-10 are claims; Phase 7).
- The second read required for the DBM family (PLAN.md Phase 4) is not part of this session.

## Reconciliation

Reconciled against the pinned tree (`fe53628`) and the current tree `auditcur3` (`50a2241`). Every finding made by only one reader was re-checked in the code (quoted below), and the DB-dependent ones on a fresh clone of `sma_chain_template` (`audit_dbm_01_r1`, dropped afterwards; the template is built from the current tree, so the clone shows the state at `50a2241`). Findings both readers made were checked for severity and effect. No finding was refuted, so no "Refuted at reconciliation" line was added above. No critical or high finding exists in this package. Two severities change: second-read S002 medium to low, and first-read 010 info to low (reasons in the table).

Pairs: 001=S003, 002=S004, 003=S013, 005=S002, 008=S015, 010=S016, 012=S006, 014=S009 part (b).

| id            | made by                       | outcome                                        | evidence                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| ------------- | ----------------------------- | ---------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F-DBM-01-001  | both (S003)                   | confirmed                                      | 20260707121300:104-107 inserts the `'failed'` row then `raise exception`; same two statements at 20261003120000:2207-2208 in both trees. Severity low in both, same effect. Still present at the tip.                                                                                                                                                                                                                                                                                                                                                                                                            |
| F-DBM-01-S003 | both (001)                    | confirmed                                      | As 001. Differences are only the effective-body line numbers (2204-2208 vs 2170). Severity agrees.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| F-DBM-01-002  | both (S004)                   | confirmed                                      | Early return keyed on `(provider, provider_ref)` only (:96-101), upsert `on conflict (provider, provider_ref) ... do update set status = 'paid', amount = excluded.amount` (:110-113; 20261003120000:2213) never touches `order_id`. Low in both; both rate it latent because the only caller stamps the ref first. Present at the tip.                                                                                                                                                                                                                                                                          |
| F-DBM-01-S004 | both (002)                    | confirmed                                      | As 002. Severity and effect agree.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                               |
| F-DBM-01-003  | both (S013)                   | confirmed                                      | 20260707120700:188-192 `set usage_count = usage_count + 1 where code = ...` with no limit predicate; validate_coupon's unlocked read at 20260707120400:84. Fixed by 20260708160000:258-260 (`and (usage_limit is null or usage_count < usage_limit)`). Not effective; low in both.                                                                                                                                                                                                                                                                                                                               |
| F-DBM-01-S013 | both (003)                    | confirmed                                      | As 003. Severity agrees.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| F-DBM-01-004  | first only                    | confirmed                                      | 20260707120800:72 `select * into v_profile from public.profiles where id = v_customer;` no lock; cap at :160-164; write `greatest(0, ... - v_loyalty_redeemed + v_points_earned)` at :238-241. The next file adds `for update` (20260707120900:115, with the comment at :112-114). `grep -n "for update"` over both files finds :115 and :325 only (known positive). Not effective, low.                                                                                                                                                                                                                         |
| F-DBM-01-005  | both (S002)                   | confirmed                                      | 20260707120800:177-180 and 20260707120900:214-216 `v_points_earned := floor(v_total * v_per_riyal)::int` credited at creation. Effective body now defers earning: the chain clone's `place_order` contains `earn_pending` and both fix files exist (20260918120000, 20260921120000, 12 `earn_pending` mentions each). Severity disagreement settled below.                                                                                                                                                                                                                                                       |
| F-DBM-01-S002 | both (005)                    | downgraded (medium to low)                     | Effect identical to 005. Rubric 3.3: medium is for a defect that is reachable; this one is `Effective: no` (second read's own field), fixed before the pin, never ran as written per MIGRATIONS rows 8-9, and the pinned tree carries a paired suite for the fix. The same behaviour did run in later `place_order` bodies, but the record shows five owner-test accounts, not customers. Low, as the first read had it.                                                                                                                                                                                         |
| F-DBM-01-006  | first only                    | confirmed                                      | `grep -n "max_select\|min_select\|is_required"` over 20260707120700, 120800 and 120900 finds nothing; the same words are in 20260707120200_catalog.sql:58-60 (known positive). Pass 2 in 120900 :255-260 selects `m.* into v_modifier` and inserts `v_modifier.id` with no `if not found`, unlike pass 1 (:163-168, which raises). The group contract is enforced later by `assert_order_item_modifier_contract` (20260810132000). Not effective, low.                                                                                                                                                           |
| F-DBM-01-007  | first only                    | confirmed                                      | 20260707120500:80 `'SM-' \|\| to_char(now(), 'YYYY')`, no time-zone clause. Fixed in the pinned tree by 20261006120000:323 (`to_char(now() at time zone 'Asia/Riyadh', 'YYYY')`); the clone's function contains `Asia/Riyadh`. Not effective, low. Second read's S005 is a different defect in the same function.                                                                                                                                                                                                                                                                                                |
| F-DBM-01-008  | both (S015)                   | confirmed                                      | 20260707121300:130-159 plain update of `sync_status`, `lazywait_order_id`, `lazywait_ref`; grants at :158-159 service_role only; no later migration touches the name (`grep -ln record_order_sync` over the current migrations lists only this file) and the clone still holds it (count 1); the signpost at supabaseClient.ts:17-20 says zero call sites. Low in both. Present at the tip.                                                                                                                                                                                                                      |
| F-DBM-01-S015 | both (008)                    | confirmed                                      | As 008. Severity agrees.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| F-DBM-01-009  | first only                    | confirmed                                      | 20260707120500:108 grants `update (status)`, :119-123 creates `orders_admin_update`; 20260724200000:57 revokes the grant. Clone at the current tree: `pg_policies` lists `orders_admin_update                                                                                                                                                                                                                                                                                                                                                                                                                    | UPDATE | is_admin()`and`column_privileges`shows 0 UPDATE rows for`authenticated`. Present at the tip, info. |
| F-DBM-01-010  | both (S016)                   | upgraded (info to low)                         | Both find no pruning of `integration_sync_logs` or `payment_records.raw`. The first read adds the cascade, confirmed on the clone: `payment_records_order_id_fkey ... ON DELETE CASCADE` and `loyalty_transactions_profile_id_fkey ... ON DELETE CASCADE`. The second adds that `is_staff()` can read both tables (policies at 20260707121300:42-44 and :65-67) and that docs/SECURITY_REVIEW.md leaves retention unchecked. A latent audit-trail loss plus unbounded free-form jsonb is a defect with small impact, not an observation needing no action, so low (the second read's level). Present at the tip. |
| F-DBM-01-S016 | both (010)                    | confirmed                                      | As 010 (low).                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| F-DBM-01-011  | first only                    | confirmed                                      | 20260707120400:72-90 each refusal returns `c.code, c.type, c.value` with messages "Coupon is inactive", "is not active yet", "has expired"; header lines 2-4 say codes are not exposed. The clone's effective body returns `null::coupon_type, null::numeric` and "Coupon not found" for switched-off and not-yet-started codes (20260920120000). Not effective, low.                                                                                                                                                                                                                                            |
| F-DBM-01-012  | both (S006)                   | confirmed                                      | Effective body on the clone still answers "Coupon has expired", "Coupon usage limit reached" and "Order is below the coupon minimum" for existing codes and "Coupon not found" for unknown ones; nothing throttles. Low in both, same effect. Present at the tip.                                                                                                                                                                                                                                                                                                                                                |
| F-DBM-01-S006 | both (012)                    | confirmed                                      | As 012. Severity agrees.                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| F-DBM-01-013  | first only                    | confirmed (suspected, settled only by Phase 7) | `adjust_loyalty_points` is defined in 20260707120800 and 20260707120900 only; `grep -ln adjust_loyalty_points` over both trees' migrations lists just those two (positive control: both are found), and the clone holds one overload whose body has `for update` and the applied-delta ledger row (the repository body). docs/MIGRATIONS.md:1663 (row 10) says the live row is an earlier, smaller edition containing `adjust_loyalty_points` with the 42501 guard. Whether the live body has the lock and clamp-aware delta is unknown here. Low. Present at the tip.                                           |
| F-DBM-01-014  | both (S009 part b)            | confirmed                                      | 20260707121000:24 `secret_config jsonb not null default '{}'`; `_shared/secrets.ts:23-26` reads it through the service client. The first read rates the plaintext storage info (a design choice; the client boundary is sound), the second folds it into S009 at low. Kept at info for this part alone; the rest of S009 is rated below. Present at the tip.                                                                                                                                                                                                                                                     |
| F-DBM-01-S001 | second only                   | confirmed                                      | `grep -rl "adjust_loyalty_points\|upsert_integration_settings\|list_integration_settings\|record_order_sync"` over `supabase/tests`, and over `src`, `apps`, `supabase/functions` test files, finds no SQL suite and no server-gate test in either tree (`src/lib/integrationsUpsertStale.test.ts` at the tip tests the form only); positive control, `confirm_order_payment` finds three suites. `.github/sql-ci/harness.sql:54-61` stubs `jwt_has_aal2()`; the file is identical in both trees. Medium per 3.3 (a missing test on a money and access path). Not fixed at the tip.                              |
| F-DBM-01-S005 | second only                   | confirmed                                      | `lpad('1000000',6,'0')` returns `100000` and `lpad('1234567',6,'0')` returns `123456` on the clone; `orders.order_number` is `unique` (20260707120500:14); 20261006120000:324 keeps `lpad(nextval(...)::text, 6, '0')`. Fixed after the pin: 20261023120000:376 `lpad(v_seq, greatest(6, length(v_seq)), '0')`, whose own header at :82-90 describes this defect. Low stands: the volume is far from a million sequence values.                                                                                                                                                                                  |
| F-DBM-01-S007 | second only                   | confirmed                                      | 20260707120600:34-40 `grant select on public.app_settings to anon, authenticated` with `using (true)`. Clone: `has_column_privilege('anon', ..., 'payment_updated_by', 'select')` and `admin_push_enabled` both true. Low. Present at the tip.                                                                                                                                                                                                                                                                                                                                                                   |
| F-DBM-01-S008 | second only                   | confirmed                                      | 20260707120100:82 `grant update (full_name, phone_number, email)`; 20260806120000:210 revokes only `phone_number`. Clone: `has_column_privilege('authenticated', 'public.profiles', 'email', 'update')` true, `phone_number` false. `operations_alerts_dispatch_recipients()` (20260903120000:599-612) returns `p.email` for `role = 'admin'`. Impact is narrower than written: the address a mail goes to is the one an admin (or `is_admin()`) typed, so it is an unverified-address risk rather than a customer-reachable one. Low kept. Present at the tip.                                                  |
| F-DBM-01-S009 | second only (part b with 014) | confirmed                                      | (a) the clone has one trigger on `integration_settings`, `set_integration_settings_updated_at`; 20261007120000:117-118 says "nothing on integration_settings". (c) `20260710170000:20,50,55` default `p_public_config` to `'{}'` and write `public_config = excluded.public_config`. (b) as 014. Low. Present at the tip.                                                                                                                                                                                                                                                                                        |
| F-DBM-01-S010 | second only                   | confirmed (likely)                             | 20260707120300:40-45 `addresses_staff_read ... using (public.is_staff())`, present on the clone. The only `from('addresses')` readers are `listMine()` in `src/lib/api.ts:1071` and `apps/mobile/src/services/api.ts:644`, and the console calls it only inside `if (user.role === 'customer')` (AppContext.tsx:515-519). Absence of a staff reader is a search result, not proof. Low. Present at the tip.                                                                                                                                                                                                      |
| F-DBM-01-S011 | second only                   | confirmed                                      | In a rolled-back transaction on the clone, re-running 20260707120100_profiles.sql changed `is_admin()` to no longer mention `jwt_has_aal2` (true to false) and made `phone_number` writable by `authenticated` (false to true); after the rollback `is_admin()` mentions it again. Guarded only by process (CLAUDE.md section 8). Low. Present at the tip.                                                                                                                                                                                                                                                       |
| F-DBM-01-S012 | second only                   | confirmed                                      | 20260707120200:119-121 grants without any `revoke`; the clone's `pg_default_acl` supplies the rest. Closed by 20260919120000:195-205 and 20260929120000:85-89, both in the pinned tree; the clone now shows anon holding SELECT only on the five catalog tables checked. Not effective, low.                                                                                                                                                                                                                                                                                                                     |
| F-DBM-01-S014 | second only                   | confirmed (mechanism unverified)               | 20260707121100:16-18 adds `public.orders` to `supabase_realtime`; 20260724200000:405-422 drops it, and its comment says customers could receive full order rows. Realtime itself was not run by either read or by this one, so only the repository's own statement of the cause is confirmed. Info, fixed before the pin.                                                                                                                                                                                                                                                                                        |

**What the disagreements say.**

Counts: both 8 pairs (16 ids), first only 6 (004, 006, 007, 009, 011, 013), second only 8 (S001, S005, S007, S008, S010, S011, S012, S014; S009 shares part (b) with 014), refuted 0. The two reads agree on every money-path defect of substance in the superseded `place_order` bodies and on the two live `confirm_order_payment` flaws. They split by lens, not by accuracy: the first read found the defects in how the early functions behave (no modifier-group checks, UTC year, missing lock, validate_coupon's original disclosure, the unreplaced `adjust_loyalty_points`), the second found the grants, tests and operational properties around them (no test on the admin RPCs and a harness that hides AAL1, the six-digit `lpad` wrap, anonymous read of every `app_settings` column, an unverified `profiles.email` feeding alert mail, replay of an early file undoing later hardening, the staff-wide addresses policy). All eight second-only items stand under their `F-DBM-01-S` ids, and the six first-only ones stand under their own. The one real severity disagreement, S002, comes from rating a fixed, superseded defect by its historical effect. The package's live-relevant items are S001 (medium, a missing test and a harness that cannot see AAL1), 001/002 (confirm_order_payment, low), 010/S016, S007, S008, S009, S010 and 013 (needs the Phase 7 live comparison); everything else is superseded or fixed.
