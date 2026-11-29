# DBM-27 findings

Package: `supabase/migrations/20260921120000_loyalty_earn_snapshot_path.sql`
(read 1-150, 151-296), `20260922120000_orders_comp_columns_customer_grant.sql`
(1-125) and `20260923120000_branch_variant_availability.sql` (1-260, 261-512,
513-622), each read in full. Execution was done on a clone of
`sma_chain_template` (`audit_dbm_27_1`); every probe ran inside a transaction
that was rolled back, and the clone was dropped afterwards. Scratch scripts were
kept outside the repository.

One high finding (F-DBM-27-001). It shares its root with F-DBM-04-002, which
records the double discount; this finding adds what that one does not: the
order row keeps the unclamped redemption, so cancelling the order credits
points that were never debited, and the balance ends above where it started.

Every sha256 and `md5(prosrc)` that `docs/MIGRATIONS.md` rows 93, 96 and 97 and
`CLAUDE.md` §8 record for these files reproduces on the pinned tree and the
chain (detail in `results/notes/claims/DBM-27.md`). The §5.2 worked orders for
`insert_order_from_snapshot` are in `results/notes/schema-state/DBM-27.md`.

### F-DBM-27-001 A card order whose points were spent elsewhere keeps the unclamped redemption on the order row, so cancelling it credits points that were never debited

- Severity: high
- Aspect: money, concurrency, state machines, truth of comments
- Where: supabase/migrations/20260921120000_loyalty_earn_snapshot_path.sql:129 (`v_redeemed` read from the snapshot), :158 (`v_earned, v_redeemed,` inserted into `orders.loyalty_points_redeemed` before any balance check), :196-197 (`select ... for update; v_redeemed := least(v_redeemed, v_bal_start);`), :206-213 (the row is corrected only `if v_redeemed > 0`), all in `public.insert_order_from_snapshot`; the refund it feeds, supabase/migrations/20260918120000_loyalty_earn_on_settlement.sql, `public.admin_set_order_status` body lines 65 and 107-121 (`v_redeemed := greatest(0, coalesce(v_order.loyalty_points_redeemed, 0));` then `v_balance := v_balance + v_redeemed;`)
- Effective: yes (20260921120000 is the last of six definitions of `insert_order_from_snapshot`; 20260918120000 is the last of three of `admin_set_order_status`; the callers `begin_checkout_session` (20260826110000) and `finalize_checkout_session` (20260712170000) are their last definitions; chain body md5 `0a3dcc0c6c6e`)
- What is wrong: the order is inserted with the snapshot's redemption, then the redemption is clamped to the live balance. When the clamp lands on 0, the `if v_redeemed > 0` branch is skipped, so no `redeem` ledger row is written, no point is debited, and `orders.loyalty_points_redeemed` keeps the snapshot figure. `admin_set_order_status` refunds `orders.loyalty_points_redeemed` on cancellation, without checking the ledger for a matching `redeem` row, so it credits points the order never took. (With a partial clamp the row is corrected to the clamped figure, so only the full-shortfall case mints.) The cancellation code itself says it reverses "only what was ACTUALLY CREDITED" for the earn side, reading the ledger; the redemption side still reads the order row.
- Evidence: on the clone, customer balance 100, `loyalty_enabled`, `min_points_to_redeem = 0`, `online_payment_enabled = true`. `begin_checkout_session(pickup, 2 x 32.00, 100 points)` gave `pending_payment|64.00|10.00|54.00|100`. `begin_session_attempt(<session>, 'moyasar', 'test', 30)` opened an attempt (the multi-session guard passed, balance 100 covers 100). The same customer then called `place_customer_order(..., 100, ..., 'cash')`: `cash|100|10.00|54.00`, balance 0. `finalize_checkout_session(<session>, 'moyasar', 'pay_race_1', 54.00, 'SAR')` created the card order: `online|100|10.00|54.00|paid`, balance still 0. Ledger: `cash|redeem|-100|0`, `cash|earn_pending|54|0`, `online|earn_pending|54|0`, no `redeem` row for the card order. An admin then cancelled the card order: `bal_after_cancel|100`, ledger `online|adjustment|100|100`. Cancelling the cash order too: `bal_after_both_cancel|200`. The customer started with 100 points, received two 10.00 SAR discounts, and ends with 200 points. No suite exercises the clamp branch: `grep -rn "least(v_redeemed\|spent elsewhere" supabase/tests/` returns one line, `moyasar_begin_attempt_test.sql:481` ("Points spent elsewhere also block a REUSE of that open attempt"), which tests the attempt-time guard in `begin_session_attempt`, not the clamp in `insert_order_from_snapshot`; no suite cancels an order whose redemption was clamped.
- How to reproduce or confirm: clone the template; run the sequence above inside a transaction, acting as the customer with `set_config('request.jwt.claim.sub', <id>, true)` or `test.auth_uid`, and as admin with `test.is_admin = true`; read `profiles.loyalty_points` and `loyalty_transactions` after each step. Script kept at the scratchpad path `dbm27/race2.sql` (not in the repository).
- Impact: with card payments and loyalty on, a customer who opens a card checkout, spends the same points on a cash order while the card page is open, and then pays, gets a second discount for no points; if either order is then cancelled (a customer request, a kitchen problem, the cancelled-paid-order refund path), the balance is credited with points that were never taken. Repeated, the balance grows without bound. Reports summing `orders.loyalty_points_redeemed` overstate redemptions against the ledger. Requires `online_payment_enabled`, which the repository's documents say is false today (`docs/PAYMENTS.md:68`, not verified live here), so this is high rather than critical; it becomes reachable the moment card payments are switched on.
- Confidence: confirmed on the local chain. Whether Production holds `online_payment_enabled = true` at the pinned commit is unknown (live state not read in this package).
- Suggested fix: settle the redemption before inserting the order, under the profile lock; when the live balance no longer covers the snapshot, do not silently clamp (route to manual review or refund); write `orders.loyalty_points_redeemed` only from the amount actually debited; and make the cancellation refund read the `redeem` ledger rows for the order, as the earn reversal already does. Points reserved by an open card session also need to be respected by `place_order` (F-DBM-04-002).
- Live step implied: a migration apply (money path, owner approval); possibly an Edge Function change if finalize must refuse; data review of any existing order whose `loyalty_points_redeemed` has no matching `redeem` row.

### F-DBM-27-002 The sweeper-preservation check in 20260923120000 cannot fail when the sweeper is missing, and a comment can satisfy it

- Severity: low
- Aspect: tests, the migration as a file
- Where: supabase/migrations/20260923120000_branch_variant_availability.sql:592-609 (self-verification check 7)
- Effective: no (the block ran once at apply)
- What is wrong: check 7 keeps a token when `position(t in (select p.prosrc ... where p.proname = 'branch_availability_sweep')) = 0`. If the function does not exist, the scalar subquery is NULL, `position` returns NULL, `NULL = 0` is not true, no token is collected, `v_missing` stays NULL and the check passes. It also tests for bare tokens, so a body that kept `variants_reopened` or `rows_pruned` only in a comment would pass. The header at :510-512 says "Every assertion is a value that can be false"; this one cannot be false in the case it names ("Re-emitting a stale body").
- Evidence: on the clone, `select string_agg(t, ', ') from unnest(array['a','b']) t where position(t in (select null::text)) = 0;` returned NULL (empty); `select position('variants_reopened' in '-- variants_reopened mentioned only in a comment') > 0;` returned `t`.
- How to reproduce or confirm: run the two expressions above.
- Impact: small; the function did exist at apply and its stored body hashes to the recorded `0872a5680f2b`. The block is cited as evidence in the ledger (row 97), so its weakness matters for the record, not for the running system. The paired suite's CASE 6 does exercise the sweeper's variant arm.
- Confidence: confirmed.
- Suggested fix: fail when the prosrc lookup returns NULL or more than one row, and assert statement-shaped text with comments stripped, as 20260924120000:1084-1088 does.
- Live step implied: none.

### F-DBM-27-003 20260923120000 says the call-centre exclusion is asserted by the paired SQL suite; the suite has no call-centre case

- Severity: low
- Aspect: tests, truth of comments, authorization
- Where: supabase/migrations/20260923120000_branch_variant_availability.sql:564-566 ("the call-centre exclusion lives inside the body and is asserted by the paired SQL suite"); supabase/tests/branch_variant_availability_test.sql:282-314 (CASE 7)
- Effective: yes (the claim is about the effective `set_variant_snooze`)
- What is wrong: CASE 7 tests a branch operator at their own branch (allowed) and at another branch (`42501`). No case acts as `call_center`, `accountant`, a customer or `anon`. The suite also never inspects `branch_availability_events` or `ops_change_events`, so the audit row and the realtime signal the header calls "load-bearing" (:229-232) have no test that could fail. The code is right today: measured on the clone, `call_center`, `accountant` and `customer` profiles each got `42501 Not authorized to change availability for this branch`, `anon` got `42501 permission denied for function set_variant_snooze`, and the operator's close wrote `closed|30|out_of_stock|note x|branch_staff|manual` to the events table and `availability` to `ops_change_events`.
- Evidence: `grep -n -i "call.cent\|call_center\|is_call_center\|anon\|branch_availability_events\|ops_change" supabase/tests/branch_variant_availability_test.sql` returns only line 284, a comment. The same grep finds `is_call_center` in the migration file's neighbours (for example `supabase/tests/branch_delivery_requests_test.sql`), so the search works.
- How to reproduce or confirm: run the grep; read CASE 7.
- Impact: a later change that let the call centre close tiers, or that dropped the event or signal trigger, would pass CI. The boundary is documented as deliberate (the branch owns what it sells).
- Confidence: confirmed.
- Suggested fix: add call-centre, accountant and anon cases to CASE 7, and assert one event row and one change-feed row per close and reopen.
- Live step implied: none.

### F-DBM-27-004 The header of 20260921120000 names a caller that does not exist, and three documents repeat it

- Severity: low
- Aspect: truth of comments
- Where: supabase/migrations/20260921120000_loyalty_earn_snapshot_path.sql:29-30 ("reachable only from `begin_checkout_session` / `complete_checkout_session`"); copied at supabase/tests/loyalty_earn_snapshot_path_test.sql:18-19, docs/MIGRATIONS.md:754, docs/LOYALTY.md:944
- Effective: yes (comment on the effective definition)
- What is wrong: there is no function `complete_checkout_session`. The callers of `insert_order_from_snapshot` are `begin_checkout_session` (zero-total arm, 20260826110000:130) and `finalize_checkout_session` (paid arm, 20260712170000:352). The second is the one F-DBM-27-001 runs through, and it is the arm that writes `'online', 'paid'` after a captured payment.
- Evidence: `grep -rn "complete_checkout_session" supabase src apps docs` returns only the four comment and document lines above; on the clone `select proname from pg_proc where proname in ('finalize_checkout_session','complete_checkout_session')` returns only `finalize_checkout_session`. The same grep pattern finds `begin_checkout_session` definitions, so it works.
- How to reproduce or confirm: run the grep and the catalog query.
- Impact: someone tracing where card orders are created is pointed at a function that does not exist and may miss `finalize_checkout_session`.
- Confidence: confirmed.
- Suggested fix: name `finalize_checkout_session` in the suite and the two documents (the migration itself is history).
- Live step implied: none.

### F-DBM-27-005 The pending-earn ledger reason is stored with a redaction placeholder in a customer-readable table

- Severity: low
- Aspect: data, correctness
- Where: supabase/migrations/20260921120000_loyalty_earn_snapshot_path.sql:219-220 (`'Pending on order ' || v_order.order_number || ' (credited on delivery)'`); the normalizer `public.loyalty_safe_reason`, supabase/migrations/20260724130000_loyalty_reason_no_order_number.sql:79-99 (the trigger function that calls it was redefined by 20260724190000:39-51; `loyalty_safe_reason` itself was not)
- Effective: yes (both are their last definitions on the chain; the same text is written by `place_order` since 20260918120000)
- What is wrong: `loyalty_safe_reason` gives neutral wording only to `earn` and `redeem` rows that carry an order id; every other type falls through to `regexp_replace(..., '[order]')`. The new `earn_pending` type therefore stores "Pending on order [order] (credited on delivery)". The internal number does not leak, but the row a customer can read through PostgREST (`loyalty_transactions` SELECT own, 20260707120900) carries a redaction artefact, while the promoted `earn` row reads "Points earned from an order".
- Evidence: worked orders on the clone, ledger output `A_pickup|earn_pending|64|500|Pending on order [order] (credited on delivery)` and `D_coupon_loyalty|redeem|-100|400|Points redeemed on an order`.
- How to reproduce or confirm: insert any snapshot-path or `place_order` order that earns points and read `loyalty_transactions.reason`.
- Impact: cosmetic; any client or export that shows the reason shows a placeholder. The 20260724130000 header says the customer app never reads this table.
- Confidence: confirmed.
- Suggested fix: add `earn_pending` (and `expire`) to the neutral wording in `loyalty_safe_reason`.
- Live step implied: a migration apply if fixed.

### F-DBM-27-006 After the sweeper reopens a tier the row still says source manual, and a direct delete is neither audited nor signalled

- Severity: info
- Aspect: data, truth of names
- Where: supabase/migrations/20260923120000_branch_variant_availability.sql:156-161 (`new.source := coalesce(new.source, 'manual')` keeps the old value), :447-455 (sweeper update sets only `is_available`), :224-227 and :248-251 (both triggers are `after insert or update`, not delete)
- Effective: yes (only definitions)
- What is wrong: the sweeper's reopen leaves `branch_variant_availability.source = 'manual'` while the event row correctly says `opened_auto|automatic`. Deleting a row (open to an admin through `bva_admin_write`) reopens the tier with no event and no change-feed signal. Both behaviours are copied from the modifier sibling (its triggers are also insert-or-update only, measured `tgtype 21/23`), and no client deletes rows (`grep -rn "branch_variant_availability" src apps --include=*.ts --include=*.tsx` shows only selects).
- Evidence: on the clone after a lapsed close and a sweep: `row2|t|||manual`, `event2|opened_auto|automatic|`.
- How to reproduce or confirm: close a tier, move `snoozed_until` into the past, run `branch_availability_sweep()`, read the row and the events.
- Impact: none today; a report reading `source` would misattribute automatic reopens.
- Confidence: confirmed.
- Suggested fix: set `source` explicitly in the sweeper update, or document that `source` describes the last close.
- Live step implied: none.

### F-DBM-27-007 A variable named for anon checks authenticated in 20260922120000

- Severity: info
- Aspect: truth of names
- Where: supabase/migrations/20260922120000_orders_comp_columns_customer_grant.sql:66 and 98-108 (`v_anon_leak` collects columns `has_column_privilege('authenticated', ...)` can read)
- Effective: no (the block ran once at apply)
- What is wrong: the variable is named `v_anon_leak` but holds the withheld columns `authenticated` can read; the error message says so correctly. The check itself is sound and its result reproduces on the chain (all eight withheld columns false for `authenticated`).
- Evidence: the quoted lines; on the clone `has_column_privilege('authenticated','public.orders',c,'SELECT')` is false for `order_number`, `customer_id`, `customer_name`, `customer_phone`, `coupon_code`, `address_snapshot`, `idempotency_key`, `sync_last_error`.
- How to reproduce or confirm: read the block.
- Impact: none.
- Confidence: confirmed.
- Suggested fix: none needed; name it `v_withheld_leak` if the pattern is copied.
- Live step implied: none.

## Reconciliation

Reconciled by reading the pinned files and the current tip
(`auditcur3`, `50a2241`) myself. All three package migrations, and the paired
suite `supabase/tests/branch_variant_availability_test.sql`, are byte-identical
in both trees (`cmp` clean). Nothing was refuted. One severity changed:
F-DBM-27-003 is raised from low to medium (second read's F-DBM-27-S002),
because PLAN 3.3 lists "a missing test on a money or access path" as medium
and this one guards the call-centre exclusion on an authorization gate.

| id                                     | made by     | outcome                 | one-line evidence                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| -------------------------------------- | ----------- | ----------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F-DBM-27-001 / F-DBM-27-S001           | both        | confirmed, high (agree) | 20260921120000:129 reads `v_redeemed` from the snapshot, :158 inserts it into the order, :197 clamps it, :206-213 corrects the row only `if v_redeemed > 0`; 20260918120000:665 (`v_redeemed := greatest(0, coalesce(v_order.loyalty_points_redeemed, 0))`) and :707-708 refund the order column. Both describe the same effect; the first adds the card-plus-cash route through `finalize_checkout_session`, the second a direct call with the balance zeroed. Fixed since the pinned commit: yes, partly (see below).                |
| F-DBM-27-002 / F-DBM-27-S006 (check 7) | both        | confirmed, low (agree)  | 20260923120000:592-609: `position(t in (select p.prosrc ...))` is NULL when the function is missing, so no token is collected; `rows_pruned` also sits in assignments at :485 and :497, `c_retention` in the declaration at :384, so deleting the prune block still passes. S006 also lists checks 1, 6 and file 1's check d; those are latent weaknesses, none a present defect. Fixed: no (unchanged file).                                                                                                                          |
| F-DBM-27-003 / F-DBM-27-S002           | both        | upgraded, low to medium | The migration says the call-centre exclusion is "asserted by the paired SQL suite" (:564-566); `grep -n -i "call.cent\|call_center\|anon\|branch_availability_events\|ops_change"` on the suite returns only the comment at :284 (the same pattern finds `is_call_center` in `branch_delivery_requests_test.sql`). Both gates in the code are correct today (`is_admin() or is_branch_operator(...)`, :277 and :337). Fixed: no (suite identical at the tip).                                                                          |
| F-DBM-27-004 / F-DBM-27-S007(a)        | both        | confirmed, low (agree)  | File 1 :30 names `complete_checkout_session`; the only hits are that line, the suite header :19, `docs/MIGRATIONS.md` and `docs/LOYALTY.md`; the tip's docs still say it (`docs/LOYALTY.md:991`, `docs/MIGRATIONS.md:797`). The real caller is `finalize_checkout_session` (20260712170000). Fixed: no.                                                                                                                                                                                                                                |
| F-DBM-27-005                           | first only  | confirmed, low          | `loyalty_safe_reason` (20260724130000:79-99) gives neutral text only to `earn` and `redeem`; the trigger at 20260724190000:50 passes every type through it, so `earn_pending` text from 20260921120000:219-220 falls to `regexp_replace(... '[order]')`. Customers can read their rows (policy `loyalty_tx_select_own_or_staff`, 20260707120900:50). No later migration redefines the function. Fixed: no.                                                                                                                             |
| F-DBM-27-006                           | first only  | confirmed, info         | 20260923120000:156-161 keeps `source` through a reopen (`coalesce(new.source, 'manual')`), the sweeper update at :447-455 sets only `is_available`, and both event triggers are `after insert or update` (:224-227, :248-251). Fixed: no.                                                                                                                                                                                                                                                                                              |
| F-DBM-27-007 / F-DBM-27-S007(c)        | both        | confirmed, info (agree) | 20260922120000:66 `v_anon_leak` holds the `authenticated` leak list; the second read grades it with the other comment defects as low, the first as info. The effect is none. Info kept.                                                                                                                                                                                                                                                                                                                                                |
| F-DBM-27-S003                          | second only | confirmed, low          | `set_variant_snooze` upserts (:312-319) and `clear_variant_snooze` updates (:348-352, `where is_available = false`) with no check that the row is an untimed admin closure; the sweeper only skips `snoozed_until is null` (:447-455; 20260822090000:195 states the untimed rule). Both writers stamp `source = 'manual'`. Fixed: no.                                                                                                                                                                                                  |
| F-DBM-27-S004                          | second only | confirmed, low          | `set_variant_snooze` trims the note (:276) and never tests its length; `branch_availability_events.reason_note` has `length(reason_note) <= 500` (20260820110000:89); the product RPC raises 22023 first (20260820110500:69-70). The tip's file has no `length(v_note)`. Fixed: no.                                                                                                                                                                                                                                                    |
| F-DBM-27-S005                          | second only | confirmed, low          | :99 `grant select on public.branch_variant_availability to anon, authenticated` (table-wide) with policy `using (true)` (:104-107), against the comment "carries nothing sensitive" (:101-103), while the table holds `reason_code` and `source`. Same shape as the sibling tables. Fixed: no.                                                                                                                                                                                                                                         |
| F-DBM-27-S007 (b), (d), (e)            | second only | confirmed, low          | (b) 20260922120000:14-15 says comp_order_totals "added" the columns; `add column` is at 20260826090000:126,128 and comp_order_totals only references them; (d) 20260923120000 redefines the sweeper but sets no `comment on function`, so the stored text is still 20260822090000:194-195; (e) `loyalty_awarded_at` is still stamped at creation (file 1 :143, :159), and the app only lists it in `orderSelect.ts:110`, never consumes it. (e) is naming only; one test (`loyalty_pickup_only_test.sql:195`) does read it. Fixed: no. |

Fixed-since details for the high finding. The tip's last definition of
`insert_order_from_snapshot` is `20261019120000_loyalty_points_reservation.sql:905`.
It settles the redemption first under the profile lock (:944-962), keeps the
snapshot figure apart as `v_snap_redeemed` (:931), writes the debited figure
to the order row, and drops the follow-up update (:1060-1061 comment). A
charged order is still never refused, so a shortfall remains a recorded
discount without points (:964-968), but the cancellation mint is gone because
the order column now equals the debit. Whether that migration is applied in
Production, and whether `online_payment_enabled` is true there, I could not
verify; nothing live was read.

What the disagreements say. The two readers agreed on the one high finding,
its mechanism and its effect, found independently and by execution, so it
stands as F-DBM-27-001 (the second read's F-DBM-27-S001 is the same defect).
The disagreement was in the quiet part of the package: the self-verification
and test claims in 20260923120000. Each reader found a different slice of
that, and each slice was real, so the other read's findings do stand: the
second read's F-DBM-27-S003, F-DBM-27-S004 and F-DBM-27-S005 and the
(b), (d), (e) parts of F-DBM-27-S007 are real findings the first read lacked,
and the first read's F-DBM-27-005 and F-DBM-27-006 are real findings the
second lacked. All of them stand under their own ids. The one real
disagreement on severity (F-DBM-27-003 against F-DBM-27-S002) was a matter of
grading a test gap and is settled at medium by PLAN 3.3. The package's code is
sound apart from the clamp; its weakness is that its self-checks and its
paired suite claim more than they assert.
