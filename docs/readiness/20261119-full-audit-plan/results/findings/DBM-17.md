# DBM-17 findings

Package: four migrations, 1,883 lines, read in full from line 1 to the last
from the pinned working copy:

- `supabase/migrations/20260821170000_order_item_notes.sql` (1-135, 136-463, 464-660, 655-833)
- `supabase/migrations/20260822090000_branch_availability_retention.sql` (1-204)
- `supabase/migrations/20260824100000_moyasar_payment_provider.sql` (1-140, 140-274)
- `supabase/migrations/20260824120000_product_variants.sql` (1-200, 200-400, 400-572)

Executed on local clones of `sma_chain_template` only; the template was never
modified. `audit_dbm_17_1` held the effective chain: the over-long item note
probe (F-001), the expired-session probe (F-008), the import probes against the
effective `import_lazywait_catalog` (F-002 to F-005) and an effective
`place_order` call on the imported product. `audit_dbm_17_2` had this package's
own bodies installed over the chain (`place_order` and `compute_order_snapshot`
from `20260821170000:136-653`, both payment-attempt RPCs from
`20260824100000:94-274`, the mapping RPCs and the import from
`20260824120000:151-572`): the three worked orders, the attempt RPC calls and
the same import probes. Every probe ran inside a transaction that was rolled
back, and both clones were dropped.

One high finding (F-001). It is reported to the orchestrator in the return
value.

Worked orders for this package's money-path definitions (`place_order` and
`compute_order_snapshot` from `20260821170000`). Settings on the chain: VAT 15,
`discount_per_point` 0.10, `points_per_riyal` 1, `min_points_to_redeem` 100,
loyalty on. Seed prices: Spicy Double Beef 32.00, Crispy Chicken 27.00, Spicy
Fries 12.00, Cola 6.00, Volcano option 2.00; Olaya delivery fee 15.00, minimum
40.00.

| Order                                                                  | Hand arithmetic                                                                                                                                                                                                                                    | Executed (`place_order`)                                                                                                             |
| ---------------------------------------------------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------ |
| W1 pickup: 2 x (Beef + Volcano), 1 Cola, item note " no onion "        | subtotal 2 x 34.00 + 6.00 = 74.00; fee 0; total 74.00; VAT 74.00 - 74.00/1.15 = 9.6522 -> 9.65; earn floor(74.00) = 74                                                                                                                             | 74.00 / 0.00 / 9.65 / 74.00 / earn 74; stored note `no onion`                                                                        |
| W2 delivery: 1 Chicken, 2 Fries, inside a zone around the address      | subtotal 27.00 + 24.00 = 51.00 (>= 40); fee 15.00 (branch flat fee, the zone's own `delivery_fee` is ignored); total 66.00; VAT 66.00 - 57.3913 = 8.6087 -> 8.61; earn 66                                                                          | 51.00 / 15.00 / 8.61 / 66.00 / earn 66                                                                                               |
| W3 pickup: 2 Beef, 1 Cola, coupon 10 percent, redeem 150 of 200 points | subtotal 70.00; coupon 7.00; pre-loyalty 63.00; redeem least(150, 200, 630) = 150 (>= 100); loyalty discount 15.00; total 48.00; VAT 48.00 - 41.7391 = 6.2609 -> 6.26; earn 48; balance 200 - 150 + 48 = 98; redeem row balance_after 98 - 48 = 50 | 70.00 / 7.00 / 15.00 / 6.26 / 48.00, earn 48, redeemed 150, code `AUDIT10`; balance 98; ledger rows redeem -150 at 50, earn 48 at 98 |

`compute_order_snapshot` from this file returned the same figures for W2 and W3
(51.00 / 15.00 / 8.61 / 66.00 and 70.00 / 7.00 / 15.00 / 6.26 / 48.00, earn 48).
A comp member cannot be exercised: comp membership arrives in `20260826090000`
and these definitions have no comp branch, so the third order combines a coupon
and loyalty only. The arithmetic matches throughout. Two behaviours are carried
by these superseded definitions and recorded by other packages rather than
here: points are earned at creation on an unpaid order (audit finding 1.1, fixed
on `place_order` in `20260918120000` and on the snapshot path in
`20260921120000`), and the snapshot does not check option availability
(F-DBM-14-002).

Fingerprints recomputed:

- `20260822090000`: file md5 without the trailing newline is `9e225cf82479`,
  matching `docs/MIGRATIONS.md:4552`.
- `20260821170000`: file md5 without the trailing newline is `d5a7c98d6564`,
  matching `docs/MIGRATIONS.md:4554`. The `skel` value on that line does not
  reproduce (F-014).
- `20260824100000`: sha256 `4c0123c91969` and md5 without the trailing newline
  `c9d35cda7b14`, both matching `docs/MIGRATIONS.md:1770`.
- `20260824120000`: `skel` `5de875f4a230` over 13,927 normalised characters,
  using the transform at `docs/MIGRATIONS.md:1628-1633`, and `md5(prosrc)` of
  `import_lazywait_catalog` `58d2b732f11c` (14,387 chars),
  `set_lazywait_mapping` `951093a076e2` and `clear_lazywait_mapping`
  `4dd0dc0c46a4`, all matching `docs/MIGRATIONS.md:1715`.

Effective status is in `results/notes/schema-state/DBM-17.md`. In short: the
item-note column, bound and trigger are effective here; the three money-path
functions, `admin_list_orders_with_items`, the sweeper, both attempt RPCs,
`import_lazywait_catalog` and the `product_variants` select policy were
superseded later; `set_lazywait_mapping`, `clear_lazywait_mapping`, the
`product_variants` table, its admin policy and indexes are effective here.

### F-DBM-17-001 The card checkout accepts a per-item note over the limit and refuses it only after the payment is captured

- Severity: high
- Aspect: money, inputs, failure, tests
- Where: `supabase/migrations/20260821170000_order_item_notes.sql:110-131` (`enforce_order_item_note`, `trg_enforce_order_item_note`, on `order_items` only), `:594-598` (`compute_order_snapshot` stores the note unbounded), `:711-715` (`insert_order_from_snapshot` writes it); effective `supabase/migrations/20260924120000_place_order_variant_availability.sql:893` (`compute_order_snapshot`), `supabase/migrations/20260921120000_loyalty_earn_snapshot_path.sql:174` (`insert_order_from_snapshot`), `supabase/migrations/20260826110000_checkout_zero_total_idempotency.sql:106-107` (`begin_checkout_session` stores the snapshot), `supabase/migrations/20260712170000_checkout_sessions_hardening.sql:198` (`finalize_checkout_session`)
- Effective: yes
- What is wrong: the 140-character bound exists only as a BEFORE INSERT trigger on `order_items`. On the card path nothing inserts into `order_items` until `finalize_checkout_session` runs, and that runs after Moyasar has captured the payment. `begin_checkout_session` stores whatever note the caller sent inside `checkout_sessions.snapshot`, so an over-long note is accepted at checkout, the customer pays, and finalize then raises `Item note is too long` every time it is retried. Two days earlier `20260819120000_order_note_length_limit.sql:34-45` named exactly this failure for the order note ("Guarding only `orders` would move the failure to the worst possible moment: `finalize_checkout_session` runs AFTER the provider has captured") and added `trg_checkout_sessions_note_length` (`:172`) to refuse it before money moves. This file adds the item bound without the matching guard.
- Evidence: on `audit_dbm_17_1` (effective chain), with `online_payment_enabled` set true inside the transaction, as `authenticated` with a phone-verified customer: `begin_checkout_session(Olaya, 'pickup', [{product_id: Beef, quantity: 1, note: repeat('x', 200)}])` returned a session, read back as `pending_payment | snapshot note length 200 | total 32.00`. As the service role, `finalize_checkout_session(session, 'moyasar', 'pay_probe', 32.00, 'SAR')` then failed with `ERROR: Item note is too long`, context `enforce_order_item_note() line 8` called from `insert_order_from_snapshot ... line 49` called from `finalize_checkout_session ... line 26`. In Moyasar's verify path that error is logged as `finalize_failed` and answered `outcome: 'failed'` (`supabase/functions/_shared/moyasarVerify.ts:392-411`); the captured payment stays with no order. `supabase/tests/order_item_notes_test.sql` covers the bound only through direct `order_items` writes (CASE D, `:189-241`) and textual checks of the three bodies (CASE C); no case drives the session path.
- How to reproduce or confirm: on a clone, create a phone-verified customer, set `app_settings.online_payment_enabled = true`, call `begin_checkout_session` with a 141-character `note` on one line, then call `finalize_checkout_session` with the session total. The first succeeds and the second raises.
- Impact: none while card payment is off, which `docs/GO_LIVE_READINESS.md:175` records as the state on 2026-11-13 (live state not read here, §1 rule 3). Once it is on, any signed-in customer who sends an over-long note through PostgREST is charged with no order created, and no refund starts on its own, because the refund stack keys on an order. The mobile client trims the note and caps it at 140 UTF-16 units before sending (`apps/mobile/src/features/order/orderNote.ts:41,67-68`), and that count is never below the server's `char_length`, so the shipped app cannot produce this. The trigger is a request the client never sends, or a future client whose limit differs. The cost is a stuck card payment to find and refund by hand, plus a customer told the payment failed after being charged.
- Confidence: confirmed by execution on the local chain; the Production flag was not read.
- Suggested fix: bound item notes before payment, either in `compute_order_snapshot`'s item loop with the same `order_item_note_is_acceptable` check (it already normalises the note there) or in a trigger on `checkout_sessions` that walks `snapshot->'items'`, mirroring `trg_checkout_sessions_note_length`. Add a suite case that drives `begin_checkout_session` with an over-long item note and expects a refusal.
- Live step implied: a money-path migration redefining `compute_order_snapshot` (its hash will move) or a new checkout-session trigger, on owner approval, before online payment is enabled.

### F-DBM-17-002 The importer sets a tiered product's "from" price and POS price id from a price row it then deactivates in the same run

- Severity: medium
- Aspect: correctness, money, truth of comments
- Where: `supabase/migrations/20260824120000_product_variants.sql:416-494` (variant loop and step 2c), `:519-526` (step 4), `:535-554` (step 4b), `:482-487` (comment); effective `supabase/migrations/20260826080000_import_lazywait_addon_groups.sql:442-518`, `:545-552`
- Effective: yes
- What is wrong: step 2b counts an id-less price row as visible, and step 2c sets `products.price` and `products.lazywait_price_id` from the cheapest visible row. Step 4 then deactivates every variant whose `lazywait_price_id` is null, which includes that row. Step 4b repairs only a product left with no active tier, so a product that has one id-less row and at least one real tier keeps a "from" price nobody can buy and a null POS price id. The comment at `:485-487` says `lazywait_price_id` "keeps pointing at that cheapest tier so any reader that has not moved to variants still sends a real, valid price id"; in this case it is null.
- Evidence: cache item `Coral` with three prices: `P1` 20 net, `P2` 25.2174 net, and an id-less `NoId` 10 net. After this file's import on `audit_dbm_17_2`, and identically with the effective import on `audit_dbm_17_1`: product `Coral | 11.50 | active | lazywait_price_id null`; variants `NoId 11.50 inactive`, `Regular 23.00 active P1`. Effective `place_order` charged the line `23.00` (it resolves the single active tier), so the money taken is right and the displayed price is not.
- How to reproduce or confirm: the cache rows above on any clone, `import_lazywait_catalog()` with `test.is_admin = 'true'`, then read `products` and `product_variants`.
- Impact: the menu card shows "from 11.50" for an item whose cheapest orderable tier is 23.00, which is a displayed price lower than any charge. The header of `:535-543` says id-less price rows are "a shape the parser deliberately preserves", so the input is expected. Whether any live item has one was not read (§1 rule 3). The POS price id is null for such a product, which matters only to a reader that still uses `products.lazywait_price_id`.
- Confidence: confirmed by execution on both definitions; live catalog shape unknown.
- Suggested fix: settle `price` and `lazywait_price_id` from rows that will survive step 4 (that is, rows with a price id), or recompute them after step 4.
- Live step implied: a migration redefining `import_lazywait_catalog`, then an admin re-import.

### F-DBM-17-003 A price id with surrounding whitespace is stored trimmed and compared untrimmed, so its tier is deactivated on every import

- Severity: low
- Aspect: correctness, inputs
- Where: `supabase/migrations/20260824120000_product_variants.sql:420` (`v_price_id := nullif(btrim(v_price->>'price_id'), '')`), `:521-526` (`lazywait_price_id not in (select p->>'price_id' ...)`); effective `supabase/migrations/20260826080000_import_lazywait_addon_groups.sql:545-552`
- Effective: yes
- What is wrong: the variant is matched and stored under the trimmed id, but step 4 tests membership against the raw `p->>'price_id'`. A padded id in the cache is therefore never in the list, and the tier it just created or updated as visible is deactivated.
- Evidence: price `" P2 "` in the probe above: stored `lazywait_price_id = 'P2'`, `is_active = false` after the first and second runs (`variants: updated 3, deactivated 2` on the second run), on both definitions.
- How to reproduce or confirm: as in F-002, with a padded `price_id`.
- Impact: such a tier is never orderable and the admin sees only a deactivated count. Whether Lazywait ever sends padded ids is unknown; the parser's own trimming was not audited here.
- Confidence: confirmed by execution.
- Suggested fix: compare `nullif(btrim(p->>'price_id'), '')` in step 4.
- Live step implied: as F-002.

### F-DBM-17-004 Every import deactivates hand-authored variants, although the file presents them as supported

- Severity: low
- Aspect: correctness, truth of comments
- Where: `supabase/migrations/20260824120000_product_variants.sql:86-91` ("hand-authored variants carry no Lazywait id and must not collide with each other"), `:519-522` (`lazywait_price_id is null or ...`); effective `supabase/migrations/20260826080000_import_lazywait_addon_groups.sql:545-547`
- Effective: yes
- What is wrong: step 4 deactivates every active variant with a null `lazywait_price_id`, which is the definition of a hand-authored one. The index comment and the RLS comment (`:98-99`, admins write) describe hand-authored tiers as a supported shape; one import silently switches them all off. Hand-authored products are already deactivated by the same replace step (`:529-532`, carried from `20260709130000:144`), so a tier on a mapped product is the case that bites: the product stays, its local tier goes, and step 4b then deactivates the product if no Lazywait tier remains.
- Evidence: a hand-authored `Large` variant inserted before the probe import was `is_active = false` afterwards on both definitions.
- How to reproduce or confirm: insert a variant with no `lazywait_price_id`, run the import.
- Impact: an administrator who adds a size by hand loses it at the next catalog pull, without a message naming it.
- Confidence: confirmed by execution.
- Suggested fix: decide whether hand-authored tiers exist. If they do, exclude them from step 4; if not, say so in the comments and the console.
- Live step implied: as F-002, if the code changes.

### F-DBM-17-005 Two products mapped to one Lazywait item abort the whole import, and the mapping RPC allows it

- Severity: low
- Aspect: correctness, failure
- Where: `supabase/migrations/20260824120000_product_variants.sql:387-397` (`update ... where lazywait_item_id = v_row.lazywait_id returning id into v_product_id`), `:177-185` (`set_lazywait_mapping` product branch); `products_lazywait_item_id_idx` is not unique; effective import `supabase/migrations/20260826080000_import_lazywait_addon_groups.sql:423`
- Effective: yes
- What is wrong: in PL/pgSQL an `UPDATE ... RETURNING INTO` that touches more than one row raises. `set_lazywait_mapping` does not check that the item id is unused, and the index on `products.lazywait_item_id` is not unique, so an admin can map two products to one item, after which every import fails.
- Evidence: after `update products set lazywait_item_id = 'I1'` on a second product, the import raised `ERROR: query returned more than one row` at `import_lazywait_catalog() line 111` (this file) and `line 114` (effective).
- How to reproduce or confirm: as above.
- Impact: the catalog cannot be refreshed until the duplicate mapping is found and cleared; the error does not name the products. An admin action is needed to cause it.
- Confidence: confirmed by execution.
- Suggested fix: refuse a duplicate in `set_lazywait_mapping`, or a partial unique index on `products.lazywait_item_id`, after checking live data has no duplicates.
- Live step implied: a migration, after a read-only duplicate check.

### F-DBM-17-006 `product_variants` was created without `revoke all`, so default privileges gave anon write and TRUNCATE grants

- Severity: low
- Aspect: authorization
- Where: `supabase/migrations/20260824120000_product_variants.sql:66-81`, `:100-102`
- Effective: unknown (fixed in the chain by `20260919120000_security_audit_db_hardening.sql:198` and `20260929120000_db_advisor_hardening.sql:88`; Production state of the second not read)
- What is wrong: the file grants `select` to anon and `insert, update, delete` to authenticated but never revokes first. The chain's `pg_default_acl` for tables in `public` is `{anon=arwdDxt, authenticated=arwdDxt, service_role=arwdDxt}`, so at creation anon held INSERT, UPDATE, DELETE, TRUNCATE, REFERENCES and TRIGGER and authenticated held TRUNCATE, REFERENCES and TRIGGER. RLS stops the DML (no anon write policy); it does not stop TRUNCATE. The same defect class as F-DBM-14-003.
- Evidence: `pg_default_acl` read on `audit_dbm_17_1`. On the effective chain `information_schema.role_table_grants` shows anon SELECT only and authenticated SELECT/INSERT/UPDATE/DELETE, the state after both revokes. CLAUDE.md §8 records `20260929120000` as awaiting approval on 2026-11-11.
- How to reproduce or confirm: on a clone built up to `20260824120000` only, read `relacl`; live, read `relacl` (catalog only).
- Impact: PostgREST has no TRUNCATE verb, and a TRUNCATE of this table without CASCADE fails on the `order_items.variant_id` foreign key. Defence in depth only.
- Confidence: confirmed for the chain; likely for Production between 2026-08-25 and the hardening applies.
- Suggested fix: none in this file; apply `20260929120000` by name when approved.
- Live step implied: the owner-approved apply of `20260929120000`.

### F-DBM-17-007 The anon read policy called `is_staff()`, which anon could not execute, so every signed-out read of price tiers was refused

- Severity: low
- Aspect: authorization, correctness
- Where: `supabase/migrations/20260824120000_product_variants.sql:109-112` (`for select to anon, authenticated using (is_active or public.is_staff())`)
- Effective: no (replaced by `20260930120000_product_variants_guest_read.sql:46-56`)
- What is wrong: `20260810143000` had already removed anon's EXECUTE on `is_staff()` and split the same policy shape on four catalog tables for that reason. Postgres checks EXECUTE on every function in a policy before evaluating rows, so this policy refused every anon read of the table outright. The comment at `:98-99` says the posture is "identical to `products`", which by then it was not.
- Evidence: `20260930120000_product_variants_guest_read.sql:3-20` records the 42501 measured live on 2026-11-09 and attributes it to this file. The effective chain has `product_variants_select_active_public` (anon, authenticated, `is_active`) and `product_variants_select_inactive_staff` (authenticated, `not is_active and is_staff()`).
- How to reproduce or confirm: on a clone built up to this file, `set role anon; select * from product_variants;` raises 42501.
- Impact: none while the app sent signed-out users to the login screen; it blocked guest browsing until the fix was applied on 2026-11-11.
- Confidence: confirmed by the later file and the effective catalog; not re-executed on a partial chain.
- Suggested fix: none (fixed).
- Live step implied: none.

### F-DBM-17-008 `begin_session_attempt` marks an expired session `expired` and then raises, which rolls the write back

- Severity: low
- Aspect: correctness, truth of comments
- Where: `supabase/migrations/20260824100000_moyasar_payment_provider.sql:224-227`; effective `supabase/migrations/20261003120000_moyasar_only_payments.sql:267`
- Effective: yes
- What is wrong: the `update public.checkout_sessions set status = 'expired'` is followed in the same block by `raise exception 'Checkout session expired'`. With no exception handler in the function, the raise aborts the statement and the update with it, so the status change never lands. The line reads as housekeeping and does nothing.
- Evidence: on `audit_dbm_17_1`, a session with `expires_at` one minute in the past: `begin_session_attempt` raised `Checkout session expired` (line 23), and the session still read `pending_payment` afterwards.
- How to reproduce or confirm: as above.
- Impact: small. `begin_checkout_session` expires stale sessions itself (`20260826110000:74-76`), and `payment-initiate` retires unpayable ones. A reader may believe this path closes the session.
- Confidence: confirmed by execution.
- Suggested fix: drop the dead update, or return a refusal without raising if the write is wanted.
- Live step implied: none unless the function is next redefined.

### F-DBM-17-009 In this file `begin_payment_attempt` opens a payment for a cancelled order

- Severity: low
- Aspect: correctness, money
- Where: `supabase/migrations/20260824100000_moyasar_payment_provider.sql:129-133`
- Effective: no (`20261012120000_cancelled_orders_guard.sql:543` adds `if v_order.status = 'cancelled' then raise`)
- What is wrong: the guards check paid, online method and positive total, but not status, so a cancelled online order can be sent to the provider.
- Evidence: on `audit_dbm_17_2` with this file's body, an order inserted as `cancelled`, `online`, `pending`, total 32.00: `begin_payment_attempt` returned an attempt with `amount 32.00`, `reused false`.
- How to reproduce or confirm: as above.
- Impact: this definition was live from 2026-11-13 17:19 UTC until the cancelled-order guard was applied; online payment was off, so no customer was reachable through it (live history not read).
- Confidence: confirmed by execution of the superseded body.
- Suggested fix: none (fixed).
- Live step implied: none.

### F-DBM-17-010 The one-active-attempt guard is per provider, and the provider is free text

- Severity: info
- Aspect: money, truth of comments
- Where: `supabase/migrations/20260824100000_moyasar_payment_provider.sql:44-49` (header), `:122`, `:213` (`v_provider := nullif(btrim(lower(...)), '')`), `:159`, `:252` (`case when p_mode = 'live'`)
- Effective: yes (same lines in the effective bodies)
- What is wrong: the header says a Moyasar attempt "is guarded by the same index that guards a Tap attempt". The indexes are on `(order_id, provider)` and `(checkout_session_id, provider)`, so two different provider strings can each hold an active attempt on one order, and any string is accepted. `p_mode` is compared case-sensitively, so `'LIVE'` opens a test attempt, while the provider is lower-cased.
- Evidence: on `audit_dbm_17_2`, one order: `begin_payment_attempt(o, ' Moyasar ', 'LIVE', 999)` opened a `moyasar` attempt with mode `test` and a 60-minute expiry; `begin_payment_attempt(o, 'other', 'test', 1)` then opened a second active attempt (`reused false`, 5 minutes).
- How to reproduce or confirm: as above.
- Impact: none today. The only caller passes the literal `'moyasar'` and a resolved lower-case mode (`supabase/functions/payment-initiate/index.ts:443-444`, `:523-524`), and Tap is gone (`20261004120000:92-93`).
- Confidence: confirmed by execution.
- Suggested fix: refuse an unknown provider and normalise or refuse the mode, if the RPCs stay generic.
- Live step implied: none.

### F-DBM-17-011 Item notes accept control and bidi characters, and the "not sent to the POS" comment is no longer true

- Severity: low
- Aspect: inputs, truth of comments
- Where: `supabase/migrations/20260821170000_order_item_notes.sql:93-104` (`order_item_note_is_acceptable` measures length only), `:110-124`, `:755-771` (comment "DELIBERATELY NOT SENT TO THE POS")
- Effective: yes (no later definition of either function or the trigger)
- What is wrong: `order_note_normalized` trims whitespace and the bound counts characters; nothing refuses C0/C1 controls or Unicode bidi formatting characters. `20261005120000_server_input_bounds.sql:125-126,164` later refused exactly these in customer names because they "can reverse how a ticket prints". Item notes now reach the POS ticket: `supabase/functions/_shared/lazywait.ts:441` maps `order_items.note` to the item's `details`, so the comment block at `:755-771` describes a behaviour that has changed.
- Evidence: on `audit_dbm_17_1`, `order_item_note_is_acceptable('no onion' || chr(8238) || chr(10) || 'X')` is true and normalises to 11 characters.
- How to reproduce or confirm: as above.
- Impact: a customer can make their own item note render reversed or split across lines on the staff console and the printed ticket. The note is the customer's own instruction, so the damage is confusion at the pass, not access.
- Confidence: confirmed for the predicate; the printed-ticket rendering was not observed.
- Suggested fix: apply the same character class the name check uses to both note kinds.
- Live step implied: a migration redefining `order_item_note_is_acceptable` (and the order-note twin).

### F-DBM-17-012 The rollback footer calls `rows_pruned` "nullable-by-default"; it is `not null default 0`

- Severity: low
- Aspect: truth of comments
- Where: `supabase/migrations/20260822090000_branch_availability_retention.sql:201-203` vs `:71-72`
- Effective: no (comment only; no behaviour)
- What is wrong: the footer says the column "can stay (it is nullable-by-default and unread)". It is declared `integer not null default 0`, and it is read: `docs/OPERATIONS_HEALTH_CENTER.md:105` and `docs/MIGRATIONS.md:4651-4653` tell an operator to watch it.
- Evidence: the two quoted lines; on the chain `information_schema.columns` reads `is_nullable NO`, default `0`.
- How to reproduce or confirm: read the lines.
- Impact: a person following the rollback note gets a wrong picture of the column; nothing breaks, since leaving it in place is harmless.
- Confidence: confirmed.
- Suggested fix: none in an applied file; if the rollback is ever written out, describe the column correctly.
- Live step implied: none.

### F-DBM-17-013 Two applied files still say in their headers that they are not applied

- Severity: info
- Aspect: truth of comments
- Where: `supabase/migrations/20260824100000_moyasar_payment_provider.sql:4-9`, `:65-66`; `supabase/migrations/20260824120000_product_variants.sql:38-39`
- Effective: no (comments)
- What is wrong: "NOT APPLIED TO PRODUCTION by this change" and "Nothing here enables Moyasar" were true when written. `docs/MIGRATIONS.md:1715` records `20260824120000` applied on 2026-08-25 and `:1770` records `20260824100000` applied on 2026-11-13. The Moyasar header also still describes the freeze and "payment-initiate still calls the Tap pair" (`:40-42`), and the Tap pair was dropped by `20261004120000:92-93`.
- Evidence: the lines quoted.
- How to reproduce or confirm: read them.
- Impact: none for behaviour. Applied files are not edited (`docs/MIGRATIONS.md` §2), so the header stays wrong and a reader must use the ledger.
- Confidence: confirmed.
- Suggested fix: none in the file; the ledger is the record.
- Live step implied: none.

### F-DBM-17-014 The `skel` fingerprint recorded for `20260821170000` does not reproduce from either stated transform

- Severity: info
- Aspect: truth of documents
- Where: `docs/MIGRATIONS.md:4554` (`89e6adeef95a…` both sides), `:1628-1633` (the general `skel` definition), `:4561-4562` (§31's description)
- Effective: unknown
- What is wrong: with the §9 definition (strip `--` comments, all whitespace and semicolons, lowercase) this file gives `2d6cddccd85e`. With §31's wording (drop `--` lines and blank lines, normalise whitespace) the variants tried give `a9135fe02b46`, `d88385eece02`, `034a287993ea` and `8b16d58d24be`, with or without a trailing newline. None is `89e6adeef95a`. The same §9 transform does reproduce `20260824120000`'s recorded `5de875f4a230`, so the method is right for that row and the difference is particular to this one.
- Evidence: Python recompute over the pinned file, commands as described.
- How to reproduce or confirm: find the exact transform used on 2026-08-22 (the applying session's transcript) and rerun it.
- Impact: the record says file and live row match; this audit cannot confirm or refute it from the file. The full-text md5 on the same row does match.
- Confidence: suspected; settled by the original transform or a live re-read of the stored statements (§7.2).
- Suggested fix: record the transform as code next to the value.
- Live step implied: a read-only comparison in Phase 7.

### F-DBM-17-015 The new free-text column was not added to account erasure

- Severity: low
- Aspect: data
- Where: `supabase/migrations/20260821170000_order_item_notes.sql:50-51` (`order_items.note`)
- Effective: no (fixed by `20260919120000_security_audit_db_hardening.sql:14-17,77-78`, `set note = null`)
- What is wrong: the column holds text the customer types. `anonymize_account_data` nulled `orders.notes` but was not extended, so from this apply (2026-08-22) until the fix (applied 2026-09-14 per CLAUDE.md §8) a deleted account's item notes stayed on its orders.
- Evidence: `20260919120000:14-17` ("per-item order notes survive account deletion ... never touched `order_items.note`").
- How to reproduce or confirm: read the two files.
- Impact: notes of accounts deleted in that window may still be stored; whether any exist is a live question (2 rows carried a note at the fix's apply, per CLAUDE.md §8, and the fix redefined the function without running it).
- Confidence: confirmed from the files; live residue unknown.
- Suggested fix: when a migration adds a customer-text column, extend erasure and the data export in the same file.
- Live step implied: a read-only count of item notes on orders of deleted accounts, if the owner wants the residue checked.

## Reconciliation

Method. Every finding either reader made was checked against the pinned tree
(`auditplan`, fe53628) and the current tree (`auditcur3`, 50a2241) by reading the
code and quoting lines. No SQL was re-executed at reconciliation; where a
reader's result depends on a run (F-001, S001, S002), the reading below shows the
code path that produces it. Fingerprint arithmetic for F-014 was recomputed with
Python (see its row). Nothing live was read. Counts: 15 first-read findings, 15
second-read findings, 5 made by both, 10 first only, 10 second only, 0 refuted,
4 downgraded, 0 upgraded. "Present at current" means the defect text is still in
the current tree; "fixed in repo" means a later migration or file in the current
tree repairs it, which says nothing about Production.

| id            | made by      | outcome                    | one-line evidence                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| ------------- | ------------ | -------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F-DBM-17-001  | first        | confirmed (high stands)    | Pinned tree has no item-note guard on `checkout_sessions` (grep for `item_note_length` finds nothing); trigger exists only on `order_items` (`20260821170000:128-131`); finalize runs after capture (`moyasarVerify.ts:392-411`). Fixed in repo: `20261023120000:384-415` adds `trg_checkout_sessions_item_note_length`, whose header labels the finding "medium"; I keep high because a captured payment ends with no order and no automatic refund, but note the labels differ                                                                                                                                                                                                                                                       |
| F-DBM-17-002  | first        | confirmed                  | `20260824120000:441-451` counts an id-less row visible and `:482-487` sets `price` and `lazywait_price_id` from it; `:519-522` then deactivates every variant with a null price id; `:535-554` repairs only a product with no active tier. Present at current: `20261124130000:351-430`, `:459-466`                                                                                                                                                                                                                                                                                                                                                                                                                                    |
| F-DBM-17-003  | first        | downgraded (low to info)   | SQL inconsistency is real (`:420` trims, `:521-526` compares raw; current `20261124130000:461`), but the only writer of the cache trims first: `lazywaitCatalog.ts:72` `return v.trim()` in `pickStr`, used for `price_id` at `:169`. A padded id cannot arrive through the shipped parser                                                                                                                                                                                                                                                                                                                                                                                                                                             |
| F-DBM-17-004  | first        | confirmed                  | `:519-522` `lazywait_price_id is null or ...` deactivates hand-authored tiers that `:86-88` and `:98-99` describe as supported; present at current `20261124130000:459`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| F-DBM-17-005  | first        | confirmed                  | Import `update ... where lazywait_item_id = v_row.lazywait_id returning id into v_product_id` (`:386-397`; current `20261124130000:320-334`); PL/pgSQL raises on more than one row for UPDATE with RETURNING INTO; `set_lazywait_mapping` product branch (`:177-185`) checks no duplicate; the only index is non-unique (`20260708130000:33`)                                                                                                                                                                                                                                                                                                                                                                                          |
| F-DBM-17-006  | both (S007)  | confirmed, agree (low)     | `20260824120000:100-102` grants without a revoke; repaired by `20260919120000:198` and `20260929120000:88`. Both readers describe the same grants and effect                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| F-DBM-17-007  | both (S004)  | confirmed (low stands)     | Policy `using (is_active or public.is_staff())` at `:109-112`; replaced by `20260930120000:42-56` whose header records the 42501. Severity disagrees with S004 (medium); see S004                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| F-DBM-17-008  | both (S012)  | confirmed, agree (low)     | `update ... set status = 'expired'` then `raise exception` at `20260824100000:224-227`; same two lines at current `20261019120000:832-834`, so present at current                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                      |
| F-DBM-17-009  | both (S005)  | confirmed (low stands)     | `:129-133` has no status test; `20261012120000:543` adds `if v_order.status = 'cancelled'`. Severity disagrees with S005 (medium); see S005                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                            |
| F-DBM-17-010  | both (S011)  | confirmed, agree (info)    | Provider is free text (`:122`, `:213`), mode compared case-sensitively (`:159`, `:252`); `20261003120000:89-92` records "no allow-list" as a decision                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                  |
| F-DBM-17-011  | first        | confirmed                  | `order_item_note_is_acceptable` measures length only (`20260821170000:93-98`); `order_note_normalized` trims ASCII whitespace and NBSP only (`20260819120000:91-97`); the note reaches the POS as `details` (`lazywait.ts:739-740`, current `:778`), so the "DELIBERATELY NOT SENT TO THE POS" block at `:755-771` is stale; no later migration bounds note characters                                                                                                                                                                                                                                                                                                                                                                 |
| F-DBM-17-012  | first        | confirmed                  | `20260822090000:71-72` `rows_pruned integer not null default 0` against footer `:201-203` "nullable-by-default"; file byte-identical at current                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| F-DBM-17-013  | first        | confirmed                  | `20260824100000:4-9` and `:65-66`, `20260824120000:36-39` say not applied; ledger rows 114 and 115 record the applies on 2026-11-13 (current `docs/MIGRATIONS.md:1817-1818`)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                           |
| F-DBM-17-014  | first        | confirmed                  | Recomputed over the pinned file: the `docs/MIGRATIONS.md:1628-1631` transform gives `2d6cddccd85e`; dropping comment lines and blank lines then normalising whitespace gives `a9135fe02b46`, `034a287993ea` or `f250df1c65ff`; none is the recorded `89e6adeef95a` (`docs/MIGRATIONS.md:4554`)                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| F-DBM-17-015  | first        | confirmed                  | `20260919120000:13-17` states erasure "never touched `order_items.note`" and `:75-80` adds `set note = null`; fixed in repo, so the window 2026-08-22 to the fix is the exposure                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| F-DBM-17-S001 | second       | confirmed (high stands)    | Order row written with the snapshot discount (`20260821170000:695-696`), then `v_redeemed := least(v_redeemed, v_bal_start)` (`:734`) and only the redeemed column updated (`:743`); same clamp in the effective body `20260921120000:197`. Nuance: at the pinned effective chain `begin_session_attempt` (`20261003120000:274-288`) already refuses a second card session inside its 30-minute window, and `place_order` has no reservation (no `checkout_sessions` in `20260924120000`), so the clean route is cash order during an open card checkout, or card after the window; the reader's "card plus card" is reachable only past that window. Fixed in repo: `20261019120000:905-948` settles the redemption before the insert |
| F-DBM-17-S002 | second       | confirmed (medium stands)  | `compute_order_snapshot` product test has no `snoozed_until` clause (`20260924120000:774-781`) and its modifier loop (`:858-872`) never reads `branch_modifier_availability`, which `place_order` does (`:382-386`); the cardinality trigger skips online sessions (`20260810132000:13-19`). Present at current: that file is the latest definition and is byte-identical in both trees. The first read saw the availability half only as another package's finding (F-DBM-14-002) and did not file it here                                                                                                                                                                                                                            |
| F-DBM-17-S003 | second       | downgraded (medium to low) | `20260824100000` contains no `loyalty` text; Tap twin has the guard (`20260712170000:253-266`); `20261003120000:274-288` restores it. Superseded 6 minutes 27 seconds after its apply with payment off (rows 114 and 115), so only the false header sentence (`:33-38`) lasts                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| F-DBM-17-S004 | second       | downgraded (medium to low) | Same facts as F-007, confirmed at `:109-112` and `20260930120000:1-22`. Nothing user-facing ever ran this path (the app sends signed-out users to login), so low stands; the reader's medium rests on a guest-browsing flow that did not exist                                                                                                                                                                                                                                                                                                                                                                                                                                                                                         |
| F-DBM-17-S005 | second       | downgraded (medium to low) | Same facts as F-009. Payment was off for the whole window (2026-11-13 17:19 to 2026-11-14 17:27 per rows 114 and 117), so no customer was reachable. Its extra claim that `confirm_order_payment` ignores status is outside this package: the latest body, `20261003120000`, contains no `cancel` text in either tree, noted for the package that owns it                                                                                                                                                                                                                                                                                                                                                                              |
| F-DBM-17-S006 | second       | confirmed (medium stands)  | `20260821170000:440-456` adds earned points to the balance and writes an `'earn'` row at creation; superseded by `20260918120000` (`earn_pending`) and `20260921120000`. The first read mentioned this only as a recorded behaviour and did not file it                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| F-DBM-17-S007 | both (F-006) | confirmed, agree (low)     | See F-006                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| F-DBM-17-S008 | second       | confirmed                  | `v_var_visible` (`:434-436`) ignores the item's own flags (`v_active` at `:326`, `:381`); product settled inactive at `:488-490` while its variants stay active; policy reads `is_active` only (`20260930120000:50-52`). Present at current `20261124130000:372-374`                                                                                                                                                                                                                                                                                                                                                                                                                                                                   |
| F-DBM-17-S009 | second       | confirmed                  | Variant lookup is global by price id (`:440-445`) and the update rewrites `product_id` (`:452`); `:548-552` recheck requires an existing variant, so the earlier item is left with none. Present at current `20261124130000:381`                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                       |
| F-DBM-17-S010 | second       | confirmed                  | `nullif(v_price->>'calories', '')::int` at `:456` and `:467` (current `:394`, `:405`); `pickNum` returns any finite number, fractional included (`lazywaitCatalog.ts:82-83`), so 250.5 would abort the import                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                          |
| F-DBM-17-S011 | second       | confirmed, agree (info)    | See F-010                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| F-DBM-17-S012 | second       | confirmed, agree (low)     | See F-008                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                              |
| F-DBM-17-S013 | second       | confirmed                  | `:393` `image_url = coalesce(nullif(v_row.raw->>'photo', ''), image_url)`; fixed in repo by `20261124130000` (header and body at `:320-334`) and recorded applied 2026-11-24 (current `docs/MIGRATIONS.md:50`, row 130)                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                                |
| F-DBM-17-S014 | second       | confirmed (info stands)    | Handler selects by `idempotency_key = p_idempotency_key` and returns the result (`20260821170000:394-397`; current `20261019120000:690-693`); with a null key the lookup matches nothing. Read only, reachability not shown, as the reader said                                                                                                                                                                                                                                                                                                                                                                                                                                                                                        |
| F-DBM-17-S015 | second       | confirmed (info stands)    | The pinned test asserts `position('snoozed_until is not null' in v_def) > 0` (`branch_availability_snooze_test.sql:400`); the literal also sits in a comment at `20260822090000:122` and at `20260923120000:422` in the current sweeper body; the assertion is still at `:400` in the current test                                                                                                                                                                                                                                                                                                                                                                                                                                     |

Disagreements on the five shared findings. Facts matched on all five; only
severity differed, twice. F-007/S004 (low against medium) and F-009/S005 (low
against medium) both describe a defect that was latent or fenced by payment
being off, so low stands and the second read's two mediums are downgraded.
F-006/S007, F-008/S012 and F-010/S011 agree on severity and effect.

What the disagreements say about the package. The two reads found largely
different things, which is the reason for two reads: the first read concentrated
on the importer, the item-note path and the Moyasar RPCs and found the one defect
that needs a crafted request (F-001); the second diffed the money-path bodies
against the definitions they copy and found the loyalty clamp (S001), the
checkout-versus-cash availability gap (S002) and the missing guard (S003). Both
highs are real and neither reader saw the other's. The second read's S001 and
S002 are the kind of finding that a package of superseded bodies hides: the body
is dead, the defect is not, and it was carried into every later definition until
`20261019120000`. The first read's importer findings are mostly low and need
unusual input; F-003 does not survive contact with the parser. Real second-read
findings the first lacked, all standing under their S ids: S001 (high), S002
(medium), S006 (medium), S003, S004, S005 (now low), and S008, S009, S010, S013
(low), S014, S015 (info). No finding was refuted. The one thing neither reader
could settle is whether any of this is live: every Production state in this file
rests on the repository's own ledger, not on a read.
