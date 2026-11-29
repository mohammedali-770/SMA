# EFL-04 second read: Edge Functions, POS (Lazywait) shared helpers and tests

Second, independent read of the eight files of package EFL-04 at the pinned commit, lenses PLAN 5.1 on every line plus 5.4 (POS). I did not open anything under `results/` except the two files I write. Method: all eight files read in full; `lazywait-sync`, `order-intake`, `lazywait-webhook`, `lazywait-catalog`, `posPaidFlag.ts` and `handlerFakes.ts` read as context; the six test files run unmodified in a scratch copy outside the repository (87 tests, all pass); four mutants applied to the scratch copy of `lazywait-sync/index.ts`; the catalog normaliser and `syncLogOutcome` probed with a scratch script; the migration chain cloned locally to confirm the downstream behaviours quoted below (clone dropped afterwards). Current tree compared file by file against the default-branch tip of 2026-11-24 (`50a2241`).

No critical or high finding. Nine findings: two medium (test gaps on the POS payment line), six low, one info.

### F-EFL-04-S001 The catalog normaliser can emit duplicate ids, and one duplicate fails the whole entity's cache refresh

- Severity: low
- Aspect: X10 input handling; X09 reliability
- Where: `supabase/functions/_shared/lazywaitCatalog.ts:359-365` (`normalizeCatalogPayload`); consumer `supabase/functions/lazywait-catalog/index.ts:75-101` (upsert, then prune)
- Effective: yes
- What is wrong: `normalizeCatalogPayload` drops id-less records but does not de-duplicate on `(entity_type, lazywait_id)`. `lazywait-catalog` sends the whole list as one upsert with `onConflict: 'entity_type,lazywait_id'`. PostgreSQL refuses an `ON CONFLICT DO UPDATE` command that proposes the same key twice, so one repeated id makes the entire entity's upsert fail and its prune is skipped.
- Evidence: `lazywaitCatalog.ts:362-364` `return extractCatalogList(payload, entity).map((r) => extractCatalogRecord(entity, r)).filter(...)` with no de-dupe. Probe: `normalizeCatalogPayload('item',[{id:'1'},{id:'1'}]).length` returns 2. Local database: inserting two rows with the same `(entity_type, lazywait_id)` in one `insert ... on conflict (entity_type, lazywait_id) do update` fails with `ON CONFLICT DO UPDATE command cannot affect row a second time`; the table has the unique constraint `lazywait_catalog_items_entity_type_lazywait_id_key`.
- How to reproduce or confirm: run the probe above under esbuild or Vitest; on a clone of the chain template run the two-row insert inside a rolled-back transaction.
- Impact: if the POS ever returns the same id twice in one list (for example one row per branch), that entity's cache stops refreshing and `import_lazywait_catalog()` keeps working from stale rows. It is visible to the admin as `partial` with a per-endpoint error, so it is not silent. No evidence yet that Lazywait repeats ids.
- Confidence: confirmed for the mechanism; suspected that the POS ever triggers it.
- Suggested fix: de-duplicate by key in `normalizeCatalogPayload` (last one wins) and add a test with a repeated id.
- Live step implied: none for the helper; the consumer function is deployed by the owner.
- Fixed since the pinned commit: no. Identical in the current tree (`lazywaitCatalog.ts:359-365`, `lazywait-catalog/index.ts:95-97`).

### F-EFL-04-S002 The normaliser lets non-integer numbers through to integer columns

- Severity: low
- Aspect: X10 input handling; X11 contracts
- Where: `supabase/functions/_shared/lazywaitCatalog.ts:78-86` (`pickNum`), `:180` (`calories`), `:301-303` (`min_selection`, `max_selection`, `multi_max`); consumers `supabase/migrations/20260826*_import_lazywait_addon_groups.sql:482,493` (version stamp shortened to its date) (`::int` on calories) and `supabase/migrations/20260708*_lazywait_catalog_mapping.sql:41` (`min_selection integer`)
- Effective: yes
- What is wrong: `pickNum` returns any finite number, including fractions, negatives and strings such as `"0x10"` or `"1e3"` (`Number()` accepts them). Fields whose storage is an integer are passed through unchanged. A fractional value either fails the cache upsert (selection bounds) or aborts `import_lazywait_catalog()` at the `::int` cast (calories).
- Evidence: probe results: prices `['0x10','1e3',-5]` normalise to `[16,1000,-5]`; `min_selection: 1.5` normalises to `1.5`. Local database: `json_populate_recordset(null::lazywait_catalog_items, '[{"min_selection":1.5,...}]')` fails with `invalid input syntax for type integer: "1.5"`; `nullif('{"calories":250.5}'::jsonb->>'calories','')::int` fails with the same message, while `250` casts. The importer does clamp a negative price to 0 (`import_lazywait_catalog`, `if v_amount < 0 then v_amount := 0`).
- How to reproduce or confirm: the probe and two `psql` statements above.
- Impact: one fractional calories value anywhere in 126 or so price rows would make the whole menu import raise and change nothing. The fixtures and tests only use `calories: 0` and whole selection bounds, so nothing shows the POS sends fractions today.
- Confidence: confirmed for the failure; suspected that real data ever triggers it.
- Suggested fix: coerce or reject at the normaliser (integers for the integer fields, non-negative for prices), or cast defensively in the importer; add a test.
- Live step implied: none for the normaliser; a function redeploy for `lazywait-catalog` if changed.
- Fixed since the pinned commit: no. `lazywaitCatalog.ts` is identical and the importer still casts `::int` (the 20260826 `import_lazywait_addon_groups` migration, line 482, is still the latest definition in the current tree).

### F-EFL-04-S003 Envelope detection is first-match guesswork, and an unmatched envelope is a clean "0 records"

- Severity: low
- Aspect: X10 input handling; X16 observability
- Where: `supabase/functions/_shared/lazywaitCatalog.ts:340-356` (`extractCatalogList`); consumer `supabase/functions/lazywait-catalog/index.ts:72-73,114-115`
- Effective: yes
- What is wrong: only `addon_group` has entity-specific envelope keys. For every other entity the generic list is tried in a fixed order (`data, results, items, records, branches, categories, addons, groups, list`) and the first array wins. Consequences, all probed: a category response that also carries an `items` array is read as the item list (`extractCatalogList({items:[{id:'i'}],categories:[{id:'c'}]},'category')` returns the item); a nested envelope such as `{data:{branches:[...]}}` returns `[]`. An empty parse is reported by the consumer as `counts[key] = 0` and, if no endpoint errored, `status: 'success'`.
- Evidence: `lazywaitCatalog.ts:346-349` the key order; the file's own comment `:314-320` records that every pull "has reported `addon_groups: 0` as a clean success with no error" and that "the endpoint's actual envelope has never been captured". The consumer prunes only when `records.length` is non-zero (`lazywait-catalog/index.ts:75,105-106`), so an empty parse cannot wipe the cache, but a wrong-key parse that returns a non-empty wrong list does upsert it under the requested entity and then prunes the real rows of that entity.
- How to reproduce or confirm: probes above; `lazywait-catalog/index.ts:114-115` for the status rule.
- Impact: today's behaviour is bounded by the documented envelopes (the four non-group endpoints parse). The risk is a vendor envelope change: a mis-parse looks like success or like a refreshed cache. No data loss path was demonstrated.
- Confidence: likely (mechanism confirmed, trigger depends on the vendor payload).
- Suggested fix: pass the entity's own keys for every entity (as for `addon_group`), treat "response was an object but no list found" as an error instead of 0 records, and log the top-level key names on a miss.
- Live step implied: none for the helper; function redeploy if changed.
- Fixed since the pinned commit: no. Both files identical in the current tree.

### F-EFL-04-S004 A present but empty `names` object hides a populated `name`, and the importer then names the product "Item"

- Severity: low
- Aspect: correctness (lens 5.1.1, 5.1.2)
- Where: `supabase/functions/_shared/lazywaitCatalog.ts:102-110` (`extractNames`); consumer `import_lazywait_catalog` (`supabase/migrations/20260826*_import_lazywait_addon_groups.sql`, the `v_name_en := coalesce(... 'Item')` line)
- Effective: yes
- What is wrong: the candidate chain uses `??`, which skips only `null` and `undefined`. `{names:{}, name:'Burger'}` and `{names:{en:null,ar:null}, name:'Burger'}` both take `names` as the winning candidate, find nothing in it, and return all-null names even though `name` holds a usable string.
- Evidence: probe A and B: `name_other` is `null` and `name_en`, `name_ar` are `null` for both inputs. Importer: `v_name_en := coalesce(nullif(btrim(v_row.name_en), ''), nullif(btrim(v_row.name_other), ''), 'Item')`, confirmed in the local chain's function body.
- How to reproduce or confirm: run the probe.
- Impact: a product whose POS record carries an empty localised object would be imported as "Item" (and an Arabic name equal to the English one) and, if visible, shown to customers under that name. No such record is shown in the fixtures, so reach is unknown.
- Confidence: confirmed for the mechanism; suspected for real data.
- Suggested fix: choose the first candidate that yields a name, not the first that exists.
- Live step implied: none.
- Fixed since the pinned commit: no. Identical in the current tree.

### F-EFL-04-S005 Truncating a log message by UTF-16 units can leave a lone surrogate that makes the log insert fail

- Severity: low
- Aspect: failure handling (lens 5.1.4); correctness
- Where: `supabase/functions/_shared/syncLog.ts:59`; callers `supabase/functions/lazywait-webhook/index.ts:92-105`, `supabase/functions/whatsapp-webhook/index.ts:76`
- Effective: yes
- What is wrong: `joined.slice(0, SYNC_LOG_ERROR_MAX - 1)` cuts by UTF-16 code unit. If the 299th unit is the first half of an astral character the result ends in a lone high surrogate. `JSON.stringify` writes it as an escaped lone surrogate and PostgreSQL rejects that when it parses the request body.
- Evidence: probe I: `syncLogOutcome({message:'a'.repeat(298)+'😀tail'}).error` has length 300 and ends `a\ud83d…`, a lone surrogate. Local database: `json_populate_recordset(null::integration_sync_logs, '[{"error":"a\ud83d…",...}]'::json)` fails with `Unicode low surrogate must follow a high surrogate`. `syncLog.test.ts` tests only ASCII and an Arabic-free `x`/`y` filler.
- How to reproduce or confirm: the probe and the `psql` statement.
- Impact: the row that exists to record a failed write is itself lost; `lazywait-webhook` then only writes a console line (`:105`). It needs a Postgres or PostgREST message of 299 or more units with an astral character at exactly that position, so it is very unlikely.
- Confidence: confirmed for the mechanism; reachability suspected to be near zero.
- Suggested fix: truncate by code point (for example `Array.from(joined).slice(0, N-1).join('')`) and add a case to `syncLog.test.ts`.
- Live step implied: none for the helper; the two webhook functions pick it up on their next deploy.
- Fixed since the pinned commit: no. `syncLog.ts:59` is identical in the current tree.

### F-EFL-04-S006 Nothing pins that the order-payments retry fires only on a 400

- Severity: medium
- Aspect: X12 tests; X04 duplicate kitchen tickets; PLAN 5.4 (POS)
- Where: `supabase/functions/_shared/lazywaitOrderPayments.test.ts:166-196`; behaviour under test `supabase/functions/lazywait-sync/index.ts:545`
- Effective: yes (the test gap; the handler is correct today)
- What is wrong: the retry is justified as safe only because a 400 means no ticket exists (`lazywait-sync/index.ts:536-541`, "a 400 is a validation refusal, so no ticket exists yet and re-sending cannot duplicate one"). The tests pin 400 (retried once) and 500 (not retried). A change widening the condition to any 4xx, or to anything not 200, would re-send Create Order, which has no idempotency key, on statuses such as 408 or 429 where a ticket may exist.
- Evidence: mutant applied to a scratch copy of the pinned handler: `if (orderPayments && res.status === 400)` replaced by `res.status >= 400 && res.status < 500`. The eight test files that exercise this handler (the six EFL-04 test files plus `posPaidFlag.test.ts` and `lazywait.test.ts`) still pass, 237 of 237. A second mutant, `res.status !== 200`, is killed only by the 500 case (`lazywaitOrderPayments.test.ts:192-196`). A repository-wide search finds `res.status === 400` only in the handler itself and `dropped_after_400` only in this test file.
- How to reproduce or confirm: copy `supabase/functions` to a scratch directory, apply the sed edit, run the six EFL-04 files with Vitest.
- Impact: a duplicate kitchen ticket on a paid card order if the condition is later loosened; the suite would stay green.
- Confidence: confirmed (mutant survives).
- Suggested fix: add cases for 408, 409, 422 and 429 asserting exactly one POST and no `dropped_after_400` note.
- Live step implied: none.
- Fixed since the pinned commit: no. `lazywait-sync/index.ts:616` and `lazywaitOrderPayments.test.ts` are unchanged apart from the handler's line number.

### F-EFL-04-S007 No handler-level test of the paid-card order when the payment lookup errors

- Severity: medium
- Aspect: X12 tests; X02 money path; PLAN 5.4 (`order_payments` only for a confirmed payment)
- Where: `supabase/functions/_shared/lazywaitOrderPayments.test.ts:199-216`; behaviour under test `supabase/functions/lazywait-sync/index.ts:236-247` and `supabase/functions/_shared/posPaidFlag.ts` (`posIsPaidFlag`)
- Effective: no (the gap was closed afterwards)
- What is wrong: the second describe block covers a cash order and "an online order with no paid payment record" (the fake returns an empty list). It never makes the `payment_records` read return an error. In the pinned handler a failed read makes `posIsPaidFlag` return `undefined`, so a card order the database says is paid is created at the POS without `is_paid`, with no retry, and the branch's screen shows it unpaid. The handler's own later comment names the consequence: "a ticket sent without the flag stays unpaid on the branch's screen for a customer who has paid".
- Evidence: `posPaidFlag.ts` `if (capturedPayment.lookupFailed || !(capturedPayment.rows > 0)) return undefined;`; handler `:244-247` passes `lookupFailed: Boolean(capturedPaymentRead.error)`; the test fake always returns `error: null` (`handlerFakes.ts` `run()`), so this path is unreachable from `handlerFakes`-based tests as they stand.
- How to reproduce or confirm: read the three cited places; in the pinned tree no test sets a failing read.
- Impact: a transient database error on one read sends a paid order to the kitchen as unpaid; the cashier may take payment a second time. The handler defect is outside this package (EFL-05); the gap is that this package's payment tests could not have seen it.
- Confidence: confirmed (code and fake read); the handler fix is recorded as F-D2-001 in the current tree.
- Suggested fix: extend `handlerFakes` with a way to fail a select and add the case.
- Live step implied: none.
- Fixed since the pinned commit: yes. Current handler `lazywait-sync/index.ts:293` calls `posPaidLookupMustDefer`, and `supabase/functions/_shared/lazywaitPaidLookupDeferral.test.ts:154` drives the failing-lookup case through the handler.

### F-EFL-04-S008 Two assertions in the wiring tests can pass vacuously or fail spuriously

- Severity: info
- Aspect: X12 tests
- Where: `supabase/functions/_shared/orderIntakeSyncWiring.test.ts:205-209` and `:237-238`
- Effective: yes
- What is wrong: (1) `const drain = c.indexOf('dispatchPendingPosSync(admin)')` is not checked for -1, so `expect(loop).toBeGreaterThan(drain)` passes if the call is renamed or reformatted, which would silently drop the "CRM refresh runs after the push drain" ordering. The sibling test at `:88-92` does check its index. (2) `expect(c).not.toContain('5_000')` is a substring test and also matches `15_000`, so an unrelated legitimate constant in `order-intake` would fail it.
- Evidence: the cited lines; by contrast `:164-166` asserts `wrap` is greater than -1 first.
- How to reproduce or confirm: read the lines; rename the call in a scratch copy and run the file.
- Impact: none today (both pass for the right reasons in the pinned tree).
- Confidence: confirmed (by reading); not exercised by a mutant for (1).
- Suggested fix: assert `drain > -1`; match `\b5_000\b`.
- Live step implied: none.
- Fixed since the pinned commit: no. The same lines exist in the current tree at `:209-210` and `:242`.

### F-EFL-04-S009 `syncLogOutcome` is described as keeping personal data out of logs, but it bounds, it does not redact

- Severity: info
- Aspect: X06 privacy; truth of comments (lens 5.1.8)
- Where: `supabase/functions/_shared/syncLog.ts:16-20,54-59`; claims at `supabase/functions/whatsapp-webhook/index.ts:74-75` ("Never phone-number: `syncLogOutcome` keeps only the Postgres code and a bounded message") and `supabase/functions/_shared/webhookReliabilityWiring.test.ts:97` ("so no phone number can reach the log line")
- Effective: yes
- What is wrong: the function keeps the full `message` (trimmed, at most 300 units). A PostgreSQL message that quotes an input value (for example `invalid input syntax for type uuid: "<value>"`) would be copied into `integration_sync_logs.error`, readable by any staff member (policy `integration_sync_logs_staff_read`, `is_staff()`, confirmed on the local chain), and into function logs.
- Evidence: `syncLog.ts:54-59` builds `[code] message` and slices; there is no value stripping. Today's two callers insert into text columns or filter by text, whose error messages do not quote values, so I found no path that leaks.
- How to reproduce or confirm: read the cited lines.
- Impact: none demonstrated; the stated guarantee is stronger than the code.
- Confidence: confirmed that no redaction exists; no leaking path found.
- Suggested fix: reword the comments to "bounded", or strip quoted values from the message.
- Live step implied: none.
- Fixed since the pinned commit: no. `syncLog.ts` is identical in the current tree.
