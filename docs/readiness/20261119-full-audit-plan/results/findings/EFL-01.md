# EFL-01 findings: Lazywait fixtures and `lazywait.test.ts`

Package files, all read in full from disk at the pinned tree (blobs recomputed
with `git hash-object`, all equal to `ledger.tsv`): the eight JSON fixtures under
`supabase/functions/_shared/__fixtures__/lazywait/` (each 1-last) and
`supabase/functions/_shared/lazywait.test.ts` (1-330, 331-660, 661-980,
981-1285).

All nine files are test-only. The fixtures are imported only by
`supabase/functions/_shared/lazywaitApi.test.ts:28-35` (grep of
`__fixtures__/lazywait` over every `.ts`, `.mjs` and `.json` file found those
eight imports and nothing else). The audit question for this package is
therefore whether each test can fail when the code it names is wrong, and
whether the fixtures model what the POS actually sends.

Method. Lenses §5.1 on every line and §5.4 (POS). Executed, local only:

- `npx vitest run supabase/functions/_shared/lazywait.test.ts supabase/functions/_shared/lazywaitApi.test.ts`:
  2 files, 167 tests, all pass (115 of them in `lazywait.test.ts`).
- Every assertion read against the code it exercises in
  `supabase/functions/_shared/lazywait.ts` (EFL-02) and, for the source-contract
  block, `supabase/functions/lazywait-sync/index.ts` (EFL-05).
- One clone of `sma_chain_template` (`audit_efl_01_1`, dropped afterwards) to
  read `public.pos_next_attempt_at`. Its offsets (attempt 1 at +0, 2 at +1, 3
  at +3, 4 at +6, 5 or more at +9 minutes) equal `POS_RETRY_OFFSETS_MIN` as
  `computePosNextAttempt` indexes it, so the "mirrors the SQL helper" claim at
  `lazywait.ts:356` holds for the offsets. The SQL helper has no deadline; the
  TypeScript one adds it.
- A Node script against the worker source to mutate the `reqMeta` check
  (F-EFL-01-001), and a Node probe of `lazywait.ts` (copied to scratch) for the
  backoff ceiling and the allowlist extension (F-EFL-01-004, F-EFL-01-006).

What held, so it is not re-examined later: the payload tests pin the contract
fields of `Lazywait_API_Reference.md:120-140` (`customer_cell` local, never
E.164; `names` as an object; `order_delivery_fee`, not `delivery_fee`); the
add-on decomposition invariant (`price + sum(addons) = unit price`) is asserted
at `:236` and `:528`; the delivery block refuses a ticket with no address
(`:293-300`); `shouldResendCreateOrder` refuses a resend once a ref is stored
(`:894-896`); `classifyCreateOrderResult` treats 429 as the only safe retry and
status 0, 5xx and a 2xx without a ref as ambiguous (`:946-981`); the base-URL
tests refuse blank, malformed, non-https, IP-literal, localhost and
suffix-confusion hosts (`:1024-1124`, `:1244-1285`); `lazywaitFetch` is shown
to issue no request on a config fault and to throw rather than return status 0
(`:1126-1156`). The webhook HMAC is checked against Node's own `createHmac`
(`:851-855`), and the empty-secret case is refused before any HMAC is computed
(`lazywait.ts:1065`).

### F-EFL-01-001 The "never logs the customer phone" source check cannot fail on a rename and misses a payload spread

- Severity: low
- Aspect: tests, data
- Where: `supabase/functions/_shared/lazywait.test.ts:828-831`; `supabase/functions/lazywait-sync/index.ts:568`
- Effective: yes
- What is wrong: The test takes `workerSrc.slice(workerSrc.indexOf('const reqMeta'))` and checks the first 200 characters for `phone|cell|customer_name`. If `const reqMeta` is renamed or removed, `indexOf` returns -1, `slice(-1)` is the last character of the file, and the test passes. It also passes when `reqMeta` spreads the whole payload, which carries `customer_cell`, `customer_name`, `customer_id` and `delivery_address`, because the regex looks for field names written in the object literal, not for what the object contains.
- Evidence: `lazywait.test.ts:829` `const reqMeta = workerSrc.slice(workerSrc.indexOf('const reqMeta'));` and `:830` `expect(reqMeta.slice(0, 200)).not.toMatch(/phone|cell|customer_name/);`. Worker today, `index.ts:568`: `const reqMeta = { order_items_count: mappedItems.length, branch_id: built.payload.branch_id };`, logged at `:596, :619, :633, :655, :672` as `p_request`. Mutation script output: `original passes: true`, `renamed (indexOf=-1) passes: true indexOf: -1`, `spread payload (logs customer_cell etc) passes: true`.
- How to reproduce or confirm: Copy `lazywait-sync/index.ts` to a scratch path, replace `const reqMeta = { order_items_count` with `const reqMeta = { ...built.payload, order_items_count`, and evaluate the test's expression against it: it still passes.
- Impact: The code is correct today: `reqMeta` holds a count and a branch id only. The test gives less protection than its name claims, so a later edit that writes the customer's phone and address into `integration_sync_logs.request` would pass CI.
- Confidence: confirmed by mutation.
- Suggested fix: Assert that the anchor is found (`indexOf >= 0`), and pin the exact key set of `reqMeta` (or extract it to a pure function and test its output) rather than scanning text for field names.
- Live step implied: none.

### F-EFL-01-002 Tests pin helpers that no deployed path uses, under titles that read as live retry behaviour

- Severity: low
- Aspect: dead code, tests, truth of names
- Where: `supabase/functions/_shared/lazywait.test.ts:834-845`, `:865-873`, `:904-921`, `:1189-1197`; `supabase/functions/_shared/lazywait.ts:44` (`MAX_SYNC_ATTEMPTS`), `:259` (`classifyLazywaitError`), `:1080` (`computeBackoffMs`), `:1110` and `:1190` (`retryAfterMs`)
- Effective: no (the helpers are exported but not called by any function)
- What is wrong: `classifyLazywaitError`, `computeBackoffMs` and `MAX_SYNC_ATTEMPTS` have no caller outside `lazywait.ts` and its tests. `parseRetryAfterMs` runs inside `lazywaitFetch`, but nothing reads the `retryAfterMs` it fills in. The deployed worker classifies with `classifyCreateOrderResult` and schedules with `computePosNextAttempt` and `MAX_POS_ATTEMPTS = 5`. Even so, the tests describe the dead helpers as the retry behaviour: `:866` "is exponential (30s,60s,120s…), capped at 1h" and `:1190` "classifyLazywaitError is unchanged — status 0 is still retryable network_error". On the live path, status 0 is ambiguous and is never retried (`:1199-1204`). Two attempt ceilings coexist, 8 and 5.
- Evidence: A grep for `\bclassifyLazywaitError\b`, `\bcomputeBackoffMs\b`, `\bMAX_SYNC_ATTEMPTS\b` and `\bretryAfterMs\b` over `supabase`, `src`, `apps` and `scripts`, test files excluded, finds only `lazywait.ts` lines, plus `accountDeletion.ts:77`, which is a different, local `computeBackoffMs`. The same search works on a known positive: `computePosNextAttempt` is found in `lazywait-sync/index.ts`.
- How to reproduce or confirm: `grep -rn "\bclassifyLazywaitError\b" --include=*.ts supabase | grep -v test.ts`.
- Impact: A reader, or a later auditor, can take the 30 s to 1 h exponential backoff and the "status 0 is retryable" rule as how kitchen tickets are retried. They are not, and acting on that belief while debugging a stuck order would mislead. No runtime effect.
- Confidence: confirmed for the source tree; whether another repository imports these exports is out of scope.
- Suggested fix: Remove the dead helpers and their tests, or mark them as unused in both places, and keep one attempt ceiling.
- Live step implied: none (a code change; a function redeploy only if `lazywait.ts` changes).

### F-EFL-01-003 Test comment says `is_paid` is never sent, while the same file pins that the worker now sends it

- Severity: low
- Aspect: truth of comments
- Where: `supabase/functions/_shared/lazywait.test.ts:376-379`, contradicted by `:805-822`; the same stale claim is in `supabase/functions/_shared/lazywait.ts:461-465` and `:998-1000` (EFL-02)
- Effective: yes (comment only; the assertion itself is correct)
- What is wrong: `:376-377` reads "NEVER sent: a percentage could invite the POS to recompute subtotal x 1.15, and is_paid remains the CLAUDE.md §6 signal reserved for the owner." Since #503 the worker sets `is_paid` through `posIsPaidFlag` for a card order with a captured payment, and `:805-807` says so: "The worker now sets is_paid, and ONLY through posIsPaidFlag". The assertion at `:379` checks only the builder's default, with no `isPaid` passed, and stays true. The comment is false about the system.
- Evidence: `lazywait-sync/index.ts:247` `const posIsPaid = posIsPaidFlag(` and `:347` `isPaid: posIsPaid,`; `lazywait.ts:962` `if (typeof input.isPaid === 'boolean') payload.is_paid = input.isPaid;`; `lazywait.ts:462-463` "the live worker deliberately does not set it". `git log` on the test file shows #503, #508 and #509 as its latest changes.
- How to reproduce or confirm: Read the three locations side by side.
- Impact: An operator or developer who trusts the comment would believe the POS is never told an order is paid, and could misjudge what a cashier sees on a card order.
- Confidence: confirmed.
- Suggested fix: Reword the comment: the builder omits `is_paid` unless the caller passes it, and the worker passes it only through `posIsPaidFlag`. Make the same correction in `lazywait.ts`.
- Live step implied: none.

### F-EFL-01-004 The `LAZYWAIT_ALLOWED_HOSTS` extension of the SSRF allowlist has no test

- Severity: low
- Aspect: tests, authorization (outbound token)
- Where: `supabase/functions/_shared/lazywait.test.ts:1244-1285`; `supabase/functions/_shared/lazywait.ts:239-246` (`isAllowedLazywaitHost`)
- Effective: yes
- What is wrong: The allowlist that guards where the POS Bearer token can be sent has two parts: the built-in `lazywait.com` and an environment extension read via `globalThis.Deno?.env`. No test stubs `Deno`. Under Vitest, `Deno` is undefined, so `extra` is always empty and the extension branch never runs. Entries are not validated: a single-label entry such as `com` admits every `.com` host.
- Evidence: A grep for `stubGlobal('Deno'` finds it in `apiKeys.test.ts:33`, `moyasarHttp.test.ts:28`, `paymentSyncKick.test.ts:21` and `rest.test.ts:46`, but not in `lazywait.test.ts`. Probe output: with no `Deno`, `https://attacker.com/v1` gives `{"ok":false,"reason":"lazywait_base_url_host_not_allowed"}`; with `LAZYWAIT_ALLOWED_HOSTS=com` it gives `{"ok":true,"baseUrl":"https://attacker.com/v1"}`.
- How to reproduce or confirm: In a Vitest case, `vi.stubGlobal('Deno', { env: { get: () => 'com' } })`, then call `resolveLazywaitBaseUrl('https://attacker.com/v1')`.
- Impact: Setting the variable needs deploy-level access, so this is not reachable from the admin console. The risk is a future change to the extension, or a careless value, that no test catches.
- Confidence: confirmed (the test gap); the validation weakness belongs to EFL-02.
- Suggested fix: Add cases with `Deno` stubbed: an extra host is accepted, a suffix lookalike of it is refused, and an entry without a dot is ignored.
- Live step implied: none.

### F-EFL-01-005 The items fixture models an item shape the reference says Production does not send

- Severity: low
- Aspect: tests, inputs
- Where: `supabase/functions/_shared/__fixtures__/lazywait/items.json:6`, `:9-10`, `:13`; `docs/integrations/Lazywait_API_Reference.md:229-262`
- Effective: yes (test input only)
- What is wrong: The reference records the Production item shape as observed on 2026-08-24: `menu_category_id` ("`category_id` is absent from every item"), price key `price` (VAT-exclusive, "not `price_with_vat` / `price_excluding_vat` / `net_price`"), and tiers carrying `names{en,ar}`. The fixture uses `category_id`, prices keyed `price_with_vat` / `price_excl_vat` with no `price`, a tier `name` string, and a top-level `price` on `IT_JUICE`.
- Evidence: `items.json:6` `"category_id": "CAT_MAIN"`; `:9` `{ "price_id": "PR_SINGLE", "name": "Single", "price_with_vat": 28.75, "price_excl_vat": 25 }`; reference `:255` "The price key is **`price`**, not `price_with_vat`". `lazywaitApi.test.ts:404-408` asserts only `name_ar` and `prices.length`.
- How to reproduce or confirm: Compare the two shapes side by side.
- Impact: The typed-client parse test passes on a shape the live POS does not return, so it gives no assurance about category or price handling. `lazywaitCatalog.test.ts` (EFL-04) does exercise `menu_category_id`, so the import path is not left untested.
- Confidence: confirmed against the repository's own reference. The live response was not re-read.
- Suggested fix: Rebuild the fixture from the recorded Production shape, synthetic ids kept, and assert the price and category fields from it.
- Live step implied: none.

### F-EFL-01-006 Two test titles claim more than they assert

- Severity: info
- Aspect: truth of names, tests
- Where: `supabase/functions/_shared/lazywait.test.ts:866-872`, `:924-927`
- Effective: yes
- What is wrong: `:924` "is a safe 5–10 min lease window, longer than the worker network budget" asserts only `5 <= STALE_SYNC_TIMEOUT_MINUTES <= 10`; nothing compares it with the worker's budget (two Create Order POSTs at `timeoutMs: 15000`, `lazywait-sync/index.ts:543, :549`, plus the other calls in the tick). `:866` "capped at 1h" passes only with the jitter neutralised: the real upper value is 1 h plus 20 %.
- Evidence: Probe `computeBackoffMs(8, () => 0.9999)` returned 4319856 ms, about 72 minutes.
- How to reproduce or confirm: Call `computeBackoffMs(MAX_SYNC_ATTEMPTS, () => 0.9999)`.
- Impact: None at runtime; `computeBackoffMs` is unused (F-EFL-01-002) and 10 minutes is far above 30 s of network time.
- Confidence: confirmed.
- Suggested fix: Assert the comparison the title states, or retitle.
- Live step implied: none.

## Could not verify

- Whether the real Create Order success body matches `create_order_success.json`: the reference does not record the response shape, and the POS was not contacted (§1 rule 2).
- Whether Deno's `fetch` strips `Authorization` when an allowed `lazywait.com` host redirects to another origin. `lazywaitFetch` uses the default `redirect: 'follow'` (`lazywait.ts:1165-1177`), and no test in this file covers redirects. Left to EFL-02 and X07.
- Live `base_url` (the comment at `:1017-1022` says the pilot posts to the dev host): a live fact, not read.

## Reconciliation

Reconciled by a third reader who opened the code again. Pinned tree `auditplan`, current tree `auditcur3` (50a2241). The `lazywait.test.ts` suite passes 115 of 115 on the pinned tree in a scratch copy outside the repository. Mutants and probes below were run in that scratch copy, never in the tree. No first-read finding was refuted. One severity changed: F-EFL-01-005 is downgraded from low to info, agreeing with the second read.

| id                                | made by                  | outcome                            | one-line evidence                                                                                                                                                                                                                                                                                                                                                         |
| --------------------------------- | ------------------------ | ---------------------------------- | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F-EFL-01-001 and F-EFL-01-S006    | both (S006 covers three) | confirmed, low in both             | `lazywait.test.ts:829` `workerSrc.slice(workerSrc.indexOf('const reqMeta'))` passes at index -1; `:154` and `:608` read `x.ok && ...`, false when the builder blocks. Present at current `lazywait.test.ts:885`, `index.ts:647`.                                                                                                                                           |
| F-EFL-01-002                      | first only               | confirmed, low                     | Grep for the four names outside tests finds only `lazywait.ts` and an unrelated local `accountDeletion.ts:77`; the known positive `computePosNextAttempt` is found at `lazywait-sync/index.ts:607`. Still true at current `lazywait.ts:44,259,1121`.                                                                                                                      |
| F-EFL-01-003 and F-EFL-01-S005    | both                     | confirmed, low in both             | `lazywait.test.ts:376-377` "is_paid remains the CLAUDE.md §6 signal" against `:805-807` "The worker now sets is_paid" and `lazywait-sync/index.ts:247,347`. Still present at current `lazywait.test.ts:432-433`, `lazywait.ts:479` and `Lazywait_API_Reference.md:193`. Disagreement on `Effective`: first says yes, second says no; it is a comment, so "no" is right. |
| F-EFL-01-004                      | first only               | confirmed, low                     | No `stubGlobal('Deno'` in `lazywait.test.ts`; the same grep hits `apiKeys.test.ts`. Probe with `Deno.env` returning `com`: `https://attacker.com/v1` goes from `host_not_allowed` to `ok:true`. Still untested at current (`lazywait.ts:240`).                                                                                                                              |
| F-EFL-01-005 and F-EFL-01-S007    | both                     | downgraded, low to info            | Fixture `items.json:6,9` carries `category_id` and `price_with_vat`, the reference `:255,:257` says `price` and `menu_category_id`; the fixture is identical at current. Real-shape cases exist at `lazywaitCatalog.test.ts:178-200`, so no path is left untested. Info is the right level.                                                                                  |
| F-EFL-01-006                      | first only               | confirmed, info                    | `computeBackoffMs(MAX_SYNC_ATTEMPTS, () => 0.9999)` returned 4319856 ms, about 72 minutes, against the title "capped at 1h"; the range-only lease test is at `:924-927`. Still present at current `lazywait.test.ts:922,980`.                                                                                                                                              |
| F-EFL-01-S001                     | second only              | confirmed, medium                  | Deleting `if (a.length !== b.length) return false;` (`lazywait.ts:1050`) leaves `Tests 115 passed (115)`, and a 1-char and an 8-char signature prefix then both verify true. Other `timingSafeEqual` tests cover other modules' copies. Still unfixed at current `lazywait.ts:1091`.                                                                                         |
| F-EFL-01-S002                     | second only              | confirmed, low                     | Deleting the three IP-literal lines (`lazywait.ts:235-237`) leaves 115 of 115 passing; every host in `:1263-1270` is already outside `lazywait.com`. Related to F-EFL-01-004: the same untested `Deno.env` path is what would expose them.                                                                                                                                  |
| F-EFL-01-S003                     | second only              | confirmed (Node), low              | `resolveLazywaitBaseUrl('https://user:pw@apiv2-dev.lazywait.com/v1')` returns `ok:true`. Node `fetch` throws "cannot be constructed from a URL that includes credentials", `lazywaitFetch` maps that to status 0, and `classifyCreateOrderResult` gives `ambiguous` / `connection`. `safeErr` redacts only `Bearer`. Deno behaviour unknown. No credential check at current. |
| F-EFL-01-S004                     | second only              | confirmed, medium (pinned)         | Pinned `lazywait.ts:938-944` joins the note unlabelled; a note `x\n*** COMPLIMENTARY / ضيافة ***` is emitted verbatim (probe), tests `:152,:164-166` pin the pass-through, and `order_note_normalized` only trims the ends. Current adds `CUSTOMER_NOTE_LABEL` (`lazywait.ts:581-600`), so the pinned flaw is fixed; the interior-newline residual remains and is unverified. |
| F-EFL-01-S008                     | second only              | confirmed, info                    | Same expression in node: `1.005 -> 1.01`, `10.075 -> 10.07`. `lazywait.ts:1023-1025`, unchanged at current `:1064`. Inputs are `numeric(10,2)`, so no runtime effect.                                                                                                                                                                                                    |
| F-EFL-01-S009                     | second only              | confirmed, low                     | Grep of `supabase/tests` for `pos_next_attempt_at` finds nothing, while the known positive `reap_stale_lazywait_syncs` is found in `lazywait_confirmation_lifecycle_test.sql`. SQL offsets (`the lazywait_confirmation_lifecycle migration, lines 439-442`) match `[0,1,3,6,9]` today. Unchanged at current.                                                                                           |

Findings from the second read that the first read lacked, which stand under their F-EFL-01-S ids: F-EFL-01-S001 (medium), F-EFL-01-S002, F-EFL-01-S003, F-EFL-01-S004 (medium at the pinned commit, partly fixed since), F-EFL-01-S008 and F-EFL-01-S009. No critical or high finding came out of either read or of this reconciliation.

The disagreements say the same thing about the package. The first read covered what the suite says about itself: dead helpers, stale comments, titles that over-claim. The second read applied mutants and found what the suite cannot see. All 115 tests stay green when the length guard in `timingSafeEqual` is deleted, and also when the three IP-literal rejections are deleted. The first read's findings were all low or info; the one medium that matters here is a test gap on the only comparison guarding two public endpoints (the Lazywait webhook and the sync trigger). The package is a test file, so the real exposure sits in `lazywait.ts` (EFL-02) and the worker (EFL-05). Its quality is best judged by which edits it would let through, not by whether it passes today. The only code-level defects either read found (credentialed base URL, unlabelled customer note) came from the second read's probing of the builder. A reader who audits tests only by reading them misses these. F-EFL-01-S004 also shows the pinned commit was already behind its own tracked fix (`F-X10-001`).

Not verified: Deno `fetch` behaviour for a URL with credentials, whether the POS printer breaks a line at a newline inside `order_details`, and whether Deno strips `Authorization` on a cross-origin redirect.
