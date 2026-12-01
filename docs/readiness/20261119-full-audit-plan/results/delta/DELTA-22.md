# DELTA-22: three payment and owner-action documents changed between fe53628 and 6220ee3

Slice: `docs/OWNER_ACTIONS.md` (73 KB diff), `docs/PAYMENTS.md` (53 KB diff) and `docs/PAYMENT_POSTPONEMENT.md` (9 KB diff), read at tip 6220ee3 with the §5.8 document lens. No critical or high finding. Five low findings, all documentation.

Method. Every hunk of the three diffs was read, then the surrounding current text. Every checkable claim in the new text was tested against the artifact: the `payment-webhook` handler against the new decision table, `payment-initiate` against the "every write carries the guard" claim, `findAttemptForSiblingInvoice`, `paymentTestCheckout.ts`, `posOrderPayments`, `moyasarRefund.ts`, the app error map, the migrations the text names, the commits it cites (all eight exist), the push and kitchen-ticket constants, and the deploy versions against `CLAUDE.md` §6 and §7 (they agree). The Arabic strings quoted in `OWNER_ACTIONS.md` §35 were extracted and searched in `src/`, `apps/mobile/src/` and `supabase/functions/`: 71 match, the other two are the old label the text says it replaced and a prompt split across string concatenations that matches when joined. The corrected phone query in §27 was run on a clone of `sma_chain_template` (stub `auth.users`, rolled back): the old plus-prefixed form counts 0 for a number stored without a plus, the new form counts 1 for both shapes and 0 for an absent number. `adjust_loyalty_points` has no ceiling, as §35 says. The freeze text is history in all three files; online card payment is treated as live (read 2026-11-24).

### F-DELTA-22-001 PAYMENTS.md says every installed build already maps the cash-retry refusal to `checkoutAlreadyPlaced`; that mapping first shipped in the commit the same document says is not live yet

- Severity: low
- Aspect: documentation truth, truth of comments and names
- Where: `docs/PAYMENTS.md:805-806`; contradicted inside the same file by `:826-827` and `:855-856`; the same sentence is repeated in `docs/MIGRATIONS.md` ledger row 129 ("every installed build already maps both refusal sentences", outside this slice)
- Effective: yes
- What is wrong: the cash-retry paragraph says a retry under the same key with different inputs "raises `checkout_session_mismatch: order_placed` (P0001), which every installed build already maps to `checkoutAlreadyPlaced`". The mapping (`checkout_session_mismatch: order_placed` to `checkoutAlreadyPlaced`) and the string `checkoutAlreadyPlaced` were added by a56b3f8 (#515), the F-X02-001 app half. A few lines below, the same document says that half "is **not yet live**: it needs an app build carrying it" (`:826-827`) and that builds already installed "would otherwise be stuck on a generic error" (`:855-856`). Both cannot hold. An installed build without #515 shows its generic message for the refusal.
- Evidence: `docs/PAYMENTS.md:805-806` "which every installed build already maps to `checkoutAlreadyPlaced`". `git show fe53628:apps/mobile/src/lib/errors/userMessage.ts | grep -c checkout_session` prints 0, and so does the same command on `a56b3f8^`. `git show fe53628:apps/mobile/src/i18n/strings.ts | grep -c checkoutAlreadyPlaced` prints 0. At the tip, `apps/mobile/src/lib/errors/userMessage.ts:77-78` has `checkout_session_open: 'checkoutEarlierPaymentOpen'` and `checkout_session_placed: 'checkoutAlreadyPlaced'`, which is the known positive for the search term. The fallback kind is `unknown: 'somethingWentWrong'` (`:70`). Strings: `docs/PAYMENTS.md:1805` says the three keys are "new 2026-11-22".
- How to reproduce or confirm: the three `git show | grep -c` commands above; `git log -S checkoutAlreadyPlaced --oneline -- apps/mobile/src/i18n/strings.ts` lists only a56b3f8.
- Impact: an owner or support person who reads this believes a customer in any installed build is told "An order was already placed from this checkout". In a build without #515 the customer sees a generic error. The server still refuses, so no order is duplicated and no money moves; the harm is a wrong expectation about what customers see, and a ledger row that says "nothing is left to deliver".
- Confidence: confirmed that no build cut before a56b3f8 has the mapping. Unknown whether a build carrying #515 has been released since 2026-11-22; the document says it had not.
- Suggested fix: direction only: say the refusal is mapped from the first build that carries #515 and shows the generic message before it, and correct the repeated sentence in the ledger row.
- Live step implied: none

### F-DELTA-22-002 PAYMENTS.md keeps four conditionals whose condition the same text says is met

- Severity: low
- Aspect: documentation truth, stale document
- Where: `docs/PAYMENTS.md:129-130`; `:960-962`; `:1510` and `:1516`
- Effective: yes
- What is wrong: the delta annotated many "until the apply" passages but left these. `:124-130` says the catalogue delete guard is "**applied 2026-11-22**" and then ends "Until the file is applied, deactivate rather than delete a menu item while card payments are on." `:958-962` says the refund job "was switched on 2026-11-19" and then "once `20261018…` is applied, a cancelled paid card order is refunded on the next run", although `:948` and `:967` say it is applied. `:1510` and `:1516` say "After the apply: R16" and "After the apply: R17", although `:1497-1498` says the apply was 2026-11-17. This is the residue of F-DOC-14-002.
- Evidence: the four quoted fragments at the lines above. `docs/MIGRATIONS.md` ledger rows 124 and 123 record both files applied (2026-11-22 and live `20261119…`).
- How to reproduce or confirm: open the four locations; compare with `:124-125`, `:948`, `:1497-1498`.
- Impact: an operator reads an open condition for something that is done. The worst case is small (the advice to deactivate instead of delete is always safe), which is why this is low.
- Confidence: confirmed
- Suggested fix: direction only: past tense at each place, or a dated note beside it.
- Live step implied: none

### F-DELTA-22-003 The new "What the webhook answers" table is presented as the decision order, but three rows contradict the order in the handler

- Severity: low
- Aspect: documentation truth (code claims), runbook safety
- Where: `docs/PAYMENTS.md:191`, `:192` and `:197` (table at `:189-206`); code `supabase/functions/payment-webhook/index.ts:43-61`, `:110`, `:181-189`
- Effective: yes
- What is wrong: the table lists rows without an evaluation order, and reads as if each answer holds in every state. The handler decides in this order: no payment row (200), provider not Moyasar (200), `webhook_verification` (token-checked, 200 or 401), row disabled (503 or 200), then body parse (400), then the secret check (401). Row 1 "Body is not JSON: 400" holds only for an enabled Moyasar row; with the row disabled, a non-JSON body gets 200 `ignored`, because the envelope is parsed from `null` and its type is empty (`parseWebhookEnvelope` returns `type: ''`, which is not in `HANDLED_WEBHOOK_TYPES`). Row 2 says the verification event is "recorded before every other gate"; the no-row and not-Moyasar gates run first. Row "Secret token does not match: 401" holds only for an enabled row; a disabled row answers 200 `ignored` for a token that matches nothing (`index.ts:110`).
- Evidence: `docs/PAYMENTS.md:191` "Body is not JSON | 400 | Unchanged."; `:192` "so it is recorded before every other gate"; `index.ts:43` `if (!cfg) return json({ status: 'ignored', ... }, 200);`, `:46` the provider check, `:55` the verification branch, `:59` `if (!cfg.enabled) return await answerUnprocessable(...)`, `:171` the 400, `:110` `if (reason === 'provider_disabled' && !matchesAnyWebhookSecret(...)) return ignored;`. `moyasar.ts:675-685` shows `parseWebhookEnvelope(null)` gives an empty type.
- How to reproduce or confirm: read the code at the lines above; the suite `_shared/paymentWebhookDeferral.test.ts` covers the 503 rows but has no test for a non-JSON body on a disabled row (searched the `it(` titles at `:65-236`; the file has no such case, so this row is untested as written).
- Impact: someone debugging a missed payment from the table could expect a 400 or 401 where the function answered 200. No state is wrong. It matters because the table is the only place the answers are written down, and the page is the runbook for a live money path.
- Confidence: confirmed (code read; not run)
- Suggested fix: direction only: number the rows in the handler's order, and qualify rows 1 and "token does not match" with "when the row is enabled".
- Live step implied: none

### F-DELTA-22-004 The webhook table says the 503 any caller can trigger is "bounded by Moyasar's six deliveries per event"; a direct caller is not bounded by Moyasar, and the log table is never pruned

- Severity: low
- Aspect: data, failure, truth of comments
- Where: `docs/PAYMENTS.md:196`; `supabase/functions/payment-webhook/index.ts:181`, `:112-121`; `supabase/config.toml:29-30`; `supabase/migrations/20261013…_payment_refund_visibility.sql:272`
- Effective: yes, only while no webhook secret exists for the mode the gateway runs
- What is wrong: for "No webhook secret for the event's mode" the document says the answer is "the one 503 any caller can trigger; it is bounded by Moyasar's six deliveries per event and by the row being one small insert". The six deliveries bound Moyasar's own redelivery. A caller who is not Moyasar can post any number of handled-type events with `live` set to the mode the gateway runs. The function is `verify_jwt = false`, the missing-secret check runs before the token check, and each call inserts one `integration_sync_logs` row. That table "is written on every POS sync and is never pruned" per the migration that built R17's index. So the only bound is the platform's own request limits, and the log fills while the secret is missing.
- Evidence: `docs/PAYMENTS.md:196` "this is the one 503 any caller can trigger; it is bounded by Moyasar's six deliveries per event and by the row being one small insert". `index.ts:181` `if (!m.webhookSecret) return await answerUnprocessable(admin, cfg, evt, 'webhook_secret_missing', mode);` precedes `:182` the token check; `mode` is `evt.live ? 'live' : 'test'` from the body (`:174`); `:112` the insert. `config.toml:30` `verify_jwt = false`. `20261013…_payment_refund_visibility.sql:272` "integration_sync_logs is written on every POS sync and is never pruned". Search check: `grep -ln "delete from public\.[a-z_]*" supabase/migrations/*.sql` lists 23 files (known positive: `20261001…_prune_operational_run_history.sql:165`), and none deletes from `integration_sync_logs`.
- How to reproduce or confirm: with the row set to a LIVE gateway and no live or shared webhook token saved, post `{"type":"payment_paid","live":true,"data":{}}` repeatedly and count `integration_sync_logs` rows with error `webhook_deferred_webhook_secret_missing`. The handler test at `paymentWebhookDeferral.test.ts:136-143` shows one call gives 503 and one row. I did not run a loop.
- Impact: only in the misconfigured state the feature exists for (a mode with no webhook secret). An unauthenticated caller can then grow a table that nothing prunes, one small row per request, and the 503 gives no signal to the caller. Money paths are unaffected; the R17 partial index excludes these rows. This is low, and the document is honest that anyone can trigger it; the wrong part is the stated bound.
- Confidence: confirmed by code reading; not run end to end
- Suggested fix: direction only: state the real bound (none beyond platform limits) or cap the log write for this reason, and add `integration_sync_logs` to a retention rule.
- Live step implied: none for the document; a code or retention change would be a deploy or an apply under CLAUDE.md §5

### F-DELTA-22-005 OWNER_ACTIONS.md still says a hand refund beside the worker "is expected to be refused, not paid twice"; PAYMENTS.md, edited in the same delta, says that is unproven and gives two outcomes

- Severity: low
- Aspect: documentation truth, contradictions between documents, money
- Where: `docs/OWNER_ACTIONS.md:5138-5141` (47.18 step 4) and `:5211-5215` (47.20 first bullet); `docs/PAYMENTS.md:967-983`
- Effective: yes
- What is wrong: after this delta both documents tell staff not to refund a cancelled order by hand, and they agree on that. They disagree on what happens if staff do. `OWNER_ACTIONS.md:5213-5215` says Moyasar's documentation means "the automatic attempt after a hand refund is expected to be refused, not paid twice, but it then raises a critical R14", and `:5140` says "the second attempt raises a critical R14". `PAYMENTS.md:971` says whether a hand refund would pay twice is "**unproven**", and `:975-981` says the worker's first attempt is refused (R14), while from the second attempt the worker reads the payment first and records it `succeeded` without posting, "and raises no R14". The delta rewrote the second text from "It would not pay the customer twice" to "unproven" and did not carry that into the first. The code supports the second text: `payment-refund/index.ts:231` reconciles only when `attempt_count > 1` (`moyasarRefund.ts:319-322`), and `classifyMoyasarRefundResponse` treats a 4xx other than 429 as definitive (`moyasarRefund.ts:119-123`).
- Evidence: the quoted fragments at the lines above; `grep -n "not paid twice\|expected to be refused"` over `docs/OWNER_ACTIONS.md`, `docs/PAYMENTS.md`, `docs/GO_LIVE_READINESS.md`, `docs/RELEASE_CHECKLIST.md` and `docs/STAFF_MANUAL.md` finds only `OWNER_ACTIONS.md:5214`, and `grep -n "pay the customer twice"` over the same files finds only `PAYMENTS.md:971`, so one rule has been updated and the other has not (known positive for the terms: both hit).
- How to reproduce or confirm: open the three locations; compare `payment-refund/index.ts:231-250` with `OWNER_ACTIONS.md:5140`.
- Impact: the owner's checklist (47.18, which has the owner produce a refund on purpose) tells the owner a hand refund is expected to be refused, while the runbook says nobody knows. A reader who trusts the checklist may judge a hand refund a safe fallback. Both documents still say do not do it, which keeps the harm low.
- Confidence: confirmed (the two texts and the code are quoted). Whether Moyasar refuses an over-refund is unknown and needs a sandbox call.
- Suggested fix: direction only: make 47.18 step 4 and 47.20 say "unproven" and point to PAYMENTS.md §6, and say "the first automatic attempt" in place of "second".
- Live step implied: none for the document; a sandbox over-refund test is a provider action and needs owner approval

## Earlier findings touched

No finding below is counted as new. Evidence is the current text at the tip unless noted.

Fixed:

- F-DOW-01-001: fixed. `OWNER_ACTIONS.md:1932-1960` now strips non-digits on both sides and says to run it once with a known enrolled number. Run on a clone: old form 0, new form 1 for both stored shapes.
- F-DOW-01-002: fixed. 47.1 now says live or test (`:4561-4568`), 47.4 (`:4664-4676`) and 47.9 (`:4751-4766`) carry the conditional.
- F-DOW-01-003: fixed. `:5975-5994` records the omission and that the narrowed code is deployed; 47.13 step 0 (`:4898-4903`) names both secrets.
- F-DOW-01-004: fixed. `:5138-5146` corrects step 4 (but see F-DELTA-22-005 for its wording).
- F-DOW-01-005: fixed. Headings and notes at `:5952-5958` and `:6081-6083` mark both migrations DONE and say no owner approval is recorded.
- F-DOW-01-006: fixed. `:5206-5216` marks the hand-refund paragraph pre-apply and the duplicate-payment line superseded (`:5231-5240`).
- F-DOW-01-009, -010, -012, -013, -014, -015, -016: fixed (`:2069-2073` and `:2199-2206`; `:4482-4489`; `:310-313`; `:2785-2794` and `:2850-2855`; `:2663-2672`; `:527-548`).
- F-DOW-01-019, -020, -021, -023, -026, -027, -028, -029, -030: fixed (`:3831-3850`; `:1779-1789`; `:1-8`; `:565-583`; `:1415-1421`; `:1475-1483`; `:4358-4364`; `:294-300`; `:1640-1646`).
- F-DOC-14-001, -003, -004, -005, -006, -009: fixed (`PAYMENTS.md:1629-1637` and `:1244-1247`; `:21-26` and `:84-88` and `:1182-1187`; `:1672-1676`; `:523-527`, `:739-741`, `:758-760`, `:782-784`; `:1220-1224`; `:1594-1595`).
- F-DOC-14-007: fixed in `PAYMENTS.md` (`:971-983`, `:1685-1689` agree and say unproven); the cross-document leftover is F-DELTA-22-005.
- F-DOC-15-001, -002, -003, -004, -006: fixed (`PAYMENT_POSTPONEMENT.md:133-146`, `:208-210`, `:503-506`, `:523`, `:305-306`, `:720-726`, `:78-79`, `:261-265`, `:381`, `:388-389`). F-DOC-15-005 was already fixed at the pinned tip.

Partly fixed:

- F-DOC-14-002: `PAYMENTS.md:1494-1498` and `:1534-1536` fix the "nothing alerts" and "no list" sentences; "After the apply" remains at `:1510` and `:1516` (F-DELTA-22-002).
- F-DOW-01-008: "now in progress" is gone and a status line with versions is added (`OWNER_ACTIONS.md:5495-5514`); the sentence "One deploy can carry this and §51's broadcast log" at `:5490` is unchanged.
- F-DOW-01-022: a note at `:5` says finished sections are kept as a record; the undated live-state sentences (for example `:2077-2079` "Nothing has been enabled and no alert has reached anyone") still carry no "as of".
- F-DOW-01-025: the `src/legal/main.ts` reference is fixed (`:2715-2716`); `apps/mobile/src/services/api.ts:238` is still cited for the `legal_documents` query, but the queries are at `apps/mobile/src/services/api.ts:301` and `:305`, and `:238` is a comment.

Not fixed (no hunk touches them):

- F-DOW-01-007 (`OWNER_ACTIONS.md:4148-4160` still says the legacy-key kick is acceptable only while online payment is off), -011, -017 (`:974` "remains held"), -018, -024, -031, -032.
- F-DOC-14-008 (helper still in `lazywaitApi.ts`), F-DOC-14-010 (`PAYMENTS.md:1315-1316` still gives 1.69.0 against the code comment's 1.68.0).

Not worsened: none.

## Not verified

- Every live-state sentence: online payment on and 19 paid orders (2026-11-24), the refund job active, the deploy versions (`payment-webhook` v20, `lazywait-sync` v26 and v27, `push-dispatch` v15, `operations-alert-dispatch` v9, `email-test-config` v10), the live migration versions, and whether `PAYMENT_ALLOW_TEST_CHECKOUT` or `PAYMENT_TEST_CHECKOUT_CUSTOMER_IDS` is set. The deploy versions agree with `CLAUDE.md` §6 and §7 at the tip; nothing was read live.
- "About 3.7 hours" for Moyasar's retry ladder (`PAYMENTS.md:223-224`, `:1727`) assumes each step in "immediate, +1m, +10m, +30m, +1h, +2h" is counted from the previous try (1+10+30+60+120 minutes). If the offsets run from the event, the span is 2 hours. The Moyasar reference (`Moyasar_API_Reference.md:457-458`) gives the ladder without saying which; Moyasar's page was not fetched.
- That Moyasar refuses a refund above a payment's amount, and what the hosted page offers (both recorded as untested in the documents).
- Owner approvals the documents record or say are missing (the "merge 535" approval of the broadcast-audience change, the two apply approvals): not checkable from the repository.
- The Arabic strings were checked for presence and wording against source, not for language quality.
- The webhook rows in F-DELTA-22-003 and -004 were read from code, not driven; `deno` is not installed in this session, so the handler suite `paymentWebhookDeferral.test.ts` was read but not run.
- `OWNER_ACTIONS.md` §62 claims about what Lazywait keeps are marked unknown by the document itself; the code claims (no Lazywait call in the account-deletion functions, no customer delete in the POS wrapper) were checked by search with a known positive in a sibling directory.
