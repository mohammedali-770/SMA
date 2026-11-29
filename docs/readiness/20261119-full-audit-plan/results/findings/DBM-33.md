# Findings: DBM-33

Package files: `supabase/migrations/20261004120000_drop_tap_payment_rpcs.sql`
(159 lines), `supabase/migrations/20261005120000_server_input_bounds.sql` (747
lines) and `supabase/migrations/20261006120000_rls_initplan_live_board_order_year.sql`
(565 lines). Migration versions in prose are written `YYYYMMDD_HHMMSS` to keep
digit runs short.

No critical or high findings.

Executed on a clone of `sma_chain_template` (`audit_dbm_33_1`, dropped
afterwards): the name, control-character and bidi rules; `handle_new_user`
through real `auth.users` inserts; the per-customer lock with two concurrent
sessions; three worked orders through `place_customer_order`; the split-line
probe in F-DBM-33-001; and the bidi address probe in F-DBM-33-002.

Checked and found sound (not findings):

- **Drop of the Tap RPCs (20261004_120000).** No later migration recreates
  either function. `git grep -n "tap_begin_" -- supabase/functions apps src scripts`
  returns nothing, and the same tree search finds `begin_payment_attempt` in
  `supabase/functions/README.md:77`, so the search can find a positive. The
  precondition reads cardinality before it reads the body, strips comments
  before the guard search, and uses `like '%tap\_begin\_%'` with the default
  backslash escape, so the underscores are literal.
- **`handle_new_user`.** Diffed against `supabase/migrations/20260827100000_comp_members_by_phone.sql`:
  only the name expression and the `char_length(new.email) <= 254` case
  changed; the comp claim is intact. Inserting `auth.users` rows whose metadata
  name holds 79 letters + VT + U+202E + U+001C, or U+2029 + text, or 200 Arabic
  letters, produced profiles of 79, 4 and 80 characters with no control
  character. The new trigger did not refuse any of them.
- **Profile trigger as the customer.** `profile_name_normalized` and
  `profile_name_has_control_chars` are executable by `authenticated` (ACL
  `{authenticated=X, service_role=X, root=X}` on the template). A customer
  update of `full_name` to `'Ali' || chr(8238)` gave `23514`. The
  customer's column UPDATE grant on `profiles` is `email,full_name` only, so
  `phone_verified`, which the wrapper's phone rule reads, cannot be self-set.
  `app_settings` UPDATE is RLS `is_admin()` (policy `app_settings_admin_update`),
  so a customer cannot raise their own limits.
- **The lock.** In two real sessions, with `order_limit_per_hour = 1`, session A
  called the wrapper and slept 3 s before committing. Session B, started 0.5 s
  later, waited and then raised `You have placed 1 orders in the last hour`.
  One order row resulted. The harness's own CASE 11 could not run, because
  dblink failed peer authentication
  (`results/dynamic/sql-ci-run.log:417`). This manual run stands in for it.
- **The live-board predicate (20261006_120000).** Diffed against
  `supabase/migrations/20260824130000_place_order_variants.sql`: only the WHERE clause changed.
  Old: `p_limit is null OR id in recent(greatest(1,p_limit)) OR status not in
(delivered, cancelled)`. New: `id in (recent(greatest(1,p_limit)) UNION
(p_limit is null OR status not in (...)))`. The two are equal for null,
  zero, negative and positive `p_limit`. A null `status` is excluded by both.
- **The order-number year.** `to_char(now() at time zone 'Asia/Riyadh','YYYY')`
  gives the Riyadh calendar year. The year-probe block runs the stored body
  with `now()` and `nextval` substituted, and compares real outputs against
  expected strings, so it can fail.
- **Fingerprints recomputed.** The file sha256 values `c95d950a7a1c`,
  `1879deaee3bf` and `489d7529bcb2` match `docs/MIGRATIONS.md:1772,1767,1769`.
  The `statements` md5 values `590d76f18f64` and `a1951fa2ccf2` equal the md5
  of each file without its final newline. The 20261006_120000 pre-image
  normalized md5s `cb8e6faf08df` and `1af36649b714` were recomputed by loading
  the old bodies in a rolled-back transaction. The post-image values
  `fd76228fd546`, `d0cf9b9758b9`, `7f2f3803b60e` and `ed203eebfde6` match the
  template. The money-path pair `12b6816d256c` / `22e2d4293545` matches the
  template.

**Money path (§5.2).** `place_customer_order` is the only money-path definition
in this package. It computes nothing itself and passes every argument through
to `place_order`. Worked orders through the effective wrapper (20261012_120000,
same guard and pass-through), with product price 10.00, VAT 15 % inclusive,
`points_per_riyal` 1, `discount_per_point` 0.10, `min_points_to_redeem` 100,
`loyalty_pickup_only` true, branch delivery fee 15.00:

- A, pickup, 3 × 10. Subtotal 30.00. VAT = 30 − 30/1.15 = 3.913, so 3.91. Total
  30.00. Earn floor(30) = 30. Observed: `30.00 / vat 3.91 / total 30.00 / earn 30`.
- B, delivery, 5 × 10 inside an active zone. 50 + 15 = 65.00. VAT = 65 −
  56.5217 = 8.478, so 8.48. Earn 0, because delivery is excluded by
  pickup-only. Observed: `50.00 fee 15.00 vat 8.48 total 65.00 earn 0`.
- C, pickup, 6 × 10, 10 % coupon, 100 of 200 points redeemed. Discount 6.00.
  Pre-loyalty 54.00. Redeem min(100, 200, floor(54/0.1) = 540) = 100, which is
  ≥ 100, so 10.00 off. Total 44.00. VAT = 44 − 38.2609 = 5.739, so 5.74. Earn
  base 60 − round(16 × 60/60) = 44, least(44, 44) = 44, so 44. Observed:
  `disc 6.00 loy 10.00 vat 5.74 total 44.00 earn 44`.
- D, the same cart for an active comp member. The coupon and the redemption
  are skipped, total 0.00, VAT 0.00, earn 0, `comp_discount_amount` 60.00,
  `payment_status` paid. Observed exactly that.

### F-DBM-33-001 The 50-per-line cap is bypassed by splitting one item across many lines

- Severity: medium
- Aspect: inputs; money and time (loyalty accrual); correctness (control weaker than documented)
- Where: `supabase/migrations/20261005120000_server_input_bounds.sql:448-458` (`public.place_customer_order`), header `:9-16`, `:43-47`; effective copy `supabase/migrations/20261012120000_cancelled_orders_guard.sql` (same guard, read from the template's stored body)
- Effective: yes. The 20261005_120000 definition is superseded by 20261012_120000, but the stored effective body carries the identical guard: `where coalesce((e.value ->> 'quantity')::int, 0) > 50`.
- What is wrong: the guard refuses one line above 50. Nothing bounds the number of lines, and nothing bounds the total quantity of one product across lines. The effective `place_order` checks only `jsonb_array_length(p_items) = 0` and `v_qty <= 0` per line. It does not merge duplicate product lines; the app merges them, the server does not. The header presents the guard as the fix for S04#1 ("A cash order of 1,000,000 units of one item passed every check ... and wrote a 27,000,000-point earn_pending row. place_customer_order now refuses a line above 50"). The same order is still accepted when it is sent as 20,000 lines of 50.
- Evidence: on a template clone, a phone-verified customer called `place_customer_order` with 200 lines of `{"product_id": <10.00 product>, "quantity": 50}`. Output: `split-lines result: OK 5d527a3a-…`, `order lines=200, units=10000, total=100000.00, points_earned=100000`, `ledger rows: earn_pending:100000`. The paired suite (`supabase/tests/server_input_bounds_test.sql`) has no multi-line case: `grep -n -iE "generate_series|lines of|many lines|total quantity|jsonb_array_length"` finds nothing. The same grep shape finds `jsonb_array_length` in the effective `place_order` body, so the search can match.
- How to reproduce or confirm: clone `sma_chain_template`. Take the fixture and helper block of `supabase/tests/server_input_bounds_test.sql:28-110`, then call `pg_temp.try_order(<customer>, <branch>, (select jsonb_agg(jsonb_build_object('product_id', <prod>, 'quantity', 50)) from generate_series(1,200)))`, and read `orders`, `order_items` and `loyalty_transactions` for that customer.
- Impact: any signed-in, phone-verified customer can place a cash order of arbitrary size, bounded only by request-body size. The open and hourly limits cap them at 5 open orders and 10 an hour. The order reaches the POS sync queue as a real kitchen ticket. It also writes an `earn_pending` row worth the full total, which becomes spendable points if staff mark the order delivered. The online path's own cap (`supabase/migrations/20261003120000_moyasar_only_payments.sql:272`, in `begin_session_attempt`) has the same per-line shape. That path is frozen under CLAUDE.md §6 and outside this package.
- Confidence: confirmed (executed locally). The Production request-body limit, which bounds the practical maximum, is unknown.
- Suggested fix: in the wrapper, also bound the line count and the summed quantity per product, or aggregate quantity by product and variant before applying the 50 cap. Add a multi-line case to the paired suite.
- Live step implied: a new migration, applied on its own named owner approval (§5). The app would need copy only if a new refusal message is added.

### F-DBM-33-002 Address label and landmark accept the newline and bidi characters refused in names, and both reach the POS ticket

- Severity: low
- Aspect: inputs; data (text sent to the POS)
- Where: `supabase/migrations/20261005120000_server_input_bounds.sql:274-305` (`public.enforce_address_bounds`), `:326-338` (`public.address_description_is_usable`); consumer `supabase/functions/_shared/lazywait.ts:592` (`for (const raw of [addr.label, addr.national_short_address, addr.description])`)
- Effective: yes (both functions have no later redefinition)
- What is wrong: S04#2's reason for the name rule is that bidi override and newline characters in text sent to the POS "can reverse how a ticket prints" (`:124-126`). The same file bounds `addresses.label` by length only, and the landmark by trimmed length only. The POS formatter joins label, short address and description into the delivery-address line. So the vector closed for `customer_name` stays open for the delivery address.
- Evidence: on a template clone, as the customer, `insert into public.addresses (customer_id, label, description, latitude, longitude) values (…, 'Home'||chr(10)||chr(8238)||'emoH', 'near the'||chr(10)||chr(8238)||' mosque gate', 24.7, 46.7)` returned `OK`. A `full_name` update to `'Ali'||chr(8238)` in the same session returned `23514`. The `addresses` constraints and triggers, listed from the template, contain no character check on `label` or `description`.
- How to reproduce or confirm: the probe above, using `pg_temp.as_customer` from `supabase/tests/server_input_bounds_test.sql:62-79`.
- Impact: a customer can make their own delivery ticket print reversed or broken text. No other customer's data is involved. The ticket could mislead a driver or a cashier on that one order.
- Confidence: confirmed for the database. That the POS renders the address line with bidi effects is likely; it was not observed.
- Suggested fix: apply `profile_name_has_control_chars`, or a sibling that permits newlines where they are wanted, to `label` and `description` in the address triggers, or strip such characters in the POS formatter.
- Live step implied: a migration apply, or a `lazywait-sync` deploy, each a §5 action.

### F-DBM-33-003 The header says the online path has no line cap; 20261003_120000 has one

- Severity: low
- Aspect: truth of comments and names
- Where: `supabase/migrations/20261005120000_server_input_bounds.sql:63-69`
- Effective: yes (the comment is in the applied file and is what a reader of it sees)
- What is wrong: lines 63-67 read "the line cap does not cover online orders ... Before online payment is enabled, the payment change must refuse such a snapshot before any charge is created". `supabase/migrations/20261003120000_moyasar_only_payments.sql:66-67,272` makes `begin_session_attempt` refuse a snapshot line above 50 with `23514 'order_items_quantity_max'`. `supabase/functions/README.md:77` records this as "the 50-per-line cap on `begin_session_attempt`". `git log` shows the 20261005_120000 file landing in #445 and the cap landing in #446, after it. So the comment was true when written and is stale now. Line 69, "Online payment is disabled today", is a dated claim. Whether it still holds in Production was not read (live state is out of scope).
- Evidence: the quoted lines. `grep -n "quantity" supabase/migrations/20261003120000_moyasar_only_payments.sql` returns `:272 ... where coalesce((e.value ->> 'quantity')::int, 0) > 50) then raise exception 'order_items_quantity_max ...`.
- How to reproduce or confirm: read both files. `git log --format='%h %s' -- <both files>`.
- Impact: a reader planning payment work could add a second, duplicate cap, or believe the online path is uncapped.
- Confidence: confirmed
- Suggested fix: none in the applied file. Record the correction in `docs/MIGRATIONS.md` §57.
- Live step implied: none

### F-DBM-33-004 The money-path check in 20261005_120000 hashes place_order without first counting overloads

- Severity: info
- Aspect: tests (verification that can pass when it should fail)
- Where: `supabase/migrations/20261005120000_server_input_bounds.sql:731-743` (verify block, unit at `:563`)
- Effective: no (a one-shot apply-time check; it has already passed)
- What is wrong: 6.9 runs `select md5(pg_get_functiondef(p.oid)) into v_txt ... where p.proname = 'place_order'` with no cardinality check. The sibling files do check: `supabase/migrations/20261004120000_drop_tap_payment_rpcs.sql:135-139` and `supabase/migrations/20261006120000_rls_initplan_live_board_order_year.sql:172-176`. If a second `place_order` overload existed, `select into` would take an arbitrary row and could pass on the old one. CLAUDE.md §8 records the same trap ("CARDINALITY MUST BE CHECKED BEFORE A BODY IS READ").
- Evidence: the quoted lines. On the template there is one `place_order` overload, so no false pass happened here.
- How to reproduce or confirm: in a rolled-back transaction on a clone, create a second `place_order` overload and run the 6.9 block.
- Impact: none today. It weakens the file's claim to prove the money path unchanged.
- Confidence: confirmed (by reading)
- Suggested fix: count overloads first in future verification blocks, as the sibling files do.
- Live step implied: none

### F-DBM-33-005 The name rule lets zero-width and other invisible format characters through, and whitespace folding depends on locale

- Severity: info
- Aspect: inputs
- Where: `supabase/migrations/20261005120000_server_input_bounds.sql:131-138` (`public.profile_name_normalized`), `:157-166` (`public.profile_name_has_control_chars`), `:174-212` (`public.enforce_profile_text_bounds`)
- Effective: yes (only definitions)
- What is wrong: the refused set is C0/C1 controls, DEL and twelve bidi formatting characters. U+200B (zero-width space), U+2060 (word joiner) and U+FEFF are accepted, so a name can be visually empty or can embed invisible separators. The file deliberately allows U+200C and U+200D for Arabic and Persian; that choice is sound. `\s` in the normaliser is `[[:space:]]`, which is locale-dependent. On the template (C.UTF-8), U+2028 and U+00A0 were folded to a space. The Production locale was not read.
- Evidence: on the template, `profile_name_has_control_chars('a'||chr(8203)||'b')` = f, and the same for `chr(65279)`. `profile_name_normalized('a'||chr(8232)||'b')` = `a b`, and the same for `chr(160)`.
- How to reproduce or confirm: the same calls on a clone. On Production, `show lc_ctype` (catalog read only).
- Impact: cosmetic. A blank-looking name on a ticket, or two names that look the same and differ.
- Confidence: confirmed locally. Production locale behaviour is unknown.
- Suggested fix: decide whether to add U+200B, U+2060 and U+FEFF to the refused set; the decision belongs to the owner.
- Live step implied: a migration apply if changed

### F-DBM-33-006 Definer functions pin search_path to public without pg_temp last

- Severity: info
- Aspect: authorization (definer hygiene)
- Where: `supabase/migrations/20261005120000_server_input_bounds.sql:235` (`public.handle_new_user`), `:437` (`public.place_customer_order`); `supabase/migrations/20261006120000_rls_initplan_live_board_order_year.sql:245` (`public.admin_list_orders_with_items`)
- Effective: yes. `handle_new_user` and `admin_list_orders_with_items` are the effective definitions. The effective `place_customer_order` (`supabase/migrations/20261012120000_cancelled_orders_guard.sql:359`) carries the same `set search_path = public`.
- What is wrong: `set search_path = public` leaves `pg_temp` implicitly searched first for relation names. PostgreSQL's guidance for SECURITY DEFINER is to list `pg_temp` last. The new invoker helpers in the same file do write `public, pg_temp`. Each of these bodies carries its predecessor's setting unchanged.
- Evidence: the quoted lines. 20261006_120000's own check asserts `proconfig = array['search_path=public']` at `:392`.
- How to reproduce or confirm: read `proconfig` on a clone.
- Impact: not exploitable through PostgREST, which gives a caller no SQL session in which to create a temporary table. It only matters to a session with arbitrary SQL, which already has more direct powers.
- Confidence: confirmed (by reading). Exploitability: suspected none.
- Suggested fix: when these functions are next redefined, write `set search_path = public, pg_temp`.
- Live step implied: none now

## Reconciliation

Reconciler's check of the two reads of DBM-33. Each finding below was
re-checked against the pinned tree and the current tree (`auditcur3`, 50a2241).
All three package files are byte-identical in both trees (`diff -q` empty), so
every "Effective" and "Fixed since" statement below is about later files, not
these. I re-ran the probes on a fresh clone of `sma_chain_template`
(`audit_dbm_33_r1`, dropped afterwards). One note on that clone: its
`set_order_number` already carries the `20261023` body, so the template was
built from a chain newer than the pinned tree (the pinned tree ends at
`20261018`). That does not change any result below, because the guard text I
probed is identical in `20261012` and `20261024`.

No finding was refuted. One severity was changed (S003, low to info). No
critical or high finding exists in either read, and I found none.

| id                                           | made by | outcome                       | one-line evidence                                                                                                                                                                                                                                                                                                                   |
| -------------------------------------------- | ------- | ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F-DBM-33-001 and F-DBM-33-S001 (same defect) | both    | confirmed, severity agrees    | Both medium, same effect. Own run: one line of 51 gave `23514 order_items_quantity_max`; 120 lines of 50 gave `OK`, `120 / 6000 / 60000.00` lines, units, total, and ledger `earn_pending 60000`. Guard `20261005*:450-452` carries into `20261024*:514`; no line-count test (`grep jsonb_array_length` in `20261024*` finds none). |
| F-DBM-33-002                                 | first   | confirmed                     | Own run as a customer: an address insert with `chr(10)`, `chr(8238)` in label and description returned `OK`; the same `full_name` update returned `23514`. `lazywait.ts:592` joins label, short address and description with only `.trim()`; `lazywait.ts` is identical to current at that point. Present at the current tip.       |
| F-DBM-33-003                                 | first   | confirmed                     | `20261005*:63-69` says the line cap does not cover online orders; `20261003*:272` has `where coalesce((e.value ->> 'quantity')::int, 0) > 50) then raise exception 'order_items_quantity_max…` in `begin_session_attempt`. Comment-only; present in the current file.                                                               |
| F-DBM-33-004                                 | first   | confirmed                     | `20261005*:731-743` hashes `place_order` with no prior count; the sibling checks at `20261004*:133-139` and `20261006*:170-176` count first. One overload exists, so no false pass. Info stands.                                                                                                                                    |
| F-DBM-33-005 and F-DBM-33-S006 (same defect) | both    | confirmed, severity agrees    | Both info. Own run: `profile_name_has_control_chars` is false for U+200B and U+FEFF; U+2028 folds to a space in `profile_name_normalized` on C.UTF-8. Second read adds the `handle_new_user` class copy (`:243` vs `:164`) and U+00AD, U+202F, U+2060; the described effect agrees.                                                 |
| F-DBM-33-006                                 | first   | confirmed                     | Own read of `proconfig` on the clone: `{search_path=public}` for `handle_new_user`, `place_customer_order`, `admin_list_orders_with_items` and `set_order_number`. Info, not exploitable through PostgREST.                                                                                                                         |
| F-DBM-33-S002                                | second  | confirmed                     | `20261006*:322-324` `lpad(nextval(...)::text, 6, '0')`; own query `lpad(1000000::text,6,'0')` and `lpad(100000::text,6,'0')` both give `100000`; `orders.order_number text not null unique` (`20260707*_orders.sql:14`). Fixed since the pinned commit: yes, `20261023*:364-376` uses `greatest(6, length(v_seq))`; not in pinned.  |
| F-DBM-33-S003                                | second  | downgraded (low to info)      | Suite `rls_initplan_live_board_order_year_test.sql:177-184` pins the `20261017` text and says so in its own comment (`:173-176`); the migration's own check at `20261006*:377-381` does cover "untouched". The suite is only meant to run on the full chain, so the cost is a misleading failure on a partial chain.                |
| F-DBM-33-S004                                | second  | confirmed (as code behaviour) | `20261005*:487-491` counts `received/preparing/ready/out_for_delivery` within 24 h and refuses with "…orders in progress…" (`:496`); the comment at `:419-422` itself says status moves only when staff act. Same query at `20261024*:582-583`. Real-world impact stays "likely" (staff behaviour unread); the limit is tunable.    |
| F-DBM-33-S005                                | second  | confirmed                     | Own run, 50,001 orders, 61 open: plan is `Seq Scan on orders o (actual rows=50001)` hash-joined to the id set, and `Seq Scan on orders s … Rows Removed by Filter: 49940`; 13 ms. Header (`:30-58`) describes only the old shape as growing with history, so this is a wording and early-warning note. Info.                        |

**Counts.** Found by both: 2 defects (001 / S001, 005 / S006). First only: 4
(002, 003, 004, 006). Second only: 4 (S002, S003, S004, S005). Refuted: 0.
Downgraded: 1 (S003).

**Second-read findings the first lacked.** All four stand under their S ids:
F-DBM-33-S002 (order-number `lpad` truncation, fixed since the pinned commit by
`20261023`), F-DBM-33-S003 (suite pins a later migration's policy text, now
info), F-DBM-33-S004 (open-order limit counts console-unmoved orders) and
F-DBM-33-S005 (live-board plan still scans the table). They are real and
non-overlapping with the first read's findings.

**What the disagreements say.** The two readers agreed on the one finding that
matters (the per-line cap is bypassed by splitting lines) and on the same
character-class weakness, each reproducing it with an executed probe, so the
medium rating is well supported. They split on scope: the first reader looked
hardest at what the new rules fail to refuse (address text, stale comments,
definer hygiene), and the second at what the rewrites cost over time (sequence
width, plan shape, test coupling, a limit that depends on staff behaviour). No
reader's claim failed on re-check, so the package is read reliably, but each
read alone would have missed four low or info items. Neither read found a
money-path fault: the worked orders and the money-path hashes held on both sides.
Not verified by me: the Production request-body limit (it bounds 001 / S001),
the Production locale (005 / S006), whether the POS renders bidi effects from
the address line (002), and staff behaviour behind S004.
