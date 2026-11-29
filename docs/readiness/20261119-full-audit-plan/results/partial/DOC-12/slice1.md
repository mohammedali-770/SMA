# DOC-12 slice 1 findings: order confirmation flow, lines 1-1526

Package file: `docs/ORDER_CONFIRMATION_FLOW.md` (2674 lines at the pin, blob 7b29c810654e). This slice: lines 1-1526, read in full in five consecutive ranges (1-260, 260-560, 560-860, 860-1159, 1159-1528; the last two lines belong to slice 2 and were read only to finish a paragraph, so the coverage row records 1-1526). Lines 1527-2674 are slice 2's. I looked at headings of the later part once (`grep '^## '`) to resolve the cross-references to §7, §10b and §11, and at nothing else past line 1526.

Pinned tree: `wt/auditplan` (fe53628, 2026-11-19). Current tree: `wt/auditcur3` (50a2241, 2026-11-25). The document differs between the two trees in the places listed under "Fixed since the pinned commit" below; everything else in this slice is identical in both trees. Line numbers below are pinned-tree lines; the current-tree line is given per finding.

What the document is: the design and history record for the customer-visible order confirmation state machine (payment, POS branch acceptance, resend, refund), with the checkout latency measurements and the order-intake transport work. It is long, deliberately keeps retracted claims with their retractions, and is cited by CLAUDE.md as an owning document.

Method.

- Read every line of 1-1526 against the lenses of PLAN 5.8 and 5.1 (claims, contradictions, history presented as current, links).
- Opened about 70 code and migration anchors in the pinned tree and again in the current tree: the state table against `orderConfirmation.ts` (states, flags, derivation order) and `customer_order_state` in `20260828090000_customer_order_state_inflight.sql`; the four and fifth refusals against `20261005120000_server_input_bounds.sql` and `20261012120000_cancelled_orders_guard.sql` (messages, SQLSTATEs, 24 h and 1 h windows, idempotent-retry bypass, hint `online_orders_use_checkout`); the resend RPC (order of checks, `is distinct from`, deadline extension); `order_refund_due()` (all clauses) and the refund enrolment trigger; `20261018120000_refund_cancelled_paid_orders.sql`; `classifyMoyasarRefundResponse` outcomes; the back-off cap (`c_max_attempts` = 10); receipt polling constants (`RECEIPT_AWAIT_LOAD_MS` 400, 2 s, 90 s window, 25 s, `WAITING_SLOW_AFTER_MS` 30 s); `SYNC_TIMEOUT_MS` 11_000 and its tripwire; the targeted kick; the CRM deferral; `rest.ts` (`isRow`, retry, six result shapes, `X-Client-Info`); `functionRegion.ts` in both places; `cartOrderSignature`; `webviewPolicy.ts`; `payUnknown`; the 24 projection keys against `ORDER_SELECT`; `ORDER_SELECT` six columns behind the mobile select; commit hashes cited (23e911b, bd4c196, 5c78d17, f7515e5 all resolve, f7515e5 does contain both the migration and the TypeScript change).
- Recomputed the arithmetic the document quotes: 8.06 s breakdown, 253 ms headroom, 611 - 258 = 353 ms, the 7 ms residual agreement, every percentage in the spread table, the 27x, 18x and 7x ratios, 30 + 34 = 64, 15 days from 2026-08-13 to 2026-08-28. All hold except where F-DOC-12-S1-011 says otherwise.
- Search discipline: each "not found" below was run first against a known positive (for example `tapVerify` against `moyasarVerify`, `cancelled_refund` against the three states known to exist in `orderConfirmation.ts`).
- Not verified, by design: every figure that is a live measurement (order timings, gateway `origin_time`, regions, Production means, orders such as SM-2026-0000xx, function versions, `ezbr_sha256` values, "zero orders were in flight"). These are Phase 7 claims. Nothing live was touched. The mutation matrix at lines 509-520 was not re-run (no test run in a read-only audit that must not write outside `results/`); I confirmed only that `orderConfirmationSqlParity.test.ts` contains the assertions the matrix names.

Contents that are correct and worth saying so (positive results): the state table matches `PRESENTATION` for all 13 listed states; `deriveCustomerOrderState` orders ref, then `syncing`, then the marker exactly as lines 418-424 say, and the SQL function carries the same order; the four refusals, their messages, windows and defaults match the migration; `order_refund_due()` has every clause listed at lines 1386-1391; the resend RPC runs the cancelled check after the lock and ownership test and before eligibility, with NULL-safe ownership; `place_customer_order` refuses an online order with the documented hint; the 24 scalar keys of the fallback projection equal `ORDER_SELECT`; `SYNC_TIMEOUT_MS` is 11_000 with a pinning test; the receipt polling constants match lines 159-162 and 576-580; the cited commit hashes exist.

### F-DOC-12-S1-001 The deploy-bundle count for `order-intake` is four in the text and five in the code, and a hand deploy that follows the text fails at boot

- Severity: medium
- Aspect: Documentation truth (X17), deployment (X18)
- Where: `docs/ORDER_CONFIRMATION_FLOW.md:982-987` and `:995-997`; code `supabase/functions/order-intake/index.ts:2`, `supabase/functions/_shared/restNoSupabaseJs.test.ts:125-138`
- Effective: yes (the document is the operator reference for the deploy; the code is the cause)
- What is wrong: the document says the import graph of `order-intake` "is pinned at **four** files (`order-intake/index.ts`, `_shared/cors.ts`, `_shared/rest.ts`, `_shared/apiKeys.ts`)" and "**A hand deploy of `order-intake` must send all four** — a missing file is a function that fails at boot." It repeats "the deploy is again all four" for the 2026-11-18 cleanup. The handler now also imports `_shared/functionRegion.ts` (added 2026-11-18 for the region-pinned kick, which the same document describes at lines 634-635), and the test that pins the graph asserts five files and is named `is exactly the five files the deploy must send`. Following the document, an operator sends four files and the function does not boot, which fails checkout.
- Evidence: `docs/ORDER_CONFIRMATION_FLOW.md:982`: "pins it at **four** files (`order-intake/index.ts`, `_shared/cors.ts`, `_shared/rest.ts`, `_shared/apiKeys.ts`)"; `:986-987`: "A hand deploy of `order-intake` must send all four". `supabase/functions/order-intake/index.ts:2`: `import { internalFunctionUrl } from '../_shared/functionRegion.ts';`. `supabase/functions/_shared/restNoSupabaseJs.test.ts:125`: `it('is exactly the five files the deploy must send', () => {` with the list `'_shared/apiKeys.ts', '_shared/cors.ts', '_shared/functionRegion.ts', '_shared/rest.ts', 'order-intake/index.ts'`. The test's own comment says `_shared/functionRegion.ts` "joined on 2026-11-18". Positive control: the same grep finds the four names the document lists.
- How to reproduce or confirm: `grep -n "^import" supabase/functions/order-intake/index.ts` and read the list in the test at the lines above.
- Impact: the next hand deploy of `order-intake` (the checkout function) from this document would be incomplete. The deploy tooling normally bundles the graph itself, so the risk is to anyone following the written procedure, but a missing file is stated by the document itself to be a boot failure of the order path.
- Confidence: confirmed
- Suggested fix: change both counts to five and name `functionRegion.ts`; better, point at the test as the source of the list instead of restating it.
- Live step implied: none for the document fix.
- Fixed since the pinned commit: no. Current tree `docs/ORDER_CONFIRMATION_FLOW.md:1000-1004` and `:1015` still say four; `supabase/functions/_shared/restNoSupabaseJs.test.ts:125` still says five.

### F-DOC-12-S1-002 "What this does not cover" says a cancelled paid card order is not refunded automatically, directly after the section that says it is, and the hand-refund advice it gives now risks a second refund

- Severity: medium
- Aspect: Documentation truth, money (X02), operator runbook
- Where: `docs/ORDER_CONFIRMATION_FLOW.md:1465-1471` against `:1406-1419`; code `supabase/migrations/20261018120000_refund_cancelled_paid_orders.sql:1-60`
- Effective: yes in the current tree; at the pin it matched the document's own "NOT applied" status, but the ledger shows the file was applied before the pin (see below), so it was already wrong in Production terms
- What is wrong: lines 1406-1419 record the owner decision of 2026-11-19 ("do the auto refund") and state that a cancelled paid card order is enrolled for an automatic refund. Lines 1465-1471 then say: "A paid online order that the branch **accepted** and staff then cancelled is not enrolled: `refund_state` stays `none` and no `order_refunds` row is opened. ... Refunding it today is a manual refund in Moyasar's dashboard." Both cannot hold at once. The migration's own header gives the reason this matters: "an automatic refund on top would have been a second one". A reader (an owner or support person) who follows lines 1465-1471 after the file is applied refunds by hand an order that the trigger has already enrolled, and the customer is refunded twice. The paragraph also still cites a 2026-11-12 measurement as if it were the present state.
- Evidence: `docs/ORDER_CONFIRMATION_FLOW.md:1465-1469`: "A paid online order that the branch **accepted** and staff then cancelled is not enrolled: `refund_state` stays `none` and no `order_refunds` row is opened. That predates the Moyasar change. Refunding it today is a manual refund in Moyasar's dashboard". `:1406-1411`: "**AMENDED: a cancelled paid card order is enrolled at its cancellation** (`20261018120000_refund_cancelled_paid_orders` ... the owner's decision of 2026-11-19 ... retires the hand procedure". Migration header line 4-7: "The hand procedure (refund it in Moyasar's dashboard) is retired from the moment this file is applied." `docs/MIGRATIONS.md` ledger row for this file (pinned tree line 1779) says NOT APPLIED; the current tree's ledger row for the same file (line 1826) records the live version `20261119051739`, which is 05:17 UTC on 2026-11-19, before the pinned commit (10:54 UTC the same day). The current document's own text at line 1431 says "applied, live `20261119051739`".
- How to reproduce or confirm: read lines 1406-1419 and 1465-1471 together; compare the current ledger row.
- Impact: a double refund of a real card payment if staff act on the stale paragraph. Reachable once online payment is used and an order is cancelled.
- Confidence: confirmed that the two paragraphs contradict; likely that the stale paragraph is the one to remove (the second paragraph's "duplicate payment" half is still true and should stay).
- Suggested fix: rewrite the paragraph to say that a cancelled paid card order is enrolled automatically, that only an order cancelled before the apply is not, and that duplicate payments (and only those) remain by hand.
- Live step implied: none.
- Fixed since the pinned commit: no. Current tree `docs/ORDER_CONFIRMATION_FLOW.md:1489-1495` is unchanged while `:1431-1432` was updated to "applied".

### F-DOC-12-S1-003 The state table and the cancelled-order section omit the three `cancelled_refund_*` states the app derives, and "the refund state is shown" is no longer what the app shows

- Severity: low
- Aspect: Documentation truth (X17), parity contract
- Where: `docs/ORDER_CONFIRMATION_FLOW.md:70-91` (state table), `:200-234` (cancelled-order section), `:1357-1359`; code `apps/mobile/src/features/orders/orderConfirmation.ts:37-39`, `:179-182`, `:205-214`
- Effective: yes
- What is wrong: the document presents a 13-row state table and says the two sides are "the shared contract". The app's `PRESENTATION` map has 16 states: `cancelled_refund_pending`, `cancelled_refunded` and `cancelled_refund_failed` are missing from the table and from every other place in this document (the string `cancelled_refund` does not occur in it). The cancelled-order section says "If the order has a refund ... the refund state is shown ... The server's resend refusal reports the same." In the code a cancelled order with a refund shows `cancelled_*` titles and bodies ("Your order was cancelled. Your payment is being refunded to your card automatically."), not the `final_failure_refund_*` states, and the SQL `request_customer_pos_resend` still returns the `final_failure_refund_*` value from `customer_order_state` for that case, so the app state and the server state differ. The app discards the server state, so nothing breaks, but the stated parity is not true for these three. The commit that added them (9784043, 2026-11-19) updated §6 of this document and not §3.
- Evidence: `orderConfirmation.ts:179-182`: `order_cancelled`, `cancelled_refund_pending`, `cancelled_refunded`, `cancelled_refund_failed` entries; `:208-213`: `if(r==='refunded')return 'cancelled_refunded'; if(r==='failed')return 'cancelled_refund_failed'; return 'cancelled_refund_pending';`. `supabase/migrations/20261012120000_cancelled_orders_guard.sql:196-200`: for a cancelled order with a refund the RPC returns `customer_order_state(...)`. `apps/mobile/src/i18n/strings.ts:412`: `oc_cancelled_refund_pending_body: 'Your order was cancelled. Your payment is being refunded to your card automatically.'`. `grep -c cancelled_refund docs/ORDER_CONFIRMATION_FLOW.md` returns 0 in both trees; the positive control is the same grep on `orderConfirmation.ts`, 10 matching lines.
- How to reproduce or confirm: the two greps above; compare the table at lines 72-86 with the `PRESENTATION` map.
- Impact: a reader or a translator working from the document misses three customer-visible states and their copy (two of them carry a refund promise); the "parity is a hard requirement" rule has no row to check them against.
- Confidence: confirmed
- Suggested fix: add the three states to the table with their copy, say they are app-only like `order_cancelled`, and correct the sentence about which state the server reports.
- Live step implied: none.
- Fixed since the pinned commit: no. Current tree `docs/ORDER_CONFIRMATION_FLOW.md:90-104` and `:235-238` are unchanged and the string is still absent.

### F-DOC-12-S1-004 The document says the customer order types no longer declare `notes`; they do, on purpose

- Severity: low
- Aspect: Documentation truth, data (privacy boundary)
- Where: `docs/ORDER_CONFIRMATION_FLOW.md:250-252`; code `apps/mobile/src/types/db.ts:217`, `apps/mobile/src/types/models.ts:205`, `apps/mobile/src/lib/orderSelect.ts:55-64` (comment at 55, entry at 64)
- Effective: yes
- What is wrong: layer 2 of "the internal number is removed at three layers" says "`DbCustomerOrder` and the `Order` model no longer declare `order_number` (or the customer-identity copies, coupon, notes, address snapshot), so reading one fails to compile." `notes` was deliberately moved back out of the internal set; both types declare it and the select reads it. The claim "reading one fails to compile" is false for `notes`.
- Evidence: `docs/ORDER_CONFIRMATION_FLOW.md:250-252`. `apps/mobile/src/types/db.ts:217`: `notes?: string | null;` (comment "The customer's own kitchen note"). `apps/mobile/src/types/models.ts:205`: `notes?: string;`. `apps/mobile/src/lib/orderSelect.ts:55`: the comment "RECLASSIFIED, deliberately. `notes` was swept into the internal list", and `:64`: `'notes',`. `apps/mobile/src/lib/orderSelect.test.ts:116-123` pins it ("`notes` is the one column deliberately moved OUT of the internal set").
- How to reproduce or confirm: read the four anchors.
- Impact: a reviewer who trusts the document would treat a read of `order.notes` as a compile error to be found, or would remove the column believing it must be absent. The privacy reasoning (the customer's own text on their own RLS-scoped order) is sound, but the document does not carry it.
- Confidence: confirmed
- Suggested fix: drop `notes` from the sentence and add one line about the reclassification.
- Live step implied: none.
- Fixed since the pinned commit: no. Current tree `docs/ORDER_CONFIRMATION_FLOW.md:268-270`.

### F-DOC-12-S1-005 Four "written, NOT applied" statements are wrong for migrations that were already applied at the pin, and one section contradicts itself

- Severity: low
- Aspect: Documentation truth, history presented as current
- Where: `docs/ORDER_CONFIRMATION_FLOW.md:41`, `:61`, `:1353`, `:1407`, against `:1397-1398`
- Effective: no in the current tree (all four were corrected); yes at the pin
- What is wrong: line 41 headed the four refusals "(2026-11-12, NOT applied)" and line 61 said the fifth refusal was "written 2026-11-14 and not applied"; line 1353 said the cancelled-order resend guard was "not applied". The ledger at the pin records `20261005120000` applied 2026-11-13 (row 111) and `20261012120000` applied 2026-11-14 (row 117). The same section then says at line 1397-1398 that `20261012120000` was "applied 2026-11-14", so the section contradicted itself. Line 1407 said `20261018120000` was "NOT applied" while its live version stamp is 05:17 UTC on 2026-11-19, before the pinned commit.
- Evidence: `docs/ORDER_CONFIRMATION_FLOW.md:41`: "### Refused before an order exists (2026-11-12, NOT applied)". `docs/MIGRATIONS.md` (pinned) line 1767: "| 111 | 20261005120000 | server_input_bounds | ... | 20261113164301 |" and line 1773: "| 117 | 20261012120000 | cancelled_orders_guard | ... | 20261114172737 |". `docs/ORDER_CONFIRMATION_FLOW.md:1397-1398`: "(`20261012120000`, written 2026-11-14, applied 2026-11-14)".
- How to reproduce or confirm: read the quoted lines and the two ledger rows.
- Impact: a reader thinks customer-facing refusals and the cancelled-order resend guard are not live and may re-plan work or tell support the wrong thing.
- Confidence: confirmed against the repository ledger; the live apply itself is a Phase 7 fact.
- Suggested fix: already made in the current tree.
- Live step implied: none.
- Fixed since the pinned commit: yes. Current tree `docs/ORDER_CONFIRMATION_FLOW.md:41` ("applied 2026-11-13, `MIGRATIONS.md` ledger row 111"), `:67` ("applied 2026-11-14 17:27 UTC (ledger row 117)"), `:1377`, `:1431`.

### F-DOC-12-S1-006 Three statements still describe an automatic retry that has not existed since 2026-08-13

- Severity: low
- Aspect: Documentation truth (X17)
- Where: `docs/ORDER_CONFIRMATION_FLOW.md:77`, `:1280`, `:1338`
- Effective: no in the current tree; yes at the pin
- What is wrong: the state table defined `sending_to_branch` as "Send in flight, or an automatic retry is queued"; the push table said a retryable failure sends `pos_retrying` ("confirming it with the restaurant, no need to place it again"); the resend rules said "a terminal `failed`/`dead_letter`/`blocked` state with no queued auto-retry". The same document explains at lines 467-478 that the manual-resend-only migration removed automatic retry, and the code agrees: `orderConfirmation.ts` says "pending is either the first send or a customer-triggered resend. Neither implies a future automatic retry", and the trigger in `20260813143000_manual_only_pos_resend.sql:221-244` rewrites a persisted `pos_retrying` event to `pos_failed` when the order is `failed`/`dead_letter`/`blocked` with no next attempt. So the customer receives "we could not send it" and a resend button, not the reassurance copy the table promises.
- Evidence: `supabase/migrations/20260813143000_manual_only_pos_resend.sql:233-241`: `and new.status='pos_retrying' ... new.status := 'pos_failed';`. `apps/mobile/src/features/orders/orderConfirmation.ts` (comment above the `pending`/`awaiting_payment` branch): "Neither implies a future automatic retry."
- How to reproduce or confirm: read the three lines and the migration section 6.
- Impact: low; support or a translator might promise a retry the system does not do.
- Confidence: confirmed
- Suggested fix: already made in the current tree.
- Live step implied: none.
- Fixed since the pinned commit: yes. Current tree `docs/ORDER_CONFIRMATION_FLOW.md:95`, `:1298`, `:1356`. One residue elsewhere: the comment at `supabase/functions/order-intake/index.ts:407` still reads `retryable failure -> pos_retrying "we are retrying, do not reorder"` (route to the EFL package).

### F-DOC-12-S1-007 A present-tense reference to `_shared/tapVerify.ts`, a file that does not exist at the pin

- Severity: low
- Aspect: Documentation truth, dead references
- Where: `docs/ORDER_CONFIRMATION_FLOW.md:1057`
- Effective: no in the current tree (qualified); yes at the pin
- What is wrong: "This is the house pattern for a post-write read-back: `payment-webhook`, `_shared/tapVerify.ts` and `_shared/moyasarVerify.ts` all degrade to the write's own return". `supabase/functions/_shared/tapVerify.ts` is absent in both trees (removed by #446, before the pin).
- Evidence: `ls supabase/functions/_shared/tapVerify.ts` fails in both worktrees while `moyasarVerify.ts` is present (positive control). The current document says "(and `_shared/tapVerify.ts`, which #446 removed)".
- How to reproduce or confirm: the two `ls` commands.
- Impact: low; a reader looks for a file that is gone.
- Confidence: confirmed
- Suggested fix: already made in the current tree.
- Live step implied: none.
- Fixed since the pinned commit: yes. Current tree `docs/ORDER_CONFIRMATION_FLOW.md:1075`.

### F-DOC-12-S1-008 Two statements in the 2026-08-27 latency list are no longer true: the watchdog blind spot and the 1.5 s CRM cap

- Severity: low
- Aspect: Documentation truth, history presented as current
- Where: `docs/ORDER_CONFIRMATION_FLOW.md:336-345` (bullets "The reaper is deferred" and "The CRM lookup is capped")
- Effective: yes in both trees
- What is wrong: (a) the reaper bullet says a cash order stranded in `syncing` with no ref "is invisible to the watchdog too, since R1 and R7 both require `payment_status = 'paid'`". `20260831120000_watchdog_cash_order_coverage.sql` added R12 and R13 for exactly the unpaid `syncing`/`blocked`/`dead_letter` population ("the uncovered set is therefore {syncing, blocked, dead_letter}"), applied 2026-09-01 (ledger row 76); R14 to R17 followed. (b) The CRM bullet says the lookup "is capped at 1.5 s on the kick path". `lazywait-sync/index.ts:259-312` no longer awaits it on the targeted path at all: it is pushed to `crmBackfills` and run after the response (`:305-306`, `:740`), and the comment there says "after being capped at 1.5 s it spent the ENTIRE cap". The document does say, 15 lines later (line 358), that the CRM lookup "came off the awaited path as well", so the second item is history that is not marked superseded where it stands; the first has no later correction.
- Evidence: `docs/ORDER_CONFIRMATION_FLOW.md:337-339`: "a **cash** order stranded in `syncing` with no ref is invisible to the watchdog too, since R1 and R7 both require `payment_status = 'paid'`". `supabase/migrations/20260831120000_watchdog_cash_order_coverage.sql:364`: "-- R12 UNPAID_ORDER_NOT_SYNCED (critical) — the cash blind spot." `supabase/functions/lazywait-sync/index.ts:305-306`: `if (targeted) { crmBackfills.push(refreshCrmLink);`.
- How to reproduce or confirm: read the migration header lines 4-20 and the lazywait-sync block.
- Impact: low; it understates current watchdog coverage and misdescribes the CRM path. Mildly misleading to someone sizing the cash-order risk.
- Confidence: confirmed
- Suggested fix: add "(superseded by ...)" to both bullets.
- Live step implied: none.
- Fixed since the pinned commit: no. Current tree `docs/ORDER_CONFIRMATION_FLOW.md:354-358`.

### F-DOC-12-S1-009 "The push must follow the send, not precede it" is presented as current, and the test it names no longer pins that

- Severity: low
- Aspect: Documentation truth, tests (the named test pins something else)
- Where: `docs/ORDER_CONFIRMATION_FLOW.md:1253-1265`, against `:1267-1272`
- Effective: yes in both trees
- What is wrong: the section says the "order received" push "fires **after** the sync block, and that ordering is load-bearing" and that `orderIntakeSyncWiring.test.ts` "now pins the ordering positionally in the source". The next section says order-intake "no longer sends any push" (removed 2026-08-27) and the test says the same: `it('sends NO push of its own — the POS outcome owns the first message'` at `supabase/functions/_shared/orderIntakeSyncWiring.test.ts:62`. There is no ordering assertion about a push any more. Heading and first paragraph are not marked superseded.
- Evidence: the quoted lines; the test title above; `order-intake/index.ts:390-413` ("NO "order received" push is sent from here, deliberately — removed 2026-08-27").
- How to reproduce or confirm: read the two sections and the test list (`grep -n "it(" orderIntakeSyncWiring.test.ts`).
- Impact: low; confusion about what is guarded.
- Confidence: confirmed
- Suggested fix: add a one-line "superseded by the next section" under the heading, or fold the two.
- Live step implied: none.
- Fixed since the pinned commit: no. Current tree `docs/ORDER_CONFIRMATION_FLOW.md:1271-1283`.

### F-DOC-12-S1-010 `ReceiptScreen.tsx:180` is said to discard the resend RPC's response entirely; the line is 184 and the screen reads `reason`

- Severity: low
- Aspect: Documentation truth, line-number drift
- Where: `docs/ORDER_CONFIRMATION_FLOW.md:446-448`; code `apps/mobile/src/features/orders/ReceiptScreen.tsx:175-184`
- Effective: yes in both trees
- What is wrong: "`ReceiptScreen.tsx:180` **discards the RPC's response entirely**". The quoted comment is at line 184 in the pinned tree and 184 in the current tree, and since gap PG-03 the screen does read the response: `if (res?.reason === 'order_cancelled') setResendError(t('oc_resend_cancelled'));` (line 178 in the current tree). The document itself describes that line at lines 1362-1368, so the two passages disagree. The passage is a 2026-08-28 account that is not dated as such.
- Evidence: `apps/mobile/src/features/orders/ReceiptScreen.tsx` pinned lines 174-184: `const res = await orders.requestResend(orderId);` ... `if (res?.reason === 'order_cancelled') ...` ... `// Always re-read: the RPC's own outcome is advisory, the row is the truth.`
- How to reproduce or confirm: open the file at those lines.
- Impact: low; a reader following the "three barriers" argument counts one that has partly gone.
- Confidence: confirmed
- Suggested fix: reword to "ignores `state` and reads only `reason`" and drop the line number (use the comment text).
- Live step implied: none.
- Fixed since the pinned commit: no. Current tree `docs/ORDER_CONFIRMATION_FLOW.md:465`.

### F-DOC-12-S1-011 The "where the money goes" breakdown for SM-2026-000074 sums to 7.1 s against the 8.7 s the same paragraph cites

- Severity: low
- Aspect: Documentation truth (arithmetic in a measurement paragraph)
- Where: `docs/ORDER_CONFIRMATION_FLOW.md:1176-1188`
- Effective: yes in both trees
- What is wrong: the paragraph gives `execution_time_ms` 8704 and a front of 1130 ms, then "**~1.1 s front, ~2.2 s cross-region database, 3.4 s Lazywait, ~0.4 s everything else**". 1.1 + 2.2 + 3.4 + 0.4 = 7.1 s, 1.6 s short of 8.7 s. From the timing line two paragraphs above (`place_ms` 1291, `reread_span_ms` 210, `sync_span_ms` 6073 of which Lazywait 3.38 s) the non-front, non-Lazywait remainder is 8704 - 1130 - 3380 = 4194 ms, not 2.6 s. The document spends many paragraphs retracting unquantified inferences, so a four-term decomposition that does not add up is the same defect.
- Evidence: `docs/ORDER_CONFIRMATION_FLOW.md:1173-1177` and `:1186-1188`; the sum above.
- How to reproduce or confirm: add the four figures; compare with line 1176.
- Impact: low; it points optimisation effort at the wrong terms if taken literally.
- Confidence: confirmed for the arithmetic; the intended baseline (perhaps the 5.84 s order-row-to-synced span) is unknown.
- Suggested fix: state the baseline each term is a share of, or drop the sentence.
- Live step implied: none.
- Fixed since the pinned commit: no. Current tree `docs/ORDER_CONFIRMATION_FLOW.md:1203-1206`.

### F-DOC-12-S1-012 Two Production figures for the same RPC are left unreconciled (216 ms mean against 1.3 s database-side time)

- Severity: low
- Aspect: Documentation truth, measurements
- Where: `docs/ORDER_CONFIRMATION_FLOW.md:606-607` against `:674` and `:1127-1129`
- Effective: yes in both trees
- What is wrong: line 606-607 concludes that "Production's 216 ms mean for the same call is therefore transport, not logic" (the call takes 1.7 ms locally). Lines 674 and 1127-1129 report the gateway's own `origin_time` for `place_customer_order` as 1265, 1361, 1265 and 1273 ms, which the document defines as "how long the database itself took, excluding the client". The second set contradicts the conclusion of the first (database-side time is two orders of magnitude above the local figure) and is not discussed against it. The samples differ (a mean over many calls against single cold orders), so this may reconcile, but the document asserts the conclusion rather than the reconciliation.
- Evidence: the quoted lines.
- How to reproduce or confirm: Phase 7 only (gateway logs). Unknown by static reading.
- Impact: low; it weakens the "transport, not logic" argument that justified the region pin.
- Confidence: suspected; what would settle it is the per-request `origin_time` distribution for this RPC.
- Suggested fix: add one sentence reconciling the two figures, or retract the "therefore".
- Live step implied: none.
- Fixed since the pinned commit: no. Current tree `docs/ORDER_CONFIRMATION_FLOW.md:624-625`, `:692`, `:1145-1147`.

### F-DOC-12-S1-013 The list of conditions "requires all of" omits `refund_state = 'none'`

- Severity: low
- Aspect: Documentation truth
- Where: `docs/ORDER_CONFIRMATION_FLOW.md:1383-1391`; code `supabase/migrations/20260724120000_order_confirmation_state_machine.sql:462-485` (the `select` at 477)
- Effective: yes in both trees
- What is wrong: the document says `order_refund_due()` "requires **all** of" six conditions. The function has seven: it also requires `coalesce(p_refund_state,'none') = 'none'`. The omitted clause is the one that stops a second enrolment of an order already refunding.
- Evidence: `20260724120000_order_confirmation_state_machine.sql:477`: `select coalesce(p_refund_state,'none') = 'none'` followed by the six listed clauses; positive control: the other six clauses are found in the same body. No later migration redefines the function (`grep -ln "function public.order_refund_due"` returns this one file).
- How to reproduce or confirm: read the function.
- Impact: low; the list is used as the specification of when a refund is enrolled.
- Confidence: confirmed
- Suggested fix: add the clause.
- Live step implied: none.
- Fixed since the pinned commit: no. Current tree `docs/ORDER_CONFIRMATION_FLOW.md:1408-1415`.

### F-DOC-12-S1-014 The per-customer order limits and the phone-verified rule are stated as cash-only; the premise that made that safe is no longer in the document

- Severity: info
- Aspect: Authorization and abuse limits (cross-reference to the payments packages)
- Where: `docs/ORDER_CONFIRMATION_FLOW.md:41-59`; `supabase/migrations/20261005120000_server_input_bounds.sql:57-69`
- Effective: yes (the scope is as described)
- What is wrong: nothing in the document is false. It says "These cover cash orders only: the online checkout-session path does not go through `place_customer_order`." The migration header explains why that was acceptable: "Online payment is disabled today, so neither is reachable." The document does not repeat that premise, and §6a says the card path is the app's path once the payment functions are deployed. I found no phone-verified check or open-order limit in `begin_checkout_session` or `payment-initiate` in the pinned tree (searched `phone_verified` and `order_limit_open` across the migrations and the payment functions; the only hits are the files above and `export_my_data_payments`). Whether card orders are bounded some other way, and whether online payment is on, are for the payments audit and Phase 7.
- Evidence: `docs/ORDER_CONFIRMATION_FLOW.md:58-59`; migration lines 60-67.
- How to reproduce or confirm: the two greps in the previous bullet.
- Impact: unknown until the payments packages are read; recorded so it is not lost.
- Confidence: suspected
- Suggested fix: none for this document beyond restating the premise; the question is for the payment packages.
- Live step implied: none.
- Fixed since the pinned commit: not applicable. The statement is unchanged at current `docs/ORDER_CONFIRMATION_FLOW.md:64`.

### F-DOC-12-S1-015 Code comment drift found while verifying the receipt-polling claims: `ordersRefresh.ts` still says the sync timeout is 5 s

- Severity: info
- Aspect: Truth of comments (belongs to the mobile orders package; recorded here because this document's lines 425-433 are what it contradicts)
- Where: `apps/mobile/src/features/orders/ordersRefresh.ts:26`
- Effective: yes in both trees
- What is wrong: the comment reads "`order-intake` stops waiting for the POS after SYNC_TIMEOUT_MS (5 s)". The constant is `11_000` (`supabase/functions/order-intake/index.ts:133`) and this document, at lines 391-433, records that the 5 s cut was reverted on 2026-08-28. The document is right; the comment is stale.
- Evidence: `ordersRefresh.ts:26` and `order-intake/index.ts:133`: `const SYNC_TIMEOUT_MS = 11_000;`.
- How to reproduce or confirm: the two greps.
- Impact: none beyond confusion.
- Confidence: confirmed
- Suggested fix: update the comment (a separate change; the audit does not edit code).
- Live step implied: none.
- Fixed since the pinned commit: no.
