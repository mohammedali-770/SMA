# EFL-01 second read: findings

Second, independent read of package EFL-01 (the Lazywait unit tests `supabase/functions/_shared/lazywait.test.ts`, 1285 lines, and the eight Lazywait response fixtures). Lenses: PLAN.md 5.1 on every line, 5.4 (POS area). The code under test (`_shared/lazywait.ts`, `lazywait-sync/index.ts`, `lazywait-webhook/index.ts`) was read where a test depends on it. Current tree: `auditcur3` at 50a2241.

Method: every line read from disk; the suite was run in a scratch copy outside the repository (115 of 115 pass on the pinned tree); nine mutants of `lazywait.ts` were applied to that copy to see which the suite detects (survivors: IP-literal branches, `timingSafeEqual` length guard, signature `toLowerCase`, deadline `>=`, `00` prefix, leading-zero strip, negative tolerance; killed: trailing-dot host). Two probes ran the pinned and current builders on hostile inputs.

Independence: no file under `results/` other than the two this read writes was opened or read. One `ls` of the `results/` directory was issued by mistake while creating folders; its output was discarded unread.

Not verified: Deno behaviour of `fetch` for a URL with credentials (probes ran under Node), whether the POS ticket printer honours a newline inside `order_details`, and whether Deno strips `Authorization` on a cross-origin redirect.

### F-EFL-01-S001 The HMAC and sync-secret comparison `timingSafeEqual` has no direct test, and removing its length guard leaves all 115 tests green

- Severity: medium
- Aspect: X12 Tests, X05 Authentication
- Where: `supabase/functions/_shared/lazywait.test.ts:847-863` (the only webhook-signature tests); code at `supabase/functions/_shared/lazywait.ts:1049-1054` (`timingSafeEqual`) and `:1062-1071` (`verifyWebhookSignature`); callers `supabase/functions/lazywait-webhook/index.ts:62` and `supabase/functions/lazywait-sync/index.ts:50`
- Effective: yes (the missing test is real today; the production code is currently correct)
- What is wrong: `timingSafeEqual` is the only thing deciding whether a request to two internet-reachable functions (`verify_jwt = false`) is authentic: the Lazywait webhook (HMAC) and the sync trigger (`x-sync-secret`). Its first line, `if (a.length !== b.length) return false;`, is what stops a prefix of the expected value from matching, because the loop runs over `a.length` only. No test calls `timingSafeEqual` directly, and the signature tests use one wrong signature of the correct length and one of length 3 against a different secret, so a prefix of the genuine signature is never tried.
- Evidence: `lazywait.ts:1050` `if (a.length !== b.length) return false;` then `for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);`. Test file `:857-862` tests `bad` (a full-length HMAC under another secret), `null`, and `verifyWebhookSignature([body], 'abc', '')` (empty secret, so it returns false at line 1065 before any comparison). Mutation run in a scratch copy: with the length line deleted the suite reports `Tests 115 passed (115)`. Probe on the same mutant, `[verify(prefix of 1 char), verify(prefix of 8 chars), verify(full), timingSafeEqual('ab','abcd'), timingSafeEqual('','')]`: real code gives `[false,false,true,false,true]`, mutant gives `[true,true,true,true,true]`. Grep for `timingSafeEqual` over the pinned tests finds only `moyasar.test.ts`, `paymentWiring.test.ts` and `authHook.test.ts`, which cover other copies of the function.
- How to reproduce or confirm: copy `lazywait.ts`, the test and `lazywait-sync/index.ts` to a scratch folder, delete the length line, run vitest on the test file (115 pass); then call `verifyWebhookSignature([body], expectedHex.slice(0, 1), secret)`.
- Impact: a later edit (a refactor to share one helper, a micro-optimisation) that drops the guard would let an attacker pass the webhook check by guessing one hex character (1 in 16) or the sync gate by guessing one character, and CI would stay green. A forged webhook can rewrite POS status on real orders; a passed sync gate lets anyone trigger the worker that creates kitchen tickets.
- Confidence: confirmed (mutation and probe executed locally)
- Suggested fix: add direct tests for `timingSafeEqual` (equal, different length, prefix, empty) and a prefix-signature and upper-case-signature case for `verifyWebhookSignature`.
- Live step implied: none
- Fixed since the pinned commit: no. Current `lazywait.test.ts:903-917` is unchanged and `lazywaitSweepsWiring.test.ts:35,42` only pins the call order of the secret check, not its behaviour; current code at `lazywait.ts:1090-1095`.

### F-EFL-01-S002 The base-URL allowlist tests cannot tell the IP-literal rejection from the allowlist, and several URL shapes are not tested

- Severity: low
- Aspect: X12 Tests, X10 Input handling (SSRF)
- Where: `supabase/functions/_shared/lazywait.test.ts:1262-1273` (internal and metadata destinations), `:1244-1285`; code `supabase/functions/_shared/lazywait.ts:228-247` (`isAllowedLazywaitHost`)
- Effective: yes (test gap)
- What is wrong: every host in the "internal and metadata destinations" test (169.254.169.254, 127.0.0.1, localhost, the decimal and hex forms, `[::1]`) is also not under `lazywait.com`, so the allowlist alone rejects it. The three IP-literal regex lines are therefore dead for any configuration the tests build, and they are the only defence if `LAZYWAIT_ALLOWED_HOSTS` is ever set to an address or a short suffix. That environment path (`Deno?.env`) is undefined under Node, so it is never executed by the suite. The suite also has no case for a URL with credentials, a non-default port, a fragment or query in the base, or a backslash.
- Evidence: mutant that deletes `lazywait.ts:235-237`: `Tests 115 passed (115)`. Mutant that drops the trailing-dot strip is killed (1 failure), so the suite does exercise some of this function. Test at `:1263-1270` lists only hosts outside `lazywait.com`.
- How to reproduce or confirm: scratch copy, delete the three `if (/^...` lines, run the test file.
- Impact: low today (the allowlist is the load-bearing control and is tested); the untested branches would silently stop protecting if the allowlist is widened by environment variable.
- Confidence: confirmed
- Suggested fix: a test that sets `globalThis.Deno = { env: { get: ... } }` with an extra host that is an IP or a bare TLD-like suffix and asserts it is still refused; cases for credentials, port and fragment.
- Live step implied: none
- Fixed since the pinned commit: no (same code at current `lazywait.ts:228-247`; SSRF tests now at current `lazywait.test.ts:1300-1340`).

### F-EFL-01-S003 A base URL with embedded credentials passes the validator, then `fetch` throws, and a real order is classified as needing manual confirmation

- Severity: low
- Aspect: X09 Concurrency and reliability, X10 Input handling
- Where: `supabase/functions/_shared/lazywait.ts:176-213` (`resolveLazywaitBaseUrl`), `:1140-1208` (`lazywaitFetch`), `:317-352` (`classifyCreateOrderResult`); no test in `lazywait.test.ts:1024-1285`
- Effective: yes in Node (confirmed); unknown in Deno
- What is wrong: the resolver accepts any well-formed https URL on an allowed host, including `https://user:pw@<allowed host>/v1`. The WHATWG `fetch` rejects a URL that includes credentials with a `TypeError` before any byte is sent. `lazywaitFetch` turns every thrown error into `status: 0`, which `classifyCreateOrderResult` reads as ambiguous (`confirmation_required`). That is the exact failure the resolver's own comment says it exists to prevent ("a mistyped host would mark real customer orders as needing manual confirmation"). Under Node the error text contains the typed credentials; it is returned in `error` and the worker stores `safeErr(res.error)` in `orders.sync_last_error` (`lazywait-sync/index.ts:825-828`, which redacts only `Bearer` tokens).
- Evidence: probe with the pinned and the current module: `resolveLazywaitBaseUrl('https://user:pw@apiv2-dev.lazywait.com/v1')` returns `{ok:true, baseUrl:'https://user:pw@apiv2-dev.lazywait.com/v1'}` in both. `lazywaitFetch` then returns `status: 0` with `error` = `Request cannot be constructed from a URL that includes credentials: https://user:pw@.../pos/orders/create?client_id=C`, and `classifyCreateOrderResult` gives `{kind:'ambiguous', reason:'network_error', confirmationReason:'connection'}`. The current tree adds `classifyConnectFailure`, which returns null for this error (no code, no marker), so it stays ambiguous.
- How to reproduce or confirm: scratch vitest calling the two functions as above (no network is used; the throw happens before connecting).
- Impact: an administrator who pastes a credentialed URL into the integration card stops all POS sync into `confirmation_required` with the credential text in logs. Requires an admin write; no customer can cause it.
- Confidence: confirmed for Node; Deno's `fetch` may instead apply basic auth, which would settle it either way
- Suggested fix: reject a URL with `username` or `password` (and, if wanted, a fragment or query) in the resolver, and add the test.
- Live step implied: none
- Fixed since the pinned commit: no (current `lazywait.ts:176-213` unchanged).

### F-EFL-01-S004 The customer's order note is forwarded to the kitchen ticket without a label (pinned tree), and the later label can still be defeated by a newline

- Severity: medium
- Aspect: X10 Input handling, X02 Money path (comped label)
- Where: `supabase/functions/_shared/lazywait.ts:938-945` (`order_details`), `:665-667` (`composeItemDetails`); tests that pin the unlabelled behaviour: `supabase/functions/_shared/lazywait.test.ts:73,146,152,164-166,184,672,687`
- Effective: yes in the pinned tree; partly in the current tree
- What is wrong: `order_details` is system text (the comp label, the `DELIVER TO` line) joined with the customer's own free-text note by an em dash. In the pinned tree the note is copied verbatim, so a customer can type the exact comp marker or a `DELIVER TO: somewhere else` line and it prints indistinguishably from the system's own. Only length is bounded (280 characters for the order note, 140 for an item note); newlines and bidi controls are not stripped by `order_note_normalized`, which trims whitespace only.
- Evidence: pinned `lazywait.ts:938-944` builds `[comp label, delivery line, orderNote].filter(Boolean).join(' — ')`. Probe, note `x\n*** COMPLIMENTARY / ضيافة ***` plus a right-to-left override, `isComped: false`: pinned `order_details` is `x\n*** COMPLIMENTARY / ضيافة ***` (marker unlabelled); current is `ملاحظة العميل / CUSTOMER NOTE: x\n*** COMPLIMENTARY / ضيافة ***` (marker on its own line with no label in front of it). The tests at `:152` and `:164-166` assert the verbatim pass-through.
- How to reproduce or confirm: scratch vitest calling `buildCreateOrderPayload` from both trees with the note above. Whether the POS printer breaks the line at a newline needs a printed ticket and is unknown.
- Impact: on a cash order a cashier or driver reading quickly can take the forged marker for the system's, so the cost lands on the branch. The customer can only affect their own order.
- Confidence: confirmed for the pinned pass-through; suspected for the newline bypass (needs a printed ticket)
- Suggested fix: collapse newlines and strip control and bidi characters from the note before it is placed on the ticket, in addition to the label.
- Live step implied: a worker deploy if the sanitiser lands in `_shared/lazywait.ts`
- Fixed since the pinned commit: partly (current `lazywait.ts:581-600` adds `CUSTOMER_NOTE_LABEL` and applies it at `:705` and `:984`; newlines and bidi controls are still not stripped).

### F-EFL-01-S005 Comments in the test and its code say `is_paid` is never sent, contradicting the worker-wiring test in the same file

- Severity: low
- Aspect: Truth of comments (lens 8), X17 Documentation truth
- Where: `supabase/functions/_shared/lazywait.test.ts:376-377`; `supabase/functions/_shared/lazywait.ts:462-466` and `:998-1000`; `docs/integrations/Lazywait_API_Reference.md:193`
- Effective: no (comment and document only)
- What is wrong: `lazywait.test.ts:376-377` says `is_paid` "remains the CLAUDE.md §6 signal reserved for the owner" and the builder comments say the live worker "deliberately does not set it". The same test file at `:805-822` records that since 2026-11-19 the worker sets `isPaid` through `posIsPaidFlag` for a captured payment, and asserts it.
- Evidence: `lazywait.test.ts:805-807` "Changed 2026-11-19 ... The worker now sets is_paid, and ONLY through posIsPaidFlag"; `lazywait.ts:462-464` "the live worker deliberately does not set it"; `Lazywait_API_Reference.md:193` "supported by the builder; **not wired** to the live worker".
- How to reproduce or confirm: read the quoted lines.
- Impact: an operator or auditor reading the builder believes a card order can never be marked paid at the POS.
- Confidence: confirmed
- Suggested fix: update the three comments and the table row.
- Live step implied: none
- Fixed since the pinned commit: partly (the reference's own line 209 was corrected on 2026-11-24; line 193 of the same file, current `lazywait.test.ts:433` and current `lazywait.ts:1039` still carry the old wording).

### F-EFL-01-S006 Three assertions in the test file cannot fail in the case they claim to guard

- Severity: low
- Aspect: X12 Tests
- Where: `supabase/functions/_shared/lazywait.test.ts:154`, `:608`, `:828-831`
- Effective: yes
- What is wrong: `:154` is `expect(without.ok && 'order_details' in without.payload).toBe(false)`; if the builder blocks, `without.ok` is false and the expression is false, so it passes. `:608` has the same shape for the first `is_paid` expectation. `:829` takes `workerSrc.slice(workerSrc.indexOf('const reqMeta'))`; if that text is renamed, `indexOf` returns -1 and `slice(-1)` is the last character, which cannot match `/phone|cell|customer_name/`, so the test passes with no check done. It also reads only 200 characters after the match.
- Evidence: the three quoted expressions (`:154`, `:608`, `:829-830`). Pinned worker defines `const reqMeta = { order_items_count: ..., branch_id: ... };` once, at `lazywait-sync/index.ts:568`.
- How to reproduce or confirm: reason from the code; for `:829` rename the constant in a scratch copy.
- Impact: low; these are secondary assertions and neighbouring tests would usually fail first, but the phone-in-logs check is the only guard on personal data in the request log metadata.
- Confidence: confirmed (logic), the rename case not executed
- Suggested fix: assert `r.ok` first; assert `indexOf` is not -1.
- Live step implied: none
- Fixed since the pinned commit: no (current `lazywait.test.ts:154,664,885`).

### F-EFL-01-S007 The catalog fixtures do not have the shape Production returns, so the parse tests prove little about real responses

- Severity: info
- Aspect: X12 Tests, X11 Client and server contracts
- Where: `supabase/functions/_shared/__fixtures__/lazywait/items.json:3-14`; consumed by `supabase/functions/_shared/lazywaitApi.test.ts:404-412`
- Effective: yes
- What is wrong: `docs/integrations/Lazywait_API_Reference.md` records that every Production price row carries `price` (VAT-exclusive), that an item names its category with `menu_category_id`, and that price rows use `names{en,ar}`. The fixture has prices with `name`, `price_with_vat` and `price_excl_vat` and no `price`, and an item with `category_id`. `price_excl_vat` is this repository's own normalised name, not a Lazywait key. The one assertion on items reads `name_ar` and `prices.length`.
- Evidence: fixture lines `"category_id": "CAT_MAIN"`, `{ "price_id": "PR_SINGLE", "name": "Single", "price_with_vat": 28.75, "price_excl_vat": 25 }`; reference doc lines 241-256 "The price key is `price`" and "An item names its category `menu_category_id`". The real-shape cases live in `lazywaitCatalog.test.ts`, not in this fixture set. Other fixtures contain no personal data or secrets (checked: only placeholder names and ids).
- How to reproduce or confirm: compare the fixture with the reference document.
- Impact: none by itself; a parser regression on the real `price` key would not be caught by the tests that use this fixture.
- Confidence: confirmed
- Suggested fix: rebuild `items.json` from a redacted real response, or label it as synthetic and point to the real-shape tests.
- Live step implied: none
- Fixed since the pinned commit: no (fixtures identical in the current tree).

### F-EFL-01-S008 `round2` mis-rounds half-cent values at larger magnitudes, and the tests pin only values that happen to work

- Severity: info
- Aspect: Money and time (lens 7)
- Where: `supabase/functions/_shared/lazywait.ts:1023-1025`; tests `lazywait.test.ts:451-461,603,886-891`
- Effective: no in practice (every money input is `numeric(10,2)`, so no three-decimal value reaches it)
- What is wrong: `Math.round((n + Number.EPSILON) * 100) / 100` does not correct the representation error once `n` is larger than a few units. Tests choose 25.005 and 28.005, which round up correctly.
- Evidence: node, same expression: `1.005 -> 1.01`, `28.005 -> 28.01`, `25.005 -> 25.01`, `10.075 -> 10.07` (expected 10.08).
- How to reproduce or confirm: run the expression in node.
- Impact: none today; relevant only if a non-two-decimal amount ever feeds the POS payload.
- Confidence: confirmed
- Suggested fix: round on integer halalas or use a string-decimal helper; add a failing case such as 10.075.
- Live step implied: none
- Fixed since the pinned commit: no (current `lazywait.ts:1064`).

### F-EFL-01-S009 The claim that the SQL retry schedule mirrors the TypeScript one has no test; the stale-timeout test checks a range, not the RPC default

- Severity: low
- Aspect: Dead and duplicate code (lens 9), X20 Drift
- Where: `supabase/functions/_shared/lazywait.test.ts:923-928,984-1012`; code `supabase/functions/_shared/lazywait.ts:58-64,66-74,354-373`; SQL `public.pos_next_attempt_at` in the 2026-07-21 confirmation-lifecycle migration
- Effective: yes (test gap); the values do agree today
- What is wrong: the source says the SQL helper "mirrors this exactly" and that the stale timeout "must match the RPC default". The tests pin the TypeScript constants (`[0,1,3,6,9]`, 5 attempts, 10 minutes) and assert `5 <= STALE_SYNC_TIMEOUT_MINUTES <= 10`, not equality with `reap_stale_lazywait_syncs(p_timeout_minutes default 10)`. No test under `supabase/tests` references `pos_next_attempt_at`.
- Evidence: SQL `when p_attempt = 2 then p_started_at + interval '1 minute'` ... `else p_started_at + interval '9 minutes'` matches offsets 1, 3, 6, 9; `reap_stale_lazywait_syncs(p_timeout_minutes integer default 10, p_max_attempts integer default 5)`. Grep of `supabase/tests` for `pos_next_attempt_at` finds nothing.
- How to reproduce or confirm: grep as above.
- Impact: the two schedules can drift unnoticed; the reaper and the worker would then disagree on when a retry is due.
- Confidence: confirmed
- Suggested fix: a SQL suite that evaluates the function for attempts 1 to 6 against the TypeScript constants.
- Live step implied: none
- Fixed since the pinned commit: no.
