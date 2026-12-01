# EFA-02 second read: findings

Second, independent read of package EFA-02 (the `_shared` core of the Edge Functions: PostgREST client, Supabase clients, host rules, region pin, and their guard tests), lenses PLAN.md 5.1 on every line and 5.4. Pinned tree: `fe53628`. Current tree compared: `50a2241`; every file of this package is byte-identical there (`diff` of all eleven files), so every finding below is still present today unless stated otherwise.

Independence record: I did not open, grep or read the contents of anything under `results/`. One accidental exposure, disclosed: a `git ls-files` call I ran to look for tracked files with unscanned extensions also printed the file NAMES under `results/units/` (for example `CFG-01.tsv`, `DBM-01.tsv`). I saw names only, no contents, no findings, and nothing from `results/findings/` or `results/coverage/`.

What I ran (all local, nothing live): the 72 tests of the five runnable suites in a scratch copy of the tree (baseline all pass); hand-written mutants of `rest.ts`, `legacyKeyGuard.test.ts`, `whatsapp-webhook` and `lazywait-webhook` run against those suites; `rest.ts` and `publicHost.ts` executed under Node with a stubbed `fetch`; a clone of the local chain database (`audit_efa_02_1`, dropped afterwards) to call `place_customer_order` as `authenticated`. Known positives were established before each negative search (see each finding). No critical or high findings.

### F-EFA-02-S001 `restFetch` honours an unbounded `Retry-After`, so a 503 can park a customer request far beyond the stated 7 s

- Severity: low
- Aspect: X09 concurrency and reliability; 5.1 lens 4 (failure) and 7 (time)
- Where: `supabase/functions/_shared/rest.ts:383-390` (function `restFetch`); callers `supabase/functions/order-intake/index.ts:421` (order re-read) and `:293` (provider-config read through `restProviderConfig`)
- Effective: yes
- What is wrong: for a retryable status on a GET, the sleep is taken from the `Retry-After` header with no ceiling. Only the fallback schedule is capped (`rest.ts:304`, `Math.min(1000 * 2 ** attempt, 30_000)`); the header path is not. Up to three such sleeps are taken in a row. The comment at `rest.ts:285-300` and the test at `rest.test.ts:350-387` describe and pin a 1 s, 2 s, 4 s schedule, which is only what happens when the header is absent. A non-numeric header (an HTTP-date, which RFC 9110 allows) parses to NaN, becomes 0, and the three retries then fire back to back with no delay.
- Evidence: `rest.ts:383-386`: `const retryAfter = res.headers?.get?.('Retry-After') ?? null; const delay = retryAfter !== null ? Math.max(0, parseInt(retryAfter, 10) || 0) * 1000 : retryDelayMs(attempt);`. Executed under Node with `fetch` stubbed to answer 503 with `Retry-After: 3600` three times then 200 and `setTimeout` recorded: the sleeps requested were 3600 s each, three times (3.6 million ms each). With `Retry-After: Wed, 21 Oct 2026 07:28:00 GMT` the three delays were 0 ms each. With status 520 and no header they were 1000, 2000, 4000 ms. The library this file replaces behaves identically (`node_modules/@supabase/postgrest-js/dist/index.cjs:318`, `Math.max(0, parseInt(retryAfterHeader, 10) || 0) * 1e3`), and its own comment at line 19 says a 503 from PostgREST on a cold schema cache "signals retry via Retry-After header", so the header is a real input, normally small.
- How to reproduce or confirm: copy `rest.ts` and `apiKeys.ts` to a scratch directory with a `package.json` of `{"type":"module"}`; stub `globalThis.fetch` to return `new Response('', {status: 503, headers: {'Retry-After': '3600'}})` three times; wrap `globalThis.setTimeout` to record `ms`; call `restSelectMaybeSingle` and read the recorded delays.
- Impact: the post-order re-read in `order-intake` runs after `place_customer_order` has committed. A gateway that answers 503 with a large `Retry-After` would hold the customer's request until the platform ends it, and the app would show a failure for an order that exists, which is exactly the outcome the comment at `rest.ts:290-299` says the retry exists to avoid. The provider-config read is awaited before the POS kick (`order-intake/index.ts:355`). Likelihood is low: Supabase normally sends small values.
- Confidence: confirmed for the behaviour (executed); likely-low for real-world reachability (nobody has observed a large header from this gateway; settle with the platform logs of 503 responses and their `Retry-After`).
- Suggested fix: cap the header delay (for example at the same 30 s ceiling, or lower on the customer path), and treat an HTTP-date as a delay rather than as 0; add the two cases to `rest.test.ts`.
- Live step implied: a function deploy of `order-intake` (and any other importer of `rest.ts`), which needs owner approval under CLAUDE.md section 5.
- Fixed since the pinned commit: no. Present in the current tree at `supabase/functions/_shared/rest.ts:383-386` (file identical).

### F-EFA-02-S002 `rest.ts` has no timeout and no caller-abort path, while its comment says an abort is "the caller's own decision"

- Severity: low
- Aspect: X09 concurrency and reliability; 5.1 lens 4 (failure) and 8 (truth of comments)
- Where: `supabase/functions/_shared/rest.ts:318-323` (`restFetch` options), `:357-360` (abort comment), `:457-462` (`restSelectMaybeSingle`), `:483-487` (`restRpc`); callers `supabase/functions/order-intake/index.ts:293`, `:308`, `:421`
- Effective: yes
- What is wrong: `restFetch` accepts only `{ body?, maybeSingle? }`; neither exported helper takes an `AbortSignal`, and the `fetch` call at `rest.ts:345-354` passes none. So the branch at `:360` (`err?.name === 'AbortError' || err?.code === 'ABORT_ERR'`) and its comment, "An abort is the caller's own decision and is never retried, matching postgrest-js", describe a capability that no caller can use: postgrest-js forwarded `signal: _this.signal` (`node_modules/@supabase/postgrest-js/dist/index.cjs:302`), this replacement dropped it. The dependency removal was meant to change nothing observable (header, `rest.ts:77-79`), and this is an observable loss. Meanwhile the one outbound call in `order-intake` that the author did bound, the POS kick, uses `AbortSignal.timeout(SYNC_TIMEOUT_MS)` (`order-intake/index.ts:383`), so the handler's own "a POS problem can never block checkout past the timeout" holds only for that hop; the three PostgREST hops are bounded by nothing but the platform.
- Evidence: `rest.ts:322` `opts: { body?: unknown; maybeSingle?: boolean } = {}`; `rest.ts:345-354` `res = await fetch(url.toString(), { method, headers: ..., body: ... })` with no `signal`; `rest.ts:357-358` the comment quoted above; `order-intake/index.ts:383` `signal: AbortSignal.timeout(SYNC_TIMEOUT_MS)`. Search for a caller-supplied signal: `grep -n signal supabase/functions/_shared/rest.ts` returns only the comment lines 211 and 359 (known positive: the same grep on `order-intake/index.ts` finds line 383).
- How to reproduce or confirm: read the signatures; stub `fetch` to a promise that never settles and call `restRpc`: it never resolves and nothing can cancel it.
- Impact: a PostgREST call that accepts the connection and never answers (a lock wait inside `place_order`, a stalled pooler) holds the customer's request until the runtime's own limit, then the customer sees a platform error while the order may commit later; a stalled provider-config read holds up the kitchen kick. The cart idempotency key (`order-intake/index.ts:319`, optional: `body.idempotencyKey ?? null`) is the only protection against a second order on retry. Low because it needs a hung database call, and because an abort of `place_customer_order` would not cancel the server-side work anyway.
- Confidence: confirmed (code), likely-low for impact.
- Suggested fix: accept an optional `signal` in the helper options and pass it through; give the re-read and the config read a short timeout; fix or delete the comment at `:357-358`.
- Live step implied: function deploy of the importers of `rest.ts`.
- Fixed since the pinned commit: no. Same lines in the current tree (`rest.ts:345-360`, `order-intake/index.ts:383`).

### F-EFA-02-S003 Raw PostgREST and transport error text is returned to customers, always as HTTP 400

- Severity: low
- Aspect: X07 secrets and X10 input handling (error bodies); 5.1 lens 4 and 6
- Where: `supabase/functions/_shared/rest.ts:371-375`, `:430`, `:434` (the error is the upstream body, unfiltered); call site `supabase/functions/order-intake/index.ts:324`; pinned by `supabase/functions/_shared/rest.test.ts:177-183` and `:309-314`
- Effective: yes
- What is wrong: `restRpc` and `restSelectMaybeSingle` return `error = parsed as RestError` (the whole PostgREST JSON body, including `details` and `hint`) or `{ message: '<Name>: <fetch error text>' }`, and `order-intake` sends `error.message` to the client with `return json({ error: error.message }, 400)`. The status is 400 for everything, including a 5xx or a transport failure, so a client cannot tell "your input is wrong" from "the service is down", and monitoring that counts 4xx as caller error will not see it. Messages meant for customers (`P0001` raises such as "Please verify your phone number before placing an order.") share the channel with raw Postgres text.
- Evidence: `order-intake/index.ts:324` `if (error) return json({ error: error.message }, 400);`. `rest.test.ts:309-314` is titled "maps a 400 to error.message — the string order-intake returns to the app". Called locally as `authenticated` on a clone of the chain database, with items shaped wrongly: `22P02 | invalid input syntax for type integer: "x"` and `22003 | value "<eleven nines>" is out of range for type integer` (an unrelated case raised `P0001 | Please verify your phone number before placing an order.`, which is a customer-facing sentence). A transport failure becomes `TypeError: <runtime fetch message>` (`rest.ts:373`), whose text commonly includes the request URL (the Deno runtime is not installed locally, so not verified).
- How to reproduce or confirm: on a clone of `sma_chain_template`, `select set_config('request.jwt.claims','{"sub":"<uuid-a>","role":"authenticated"}',true); set local role authenticated; select public.place_customer_order('<uuid-b>'::uuid,'pickup'::order_type,'[{"product_id":"zz","quantity":"x"}]'::jsonb,null,null,null,0,null,null);` and read the message. Not run: PostgREST itself (it is not part of the local harness), so the pass-through of the `message` field is taken from its documented behaviour.
- Impact: any authenticated customer can provoke database-flavoured messages (type names, range limits, and for other failures constraint or function names). No secret was found in these messages; this is information disclosure about schema and function behaviour plus a loss of signal for operators. The app shows a translated string chosen by key (`apps/mobile/src/lib/errors/reportFailure.ts`, `failureMessage` returns `t(reportFailure(err, options).messageKey)`), so the raw text may never reach the screen; the leak is on the wire.
- Confidence: likely (call site and database message confirmed; PostgREST relay not run).
- Suggested fix: in `order-intake`, pass through only an allowlist (`P0001` messages, which are authored text) and map everything else to a fixed sentence with the right status (502 or 500 for upstream and transport failures); keep the raw text in the server log only.
- Live step implied: function deploy of `order-intake`.
- Fixed since the pinned commit: no. Current tree `supabase/functions/order-intake/index.ts:324` is the same line; `rest.ts` identical.

### F-EFA-02-S004 `legacyKeyGuard.test.ts` can be disabled in either half, or its key pattern mistyped, and all six tests still pass

- Severity: low
- Aspect: X12 tests (a check that cannot fail); X07 secrets
- Where: `supabase/functions/_shared/legacyKeyGuard.test.ts:155-157` (tautology), `:124-133` (`legacyKeyViolations`, called only at `:152`), `:61` (`CODE_FILE`), `:64-65` (payload constant)
- Effective: yes
- What is wrong: the only test that exercises `legacyKeyViolations` end to end is `:151-153`, which asserts the result is `[]`; a version that always returns `[]` passes it. The test meant to show the pattern is "not vacuous" (`:155-157`) asserts `LEGACY_ANON_JWT_PREFIX` contains `PROJECT_LEGACY_KEY_PAYLOAD`, but the first is built by concatenating the second (`:67-68`), so it cannot fail. The read-shape tests (`:159-173`) call `isRead` directly, so they do not cover the `CODE_FILE` gate or the JWT-literal branch of `legacyKeyViolations`.
- Evidence: in a scratch tree holding this test file and stub files for the eight paths it requires, controls first: planting `const k = Deno.env.get('SUPABASE_ANON_KEY');` in a non-test file fails the guard (`legacy read supabase/functions/planted/index.ts:1`), and planting the base64 payload fails it (`legacy JWT supabase/functions/planted/index.ts:1`); the tree without plants passes 6 of 6. Then three mutants, each run with the plant that should be caught: (A) `CODE_FILE = /^$/` (read half disabled), 6 of 6 pass; (B) the line `out.push(...hits(file, [literal])...)` removed (JWT half disabled), 6 of 6 pass; (C) one character of the payload constant changed (`c3RmIiwi` to `c3RnIiwi`), so it can match no real key, 6 of 6 pass. The constant as committed decodes to the expected prefix: `echo -n "$PROJECT_LEGACY_KEY_PAYLOAD" | base64 -d` (the constant's value, omitted here because `legacyKeyGuard.test.ts` refuses it anywhere in the tree) gives `{"iss":"supabase","ref":"wxfmmnihidsdyemasstf","role":`, the ref in `deploy-functions.yml` `PROJECT_REF`.
- How to reproduce or confirm: as above; any vitest run over a scratch tree with `node_modules` linked and the test file's `ROOT` (`resolve(__dirname, '../../..')`) pointing at the scratch tree.
- Impact: the guard exists to keep deactivated legacy keys and their reads out of the tree (`docs/SUPABASE_API_KEYS.md` step 9). A later edit to the regexes, the extension lists or the constant could silently turn it off while CI stays green. The keys are already deactivated and today's tree is clean (searched with `git grep` outside `docs/readiness`: the only `sb_secret_` values of length 16 or more are test fixtures; the full legacy payload occurs nowhere, and its first half, searched as a positive control, occurs only in this guard file; the generic JWT header occurs in this file and one sanitizer test), so the exposure is the loss of the guard, not a present leak.
- Confidence: confirmed.
- Suggested fix: add a test that writes a temporary file containing each violation shape to a scratch directory and asserts `legacyKeyViolations` reports it; assert the payload constant equals the base64 of a literal string rather than being built from itself.
- Live step implied: none (CI only).
- Fixed since the pinned commit: no (file identical at `50a2241`).

### F-EFA-02-S005 `webhookReliabilityWiring.test.ts` cannot fail for two of the properties it names

- Severity: low
- Aspect: X12 tests; X09 reliability of the two inbound webhooks
- Where: `supabase/functions/_shared/webhookReliabilityWiring.test.ts:103-105`, `:69`, `:52-54`; code under test `supabase/functions/whatsapp-webhook/index.ts:75-83` and `supabase/functions/lazywait-webhook/index.ts:93-106`
- Effective: yes
- What is wrong: (1) `:103-105` ("still returns 200 to Meta after an RPC failure") asserts that the source contains `return json({ status: 'ok' }, 200)`. That text is the single final return of the handler (`whatsapp-webhook/index.ts:83`), reached on every path, so the assertion is satisfied whatever the `if (rpcError)` branch does. (2) `:69` joins two alternatives with `|`; the second, `const { error: logError }`, is a prefix of the first, so the first (which names `integration_sync_logs`) can never decide the outcome: pointing the insert at another table still passes. (3) `:52-54` accepts any `'503'` substring in `whatsapp-webhook`'s code.
- Evidence: scratch copy of the tree, suite baseline 11 of 11. Mutant M1: in `whatsapp-webhook/index.ts` add `return json({ error: 'x' }, 500);` inside `if (rpcError) { ... }`, 11 of 11 still pass. Mutant M3: change `from('integration_sync_logs')` to `from('some_other_table')` in `lazywait-webhook/index.ts`, 11 of 11 still pass. For M3 the first alternative does not match (checked separately) and the second does.
- How to reproduce or confirm: apply either edit to a scratch copy and run the suite.
- Impact: low. These tests are explicitly source-shape tripwires (`:4-21`). The behaviour at stake is real, though: whether an authenticated Meta status event that could not be stored is acknowledged (`:101-102` says deliberately yes) and whether the lazywait audit row is written to the right table.
- Confidence: confirmed.
- Suggested fix: anchor the 200 assertion inside the `if (rpcError)` block, or test the handler behaviourally with a faked admin client (the repository already has `_shared/__fixtures__/handlerFakes.ts`); drop the redundant alternative at `:69`.
- Live step implied: none.
- Fixed since the pinned commit: no (file identical at `50a2241`).

### F-EFA-02-S006 `rest.test.ts` leaves five behaviours of the transport unguarded, one under a misleading test name

- Severity: low
- Aspect: X12 tests; 5.1 lens 10
- Where: `supabase/functions/_shared/rest.test.ts:399-403` (name claims 503/520, body exercises 500 only); untested lines `supabase/functions/_shared/rest.ts:302` (520), `:385` (non-numeric `Retry-After`), `:399-402` (non-JSON 2xx body), `:434` (non-JSON error body), `:143` (`SUPABASE_URL` missing)
- Effective: yes
- What is wrong: no test covers a 520 retry, a non-numeric or huge `Retry-After`, a 2xx body that is not JSON, a non-empty non-JSON error body, or a missing `SUPABASE_URL` (only missing keys are tested, `:437-445`). The test titled "does not retry a status that is not 503/520" uses status 500, so it says nothing about 520.
- Evidence: five mutants applied to `rest.ts` in a scratch copy, each run against the whole suite (baseline 72 of 72, including the four neighbouring suites): `RETRYABLE_STATUS = [503, 520]` changed to `[503]`; the `|| 0` removed from the `Retry-After` parse; the unparseable 2xx body changed to return `data: text, error: null`; the `url` check in `requireEnv` removed so a missing `SUPABASE_URL` is accepted; the non-JSON error body's `message` blanked. All five: 72 of 72 pass. `grep -n "520\|<html\|garbage" rest.test.ts` finds only the test title at `:399`; known positive: the same grep finds `503` cases at `:370`.
- How to reproduce or confirm: apply each edit to a scratch copy and run `vitest run` on the five wiring suites.
- Impact: the file's stated purpose (`rest.test.ts:16-33`) is that executable tests protect a hand-written client. These five paths are the ones that decide whether a failed read becomes a visible error or a silent success.
- Confidence: confirmed.
- Suggested fix: add one case per path; rename the test at `:399`.
- Live step implied: none.
- Fixed since the pinned commit: no (identical at `50a2241`).

### F-EFA-02-S007 `publicHost.ts` refuses only four private suffixes, and an unset allowlist means "any public-looking name"

- Severity: low
- Aspect: X10 input handling (SSRF); X07 secrets; 5.1 lens 2
- Where: `supabase/functions/_shared/publicHost.ts:41-49` (`isPrivateName`), `:61` (TLD rule), `:75-77` (`isAllowedHost` with an empty list); consumers `supabase/functions/_shared/smtpTarget.ts:105-110`, `supabase/functions/email-test-config/index.ts:30,66`, `supabase/functions/operations-alert-dispatch/index.ts:103,197`, `supabase/functions/_shared/adminPush.ts:322-324`
- Effective: yes (unknown whether `SMTP_ALLOWED_HOSTS` is set in Production, which is dashboard state)
- What is wrong: the header (`publicHost.ts:12-19`) says it refuses names "that resolve only inside one network" and lists four suffixes. Any other name with an alphabetic TLD is treated as public. Run through `isPublicHostname(normalizeHost(h))`: `localhost.localdomain` (loopback on stock Linux resolver files), `host.lan`, `mail.corp`, `foo.home`, `foo.intranet`, `x.test`, `x.invalid`, `x.example`, `x.onion`, `1.0.0.127.in-addr.arpa` and the documented `10.0.0.5.sslip.io` all return true. For SMTP the default is allow-all: `email-test-config/index.ts:30` and `operations-alert-dispatch/index.ts:103` read `Deno.env.get('SMTP_ALLOWED_HOSTS') ?? null`, and `publicHost.ts:77` returns true for an empty list. The push path is stricter (`adminPush.ts:273-276` substitutes a default service list). Nothing in code stops alert mail being enabled with the variable unset; the header relies on an operator rule (`publicHost.ts:24-26`).
- Evidence: output of the executed function for each name above (`PUBLIC true`); `ip true` for `127.0.0.1`, `<decimal form of 127.0.0.1>`, `0x7f000001`, `127.1`, `0177.0.0.1`, `[::1]`; refused: `evil.com.` before normalisation, `a..b.com`, `-a.com`, punycode TLDs such as `example.xn--p1ai` (fail-closed, which also blocks a legitimate internationalised TLD).
- How to reproduce or confirm: import `publicHost.ts` under Node (`--experimental-strip-types`) and call the exported functions on the names above.
- Impact: needs an administrator at AAL2 to set the mail host or a push endpoint (per the headers of `adminPush.ts` and `smtpTarget.ts`; not re-verified here), so this is containment for a compromised admin session, not an anonymous SSRF. With the allowlist unset, such a session could aim the alert dispatcher's SMTP connection (ports 25, 465, 587 and 2525 by `smtpTarget.ts:65`) at names that resolve inside the platform. The header already records the wildcard-DNS limitation; the extra gaps are minor.
- Confidence: confirmed (behaviour); the live setting is unknown (needs a read of the function's secrets list, owner-side).
- Suggested fix: refuse mail dispatch when `SMTP_ALLOWED_HOSTS` is empty rather than treating empty as allow-all; add `.localdomain`, `.lan`, `.home`, `.corp`, `.intranet`, `.test`, `.invalid`, `.example`, `.onion` and `.arpa` to the refusals (or keep the allowlist as the real control and say so in the header).
- Live step implied: possibly a secret to set (`SMTP_ALLOWED_HOSTS`) and function redeploys; owner decision.
- Fixed since the pinned commit: no (`publicHost.ts` identical at `50a2241`; consumers unchanged at the lines cited).

### F-EFA-02-S008 `restRpc` and `restSelectMaybeSingle` put unvalidated `fn` and `table` strings into the URL path, and the service identity can be pointed at them

- Severity: low
- Aspect: X10 input handling and injection; 5.1 lens 2 and 3
- Where: `supabase/functions/_shared/rest.ts:463` (`${target.baseUrl}/rest/v1/${table}`), `:488` (`${target.baseUrl}/rest/v1/rpc/${fn}`), `:520-529` (`restProviderConfig`, which passes a service target)
- Effective: no (latent: every caller today passes a constant)
- What is wrong: `table` and `fn` are not validated or encoded. Filter values are safe (they go through `URLSearchParams`, and `rest.test.ts:238-254` pins that), but path segments are not. With `serviceTarget()` (apikey only, RLS bypassed) a variable `fn` could leave `/rest/v1/`.
- Evidence: executed against a stub: `restRpc(serviceTarget, '../../../auth/v1/admin/users', {})` issued a POST to `https://p.example/auth/v1/admin/users`, and `restSelectMaybeSingle(t, 'orders?select=*&x=', ...)` produced `.../rest/v1/orders?select=id&x=` (the `?` from the table name starts the query string). Callers today: `grep -rn "restRpc\|restSelectMaybeSingle" supabase/functions --include=*.ts` outside the module and its tests finds only `order-intake/index.ts:308` (`'place_customer_order'`, caller identity), `:421` (`'orders'`, caller identity) and `rest.ts:526` (`'integration_settings'`, service identity), all constants.
- How to reproduce or confirm: the stubbed-`fetch` script described under S001, with the two calls above.
- Impact: none today. It matters when a later change makes the name data-driven (for example the planned provider list), because the service key would then ride along to any path on the project host.
- Confidence: confirmed (behaviour); no present exploit.
- Suggested fix: validate `fn` and `table` against `^[a-z_][a-z0-9_]*$` and throw otherwise.
- Live step implied: none until a caller changes.
- Fixed since the pinned commit: no (identical).

### F-EFA-02-S009 Small truth and consistency items in the region pin, the Supabase client comments and two guard tests

- Severity: info
- Aspect: 5.1 lens 8 (truth of comments) and 9 (dead and duplicate code); X12 tests
- Where: `supabase/functions/_shared/functionRegion.ts:20-22`; `supabase/functions/_shared/functionRegion.test.ts:22-26`; `supabase/functions/_shared/supabaseClient.ts:17`; `supabase/functions/_shared/rest.ts:157-163`; `supabase/functions/_shared/restNoSupabaseJs.test.ts:141-152`
- Effective: yes (none changes behaviour today)
- What is wrong: (a) `internalFunctionUrl` does not strip a trailing slash from `supabaseUrl`, while `rest.ts:144` does and tests it (`rest.test.ts:432-435`); with a trailing slash the URL would contain `//functions/v1`. All three callers pass `Deno.env.get('SUPABASE_URL')` raw (`order-intake/index.ts:366`, `lazywait-sync/index.ts:809`, `paymentSync.ts:64`). (b) `functionRegion.test.ts:22-26` ("names the project region the docs record") asserts only that the string `` `eu-central-1` `` occurs somewhere in `docs/PAYMENTS.md` (it does, at line 323); the project's real region is not checked anywhere in the repository. (c) `supabaseClient.ts:17` begins "This named `record_order_sync` until 2026-09-02", a sentence with no subject; the signpost it is meant to correct is unclear. (d) `callerTarget('')` returns `authorization: ''`, which `restFetch` treats as absent, so the request is sent with the publishable key and no user, that is as `anon`, rather than refused (measured: headers sent were `apikey`, `Accept-Profile`, `X-Client-Info`). The only caller guards it (`order-intake/index.ts:211-212`, 401 on a missing header) and the gateway checks the JWT first, so it is latent. (e) `restNoSupabaseJs.test.ts:141-152` pins that `supabaseClient.ts` and `secrets.ts` keep importing supabase-js, so a deliberate later migration of the other functions fails a test written to protect one function's boot path.
- Evidence: the quoted lines; `functionRegion.ts:21` ``return `${supabaseUrl}/functions/v1/${name}?forceFunctionRegion=${FUNCTION_REGION}`;``.
- How to reproduce or confirm: read; call `internalFunctionUrl('https://p.supabase.co/', 'x')`.
- Impact: none today.
- Confidence: confirmed.
- Suggested fix: strip the slash in `internalFunctionUrl`; make `callerTarget` throw on an empty header; reword or drop (c) and (e).
- Live step implied: none.
- Fixed since the pinned commit: no (all five files identical at `50a2241`).

## Observations for other readers (not findings of this package)

- `supabase/functions/_shared/paymentSync.ts:57-72` (`triggerLazywaitSyncOnce`, called from `_shared/moyasarVerify.ts:514`) still POSTs to the `lazywait-sync` function after a confirmed payment. PLAN.md 5.4 says the payment functions "do not call the POS at all" since #511; whether that statement means the POS directly or also this internal kick is for the EFP reader to settle. `functionRegion.ts:4-10` also describes this kick as live.
- `deployFunctionsWiring.test.ts` passes against the pinned tree: `config.toml` holds 24 `[functions.*]` tables, each with `verify_jwt`, matching the 24 function directories exactly (executed); the workflow's `jwt_flag` agrees for each. Whether the live functions carry the same JWT setting is a Phase 7 question and unknown here.

## What I could not verify

- Live: the region of the project, the Production value of `SMTP_ALLOWED_HOSTS`, and the live `verify_jwt` of each function (nothing live was touched).
- PostgREST's own relay of the `message` field (S003): PostgREST is not part of the local harness.
- The `Retry-After` values Supabase's gateway actually sends (S001): needs platform logs.
- The statement in `rest.ts:66-75` that the file's behaviour matches `@supabase/postgrest-js` 2.112.4: only the installed 2.110.0 was available; the retry, 404-array, `maybeSingle` and header behaviour I compared matched that version.
