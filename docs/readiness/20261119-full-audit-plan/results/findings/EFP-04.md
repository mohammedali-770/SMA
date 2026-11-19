# EFP-04 findings: Moyasar transport, refund decisions and payment confirmation

Package files, all read in full from disk at the pinned tree (blobs recomputed
with `git hash-object`, all equal to `ledger.tsv`):
`supabase/functions/_shared/moyasarHttp.ts` (1-202),
`supabase/functions/_shared/moyasarHttp.test.ts` (1-154),
`supabase/functions/_shared/moyasarRefund.ts` (1-240, 241-442),
`supabase/functions/_shared/moyasarRefund.test.ts` (1-170, 170-336),
`supabase/functions/_shared/moyasarVerify.ts` (1-305, 305-563, 563-689),
`supabase/functions/_shared/paymentAfterResponse.test.ts` (1-56).

Method. Lenses §5.1 on every line and §5.4 (payments). Context read but not
audited here (other packages own it): `_shared/moyasar.ts` (the helpers these
files import), `_shared/paymentSync.ts`, `_shared/paymentTestCheckout.ts`,
`payment-webhook/index.ts:120-215`, `payment-verify/index.ts:270-380`,
`payment-initiate/index.ts:205-330` and `payment-refund/index.ts:130-310`.
Executed, local only:

- `npx vitest run` on the three test files of this package: 3 files, 55 tests,
  all pass. On the six handler-level suites that exercise `moyasarVerify.ts`
  (`moyasarDuplicatePayment`, `paymentVerifyTerminal`, `paymentTestCheckout`,
  `paymentWiring`, `paymentInitiateGuards`, `paymentRefundQueue`): 6 files,
  193 tests, all pass.
- A probe run under vitest against a scratch copy of `_shared/` outside the
  repository (outputs quoted in the findings below).
- One clone of `sma_chain_template` (`audit_efp_04_1`, dropped afterwards) to
  read the effective `finalize_checkout_session`, `confirm_order_payment` and
  `open_order_refund_record`, and the `order_refunds` table.

What holds, so it is not re-examined later:

- **Amount and currency come from the server.** `checkPaymentBinding`
  (`moyasar.ts:941-975`) compares the retrieved payment with the stored
  attempt (`amount`, `currency`, `provider_checkout_ref`) in minor units; the
  values sent to `finalize_checkout_session` and `confirm_order_payment`
  (`moyasarVerify.ts:355`, `:396`, `:476`) are the retrieved amount, which the
  binding has just forced equal to the attempt's. Both RPCs re-check it against
  the session or order total under a row lock (`finalize`:
  `round(coalesce(p_amount,0), 2) <> round(v_session.total, 2)`;
  `confirm`: `p_amount is distinct from v_order.total`).
- **Paid status is fetched, never trusted.** Every confirmation passes through
  `validateAndConfirmMoyasarPayment`, whose `payment` argument is either the
  invoice fetched with our secret key (`verifyMoyasarAttempt`, `:571`, `:606`)
  or the payment fetched by id (`payment-webhook/index.ts:194`). The webhook
  body only chooses which attempt to look at.
- **TEST against live.** `attempt.mode !== 'live'` refuses confirmation unless
  the mode is exactly `'test'` and `PAYMENT_ALLOW_TEST_CHECKOUT` is exactly
  `'true'` (`:341-353`, `paymentTestCheckout.ts`); a null mode is refused. The
  mode is the stored attempt's, selected from `payment_records`.
- **Duplicate payments.** The stamp-then-read-back (`:143-158`), the
  order-lock decision in `confirm_order_payment` (`order_already_paid_by_another_payment`)
  and the session read-back (`:422-431`) were traced for: same payment twice
  concurrently, two payments on one invoice, two invoices on one session, and a
  replayed webhook. Each converges on one paid row; the others become
  `failed`/`duplicate_payment` records. `moyasarDuplicatePayment.test.ts`
  covers each case and passes.
- **Since #511, no payment code here calls the POS.** The only outbound call
  other than Moyasar is `triggerLazywaitSyncOnce` (`:514`), which POSTs to our
  own `lazywait-sync` function (`paymentSync.ts`, `internalFunctionUrl(url, 'lazywait-sync')`).
  Searched `lazywait|online-payment|fetch(` over the three modules; the search
  found the known positive `moyasarVerify.ts:72` and nothing that reaches a
  Lazywait host.
- **No SSRF.** Every URL is `MOYASAR_API_BASE` plus a path whose id is
  `encodeURIComponent`-escaped (`moyasarVerify.ts:87`, `:98`, `:103`, `:666`;
  `moyasarRefund.ts:69`, `:74`). The proxy URL comes from a server secret.
- **Logging.** No secret key, proxy credential, card number or customer field
  is logged: errors log only their `name` (`moyasarVerify.ts:80`), attempt ids
  are truncated to 36 characters, and `redacted()` strips every form of the
  proxy credentials from a proxied error (`moyasarHttp.ts:146-154`, tested at
  `moyasarHttp.test.ts:119-130`).
- **Refunds are always full and one per order.** `open_order_refund_record`
  inserts `coalesce(v_pay.amount, new.total)` with idempotency key
  `'refund_' || replace(new.id::text, '-', '')` and `on conflict do nothing`,
  and it is the only function that inserts into `order_refunds` (catalog
  search on the clone). This bounds F-EFP-04-002 and F-EFP-04-005.

### F-EFP-04-001 A failed `finalize_checkout_session` or `confirm_order_payment` call on a genuine paid payment is answered as a terminal failure and acknowledged to Moyasar, so nothing retries it

- Severity: medium
- Aspect: payments, failure handling, idempotency
- Where: `supabase/functions/_shared/moyasarVerify.ts:402-412` (session path), `:486-492` (order-first path); consumers `supabase/functions/payment-webhook/index.ts:204-209`, `supabase/functions/_shared/moyasar.ts:1137-1141` (`verifyAnswerStatus`)
- Effective: yes
- What is wrong: when the payment is settled and fully bound (`outcome === 'paid' && allMatch`), any `error` from the confirming RPC, including a transient one (connection reset, statement timeout, PostgREST 5xx), returns `{ outcome: 'failed', paid: false, reason: 'finalize_failed' | 'confirm_failed' }`. The module treats the equivalent uncertainty one step earlier the opposite way: a stamp or read-back that fails returns `'pending'` "because the payment may be genuine, and the app clears its saved session on a terminal answer" (`:387-389`, `:467-469`), and the webhook answers 503 for those so Moyasar redelivers (`payment-webhook/index.ts:204-207`). For `finalize_failed` and `confirm_failed` the webhook answers 200 `acknowledged`, and payment-verify maps `'failed'` to the terminal `failed` status. The error is not inspected, so a definitive refusal (session `cancelled`, amount mismatch, both `P0001`) and a transient fault are treated alike.
- Evidence: `moyasarVerify.ts:402` `if (error || !data) {` … `:411` `return { outcome: 'failed', paid: false, reason: 'finalize_failed' };`; `:486` `if (error) {` … `:491` `return { outcome: 'failed', paid: false, reason: 'confirm_failed' };`. `payment-webhook/index.ts:204` `if (result.reason === 'stamp_failed' || result.reason === 'readback_failed') {` `:205` `return json({ status: 'retry', reason: result.reason }, 503);` and `:209` `return json({ status: result.paid ? 'paid' : 'acknowledged', outcome: result.outcome }, 200);`. `moyasar.ts:1137-1141` `verifyAnswerStatus` returns `outcome` (`'failed'`) when not paid; `:1144` lists `failed` in `SESSION_TERMINAL_STATUSES`. Search for a test of either reason: `grep -rl finalize_failed supabase/functions --include=*.test.ts` returns nothing; the same search for `stamp_failed` returns three files, so the search works. `confirm_failed` appears only as an absence check (`moyasarDuplicatePayment.test.ts:341`).
- How to reproduce or confirm: in `moyasarDuplicatePayment.test.ts`'s harness, make the fake `finalize_checkout_session` (or `confirm_order_payment`) throw a non-`P0001` error once, deliver the webhook, and observe a 200 `acknowledged`, the attempt left `initiated` with the payment id stamped, and payment-verify answering `failed`; a second webhook delivery is never requested.
- Impact: a customer whose card was charged is told the payment failed (key `payUnknown`, "contact support if an amount was deducted"), the app drops the saved session, Moyasar stops redelivering, and no order exists (session path) or the order stays unpaid (order path). Staff are told: the sync-log row feeds watchdog rule R17 and the "payments needing attention" card (`…_refund_retry_backoff.sql:917-948`), so the money is not silent, but recovery is manual where a redelivery would have completed it.
- Confidence: likely. The code path is confirmed; how often PostgREST returns a transient RPC error under load is not measured. Settled by the reproduction above.
- Suggested fix: classify the RPC error. Treat `P0001` refusals as definitive (as now) and anything else as `'pending'` with a reason the webhook maps to 503, as `stamp_failed` is; add tests for both reasons.
- Live step implied: a deploy of payment-webhook, payment-verify and payment-test-config (all bundle this module); payment code is under the §6 freeze, so an owner decision first.

### F-EFP-04-002 The refund reconcile reads any 200 body without the payment's fields as "nothing refunded", which is the one answer that permits a second refund POST

- Severity: medium
- Aspect: payments, refunds, idempotency, truth of comments
- Where: `supabase/functions/_shared/moyasarRefund.ts:165-200` (`resolveRefundFromPayment`), `:341-346` (`decideAfterReconcile`); caller `supabase/functions/payment-refund/index.ts:197-206`; test `supabase/functions/_shared/moyasarRefund.test.ts:163-166`
- Effective: yes (the worker that runs it is deployed; whether its cron is on is live state, not read)
- What is wrong: the documented safety rule is "Only one answer permits another POST: the provider positively reporting that nothing has been refunded" (`moyasarRefund.ts:338-339`), and "a timeout, a 5xx, an unparseable body … is NOT the same as 'nothing was refunded'" (`:333-336`). But the caller parses the lookup with `lookup.json().catch(() => ({}))` (`payment-refund/index.ts:204`), and `resolveRefundFromPayment({})` returns `pending` with no failure code, which `decideAfterReconcile` turns into `{ action: 'post' }`. A 200 whose body is truncated, not JSON, or lacks `id`/`status`/`refunded` is therefore read as a positive "nothing refunded". The resolver never checks that the body is the payment it asked for (`id` equal to the charge ref) or that `refunded` is present. The unit test pins the permissive behaviour: `'never throws on a malformed payment'` asserts `resolveRefundFromPayment({}, 4550).outcome` is `'pending'`.
- Evidence: probe output, real module: `empty-> {"outcome":"pending","providerRef":null,"failureCode":null,"errorSafe":null} {"action":"post"}`; an error-shaped body `{type:'api_error',message:'x'}` gives `{"action":"post"}` too. `moyasarRefund.ts:171` `const refunded = Number(payment?.refunded ?? 0);` `:199` `return { outcome: 'pending', providerRef, failureCode: null, errorSafe: null };`.
- How to reproduce or confirm: `decideAfterReconcile(resolveRefundFromPayment({}, 4550))` returns `{ action: 'post' }`; in the `paymentRefundQueue.test.ts` harness, make the payment GET return `200` with body `''` on a refund whose `attempt_count` is 2 and observe a second refund POST.
- Impact: bounded by facts outside this file. Refunds are always the full paid amount and there is one per order (`open_order_refund_record`), and Moyasar accepts a refund amount only up to the payment amount (`docs/integrations/Moyasar_API_Reference.md:238`). So after a first refund that landed, the second POST should be refused with a 4xx and the row parked `failed` (`http_4xx`) although the customer was refunded, which misleads staff into a possible manual re-refund. Money moves twice only if Moyasar's cap does not hold, which was not verified against a live account.
- Confidence: confirmed for the decision (probe); likely for the impact.
- Suggested fix: in `resolveRefundFromPayment`, return a non-postable verdict unless the body's `id` equals the requested payment id and `refunded` is a finite number; have the caller pass `null` on a parse failure. Change the malformed-body test to expect "do not post".
- Live step implied: a payment-refund deploy, under the §6 freeze.

### F-EFP-04-003 `findInvoiceByReference` answers "positively no such invoice" for any 200 it cannot read as a list, and reads only the first page

- Severity: low
- Aspect: payments, idempotency, truth of comments, tests
- Where: `supabase/functions/_shared/moyasarVerify.ts:646-650` (comment), `:659-689`; `:77` (`moyasarRequest` turns an unparseable body into `{}`); caller `supabase/functions/payment-initiate/index.ts:217-232`
- Effective: yes
- What is wrong: the comment promises `{ ok: true, invoice: null }` "only when Moyasar positively answered with a list that contained no match". The code returns that for any 200 body: an unparseable body becomes `{}` (`:77`), which is neither `body.invoices` nor an array, so `list` is `[]` and the answer is `ok: true`. It also reads one page; if Moyasar ever ignored the metadata filter (the risk the comment names at `:641-644`), a match beyond the first page would be missed and reported as absent. payment-initiate treats that answer as permission to create a new invoice (`payment-initiate/index.ts:230-231`).
- Evidence: probe with `fetch` returning `new Response('<html>ok</html>', { status: 200 })`: `findInvoice unparseable-> {"ok":true,"invoice":null}`. `moyasarVerify.ts:671-675` `Array.isArray(body.invoices) ? … : Array.isArray(body) ? … : [];`. Tests: the only path exercised is the fake's always-filtered list (`__fixtures__/paymentFakes.ts:901-905`, via `paymentInitiateGuards.test.ts:50-69`); the `ok: false` branch, the adoption branch and the local re-check have no test (search for `findInvoiceByReference` in `*.test.ts` finds nothing; the same search for `resolveRefundFromPayment` finds `moyasarRefund.test.ts`).
- How to reproduce or confirm: as the probe; or make the fake list endpoint return the unfiltered set.
- Impact: a second invoice for one attempt. The first was created by a call whose response never arrived, so its URL was never shown to the customer; harm is an orphan invoice, not a double charge. Low.
- Confidence: confirmed.
- Suggested fix: return `ok: false` unless `body.invoices` is an array (or the body is one); treat a page that may be incomplete as unknown; add tests for the three untested branches.
- Live step implied: payment-initiate deploy, under the §6 freeze.

### F-EFP-04-004 `parseMoyasarProxyUrl` accepts a plain `http://` proxy, which sends the proxy's credentials in clear text, and a replaced proxy client is never closed

- Severity: low
- Aspect: secrets, data in transit, resources
- Where: `supabase/functions/_shared/moyasarHttp.ts:69` (protocol check), `:114-143` (`clientFor`); test `supabase/functions/_shared/moyasarHttp.test.ts:49-55`
- Effective: no today for the credential half: the proxy is unset unless the owner sets `MOYASAR_PROXY_URL`, which was not read live.
- What is wrong: `http:` is accepted beside `https:`. With an `http://` proxy URL the CONNECT request and its `Proxy-Authorization: Basic …` header cross the network to the proxy unencrypted. The header comment is right that the Moyasar secret key stays inside the TLS tunnel (`:28-30`), but says nothing about the proxy credential, which it treats as a secret elsewhere (`:40-42`). Separately, `clientFor` replaces `proxyClient` when the secret changes without calling `close()` on the previous `Deno.HttpClient`.
- Evidence: `moyasarHttp.ts:69` `if ((url.protocol !== 'http:' && url.protocol !== 'https:') || !url.hostname) return { kind: 'invalid' };`; `:141` `proxyClient = { raw, client };` with no close of the old one. The test pins `http://user:p%40ss@proxy.example:3128` as valid.
- How to reproduce or confirm: read; or capture the CONNECT to a local http proxy.
- Impact: anyone on the path to the proxy can read its credentials and use the proxy's static IP, which is on Moyasar's Allowed IPs list. That alone does not authorize a Moyasar call (the secret key is still needed), so the allow-list loses its value as a second factor rather than failing outright. The unclosed client is a small per-isolate leak.
- Confidence: likely (standard HTTP proxy behaviour; Deno's `proxy.rs` was not read here).
- Suggested fix: prefer or require `https:` for a proxy with credentials, or record in `docs/` why `http:` is accepted; close the replaced client.
- Live step implied: none for the code; the owner's choice of proxy URL is dashboard state.

### F-EFP-04-005 `resolveRefundFromPayment` compares the payment's cumulative refunded total with this refund's amount, and its partial-refund premise is unverified

- Severity: low
- Aspect: money, truth of comments, dead code
- Where: `supabase/functions/_shared/moyasarRefund.ts:153-163`, `:178-183`; test `supabase/functions/_shared/moyasarRefund.test.ts:128-133`
- Effective: no. Unreachable while refunds are one full refund per order.
- What is wrong: `refunded` is the payment's cumulative refund total (`Moyasar_API_Reference.md:240-242`), but it is compared with the amount of the refund being resolved. If a payment ever carried two refunds, an earlier one would satisfy `refunded >= expected` for a later refund that never landed, and that refund would be written `succeeded`. The comment's premise, "Moyasar only flips the status to `refunded` on a full refund", is not in the repository's API reference (§3.2 says partial refunds exist and nothing about the status). Today `expected` is always the full paid amount (see the preamble), so `refunded >= expected` happens only when the payment is fully refunded, and the branch duplicates the `status === 'refunded'` check.
- Evidence: `moyasarRefund.ts:181` `&& refunded >= expected`; `:161-163` the premise; `Moyasar_API_Reference.md:240` "Partial refunds are supported."
- How to reproduce or confirm: read; settle the premise with one partial refund on a Moyasar TEST payment (a §5/§6 owner action, not done here).
- Impact: none today; a wrong `succeeded` the day partial refunds are introduced.
- Confidence: confirmed for the comparison; the premise is unknown.
- Suggested fix: compare against the refunded total observed before the first POST plus this refund, or drop the partial case while refunds are full, and say so in the comment.
- Live step implied: none.

### F-EFP-04-006 A binding mismatch closes the attempt while its invoice stays payable, which the module itself says must not happen

- Severity: info
- Aspect: payments, state machines
- Where: `supabase/functions/_shared/moyasarVerify.ts:520-536`, against `:538-547`
- Effective: yes, but not reached by any path found
- What is wrong: on `outcome === 'paid' && !allMatch` the attempt is written `status: 'failed'`, `verification_mismatch`, without asking whether its own invoice is closed. The comment below explains why a declined payment must not close an attempt: "Only an INVOICE that Moyasar has closed ends an attempt", or a resumed checkout opens "a SECOND attempt and a second invoice beside the first, still payable one, and a customer could then pay both".
- Evidence: `:531-534` `await touch({ status: 'failed', failure_code: 'verification_mismatch', … });`. Reachability: in `verifyMoyasarAttempt` the payment comes from the attempt's own invoice, so the invoice always matches and the amount equals the invoice's. The other route is a webhook whose `invoice_id` names one attempt and whose payment id names a different settled payment, which needs the webhook secret token (`payment-webhook/index.ts:74-75`, `:112-121`).
- How to reproduce or confirm: in the handler harness, send an authenticated webhook pairing attempt A's invoice id with another invoice's paid payment, then start checkout again for A's session.
- Impact: none found today. Recorded because the rule the module states and the rule it applies differ.
- Confidence: suspected reachability; confirmed code.
- Suggested fix: on a mismatch, record it without changing `status`, or close only when the attempt's own invoice is closed.
- Live step implied: none.

## Not verified, and why

- The runtime claims in `moyasarHttp.ts:21-34` (edge-runtime PR #515, release 1.68.0, `vendor/deno_fetch/proxy.rs` and the per-worker env map) are about external source that was not fetched. Unknown.
- Whether Moyasar returns a 200 with an empty or truncated body, whether it enforces the refund cap after a full refund (F-EFP-04-002) and whether it ignores an unknown metadata filter (F-EFP-04-003) need a Moyasar account. Unknown.
- Whether `MOYASAR_PROXY_URL` and `PAYMENT_ALLOW_TEST_CHECKOUT` are set in Production, and whether the refund cron is on, are live state, which was not read (§1 rule 2).
