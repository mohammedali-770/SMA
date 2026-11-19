# EFP-07 findings: payment Edge Functions (initiate, refund, return, test-config)

Package files, all read in full from disk at the pinned tree (blobs recomputed
with `git hash-object`, all equal to `ledger.tsv`):
`supabase/functions/payment-initiate/index.ts` (1-200, 201-400, 401-563),
`supabase/functions/payment-refund/index.ts` (1-170, 171-337),
`supabase/functions/payment-return/index.ts` (1-83),
`supabase/functions/payment-return/returnLink.test.ts` (1-77),
`supabase/functions/payment-return/returnLink.ts` (1-45),
`supabase/functions/payment-test-config/index.ts` (1-180, 181-343).

Method. Lenses §5.1 on every line, and §5.4 (payments). Executed, local only:

- `npx vitest run` on `payment-return/returnLink.test.ts`,
  `_shared/paymentInitiateGuards.test.ts`, `_shared/paymentRefundQueue.test.ts`,
  `_shared/adminAuthWiring.test.ts`, `_shared/paymentWiring.test.ts` and
  `_shared/paymentTestCheckout.test.ts`: 6 files, 173 tests, all pass.
- One clone of `sma_chain_template` (`audit_efp_07_1`, dropped afterwards) to
  read the effective `begin_session_attempt`, `begin_payment_attempt` and
  `is_staff`, the `payment_records` indexes, the select policies on `orders`
  and `checkout_sessions`, and the column grants the caller-client reads need
  (all ten columns selectable by `authenticated`).
- A scratch Vitest file outside the repository (scratchpad, not committed)
  that drives the real `payment-initiate` and `payment-webhook` handlers over
  the repository's own fakes (`_shared/__fixtures__/paymentFakes.ts`,
  `paymentRuntime.ts`) to test two concurrent initiates (F-EFP-07-001).

What holds, so it is not re-examined later:

- The amount charged is never a client value. The order path charges
  `orders.total` read through the caller's client (`payment-initiate/index.ts:79-87`,
  `:478`) and the session path `checkout_sessions.total` (`:498-502`, `:557`);
  `begin_*_attempt` copies the same row total into `payment_records.amount`
  (clone: `values (p_session_id, v_provider, 'initiated', v_session.total, ...)`).
  The invoice currency is the attempt's (`:157`, `:264`), not the configured one.
- The 1.00 SAR floor is enforced before any attempt (`:429`, `:510-513`) and
  again in SQL (`if v_session.total < 1.00 then raise exception`).
- A cancelled order cannot open an attempt (`begin_payment_attempt`:
  `if v_order.status = 'cancelled' then raise exception 'Order is cancelled'`),
  tested at `paymentInitiateGuards.test.ts:163-180`.
- TEST mode: refused against the configured mode before the RPC (`:441`, `:521`)
  and against the stored attempt mode after it (`:455-458`, `:535-538`), with
  `PAYMENT_ALLOW_TEST_CHECKOUT` honoured only as the exact string `'true'`
  (`_shared/paymentTestCheckout.ts`) and only while the gateway is still
  configured TEST (`:378-380`).
- The checkout URL handed to the app is https on `moyasar.com` or a subdomain,
  without credentials or port (`_shared/moyasar.ts` `customerCheckoutUrl`), on
  both the new and the reused path (`:175`, `:469`, `:547`).
- `payment-return` reflects only a strict UUID into a fixed `spicymeal://`
  link, HTML-escaped (`returnLink.ts:7`, `:34-40`, `:43-45`); no provider
  parameter is read and nothing is written.
- Since #511 none of the four functions calls the POS. A grep for `lazywait`,
  `paymentSync` and `kick` over the package finds only two comments in
  `payment-refund/index.ts` (`:44`, `:64`); the same grep finds
  `_shared/paymentSync.ts` (known positive). `payment-test-config`'s
  `verify_order` reaches `verifyMoyasarAttempt`, whose confirm path kicks the
  internal `lazywait-sync` worker after a paid confirm
  (`_shared/moyasarVerify.ts:512-514`), not Lazywait itself.
- `payment-refund` POSTs a refund only on the first attempt or after Moyasar
  positively reports nothing refunded (`:231-250`), so a timed-out POST is never
  blindly repeated; a lost lease records nothing (`:316-323`).
- `payment-test-config` gates on `getUser()` then `is_admin()` through the
  caller's client (`:67-73`), and `adminAuthWiring.test.ts:211-268` pins the
  four actions, the forced TEST key and the confirm call.

Test gaps (no finding of their own): no test drives two concurrent
`payment-initiate` calls (F-EFP-07-001); no test covers `test_connection`'s
status mapping beyond the IP-allowlist case (F-EFP-07-003); `payment-return/index.ts`
has no handler test (its helpers are tested).

### F-EFP-07-001 Two concurrent payment-initiate calls open two invoices and the later write orphans one, so a customer can pay an invoice no order or session will ever match

- Severity: high
- Aspect: money, concurrency
- Where: `supabase/functions/payment-initiate/index.ts:188-195` (persist update), `:217-233` (reconcile on a reused attempt), `:274-281` (create); effective `public.begin_session_attempt` and `public.begin_payment_attempt` (reuse branch); `supabase/functions/payment-webhook/index.ts:163-181` (lookup by `provider_checkout_ref`)
- Effective: yes
- What is wrong: `begin_*_attempt` commits the attempt before the invoice is created, and returns it to a second concurrent caller as `reused = true` with `provider_checkout_ref` null. That caller reconciles with `findInvoiceByReference`; if the first caller's create has not yet landed at Moyasar the list is empty, so it creates a second invoice. Both callers then persist with an unconditional `update(...).eq('id', attemptId)`, so the row keeps only the last invoice id, while each caller has already been handed (or is about to hand out) its own checkout URL. The other invoice belongs to no row. Its payment is acknowledged by the webhook as an unknown payment, `payment-verify` never asks it (it reads only `provider_checkout_ref` of attempt rows), and the session gets no order.
- Evidence: `:188-195` `await admin.from('payment_records').update({ provider_checkout_ref: invoiceId, checkout_url: invoiceUrl, ... }).eq('id', attemptId);` (no `.is('provider_checkout_ref', null)` guard). Clone, `begin_session_attempt`: `select * into v_existing from public.payment_records where checkout_session_id = p_session_id and provider = v_provider and status = 'initiated' ... return query select v_existing.id, ..., true;`. `payment-webhook/index.ts:165` `.eq('provider', 'moyasar').eq('provider_checkout_ref', invoiceId)` then `:174-181` `error: 'unknown payment'` and `return json({ status: 'acknowledged', reason: 'unknown payment' }, 200)`. Scratch run on the repository fakes, call A held before its POST reaches Moyasar, call B started 300 ms later: `["before-post","A",200,"inv_2","B",200,"inv_1","posts",2,...,"attempts",1,"stored",["inv_2"]]`, then paying `inv_1` and delivering its webhook: `["webhook for orphan invoice","inv_1",200,{"status":"acknowledged","reason":"unknown payment"},"session order_id",null]`. With A's invoice already created before B runs, B adopts it correctly (`"posts",1`), so the window is A's create latency.
- How to reproduce or confirm: in a scratch Vitest file that mocks `_shared/supabaseClient.ts` as `paymentInitiateGuards.test.ts:7-10` does, wrap `globalThis.fetch` so the first `POST /v1/invoices` waits on a promise; start `call('payment-initiate', { checkoutSessionId })`, wait, run a second identical call, release the first; then `moyasar.pay(<the invoice id not stored on the attempt>, 'pay_x', 'paid')` and `webhook(payment)`.
- Impact: a customer charged with no order created, visible only as a `skipped` `integration_sync_logs` row with `error = 'unknown payment'`. The server has no guard; the app's guard is a per-component ref (`apps/mobile/src/features/checkout/CheckoutScreen.tsx:913-914`). A remount of the checkout screen or a cold start while the first initiate is in flight goes through recovery, which answers `resume` for an unresolved session and calls `runOnlinePayment` again (`CheckoutScreen.tsx:319-328`, `pendingSession.ts:239`), which is a second concurrent initiate. The window is the invoice create latency, up to the 15 s timeout (`:280`), longer through a slow static-IP proxy. Reachable only while online payment is enabled.
- Confidence: confirmed for the server mechanism (executed on the repository's fakes, which model the RPC reuse and the webhook lookup); likely for the client trigger, which was read and not executed. Settled by a device test that backgrounds or leaves the checkout during "opening".
- Suggested fix: make the persist conditional (`.is('provider_checkout_ref', null)`) and, when it matches no row, cancel the invoice just created and answer with the stored one; or serialise invoice creation per attempt (a claim column set by the RPC). Also consider having the webhook fall back to `metadata.reference_transaction` to find the attempt.
- Live step implied: Edge Function deploy of `payment-initiate` (owner action, §5; payment freeze §6 if still in force).

### F-EFP-07-002 An invoice-create answer that may have created an invoice closes the attempt without reconciling, so the next start can leave two payable invoices

- Severity: low
- Aspect: money, failure
- Where: `supabase/functions/payment-initiate/index.ts:296-306` (non-2xx), `:164-172` (2xx without id or url)
- Effective: yes
- What is wrong: only a thrown request is reconciled (`:282-294`). A non-2xx answer, including a 5xx or a gateway or proxy error returned after Moyasar created the invoice, and a 2xx whose body does not parse (`resp.json().catch(() => ({}))`, then `persistAndReturn({})`), mark the attempt `failed` without asking Moyasar. The next start opens a new attempt with a new `reference_transaction` and a new invoice. An invoice created by the failed call stays payable until its `expired_at` and, like F-EFP-07-001, matches no row.
- Evidence: `:296-305` `if (!resp.ok) { ... status: 'failed', failure_code: ...` (the template `create_${resp.status}`) and `:167-170` `if (!invoiceId || !invoiceUrl) { await admin.from('payment_records').update({ status: 'failed', failure_code: 'no_invoice_url', ...`; contrast `:283-287` `DELIBERATELY NOT RETRIED ... Reconcile instead.`
- How to reproduce or confirm: in the fake harness, make the first `POST /v1/invoices` create the invoice and answer 502; call `payment-initiate` twice; observe two invoices and the first unmatched.
- Impact: rare (requires a server-side error after the invoice was created), but the outcome is a charge with no order. A 4xx validation error creates nothing and is correctly closed.
- Confidence: likely; whether Moyasar or the proxy can answer 5xx after creating an invoice is unknown.
- Suggested fix: on 5xx, 0, or an unparseable 2xx, keep the attempt `initiated` and reconcile by reference as the thrown path does; close it only on a 4xx.
- Live step implied: deploy of `payment-initiate`.

### F-EFP-07-003 test_connection reports "Connection OK" for any answer other than 401 or 403

- Severity: low
- Aspect: failure, truth of names
- Where: `supabase/functions/payment-test-config/index.ts:155-168`
- Effective: yes
- What is wrong: the probe expects a 404 for a non-existent payment, but every status other than 401 and 403 is reported as success, including 429, 5xx, a 400 and any error page a proxy returns with a non-401 status. The console's readiness signal can be green while Moyasar or the proxy is failing.
- Evidence: `:162` `if (resp.status === 401) {`, `:167` `if (resp.status === 403) return ...`, `:168` `return json({ ok: true, message: ... 'Connection OK.' }, 200);` (a template literal naming the mode)
- How to reproduce or confirm: a Vitest case that answers `GET /v1/payments/<id>` with 500 and calls the action as an admin; the reply is `ok: true`.
- Impact: an operator told the gateway is reachable when it is not; no money effect.
- Confidence: confirmed by reading; not executed.
- Suggested fix: treat 404 (and perhaps 200) as success and report other statuses as "Moyasar answered HTTP n".
- Live step implied: deploy of `payment-test-config`.

### F-EFP-07-004 payment-refund tells an unauthenticated caller whether payment is enabled and which provider is configured before it checks the secret

- Severity: low
- Aspect: authorization, data
- Where: `supabase/functions/payment-refund/index.ts:54-70`
- Effective: yes
- What is wrong: `verify_jwt = false` (`supabase/config.toml:106-107`), and the function reads the payment row with the service-role client and answers `disabled` or `provider is '<name>'` before comparing `x-refund-secret`. Every anonymous POST also causes a service-role read of the row holding `secret_config`.
- Evidence: `:55-62` `const cfg = await getProviderConfig(admin, 'payment'); if (!cfg || !cfg.enabled) { return json({ status: 'disabled', ... }) } ... return json({ status: 'ignored', reason: ... }, 200);` where the reason is the template `provider is '${cfg.providerName}'` and only then `:66-70` the secret check.
- How to reproduce or confirm: a Vitest case with the payment row disabled, calling `refundRun('wrong-secret')`; the reply is 200 `disabled`, not 401.
- Impact: small disclosure of configuration state to anyone who knows the function URL, and unauthenticated database reads; no money effect, because nothing past the gate runs without the secret.
- Confidence: confirmed by reading.
- Suggested fix: check the secret first, answering 401 or 503 identically whatever the configuration.
- Live step implied: deploy of `payment-refund` (frozen work under §6 unless excepted).

### F-EFP-07-005 Comments say RLS proves the caller owns the order or session, but the policies also admit admin and accountant, who can then drive service-role payment writes on another customer's checkout

- Severity: low
- Aspect: authorization, truth of comments
- Where: `supabase/functions/payment-initiate/index.ts:18-20`, `:61-66`, `:77-78`, `:496-497`; policies `orders_select_own_or_staff`, `checkout_sessions_select_own`
- Effective: yes
- What is wrong: the comments state that the caller-client read returns the row "only if they own it". The effective select policies are `(customer_id = auth.uid()) OR is_staff()`, and `is_staff()` is `current_app_role() in ('admin','accountant') and jwt_has_aal2()`. Such a caller passes the gate and then, through the service-role client, opens an attempt and a Moyasar invoice on a customer's session or order, or retires a below-minimum session (`:511`, `retireUnpayableSession`).
- Evidence: clone `pg_policies`: `checkout_sessions_select_own|SELECT|{authenticated}|((customer_id = ( SELECT auth.uid() AS uid)) OR ( SELECT is_staff() AS is_staff))`; `is_staff` body quoted above; `:496-497` `Read the session AS THE USER — RLS returns it only if they own it`.
- How to reproduce or confirm: on a clone, sign a JWT for an `accountant` with `aal2` and select another customer's `checkout_sessions` row; it is returned.
- Impact: small: staff at AAL2 are trusted, and the invoice they could open is for the customer's own total. The defect is that the comments overstate the guarantee a later change may rely on.
- Confidence: confirmed by reading the policy and function; the select itself was not executed as that role.
- Suggested fix: either filter by `customer_id = user.id` explicitly in the function, or correct the comments.
- Live step implied: none for the comments; deploy if the filter is added.

### F-EFP-07-006 The order path returns raw PostgREST error text to the customer

- Severity: info
- Aspect: data, failure
- Where: `supabase/functions/payment-initiate/index.ts:88`, `:503`
- Effective: yes
- What is wrong: `return json({ error: orderErr.message }, 400)` echoes the database error, for example the invalid-UUID message that quotes the caller's input. On the session path the ownership read at `:67-69` drops its error first, so `:503` is reachable only on a later database error.
- Evidence: `:88` `if (orderErr) return json({ error: orderErr.message }, 400);`
- How to reproduce or confirm: POST `{ "orderId": "x" }` with a valid customer JWT on a local stack.
- Impact: none beyond revealing that the backend is PostgREST; recorded for consistency with the other error bodies, which are generic.
- Confidence: confirmed by reading.
- Suggested fix: return the generic message and log the detail.
- Live step implied: deploy of `payment-initiate`.
