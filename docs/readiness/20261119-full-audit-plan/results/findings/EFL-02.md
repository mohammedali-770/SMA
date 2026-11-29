# EFL-02 findings: `supabase/functions/_shared/lazywait.ts`

Package file, read in full from disk at the pinned tree, in four consecutive
ranges (1-300, 301-600, 601-900, 901-1208). `git hash-object` gives
`30c41047c0e4`, equal to `ledger.tsv`.

Method. Lenses §5.1 on every line and §5.4 (POS). Callers and parity targets
were read at the lines cited (they belong to other packages and were not
audited here): `lazywait-sync/index.ts`, `_shared/paymentSync.ts`,
the 2026-07-21 migration `…_lazywait_confirmation_lifecycle.sql`,
the 2026-07-08 migration `…_lazywait_stale_reap.sql`, `apps/mobile/src/utils/format.ts`,
`src/types.ts`, `docs/integrations/Lazywait_API_Reference.md`. Executed
locally only:

- `npx vitest run supabase/functions/_shared/lazywait.test.ts`: 1 file, 115
  tests, all passed.
- A scratch copy of the module run under `node --experimental-strip-types`
  to probe edge inputs; outputs quoted in the findings.
- No SQL was executed: the module holds no SQL, and the parity checks needed
  only the migration text (EFL-01 measured `pos_next_attempt_at` on a clone).

Parity claims checked and found true: `POS_RETRY_OFFSETS_MIN` (`:64`) equals
`pos_next_attempt_at` (`…_lazywait_confirmation_lifecycle.sql:436-443`, offsets 0/1/3/6/9);
`STALE_SYNC_TIMEOUT_MINUTES = 10` (`:74`) equals `p_timeout_minutes integer
default 10` (`…_lazywait_confirmation_lifecycle.sql:468`); the trim set of `extractOrderRef`
(`String.prototype.trim`) matches `lazywait_pos_ref_is_usable`
(`…_lazywait_confirmation_lifecycle.sql:153-167`); `posLineName` (`:784-792`) matches
`orderLineLabel` (`apps/mobile/src/utils/format.ts:114-122`) except that it also
trims the base name, which is harmless.

Nothing live was touched. No critical or high findings.

### F-EFL-02-001 Comments say the live worker never sends `is_paid` or an `order_payments` line; at the pinned commit it sends both

- Severity: low
- Aspect: truth of comments, payments
- Where: `supabase/functions/_shared/lazywait.ts:461-466` (`CreateOrderInput.isPaid`), `:866-870` and `:879-881` (`buildCreateOrderPayload` header), `:998-1000` (money note)
- Effective: yes (comments on the code that runs)
- What is wrong: the module states that `is_paid` is never set by the live worker and that `order_payments[]` is a POS-side collection "the caller does not populate". Since #511 the worker passes `isPaid: posIsPaid` into this builder and attaches `order_payments` to the payload it returns.
- Evidence: `lazywait.ts:462-465`: "Supported here, but the live worker deliberately does not set it … Wiring it is a separate owner decision." `:998`: "`is_paid` is still NOT sent". `:868-869`: "`order_payments[]` … POS-side collections the caller does not populate". Against `lazywait-sync/index.ts:325-327`: "`isPaid` is passed ONLY when the payment is certain (owner, 2026-11-19)", `:347` `isPaid: posIsPaid,` and `:539` `if (orderPayments) built.payload.order_payments = orderPayments;`. The same stale claim is in `docs/integrations/Lazywait_API_Reference.md:191` and `:212` (noted for the docs package in `notes/xref/EFL-02.md`).
- How to reproduce or confirm: `grep -n "isPaid\|order_payments" supabase/functions/lazywait-sync/index.ts`.
- Impact: a reader of the builder concludes the ticket never carries a payment signal, which is the opposite of the current §6-sensitive behaviour; a later change reasoned from these comments could, for example, remove the guard believing it unreachable. No runtime effect.
- Confidence: confirmed.
- Suggested fix: rewrite the three comments to say that `is_paid` and `order_payments` are set by the worker only through `posIsPaidFlag` / `posOrderPayments`, and point there.
- Live step implied: none.

### F-EFL-02-002 The `DEFAULT_BASE_URL` note names `paymentSync.ts` as its remaining consumer; that file no longer imports this module

- Severity: low
- Aspect: truth of comments, dead code
- Where: `supabase/functions/_shared/lazywait.ts:34-43`
- Effective: yes
- What is wrong: the note says the constant's "one remaining consumer as a `??` default is `paymentSync.ts`" and that a bad base URL "now throws out of `lazywaitFetch` there". At the pinned commit `paymentSync.ts` imports only `functionRegion.ts`, `apiKeys.ts` and `secrets.ts` and only kicks `lazywait-sync`; the update-online-payment call was removed by #511. The constant has no runtime reader: outside this file and tests it appears only in comments (`lazywait-sync/index.ts:55`, `lazywaitApi.ts:872`).
- Evidence: `paymentSync.ts:9-12`: "It only KICKS the sync … The separate update-online-payment call that lived here was removed on 2026-11-19"; imports at `paymentSync.ts:14-17`. `grep -rn DEFAULT_BASE_URL --include=*.ts supabase` finds the definition, comments and tests only (search verified by its positive at `lazywait.ts:43`).
- How to reproduce or confirm: the grep above.
- Impact: misleading reasoning about where a misconfigured base URL can still reach the network. None at runtime.
- Confidence: confirmed.
- Suggested fix: say the constant has no consumer and is kept only as a record of the seeded value.
- Live step implied: none.

### F-EFL-02-003 The `LAZYWAIT_ALLOWED_HOSTS` comment says changing it needs a deploy; Supabase secrets take effect without one, and a bare suffix widens the allowlist to a whole TLD

- Severity: low
- Aspect: authorization, SSRF, truth of comments
- Where: `supabase/functions/_shared/lazywait.ts:223-226`, `:239-246` (`isAllowedLazywaitHost`)
- Effective: yes
- What is wrong: (1) the comment claims the extension "requires a deploy". Supabase's documentation says: "Your functions read a new secret immediately, so you don't need to redeploy" (`supabase.com/docs/guides/functions/secrets`, read 2026-11-19). The property the comment wants, that the app's admin console cannot change it, still holds, because setting a secret needs Supabase project access. (2) Each entry is matched as a domain suffix with no shape check, so an entry such as `com` admits every `.com` host, to which `lazywaitFetch` then sends the POS Bearer token.
- Evidence: `:245-246` `const allowed = ['lazywait.com', ...extra]; return allowed.some((a) => host === a || host.endsWith(`.${a}`));`. Probe with `Deno.env.get('LAZYWAIT_ALLOWED_HOSTS')` stubbed to `com`: `resolveLazywaitBaseUrl('https://collector.attacker.com/v1')` returned `{ ok: true, baseUrl: 'https://collector.attacker.com/v1' }`.
- How to reproduce or confirm: the probe above on a scratch copy; no test exercises the extension (also F-EFL-01-004).
- Impact: only someone with Supabase project secret access can widen it, and that person already holds the token, so the exposure is small; the risk is an operator typo or a too-short entry silently disabling the SSRF control.
- Confidence: confirmed (code and probe); the Supabase behaviour is from its public documentation.
- Suggested fix: correct the comment; require each extra entry to contain a dot and to be an exact host or a named subdomain suffix, and test it.
- Live step implied: none.

### F-EFL-02-004 `lazywaitFetch` follows redirects, so the host allowlist constrains only the first hop

- Severity: low
- Aspect: SSRF, secrets, failure
- Where: `supabase/functions/_shared/lazywait.ts:1170-1184` (`lazywaitFetch`); the allowlist rationale at `:205-207`
- Effective: yes
- What is wrong: the `fetch` call sets no `redirect` option, so the runtime default `follow` applies. A 3xx from any `*.lazywait.com` host is followed to wherever it points. The comment presents the allowlist as immune to "redirects", which is true only of the configured URL, not of responses. Whether the runtime strips the `Authorization` header on a cross-origin redirect (the current Fetch standard does) was not verified for the Supabase Edge Runtime. A 301/302 also turns the Create Order POST into a GET, whose 2xx would be classified `ambiguous` and put a real order into manual confirmation.
- Evidence: `:1170-1184` passes `method`, `headers` (with `Authorization: Bearer ${cfg.apiToken}`), `body` and `signal`, and nothing else.
- How to reproduce or confirm: locally, point a test at a server that answers 302 to another origin and record whether the second request carries `Authorization` under the Edge Runtime's Deno version.
- Impact: needs a redirect from a vendor host (an open redirect or a vendor change). Then either the token reaches a third host (if the header is kept) or orders go to confirmation.
- Confidence: likely for the follow behaviour (fetch default), unknown for the header.
- Suggested fix: pass `redirect: 'error'` (or `manual` and treat 3xx as a terminal configuration fault).
- Live step implied: a function redeploy of every Lazywait caller after the fix.

### F-EFL-02-005 `extractOrderRef` turns a non-string `order_ref` into the string `[object Object]` and classifies the order as created

- Severity: low
- Aspect: correctness, inputs
- Where: `supabase/functions/_shared/lazywait.ts:307-315` (`extractOrderRef`), `:324` (`classifyCreateOrderResult`)
- Effective: yes
- What is wrong: any non-null `order_ref` is passed through `String(ref)`. An object becomes `[object Object]`, which is non-empty, so the outcome is `ok`/`created` and that text becomes the stored `lazywait_ref`. `lazywait_pos_ref_is_usable` (`…_lazywait_confirmation_lifecycle.sql:153-167`) also accepts it, so nothing downstream notices. Arrays happen to be refused only because `String([])` is empty.
- Evidence: probe: `extractOrderRef({order:{order_ref:{a:1}}})` returned `[object Object]`; `classifyCreateOrderResult({status:200,data:{success:true,order:{order_ref:{}}}})` returned `{"kind":"ok","reason":"created","orderRef":"[object Object]"}`.
- How to reproduce or confirm: the probe above.
- Impact: requires the vendor to change the field's type (the contract says string, `docs/integrations/Lazywait_API_Reference.md:98`). The customer would be told the order was confirmed while the stored reference matches nothing, so webhook updates and later order lookups would fail.
- Confidence: confirmed for the code path; the trigger is hypothetical.
- Suggested fix: accept only a string or a finite number; treat anything else as `missing_ref` (ambiguous).
- Live step implied: redeploy of `lazywait-sync` after a fix.

### F-EFL-02-006 Base-URL validation accepts a URL with a query or fragment, which sends every request to the wrong path

- Severity: low
- Aspect: inputs, failure
- Where: `supabase/functions/_shared/lazywait.ts:176-213` (`resolveLazywaitBaseUrl`), `:1165` (URL concatenation)
- Effective: yes
- What is wrong: the function returns the trimmed original string, and the transport concatenates the path onto it. A base URL containing `#` or `?` passes every check, and the path then lands in the fragment or the query. The host stays on the allowlist, so the token does not leave Lazywait, but every call goes to the wrong endpoint. The comment's contract is to refuse anything that is "not a usable absolute http(s) URL" (`:96-97`).
- Evidence: probe: `resolveLazywaitBaseUrl('https://apiv2.lazywait.com#')` gave `ok` and the request URL became `https://apiv2.lazywait.com/#/pos/orders/create?client_id=X`; `'https://apiv2.lazywait.com/v1?x='` gave `https://apiv2.lazywait.com/v1?x=/pos/orders/create?client_id=X`.
- How to reproduce or confirm: the probe above.
- Impact: a typo in the admin console field would make every Create Order fail as a terminal 4xx. Customers are told the POS failed rather than nothing, so the failure is visible, but no order reaches the kitchen until the field is fixed.
- Confidence: confirmed for validation; the vendor's reply to such a URL is unknown.
- Suggested fix: refuse a base URL whose `search`, `hash`, `username` or `password` is non-empty, and build the request from the parsed URL.
- Live step implied: redeploy of the Lazywait functions after a fix.

### F-EFL-02-007 Dead exports in the module: `MAX_SYNC_ATTEMPTS`, `POS_DEADLINE_MINUTES`, `classifyLazywaitError`, `computeBackoffMs`, `DEFAULT_BASE_URL`, and the `code` and `retryAfterMs` response fields

- Severity: low
- Aspect: dead code
- Where: `supabase/functions/_shared/lazywait.ts:44`, `:57`, `:259-270`, `:1080-1086`, `:43`, `:1109-1110`, `:1188-1190`
- Effective: no (nothing deployed reads them)
- What is wrong: these exports have no runtime reader. `classifyLazywaitError` and `computeBackoffMs` describe a retry policy (backoff to 1 h, 429 and 5xx retryable) that is not the policy in force, which is `classifyCreateOrderResult` plus the fixed schedule. `accountDeletion.ts:77` defines its own `computeBackoffMs`. This is the module side of F-EFL-01-002, which recorded the tests that pin them.
- Evidence: `grep -rlw <name>` over `supabase src apps`, excluding tests and this file, returns nothing for `MAX_SYNC_ATTEMPTS`, `POS_DEADLINE_MINUTES` and `classifyLazywaitError`. For `computeBackoffMs` it returns only `accountDeletion.ts`, which defines its own. A search for `retryAfterMs` and `.code` in `lazywait-sync`, `lazywait-catalog` and `lazywaitApi.ts` returns nothing. The same search finds `MAX_POS_ATTEMPTS` in `lazywait-sync/index.ts`, which confirms it works.
- How to reproduce or confirm: the searches above.
- Impact: a reader may take the unused backoff or retry classification for live behaviour.
- Confidence: confirmed.
- Suggested fix: remove them or mark them as unused, together with their tests.
- Live step implied: none.

### F-EFL-02-008 `normalizePhone` returns non-E.164 strings for inputs it does not recognise, and the module carries its own copies of shared rules

- Severity: info
- Aspect: inputs, dead and duplicate code
- Where: `supabase/functions/_shared/lazywait.ts:1091-1100` (`normalizePhone`), `:1049-1054` (`timingSafeEqual`)
- Effective: yes (`lazywait-sync/index.ts:263` uses it for the CRM search)
- What is wrong: unrecognised input is returned with a `+` added rather than refused: `0112` becomes `+0112`, and `966+5012` becomes `+966+5012` (short synthetic inputs). Arabic-Indic digits are stripped to nothing and give null, because `\d` matches only ASCII. In the last line the inner `d.startsWith('+')` branch can never run, since `:1095` has already returned. The ticket path is protected, because `splitPhoneForPos` (`:683-685`) refuses anything that is not `+966` plus 6 to 12 digits. The CRM search can still be sent a malformed query. `whatsapp.ts:76` has a second phone normaliser (`normalizePhoneE164`), and `timingSafeEqual` exists in four modules (`lazywait.ts:1049`, `moyasar.ts:159`, `authHook.ts:58`, `whatsapp.ts:156`).
- Evidence: probe outputs (input, normalizePhone, splitPhoneForPos): `"0112" +0112 null`, `"966+5012" +966+5012 null`, Arabic-Indic `"٠٥٠١"` `null null`.
- How to reproduce or confirm: the probe above.
- Impact: a wasted CRM lookup and no customer link for such a phone; two phone rules that can disagree.
- Confidence: confirmed.
- Suggested fix: reuse one normaliser and one constant-time compare across modules.
- Live step implied: none.

### F-EFL-02-009 The stale-sync comment understates the worker's per-order network time

- Severity: info
- Aspect: truth of comments, time
- Where: `supabase/functions/_shared/lazywait.ts:70-72`
- Effective: yes
- What is wrong: it gives the per-order budget as "8s CRM + 15s Create Order". The worker can now send Create Order twice, because it retries once without `order_payments` after a 400 (`lazywait-sync/index.ts:542-551`, each call `timeoutMs: 15000`). That makes up to 8 + 15 + 15 = 38 s. The comment's conclusion still holds, because 38 s is far below the 10-minute reap timeout.
- Evidence: the lines quoted.
- How to reproduce or confirm: read the cited lines.
- Impact: none today.
- Confidence: confirmed.
- Suggested fix: update the figure.
- Live step implied: none.

### F-EFL-02-010 Every add-on is sent with quantity 1 whatever the item quantity, and whether Lazywait reads add-on quantity per unit or per line is unknown

- Severity: info
- Aspect: money, POS contract
- Where: `supabase/functions/_shared/lazywait.ts:420` (`quantity` "defaults to 1"), `:754`, `:844-849` (`mapOrderItemRows` sets no add-on quantity), `:730` (bare price)
- Effective: yes
- What is wrong: probe output for an item with `quantity: 2`, `unitPrice: 30` and one mapped add-on at 5: `"quantity":2,"price":25,"addons":[{…"quantity":1,"price":5}]`. This is right if the POS multiplies `(price + add-ons) × quantity`. If the POS reads add-on quantity as a total for the line, the ticket line shows 55 where the customer paid 60. The contract example in `docs/integrations/Lazywait_API_Reference.md:167-173,217` ("25 + 5 = subtotal 30" for an item of quantity 2) does not settle which reading is correct. Order-level totals are sent verbatim (`:1001-1018`) and the POS displays them (`:975-977`), so the printed total is right either way. Only the line rendering is in question.
- Evidence: the probe above.
- How to reproduce or confirm: read a real ticket for a line with quantity 2 or more and a mapped add-on.
- Impact: at most a confusing line figure on a kitchen ticket; the amount charged is unaffected.
- Confidence: suspected; settled by one printed ticket.
- Suggested fix: confirm with the vendor or from a ticket, then record the answer in the integration reference.
- Live step implied: none (observing an existing ticket).

## Reconciliation

Reconciler's read of the pinned file (`lazywait.ts`, blob `30c41047c0e4`) and of
the current tip (`auditcur3`, 50a2241, file 1337 lines). Each claim was
re-checked against the code, not against either reader's prose. Probes were run
on scratch copies of both versions outside the repository (Node 22 type
stripping): `resolveLazywaitBaseUrl`, `extractOrderRef`,
`classifyCreateOrderResult`, `normalizePhone`, `mapOrderItemRows`,
`buildCreateOrderPayload`, plus a local two-server redirect test. Nothing live
was touched. No finding from either read is critical or high, and none is
refuted. No severity was changed.

| id                             | made by                                                               | outcome                                                          | one-line evidence                                                                                                                                                                                                                                                                                                                                                                                           |
| ------------------------------ | --------------------------------------------------------------------- | ---------------------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F-EFL-02-001                   | first                                                                 | confirmed (low)                                                  | `lazywait.ts:462-465` and `:998` say `is_paid` is not set; `lazywait-sync/index.ts:347` `isPaid: posIsPaid,` and `:539` attach it. Same stale text at the current tip (`lazywait.ts:479-484`, `:1039`; sync `:418`, `:610`). Present.                                                                                                                                                                       |
| F-EFL-02-002 / F-EFL-02-S004   | both                                                                  | confirmed (low, same severity and effect)                        | `lazywait.ts:37-43` names `paymentSync.ts` as the consumer; `paymentSync.ts:14-17` imports no such constant; grep finds `DEFAULT_BASE_URL` only in comments, tests and the definition. Current tip `lazywait.ts:37` unchanged. Present.                                                                                                                                                                     |
| F-EFL-02-003                   | first                                                                 | confirmed for the suffix half; comment half unverified by me     | `:245-246` `host.endsWith(`.${a}`)`; with `LAZYWAIT_ALLOWED_HOSTS=com` the probe returned `ok: true` for `https://collector.attacker.com/v1`. The Supabase "no redeploy" claim comes from the first reader's reading of public docs; I did not re-read it. Present at tip (`:246`).                                                                                                                         |
| F-EFL-02-004 / F-EFL-02-S006   | both                                                                  | confirmed; severity disagrees (first low, second info), low kept | `:1170-1184` passes no `redirect` option, and the current tip is identical (`:1292`). My two-server probe: a 307 replays the POST body at the other origin with `Authorization` absent; a 302 turns the POST into a GET. See the paragraph below.                                                                                                                                                           |
| F-EFL-02-005                   | first                                                                 | confirmed (low)                                                  | `extractOrderRef({order:{order_ref:{a:1}}})` gave `[object Object]`, and `classifyCreateOrderResult` returned `ok`/`created` with that text. `[]` gives null; `[1]` gives `1`. Present at tip.                                                                                                                                                                                                              |
| F-EFL-02-006 (with S002 below) | both (same missing URL-shape check; query/fragment effect is first's) | confirmed (low)                                                  | `resolveLazywaitBaseUrl('https://apiv2.lazywait.com#')` and `...v1?x=` both returned `ok`; transport builds `${base}${opts.path}?...` at `:1165`. Present at tip (same results from the current copy).                                                                                                                                                                                                      |
| F-EFL-02-S002 (with 006 above) | both (same check; userinfo and port effect is second's)               | confirmed (low), stands under its S id                           | `https://user:pw@apiv2.lazywait.com/v1` returned `ok`; `fetch` on that URL threw `TypeError ... includes credentials`; `lazywaitFetch`'s catch at `:1201-1204` returns `status: 0`, which `classifyCreateOrderResult` maps to `ambiguous`. Present at tip. Deno not run.                                                                                                                                    |
| F-EFL-02-007                   | first                                                                 | confirmed (low)                                                  | `MAX_SYNC_ATTEMPTS`, `POS_DEADLINE_MINUTES`, `classifyLazywaitError` appear only in `lazywait.ts` and tests; `computeBackoffMs` also in `accountDeletion.ts`, which defines its own; positive control `MAX_POS_ATTEMPTS` found in `lazywait-sync/index.ts`. Present at tip.                                                                                                                                 |
| F-EFL-02-008                   | first (the `timingSafeEqual` duplication is also in S008)             | confirmed (info)                                                 | `normalizePhone('0112')` gave `+0112`, `'966+5012'` gave `+966+5012`, Arabic-Indic digits gave null; `splitPhoneForPos` returned null for all three. Four `function timingSafeEqual` definitions at the pin (lazywait, moyasar, authHook, whatsapp). Unchanged at tip.                                                                                                                                      |
| F-EFL-02-009                   | first                                                                 | confirmed (info)                                                 | `:70-72` says "8s CRM + 15s Create Order"; `lazywait-sync/index.ts:542-551` makes a second 15 s Create Order after a 400. Comment unchanged at tip (`:70`).                                                                                                                                                                                                                                                 |
| F-EFL-02-010                   | first                                                                 | confirmed as an open question (info, suspected)                  | `serializeCreateOrderItem` sends `quantity: it.quantity` and a bare `price` with every add-on at `quantity: 1`; probe with quantity 2 gives `quantity:2`, add-on quantity 1. Whether the POS multiplies add-ons by line quantity is not answerable from code. The second read checked only the decomposition, so it does not contradict this. Unchanged at tip.                                             |
| F-EFL-02-S001                  | second                                                                | confirmed (low), partly fixed                                    | `:938-944` joins comp label, delivery line and the raw note. With `isComped: false` and the note set to `COMP_TICKET_LABEL` the pinned copy returned `order_details` `*** COMPLIMENTARY / ضيافة ***`. The tip prefixes `CUSTOMER_NOTE_LABEL` (`:593-597`, `:979-984`), so the exact spoof now reads `ملاحظة العميل / CUSTOMER NOTE: *** COMPLIMENTARY ...`; line breaks and bidi controls are not stripped. |
| F-EFL-02-S003                  | second                                                                | confirmed (low, likely)                                          | `:842` falls back to the product's id when the variant's is null; probe returned `priceId: 'P_SMALL'` with name `Wings — Large`. The builder blocks only a missing `menuItemId` (`:904-906`); `lazywait-sync/index.ts` contains no `variant` text. Unchanged at tip (`:881`). Existence of such a live variant is unknown.                                                                                  |
| F-EFL-02-S005                  | second                                                                | confirmed (low), fixed at tip                                    | At the pin, `:334-344` maps every status 0 to `ambiguous`/`confirmation_required`. The tip adds `neverConnected` and returns `safe_retry`/`connect_failed` (`:343-351`, `classifyConnectFailure` `:1210`, transport `:1327-1330`).                                                                                                                                                                          |
| F-EFL-02-S007                  | second (first noted the missing test inside 003)                      | confirmed (info)                                                 | `grep -rIl LAZYWAIT_ALLOWED_HOSTS supabase` lists only `lazywait.ts` at both trees; the test file contains no `Deno` stub. Present at tip.                                                                                                                                                                                                                                                                  |
| F-EFL-02-S008                  | second (duplication half shared with 008)                             | confirmed (info)                                                 | `verifyWebhookSignature` HMACs the body only (`:1049-1071`); replay handling is the handler's (package EFL-05, not judged here). Four `timingSafeEqual` definitions confirmed. Present at tip (`:1090`).                                                                                                                                                                                                    |

Counts: 10 first-read findings and 8 second-read findings, 15 distinct
ids. Both: 3 (002/S004, 004/S006, 006/S002). First only: 7 (001, 003, 005,
007, 008, 009, 010). Second only: 5 (S001, S003, S005, S007, S008), of which
S007 and S008 each overlap one point inside a first-read finding (003 and 008).
Refuted: 0. Severity changed: 0.

Where the readers disagreed:

- **004 versus S006 (severity).** Both agree on the code. The second read
  measured that `Authorization` is not forwarded cross-origin and graded it
  info. I reproduced that, and also measured two effects neither stated
  together: a 307 repeats the POST body (the order JSON, with customer fields)
  at the redirect target, and a 302 turns the Create Order POST into a GET whose
  2xx is classified `ambiguous`. Both need a redirect from an allowed vendor
  host, so the likelihood is low, but a one-line `redirect: 'error'` fix is
  available and the code is unchanged at the tip. I kept low; no change.
- **006 versus S002 are one defect seen from two sides.** The resolver
  validates protocol and host only. The first read followed query and fragment
  into a wrong path (visible terminal 4xx); the second followed userinfo and
  port into a thrown `TypeError` that the transport hides as status 0
  (`ambiguous`, manual confirmation). The fix is the same, and both effects are
  still present at the tip.
- **010 versus the second read's "quantity 1 is exact".** Not a disagreement:
  the second read confirmed the price decomposition against the schema, the
  first asked whether the POS reads add-on quantity per unit or per line. The
  first question does not answer the second.

Findings the second read has and the first lacked, which stand under their S
ids: **F-EFL-02-S001** (customer note can reproduce the comp label; partly
fixed at the tip), **F-EFL-02-S003** (tier with no price id ticketed with the
cheapest tier's id), **F-EFL-02-S005** (provably never-connected requests sent
to manual confirmation; fixed at the tip), plus the info items S007 and S008.
Findings the first read has and the second lacked: 001 (is_paid comments),
003 (suffix allowlist), 005 (`[object Object]` order ref), 007 (dead exports),
008, 009 and 010.

What this says about the package. A single 1,208-line file produced fifteen
distinct low or info findings with a three-way overlap, so the first read found
10 of them and the second 8, and the two miss different things. The first read
was strongest on comment truth and dead code that follows from the 2026-11-19
payment change (001, 007, 009); the second on runtime behaviour at the
transport edge and on customer-controlled input (S001, S002, S003, S005).
Neither found a money or access defect, and both agree on every parity check
(retry offsets, stale timeout, ref usability, line label), which supports
calling the file sound at the money level. The recurring weakness is the same
in most findings: pure functions that trust shape (base URL, order ref, phone,
note text) and a transport that turns every thrown error into status 0. At the
current tip S005 is fixed and S001 is partly fixed; the other thirteen are
unchanged.
