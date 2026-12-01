# DLG-02 findings: Moyasar static-IP proxy runbook

Package file: `docs/integrations/Moyasar_Static_IP_Proxy.md` (1029 lines, read
1-1029). The package has no code units. No critical or high finding. The
document's central safety design holds against the code: the proxy URL parser,
the fail-closed refusal, the redaction, the Test connection messages, the
12-second limit and the Allowed IPs rules all match (see
`notes/claims/DLG-02.md`). The findings below are stale references and
superseded statements. Current tree is `50a2241`; the document there differs
from the pinned copy only at lines 94-95.

### F-DLG-02-001 Six path:line citations no longer point at the code they describe

- Severity: low
- Aspect: truth of comments and names, documents
- Where: `docs/integrations/Moyasar_Static_IP_Proxy.md:721-722`, `:728`, `:992`, `:1013`, `:1014`
- Effective: yes
- What is wrong: the section 6 list and the review log cite lines that, in the pinned tree, hold other code. `moyasarVerify.ts:75` is cited as "a failed payment check logs only the error's type"; line 75 is `signal: AbortSignal.timeout(FETCH_TIMEOUT_MS)` and the log is at `:80`. `moyasarVerify.ts:534-560` is cited as "one invoice GET per check"; those lines are the end of the confirm function, the GET is `:571` (request at `:72`). `payment-initiate/index.ts:272` is cited as the invoice create; `:272` is the closing `});` of `buildInvoicePayload`, the call is `:276`. `payment-refund/index.ts:180,235` are cited as the lookup and the refund; they are `:198` and `:257`. `CheckoutScreen.tsx:816` is cited as the session being saved before the invoice is asked for; line 816 is `return;` in the loyalty-change block, the save is `:921`. `_shared/moyasar.ts:1065-1078` is cited as "an attempt with no invoice reads pending while its session is open"; those lines are the verdict type and the head of a doc comment, the rule is `decideSessionVerify` at `:1106-1123`. The behaviours described are all true; only the pointers are wrong. The `payment-test-config` and `moyasarHttp.ts` cites all resolve.
- Evidence: `supabase/functions/_shared/moyasarVerify.ts:75` `signal: AbortSignal.timeout(FETCH_TIMEOUT_MS),` and `:80` `console.error(JSON.stringify({ event: 'moyasar_request_failed', error: e instanceof Error ? e.name : 'error' }));`. `payment-initiate/index.ts:276` `resp = await moyasarFetch(MOYASAR_INVOICES, {`. `payment-refund/index.ts:198` `const lookup = await moyasarFetch(moyasarPaymentUrl(...` and `:257` `const res = await moyasarFetch(moyasarRefundUrl(...`. `CheckoutScreen.tsx:921` `await savePendingSession(sessionId, Date.now(), cartKey);`. A grep of every `moyasarFetch(` in `supabase/functions` (known positive: it finds all six call sites) shows no other call site.
- How to reproduce or confirm: `sed -n 75p` and `sed -n 80p` on `moyasarVerify.ts`; repeat for each cite.
- Impact: an operator or reviewer following a cite lands on unrelated code and may conclude the claim is unsupported. Nothing acts on these lines.
- Confidence: confirmed
- Suggested fix: re-point the cites, or cite function names rather than line numbers.
- Live step implied: none

Fixed since the pinned commit: no. Current tree: `moyasarVerify.ts` log is now `:83` and the invoice GET `:603`; `payment-initiate/index.ts` create is `:331`; `payment-refund/index.ts` is identical (`:198`, `:257`); `CheckoutScreen.tsx` save is `:967`; `decideSessionVerify` is `moyasar.ts:1132`. The document text is unchanged, so the cites are wrong there too.

### F-DLG-02-002 The stuck-refund load section keeps three successive states, and its heading and a "Why" point still describe the unbounded one

- Severity: low
- Aspect: documents, truth of comments
- Where: `docs/integrations/Moyasar_Static_IP_Proxy.md:75-101`, `:180`, `:1013`; refund-cron wording at `:94-95` and `:78-80`
- Effective: yes
- What is wrong: the bold heading at `:75` says "Until gap PG-01 is fixed, one stuck refund can use more than the whole plan" and `:75-87` states 5 tries per run, at least 1,440 calls a day. Lines `:89-101` then say it is half fixed (288 a day), then bounded: 10 claims over about a day. Gap PG-01 is fixed by migration `20261016120000` (ledger row 121). The reader meets the retracted figure first, under a heading in the present tense. `:180` (reason 4) still says 20,000 requests cover the volume "as long as no refund is stuck (gap PG-01)"; a stuck refund now costs at most 10 claims. Separately, `:94-95` in the pinned copy says the refund cron "is still inactive"; the current tree says it was switched on 2026-11-19 and read active on 2026-11-24, and `:78-80` and `:1013` ("inactive today", dated 2026-11-14 in the review log) still speak as if it were off. Whether the cron was off at the pin is unknown from the tree.
- Evidence: `:75` and `:94-95` quoted above. The back-off is real: `migrations/20261016120000_refund_retry_backoff.sql` and ledger row 121 record the 5-minute doubling to 6 hours and `failed` at the tenth try; summing the nine delays gives 1,355 minutes, about 22.6 hours. The cron schedule `*/5 * * * *` is at `migrations/20260729090000_payment_refund_scheduler.sql:276`. Arithmetic checked: 5 x 288 = 1,440 a day, x 30 = 43,200; 288 x 30 = 8,640, 43 percent of 20,000.
- How to reproduce or confirm: read `:75-101` in order; compare with `docs/readiness/20261113-card-payments-gaps.md` row PG-01.
- Impact: an owner sizing the plan may buy the Production tier ($59) to cover a loop that no longer exists.
- Confidence: confirmed for the stale heading and reason 4; unknown for whether the cron was active at the pin.
- Suggested fix: move the retracted paragraph under a "history" label, put the bounded figure first, and re-word reason 4.
- Live step implied: none (a read-only check of `cron.job` for the current state).

Fixed since the pinned commit: partly. Current `:94-95` now reads "was inactive then; it was switched on 2026-11-19 and read active on 2026-11-24". The heading at `:75`, `:78-80`, `:180` and `:1013` are unchanged.

### F-DLG-02-003 The document says three cancelled July orders can still be paid through a direct API call, a risk that was closed on 2026-11-14

- Severity: low
- Aspect: documents, truth of comments
- Where: `docs/integrations/Moyasar_Static_IP_Proxy.md:381-385`
- Effective: yes
- What is wrong: the text says that from step 5 of the order of steps the older order-first path of `payment-initiate` "can still" be used by a direct API call for three cancelled July orders, and points to `OWNER_ACTIONS.md` section 47.13. That section now says the code fix is applied: "CLOSED 2026-11-14 ... `begin_payment_attempt` now refuses a cancelled order, so this warning no longer blocks step 1". Ledger row 117 records the apply at live version `20261114172737`.
- Evidence: `docs/OWNER_ACTIONS.md` section 47.13, the paragraph beginning "CLOSED 2026-11-14"; `docs/MIGRATIONS.md` ledger row 117; the file `supabase/migrations/20261012120000_cancelled_orders_guard.sql` exists. A search for the cited text in the proxy document finds `:383-385` (known positive for the grep), with no mention of the closure.
- How to reproduce or confirm: read the two passages side by side.
- Impact: the warning is cautious, so the risk is a needless delay or an owner decision taken on a closed risk, not a harm.
- Confidence: confirmed against the repository; the live state is a Phase 7 check (is `20261012120000` in `schema_migrations`).
- Suggested fix: replace the sentence with a pointer to the closure.
- Live step implied: none

Fixed since the pinned commit: no (`:381-385` is byte-identical in the current tree).

### F-DLG-02-004 The call-per-order estimate leaves out four call sites, and its own refund figures disagree

- Severity: low
- Aspect: money and time (plan sizing), correctness of counts
- Where: `docs/integrations/Moyasar_Static_IP_Proxy.md:60-66`, `:98-101`, `:728`, `:1013`
- Effective: yes
- What is wrong: the estimate of 3 to 6 Moyasar calls per card order counts the invoice create, a GET per payment check, a GET per notification and two for a refund. The code has more: `payment-verify/index.ts:208` reads the invoice and `:216` cancels it when a customer abandons a checkout; `payment-initiate/index.ts:218` and `:286` run an invoice lookup by reference when an attempt is reused or a create had no answer. Each is an extra request in the cases where the customer or the network misbehaves. For refunds, `:101` says each claim makes "one or two" requests, while `:1013` says a try can make three; the code shows three on a retried refund whose lookup works and whose POST gets no clear answer (`payment-refund/index.ts:232`, `:257`, `:282`). The 10-calls-an-order figure the document calls "deliberately safe" probably covers this; the point is that the list of what is counted is incomplete.
- Evidence: the five call sites above; `payment-webhook/index.ts:194` is the one notification GET (matches the document). No app code polls: a search for `verifySession` in `apps/mobile/src` (known positive: finds the call sites in api.ts, return.tsx and CheckoutScreen.tsx) shows only user-driven calls.
- How to reproduce or confirm: grep `moyasarFetch\|retrieveMoyasar\|cancelMoyasar\|findInvoiceByReference` under `supabase/functions`.
- Impact: small; the plan is sized with margin, and QuotaGuard's limit is soft.
- Confidence: confirmed for the omissions; the real call volume is unknown until launch.
- Suggested fix: list the abandon, cancel and reconcile calls in the estimate and make `:101` and `:1013` agree.
- Live step implied: none

Fixed since the pinned commit: no (same text; call sites unchanged apart from line numbers).

### F-DLG-02-005 The Moyasar Allowed IPs page cited as "last updated 11 November 2026" has since been updated

- Severity: info
- Aspect: documents (live and external state)
- Where: `docs/integrations/Moyasar_Static_IP_Proxy.md:464`, `:686-690`, `:1012`
- Effective: yes
- What is wrong: the document dates its source to 11 November and its section 5 rules rest on it. Read on 2026-11-25, the page says "Last updated on Nov 24, 2026". Every rule in section 5 still matches the current text: secret key only, separate live and test lists, live needs one address and cannot go back to any address, test open until Specific addresses is chosen, a 6-digit code for live (ten minutes), none for test, 100 entries, /16 and /32 limits, IPv4-only ranges, private addresses refused, the 401 body. The page still says nothing about putting the TEST list back, so Not verified item 6 stands. The page now also states that some old live accounts accept any address and that serverless addresses change.
- Evidence: fetched `https://docs.moyasar.com/guides/dashboard/setting-up-your-ip-whitelist` on 2026-11-25 (HTTP 200); quoted lines: "Changes to the test list do not ask for a code", "live cannot be set back to any IP address", "Up to 100 entries per environment". QuotaGuard's price page, fetched the same day, matches the document: Shield Starter $29 with 20,000 requests and 10 GB, Shield Production $59 with 100,000, Enterprise $269, "Shared static IP pair", the 3-day trial, and the soft-limit wording.
- How to reproduce or confirm: fetch both pages.
- Impact: none today; the date is a reason to re-read before the owner acts.
- Confidence: confirmed
- Suggested fix: re-read and re-date when the owner reaches step 3 or 4.
- Live step implied: none

Fixed since the pinned commit: no (not applicable; external page).

### F-DLG-02-006 The code comment still says the proxy client arrived in runtime 1.68.0

- Severity: info
- Aspect: truth of comments
- Where: `supabase/functions/_shared/moyasarHttp.ts:24` (acknowledged at `docs/integrations/Moyasar_Static_IP_Proxy.md:400-404`)
- Effective: yes
- What is wrong: the comment says PR 515 "released in 1.68.0" exposed `Deno.createHttpClient`. The document says the source shows 1.69.0. Confirmed by fetching the runtime files: `v1.68.0/ext/core/js/denoOverrides.js` has no `createHttpClient` (count 0) and `v1.69.0/ext/runtime/js/denoOverrides.js` has two. The document's other runtime cites also hold at `v1.77.9`: `proxy.rs:261` reads `NO_PROXY`, `:395-400` checks it before any proxy, `:614-617` fails the tunnel on 407 or any non-200, `lib.rs:1060-1067` puts our proxy in front of the environment ones, `26_fetch.js:398-416` is the outbound rate limit and `:426` rejects with the signal's reason.
- Evidence: the five fetches above (all HTTP 200); `moyasarHttp.ts:24` `released in 1.68.0)`.
- How to reproduce or confirm: fetch the two tags and count `createHttpClient`.
- Impact: none; the deployed runtime is 1.77.9 per the document's own log read (a live claim, Phase 7).
- Confidence: confirmed
- Suggested fix: correct the comment when `moyasarHttp.ts` is next touched (a payment-frozen file, CLAUDE.md section 6, so only with an owner exception).
- Live step implied: none

Fixed since the pinned commit: no (`moyasarHttp.ts` is identical in the current tree).
