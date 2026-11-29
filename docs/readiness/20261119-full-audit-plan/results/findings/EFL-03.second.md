# EFL-03 second read: findings

Package EFL-03: `supabase/functions/_shared/lazywaitApi.ts` (957 lines), `lazywaitApi.test.ts` (713 lines) and `lazywaitBaseUrlWiring.test.ts` (136 lines), read in full at pinned commit fe53628 by a second, independent reader. Lenses: PLAN 5.1 on every line, plus 5.4 (POS lens). Current tree compared: default-branch tip 50a2241 (`auditcur3`). Under that tip `lazywaitApi.test.ts` is byte-identical, `lazywaitApi.ts` differs in one place (lines 917-919, the `neverConnected` pass-through, not a defect in the pinned tree), and `lazywaitBaseUrlWiring.test.ts` differs in one test (the reaper-ordering test, see F-EFL-03-S001).

Independence note: the reader accidentally listed the `results/coverage` directory once (first three file names only: three other packages) and saw no content of any EFL-03 record. Nothing under `results/` other than the two files written here was opened.

Method notes. The typed client has no caller in any Edge Function (searched `createLazywaitApiClient`, `lazywaitApi`, and every `lazywaitFetch(` call site under `supabase/functions`; the search was first confirmed able to find known positives: `lazywait-sync/index.ts` and `lazywait-catalog/index.ts` both match `resolveLazywaitBaseUrl`). Behaviour claims below marked "probe" were measured by importing the pinned TypeScript files under `node --experimental-strip-types` from a scratch script outside the repository; nothing was written to the tree, no network was used.

### F-EFL-03-S001 The base-URL wiring test pins "guard before reaper", which was the F-X09-002 defect: a switched-off or misconfigured POS froze the stale-sync reaper

- Severity: medium
- Aspect: X09 Concurrency and reliability; X12 Tests; 5.1 lens 4 (failure) and lens 10 (tests)
- Where: `supabase/functions/_shared/lazywaitBaseUrlWiring.test.ts:81-86` (test "the guard also precedes the stale reaper — nothing runs on an unconfigured worker"); the behaviour it pins is in `supabase/functions/lazywait-sync/index.ts:35` (disabled early return), `:64-68` (base-URL guard returns 500) and `:147` (reaper RPC), which belong to another package
- Effective: yes (in the pinned tree: the handler really returns before the reaper, and this test makes any reordering fail CI)
- What is wrong: the test asserts `guard < reap` by source position, so it fails any change that lets the time-driven reaper (`reap_stale_lazywait_syncs`: stale `syncing` rows to `synced` / requeued / dead-lettered / `deadline_failed`) run when the integration is disabled or its base URL is blank, invalid or off the allowlist. In the pinned handler both conditions return before the reaper. The reaper never touches the POS and needs no base URL or credential, so refusing to run it on a config fault leaves already-queued orders past their deadline on "sending to the branch" until someone repairs the config. The test comment ("nothing runs on an unconfigured worker") states the intent as a feature.
- Evidence: test, pinned lines 81-86: `it('the guard also precedes the stale reaper — nothing runs on an unconfigured worker', () => { const guard = src.indexOf('resolveLazywaitBaseUrl('); const reap = src.indexOf('reap_stale_lazywait_syncs'); expect(reap).toBeGreaterThan(-1); expect(guard).toBeLessThan(reap);`. Handler, pinned: line 35 `if (!cfg || !cfg.enabled) return json({ status: 'disabled', reason: 'lazywait not enabled' }, 200);`; lines 64-67 `const resolvedBase = resolveLazywaitBaseUrl(...); if (!resolvedBase.ok) { console.error('lazywait-sync refusing to run:', resolvedBase.reason); return json({ status: 'blocked', error: resolvedBase.reason }, 500);`; line 147 `await admin.rpc('reap_stale_lazywait_syncs', {`. Current tree, the same test now asserts the reverse (`expect(reap).toBeLessThan(guard)`, test file lines 81-93) under the comment "CHANGED 2026-11-24 (F-X09-002). This used to assert the reverse ... and that pinned the very defect: a blank or switched-off integration froze every queued order past its deadline."
- How to reproduce or confirm: in the pinned tree, `grep -n "cfg.enabled\|resolvedBase.ok\|reap_stale_lazywait_syncs', {" supabase/functions/lazywait-sync/index.ts` shows the two early returns (lines 35, 65) before the reaper call (line 147); the test at lines 81-86 passes only with that order. Not executed against a live worker (the handler imports Deno-only modules, so no local run is possible).
- Impact: while the integration is switched off, or `integration_settings.public_config.base_url` is blank, malformed or not under the allowed host list (an admin edits it in a browser), every minute-cron tick returns before the reaper. Orders already claimed or queued are not reaped or dead-lettered on time; the customer's order stays on the "sending to the branch" state and is resolved in one burst after the fix. Orders themselves cannot reach the POS during such a fault either way; the defect is the missing recovery and the missing customer outcome, plus a test that makes the correct ordering unmergeable.
- Confidence: confirmed (both artifacts quoted; current-tree fix and its own comment corroborate). Runtime effect inferred from code, not executed.
- Suggested fix: already made in the current tree (reaper and notification drain before the disabled and base-URL returns, test inverted). Keep the inverted assertion and add one that the disabled branch also follows the reaper.
- Live step implied: none for the test; the handler change in the current tree needs a `lazywait-sync` deploy (owner action, CLAUDE.md section 5) if not already deployed.
- Fixed since the pinned commit: yes. Test `lazywaitBaseUrlWiring.test.ts:81-93` and handler `lazywait-sync/index.ts:165-200` in tip 50a2241.

### F-EFL-03-S002 The typed Lazywait client (about 950 lines) has no production caller, yet carries destructive and payment endpoints and a write-only flag

- Severity: low
- Aspect: X20 Dead code and drift; 5.1 lens 9 (dead and duplicate code)
- Where: `supabase/functions/_shared/lazywaitApi.ts:154-165` (`LazywaitRequestSpec.expectTextOk`), `:601-657` (cash payment, online payment, void-all builders), `:725-728` and `:766-769` (bulk deletes), `:877-955` (`createLazywaitApiClient`); docs `docs/integrations/Lazywait_API_Reference.md:21-25` present it as "Typed client ... for all 27 endpoints"
- Effective: no (nothing in `supabase/functions/*/index.ts` imports it; only the two test files do)
- What is wrong: the whole module is exercised only by its own tests. `createLazywaitApiClient`, `redactLazywait`, `parseOrderListResponse` and the rest have no handler caller; the live POS path (`lazywait-sync`, `lazywait-catalog`) calls `lazywaitFetch` directly. The client nonetheless exposes endpoints that can void orders (`voidAll`), delete menu products and categories in bulk, upsert products, and record payments, with no gate other than "not wired". `expectTextOk` is set by two builders (`:722`, `:763`) and asserted by tests (`lazywaitApi.test.ts:90-94`) but read nowhere: `run()` (`:883-889`) forwards only method, path, query, body and timeout.
- Evidence: `grep -rn "createLazywaitApiClient" supabase src apps` matches only `lazywaitApi.ts`, `lazywaitApi.test.ts` and `lazywaitBaseUrlWiring.test.ts` (a comment); `grep -rn "expectTextOk" supabase src apps` matches the interface (`:164`), two builders, and the test. `docs/LAZYWAIT.md` and `docs/legal/PRIVACY_POLICY_CARD_PAYMENTS_DRAFT.md` row 9 already say `updateOnlinePayment` "has no caller".
- How to reproduce or confirm: the two greps above, from the repository root of the pinned tree.
- Impact: nobody is harmed today. The risk is latent: a future change that imports the client to "reuse the typed transport" inherits `voidAll` and bulk deletes against the live POS without any guard, and the test suite will keep reporting the module healthy while it drifts from the vendor contract (see S003, S004). It also makes the payment-freeze (CLAUDE.md section 6) rest on a convention.
- Confidence: confirmed
- Suggested fix: direction only. Either wire it behind an explicit owner decision or retire the destructive and payment builders from `_shared` (keep the read-only ones if a caller is planned), and drop or implement `expectTextOk`.
- Live step implied: none.
- Fixed since the pinned commit: no. Same code at tip 50a2241, `lazywaitApi.ts:164`, `:722`, `:763`, `:877-957`; still no caller.

### F-EFL-03-S003 The typed payment and void-all builders diverge from, or invent, the vendor contract

- Severity: low
- Aspect: X11 Client and server contracts; 5.1 lens 1 (correctness); 5.4 POS lens (payload against `docs/integrations`)
- Where: `supabase/functions/_shared/lazywaitApi.ts:621-643` (`UpdateOnlinePaymentRequest`, `buildUpdateOnlinePaymentRequest`), `:601-619` (cash), `:646-657` (`buildVoidAllRequest`), `:556-571` (`lookback`); pinned by `lazywaitApi.test.ts:103-128`
- Effective: no (no caller; see S002)
- What is wrong: (a) the vendor contract for `update-online-payment` (docs `Lazywait_API_Reference.md:94-111`, owner-supplied 2026-11-19) lists `tid`, `pos_terminal_id`, `nearpay_terminal_id`, `Approval_No`, `Card_Number`, `Card_Type` and `transaction_uuid` as required, and says a missing one returns 400 "Missing required fields". The builder emits none of the three terminal ids and types `cardType`, `cardNumber` and `transactionUuid` as optional (`:627-629`). A request built by this module is the shape the vendor says it rejects. (b) `buildVoidAllRequest` sends `older_than` with the property named `olderThanMinutes` (`:650`, `:655`). The string `older_than` appears nowhere else in the repository (searched `docs`, `supabase`, `src`, `apps`); the reference documents only `cancelation_reason` for void-all (`Lazywait_API_Reference.md:49`). Its name and its unit (minutes) are inferred. If the POS ignores an unknown key, a call meant to void orders older than N minutes would void every unpaid order of the branch. (c) `lookbackMinutes` is sent as `lookback` with an assumed unit (`:559`, `:568`); the reference lists the parameter without a unit. (d) the test pins the stale payment shapes as "documented capitalizations" (`lazywaitApi.test.ts:103-122`), so it would fail a correction.
- Evidence: probe: `buildUpdateOnlinePaymentRequest({clientId:'C',branchId:'B',orderRef:'R',transAmount:10,approvalNo:'A'}).body` returned `{"client_id":"C","branch_id":"B","order_ref":"R","Trans_Amount":10,"Approval_No":"A"}`. Doc lines 100-102 mark the three terminal fields required. `grep -rn older_than docs supabase src apps` matched only `lazywaitApi.ts:655`.
- How to reproduce or confirm: run the probe above under `node --experimental-strip-types`; compare against the doc table. Whether the POS honours an `older_than` field is unknown (no vendor document and no request may be made).
- Impact: none today (unused). If the client were wired for card payments or an operator "void old unpaid orders" action, the first would fail with 400 and the second might act more broadly than intended on live customer orders.
- Confidence: confirmed for (a), (c), (d); suspected for the consequence in (b), which cannot be settled without the vendor contract.
- Suggested fix: direction only. Align the request type with the vendor table, make the contract fields required, and remove or document-source `older_than`; fix the test to pin the vendor shape.
- Live step implied: none for the fix; any wiring of payments or void-all is owner-approval work under CLAUDE.md sections 5 and 6.
- Fixed since the pinned commit: no. Unchanged at tip 50a2241, `lazywaitApi.ts:621-657` (client methods now at `:927-929` after the two-line shift).

### F-EFL-03-S004 The typed Create Order builder drifts from the audited builder: `isComped` and `order_payments` are dropped, while a comment and a test claim the two cannot drift

- Severity: low
- Aspect: X20 Dead code and drift; 5.1 lens 8 (truth of comments) and lens 9 (mirror claims)
- Where: `supabase/functions/_shared/lazywaitApi.ts:444-467` (`serializeCreateOrder`), `:365-430` (`CreateOrderRequest`), `:906-922` (`createOrder`); test `lazywaitApi.test.ts:184-199`; the audited builder is `supabase/functions/_shared/lazywait.ts:445-502` (`CreateOrderInput`) and `:885-1020`; the worker adds the payment line itself at `lazywait-sync/index.ts:539`
- Effective: no (no caller)
- What is wrong: `CreateOrderInput` has `isComped`, which makes the builder prefix `COMP_TICKET_LABEL` into `order_details`. `CreateOrderRequest` has no such field and `serializeCreateOrder` does not pass one, so a comped order sent through the typed client loses the label. The typed client also has no way to carry the `order_payments` line that the live worker now attaches to a paid ticket, and does not model the one-time retry without it on a 400. Yet the comment at `:464-465` says the "two builders cannot drift" test would fail again, and the test at `lazywaitApi.test.ts:184-199` is named "the two builders cannot drift" while supplying a fixed field list that omits `isComped`.
- Evidence: probe: with `{..., isComped: true, money: {subtotal: 9, discount: 9, total: 0}}`, `buildCreateOrderPayload(req).payload.order_details` was `*** COMPLIMENTARY / ضيافة ***` and `serializeCreateOrder(req).payload.order_details` was `undefined`. Comment `:462-466`: "Caught in review on #277; the 'two builders cannot drift' test now supplies `money` so it would fail again."
- How to reproduce or confirm: run the probe under `node --experimental-strip-types`; the types also reject `isComped` at compile time, which is why the drift is silent for typed callers.
- Impact: none today. A future caller using the typed client for a comped member would print a ticket reading `Total 0.00` with no complimentary label, which is the exact hole the label was written to close; a paid online order would reach the POS as `is_paid` without a payment line.
- Confidence: confirmed
- Suggested fix: direction only. Derive the typed request from `CreateOrderInput` (so a new field is a compile error) or make the parity test enumerate every key of `CreateOrderInput`.
- Live step implied: none.
- Fixed since the pinned commit: no. `lazywaitApi.ts:444-467` unchanged at tip 50a2241.

### F-EFL-03-S005 The client reports `valid: true` for failed HTTP responses, and the validators never look at the status; a test pins it

- Severity: low
- Aspect: 5.1 lens 1 (correctness) and lens 4 (failure); X11 Client and server contracts
- Where: `supabase/functions/_shared/lazywaitApi.ts:206-213` (`parseSuccessResponse`), `:221-235` (`parseDeleteResponse`), `:242-245` (`parseCatalogListResponse`), `:314-324` (`parseOrderListResponse`), `:859-868` (`finalize`), `:883-889` (`run`); pinned by `lazywaitApi.test.ts:525-532`
- Effective: no (no caller)
- What is wrong: `run()` parses every response body regardless of `res.ok`, and `finalize()` copies `validation.ok` into `valid`. `parseCatalogListResponse` and `parseOrderListResponse` always return `ok: true`; `parseSuccessResponse` returns `ok: true` with `success: false` for any object body; `parseDeleteResponse` checks the plain-text `ok` token before looking at the HTTP status. So a timeout, a 5xx HTML page or a 4xx JSON error is reported as a valid, empty list or a valid non-success. The test makes this contract: after an AbortError it asserts `expect(r.valid).toBe(true); // an empty catalog list is structurally valid`.
- Evidence: probe: `parseCatalogListResponse('item', {raw:'<html>502</html>'})` returned `{"ok":true,"value":{"records":[],"count":0},"issues":[]}`; `parseSuccessResponse({message:'Missing required fields'})` returned `ok:true` with `success:false`; `parseDeleteResponse({ok:false,status:404,data:{raw:'ok'},...,text:'ok'})` returned `{"deleted":true,"via":"text","raw":"ok"}`. Test `:525-532` asserts `status` 0, `error` `'timeout'`, `valid` true.
- How to reproduce or confirm: the three probe calls above under `node --experimental-strip-types`.
- Impact: a caller that follows the field comment ("`valid` // did the runtime validator accept the body") and treats an empty valid list as authoritative (for example a catalog reconciliation that deactivates records missing from the POS list) would act on an outage as if the menu were empty. Nothing calls it today; `lazywait-catalog` checks `res.ok` itself (`index.ts:67`).
- Confidence: confirmed
- Suggested fix: direction only. Make `valid` require `res.ok`, or return an `ok:false` result for transport failures, and change the test.
- Live step implied: none.
- Fixed since the pinned commit: no. Same code at tip 50a2241 (`lazywaitApi.ts:206-245`, `:859-889`), test identical.

### F-EFL-03-S006 `redactLazywait` misses the module's own camelCase fields and the delivery address, and its string scrub leaves token tails

- Severity: low
- Aspect: 5.1 lens 6 (data); X06 Privacy and data protection; X07 Secrets
- Where: `supabase/functions/_shared/lazywaitApi.ts:113-122` (`SENSITIVE_KEYS`), `:125-130` (`redactSecretsInString`), `:137-149` (`redactLazywait`); `LazywaitOrder.raw`, `LazywaitOrderItem.raw` and `SuccessResponse.raw` (`:204`, `:255`, `:269`) keep unredacted bodies
- Effective: no (nothing calls `redactLazywait`; the only caller of `redactSecretsInString` is `finalize` and `createOrder` in the unused client)
- What is wrong: keys are matched by exact lower-cased name. The set holds `customer_phone`, `customer_cell`, `email`, `customer_email`, `phone` and so on, but not `customerphone` or `customeremail`; the module's own request type names the field `customerPhone` (`:382`). `delivery_address`, `order_details` (which carries "DELIVER TO: <address>"), `latitude`, `longitude`, `customer_name` (deliberately kept, test `:484`) are not redacted, although a delivery address is a customer's home (CLAUDE.md section 9). The Bearer pattern `[A-Za-z0-9._\-]+` stops at `+`, `/` and `=`, so a base64-style token is cut and its tail printed. The `lw_(live|test)_` pattern assumes a token format; the reference says the real format is unknown ("The `lw_live_` key prefix in examples is a placeholder").
- Evidence: probe: `redactLazywait({customerPhone:'<number>', customerEmail:'x@y.z', delivery_address:'Some street 1', order_details:'DELIVER TO: Some street 1', latitude:24.7, customer_name:'Sara', Authorization:'Bearer abc+def/ghi=='})` returned every field unchanged except `Authorization: '***'`. `redactSecretsInString('Bearer abc+def/ghi==')` returned `Bearer ***+def/ghi==`. The unit test (`lazywaitApi.test.ts:468-486`) covers snake_case keys only.
- How to reproduce or confirm: the two probe calls under `node --experimental-strip-types`.
- Impact: none today (unused). If a handler logged a typed result or request through `redactLazywait`, a customer's phone (as `customerPhone`) and home address would reach logs, and a token variant that is not `Bearer`-prefixed or `lw_`-shaped would survive the string scrub.
- Confidence: confirmed (behaviour); the real token format is unknown (unverifiable from the repository).
- Suggested fix: direction only. Normalise keys (strip `_` and `-`, lower-case) before lookup; add address, coordinate and order-note keys; widen the Bearer pattern to the full base64 alphabet; test camelCase.
- Live step implied: none.
- Fixed since the pinned commit: no. Unchanged at tip 50a2241, `lazywaitApi.ts:113-149`.

### F-EFL-03-S007 Comments and test titles describe states the code has left: delivery "gated", Q9 "unresolved", `LazywaitV2Client`, "Tap freeze"

- Severity: low
- Aspect: 5.1 lens 8 (truth of comments and names); X17 Documentation truth
- Where: `supabase/functions/_shared/lazywaitApi.ts:30-39` against `:410-421`; `:351-364`; `:432-443`; `:464`; `:41`, `:597`, `:924`; `lazywaitApi.test.ts:265`
- Effective: no (comments and names)
- What is wrong: (1) the header says `order_delivery_fee` "is blocked behind the unresolved VAT question (Q9)" (`:34-36`), while the money block says Q9 was "answered ... on 2026-08-27" and money is forwarded ungated (`:410-421`). (2) The `CreateOrderRequest` doc lists `order_type:"pickup"` as the only confirmed value and `order_type:"delivery"` as ASSUMED (`:351-362`), and the `serializeCreateOrder` doc says "delivery stays BLOCKED (`delivery_schema_unconfirmed`)" (`:435-437`); the header (`:30`) and the code (`:447-450`) say delivery is no longer gated, and `delivery_schema_unconfirmed` no longer exists in `lazywait.ts` (searched; the same search found `missing_delivery_address`, so it can find a real reason code). (3) `:464` refers to `LazywaitV2Client.createOrder`, which does not exist (the factory is `createLazywaitApiClient`). (4) `:419` says `delivery.fee` is "below" money; it is above. (5) The payment comments call the freeze the "Tap freeze" (`:41`, `:597`, `:924`); CLAUDE.md section 6 now names Moyasar and no selected provider. (6) The test titled "never sends a totals field — the contract cannot settle VAT-inclusive vs exclusive (Q9)" (`lazywaitApi.test.ts:265`) is true only when `money` is not supplied and its title contradicts the test at `:184-199` which sends money.
- Evidence: the quoted line ranges above; the `delivery_schema_unconfirmed` search on `supabase/functions/_shared/lazywait.ts` returned no match.
- How to reproduce or confirm: read the cited ranges side by side.
- Impact: misleads the next reader into thinking delivery or money fields are still gated; the Q9 test title invites a "fix" that would delete a still-valid assertion or restore the old gating.
- Confidence: confirmed
- Suggested fix: direction only. Update the three doc blocks and the test title to the 2026-08-27 state; rename "Tap freeze" to "payment freeze".
- Live step implied: none.
- Fixed since the pinned commit: no. Comments unchanged at tip 50a2241 (same line numbers below 917; Tap comment now at `:926`).

### F-EFL-03-S008 Several assertions in the two test files cannot fail for the defect they name; one mutation of the base-URL guard survives all four of its tests

- Severity: low
- Aspect: X12 Tests; 5.1 lens 10 (tests); PLAN 3.2 "a check that cannot fail is not evidence"
- Where: `supabase/functions/_shared/lazywaitBaseUrlWiring.test.ts:56-59` (early-return test) and `:61-68` (ordering test); `lazywaitApi.test.ts:656` (count of specs), `:616-628` (secret scan)
- Effective: yes (these are the tests CI runs)
- What is wrong: (1) `expect(src).toMatch(/return json\([^)]*reason/)` is satisfied by ANY `return json(...reason...)` in the file, not by the one inside the guard. In `lazywait-sync/index.ts` the disabled return at line 35 (`return json({ status: 'disabled', reason: 'lazywait not enabled' }, 200)`) satisfies it, so deleting the guard's own `return` leaves all four per-handler assertions green. (2) The ordering assertions compare source-text offsets, which is not execution order (function declarations hoist, and a helper defined above the guard flips the result in either direction). (3) `expect(specs.length).toBe(26)` counts an array literal written in the same test, so it can only fail if the test itself is edited; it does not compare against the methods of the client or the "27 endpoints" claim, and the per-spec checks (method in a list, path starts with `/`) cannot catch a wrong path. (4) The secret-scan test searches `import ... from '..._shared/lazywait...'` and `lw_(live|test)_` literals only; it misses dynamic `import()`, `require`, `.mjs`/`.json`/`.html` files, and has no positive control for either pattern. (5) `createOrder` error redaction and the 429/5xx/4xx outcomes are not exercised through the client in this file.
- Evidence: mutation run in a scratch script on the pinned handlers: replacing the guard's return in `lazywait-sync/index.ts` with `/* removed */` left `/if\s*\(!\w*[Bb]ase\.ok\)/` true, `/return json\([^)]*reason/` true and `guard < send` true (all three per-handler checks pass); the same mutation on `lazywait-catalog/index.ts` is caught (regex false), so the weakness is specific to a handler that has another `return json({... reason ...})`. Test line `:656`: `expect(specs.length).toBe(26);`.
- How to reproduce or confirm: apply the mutation to a copy of the handler text in a scratch script and run the four regexes from `lazywaitBaseUrlWiring.test.ts:43-68`; do not edit the tree.
- Impact: the safeguard the file exists for (a bad base URL must stop the worker before any claim or request) is checked by shape only, so a regression could pass CI. The transport backstop (`lazywaitFetch` throws `LazywaitConfigError`, `lazywait.ts:1156-1157`) limits the consequence, which is why this is low.
- Confidence: confirmed (mutation survived); the execution-order point (2) is likely, not demonstrated.
- Suggested fix: direction only. Scope the early-return regex to the text between the guard and the next statement, assert on the guard block's own `return`, and compare the spec count to `Object.keys(client)` minus `createOrder`.
- Live step implied: none.
- Fixed since the pinned commit: no for (1), (3), (4). Partly for ordering: the current tree rewrote the reaper-order test (`lazywaitBaseUrlWiring.test.ts:81-93`) but kept lines 56-68 as they were.

### F-EFL-03-S009 `buildUpdateOrderRequest` replaces a ticket's items with none of the checks the create path applies

- Severity: low
- Aspect: 5.1 lens 2 (inputs); X11 Client and server contracts
- Where: `supabase/functions/_shared/lazywaitApi.ts:514-545`; compare `supabase/functions/_shared/lazywait.ts:885-960` (`buildCreateOrderPayload` blocks on `no_items`, `missing_item_mapping`, `addon_price_exceeds_item_price`)
- Effective: no (no caller)
- What is wrong: the builder documents `order_items` as a FULL replacement of the order's items, then serialises whatever it is given: an empty array, items with a null `menuItemId`, quantity 0 or a negative price. `req.extra`/`extraAssumedFields` (when `allowAssumedFields`) can also overwrite `client_id` and `order_items` through `Object.assign`. The coverage test passes `orderItems: []` as a well-formed spec (`lazywaitApi.test.ts:641`).
- Evidence: probe: `buildUpdateOrderRequest({clientId:'C',orderRef:'R',orderItems:[{menuItemId:null,name:'x',quantity:0,unitPrice:-5}]}).body` returned `{"client_id":"C","order_items":[{"menu_item_id":null,"name":"x","names":{"en":"x"},"quantity":0,"price":-5}]}`.
- How to reproduce or confirm: the probe call under `node --experimental-strip-types`.
- Impact: none today. A future caller could replace a live kitchen ticket's lines with an empty or invalid list, with no `blockedReason` as `createOrder` returns.
- Confidence: confirmed
- Suggested fix: direction only. Route the items through the same validation as create, and refuse an empty replacement.
- Live step implied: none.
- Fixed since the pinned commit: no. Unchanged at tip 50a2241, `lazywaitApi.ts:514-545`.
