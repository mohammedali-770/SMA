# EFP-07 second read: Edge Functions, payments

Package files: `payment-initiate/index.ts`, `payment-refund/index.ts`,
`payment-return/index.ts`, `payment-return/returnLink.ts`,
`payment-return/returnLink.test.ts`, `payment-test-config/index.ts`, every line,
against PLAN.md 5.1 and 5.4 (payments). Pinned tree at fe53628; "current" means the
default-branch tip as of 2026-11-24 (50a2241).

## Records of independence and method

- I did not open any findings or coverage file under `results/`. One slip: I ran a
  directory listing of `results/` once, which printed only the names `INTERIM.md`,
  `coverage` and `cross`. I read no file content from it.
- I did see two finding ids, `F-EFP-07-001` and `F-EFP-05-001`, but only as text
  inside product-code comments in the current tree, after I had already written
  down my own pinned-tree findings S001 and S002 from the pinned code. They did not
  shape what I looked for.
- Executed locally: `begin_payment_attempt` called twice on a cloned chain database
  (`audit_efp_07_s1`, dropped afterwards, template untouched), inside a transaction
  that was rolled back (S002). `returnLink.ts` was run under Node 22 from a scratch
  copy outside the repository to check the UUID gate (no finding).
- Not executed: the Edge Functions themselves (Deno, no Moyasar), and anything
  against Production. Whether `PAYMENT_ALLOW_TEST_CHECKOUT` is set in Production is
  unknown to me.

### F-EFP-07-S001 The testing-phase switch lets every signed-in customer pay a real order with a Moyasar test card

- Severity: high
- Aspect: payments, authorization, money, truth of comments
- Where: supabase/functions/payment-initiate/index.ts:441, :521, :378-380 (`refuseTestModeCheckout`, `testAttemptAllowed`); supabase/functions/_shared/paymentTestCheckout.ts:23-26 (`allowTestModeCheckout`); the confirm side is supabase/functions/\_shared/moyasarVerify.ts:342 (outside this package, read for context only)
- Effective: unknown (the code path is live as pinned; it is reachable only while the Edge secret `PAYMENT_ALLOW_TEST_CHECKOUT` is exactly `true` AND the payment row is in TEST mode, and I cannot read Production secrets)
- What is wrong: the only condition that lets a TEST-mode checkout through is a process-wide environment variable. Nothing says whose order may use it. While it is set, any customer who can reach `payment-initiate` gets a Moyasar sandbox invoice for their real order, pays it with a published test card, and the confirmation path (`validateAndConfirmMoyasarPayment`) treats the sandbox payment as a genuine settled one, so the order is marked paid and reaches the kitchen without money moving.
- Evidence: `payment-initiate/index.ts:441` `if (m.mode !== 'live' && !allowTestModeCheckout()) return refuseTestModeCheckout('order', 'configured');` and the same at `:521` for sessions; `:379` `return attemptMode === 'test' && configuredMode === 'test' && allowTestModeCheckout();`; `paymentTestCheckout.ts:25` `return Deno.env.get(PAYMENT_ALLOW_TEST_CHECKOUT_ENV) === 'true';`. No function argument carries a customer id. The header at `payment-initiate/index.ts:26-31` and `paymentTestCheckout.ts:4-10` describe the switch as a testing-phase convenience, not as "any customer".
- How to reproduce or confirm: local, static. Read the four call sites above; none receives the order owner. To exercise it, run the function under Deno with the secret set to `true`, a TEST-mode payment row, and two different customer JWTs; both are admitted.
- Impact: free food for anyone holding public test card numbers, for as long as the switch and TEST mode are both on. Direct revenue loss and kitchen waste. The condition is a planned owner switch (owner request of 2026-11-18), which is why this is high and not critical.
- Confidence: confirmed in code; whether it is live is unknown. What would settle it: whether the secret is set in Production and the payment row's `mode` is `test`.
- Suggested fix: direction only. Scope the switch to named customer ids read from the database (owner of the order or session), and refuse every other customer.
- Live step implied: none for the code change beyond a function deploy; an owner decision on the allowlist contents.
- Fixed since the pinned commit: yes. Current tree: `payment-initiate/index.ts:515-518` and `:599-602` read the owning customer with the service-role client and call `allowTestModeCheckout(testCustomer)`; `_shared/paymentTestCheckout.ts:51-60` requires the id to be listed in `PAYMENT_TEST_CHECKOUT_CUSTOMER_IDS`; the confirm side is `_shared/moyasarVerify.ts:367`. Effective today: no for the code, unknown for the secret values.

### F-EFP-07-S002 Two concurrent payment-initiate calls for one attempt can create two Moyasar invoices, and the one whose id is overwritten is payable but matches nothing

- Severity: medium
- Aspect: concurrency, idempotency, money, failure
- Where: supabase/functions/payment-initiate/index.ts:188-195 (unconditional persist in `persistAndReturn`), :217-233 (reconcile only runs when `attempt.reused === true && !attempt.provider_checkout_ref`), :274-308 (create); supabase/migrations/20261003120000_moyasar_only_payments.sql `begin_session_attempt` and 20261012120000_cancelled_orders_guard.sql `begin_payment_attempt` (row lock held only for the call)
- Effective: yes (pinned)
- What is wrong: `begin_*_attempt` locks the order or session row only for the duration of its own call. Caller A opens the attempt and starts `POST /v1/invoices`. Caller B, arriving before A has stored its invoice, is handed the same attempt as `reused = true` with no `provider_checkout_ref`. B's `findInvoiceByReference` cannot see A's create while it is still in transit, so it reports "no such invoice" and B creates a second invoice. Both then run an unconditional `update ... .eq('id', attemptId)`, so the later write silently replaces the earlier invoice id and URL. Each caller has already been handed its own URL. A payment on the invoice whose id was overwritten matches no `provider_checkout_ref`.
- Evidence: `index.ts:188-195` `await admin.from('payment_records').update({ provider_checkout_ref: invoiceId, checkout_url: invoiceUrl, ... }).eq('id', attemptId);` with no `provider_checkout_ref is null` guard. The webhook locates the attempt only by `provider_checkout_ref` then `provider_ref` (`payment-webhook/index.ts:162-172`) and otherwise answers "unknown payment" and logs `skipped`. The function's own comment at `index.ts:213-216` and the comment on `findInvoiceByReference` (moyasarVerify.ts:631) name the outcome: "money taken, order never placed". `payment-verify/index.ts:195-199` carries an `invoice_being_created` guard ("payment-initiate may be creating this invoice right now"), which confirms the in-flight window is known.
- How to reproduce or confirm: DB half run locally on a cloned chain database, one transaction, rolled back: `select reused, provider_checkout_ref is null from begin_payment_attempt(<same order>, 'moyasar', 'test', 30)` twice gave `reused = f, ref_null = t` and then `reused = t, ref_null = t`, exactly the branch at `index.ts:217`. The Moyasar half (the lookup missing an in-flight create, then two creates) needs a stubbed Moyasar and is not executed.
- Impact: a customer who pays the overwritten invoice is charged and nothing confirms the order; no refund is enrolled (refunds start from a paid order). Needs two overlapping calls for one attempt. The app has a single-flight guard (`apps/mobile/src/features/checkout/CheckoutScreen.tsx:913`, `payRunningRef`) so a double tap on one device is covered; remaining triggers are an app restart that resumes a pending session while the first call is still running, or two devices on one account.
- Confidence: likely. What would settle it: a Deno run of two overlapping calls against a stubbed Moyasar.
- Suggested fix: direction only. Make the persist conditional on the attempt still having no invoice, treat zero rows changed as "someone else won", answer with the stored invoice and cancel the loser.
- Live step implied: function deploy.
- Fixed since the pinned commit: yes. Current tree: `payment-initiate/index.ts:195-220` (persist guarded by `.is('provider_checkout_ref', null).select('id')`), `:231-267` (`answerWithStoredInvoice` cancels an invoice this call created and answers with the stored one), and the other attempt writes at `:177`, `:186`, `:283`, `:313`, `:347`, `:359` carry the same guard. Effective today: no.

### F-EFP-07-S003 A refund Moyasar accepted can be left with no durable record when `finalize_order_refund` fails, and the failure is logged as a lost lease

- Severity: low
- Aspect: failure, data, truth of comments
- Where: supabase/functions/payment-refund/index.ts:303-323
- Effective: yes
- What is wrong: the finalize call is `const { data: finalized } = await admin.rpc('finalize_order_refund', ...)`. The `error` is discarded. `decideRefundLogging(finalized, ...)` treats anything other than `true` as a lost lease, so a transport or database error is logged as "refund lease lost; outcome not recorded" and the `integration_sync_logs` insert, which is the only other place the outcome is kept, is skipped. If the POST had succeeded, Moyasar's refund id (`verdict.providerRef`) is written nowhere. The row stays `processing` until `expire_stale_order_refund_claims` marks it `failed / lease_expired` at least 10 minutes later.
- Evidence: `payment-refund/index.ts:303` `const { data: finalized } = await admin.rpc(...)`; `:316-322` the `lost lease` warning; `moyasarRefund.ts:293` `if (finalized !== true) return { record: false, reason: 'lost_lease' };`; `20260729090000_payment_refund_scheduler.sql:150-156` the reaper's `failed / lease_expired`.
- How to reproduce or confirm: static. Make the RPC return an error (revoke execute from `service_role` on a local clone, or stub the client) after a successful POST and read the log line and the row.
- Impact: low. The reaper's text says "Verify with the provider before retrying", and the one-live-refund unique key prevents an automatic second refund, so the risk is an operator who sees `failed` for money that already went back, and no log line to tell them. Rare: needs finalize to fail after a successful POST.
- Confidence: confirmed in code.
- Suggested fix: direction only. Log the RPC error separately from a `false` result, and log the verdict and a shortened provider reference before the finalize call.
- Live step implied: function deploy.
- Fixed since the pinned commit: no. Current tree `payment-refund/index.ts:303` and `:318` are unchanged (file identical to pinned).

### F-EFP-07-S004 The admin "Test connection" reports success for any answer other than 401 or 403

- Severity: low
- Aspect: correctness, truth of comments
- Where: supabase/functions/payment-test-config/index.ts:155-171
- Effective: yes
- What is wrong: the probe requests a payment id that cannot exist and treats `!= 401` as "the key is valid". Only 401 and 403 are handled; a 429, a 5xx or a 407 from an upstream falls through to `ok: true`, "Moyasar accepted the key. Connection OK."
- Evidence: `:162` `if (resp.status === 401) {...}`, `:167` `if (resp.status === 403) ...`, `:168` `return json({ ok: true, message: ... Connection OK.` }`. The comment at `:156` says the valid key is "authorized (the API replies != 401)"; the expected reply for a missing payment is 404.
- How to reproduce or confirm: stub `moyasarFetch` to return 502 and call `action: 'test_connection'`.
- Impact: an operator can be told the live key and the static-IP proxy route work when Moyasar or the proxy is failing. `moyasarHttp.ts` header says this test "proves the route before live is switched on".
- Confidence: confirmed in code.
- Suggested fix: direction only. Accept 404 (and 2xx) as success and report any other status as unreachable or unexpected.
- Live step implied: function deploy.
- Fixed since the pinned commit: no. Current tree `payment-test-config/index.ts:162-168` is unchanged (file identical to pinned).

### F-EFP-07-S005 A JSON body of `null` crashes two handlers, and raw database errors are echoed to the caller

- Severity: low
- Aspect: inputs, failure, data
- Where: supabase/functions/payment-initiate/index.ts:48-52 (`body.orderId` on `null`), :88 and :503 (`json({ error: orderErr.message }, 400)`, `json({ error: sErr.message }, 400)`); supabase/functions/payment-test-config/index.ts:75-76 and :144 (`payload.action` on `null`)
- Effective: yes
- What is wrong: `JSON.parse('null')` succeeds, so `body` and `payload` are `null` and the next property read throws a `TypeError` outside any `try`, producing a bare 500. Separately, `orderId` / `checkoutSessionId` are coerced with `String(...)` and passed to a uuid column; a non-uuid makes PostgREST return a Postgres message, which `:88` and `:503` hand back verbatim.
- Evidence: `index.ts:49` `try { body = await req.json(); } catch { return json(...400) }` then `:50` `String(body.orderId ?? body.order_id ?? '')`. Confirmed under Node 22: `JSON.parse('null').orderId` throws `TypeError`.
- How to reproduce or confirm: POST the literal body `null` with a valid user JWT to `payment-initiate`.
- Impact: noise and a 500 for an authenticated caller; a slightly informative Postgres message. No access gained.
- Confidence: confirmed.
- Suggested fix: direction only. Validate that the parsed body is an object and that ids are uuid strings before querying; return a fixed message.
- Live step implied: function deploy.
- Fixed since the pinned commit: no. Current tree `payment-initiate/index.ts:50`, `:89`, `:581` and `payment-test-config/index.ts:76`, `:144` are unchanged.

### F-EFP-07-S006 A reused attempt hands back a URL for an invoice that has already expired, for the last minute of the attempt

- Severity: low
- Aspect: correctness, concurrency
- Where: supabase/functions/payment-initiate/index.ts:468-475 and :546-554; supabase/functions/\_shared/moyasar.ts:399, :427-444 (`invoiceExpiryForAttempt`)
- Effective: yes
- What is wrong: an invoice is created to end `INVOICE_EXPIRY_MARGIN_MS` (60 s) before its attempt. `begin_*_attempt` reuses the attempt until `expires_at`. In that last minute the function returns the stored URL without checking the invoice's own state, and the response lacks `needsVerify`.
- Evidence: `moyasar.ts:399` `export const INVOICE_EXPIRY_MARGIN_MS = 60_000;`, `:427-444` `ends = Math.min(fresh, attemptEnds - INVOICE_EXPIRY_MARGIN_MS)`; `index.ts:468` `if (attempt.reused && attempt.checkout_url && attempt.provider_checkout_ref) {` returns it directly. The RPC result carries no `expires_at`, so the caller cannot tell.
- How to reproduce or confirm: static; or a local clone with an attempt whose `expires_at` is 30 s away.
- Impact: a customer who dwells near the 30-minute limit sees an expired hosted page and a retry within the minute returns the same dead URL. It self-heals once verify closes the attempt. No money moves.
- Confidence: likely.
- Suggested fix: direction only. Return `expires_at` from the RPC, or send `needsVerify` for reused attempts in the final margin.
- Live step implied: function deploy; a migration only if the RPC signature is changed.
- Fixed since the pinned commit: no. Current tree `payment-initiate/index.ts:546` and `:628` are unchanged in this respect.

### F-EFP-07-S007 payment-refund answers with provider state before it checks the shared secret

- Severity: low
- Aspect: authorization, data, failure
- Where: supabase/functions/payment-refund/index.ts:54-70
- Effective: yes
- What is wrong: the function reads the payment configuration with the service-role client and returns on three config states before the secret is compared. An unauthenticated caller learns whether payment is enabled, the configured provider name (`provider is '<name>'`, a free-text value an administrator sets) and whether the trigger secret is configured (503 versus 401). Every unauthenticated request also costs a service-role read, and there is no rate limit. The comment at `:64-65` says the secret gate is "REQUIRED and constant-time, matching lazywait-sync"; the gate does not come first.
- Evidence: `:55` `const cfg = await getProviderConfig(admin, 'payment');`, `:56-62` the `disabled` and `ignored` returns, `:66-70` the secret checks. `timingSafeEqual` (`moyasar.ts:159-164`) returns early on a length mismatch, which reveals only the secret's length.
- How to reproduce or confirm: POST with no header to the function URL and read the body.
- Impact: small configuration disclosure. It does not allow a refund.
- Confidence: confirmed.
- Suggested fix: direction only. Check the secret first (it must come from somewhere other than the row it depends on, or the row read must come first and be answered uniformly), and return one uniform refusal.
- Live step implied: function deploy.
- Fixed since the pinned commit: no. Current tree `payment-refund/index.ts:55-70` is unchanged (file identical to pinned).

### F-EFP-07-S008 The order-first branch of payment-initiate has no caller and rests on a read policy that lets any staff role start a payment attempt on a customer's order

- Severity: low
- Aspect: authorization, dead code
- Where: supabase/functions/payment-initiate/index.ts:77-95 and :418-487 (`initiateMoyasar`); supabase/migrations/20260707120500_orders.sql:112-117 (`orders_select_own_or_staff`)
- Effective: yes (reachable), unused by the shipped clients
- What is wrong: ownership of an order is established only because the user-client read returns the row. The policy is `customer_id = auth.uid() or public.is_staff()`, so a staff-role caller reads every order. The only client of this function in the repository (`apps/mobile/src/services/api.ts:486-488`) sends `checkoutSessionId`; nothing sends `orderId`. The branch is a duplicate of the session flow kept alive without a caller.
- Evidence: `index.ts:79-87` read through `supaUser`, `:90` `already_paid`, `:95` `return await initiateMoyasar(admin, order, cfg, lang);`. The session flow, by contrast, reads from `checkout_sessions`, whose only policy is owner-only (`checkout_sessions_select_own`).
- How to reproduce or confirm: call the function as a staff user with another customer's online, unpaid `orderId` on a local clone; an attempt row appears and a checkout URL is returned.
- Impact: low. A staff member can open an attempt and obtain the hosted checkout link for a customer's unpaid order; they cannot mark anything paid. It also doubles the surface the money lens has to cover.
- Confidence: likely (no execution of the function).
- Suggested fix: direction only. Remove the order-first branch, or compare `orders.customer_id` to the caller using the service-role read.
- Live step implied: function deploy.
- Fixed since the pinned commit: no. Current tree `payment-initiate/index.ts:80-96` is unchanged in this respect.

### F-EFP-07-S009 payment-return deliberately sidesteps the platform's HTML sandbox and sets no policy of its own

- Severity: info
- Aspect: defence in depth, tests
- Where: supabase/functions/payment-return/index.ts:76-81
- Effective: yes
- What is wrong: the page is served as `text/HTML; charset=utf-8` so that Supabase's lowercase `text/html` to `text/plain` plus `default-src 'none'; sandbox` rewrite does not apply. That is a documented workaround, and the page reflects only a strict UUID (checked, below). But it removes a platform control, adds none (no `Content-Security-Policy`, no `X-Content-Type-Options`), and depends on a case-sensitivity quirk that the platform can change, after which the return page would render as raw source and the redirect would stop.
- Evidence: `:78` `'Content-Type': 'text/HTML; charset=utf-8',`. The only test of this header is a source-text match (`paymentWiring.test.ts:743`), not a behaviour test.
- How to reproduce or confirm: request the deployed page and read the response headers.
- Impact: none today. The reflected value is passed through `queryUuid` (strict UUID after cutting at the first `?`) and `escapeHtmlAttr`; I ran it with `"><script>`, a trailing newline, a leading space, `%0a` and a second `?`, and each produced either the fixed link or the bare scheme.
- Confidence: confirmed.
- Suggested fix: direction only. Add a minimal CSP (`default-src 'none'; style-src 'unsafe-inline'`) and `nosniff` to the response.
- Live step implied: function deploy.
- Fixed since the pinned commit: no. Current tree `payment-return/index.ts` is identical to pinned.
