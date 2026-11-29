# DBM-33 second read: findings

Package DBM-33 holds three migrations: `20261004*_drop_tap_payment_rpcs.sql`, `20261005*_server_input_bounds.sql` and `20261006*_rls_initplan_live_board_order_year.sql`. Version prefixes are shortened to eight digits in this file.

Method. Every line of all three files was read from disk in order. Beyond reading, a local chain was built from the bootstrap and the pinned tree up to `20261003*`, the three files were applied on a clone (and applied a second time, which is a no-op for all three), and their paired suites were run on further clones. The money-path hashes at that point were recomputed (`place_order` 12b6816d256c, `compute_order_snapshot` 22e2d4293545) and match the values the three files assert. All four function-body fingerprints in `20261006*` (prosrc 7f2f3803b60e and ed203eebfde6, pre-image normalised cb8e6faf08dd and 1af36649b714) were recomputed from the files and match. The recorded sha256 prefixes in `docs/MIGRATIONS.md` ledger rows 111, 113 and 116 match the files (1879deaee3bf, 489d7529bcb2, c95d950a7a1c).

Not verified. Suite case 11 of `server_input_bounds_test.sql` (two concurrent backends through dblink) could not run here because dblink's peer authentication fails for this cluster's OS user; the advisory-lock serialisation was therefore reviewed by reading only. Whether `payment-initiate` was deployed before `20261004*` was applied is live state and was not checked. Production locale (affects the `\s` folding in S006) was not read.

Independence note. While searching the source tree I ran one grep that reached into the `results/` directory and printed two lines belonging to other packages (a mobile-app package and a UI package), plus an earlier directory listing of `results/`. Nothing from the first reader of DBM-33 was seen. The one overlap, a stale comment in `quantityLimit.ts`, I had already noted from the source file itself; it belongs to another package and is not recorded here.

No critical or high finding.

### F-DBM-33-S001 The per-line quantity cap of 50 is bypassed by sending many lines; nothing bounds line count, units per order or order total

- Severity: medium
- Aspect: correctness, inputs, money, abuse
- Where: `supabase/migrations/20261005*_server_input_bounds.sql:448-458` (`public.place_customer_order`); the same guard is carried into the effective definitions at `supabase/migrations/20261012*_cancelled_orders_guard.sql:386` and `supabase/migrations/20261024*_cash_order_input_match_expired_session_lookup.sql:514`
- Effective: yes (the effective definition at the pinned commit is the one in `20261012*`, which keeps the same per-line test and adds no line-count or total cap)
- What is wrong: The header sets out the problem as "A cash order of 1,000,000 units of one item passed every check" and fixes it by refusing any single line above 50. The test is per array element. `place_order` loops over every element with no cap on the array length and no cap on total units or total value (`supabase/migrations/20260924*_place_order_variant_availability.sql:181` checks only that the array is non-empty), and it does not merge repeated products. A phone-verified customer can therefore send the same product in thousands of lines of 50 and obtain the order the change was meant to stop.
- Evidence: `20261005*:450-452` `if jsonb_typeof(p_items) = 'array' and exists ( select 1 from jsonb_array_elements(p_items) as e(value) where coalesce((e.value ->> 'quantity')::int, 0) > 50) then`. `20260924*:181` `if p_items is null or jsonb_typeof(p_items) <> 'array' or jsonb_array_length(p_items) = 0 then` is the only array check. Local run on a clone of the full chain, as a signed-in customer with a verified phone and one active product priced 10: quantity 51 in one line returned `23514 order_items_quantity_max: at most 50 of one item per order line.`; the same call with 2000 lines of quantity 50 returned `OK <order id> total=1000000.00`, and `select sum(quantity), count(*) from public.order_items` gave 100000 and 2000, in 1.5 s total.
- How to reproduce or confirm: On a clone of `sma_chain_template`, insert one branch, category and active product with the session in replica mode, insert an `auth.users` row with a confirmed phone, impersonate it with `set local role authenticated` and the harness `test.auth_uid` setting, and call `public.place_customer_order(branch, 'pickup', items, null, null, null, 0, gen_random_uuid(), 'cash')` with `items = jsonb_agg(jsonb_build_object('product_id', prod, 'quantity', 50))` over `generate_series(1, 2000)`. Roll back.
- Impact: Any phone-verified customer, from the app's own key and session, can create a cash order with an arbitrary number of units and an arbitrary total, up to 10 per hour and 5 open. The order reaches the POS sync queue as a kitchen ticket with that many lines, writes a very large `earn_pending` loyalty row (credited only on delivery) and distorts totals and reports. This is the abuse S04#1 describes, still open through a different input shape. The request size accepted by the API gateway is not known and would put an upper bound on the line count; that was not checked.
- Confidence: confirmed (executed locally against the effective code path)
- Suggested fix: Bound the shape of the cart, not only each element: a maximum number of lines, a maximum of summed units per order, and optionally a maximum order total, all read in the same wrapper and tested with a many-line case. Document the numbers with the owner decision already recorded for the 50.
- Live step implied: A new migration redefining `place_customer_order`, applied by version on owner approval; no deploy.
- Fixed since the pinned commit: no. The current tree (default branch as of 2026-11-24) carries the same per-line guard at `supabase/migrations/20261024*_cash_order_input_match_expired_session_lookup.sql:514` and no line-count cap in `place_order` (`supabase/migrations/20261019*_loyalty_points_reservation.sql:294` still checks only non-empty).

### F-DBM-33-S002 set_order_number carries an lpad that truncates once the sequence passes 999999, which would collide order numbers

- Severity: low
- Aspect: correctness, data
- Where: `supabase/migrations/20261006*_rls_initplan_live_board_order_year.sql:322-324` (`public.set_order_number`, derived from the 20260709 definition)
- Effective: yes at the pinned commit; superseded in the current tree
- What is wrong: The expression `lpad(nextval('public.order_number_seq')::text, 6, '0')` pads short values but, for a value of seven digits or more, `lpad` cuts the string to six characters from the right side. The sequence is global and never resets, so after 999999 orders the numbers repeat the first six digits (1000000 becomes `100000`) and collide with an existing number. `orders.order_number` has a unique index, so the insert fails and no order can be placed. The file's header says "the sequence is global, so numbers were and stay unique", which is true only below one million.
- Evidence: `20261006*:322-324` `'SM-' || to_char(now() at time zone 'Asia/Riyadh', 'YYYY') || '-' || lpad(nextval('public.order_number_seq')::text, 6, '0');`. Query on a local clone: `select lpad(1000000::text,6,'0'), lpad(100000::text,6,'0')` returns `100000|100000`. Unique index seen in the local catalog: `orders_order_number_key` on `order_number`. The year part also changes per year while the sequence does not, so a collision needs the same six digits in the same Riyadh year.
- How to reproduce or confirm: Run the `select lpad(...)` above; to see the whole path, set the sequence near 999999 on a clone and insert two orders.
- Impact: None today (the live volume is in the hundreds). Becomes a hard stop for ordering at the millionth order, with a confusing unique-violation error.
- Confidence: confirmed for the arithmetic; the trigger path is by reading
- Suggested fix: Pad to at least six digits without truncating (width from the length of the value), as the later definition does.
- Live step implied: none for this file; the fix is already a migration.
- Fixed since the pinned commit: yes. `supabase/migrations/20261023*_payment_records_retention_and_limits.sql:364-376` redefines `set_order_number` with `lpad(v_seq, greatest(6, length(v_seq)), '0')` and keeps the Riyadh year.

### F-DBM-33-S003 The paired suite for the order-year and policy migration pins a policy text that a later migration changes, so it fails at its own point in the chain

- Severity: low
- Aspect: tests, truth of comments
- Where: `supabase/tests/rls_initplan_live_board_order_year_test.sql:171-184` (CASE 1), against `supabase/migrations/20261006*_rls_initplan_live_board_order_year.sql:69-71` and `:374-381`
- Effective: yes
- What is wrong: The migration states that it leaves `checkout_sessions_select_own` untouched and asserts the unchanged text in its own block. The suite case that was meant to guard the same claim now pins the post-image of a later file (`20261017*_advisor_fixes`), with a comment saying so. Run on a chain that ends at the three DBM-33 files, CASE 1 fails with `checkout_sessions_select_own reads ((customer_id = auth.uid()) OR is_staff())`. On the full chain it passes. The suite therefore only works as the last migration in the chain and no longer shows that `20261006*` itself left the policy alone; that duty rests on the migration's own check at apply time.
- Evidence: Test lines 177-184: `if v is distinct from '((customer_id = ( SELECT auth.uid() AS uid)) OR ( SELECT is_staff() AS is_staff))' then raise exception 'CASE 1 FAILED: checkout_sessions_select_own reads %'`. Local run on a clone with the chain applied through `20261006*` plus harness and seed: CASE 1 error as quoted, CASE 2 to CASE 5 pass.
- How to reproduce or confirm: Build a chain from bootstrap through the migrations up to and including the `20261006*` file, apply the harness and the seed, and run the suite with `ON_ERROR_STOP=0`.
- Impact: Low. CI replays the full chain, so the suite is green. A reader bisecting the chain, or a future reordering, meets a failure that points at the wrong cause, and the 'untouched' property of this migration is not covered by any suite.
- Confidence: confirmed
- Suggested fix: Assert in the suite only what this migration owns (the three policies) and move the `checkout_sessions_select_own` pin to the suite of the file that changed it.
- Live step implied: none (test change only).
- Fixed since the pinned commit: no. The suite in the current tree is identical to the pinned one (diff empty).

### F-DBM-33-S004 The open-order limit counts orders staff have not advanced in the console, so a repeat customer can be locked out for up to 24 hours with a message that is not true

- Severity: low
- Aspect: correctness, product behaviour, failure
- Where: `supabase/migrations/20261005*_server_input_bounds.sql:487-497` and the comment at `:419-422`
- Effective: yes (carried into `20261012*` and `20261024*`)
- What is wrong: The refusal tests `o.status in ('received','preparing','ready','out_for_delivery') and o.created_at > now() - interval '24 hours'`. The file's own comment says status moves only when staff move it in the console and gives a cash order from weeks earlier that is still `received`. In a kitchen where the POS is the working surface and the console is not kept up, every order stays open for the full 24 hours. A customer who places five orders in a day (a household or an office ordering through the day) is then refused with "You already have 5 orders in progress. Please wait until one is ready before placing another.", although the food was delivered. The default of 5 and the 24-hour window are proposals the owner has yet to confirm (`docs/OWNER_ACTIONS.md` section 48 is cited by the file).
- Evidence: `20261005*:490-491` `and o.status in ('received', 'preparing', 'ready', 'out_for_delivery') and o.created_at > now() - interval '24 hours';` and `:496` the message text. The suite (CASE 7) accepts five orders and refuses the sixth with the same status values, so the behaviour is intended.
- How to reproduce or confirm: Place five cash orders as one customer and leave them `received`; the sixth is refused with P0001 until the first is 24 hours old.
- Impact: Lost orders from genuine customers who order often; support load. Bounded in time and tunable (`app_settings.order_limit_open`, 1 to 100) without a migration, so the cost of being wrong is low once noticed.
- Confidence: likely (depends on how consistently staff advance orders in production, which was not read)
- Suggested fix: Count open orders by the POS state as well, or only orders whose POS state is not terminal, or word the refusal so it does not claim the customer must wait; and confirm the default with the owner before it is relied on.
- Live step implied: owner decision on the numbers; a settings change needs no migration.
- Fixed since the pinned commit: no (same query in `supabase/migrations/20261024*_cash_order_input_match_expired_session_lookup.sql:573-600` region).

### F-DBM-33-S005 The live-board rewrite still reads the whole orders table twice per poll, so cost grows with history, which the header presents as removed

- Severity: info
- Aspect: truth of comments, performance
- Where: `supabase/migrations/20261006*_rls_initplan_live_board_order_year.sql:30-58` (header) and `:295-303` (`public.admin_list_orders_with_items`)
- Effective: yes
- What is wrong: The header describes the old shape as costing "growing with history rather than with open work". The new single id set is faster (the header's own measurement is 50 to 82 ms against about 340 ms) but the plan still scans the full table in both arms: a sequential scan of `orders` for the outer table and a sequential scan with a status filter for the open arm. No index serves the open predicate. The cost is still proportional to the number of orders, only with a smaller constant. This is a wording issue and an early-warning note, not a defect at the current volume.
- Evidence: Local clone, 50000 synthetic orders (60 open), `explain (analyze, costs off)` of the new predicate: `Seq Scan on orders o (actual rows=50000 loops=1)` joined to a hash of 500 ids, and `Seq Scan on orders s (actual rows=60 loops=1) Filter: (status <> ALL ('{delivered,cancelled}'::order_status[])) Rows Removed by Filter: 49940`. Execution time 9 ms for the count form. `orders_status_created_idx` exists but was not chosen.
- How to reproduce or confirm: Insert 50000 orders with session replication role set to replica, analyze, and explain the predicate as above.
- Impact: Negligible now; the 12-second poll will creep up with total order history.
- Confidence: confirmed for the plan on synthetic data; real-data statistics may differ
- Suggested fix: Either soften the header claim, or add a partial index on open orders and re-measure.
- Live step implied: none for the wording; an index would be a new migration.
- Fixed since the pinned commit: no (the function is not redefined after this file).

### F-DBM-33-S006 Name bounds accept invisible characters, depend on the server locale for whitespace folding, and repeat the character class in two places without a parity check

- Severity: info
- Aspect: inputs, data, dead and duplicate code
- Where: `supabase/migrations/20261005*_server_input_bounds.sql:131-138` (`profile_name_normalized`), `:157-166` (`profile_name_has_control_chars`), `:240-244` (`handle_new_user`)
- Effective: yes
- What is wrong: Three small things in one rule. First, the class refused is C0, DEL, C1 and the twelve bidirectional marks; zero-width space (U+200B), word joiner (U+2060), byte-order mark (U+FEFF), soft hyphen (U+00AD) and narrow no-break space (U+202F) pass, and no-break space (U+00A0) is not folded to a space. A name made only of such characters is stored as a one-character, blank-looking name; the header says the server deliberately does not require letters. Second, `profile_name_normalized` is declared `immutable` but folds with the regex `\s`, whose reach depends on the database locale: on this C.UTF-8 clone U+2028, U+2029 and U+3000 fold to a space, and on a different locale they might not. Third, the class in `handle_new_user` is a hand copy of the class in `profile_name_has_control_chars` minus the tab-to-CR range, and the verification block checks only that one line of `handle_new_user` is present, not the class. If the two drift, a signup with a metadata name holding the unlisted character is refused by the trigger instead of being cleaned.
- Evidence: Local calls on the C.UTF-8 clone: `profile_name_has_control_chars('a'||chr(8203)||'b')` is false, likewise for 65279, 8288, 173, 160, 8239; `profile_name_normalized(chr(8203)||chr(65279))` is not null (not null); `profile_name_normalized('a'||chr(160)||'b') = 'a b'` is false while the same for chr(8232) and chr(8233) is true. `20261005*:243` `'[\x01-\x08\x0e-\x1f\x7f-\x9f؜‎‏‪-‮⁦-⁩]'` against `:164` `'[\x01-\x1f\x7f-\x9f؜‎‏‪-‮⁦-⁩]'`. The suite's CASE 10 covers one long metadata name, not each character.
- How to reproduce or confirm: Run the calls above on a clone with the three files applied.
- Impact: Cosmetic ticket names at worst; a customer can only affect their own name. The duplicated class is a maintenance risk, not a present fault.
- Confidence: confirmed for the character behaviour; production locale unknown
- Suggested fix: Decide the policy on invisible format characters explicitly (list them or state that they are allowed), state the locale assumption or fold with an explicit class, and derive the `handle_new_user` class from one place or assert parity in the verification block.
- Live step implied: none unless the rule changes.
- Fixed since the pinned commit: no (functions not redefined later).
