# EFL-04 findings: POS shared modules and their tests

Eight files, each read in full from disk at the pinned tree, line 1 to the
last, in the ranges recorded in `results/coverage/EFL-04.tsv`. Lenses: §5.1 on
every line, §5.4 (POS).

Method. Callers and parity targets were read at the lines cited. They belong to
other packages (EFL-03, EFL-05, EFP-06, EFA-02, DBM) and were not audited here:
`lazywait-sync/index.ts`, `lazywait-webhook/index.ts`,
`lazywait-catalog/index.ts`, `order-intake/index.ts`, `whatsapp-webhook/index.ts`,
`_shared/posPaidFlag.ts`, `_shared/__fixtures__/lazywait/*.json`,
`20260707121300_payments_and_sync.sql`,
`20261015120000_cancelled_order_followups.sql`,
`20260826080000_import_lazywait_addon_groups.sql` (the last definition of
`import_lazywait_catalog`), `docs/integrations/Lazywait_API_Reference.md`.

Executed, local only:

- `npx vitest run` over the six test files in this package: 6 files, 87 tests,
  all passed.
- A clone `audit_efl_04_1` of `sma_chain_template`: the `integration_sync_logs`
  CHECK and staff-read policy read back; `import_lazywait_catalog()` run in
  rolled-back transactions with `is_admin()` replaced inside the transaction;
  Postgres JSON input given a lone surrogate. The clone was dropped afterwards.
- `node -e` to show what `String.prototype.slice` leaves at a surrogate
  boundary.

Nothing live was touched. **No critical or high findings.**

Lens §5.4 POS items this package can answer:

- The `order_payments` line is attached only when `posIsPaidFlag` is true:
  an online order with `payment_status = 'paid'` and a `payment_records` row
  with status `paid`, read with the lookup error checked
  (`lazywait-sync/index.ts:240-250`, `:532-539`).
  `lazywaitOrderPayments.test.ts:146-215` drives the real handler through each
  case, and `lazywait.test.ts:816` pins the `.eq('status', 'paid')` filter.
  Confirmed.
- The retry without the line fires only on a 400, only when a line was sent,
  and only once (`lazywait-sync/index.ts:545-551`; tests `:166-208`).
  Confirmed. What a 400 means to Lazywait is a separate question
  (F-EFL-04-005).
- The cancelled-order gate: the worker sends nothing and writes nothing for
  `order_cancelled`. The gate parks the row and writes the log in the same
  statement (`20261015120000_cancelled_order_followups.sql`, function body
  lines 40-51). Confirmed by `lazywaitCancelledGate.test.ts:140-170`, with a
  control at `:174-184`.

### F-EFL-04-001 An `active` or `show_online` value the normalizer cannot parse makes the catalog importer abort the whole import

- Severity: low
- Aspect: correctness, inputs, failure
- Where: `supabase/functions/_shared/lazywaitCatalog.ts:128-141` (`pickBool`), `:294-297` (`extractCatalogRecord`); `supabase/migrations/20260826080000_import_lazywait_addon_groups.sql:352-353` and `:407-408` (`import_lazywait_catalog`)
- Effective: yes (the normalizer is what `lazywait-catalog` runs, and `20260826080000` holds the last definition of the importer)
- What is wrong: `pickBool` recognises only booleans, the numbers 0 and 1, and the strings true, yes, 1, false, no and 0. Anything else it stores as null, which its comment calls "not stated". The importer does not treat null that way. It falls back to the raw payload and casts it: `coalesce(v_row.active, (v_row.raw->>'active')::boolean, true)`. Postgres boolean input is a different set. `on`, `off`, `y` and `t` cast cleanly, so the parser and the importer disagree on what they mean. A number like 2, or a string like `inactive`, raises `invalid input syntax for type boolean` and aborts the whole import, every entity type, in one transaction.
- Evidence: `lazywaitCatalog.ts:294-295`: "Absent means "not stated", not "hidden" — the importer treats null as visible/active". Clone `audit_efl_04_1`, in a rolled-back transaction with `is_admin()` stubbed true. A category row with `active = null` and `raw = {"active": 2}` gave `ERROR: invalid input syntax for type boolean: "2"` / `CONTEXT: PL/pgSQL function import_lazywait_catalog() line 53 at assignment`. The same row with `raw = {"active": "off"}` imported with `is_active = f`, although the normalizer had stored null ("not stated").
- How to reproduce or confirm: clone `sma_chain_template`; `begin;` replace `public.is_admin()` with `select true`; insert into `lazywait_catalog_items (entity_type, lazywait_id, name_en, active, show_online, raw)` the values `('category','X','X',null,null,'{"active": 2}')`; `select public.import_lazywait_catalog();`; `rollback;`.
- Impact: an admin pressing import gets an error, and no menu change lands until the vendor value changes or the code is fixed. It fails loudly and corrupts nothing. Customers keep the previous menu. It depends on Lazywait sending such a value. The repository's fixtures only show real booleans.
- Confidence: confirmed for the mechanism; whether Lazywait ever sends such a value is unknown.
- Suggested fix: make the importer's raw fallback tolerant, or drop it for rows the current parser wrote, so the two layers share one rule for null. At minimum, correct the comment.
- Live step implied: a migration apply if the importer changes. None for a comment-only fix.

### F-EFL-04-002 The flat-price comment says only an add-on reaches that branch; items reach it too, by the module's own test and fixture

- Severity: low
- Aspect: truth of comments, money
- Where: `supabase/functions/_shared/lazywaitCatalog.ts:190-193` (`extractPrices`)
- Effective: yes
- What is wrong: the comment says the flat `price` fallback is reached only by an add-on, so `price` can safely be read as net. The branch runs for any item with no `prices`, `price_list` or `variants` array and no `price` object. The module's tests exercise exactly that for an item, and so does the shared fixture.
- Evidence: `:191-192`: "an add-on is the only record that reaches this branch". `lazywaitCatalog.test.ts:224-228`: `extractCatalogRecord('item', { id: 'I2', name_en: 'Water', price: 3 })` expects `price_excl_vat` 3. `__fixtures__/lazywait/items.json`: `{ "menu_item_id": "IT_JUICE", … "price": 15 }`.
- How to reproduce or confirm: read the three locations above.
- Impact: the net-price reading rests on a claim that does not hold. If a flat-priced item's `price` were gross, the importer would gross it up a second time and over-price the item by the VAT rate. Nothing in the tree shows that Lazywait sends such items. The comment hides the case rather than causing it.
- Confidence: confirmed for the comment; unknown whether Production items ever take this branch (a catalog read on Production would settle it, §7.2).
- Suggested fix: state that items without a price list also reach the branch, and say whether `price` is known to be net for them.
- Live step implied: none.

### F-EFL-04-003 Two gate tests say the worker acts on "five" gate answers, and that the not-ready branch leaves no log row; both are stale

- Severity: low
- Aspect: truth of comments, tests
- Where: `supabase/functions/_shared/lazywaitCancelledGate.test.ts:16-17`; `supabase/functions/_shared/lazywaitGateLogWiring.test.ts:11-13`, `:20-21`
- Effective: yes (test headers)
- What is wrong: `lazywait-sync` acts on four gate answers: `already_synced`, `ref_present_unverified`, `deadline_expired` and `ready_to_send` (`lazywait-sync/index.ts:426`, `:450`, `:471`, `:488`). Every other answer goes to the not-ready branch. The gate can return seven values. The second test also says no `integration_sync_logs` row exists for a not-ready refusal. Since `20261015120000`, one not-ready answer, `order_cancelled`, comes from a gate that has already inserted that row itself.
- Evidence: `lazywaitCancelledGate.test.ts:16-17`: "The worker acts on five gate answers and treats any other as "not ready"". `lazywaitGateLogWiring.test.ts:12-13`: "a status other than the five the worker handles (`invalid_state`, `not_found`)". `:20-21`: "Neither calls `record_lazywait_sync`, so no `integration_sync_logs` row exists for the attempt". Gate body in `20261015120000_cancelled_order_followups.sql`: returns `not_found`, `already_synced`, `ref_present_unverified`, `invalid_state`, `ready_to_send`, `order_cancelled` and `deadline_expired`. It inserts into `integration_sync_logs` before returning `order_cancelled`.
- How to reproduce or confirm: `grep -n "gateStatus ===\|gateStatus !==" supabase/functions/lazywait-sync/index.ts`.
- Impact: a responder or reviewer gets a wrong model of the gate. The assertions themselves are correct and fail on their mutants.
- Confidence: confirmed.
- Suggested fix: say four, and name `order_cancelled` as the one not-ready answer that does leave a row.
- Live step implied: none.

### F-EFL-04-004 `syncLogOutcome` can cut a surrogate pair in half, and the sync-log insert then fails on Postgres JSON input

- Severity: low
- Aspect: correctness, inputs, failure
- Where: `supabase/functions/_shared/syncLog.ts:59` (`syncLogOutcome`); used for the insert at `supabase/functions/lazywait-webhook/index.ts:92-100`
- Effective: yes
- What is wrong: truncation is `joined.slice(0, SYNC_LOG_ERROR_MAX - 1)`, which counts UTF-16 code units. If a character outside the Basic Multilingual Plane, such as an emoji, straddles position 299, the result ends in a lone high surrogate. `JSON.stringify` writes that as a `\ud83d` escape, and Postgres JSON input rejects a lone surrogate. Arabic is in the BMP and is not affected.
- Evidence: `node -e` with 298 ASCII characters, an emoji and more text, truncated the same way, gives a string that serialises ending `\ud83d…"`. On the clone, `select '{"e":"a\ud83d"}'::jsonb` gives `ERROR: invalid input syntax for type json / DETAIL: Unicode low surrogate must follow a high surrogate`. Whether PostgREST hands the body to Postgres unchanged (`json_populate_recordset`) rather than normalising it first was not tested locally (no PostgREST in this environment).
- How to reproduce or confirm: unit-test `syncLogOutcome({ message: 'x'.repeat(298) + '\u{1F600}' + 'y' })` and check the last code unit before the ellipsis. Then insert the result through PostgREST against a local stack.
- Impact: the one log row that would explain a failed POS-status write is lost. The webhook prints the insert failure to the console (`lazywait-webhook/index.ts:104-106`), so it is not silent. It needs a Postgres error message over 299 characters with an astral character at that exact offset. Very rare.
- Confidence: likely (the Postgres half is confirmed; the PostgREST half is not).
- Suggested fix: truncate by code point, or drop a trailing high surrogate before adding the ellipsis.
- Live step implied: a deploy of `lazywait-webhook` (and of `whatsapp-webhook`, which imports the module).

### F-EFL-04-005 The one-time retry without `order_payments` assumes a Lazywait 400 never follows a created ticket; nothing in the tree supports that

- Severity: low
- Aspect: idempotency, POS, tests
- Where: `supabase/functions/_shared/lazywaitOrderPayments.test.ts:166-180` (pins the behaviour); code in `supabase/functions/lazywait-sync/index.ts:526-551` (EFL-05)
- Effective: yes
- What is wrong: Create Order has no idempotency key. The repository's own rule is that an ambiguous outcome must never be blindly resent. The worker resends on a 400 because "a 400 is a validation refusal, so no ticket exists yet". Lazywait's documentation, as recorded here, says a missing required field returns 400. It does not say that a 400 means nothing was stored. Nor does it document `order_payments` entries at all. The test pins the retry but cannot test the assumption it rests on.
- Evidence: `lazywait-sync/index.ts:527-529`: "a 400 is a validation refusal, so no ticket exists yet and re-sending cannot duplicate one". `docs/integrations/Lazywait_API_Reference.md:89`: "a missing one returns 400". `:148`: "Create Order has **no idempotency key**". `posPaidFlag.ts:68-69`: "THE SHAPE IS NOT DOCUMENTED. Lazywait's Create Order page shows only `order_payments: []`".
- How to reproduce or confirm: not reproducible locally; it needs Lazywait's answer, or a sandbox probe that provokes a 400 on a payment-line field and then lists orders.
- Impact: if Lazywait ever validates `order_payments` after storing the order, a paid card order prints two kitchen tickets. That is §3.3's "reaching it twice" class. It is low here because it is suspected only. The probe of 2026-11-19 (POS #10) was accepted, so the current payload is not being refused today.
- Confidence: suspected; a written statement from Lazywait that a Create Order 400 is returned before anything is persisted would close it.
- Suggested fix: get that statement from the vendor, or, after a 400, look the order up by number before resending.
- Live step implied: none for the vendor question; a deploy of `lazywait-sync` for a code change.

### F-EFL-04-006 The category list has the same envelope ambiguity the add-on-group hint was added to remove

- Severity: info
- Aspect: correctness, inputs
- Where: `supabase/functions/_shared/lazywaitCatalog.ts:328-330`, `:346-349` (`extractCatalogList`)
- Effective: unknown (depends on the real `/menu/products/categories` envelope, which the tree does not contain)
- What is wrong: the generic key order is `data, results, items, records, branches, categories, …`. A category response that also carried a top-level `items` array would be read as a list of items. The module's comment calls exactly this risk out for groups and `addons`, and fixes it only for `addon_group`.
- Evidence: `:322-326`: "a group envelope may itself carry an `addons` key … so a group response would be at risk of being read as an add-on list. Trying the entity's own keys first removes that ambiguity." `ENTITY_LIST_KEYS` holds only `addon_group`. The fixture `__fixtures__/lazywait/categories.json` uses a bare `categories` key and is synthetic.
- How to reproduce or confirm: `extractCatalogList({ items: [{id:'I'}], categories: [{id:'C'}] }, 'category')` returns the item.
- Impact: none observed. If it happened, item ids would be cached as categories and the importer would build wrong categories.
- Confidence: suspected (no captured envelope).
- Suggested fix: add `category: ['categories', …]` to `ENTITY_LIST_KEYS`, with a test.
- Live step implied: none.
