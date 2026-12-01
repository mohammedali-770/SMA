# EFP-04 second read: Moyasar HTTP, refund and verification helpers

Second, independent read of package EFP-04 (six files under
`supabase/functions/_shared/`), lenses PLAN 5.1 on every line and 5.4 for the
payments area. Every file was read from line 1 to the last at the pinned
commit. The current tree (`auditcur3`, tip 50a2241) was opened for every
finding. I did not open the first reader's results. The code comments in the
current tree cite finding ids (F-EFP-05-001, F-EFP-07-001, F-D2-002); those
ids were visible in product code, not in `results/`, and I used none of their
content to shape the findings below.

Two things were executed read-only with Node 22 type stripping against the
pinned files (no file written): the pure refund helpers (S001, S005) and
`mapMoyasarPaymentStatus` / `checkPaymentBinding` on an empty object (S004).

### F-EFP-04-S001 A refund lookup that returns an empty or unreadable payment is read as "nothing refunded", so the worker posts a second refund

- Severity: high
- Aspect: X03 payments and refunds; X09 concurrency and reliability
- Where: `supabase/functions/_shared/moyasarRefund.ts:165-200` (`resolveRefundFromPayment`), `:341-346` (`decideAfterReconcile`); caller `supabase/functions/payment-refund/index.ts:203-205`; test that pins it `supabase/functions/_shared/moyasarRefund.test.ts:163-166`
- Effective: yes
- What is wrong: `decideAfterReconcile` is documented as permitting a POST only when "the provider positively report[s] that nothing has been refunded" (`moyasarRefund.ts:338-339`), and a lookup that is "an unparseable body" is meant to be `null` (`:333-335`). The worker does not honour that. `reconcile()` returns `null` only when the HTTP status is not 2xx or the call throws; on a 2xx whose body is not JSON it substitutes `{}` (`payment-refund/index.ts:204`: `await lookup.json().catch(() => ({}))`) and passes that to `resolveRefundFromPayment`. That function defaults every missing field (`payment?.refunded ?? 0`, status `''`, no `refunded_at`) and falls through to `pending` with no failure code (`moyasarRefund.ts:199`), which `decideAfterReconcile` maps to `{ action: 'post' }`. The absence of any evidence is therefore treated as the positive report the design requires. The same happens for any JSON object that is not a payment (an error object with a 2xx, a proxy page that parses as `{}`), because no check ties the body to the payment id asked for. A body read cut short by the 15 s `AbortSignal.timeout` after the headers arrived takes the same route, since `.catch` also swallows the abort.
- Evidence: `moyasarRefund.ts:171`: `const refunded = Number(payment?.refunded ?? 0);` and `:199`: `return { outcome: 'pending', providerRef, failureCode: null, errorSafe: null };`. `moyasarRefund.test.ts:163-166` asserts the unsafe behaviour as intended: `expect(resolveRefundFromPayment({}, 4550).outcome).toBe('pending');` under the name "never throws on a malformed payment". `payment-refund/index.ts:203-205`: `if (!lookup.ok) return null; const payment = await lookup.json().catch(() => ({})) as Record<string, unknown>; return resolveRefundFromPayment(payment, expectedMinor);`. Executed against the pinned file: `resolveRefundFromPayment({}, 4550)` gives `{"outcome":"pending","providerRef":null,"failureCode":null,"errorSafe":null}` and `decideAfterReconcile` of that gives `{"action":"post"}`; an error-shaped object `{type:'authentication_error',message:'x'}` also gives `{"action":"post"}`. The queue test `paymentRefundQueue.test.ts:136-141` covers a failing lookup (non-2xx) only; a grep for `unparse` and `non-JSON` in that file finds nothing, while `reconcile` finds the cases at 136 and 141, so the term is valid.
- How to reproduce or confirm: from the repository root run `node --experimental-strip-types --input-type=module -e "import * as r from './supabase/functions/_shared/moyasarRefund.ts'; console.log(JSON.stringify(r.decideAfterReconcile(r.resolveRefundFromPayment({}, 4550))))"`; it prints `{"action":"post"}`. For the worker path, extend the local fake in `__fixtures__/paymentFakes.ts` so the GET of `/payments/:id` answers 200 with a non-JSON body on the second claim of a refund and observe a second POST.
- Impact: a customer refunded twice. Conditions: the refund worker is enabled (it is intended to stay disabled under the section 6 freeze), the refund has already been claimed once (so attempt_count is above 1 and the first POST may have landed but reported badly), and the follow-up GET answers 2xx with an unreadable or non-payment body. That is uncommon, but it is the exact situation the reconcile step exists for, and it is the one outcome the file names as the worst.
- Confidence: confirmed for the helper and the caller mapping (executed and quoted); the live trigger (a 2xx unreadable body from Moyasar or the proxy) is suspected and was not observed.
- Suggested fix: make "no usable payment" its own answer. `resolveRefundFromPayment` should return a non-postable verdict, or the caller should return `null`, when the body has no `id` equal to the requested payment id or no recognisable `status`; treat a JSON parse failure on a 2xx as `null`. Add a test that `{}` and an error object release the refund.
- Live step implied: redeploy `payment-refund` (a section 5 Edge Function deployment). No migration.
- Fixed since the pinned commit: no. `moyasarRefund.ts` is byte-identical in the current tree and `payment-refund/index.ts:204-205` is unchanged.

### F-EFP-04-S002 A transient error from the paid-order RPC is reported as a terminal failure, so the webhook is acknowledged and the app drops a checkout Moyasar has already captured

- Severity: high
- Aspect: X03 payments and refunds; X09 concurrency and reliability
- Where: `supabase/functions/_shared/moyasarVerify.ts:402-411` (`finalize_checkout_session` branch) and `:486-491` (`confirm_order_payment` branch); consumer `supabase/functions/payment-webhook/index.ts:195-209`
- Effective: yes at the pinned commit; no in the current tree
- What is wrong: after a payment has bound and the attempt has been stamped, any `error` or empty `data` from `finalize_checkout_session`, and any `error` other than the already-paid-by-another case from `confirm_order_payment`, returns `outcome: 'failed'` with reason `finalize_failed` or `confirm_failed`. A statement timeout, a dropped connection or a 5xx from PostgREST says nothing about the payment, which is paid at Moyasar. The webhook only asks Moyasar to redeliver for the reasons `stamp_failed` and `readback_failed` (`payment-webhook/index.ts:204-207`); every other result is answered 200 `acknowledged`, so Moyasar stops retrying. The code's own comment at `moyasarVerify.ts:387-388` states that a terminal answer makes the app clear its saved session, which is the opposite of what a genuine paid payment needs.
- Evidence: `moyasarVerify.ts:402-411`: `if (error || !data) { await admin.from('integration_sync_logs').insert({ ... error: 'finalize_failed', ...}) ...; return { outcome: 'failed', paid: false, reason: 'finalize_failed' }; }` and `:486-491`: `if (error) { ... error: 'confirm_failed', ...}) ...; return { outcome: 'failed', paid: false, reason: 'confirm_failed' }; }`. `payment-webhook/index.ts:206-209`: `if (result.reason === 'stamp_failed' || result.reason === 'readback_failed') { return json({ status: 'retry', ... }, 503); } ... return json({ status: result.paid ? 'paid' : 'acknowledged', outcome: result.outcome }, 200);`. Searching the test tree for the two reason strings (`finalize_failed|confirm_failed`) finds one test, `moyasarDuplicatePayment.test.ts:341`, which asserts only that a duplicate does not log `confirm_failed`; no test drives a transient RPC error.
- How to reproduce or confirm: in the local fake (`__fixtures__/paymentFakes.ts`) make `finalize_checkout_session` return an error with a non-`P0001` code for a bound, paid payment, call the webhook handler, and observe a 200 `acknowledged` with outcome `failed` and no redelivery.
- Impact: customer charged, no order created, no automatic retry. Recovery depends on the app's next payment-verify call (the attempt stays stamped) or on someone acting on the `failed` sync-log row; a customer who is told "failed" and starts a second payment can pay twice. Condition: any transient database or network error in that one RPC after Moyasar settled; uncommon but realistic.
- Confidence: confirmed for the code path (quoted); the occurrence rate is not measured.
- Suggested fix: as done in the current tree: only a deliberate refusal raised by the function is terminal; every other error answers `pending` with a retryable reason that the webhook turns into 503.
- Live step implied: none further for the pinned finding; the fix needs a deploy of `payment-webhook` and `payment-verify` (they import this file) if not yet deployed. Whether Production runs the fixed code is unknown here.
- Fixed since the pinned commit: yes. Current `supabase/functions/_shared/moyasarVerify.ts:436-441` and `:521-523` return `pending` (`finalize_unknown`, `confirm_unknown`) unless `isDeliberateRefusal(error)`, defined at `_shared/moyasar.ts:1042-1043` (`code === 'P0001'`); `RETRYABLE_CONFIRM_REASONS` at `:1051-1053` carries the new reasons to the webhook.

### F-EFP-04-S003 The lookup that adopts an earlier invoice reads one page of 40, so "no match" can mean "not on page one" and a second invoice is created

- Severity: medium
- Aspect: X03 payments and refunds; X09 concurrency and reliability
- Where: `supabase/functions/_shared/moyasarVerify.ts:659-689` (`findInvoiceByReference`), lines 666-685; callers `supabase/functions/payment-initiate/index.ts:218-219` and `:286-287`
- Effective: yes
- What is wrong: the function claims to fail closed: `{ ok: true, invoice: null }` "only when Moyasar positively answered with a list that contained no match" (`:646-648`), and the caller treats that result as "Moyasar positively reports no such invoice, so creating one now is safe" (`payment-initiate/index.ts:231-232`). The function takes only `body.invoices` from the first response. `docs/integrations/Moyasar_API_Reference.md` section 9 records that lists return 40 objects per page with a `meta.next_page`, and that it is unverified whether an unsupported metadata filter is rejected or silently ignored. The function's own comment names the ignored-filter case as the danger. In exactly that case the whole invoice list comes back page by page, the local re-check runs over page one only, and an invoice created for this attempt that is not on page one is reported as absent. The caller then creates a second invoice, which the comment at `:624-632` describes as "Money taken, order never placed" for a payment made against the forgotten one. `meta` is never read.
- Evidence: `moyasarVerify.ts:670-685`: `const body = res.body; const list = Array.isArray(body.invoices) ? ... : Array.isArray(body) ? ... : []; ... const match = list.find((inv) => { ... return String(meta.reference_transaction ?? '') === ref; }); return { ok: true, invoice: match ?? null };`. Reference document lines 558-562: "Lists return 40 objects per page plus a `meta` object (`current_page`, `next_page`, ...)" and "What is unverified is the failure mode". A grep for `findInvoiceByReference` across `*.test.ts` finds nothing, while a grep over non-test code finds `payment-initiate/index.ts:10`, `:218` and `:286`, so the term is valid and the function has no unit test.
- How to reproduce or confirm: call `findInvoiceByReference` with a stubbed `fetch` that ignores the filter and returns 40 other invoices plus `meta.next_page = 2`; it returns `{ ok: true, invoice: null }`. Whether the live API honours the filter cannot be known without a live read, which is out of scope.
- Impact: if Moyasar honours the filter (the documented behaviour) there is no effect. If it does not, a retry after an ambiguous invoice create can open a second payable invoice for one attempt. The customer could pay the one the app does not know about; the later webhook finds no attempt for that invoice id.
- Confidence: likely for the logic gap (the code never follows `meta.next_page`); suspected for real-world impact, because the filter's behaviour is unverified.
- Suggested fix: when the list reports `meta.next_page` (or the filter cannot be shown to have applied), follow the pages up to a bound and return `ok: false` if the bound is hit without a conclusive answer; or only trust `invoice: null` when the response is a single page. Add a test.
- Live step implied: redeploy `payment-initiate` and the other importers of `_shared/moyasarVerify.ts` (section 5).
- Fixed since the pinned commit: no. Current `moyasarVerify.ts:691-717` has the same single-page logic.

### F-EFP-04-S004 A 2xx Moyasar answer with an unreadable body is returned as ok with an empty object, so a paid payment is acknowledged by the webhook and never retried

- Severity: medium
- Aspect: X03 payments and refunds; X09 concurrency and reliability
- Where: `supabase/functions/_shared/moyasarVerify.ts:70-83` (`moyasarRequest`), line 77; consumers `payment-webhook/index.ts:194-209`, `moyasarVerify.ts:579-613`
- Effective: yes
- What is wrong: `moyasarRequest` returns `{ ok: res.ok, status: res.status, body }` with `body` taken from `res.json().catch(() => ({}))`. A parse failure, including an abort of the 12 s signal during the body read, therefore yields `ok: true` with `{}`. The doc comment at `:60-65` says every caller treats `ok: false` as "could not find out"; this case is "could not find out" reported as ok. In the webhook, `retrieved.ok` is true, so the 503 retry branch is skipped, `validateAndConfirmMoyasarPayment` runs on `{}`, finds no status (`mapMoyasarPaymentStatus(undefined)` gives `unknown`, executed) and no binding, calls `touch({})` and returns `outcome: 'unknown'`, and the webhook answers 200 `acknowledged`. Moyasar does not redeliver.
- Evidence: `moyasarVerify.ts:77-78`: `const body = await res.json().catch(() => ({})); return { ok: res.ok, status: res.status, body: body as Record<string, unknown> };`. `payment-webhook/index.ts:195-200`: `if (!retrieved.ok) { ... return json({ status: 'retry', ... }, 503); }` followed at `:206-209` by the 200 acknowledgement for every other result. Executed: `mapMoyasarPaymentStatus(undefined)` returns `{"outcome":"unknown","messageKey":"payUnknown"}` and `checkPaymentBinding(..., {})` returns `allMatch: false`.
- How to reproduce or confirm: stub `fetch` to answer 200 with the body `<html>` and drive the webhook handler for a known attempt; the response is 200 `acknowledged` with outcome `unknown`.
- Impact: a genuinely paid payment is not confirmed by the webhook. The app's own payment-verify polling covers it while the customer keeps the app open; a customer who has closed the app depends on whatever sweeps unconfirmed attempts, which I did not trace. Needs a malformed 2xx from Moyasar or the static-IP proxy: uncommon.
- Confidence: likely (code path confirmed; the trigger was not observed).
- Suggested fix: return `ok: false` (status 0 or the real status) when the body cannot be parsed on a 2xx, so every caller takes its existing "could not find out" branch.
- Live step implied: redeploy the functions that import `_shared/moyasarVerify.ts` (section 5).
- Fixed since the pinned commit: no. Current `moyasarVerify.ts:80` is the same line.

### F-EFP-04-S005 The reconcile-before-post guard fails open when the attempt count is missing, and a test names that as the safe behaviour

- Severity: low
- Aspect: X03 payments and refunds
- Where: `supabase/functions/_shared/moyasarRefund.ts:319-322` (`mustReconcileBeforePost`); test `supabase/functions/_shared/moyasarRefund.test.ts:212-216`; caller `payment-refund/index.ts:231`
- Effective: yes (latent)
- What is wrong: the guard is `Number.isFinite(n) && n > 1`. For `undefined`, `null`, `NaN` or a non-numeric string it returns false, which means "post without asking Moyasar". The condition that must be certain before a blind POST is that this is the first ever claim, so the safe default for unreadable input is to reconcile. The test is titled "is safe on junk" and asserts false for `undefined`, `'x'` and `NaN`.
- Evidence: executed against the pinned file: `mustReconcileBeforePost(undefined)` is false, `mustReconcileBeforePost(null)` is false, `mustReconcileBeforePost('2')` is true. `moyasarRefund.test.ts:212-216`: `it('is safe on junk', () => { expect(mustReconcileBeforePost(undefined)).toBe(false); ...`.
- How to reproduce or confirm: the node command in S001 with `mustReconcileBeforePost(undefined)`.
- Impact: none today, because `claim_order_refund` always returns an integer `attempt_count` (the `refund_retry_backoff` migration, `v_row.attempt_count` in the returned row). If a future change to that RPC's shape drops the column, every refund, including retries, would post without a lookup.
- Confidence: confirmed as a property of the helper; the exposure is latent.
- Suggested fix: invert the test so only a finite value of exactly 1 skips the lookup, and change the test name and expectations.
- Live step implied: none for the helper alone; a redeploy of `payment-refund` ships it with S001.
- Fixed since the pinned commit: no. The file is identical in the current tree.

### F-EFP-04-S006 Every 4xx except 429 is a final refund failure, including 408 and 409, which can follow a request Moyasar already acted on

- Severity: low
- Aspect: X03 payments and refunds
- Where: `supabase/functions/_shared/moyasarRefund.ts:111-125` (`classifyMoyasarRefundResponse`), line 119
- Effective: yes
- What is wrong: `const definitive = httpStatus >= 400 && httpStatus < 500 && httpStatus !== 429;`. 408 (request timeout) and 409 (conflict) describe a request that may be retried and, for a refund POST that Moyasar may have partly processed, may be ambiguous. Both are written as final `failed` with code `http_408` or `http_409`, skipping the reconcile that the 5xx and timeout paths get. The effect is limited by the next step: a `failed` refund is parked, frees the one-live-refund slot and appears in `list_failed_order_refunds()`, and a person must retry it. The comment at `:111-118` argues for 404 only.
- Evidence: the line quoted above; the test at `moyasarRefund.test.ts:70-79` covers 400 and 404 only.
- How to reproduce or confirm: `classifyMoyasarRefundResponse(false, 408, {})` returns outcome `failed`.
- Impact: small. A transient 408 or 409 turns an automatic retry into a manual one, and an operator who retries without looking at the Moyasar dashboard could double-refund (the migration header for the retry cap says to look the payment up first).
- Confidence: likely; whether Moyasar ever returns 408 or 409 on this endpoint is not documented in the reference file I read.
- Suggested fix: treat 408 and 409 (and 425) as pending, and reconcile before any later post.
- Live step implied: redeploy `payment-refund`.
- Fixed since the pinned commit: no. The file is identical in the current tree.

### F-EFP-04-S007 The proxy client is cached by secret value and never closed, and only the proxy credentials are redacted from a thrown error

- Severity: info
- Aspect: X07 secrets; X09 concurrency and reliability
- Where: `supabase/functions/_shared/moyasarHttp.ts:113-143` (`proxyClient`, `clientFor`), `:145-154` (`redacted`)
- Effective: yes
- What is wrong: when `MOYASAR_PROXY_URL` changes while an isolate lives, `clientFor` builds a new `Deno.HttpClient` and overwrites the cached one (`proxyClient = { raw, client }`) without closing the old client, which keeps its connections until the isolate ends. `redacted()` removes the full secret, the password and the username (raw and percent-encoded) but not the proxy host, so a runtime error that quotes the host passes it on. Neither is a leak today: no caller returns or logs `error.message` from `moyasarFetch` (`moyasarVerify.ts:80` logs only `error.name`; `payment-refund` discards it; `payment-initiate:285` logs `e.message` but only for the invoice create, whose message has been through `redacted`). A very short username such as one letter would also be replaced everywhere in a message, which only garbles it.
- Evidence: `moyasarHttp.ts:141`: `proxyClient = { raw, client };` with no call to a previous `client.close()`; `:148`: `const secrets = [raw, setting.password, setting.username].flatMap(...)`. The test `moyasarHttp.test.ts:119-130` asserts the credentials and the full secret are absent, and `:99-110` asserts `proxy.example` absent only on the invalid-setting path.
- How to reproduce or confirm: read-only; no execution needed.
- Impact: none observed; a note for whoever rotates the proxy secret on a running isolate or adds a caller that logs the message.
- Confidence: confirmed as a code property.
- Suggested fix: close the replaced client; if messages are ever propagated, redact the host as well; add a test for rotation.
- Live step implied: none.
- Fixed since the pinned commit: no. Both files are identical in the current tree.
