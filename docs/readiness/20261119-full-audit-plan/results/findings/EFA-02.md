# EFA-02 findings: Edge Function shared core (PostgREST client, clients, secrets, host rules, region, guards)

Package files, all read in full from disk at the pinned tree (blobs match
`ledger.tsv`): `_shared/rest.ts` (1-538), `rest.test.ts` (1-545),
`supabaseClient.ts` (1-59), `secrets.ts` (1-37), `publicHost.ts` (1-92),
`functionRegion.ts` (1-22), `functionRegion.test.ts` (1-27),
`deployFunctionsWiring.test.ts` (1-195), `legacyKeyGuard.test.ts` (1-189),
`restNoSupabaseJs.test.ts` (1-153), `webhookReliabilityWiring.test.ts` (1-106).
For context only, and not as coverage: `_shared/apiKeys.ts` 1-148,
`_shared/syncLog.ts` 1-61, `order-intake/index.ts` 200-330 and 355-372 and
415-430, `lazywait-webhook/index.ts` 1-60, `whatsapp-webhook/index.ts` 55-83,
`_shared/paymentSync.ts` 55-70, `lazywait-sync/index.ts` 800-812, the
`jwt_flag` block of `.github/workflows/deploy-functions.yml` (140-185), and
`node_modules/@supabase/postgrest-js/dist/index.mjs` (2.110.0) 100-125,
280-450 and 600-615.

Method.

- All six Vitest files in the package were run from the worktree: 6 files, 78
  tests, all pass. `git status` afterwards showed no tracked file changed.
- `rest.ts`'s parity claims were compared line by line with postgrest-js 2.110.0
  as installed in `node_modules`: retry methods and statuses, the 1/2/4 s
  back-off capped at 30 s, the uncapped `Retry-After`, both abort arms, the
  maybeSingle collapse inside the `res.ok` branch, the 404-with-array and
  404-with-empty-body cases, and the select cleaner. All identical. The 2.112.4
  line numbers cited at `rest.ts:311` could not be checked: only 2.119.0 is in
  the local Deno cache.
- On a clone of `sma_chain_template` (`audit_efa_02_1`, dropped afterwards):
  `integration_settings` has RLS on with zero policies and no grant to `anon`
  or `authenticated`. Reading it as each role: `anon` and `authenticated` get
  `permission denied for table integration_settings`; `service_role` reads. So
  `restProviderConfig` and `getProviderConfig` can only return a secret to a
  service-role caller.
- `confirm_order_payment` and `record_lazywait_sync` are `SECURITY DEFINER` and
  executable by `service_role` only on the chain; `record_order_sync` still
  exists with the same ACL and has no call site in any `.ts`, `.tsx`, `.js` or
  `.mjs` file (search checked on the known positive `record_lazywait_sync`).
- The full legacy-JWT payload was grepped across every tracked file, tests
  included: zero hits. The first half of the payload finds
  `legacyKeyGuard.test.ts` as the known positive.
- One mutation test, in a scratch copy outside the repository (see F-001).

Nothing live was read or written. No critical or high findings.

### F-EFA-02-001 The webhook tripwire's "no phone number can reach the log line" test passes when the phone number is logged

- Severity: low
- Aspect: tests; data (personal data in logs); truth of names
- Where: `supabase/functions/_shared/webhookReliabilityWiring.test.ts:97-99`; also `:68-71` and `:91-95`
- Effective: yes
- What is wrong: the test named `logs through syncLogOutcome, so no phone
number can reach the log line` asserts only
  `expect(src).toContain('syncLogOutcome(rpcError)')`. It does not look at what
  else the `console.error` call prints, so it cannot fail when a phone number is
  added to that line. The neighbouring checks have the same shape:
  `expect(src).toContain('console.error')` (`:70`, `:94`) passes on any
  `console.error` anywhere in the handler, and the regex at `:69` ends in the
  alternation `|const\s*\{\s*error:\s*logError\s*\}`, which makes its first,
  more specific branch irrelevant.
- Evidence: `webhookReliabilityWiring.test.ts:97-99`:
  `it('logs through syncLogOutcome, so no phone number can reach the log line', () => {`
  / `expect(src).toContain('syncLogOutcome(rpcError)');`. The real line is
  `whatsapp-webhook/index.ts:76`:
  `console.error('whatsapp-webhook: record_whatsapp_message failed', syncLogOutcome(rpcError).error);`.
  Mutant: in a scratch tree (`scratchpad/efa02mut/fn/`, a copy of this test,
  `lazywait-webhook/index.ts`, and `whatsapp-webhook/index.ts` with that line
  changed to `..., syncLogOutcome(rpcError).error, st?.recipient_id);`),
  `npx vitest run --root <scratch>/fn` printed `Tests 11 passed (11)`. The
  mutant survives.
- How to reproduce or confirm: copy the three files into a scratch directory
  with the same relative layout, apply the `sed` above to
  `whatsapp-webhook/index.ts`, run Vitest with that directory as root, and see
  all 11 tests pass.
- Impact: none today. The current line logs only the bounded Postgres code and
  message. The test gives false assurance: a later edit that logs the Meta
  `recipient_id` (a customer phone number) in Edge Function logs would pass CI.
- Confidence: confirmed by the surviving mutant.
- Suggested fix: assert the exact argument list of that `console.error` call,
  or assert that no `console.*` call in the handler mentions `recipient_id`,
  `p_phone` or `phone`. Narrow the `:69` regex to its intended branch.
- Live step implied: none (test-only change).

### F-EFA-02-002 Two comments point the reader to the wrong place

- Severity: low
- Aspect: truth of comments
- Where: `supabase/functions/_shared/rest.test.ts:217-220`; `supabase/functions/_shared/supabaseClient.ts:23-26`
- Effective: yes
- What is wrong: `rest.test.ts:218-220` says the transport-failure row "is
  covered in the retry describe above". The retry describe is at
  `rest.test.ts:350`, below the comment. `supabaseClient.ts:23-26` says a
  failed write looks like success, "see the two webhook defects recorded in
  `syncLog.ts`". `syncLog.ts` (61 lines) records one handler's defect,
  `lazywait-webhook`'s discarded `orders` update and hard-coded `'success'`
  (`syncLog.ts:4-9`), and does not mention `whatsapp-webhook`. The
  `whatsapp-webhook` defect is recorded in that handler
  (`whatsapp-webhook/index.ts:70-74`), and `webhookReliabilityWiring.test.ts:12`
  counts three defects.
- Evidence: `rest.test.ts:220` reads "it returns data: null and is covered in
  the retry describe above" (backticks around data: null in the original);
  `rest.test.ts:350`:
  `describe('retry — replicated from postgrest-js rather than dropped', () => {`.
  `supabaseClient.ts:26` reads "successful one — see the two webhook defects
  recorded in syncLog.ts" (file name in backticks in the original);
  `grep -n -i "whatsapp\|webhook" syncLog.ts` gives only line 4, about
  `lazywait-webhook`.
- How to reproduce or confirm: read the cited lines.
- Impact: a reader following either pointer does not find what it promises.
  Small.
- Confidence: confirmed.
- Suggested fix: say "below" in `rest.test.ts`; in `supabaseClient.ts` point to
  the two handlers' own headers, or to `webhookReliabilityWiring.test.ts`.
- Live step implied: none.

### F-EFA-02-003 The legacy-key guard says it searches every text file; nine tracked text files are outside its filter

- Severity: info
- Aspect: tests; truth of comments; secrets
- Where: `supabase/functions/_shared/legacyKeyGuard.test.ts:18-21` (claim), `:58-59` (`TEXT_FILE`), `:151-153` (the assertion)
- Effective: yes
- What is wrong: the header says the legacy JWT payload is "searched in every
  text file, documentation included". `TEXT_FILE` admits only the listed
  extensions plus `.env*` and `Dockerfile`. These tracked text files are not
  scanned: `.gitattributes`, `.gitignore`, `apps/mobile/.gitignore`, `.nvmrc`,
  `.prettierignore`, `.github/sql-ci/extensions/pg_cron.control`,
  `.github/sql-ci/extensions/pg_net.control`, `assets/saudi-riyal-symbol.svg`,
  `public/manifest.webmanifest` (and the audit plan's own `.tsv` files). Test
  files are exempt from the literal check as well as the read check, which the
  header does state.
- Evidence: a Node one-off applying the file's `TEXT_FILE` regex to
  `git ls-files`, excluding image and font extensions, listed 22 paths: the
  nine above, five `.claude/skills/*` symlinks (the walk follows these, since
  `statSync` resolves links), and eight files under the audit plan directory.
  `git ls-files -z | xargs -0 grep -l -F <full payload>` found nothing in any
  tracked file, tests included; the first half of the payload finds
  `legacyKeyGuard.test.ts`, the known positive.
- How to reproduce or confirm: run the same regex over `git ls-files`, then the
  `grep -F` above.
- Impact: none found. No legacy key is in the tree, and the keys are recorded as
  deactivated. The guard is a little narrower than its header claims.
- Confidence: confirmed for the scope; the deactivated status of the keys is a
  documentary claim not checked here.
- Suggested fix: scan every tracked non-binary file for the literal (for
  example, by `git ls-files` and a binary sniff) or reword the header.
- Live step implied: none.

### F-EFA-02-004 `restFetch` honours `Retry-After` with no upper bound on the customer's awaited path

- Severity: info
- Aspect: failure; timeouts
- Where: `supabase/functions/_shared/rest.ts:378-391` (`restFetch`)
- Effective: yes
- What is wrong: on a 503 or 520 to a GET, the delay is
  `Math.max(0, parseInt(retryAfter, 10) || 0) * 1000` with no cap, while the
  computed back-off is capped at 30 s (`rest.ts:304`). The only GET on this path
  is `order-intake`'s re-read of the order the customer just placed
  (`order-intake/index.ts:421`). A large `Retry-After` would hold the
  customer's checkout response until the platform's wall-clock limit ends the
  invocation, after the order already exists. This is a faithful copy of
  postgrest-js, not a divergence.
- Evidence: `rest.ts:383-386`; postgrest-js 2.110.0
  `node_modules/@supabase/postgrest-js/dist/index.mjs:315-316` has the same
  expression. The header is set by PostgREST or the Supabase gateway, not by
  the caller, so it cannot be steered from outside.
- How to reproduce or confirm: in `rest.test.ts`'s fake-timer harness, return
  `new Response('', { status: 503, headers: { 'Retry-After': '3600' } })` and
  observe that the next fetch is not issued until 3,600 s of timer time.
- Impact: only when PostgREST answers 503 with a long `Retry-After`. Today
  PostgREST sends it during schema-cache reloads with small values. Recorded so
  that "tune the retry later" (`rest.ts:299`) knows the bound is missing.
- Confidence: confirmed for the behaviour; likely harmless in practice.
- Suggested fix: cap the honoured `Retry-After` (for example at the 30 s
  back-off cap), as a visible change with its own test.
- Live step implied: an `order-intake` deploy, if a fix is made.
