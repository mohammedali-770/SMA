# EFL-03 findings: `lazywaitApi.ts`, its contract tests, and the base-URL wiring tripwire

Package files, all read in full from disk at the pinned tree (blobs recomputed
with `git hash-object`, all equal to `ledger.tsv`):

- `supabase/functions/_shared/lazywaitApi.ts`: 1-480, 481-957
- `supabase/functions/_shared/lazywaitApi.test.ts`: 1-360, 361-713
- `supabase/functions/_shared/lazywaitBaseUrlWiring.test.ts`: 1-136

Lenses: §5.1 on every line, and §5.4 (POS). No SQL is in this package, so no
clone of `sma_chain_template` was made.

Method, local only:

- `npx vitest run supabase/functions/_shared/lazywaitApi.test.ts supabase/functions/_shared/lazywaitBaseUrlWiring.test.ts`:
  2 files, 67 tests, all pass.
- Who imports the module: `grep -rn "from ['\"][^'\"]*lazywaitApi"` over every
  `.ts`/`.tsx` file finds only `lazywaitApi.test.ts:25`. The same pattern for
  `lazywaitCatalog` (positive control) finds `lazywait-catalog/index.ts:7` and
  `lazywaitApi.ts:68`, so the search works.
- Strict `tsc --noEmit` (with `noUnusedLocals`) on a scratch copy of
  `lazywaitApi.ts`, `lazywait.ts` and `lazywaitCatalog.ts`: one error,
  `lazywaitApi.ts(54,3): error TS6133: 'SOURCE' is declared but its value is never read.`
- A Node 22 probe (type stripping) of the same scratch copy for the gated
  Create Order block, the redaction helpers, path encoding and the response
  validators. Outputs are quoted in the findings.
- A mutation script that applies the wiring test's own `code()` stripping and
  regexes to edited copies of `lazywait-sync/index.ts` and
  `lazywait-catalog/index.ts`.

What held, so it is not re-examined later:

- `createLazywaitApiClient` resolves the base URL through
  `resolveLazywaitBaseUrl` and throws `LazywaitConfigError` at construction
  (`lazywaitApi.ts:878-879`). The transport re-checks
  (`lazywait.ts:1156-1157`), and the API token goes only into the
  `Authorization` header (`lazywait.ts:1173`), never into a body or query
  this module builds.
- `serializeCreateOrder` with the gate off returns exactly
  `buildCreateOrderPayload`'s result (`lazywaitApi.ts:451-468`), and the test at
  `lazywaitApi.test.ts:184-199` supplies every confirmed field, `money`
  included, so the two builders cannot drift on the confirmed body.
- `client.createOrder` refuses a resend when the caller passes an existing ref
  (`:907-909`) and classifies through the shared `classifyCreateOrderResult`
  (`:917`), so a 2xx without a ref is `ambiguous` (`lazywaitApi.test.ts:588-594`).
- Every path parameter is passed through `encodeURIComponent` (`:541`, `:810`,
  `:844`), and query values go through `URLSearchParams` in the transport
  (`lazywait.ts:1160-1164`). The host is fixed by the allowlisted base URL, so
  no caller value can choose the host.
- The 27 endpoints the reference lists (`Lazywait_API_Reference.md:34-83`) each
  have exactly one serializer here, with the same method and path.

### F-EFL-03-001 The wiring tripwire "returns early on an unresolved base URL" cannot fail for `lazywait-sync`

- Severity: low
- Aspect: tests, failure
- Where: `supabase/functions/_shared/lazywaitBaseUrlWiring.test.ts:56-59`; `supabase/functions/lazywait-sync/index.ts:35`, `:64-68`
- Effective: yes
- What is wrong: The test asserts `/return json\([^)]*reason/` anywhere in the handler source. In `lazywait-sync` an unrelated early return at `:35` already satisfies it: `return json({ status: 'disabled', reason: 'lazywait not enabled' }, 200);`. If the guard's own `return` at `:67` is removed, the worker goes on to the reaper (`:147`) and to `claim_lazywait_sync_batch` (`:179`) with no base URL, which is the state change the file header (`:15-21`) says the guard exists to prevent. The other assertion, `/if\s*\(!\w*[Bb]ase\.ok\)/`, checks only that the condition exists, not that it returns. The ordering tests at `:61-68` and `:74-86` check where the guard call is, not that it stops anything.
- Evidence: Mutation script output. Original: `lazywait-sync original {"earlyIf":true,"earlyReturn":true,"guardBeforeSend":true}`. With `:67` replaced by `console.error(resolvedBase.reason);`: `lazywait-sync mutantA(no return) changed= true {"earlyIf":true,"earlyReturn":true,"guardBeforeSend":true}`, so every assertion in the `describe.each` block still passes. The same mutant of `lazywait-catalog` is caught (`"earlyReturn":false`), because that handler has no other `return json(... reason` line.
- How to reproduce or confirm: Copy `lazywait-sync/index.ts` to a scratch path, replace `return json({ status: 'blocked', error: resolvedBase.reason }, 500);` with a log line, strip comments as `code()` does, and evaluate the two regexes from `:57-58`. Both match.
- Impact: The code is correct today. The test gives less protection than its title. A later edit that drops the guard's return in the worker passes CI, and the transport backstop then throws only after orders have been reaped and claimed.
- Confidence: confirmed by mutation.
- Suggested fix: Anchor the assertion to the guard: match `if (!resolvedBase.ok) { ... return` as one block, or extract the guard into a pure function and test its outcome.
- Live step implied: none.

### F-EFL-03-002 The 27-endpoint typed client has no production caller and no CI typecheck

- Severity: low
- Aspect: dead code, tests, documentation
- Where: `supabase/functions/_shared/lazywaitApi.ts:1-957` (whole module), `:54` (`SOURCE`); `.github/workflows/production-gates.yml:113`; `docs/integrations/Lazywait_API_Reference.md:21-25`; `docs/LAZYWAIT.md:1224-1250`
- Effective: no (never imported by a deployed function)
- What is wrong: No deployed Edge Function imports `lazywaitApi.ts`; its only importer is its own test. It nonetheless carries ready-to-call wrappers for destructive POS endpoints (`voidAll`, `deleteProductsBulk`, `deleteCategoriesBulk`, `deleteAddon`, `deleteAddonGroup`, `updateOrder`) and both payment endpoints. Deno CI checks only `supabase/functions/*/index.ts`, and the root `tsconfig` excludes `supabase/functions`, so nothing in CI typechecks this file. The `SOURCE` import is unused. The reference document still introduces it as "Typed client" for all 27 endpoints.
- Evidence: Import grep (with its positive control) in the method section. `production-gates.yml:113`: `run: deno check --no-lock --node-modules-dir=none supabase/functions/*/index.ts`. `tsconfig.json`: `"exclude": ["node_modules", "dist", "supabase/functions"]`. Strict tsc on a scratch copy: `error TS6133: 'SOURCE' is declared but its value is never read.` `Lazywait_API_Reference.md:48` itself records `updateOnlinePayment` as "No caller since 2026-11-19". `docs/LAZYWAIT.md:1224` heads the section "additive, not yet wired live".
- How to reproduce or confirm: `grep -rn "from ['\"][^'\"]*lazywaitApi" --include=*.ts --include=*.tsx . | grep -v node_modules`, and run the scratch `tsc` described above.
- Impact: None at runtime. About 950 lines drift from the vendor contract with no caller to expose it (F-EFL-03-003, F-EFL-03-010), are type-checked by nobody, and a future caller would inherit the defects in F-EFL-03-005 to F-EFL-03-008.
- Confidence: confirmed.
- Suggested fix: Either delete the module and its test, keeping the pieces that have a caller, or add it to a typechecked entry point and mark it in `docs/LAZYWAIT.md` as unused reference code.
- Live step implied: none.

### F-EFL-03-003 `buildUpdateOnlinePaymentRequest` omits fields the vendor contract marks required

- Severity: low
- Aspect: correctness, integration contract, money
- Where: `supabase/functions/_shared/lazywaitApi.ts:621-643` (`UpdateOnlinePaymentRequest`, `buildUpdateOnlinePaymentRequest`), `:41-43`; `docs/integrations/Lazywait_API_Reference.md:85-111`
- Effective: no (no caller, F-EFL-03-002)
- What is wrong: The vendor contract recorded on 2026-11-19 says every field except `names` and `driver_*` is required, and that a missing one returns 400. The serializer never writes `tid`, `pos_terminal_id` or `nearpay_terminal_id`, and makes `Card_Number`, `Card_Type` and `transaction_uuid` optional. A call built from the minimal typed request therefore cannot succeed. The header comment at `:41-43` still says the payment endpoints are frozen under the Tap freeze, while `docs/LAZYWAIT.md:1253-1255` records on 2026-11-12 that "The freeze is lifted for repository work".
- Evidence: Reference `:88-90`: _"All of the fields below except names/driver\_\* are required — a missing one returns 400 'Missing required fields'."_ Probe of the minimal request `{clientId, branchId, orderRef, transAmount, approvalNo}`: `{"missingRequired":["tid","pos_terminal_id","nearpay_terminal_id","Card_Number","Card_Type","transaction_uuid"]}`. Serializer `:632-641` writes only `client_id`, `branch_id`, `order_ref`, `Trans_Amount`, `Approval_No` and the three optional keys.
- How to reproduce or confirm: Call `buildUpdateOnlinePaymentRequest` on the minimal request and compare its body keys with the reference table `:94-111`.
- Impact: None today. If anyone wires `client.updateOnlinePayment`, the POS refuses every call with a 400, so a paid order never shows as paid in the POS through this route.
- Confidence: confirmed against the recorded contract. The vendor's live behaviour was not exercised (no POS requests in this audit).
- Suggested fix: Remove the endpoint, or make the required fields required in the type and serializer and point the header at the current payment path (`posOrderPayments`).
- Live step implied: none.

### F-EFL-03-004 Comments, a test title and a document claim describe Create Order rules that no longer hold

- Severity: low
- Aspect: truth of comments and names, documentation, tests
- Where: `supabase/functions/_shared/lazywaitApi.ts:356-364`, `:419`, `:435-437`, `:439-442`; `supabase/functions/_shared/lazywaitApi.test.ts:265`; `docs/LAZYWAIT.md:1245-1247`
- Effective: yes (the comments and test ship in the tree; the document is current)
- What is wrong:
  1. `:356-364` lists `order_type:"delivery"` as ASSUMED and gated. Delivery has been a confirmed, ungated field since 2026-08-27 (`:30-32`, and `serializeCreateOrder` passes `req.orderType` straight through at `:454`).
  2. `:435-437` says that with the gate off "delivery stays BLOCKED (`delivery_schema_unconfirmed`)". The builder blocks only a delivery order without an address (`missing_delivery_address`, `lazywait.ts:896-900`).
  3. `:439-442` says the gated path calls the confirmed builder "as pickup" and then overrides `order_type`. It does not: it passes `orderType: req.orderType` (`:453`) and never overrides it.
  4. `:419` says "`delivery.fee` below", but `delivery` is declared above it (`:388-408`).
  5. The test title at `lazywaitApi.test.ts:265` is "never sends a totals field — the contract cannot settle VAT-inclusive vs exclusive (Q9)". Q9 was answered on 2026-08-27, and `money` totals are sent when supplied (`lazywait.ts:1001-1018`). The test passes only because it supplies no `money`.
  6. `docs/LAZYWAIT.md:1245-1247` says "the typed client cannot drift from the worker's payload — a test asserts the two are equal". The test compares the typed client with `buildCreateOrderPayload` only. The worker then adds `order_payments` (`lazywait-sync/index.ts:539`) and has a one-time resend without it (`:547-549`). The typed client has no field for `order_payments` and no resend.
- Evidence: The quoted lines above. `lazywaitApi.ts:453`: `orderType: req.orderType,`. `lazywait-sync/index.ts:539`: `if (orderPayments) built.payload.order_payments = orderPayments;`.
- How to reproduce or confirm: Read the lines cited. For item 5, add `money: { subtotal: 10, total: 10 }` to the test's request and it fails on `subtotal` and `total`.
- Impact: Misleads a maintainer about which Create Order fields are confirmed and about how far the typed client matches the worker. No runtime effect.
- Confidence: confirmed.
- Suggested fix: Rewrite the comments and test title to the current contract, and narrow the `docs/LAZYWAIT.md` claim to "the confirmed body".
- Live step implied: none.

### F-EFL-03-005 The gated assumed block bypasses the confirmed builder's rules, including money and `is_paid`

- Severity: low
- Aspect: correctness, money, integration contract
- Where: `supabase/functions/_shared/lazywaitApi.ts:476-488` (`serializeCreateOrder`), `:425-429`, `:440-442`
- Effective: no (no caller)
- What is wrong: With `allowAssumedFields: true`, `delivery.fee` is written as `order_delivery_fee` with no order-type check, while the confirmed builder refuses a fee on pickup (`lazywait.ts:1016-1017`: `if (isDelivery && fee > 0)`). Coordinates are written on pickup too. `extraAssumedFields` is merged over the whole body with only four identity keys removed, so it can replace `client_id`, `order_items`, `total` and `is_paid`. The header says this design means "the gated path can never drift away from" the confirmed shape (`:440-442`), and the comment at `:485` mentions only identity fields.
- Evidence: Probe output for a pickup request with the gate on, `delivery: { fee: 12.5, latitude: 1, longitude: 2 }`, `money: { subtotal: 10, total: 10 }` and `extraAssumedFields: { is_paid: true, total: 0, client_id: 'OTHER', order_items: [] }`: `{"ok":true,"payload":{"client_id":"OTHER","branch_id":"B","order_type":"pickup","order_items":[],"customer_name":"A","source":"LWAPI","subtotal":10,"total":0,"latitude":1,"longitude":2,"order_delivery_fee":12.5,"is_paid":true}}`. With the gate off the same extras are ignored (probe 5), which is correct.
- How to reproduce or confirm: Run the probe above against a scratch copy.
- Impact: None today. A caller that turns the gate on could post a ticket whose printed total, items or paid flag disagree with the order, with no builder check in the way.
- Confidence: confirmed.
- Suggested fix: Remove the gated block and `extraAssumedFields`, or apply the confirmed builder's rules after the merge and refuse money, item and payment keys in the extras.
- Live step implied: none.

### F-EFL-03-006 `redactLazywait` leaves delivery address, order note and names unredacted, contrary to its stated purpose

- Severity: low
- Aspect: data, truth of comments
- Where: `supabase/functions/_shared/lazywaitApi.ts:18-21`, `:113-122` (`SENSITIVE_KEYS`), `:125-130` (`redactSecretsInString`), `:137-149` (`redactLazywait`); `docs/LAZYWAIT.md:1235-1236`
- Effective: no. `redactLazywait` has no caller outside the test. `redactSecretsInString` runs only on this unused client's error strings (`:866`, `:920`).
- What is wrong: The header says the helper scrubs "customer phone/email" from "any object before it is logged or returned". The key list does not cover `delivery_address`, `order_details` (which carries `DELIVER TO: <address>` and free customer text, `lazywait.ts:939-945`), `customer_name`, `customer_id` or `country_code`, and free strings are scrubbed only for token shapes, not phone numbers. The `Bearer` pattern stops at the first character outside `[A-Za-z0-9._-]`, so a token containing `+`, `/` or `=` is only partly hidden.
- Evidence: Probe: `{"customer_name":"N","delivery_address":"Addr","order_details":"DELIVER TO: Addr — call <phone>","country_code":"+966","customer_id":"X","Card_Type":"MADA"}` comes back unchanged (the probe used a ten-digit local mobile number in place of `<phone>`). `redactSecretsInString('Bearer abc+def/ghi==')` returns `"Bearer ***+def/ghi=="`. The test at `lazywaitApi.test.ts:484` asserts deliberately that `customer_name` is kept.
- How to reproduce or confirm: Call `redactLazywait` on a Create Order payload built for a delivery order and inspect the result.
- Impact: None while unused. A future caller that relies on the helper before logging a payload to `integration_sync_logs` would store the customer's address and note.
- Confidence: confirmed for the behaviour. The Lazywait token's character set is unknown, so the partial-redaction case may never arise.
- Suggested fix: Redact by allowlist (keep known-safe keys) rather than by denylist, or state plainly that only secrets and phone/email keys are covered.
- Live step implied: none.

### F-EFL-03-007 A path parameter of `.` or `..` survives `encodeURIComponent` and moves the request to a parent path

- Severity: info
- Aspect: inputs
- Where: `supabase/functions/_shared/lazywaitApi.ts:541` (`buildUpdateOrderRequest`), `:810` (`buildDeleteAddonRequest`), `:844` (`buildDeleteAddonGroupRequest`)
- Effective: no (no caller)
- What is wrong: `encodeURIComponent` leaves `.` unchanged, and URL parsing resolves dot segments. An `addonId` of `..` therefore sends `DELETE` to `/v1/menu/`, and an `orderRef` of `..` sends `PUT` to `/v1/pos/`. Slashes and `%` are encoded, so nothing else escapes the endpoint, and the host cannot change.
- Evidence: Probe: `{"id":"..","path":"/menu/addons/..","resolved":"/v1/menu/"}`, `{"id":".","path":"/menu/addons/.","resolved":"/v1/menu/addons/"}`, `{"upd":"/v1/pos/"}`; `a/b` stays `/v1/menu/addons/a%2Fb`.
- How to reproduce or confirm: `new URL('https://apiv2-dev.lazywait.com/v1' + buildDeleteAddonRequest({ addonId: '..' }).path).pathname`.
- Impact: Negligible. The ids would come from the POS's own catalog, and nothing calls these builders.
- Confidence: confirmed locally. What the POS does with `DELETE /v1/menu/` is unknown.
- Suggested fix: Refuse ids that are empty, `.` or `..` before building the path.
- Live step implied: none.

### F-EFL-03-008 Response validators report success on a failed HTTP call or a body with no identity

- Severity: low
- Aspect: correctness, failure
- Where: `supabase/functions/_shared/lazywaitApi.ts:221-235` (`parseDeleteResponse`), `:282-304` (`parseOrder`)
- Effective: no (no caller)
- What is wrong: `parseDeleteResponse` checks the body before the status, so a non-2xx response whose text is `ok`, or whose JSON has `success: true`, returns `deleted: true`. `finalize` keeps `ok: false` beside it (`:861-864`), so a caller reading `data.deleted` alone is misled. `parseOrder` counts `order_ref: ''` as identity (`!= null`, `:288`) but `asString('')` returns null, so an empty body `{order_ref: '', order_items: []}` is accepted as an order with every identity field null.
- Evidence: Probe: `parseDeleteResponse({ ok: false, status: 500, text: 'ok', ... })` gives `{"ok":true,"value":{"deleted":true,"via":"text","raw":"ok"}}`; with status 404 and `{success:true}` it gives `deleted: true, via: 'json'`. `parseOrderResponse({ order_ref: '', order_items: [] })` gives `ok: true` with `order_ref: null`.
- How to reproduce or confirm: The probe calls above.
- Impact: None today. A caller could treat a failed delete as done, or a blank reply as a real order.
- Confidence: confirmed.
- Suggested fix: Check `res.ok` first in `parseDeleteResponse`, and test identity with the same `asString` used to read it.
- Live step implied: none.

### F-EFL-03-009 Three tests in `lazywaitApi.test.ts` assert less than their titles

- Severity: low
- Aspect: tests
- Where: `supabase/functions/_shared/lazywaitApi.test.ts:616-628`, `:635-661`, `:695-698`
- Effective: yes
- What is wrong:
  1. The bundle-secret scan (`:616`) catches only static `from '..._shared/lazywait{,Api,Catalog}(.ts)'`. It misses `import('...')`, `require(...)`, a `.js` specifier and the other `_shared` POS modules (`syncLog`, `posPaidFlag`). It scans `src` and `apps/mobile/src`, which do hold the shipped client code (`git ls-files` shows only config, plugin and script files outside `apps/mobile/src`).
  2. "every serializer returns a well-formed spec" (`:635`) checks only that the method is one of four and the path starts with `/`. The count of 26 is a hand-kept list. A wrong path or method on any endpoint would pass.
  3. "createOrder never runs with a blank base URL" (`:695`) never calls `createOrder`; it repeats the construction-throw check at `:676-684`.
- Evidence: `:623` regex `/from\s+['"][^'"]*_shared\/lazywait(Api|Catalog)?(\.ts)?['"]/`; `:657-660` the only per-spec assertions; `:696` `expect(() => createLazywaitApiClient({ ...CFG, baseUrl: '  ' })).toThrow();`.
- How to reproduce or confirm: Read the cited lines. For 2, change `buildDeleteAddonRequest`'s path to `/menu/addon/...` and the test still passes.
- Impact: Small. The real secret boundary is that the token lives server-side (`integration_settings.secret_config`), not this scan, and the typed client is unused.
- Confidence: confirmed by reading. Item 2's mutant was reasoned, not run.
- Suggested fix: Extend the import pattern to dynamic imports and all of `_shared`; assert each spec's method and path against the reference table; rename or rewrite the third test.
- Live step implied: none.

### F-EFL-03-010 The product write body uses field names the observed catalog does not use

- Severity: info
- Aspect: integration contract, money
- Where: `supabase/functions/_shared/lazywaitApi.ts:681-718` (`ProductWriteRequest`, `productWriteBody`); `docs/integrations/Lazywait_API_Reference.md:225-262`, `:56-57`
- Effective: no (no caller)
- What is wrong: `productWriteBody` writes `category_id`, `name_en`/`name_ar` and `prices[].price_with_vat`. The item shape read off Production uses `menu_category_id`, `names{en,ar}` and `prices[].price`, which is VAT-exclusive, and the reference records that `category_id` is "absent from every item" and that only 21 of 147 price rows carry `price_with_vat`. The write contract is undocumented (the reference marks create/update as **[A]**), so the write body may be right, but it is not the shape the catalog returns.
- Evidence: `:694` `if (req.categoryId != null) body.category_id = req.categoryId;`, `:703` `o.price_with_vat = round2(p.priceWithVat);`. Reference `:257-259`: the price key is `price`, VAT-exclusive; an item names its category `menu_category_id`.
- How to reproduce or confirm: Settle against the vendor's product-write documentation. Not testable locally.
- Impact: None today. A future product sync through this client could create items in no category, or price them wrongly by 15 percent.
- Confidence: suspected; the vendor write contract would settle it.
- Suggested fix: Remove the product write builders, or align them with a documented vendor contract before any use.
- Live step implied: none.

## Reconciliation

Reconciler's method, local and read-only. For each finding I opened the pinned
file (`auditplan`) and the same file in the current tree (`auditcur3`, tip
50a2241). I re-ran the probes under Node type stripping, importing the repository
files in place (nothing written), and re-ran the wiring-test mutation on both
trees. Current-tree facts that apply to every row:
`supabase/functions/_shared/lazywaitApi.ts` differs from the pinned file only at
`:917-919` (the `neverConnected` pass-through; client methods then sit two lines
lower), `lazywaitApi.test.ts` is byte-identical, and
`lazywaitBaseUrlWiring.test.ts` differs only in the reaper-ordering test
(`:81-93`). So every finding below that concerns those files is **still present
at the tip** unless the row says otherwise. No severity was changed. No
first-read finding was refuted, so no "Refuted at reconciliation" line was added
above.

| id                                   | made by | outcome                  | one-line evidence                                                                                                                                                                                                                                                                                                                                                                         |
| ------------------------------------ | ------- | ------------------------ | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F-EFL-03-001 / F-EFL-03-S008 item 1  | both    | confirmed (low, agreed)  | Mutation re-run: with the guard's `return json({ status: 'blocked', error: resolvedBase.reason ... })` replaced by a log line, `lazywait-sync` still passes all three regexes (`earlyIf`, `earlyReturn`, `guardBeforeSend` all true) in BOTH trees, because `index.ts:35` (pinned) / `:37,:49,:167` (tip) already match `return json\([^)]*reason`; the catalog mutant is caught.         |
| F-EFL-03-002 / F-EFL-03-S002         | both    | confirmed (low, agreed)  | Import grep finds only `lazywaitApi.test.ts:25`; positive control finds `lazywait-catalog/index.ts:7`. `production-gates.yml:113` checks `*/index.ts` only; `tsconfig.json:22` excludes `supabase/functions`. `SOURCE` (`:54`) appears once, in the import. `expectTextOk` is declared `:164`, set `:722,:763`, read nowhere. Same at tip (client now `:877-959`).                       |
| F-EFL-03-003 / F-EFL-03-S003 (a)     | both    | confirmed (low, agreed)  | `lazywaitApi.ts:621-643` writes no `tid`, `pos_terminal_id`, `nearpay_terminal_id`; `Card_Number`, `Card_Type`, `transaction_uuid` are optional; `Lazywait_API_Reference.md:94-111` marks all required. Header `:41` and `:597` still say "Tap freeze". Unchanged at tip.                                                                                                                  |
| F-EFL-03-004 / F-EFL-03-S007         | both    | confirmed (low, agreed)  | Read side by side: `:353-364` delivery ASSUMED vs `:30-32` delivery ungated; `:435-437` "delivery stays BLOCKED (`delivery_schema_unconfirmed`)" while that string has no match in `lazywait.ts` (control: `missing_delivery_address` matches `:899`); `:439-442` "as pickup" vs `orderType: req.orderType`; `lazywaitApi.test.ts:265` title; `docs/LAZYWAIT.md:1377` at tip.         |
| F-EFL-03-005                         | first   | confirmed (low)          | Probe, gate on, pickup request with `delivery.fee 12.5` and extras `{is_paid:true,total:0,client_id:'OTHER',order_items:[]}`: payload gains `order_delivery_fee:12.5`, coordinates, `client_id:'OTHER'`, `order_items:[]`, `total:0`, `is_paid:true`. `SERVER_OWNED_ORDER_FIELDS` (`:177`) strips only four keys. The builder gates the fee on `isDelivery` (`lazywait.ts:1016`). Tip same. |
| F-EFL-03-006 / F-EFL-03-S006         | both    | confirmed (low, agreed)  | Probe: `delivery_address`, `order_details`, `customer_name`, `country_code`, `latitude` come back unchanged; `redactSecretsInString('Bearer abc+def/ghi==')` gives `Bearer ***+def/ghi==`. The second read adds that camelCase keys miss the lookup; probe confirms `customerPhone` and `customerEmail` are returned in clear while `customer_phone` becomes `***`.                         |
| F-EFL-03-007                         | first   | confirmed (info)         | Probe: `buildDeleteAddonRequest({addonId:'..'})` gives `/menu/addons/..`, which resolves to `/v1/menu/`; `'.'` resolves to `/v1/menu/addons/`; `buildUpdateOrderRequest` with `orderRef:'..'` resolves to `/v1/pos/`; `a/b` stays encoded. No caller. Tip same.                                                                                                                          |
| F-EFL-03-008 / F-EFL-03-S005         | both    | confirmed (low, agreed)  | Probe: `parseDeleteResponse` with `ok:false`, status 500, text `ok` gives `deleted:true`; status 404 with `{success:true}` gives `deleted:true`; `parseOrderResponse({order_ref:'',order_items:[]})` gives `ok:true` with null identity; `parseCatalogListResponse` on an HTML 502 body gives `ok:true` and zero records; `finalize` (`:859-868`) copies `validation.ok` into `valid`. |
| F-EFL-03-009 / F-EFL-03-S008 items 2-4 | both  | confirmed (low, agreed)  | Read `lazywaitApi.test.ts:616-628` (static `from` regex only, no positive control), `:635-660` (method in a list, path starts with `/`, count of a locally written 26-element array), `:695-698` (never calls `createOrder`). Test file identical at tip. The second read's item 5 (no 429/5xx/4xx `createOrder` cases in this file) stands as a coverage note.                         |
| F-EFL-03-010                         | first   | confirmed (info)         | `lazywaitApi.ts:694` writes `category_id`, `:703` `price_with_vat`; `Lazywait_API_Reference.md:225-262` shows the observed item with `menu_category_id`, `prices[].price` (VAT-exclusive) and records `category_id` absent. The write contract is undocumented, so whether the body is wrong stays suspected, as the first read said.                                                      |
| F-EFL-03-S001                        | second  | confirmed (medium)       | Pinned test `lazywaitBaseUrlWiring.test.ts:81-86` asserts `guard < reap`; pinned handler returns at `:35` and `:64-68` before the reaper RPC at `:147`. At the tip the test (`:81-93`) asserts the reverse and cites F-X09-002, and the handler runs the reaper first (`index.ts:128`, guard `:182-186`). Fixed since the pinned commit: yes. The first read missed it.                  |
| F-EFL-03-S003 (b), (c), (d)          | second  | confirmed (low)          | `older_than` appears in the repository only at `lazywaitApi.ts:655` (grep over `docs`, `supabase`, `src`, `apps`); the reference documents only `cancelation_reason` for void-all (`:49`) and lists `lookback` with no unit (`:42`). Test `:103-128` pins the stale payment shapes. The consequence in (b) stays suspected, as the second read said.                                       |
| F-EFL-03-S004                        | second  | confirmed (low)          | Probe with `isComped:true` and a zero total: `buildCreateOrderPayload(...).payload.order_details` is `*** COMPLIMENTARY / ضيافة ***`, `serializeCreateOrder(...).payload.order_details` is `undefined`. `CreateOrderRequest` has no `isComped`; the worker passes it (`lazywait-sync/index.ts:346`) and adds `order_payments` (`:539`). Unchanged at tip.                                  |
| F-EFL-03-S009                        | second  | confirmed (low)          | Probe: `buildUpdateOrderRequest({... orderItems:[{menuItemId:null, quantity:0, unitPrice:-5}]})` returns a body with those items and no refusal; `:537` merges `extraAssumedFields` over it. The coverage test passes `orderItems: []` as a good spec (`lazywaitApi.test.ts:641`). Unchanged at tip.                                                                                    |

Counts by finding id: both 7 pairs, first only 3
(F-EFL-03-005, -007, -010), second only 3 (F-EFL-03-S001, -S004, -S009), refuted
0, severity changes 0. The pairs are 001/S008, 002/S002, 003/S003, 004/S007,
006/S006, 008/S005 and 009/S008.

**Real findings the first read lacked.** All three stand under their F-EFL-03-S
ids, in `EFL-03.second.md`: F-EFL-03-S001 (medium; the reaper-ordering test
pinned the F-X09-002 defect), F-EFL-03-S004 (low; `isComped` and `order_payments`
dropped by the typed Create Order builder) and F-EFL-03-S009 (low; the update-order
builder has none of the create path's checks). The second read also adds sub-points
inside paired findings that the first read lacks and that I confirmed: the
`older_than` and `lookback` inventions (S003 b, c), the camelCase gap in redaction
(S006), the stale header at `:34-36`, the nonexistent `LazywaitV2Client` and the
"Tap freeze" wording (S007), and the unread `expectTextOk` flag (S002). Those stand
under S003, S006, S007 and S002.

**What the disagreements say about the package.** There is no disagreement on
severity or on the described effect in any of the seven pairs, and nothing was
refuted; the first read's probes reproduced exactly. The gaps run one way. The
first read treated the source-text ordering assertions as sound and, in its "What
held" list, said the test at `lazywaitApi.test.ts:184-199` means the two Create
Order builders "cannot drift". That sentence is wrong for `isComped` and
`order_payments` (S004), and the ordering assertions encoded a handler defect (S001),
which the first read could not see from inside this package because the defect
lives in a handler owned by EFL-05. The second read, in turn, did not give the
first read's gated-block finding (F-EFL-03-005: the gate bypasses the confirmed
builder's money and paid-flag rules), the dot-segment path point (-007) or the
product-write field-name mismatch (-010). The package is otherwise small and
inert: nothing deployed imports the 27-endpoint client, so every client-side
finding is latent, and the only live-relevant result is S001, already fixed at
the tip. The one weakness that survives at the tip and could pass CI unnoticed is
the wiring test's early-return assertion (F-EFL-03-001), which a one-line mutation
of the `lazywait-sync` guard defeats in both trees.
