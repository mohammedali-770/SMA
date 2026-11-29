## DELTA-01.md

- F-DBM-04-002: fixed. The cash path now refuses points an open card checkout holds (file:588-597, `place_order`; helper :170-198), and `insert_order_from_snapshot` settles the redemption before it writes the order (:942-1002). Suite CASE 2 and CASE 5 pass on the clone. The residual the file keeps by design (a charged order whose balance fell for another reason keeps the discount and gets a `loyalty_redemption_shortfalls` row, :1031-1038) is recorded for staff, not silent.
- F-DBM-18-001: fixed. The order now records the debited figure (`v_redeemed`, :994) and cancellation refunds from the ledger (:1155-1164). Suite CASE 8 passes.
- F-DBM-27-001: fixed. Same lines; a clamp to 0 no longer leaves the snapshot figure on the row, and the refund no longer reads `orders.loyalty_points_redeemed`. CASE 6, 8 and 9 pass.
- F-DBM-32-001: fixed. `begin_session_attempt` now sums `loyalty_points_reserved` for other sessions (:853), which counts a session while its attempt is live, stamped or authorized (:186-197). CASE 3 and CASE 4 pass.

## DELTA-02.md

- F-X02-001 (card checkout reuses the old session): fixed in the repository for the server half. Evidence: `supabase/migrations/20261020120000_checkout_session_input_match.sql:215` compares `input_fingerprint` before returning a session, `:126` adds the column, `:219-246` refuses or retires on mismatch; suite CASES 1-9 pass on a clone carrying this body and on the tip chain. The app half is `apps/mobile/src/features/checkout/checkoutSessionKey.ts` (not in this slice) and reaches customers only with a build. The effective body at tip is the `20261024120000` redefinition, which keeps the rule.
- F-DBM-04-S003 (retried Confirm returns the earlier session): fixed, same evidence.
- F-X03-001 (product deleted while a customer pays): fixed for hard deletes and `UPDATE OF id` on `products`, `product_variants` and `modifiers`, including cascades (`supabase/migrations/20261021120000_catalog_delete_open_checkout_guard.sql:259-269`; suite CASES 1-3, 8 pass, and all three triggers are enabled on the tip clone). Partly in one respect: the finding's second suggested fix, making `insert_order_from_snapshot` tolerate a vanished catalogue row after capture, was not made, so any other post-capture insert failure still leaves money without an order (see F-DBM-17-001, F-EFP-04-001, unchanged).
- F-DBM-11-005 (address pinned by an abandoned or expired checkout): not fixed. File 1 retires a replaced session to `expired`, not `cancelled`, on purpose (`:81-86`), so it adds rows of the kind that pool holds; file 2 bounds its own blocking to 24 hours and does not touch the address guard.
- F-DBM-04-S004 and F-DBM-04-009 (expiry writes lost to a later raise; expired sessions never swept for other customers): not fixed. File 1's retire UPDATE (`:243-245`) is followed in the same call by statements that can raise (the payment gate, pricing), and then the write is rolled back with the call; this is harmless because the call returns the error.
- F-DBM-04-003 (account erasure does not wait for an expired session that can still capture): not fixed. File 2 adds `checkout_session_may_still_capture`, which could serve that check, but the erasure path does not call it.

## DELTA-03.md

- F-X04-001 (Resend and Retry accepted on an order the branch already made or delivered): fixed. `request_customer_pos_resend` refuses `status <> 'received'` with reason `order_in_progress` (`supabase/migrations/20261022120000_pos_resend_refund_guards.sql:367-374`) and `requeue_lazywait_order` refuses with `order_in_progress` (`:452-456`); the pre-send gate also parks `ready`, `out_for_delivery` and `delivered` (`:288-300`). Suite passed, CASE 1 and 2. Residual: the receipt gives no message for the new reason (declared in the header).
- F-X03-002 (admin Retry sends a refunded order to the kitchen): fixed for Retry (`:446-451`), Resend (existing eligibility refusal) and the pre-send gate (`:271-286`); see F-DELTA-03-003 for the `failed` edge. The two claim functions still hand such an order to the worker, which the gate then parks, so the path is closed at the last check, not at the claim.
- F-X04-002 (POS-failure refund enrolled whatever the order's progress; delivered order keeps a pending refund): fixed for new rows. The guard trigger undoes the enrolment unless the status is received or cancelled (`:565-573`) and `claim_order_refund` takes only received or cancelled orders (`:514`, `:522`). A refund that already exists on a progressed order is left pending, not removed; the ledger says none existed at apply.
- F-X03-003 (a refunded order can be marked Delivered): fixed for `pending`, `processing` and `refunded` (`:576-583`, suite CASE 7); partly for `failed` (F-DELTA-03-002). The revenue figures in `admin_order_stats` that count a refunded order are not touched (not re-checked here).
- F-DBM-04-001 (erasure deletes the paid payment records of card orders): fixed. FK is now ON DELETE SET NULL (`supabase/migrations/20261023120000_payment_records_retention_and_limits.sql:177-182`), the detach statement runs before the session delete (`:291-295`, ordering asserted at `:510-513`), and a record that carries an order survives both erasure routes (suite A2, A3, A4 passed).
- F-DBM-04-003 (erasure does not wait for an expired session whose payment can still be captured): not fixed, as the header says. The new BEFORE DELETE trigger deletes every order-less record of a deleted session whatever its status or stored `provider_ref` (`:195-197`), so a captured payment whose finalize failed still loses its only database record when its session is expired and erased. No processor change is in this file.
- F-DBM-02-001 (order numbers wrap at six digits): fixed for the collision. `set_order_number` now pads with `greatest(6, length(v_seq))` (`:376`); worked values 1, 59, 999999, 1000000, 12345678 produce distinct strings (suite B1-B3 passed). The second and third parts of that finding (the `place_order` unique-violation handler returning an all-NULL row, and refused calls burning numbers) are not changed, as the header says.
- F-DBM-17-001 (item note over 140 characters refused only after capture): fixed. `trg_checkout_sessions_item_note_length` refuses it when the session is created (`:401`, trigger at `:412-415`); suite C2 shows `begin_checkout_session` raising `P0001 Item note is too long` with no session row left behind. The guard reads `snapshot->'items'[].note`, which is the key `compute_order_snapshot` writes (`'note', public.order_note_normalized(...)`).

## DELTA-04.md

- F-DBM-28-S006 and F-DBM-19-S004 (`place_order` replays the stored order for a reused key without comparing the request): fixed for every customer who goes through `place_customer_order` (compare at `20261024120000...:541-554`, stamp at `:622-626`, both under the per-customer lock at `:524`). Partly only: `place_order` itself is unchanged and still input-blind, which is acceptable because it is `service_role`-only (ACL read on the clone: `root` and `service_role`); orders placed before the file carry no fingerprint and are replayed as before (`:548`, by design); the paired suite proves the refusal for seven single-input changes and the points case.
- F-DBM-17-S013 (importer prefers the POS photo and stores any string): fixed (`20261124130000...:319-330` and `:343-344`, constraint `:164-171`).
- F-DBM-03-S011 (banner `image_url` and `action_value` take any text): fixed in code (`:173-188`). Residual: `action_value` for `category` is length-bound only, and the app ignores it (`bannerRoute.ts` returns null for any non-product action).
- F-DBM-04-S003 and F-DBM-20-S001 (card retry returns an earlier session for changed inputs): not changed by this file; the fix is 20261020. This file moves the same expression into `checkout_input_fingerprint` and proves it equal (`:698-736`; the clone reproduces equal values).
- F-DBM-04-S004, F-DBM-04-009, F-DBM-17-008 and F-DBM-17-S012 (a status write before a `RAISE` is rolled back): not fixed, and the new same-input refusal at `:335-340` follows the same pattern, so the sweep at `:274-276` is rolled back whenever it fires (the paired suite says so at CASE 7). No new harm beyond the stale `pending_payment` row the earlier findings already describe.
- F-DBM-35-003 (PG-27 backstop refuses the replay of an online order): not fixed; `:611-617` is unchanged. F-DBM-35-005 and F-DBM-33-001 (split-line quantity bypass): not fixed; `:510-520` carries the per-line test, and the effective definition now lives in this file.
- F-DBM-02-S001, F-DBM-02-003 and F-DBM-19-S007 (importer deactivates the whole menu on an empty cache): not fixed; `20261124130000...:454-471` is unchanged. F-DBM-17-003, F-DBM-17-004, F-DBM-17-005, F-DBM-17-S008, F-DBM-17-S009 and F-DBM-17-S010 (importer price-id, hand-authored variant, duplicate item and cast issues): not fixed; `:333-334`, `:394`, `:405` and `:457-464` are byte-identical to 20260826080000 apart from the two image edits (`diff` of the two function bodies shows only those two hunks).

## DELTA-05.md

- F-DBT-02-005 (`advisor_fixes_test` CASE 5 does not assert a single overload): not fixed. The delta changed only the pinned hash (`advisor_fixes_test.sql:231-232`); the select by name at `:228-230` is unchanged. Restated as part of F-DELTA-05-006.
- F-DBT-05-002 (guard CASE 13 "no second refund" check cannot fail through the cancelled guard): not fixed. The block is unchanged, now at `cancelled_orders_guard_test.sql:654-666`.
- F-DBT-05-004 (follow-ups CASE 5 cannot fail through cancelled-specific code) and F-DBT-05-005 (guard CASE 6 sorts the second batch itself): not fixed, unchanged at `cancelled_order_followups_test.sql:275-326` and `cancelled_orders_guard_test.sql:347-376`.
- F-DBT-05-001 (no suite for a never-claimed cancelled order reaching the deadline sweep): not touched.
- F-DBM-35-S004 (the guard suite cannot pass at its own place in the chain): worsened, by reading. The delta moves the pin in CASE 14 (`:678-679`) to the tip hash and rewrites CASE 2 and CASE 7 to require `20261022120000` behaviour, so three more cases fail on a chain that stops at `20261012120000`. Not executed: I did not build the intermediate chain.
- F-DBT-18 note (money-path hash pins are the only guard that kills a `place_order` item-note mutant): the pins were moved to the new hash in all six suites; they still guard.
- F-DBM-03-S011 (no CHECK on banner image or action value) and the product-image half of F-X10-002: the new `catalog_image_url_checks_test.sql` is the paired suite for the repository fix; it passes. It does not pin all of the properties (F-DELTA-05-003). Whether the migration is applied live is unknown.
- F-X02-001 and F-D1-001 / F-D1-003 (card session and cash retry input drift): the two input-match suites exercise the repository fix and kill thirteen of fourteen fingerprint mutants and every lookup mutant tried; one gap is F-DELTA-05-002. Live application state is unknown.

## DELTA-06.md

- F-DBT-16-001 (order_cancellation_integrity CASE 7 compares with `<>` so a missing ledger row passes): not fixed. The delta added a redeem ledger row to the CASE 7 fixture (:295-299) but left `if v_earn_row <> -2 or v_refund_row <> 40 then` at :319 and `if v_reason not like '%shortfall=8%' then` at :322 as they were; the cited lines moved from 294-309 to about 304-326.
- F-DBT-16-006 (fixture comment says place_order writes an `earn` row, it writes `earn_pending`): not fixed. The comment at :65-74 is unchanged. The new comment at :80-84 about the `redeem` row is accurate: loyalty CASE 9 drives place_customer_order and finds the redeem ledger rows.
- F-DBT-16-007 and F-DBT-20-002 (CASE 8 and `<>` compares in payment_refund_visibility): not touched; the delta changed only the pin at payment_refund_visibility_test.sql:757.
- F-DBM-38 second-read note on the refund_retry_backoff re-apply (its text says the suite's place_order pin "was updated in the current tree (refund_retry_backoff_test.sql:460)"): confirmed; line 460 now holds the new hash prefix 7078c7ddc36e, and the three pinned suites hold the same value as the template's live `place_order` definition.
- F-DBT-18 (place_order mutant killed only by hash pins): unchanged in kind. The pins in the four modified files now track the new function; none of them was weakened (each still uses `is distinct from` or an equality that cannot pass on NULL).
- F-DBM-04-001, F-DBM-02-001, F-DBM-17-001 (payment records deleted by erasure, order numbers truncating, over-long item notes refused after capture): the retention suite reproduces each on the pre-migration chain and passes on the tip chain, so the migration fixes them on the chain. This slice does not contain the migration; whether Production has it is recorded in docs/MIGRATIONS.md (ledger row 126, "APPLIED") and I did not verify it live.
- F-DBM-04-002, F-DBM-18-001, F-DBM-27-001, F-DBM-32-001 (loyalty reserved points, free discount, minted points on cancel, expiring hold): the loyalty suite reproduces them on the pre-migration chain (cases 2, 5, 6, 8, 9 fail on behaviour) and passes on the tip chain. Same remark about Production (ledger row 125).
- F-X04-001, F-X03-002, F-X04-002 (Resend, Retry and refund after the branch fulfilled the order): the POS suite fails every guard case on the pre-migration chain and passes on the tip chain. Same remark (ledger row 128).

## DELTA-07.md

| Earlier id                                                                              | Effect                     | Evidence                                                                                                                                                                                                                                                                                                                                                                                 |
| --------------------------------------------------------------------------------------- | -------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| F-EFA-03-S001 (self-service deletion accepts every role)                                | fixed                      | `accountDeletion.ts:191-225` allow-list predicate and fail-closed guard; `account-delete-request/index.ts:91-94` gates before send_otp, submit, password check and enqueue; `account-delete-process/index.ts:118-127` holds a staff row in manual_review before blockers and anonymisation. Four mutants of those two handlers were each caught by `accountDeletionStaffWiring.test.ts`. |
| F-EFL-02-S005 (a connection that never opened is sent to manual confirmation)           | fixed                      | `lazywait.ts:343-351` returns `safe_retry` for `neverConnected`; classifier `:1210-1242`, transport `:1325-1331`. Nine extra error shapes probed (TLS handshake eof, proxy tunnel failure, a URL containing "timeout" or "cancel"): each returned a proven kind or null, never a wrong proof. Six mutants killed by `lazywaitConnectFailure.test.ts`.                                    |
| F-EFL-03-S001 (wiring test pins guard before reaper)                                    | fixed                      | `lazywaitBaseUrlWiring.test.ts:87-94` now asserts reaper before guard before the first POS call.                                                                                                                                                                                                                                                                                         |
| F-EFL-01-S004 and F-EFL-02-S001 (customer note can pass for the system marker)          | partly fixed               | `lazywait.ts:593-597` and `:705`, `:984` label the note. A note `x` + newline + the comp marker still gives the payload `ملاحظة العميل / CUSTOMER NOTE: x\n*** COMPLIMENTARY / ضيافة ***`, the marker on its own line with no label (probe run on a bundled copy). The checkout field is multiline (`CheckoutScreen.tsx:1278`). Whether the printer breaks the line is unknown.          |
| F-EFN-01-S006 (test omits pub.reply_to)                                                 | fixed                      | `emailTestConfigWiring.test.ts:86` and `:94` pin `replyTo: target.replyTo` and forbid `pub.reply_to`.                                                                                                                                                                                                                                                                                    |
| F-EFP-04-001, F-EFP-04-S002, F-EFP-03-S001, F-EFP-08-S002 (transient error is terminal) | fixed                      | `moyasarVerify.ts:440` and `:522` fail only on `isDeliberateRefusal` (`moyasar.ts:1042-1044`, SQLSTATE P0001, the default of a plain RAISE in both confirming functions); other errors answer `pending` and the webhook returns 503 (`payment-webhook/index.ts:325`). Mutant making every error terminal killed.                                                                         |
| F-EFP-02-S003 (olderInvoiceVerdict test covers two of four reasons)                     | fixed                      | `moyasarDuplicatePayment.test.ts:643-654` iterates all four retryable reasons.                                                                                                                                                                                                                                                                                                           |
| F-EFP-05-001, F-EFP-05-S001, F-EFP-07-S001 (test-checkout switch admits everyone)       | fixed                      | `moyasarVerify.ts:366-367` reads the attempt's owner from the database and asks `allowTestModeCheckout(owner)`, which needs the owner on the id list (`paymentTestCheckout.ts`). Mutant replacing the owner with a constant killed.                                                                                                                                                      |
| F-EFP-05-S005 (TEST attempt still confirms after go-live if the switch is left on)      | partly                     | The allow-list narrows who, but `moyasarVerify.ts:364` still says "It must be unset before card payments go live", online payment is now live, and no test pins the post-go-live state. Whether the secret is unset in production is unknown.                                                                                                                                            |
| F-EFP-07-001, F-EFP-07-S002 (second invoice orphaned)                                   | fixed in this slice's half | `moyasarVerify.ts:764-797` finds the attempt through the invoice's own metadata; new weakness recorded as F-DELTA-07-001 and F-DELTA-07-003. `paymentFakes.ts:899-910` models the cancel call.                                                                                                                                                                                           |
| F-EFP-07-002 (adoption of a closed attempt not verified)                                | not touched                | The lookup does not filter on attempt status (`moyasarVerify.ts:783-797`); confirmation then depends on the RPC. Not executed.                                                                                                                                                                                                                                                           |
| F-EFL-04-003 (stale "five gate answers" header)                                         | not fixed                  | `lazywaitCancelledGate.test.ts:16` still reads "The worker acts on five gate answers"; the new case adds two more answers below it.                                                                                                                                                                                                                                                      |
| F-EFL-04-S008 (two vacuous assertions in orderIntakeSyncWiring)                         | not fixed                  | Lines far from the hunk at `orderIntakeSyncWiring.test.ts:88-95` are unchanged.                                                                                                                                                                                                                                                                                                          |

## DELTA-08.md

- F-EFP-05-001 (test-checkout switch admits every customer): fixed. `paymentTestCheckout.ts:51-60` requires the exact switch string and a listed UUID; callers take the owner from the row (`payment-initiate/index.ts:448-454`, `moyasarVerify.ts:290-299`); the list is consulted again at confirmation (`moyasarVerify.ts:367`); the POS payment line is labelled TEST for a test-mode record (`posPaidFlag.ts:158-161`). A mutant that skips the list check fails 8 tests.
- F-EFP-07-001 (two concurrent initiates orphan an invoice): fixed as far as this slice shows. `paymentInitiateSingleInvoice.test.ts:121-164, 220-302` holds the first invoice POST in transit and shows one stored invoice, the loser's invoice cancelled, a paid order from the shared page, and the webhook adopting a sibling invoice. The fix itself is in `payment-initiate/index.ts`, outside this slice, and was exercised only through these tests.
- F-X09-001 (webhook answers 200 where Moyasar will not retry): partly fixed. Provider disabled, no webhook secret and no secret key now answer 503 with one log row (`paymentWebhookDeferral.test.ts:64-193`; `payment-webhook/index.ts:59,181,301`); an unknown payment stays 200 by design. The first half of the finding, that no job reconciles captured payments against Moyasar, is not touched here.
- F-D2-001 (card-paid order sent to the POS as unpaid when the lookup fails): fixed. `posPaidFlag.ts:75-80` and `lazywait-sync/index.ts:293-318` defer the send and release the claim; the new tests at `posPaidFlag.test.ts:44-59` fail when the `payment_status` condition is dropped.
- F-X12-003 (push-dispatch admin gate removable with every test green): fixed. `pushAdminGateBehaviour.test.ts` calls the real handler as no-one, a customer and an AAL1 administrator for three actions; a mutant replacing the gate condition with `false` fails 12 tests.
- F-X08-002, F-X08-003, F-X08-004 (stale POS messages, broadcast to accounts being deleted, pickup "delivered" copy): fixed in `push-dispatch` and pinned by `pushStaleAudienceCopy.test.ts`; mutants on the age guard and on the audience filter are killed. F-X08-002's second half (the drain counted every 200) is pinned at `:399-417` against `lazywait-sync/index.ts:906-908`.
- F-EFN-03-012 and F-X10-003 (header injection through From name, `from_email`, `reply_to`): fixed. `smtpTarget.ts:123-128, 154`; `email-test-config/index.ts:93` now passes `target.replyTo`. Measured: the class `[\p{Cc}\p{Zl}\p{Zp}]` with the `u` flag matches exactly 67 code points over the whole range, as the header says. Related: F-EFN-01-S006 is fixed by the same change.
- F-X05-001 (staff account can delete itself): fixed in the processor half, `account-delete-process/index.ts:110-127`. The request-side refusal is in another file and was not read here.
- F-EFP-05-S007 (a Deno-side test pins the exact text of a mobile screen): not fixed. `paymentVerifyTerminal.test.ts:271-274` now also hard-codes the indentation of the resume block (`'await runOnlinePayment(rec.sessionId);\n        return;\n      }'`), so a reformat fails it.
- F-EFP-05-002 (the removed-call guard cannot see the client method): not touched; `paymentSyncDisclosure.test.ts:111-115` is unchanged.

## DELTA-09.md

Fixed or partly fixed by this delta (evidence at the current tree):

- F-EFA-03-S001: fixed. `account-delete-request/index.ts:84-94` reads the caller's role by the JWT user id and refuses staff (403) or a failed read (500) before `send_otp` and `submit`; `_shared/accountDeletion.ts:191-225`; the processor holds a staff row (`account-delete-process/index.ts:121`). Mutant killed. A database-level last-administrator guard was not checked.
- F-EFN-01-S006: fixed. `email-test-config/index.ts:93` now sends `target.replyTo`, the validated value, not `pub.reply_to`.
- F-EFN-02-S001 (and F-EFN-03-012): fixed for CR, LF and the other control characters. `smtpTarget.ts:120-126`, `:154`; the class refuses CR, LF, U+2028, U+2029, U+0085 and U+0000 (evaluated in node). New side effect: F-DELTA-09-002.
- F-EFP-06-S001, F-EFL-04-S007: fixed. `lazywait-sync/index.ts:282-317` defers a card-paid order whose payment lookup errored; `lazywaitPaidLookupDeferral.test.ts` drives the real handler (passes; mutant killed). Outcome checked on a clone: the order is back to `pending`, due about 30 seconds later, attempt count unchanged, marker null, deadline window unchanged (10 minutes), no notification row, and it is claimable again once due.
- F-EFL-03-S001: fixed. The reaper (`lazywait-sync/index.ts:127-143`) now runs before the disabled exit (`:165`) and the base-URL guard (`:182`); `lazywaitBaseUrlWiring.test.ts` inverted.
- F-EFL-02-S001: partly. The customer's note is now prefixed `ملاحظة العميل / CUSTOMER NOTE` (`_shared/lazywait.ts:593-597`, `:705`, `:984`); a customer can still type the system's words, but the line now says who wrote it.
- F-EFP-05-001, F-EFP-05-S001, F-EFP-07-S001: fixed. `_shared/paymentTestCheckout.ts:51-59` requires the switch and a listed customer UUID; `payment-initiate/index.ts:437-454, 515-519, 599-603` and `moyasarVerify.ts:367` read the owner of the order or session from the database. The test payment is labelled `TEST - ` on the ticket (`posPaidFlag.ts:137, 158-161`). F-GOV-03-S008: partly (still no code tie to the online-payment switch).
- F-EFP-07-001, F-EFP-07-S002: fixed in the handler, with a residue. `payment-initiate/index.ts:203-220` stores only onto an attempt with no invoice, `:240-266` answers the stored one and cancels this call's own; a cancel that fails is logged and the sibling payment is bound by the webhook (`payment-webhook/index.ts:242-265`). Killed by mutants.
- F-EFP-07-002: partly mitigated. The create answer still closes the attempt on any non-2xx (`payment-initiate/index.ts:352-361`), but a later payment on the orphan invoice now binds to its attempt through the invoice metadata (`moyasarVerify.ts:758-798`, `findAttemptForSiblingInvoice`).
- F-EFP-04-001, F-EFP-04-S002, F-EFP-03-S001: fixed. `moyasarVerify.ts:440-441, 522-523` answer `pending` unless the RPC raised on purpose (SQLSTATE P0001; both RPCs raise only that code); `payment-webhook/index.ts:325-327` answers 503 for the four retryable reasons.
- F-EFP-02-S003: fixed in code (`moyasar.ts:1051-1056, 1203` treat all four reasons as `pending`); the test coverage of all four was not checked.
- F-EFP-08-S001: fixed. `payment-webhook/index.ts:59, 181, 300-302, 100-122`.
- F-EFP-08-001, F-EFP-08-S003: partly. The attempt lookups still discard their error (`:230-239`), but when the invoice id is present the sibling path (`:251-253`) returns 503 if its own read fails; an event with no invoice id is still acknowledged as unknown.

Not fixed (the changed file still matches the earlier finding):

- `account-delete-request`: F-EFA-03-001, F-EFA-03-S003, F-DBM-03-S004 (`verifyDeletionOtp`, `:31-49`, unchanged); F-MAU-01-007.
- `email-test-config`: F-EFN-02-S005 (`:98-100`, a throwing `close()` reports a sent mail as failed), F-EFN-02-S007 (`:76-77`), F-WAD-03-014, F-EFA-02-S007.
- `lazywait-sync`: F-EFL-05-001 and F-EFL-05-S001 (`:270-281` discard the branch and item read errors, `:447-455` block), F-EFL-05-002 (`:447-455` no customer message), F-EFL-05-004 and F-EFL-04-005 (`:616-622`), F-EFL-05-007 (`:363-392`), F-EFL-05-010 (`:559-570`), F-EFL-03-001 (the test's regex is unchanged and the handler has more `return json(... reason` lines than before), F-EFL-01-001, F-EFL-01-S001. F-EFL-05-003 and F-DBM-05-001: **worsened**, see F-DELTA-09-001.
- `payment-initiate`: F-EFP-07-006 (`:89, 581`), F-EFP-07-S005 (`:50-51`), F-EFP-07-S006 (`:546-553, 628-636`), F-EFP-07-005 and F-EFP-07-S008 (`:80-96`), F-EFP-04-003 and F-EFP-04-S003 (`findInvoiceByReference` unchanged, `moyasarVerify.ts:691`).
- `payment-webhook`: F-EFP-08-004, F-EFP-08-S004 and F-EFP-08-S008 (`:43, 46, 183-188`; the new arm adds a row source, F-DELTA-09-003), F-EFP-08-005, F-EFP-08-S005, F-EFP-03-002 (`:287-290`).
- `push-dispatch`: F-EFN-03-006 (`:112-115`), F-EFN-03-S004 (`:483`), F-EFN-03-010 (`:402, 633`), F-EFN-03-005, F-EFN-03-S002 and F-EFN-03-S007 (`:564-577` unbounded strings, unpaginated read, no idempotency), F-EFN-03-004, F-EFN-03-S006 and F-EFN-01-S008 (comments at `:423-426`), F-EFN-01-006 (cancelled check at `:702-708`, not repeated at the pre-send step `:743`), F-EFN-03-003, F-EFN-03-007, F-EFN-03-011, F-EFN-03-S008 and F-EFN-03-S003 (service-role read before the caller check, `:378-389`).

Not assessed from these files (documents or other slices): F-DOC-05-003, F-DOC-09-002, F-DOC-09-005, F-DOC-09-006, F-DOC-09-010, F-DLG-01-006, F-DLG-01-008, F-DLG-09-003, F-DOC-02-002, F-DRF-03-002, F-DRF-03-003, F-DOC-18-001, F-GOV-03-007, F-GOV-03-011, F-DOC-03-001.

Notes on the delta itself that are not findings: `push-dispatch/index.ts:593` tests `!d.customer_id`, which cannot be true (`push_devices.customer_id` is `NOT NULL` on the chain), so the clause is dead but harmless; the admin console's "devices with promotions on" count comes from `customer_push_device_counts()` and can read higher than the new audience, which `docs/OWNER_ACTIONS.md` §64 states, and the audience change itself is recorded there as approved by the owner.

## DELTA-10.md

- F-MLB-05-001, F-MLB-05-S002, F-MLB-06-S001 (sign-out ignores a failed logout): fixed on native. `apps/mobile/src/services/api.ts:98-101` throws on the SDK error before `AuthProvider.signOut` clears state (`store/AuthProvider.tsx:149-157`), and both screens catch. Partly on web, because the message is a no-op there (F-DELTA-10-001).
- F-MUI-01-001 (a payment-return link writes any session id into the device-wide slot): fixed. `app/payment/return.tsx:71-72` saves a link's id only when no session is pending or it is the pending one.
- F-MCO-02-001, F-MCO-02-S001 (a session the customer cannot see is resumed for ever, blocking every order): fixed. `features/checkout/pendingSession.ts:251-263` clears the pointer on the exact server sentence, which exists at `supabase/functions/payment-verify/index.ts:108` and is pinned by `pendingSessionPointerWiring.test.ts:19-22`.
- F-MCO-01-S001 (a pending card checkout is device-wide and locks the next account out): partly. The lockout ends because the next account's verify returns not-found and the pointer is dropped; the pointer still survives sign-out.
- F-MCO-01-S002 (resuming an open card checkout ignores changed order details): fixed on the Place Order path (`CheckoutScreen.tsx:853-863` total check, `:842-850` abandon on a changed key), not on the screen-entry path (`CheckoutScreen.tsx:329`, unchanged); that remainder is recorded in the sibling slice as F-DELTA-08-001.
- F-MUI-01-002 (a return link with any `order` id empties the cart): not fixed (`return.tsx:58-59` unchanged).
- F-MCA-02-001 (a banner tap can push the product screen twice): not fixed; the new `onTap` still pushes once per press with no guard. The banner route itself is now allow-listed (F-X10-002 from the cross-cutting audit).
- F-MAU-02-005 (comments say device writes use the RLS-scoped client; they use a SECURITY DEFINER RPC): not fixed; the header at `pushRegistration.ts:11-13` is unchanged.
- F-MAU-03-008 (the consent and sign-in claim hooks have no behavioural test): not fixed, and the new language effect inherits the gap (F-DELTA-10-004).

## DELTA-11.md

- F-X11-001 (account deletions held in manual review have no exit): fixed in this slice. `AccountDeletionReviewPanel.tsx:85-119` calls the existing RPC through `accountDeletionReview.resolve`; mounted behind `canTriage` at `AdminDashboard.tsx:360`; Retry hidden where the RPC would refuse (`canRetry` mirrors `user_id` and `identity_verified_at`, the same guard as the RPC); no policy or grant was added (no changed migration touches the table). Residual: the list is limited to 200 rows with no notice.
- F-X11-006 (non-admin browsers call an admin-only verification RPC every minute): fixed for the verification card, `LiveOrdersPanel.tsx:157-161` passes `canRead`; the card does not request or poll without it (`LiveOrdersPanel.test.tsx` role cases pass). The payments-attention card was already admin-only.
- F-X09-004 and F-WAD-03-005 (stale integration form overwrites newer values): fixed. `IntegrationCard.tsx:166`, `:213-216` send `expectedUpdatedAt`, `:222-230` resync on `IntegrationConflictError`; the LIVE-mode prompt compares with `base` (`:182`). The check is compare-then-write in `src/lib/api.ts:508`, so a millisecond window remains, as its comment states.
- F-WAD-03-002 (enable switches change live systems with no prompt): partly fixed. Lazywait, push, the WhatsApp integration and customer login now ask (`IntegrationCard.tsx:194-203`); Payment, Email and SMS do not (F-DELTA-11-001).
- F-WAD-03-006 (stale copy in the Lazywait panels): partly fixed. Item 1, the mapping footer, is replaced and each claim in the new text is true (`_shared/lazywait.ts:774` price_id, `:782` add-ons, `:989` delivery address, unmapped add-ons in details). Items 2 and 3 are unchanged (`LazywaitCatalogMapping.tsx:257` "Pickup sync readiness", `:230-232` "typed confirmation"), and the header claim is now contradicted (F-DELTA-11-005).
- F-WAD-01-003 (typing a fee or coordinate drops digits): fixed (`BranchEditModal.tsx:36-41`, `:69-74`; tests at `BranchEditModal.test.tsx:96-129` pass).
- F-WAD-01-002 (editor saves every field from a snapshot): fixed for the branch row (`changedPatch`, `:112-133`; tests `:151-169`). Partly: working hours are still written whole whenever they loaded (`:150`), so a concurrent hours edit is still overwritten.
- F-WAD-01-011 (ETA cannot be cleared, edits before hours load lost, half-cleared pin saved): partly fixed. The half-cleared pin is now refused (`:100`). The ETA is still skipped when blank (`:128`, `etaMin.trim() !== ''`), and the hours editor is unchanged.
- F-WAV-02-001 (clearing a branch ETA never reaches the database): not fixed, same line `BranchEditModal.tsx:128`.
- F-WAD-01-001 (Save does not wait for the branch write): not fixed. `updateBranchSettings` is still `(id, updates) => void` (`AppContext.tsx:1178`); the modal now says so in a comment (`BranchEditModal.tsx:145-149`) and that comment is accurate.
- F-WAD-01-004 (the hours data-loss test cannot fail): not touched; `BranchEditModal.test.tsx:64-74` is unchanged and still ends in `waitFor(() => expect(...).not.toHaveBeenCalled())`.
- F-WAV-02-003 (Close Branch, Delivery, Pickup go live on one click): fixed; `BranchPoliciesPanel.test.tsx:181-263` pins the prompts, and the production call is `BranchCard.tsx:83` (outside this slice).
- F-WAD-02-002 (delivery-zone Save and Clear are live at once): fixed for the prompt (`DeliveryZoneModal.tsx:264`, `:282`); the "no sanity bound" half is untouched. F-WAD-02-005 (no test): partly fixed, the confirmation wiring is tested (7 tests), drawing and provider paths are not. F-WAD-02-003 (Clear wipes the drawing before the server call, no restore on failure): partly; a declined prompt now leaves the map alone (`:282-283`), a failed call still does not restore it. F-WAD-02-004 and F-WAD-02-006 (Mapbox re-save, Google marker name as HTML at `:79`): not touched.
- F-WLB-03-001 and F-WAD-02-007 (cap on a fixed code in the Bounds editor): fixed for the cap (`CouponsPanel.tsx:676-678`, type passed at `:692`, dropped in `couponsApi.ts:389`). The other half of F-WAD-02-007 (the editor skips `validateDraft`) is not touched.
- F-WAD-04-001 (loyalty adjustments commit on one click): partly fixed. Confirmation and a 1,000-point ceiling in the console (`LoyaltyLedgerSection.tsx:137-144`); still no reason passed (`adjustPoints(customer.id, delta)` at `:149`) and the RPC has no ceiling. See F-DELTA-11-002.
- F-WLB-04-003 (a saved rate of 0 is shown as 0.1): not fixed (`LoyaltyLedgerSection.tsx:61`), and now also appears in the adjustment prompt.
- F-WAD-04-002 (legal editor saves on one click, accepts blank text, can switch a policy off): fixed for the prompts and for blank text, with the test gap in F-DELTA-11-004 and the overstated sentence in F-DELTA-11-003. F-WAD-04-011 (whole draft written, no version check): not fixed (`LegalDocumentsPanel.tsx:111-117`).
- F-WAD-04-004 and F-WAV-03-001 (status select commits terminal moves on one change event): fixed. `LiveOrdersPanel.tsx:112-117`; the wording claims (forward-only, push sent, Delivered final) match `admin_set_order_status` on the template. F-WAV-03-002 (cancel prompt did not state the refund): fixed in `confirmCopy.ts:29-50`, outside this slice, and exercised by the receipt flow here.
- F-WLB-04-001 (Retry offered on orders the server refuses): partly. The offer is unchanged (client mirror still cannot see refund or order state); the refusal is now shown verbatim and pinned (`LazywaitPanel.test.tsx:117-132`).

## DELTA-12.md

Ids are from `results/findings/`. "Fixed" means the defect the finding describes is gone at the tip; evidence is in the current tree.

- F-WAD-05-001 (replacing an image can delete a photo another product uses): fixed. Panel half at `MenuManagementPanel.tsx:177-195` (delete only after `updateProduct` resolves true); the reference check is `src/lib/api.ts:1350-1366`. Tests: `MenuManagementPanel.image.test.tsx:70-119`.
- F-WAD-05-002 (importing a sheet twice duplicates every product): fixed. `MenuManagementPanel.tsx:310`, `:379` pass `products`; `src/utils/calculations.ts:358-359` and `:465-469`. Test: `MenuManagementPanel.test.tsx:240-250`.
- F-WAD-05-004 (delete confirmations did not say what the delete does): fixed. `MenuManagementPanel.tsx:564`, `:634` call the two confirm builders; the cascade claims match the chain catalog (variants and availability cascade, `category_id` restrict).
- F-WAD-05-006 (dialog closes and clears before the write outcome is known): partly. The boolean from `updateProduct` now decides the image cleanup, but the dialog still closes and resets at `:197-211` whatever the outcome.
- F-WAD-05-012 (menu panel tests leave paths unexercised): partly. Image-cleanup and duplicate-row cases are added; the confirm text is still not asserted.
- F-WAD-07-007 (deleted product's sales collapse to one "null" row, unknown category labelled "Sides & Burgers"): fixed. `ReportsPanel.tsx:138` calls `buildProductSales` (`src/lib/reports.ts:153-184`, `UNKNOWN_CATEGORY_LABEL`).
- F-WAD-07-011 (broadcast confirm quoted a count read once at mount, allowed send with "?"): fixed. `PushToolsPanel.tsx:62-81`, `:91-93`, `:196-215`; tests `PushToolsPanel.test.tsx:62-143`. See F-DELTA-12-004 for the remaining definition gap.
- F-WAD-07-012 (a broadcast whose response is lost can be sent twice): partly. A send with status ok now clears the form (`PushToolsPanel.tsx:96-101`); a thrown error or a non-ok status keeps the text (`:102`) and the server still has no idempotency, so a lost response followed by a second click can still send twice. The test at `PushToolsPanel.test.tsx:162-180` pins the kept-text behaviour.
- F-WAD-07-013 (message fields stay editable while the confirmation shows, and it does not show the text): not fixed. The four `Field`s are `disabled={disabled}` only (`PushToolsPanel.tsx:161`, `:167`, `:174`, `:180`).
- F-WAD-07-014 (pinned push tests do not exercise the broadcast): fixed. Seven cases at `PushToolsPanel.test.tsx:62-180`.
- F-WAD-08-001 (loyalty rate and expiry-date inputs turn a blank into 0 or 1 and persist it): not fixed. Same expressions at `SettingsPanel.tsx:578`, `:589`, `:601`, `:718`, `:730`, `:741`.
- F-WAD-08-003 (Brand tab showed eight fields that saved nothing): fixed. `SettingsPanel.tsx:222-242` and the test file. The "saved automatically" line (`:321-323`) is still unconditional.
- F-WAD-08-005 (loyalty switches take effect with no confirmation): partly. See F-DELTA-12-001.
- F-WAD-08-010 (stale comments and copy in SettingsPanel): partly. The VAT comment is still at `:289-301`; see F-DELTA-12-003.
- F-WAD-08-012 (brand colour text boxes persist partial values): not fixed. `SettingsPanel.tsx:254`, `:261`, `:274`, `:281`.
- F-WAD-09-001 (first tile says "Today's Gross Sales" but is all-time delivered revenue): fixed. `adminLocales.ts:9` and the Arabic line; `StatsPanel.test.tsx:363-376`.
- F-WAD-09-002 (average ticket and branch sales count cancelled and unpaid orders without saying so): fixed for the labels (`StatsPanel.tsx:150`; `statsCopy.ts:26`). The figures still span every status, as the labels now say.
- F-WAD-09-003 and F-WAD-09-004 (branch-delete prompt names two cascades and a button by the wrong name): fixed. `branchDeletion.ts:18-39`; `BRANCH_CLOSE_LABEL` at `src/lib/branchDeletion.ts:50-53`.
- F-WAD-09-005 (branch delete leaves vault secrets behind): not fixed, now disclosed in the prompt (`branchDeletion.ts:36`).
- F-WAD-01-005 (branch delete confirmation names two things deleted): partly. The prompt now lists the cascade; the orphaned vault secrets remain, and the prompt says so.
- F-WAV-01-001 and F-WAV-01-002 (Escape writes; Enter commits twice): fixed. `NumericCommitField.tsx:50-54`, `:66-85`, `:105-114`; tests at `NumericCommitField.test.tsx:94-123`.
- F-WAV-01-003 (a server change while focused is never shown): not fixed. The re-sync effect is still gated on `focused.current` (`NumericCommitField.tsx:57-63`, gate at `:59`).
- F-WAV-02-003 (Close Branch, Delivery and Pickup on one click): fixed for the turning-off direction. `BranchCard.tsx:76-87`, `:190-214`, `:296-302`.
- F-WAV-03-002 (cancel confirmation did not state the card refund or the notification): fixed. `OrderReceiptModal.tsx:93` and `confirmCopy.ts` `cancelOrderConfirmMessage`; the refund claim matches `set_order_refund_enrollment`.
- F-WAV-03-001 and F-WAD-04-004 (status select commits on change with no confirmation): fixed outside this slice, in `LiveOrdersPanel.tsx:116` (`window.confirm(orderStatusChangeConfirmMessage(...))`). The modal's select still reports upward at once.
- F-WAV-03-006 (summary did not show the stranded-order cause of "failing"): fixed. `IntegritySummary.tsx:49-70`; test file `IntegritySummary.test.tsx`.
- F-WAV-03-009 (large parts of these views are English only): worsened by one line. The new stranded-orders text is English only (`IntegritySummary.tsx:63-70`).
- F-WAV-04-001 (verification card hides on any failed read): not fixed for administrators. `OrdersRequiringVerificationCard.tsx:51` still sets `data` to null on error and `:75` returns null when the total is zero. For an accountant the card now states the queue is admin-only instead of polling a refused RPC (the F-X11-006 case).
- F-WAV-05-001 (branch sales and average ticket count cancelled and unpaid orders): partly. Labels corrected as above; the basis is unchanged.
- F-WAV-01-008 (accessibility): not fixed; the two files in this slice changed only text-colour tokens, which exist and are covered by the contrast tests.

## DELTA-13.md

- F-WAV-05-001 (branch sales and Avg ticket count cancelled and unpaid orders): partly fixed. The card now carries a caption saying so (`BranchSalesSection.tsx:141-143`, `statsCopy.ts:26`, `:57`), pinned by `StatsPanel.test.tsx:385-391`. The computation is unchanged (`admin_order_stats` still sums every status; the comment at `BranchSalesSection.tsx:141-142` says so), which is the relabel the finding offered as one fix.
- F-WAD-09-002 (tiles do not reconcile): partly fixed, same evidence; the figures still do not reconcile, they are now labelled.
- F-WAV-05-005 (constant "Realtime Sync" pill): not fixed; `BranchSalesSection.tsx:145` is unchanged.
- F-X14-001 (shell English-only): partly fixed within this slice. The strings exist in both languages (`opsStrings.ts:36-54`, `:281-297`) and a follower supplies the language (`useOpsLang.ts:112-137`, used at `App.tsx:42`). The wiring itself belongs to the `App.tsx` slice. The follower brings F-DELTA-13-001.
- F-X14-002 (Sign out unnamed): the string keys it needed are present; the button change is in `App.tsx` (other slice).
- F-X14-004 (status inks below AA): partly fixed for this file: `ItemTile.tsx:141` now uses `text-sky-ink`. Compiled with the project's Tailwind: `text-sky-ink` is emitted after `text-con-text`, so it wins over the default tone class.
- F-WOP-02-011 (item tile dead singular branch, chevron, image flag): not fixed; only the colour class changed. Lines `:140-144` still carry the dead ternary and the literal `›`.
- F-WLB-03 (comment on the callers of `applyDocumentLang`): not touched (the follower deliberately does not call it).

## DELTA-14.md

- F-X14-001 (shell English-only): fixed. `src/App.tsx:30-50` `useShellLang` follows `adminLang` for administrators and the ops language otherwise (including a toggle made in the ops console, through `useOpsLangFollower`); role ids map through `ROLE_KEYS` (`:52-58`, used at `:85-89`); `AppearanceToggle.tsx:9-25` takes `lang`. Pinned by `App.test.tsx:193-286`.
- F-X14-002 (Sign out unnamed under 640 px, small target): fixed. `src/App.tsx:104-111` `aria-label`, `title`, `min-h-11 min-w-11`; `App.test.tsx:277-286`. The test checks the class string, not a measured size.
- F-X14-004 (status text below AA): fixed. `index.css:73-82`, `Text.tsx:38-41`, `Field.tsx:70,119`, `App.tsx:143-148`, and no bare hue on any text element at tip (scan above). The dark ink values were recomputed; `theme-dark.css` is outside this slice.
- F-TA3-001 and F-WCO-03-002 (failed sign-out looks successful): fixed on the console. `api.ts:371-374` throws; `AppContext.tsx:792-807` alerts and returns before `resetToGuest`. Residual, not a finding: while offline a staff member cannot end the session at all, and there is no `scope: 'local'` fallback, which the mobile finding F-MLB-05-001 suggested.
- F-X09-004 and F-WAD-03-005 (stale integration form overwrites another admin's change): partly. `api.ts:505-518` refuses a save whose `updated_at` differs from a fresh read, `AppContext.tsx:469-486` and `IntegrationCard.tsx` resync on the conflict, and `integrationsUpsertStale.test.ts` pins six cases. The server RPC still takes no version, so a millisecond window remains, as the code comment states. Any other writer of `updated_at` (for example the one-time OTP secret write in `whatsappSend.ts:90`) makes the next save from an open card fail once with a conflict, which is the safe direction.
- F-X20-001 and F-WCO-03-007 (Brand tab fields that save nothing, placeholder contact text): fixed for the eight named fields (`initialData.ts`, `types.ts:260-266`, `mappers.test.ts:197-207`); the two social handles remain (F-DELTA-14-003 above).
- F-X11-001 (`resolve_account_deletion_request` has no caller): fixed. `accountDeletionReviewApi.ts:68-77` is the only call and `AdminDashboard.tsx:353-360` mounts the panel for admins only. Residual: the panel is inside the Health tab, so it appears only when `healthVisible` is true.
- F-TAA4-001 and F-WAV-03-002 (cancel confirmation silent on refund and push): fixed. `confirmCopy.ts:25-54`; `confirmCopy.test.ts:11-38`. The live effect depends on the refund-enrolment migration being applied, which I did not read from Production.
- F-TAA4-004 and F-WAD-05-004 (delete confirmations): partly. Product and category sentences are now true and bilingual (`confirmCopy.ts:61-75`); no deactivate path was added (the finding's first suggestion), and the category text omits the campaign cascade (F-DELTA-14-002).
- F-TAA4-005, F-WAD-05-001 and F-WLB-01-007 (image deleted before the save is known; any host; shared file): fixed. `productImages.ts:60-93` origin-bound and fail-closed; `api.ts:1350-1366` reference check on products and banners and keep-on-error; `MenuManagementPanel.tsx:180-195` awaits the write result.
- F-WLB-03-001 (Bounds editor writes a cap on a fixed code): fixed on the panel path. `couponsApi.ts:377-395` nulls the cap for `type === 'fixed'` and `CouponsPanel.tsx:692` passes the type. The parameter is optional, so a caller that omits it keeps the old behaviour; rows already carrying a cap are untouched.
- F-WLB-01-003, F-WLB-02-001 and F-WLB-02-004 (branch delete says two tables cascade; the Arabic names a button that does not exist): fixed. `branchDeletion.ts:29-54` lists the 14 tables (matches the catalog), `BRANCH_CLOSE_LABEL` is rendered by `BranchCard` and pinned by test. Not fixed: the message still says "existing orders" when only checkout sessions block the delete.
- F-WAD-01-005 (branch delete cascades through audit tables and orphans Vault secrets): partly. The prompt side is addressed in `branchDeletion.ts:1-27`; the file itself records the Vault orphaning as open.
- F-WAD-03-002 (integration enable checkbox switches live systems without a confirm): fixed for lazywait, push and whatsapp. `confirmCopy.ts:247-292` supplies the text and `IntegrationCard.tsx:187-193` asks before saving.
- F-WCO-01-007 (console frame, Sign out, danger ink): fixed; F-WCO-01-009 (raw role id): partly, because the dashboard header's own role value is outside this slice and unchanged.
- F-WCO-03-008 (contrast test guards weaker than their comments): not changed; the three added mirror rows are sound and the hierarchy and alias gaps remain.
- F-X03-001 (catalogue delete during an open checkout): this slice only adds `api.test.ts:121-158`, which pins that the server refusal text reaches the console; the guard itself is DELTA-02.

## DELTA-15.md

- F-WAD-07-007 (deleted products collapse into one report row, "Sides & Burgers" fallback): fixed. `src/lib/reports.ts:164` keys `deleted:${snapshot}` and `:142` supplies `UNKNOWN_CATEGORY_LABEL`; `reports.test.ts:67-107` pins both. A key-by-name mutant fails a test. A live line whose `productId` is set but absent from `products` keeps an `id:` key and the unknown label; that branch has no test (run in a scratch test: two such lines gave two rows).
- F-WAD-07-008 (aggregations recomputed per render): not fixed. `ReportsPanel.tsx:138` calls `buildProductSales` on every render and `reports.ts:162,167` still do a linear `find` per line.
- F-WAD-05-002 (importing a sheet twice duplicates products): partly fixed, as the earlier record says. `calculations.ts:353-359` and `:465-470` skip a same-name same-category row from the menu or earlier in the file, with both-language messages; both callers pass `products` (`MenuManagementPanel.tsx:310`, `:379`). Residual unchanged: the check runs at parse time only.
- F-WCO-05-001 (CSV empty image cell becomes a stock burger photo): fixed. `calculations.ts:425` and `:488`; the tests at `calculations.test.ts:205-225` fail when the default is restored (two tests failed under that mutant).
- F-WCO-05-003 (dark palette does not lift `--color-ember`): not fixed; `theme-dark.css` adds only the three ink variables.
- F-X20-001 and F-WAD-08-003 (Brand tab fields that save nothing): fixed on the type side. `types.ts:260-266` drops the eight fields and `mappers.test.ts:201-207` pins their absence. Two dead fields remain (F-DELTA-15-003).
- F-X14-004 (status text under AA): the dark half is added at `theme-dark.css:21-25`; the values are correct and unpinned (F-DELTA-15-002).
- F-WAD-05-001 and F-WLB-07-002 (`removeByUrl` deletes a shared or foreign object): the fix is in `api.ts` and `productImages.ts`, outside this slice; the new test pins its branches but not the query (F-DELTA-15-004).
- F-DBM-18-S007 (report feed has no variant fields): unchanged. `buildProductSales` still groups by product id and so merges size tiers of one product.
- F-WLB-07-005 (`lazywaitRefOf` blank number hides a real ref): not touched; `reports.ts:129-131` is unchanged.

## DELTA-16.md

- F-SQH-01-003 (the report-only replay ran into the template every suite is cloned from): fixed. Evidence `.github/sql-ci/run.sh:95-97` (clone) and `:107,113` (replay on the clone, then drop). Its suggested fix ("replay into a separate throwaway database") is what the delta does.
- F-DBM-38-S006: not changed. It cites the replay as report-only; that is still true at `run.sh:85` and `:117`.
- F-DBT-23-001: not changed. The harness is still loaded into the template before the suites (`run.sh:124`), so the production `jwt_has_aal2()` body is still not examined by any suite.
- F-DBT-23-005: not changed. The `test.dblink_conninfo` setting is at `run.sh:177-179`.

## DELTA-17.md

Fixed by this delta (evidence is the changed line):

- F-DOC-01-001 fixed (`docs/.scheduler-deployment-checklist.md:8`, do not align or repair history).
- F-DOC-01-002 partly (`:6` names the gateway, `:13` dated note; completeness and the documentation-map link not changed).
- F-DOC-01-003, -004, -005, -006, -007, -008, -009 fixed (`docs/ADMIN_PUSH_NOTIFICATIONS.md:15,88,101,105,160-175,194-206,305-314,423,523-545,600-606`). Re-checked: 105 cases in `adminPush.test.ts` (run on a copy: 105 passed), `webPush.ts` is 417 lines, 8 `-- CASE` blocks in the SQL suite.
- F-DOC-02-001 partly (flags at `docs/APP_STORE_SUBMISSION.md:401,411,576,955`; residue is F-DELTA-17-004).
- F-DOC-02-002, -005, -006 fixed (`docs/ARCHITECTURE.md:3,34,469-478,548`).
- F-DOC-02-003, -004 fixed (`APP_STORE_SUBMISSION.md:449,859,861,914,916,807,646-664`).
- F-DOC-03-001 fixed, F-DOC-03-004 fixed, F-DOC-03-002 partly, F-DOC-03-003 partly, F-DOC-07-003 partly (`docs/BACKUP_RECOVERY.md:104,213-215,227,231-237,260-280,332-336,347,439`; the count error is F-DELTA-17-003).
- F-DOC-03-005 fixed (`docs/BRANCH_DELETION.md:8-19`; fourteen cascade keys recounted).
- F-DOC-03-006 partly (banner at `docs/BRANCH_FEATURE_RETENTION_AUDIT.md:7-18`; residue is F-DELTA-17-002).
- F-DOC-03-007 fixed (`docs/BRANCH_ONBOARDING.md:3,65,76,105`).
- F-DOC-03-008 fixed, minor residue F-DELTA-17-005 (`docs/BUTTON_FIELD_INVENTORY.md:28-31,48,64,209-216`).
- F-DOC-03-009 fixed (`docs/CONTRIBUTING.md:113-119,192-202`).
- F-DOC-04-001, -002, -003, -004, -006, -007 fixed (`docs/DEPLOY.md:150-153,322-327,355-359`; `docs/DEPENDENCY_ADVISORIES.md:135,535-536,1021-1029`; `docs/DEV_VISUAL_REVIEW.md:54-60`).
- F-DOC-04-005 and F-DEP-01-002 partly (re-read paragraph at `docs/DEPENDENCY_ADVISORIES.md:45-53`; the gate exception and the section 3.3 text are unchanged).
- F-DOC-05-001, -002, -003, -005, -006, -009, -010, -011 fixed (`docs/DISCOUNTS_CAMPAIGNS.md:8,46-49,178-180,243-244,310-312,501-528,770-774`; `docs/FASTER_CARD_PAYMENT.md:42-63,78-79,137-143,184`).
- F-DOC-05-004 partly (`DISCOUNTS_CAMPAIGNS.md:778-780` now records the gap is still open); F-DOC-05-007 partly (`:214,221-226,410` corrected, other pointers not re-checked).
- F-DOC-12-014 fixed for `docs/ARCHITECTURE.md:340-345`.
- F-GOV-03-007 and F-GOV-03-S004 (the line-148 part) fixed (`CLAUDE.md:155-157` now says the code half is deployed).
- F-GOV-03-008 and F-GOV-03-S002 fixed for section 6 (`CLAUDE.md:77-109`, "read live 2026-11-24 … supersedes"), the section 8 dated passages at `:392-394,441-443,457`.
- F-GOV-03-006 partly (pointer at `CLAUDE.md:204`; see F-DELTA-17-001 for what the pointer gets wrong).

Not fixed by this delta (still present at the tip):

- F-GOV-03-005: `CLAUDE.md:83` still says the console switch "opens only for an enabled, live Moyasar row"; `src/lib/onlinePaymentGate.ts:28-33` accepts mode `live` or `test`.
- F-GOV-03-014 and F-GOV-03-S005: `CLAUDE.md:2102` still says "while payment is frozen".
- F-DOC-03-010, F-DOC-05-008, F-CFG-01-002, F-DRF-02-001, F-SQH-01-004, F-DBM-14-002: the files named for them were not touched in the relevant lines.

Worsened: none found.

## DELTA-18.md

Ids are from `results/findings/DOC-06.md`, `DOC-07.md`, `DOC-08.md` and `results/cross/`. "Fixed" means the changed text now agrees with the code or ledger I checked, at the cited line of the delta tree.

GO_LIVE_READINESS.md:

- F-DOC-06-001 fixed. G5 status cell and closing sentence withdrawn (`GO_LIVE_READINESS.md:193`, "Corrected 2026-11-26 (F-DOC-06-001): that sentence is withdrawn"); it says the live legal text is not known from the repository, matching `OWNER_ACTIONS.md:6326`.
- F-DOC-06-002 fixed. Correction block and inline note at `:459-487`.
- F-DOC-06-003 fixed. G7 now leads with current state (`:195`); `list_failed_order_refunds` has no call site in `src` or `apps` (grep, with a positive control on `begin_checkout_session`).
- F-DOC-06-004 fixed. Items 3 and 4 annotated at `:503-520`. See new F-DELTA-18-005 for a small residue.
- F-DOC-06-005 fixed. Items 6 and 7 annotated at `:528-539`.
- F-DOC-06-006 fixed. The count is stated once at `:468-476` and I reproduced it from the list (ten numbered items plus A5).
- F-DOC-06-007 fixed. Privacy-manifest row corrected at `:272`, agreeing with B4 and `APP_STORE_SUBMISSION.md` section 5.
- F-DOC-06-008 fixed. X2 note at `:224`; the 210 reproduced.
- F-DOC-06-009 not fixed. Two rows still use the id B8 (`:114` and `:369`).
- F-DOC-06-010 not fixed. B2 still has the extra cell (`:108`); the X2 row is unchanged in structure.
- F-DOC-06-011 partly fixed. Banner and closing paragraph corrected (`:38-52`, `:637-643`); the new list is itself incomplete (F-DELTA-18-002).
- F-DOC-06-012 fixed. B9 corrected.
- F-DOC-06-013 fixed. E3 now says 13 then, 18 supported; `ORDER_INTEGRITY_WATCHDOG.md:70` heading "Rules (18 supported)".
- F-DOC-06-014 not fixed. The X4 row still cites `_layout.tsx:39` and "62 mobile test files" (`:232`).
- F-DOC-06-015 not fixed. F5 still says the payment screen is left deliberately (`:181`).
- F-DOC-06-016 partly fixed. D7 corrected; C11 (`:134`), F3 and B3 untouched.
- F-DOC-06-017 partly fixed. "changes nothing until it is applied" corrected in place; "at /app once merged" remains in A6 (`:97`).
- F-DOC-06-018 fixed. B7 note (`:113`) matches `vercel.json:74` (script hash added in #451) and the test comment at `src/legal/prerender.test.ts:111`.
- F-DOC-06-019 fixed. Row note at `:375` cites build 24 and 27 and B4; `APP_STORE_SUBMISSION.md` section 1 agrees.
- F-DOC-06-020 fixed. A9 note matches the tree: Places call in `src/components/MapSearchBox.tsx`, used only by `BranchEditModal` and `DeliveryZoneModal` (admin); `googleMaps.ts` has no Places or autocomplete text (count 0).
- F-DOC-06-021 fixed. G8 dated note present.
- F-DOC-06-022 fixed. The "no operator surface" bullet and the summary G7 line corrected.
- F-DOC-06-023 not fixed. D10 and the Tap-era card bullets are unchanged apart from "job was then off".
- F-DOC-06-024 fixed. No staff address remains in the three files (grep for the `@spicymeal` domain finds only the public support address).
- F-DOC-06-025 not fixed. G6 unchanged.
- F-DLG-10-005 not touched by this delta (A6 amendments do not address the listing-copy conflict).

INCIDENT_RESPONSE.md:

- F-DOC-07-001 fixed. Section 7 first paragraph now says on as of 2026-11-22 and 2026-11-24.
- F-DOC-07-002 fixed. R15 alerting, automatic cancelled-order refund, and "do not also refund by hand" all match `PAYMENTS.md` section 6, `ORDER_INTEGRITY_WATCHDOG.md` rule 15, and the migration header ("no backfill", "in full").
- F-DOC-07-003 partly fixed on this side (the worker is stated on and active); the restore and rollback documents were not in this slice.
- F-DOC-07-004 fixed. Heading and text of section 1b updated; `CLAUDE.md:157` confirms the v9 deploy.
- F-DOC-07-005 not fixed. All role tables remain unfilled (`:32-37`, `:88-96`, `:242-247`).
- F-DOC-07-006 partly fixed. Banner now says later sections carry their own dates.
- F-DOC-07-007 fixed. The switch sentence names `begin_checkout_session` and `place_order`; `place_order` raises when online is off (loyalty migration, `v_pay_method = 'online' and not v_online_on`).
- F-DOC-07-008 not fixed. No push or lockout procedure added.
- F-DOC-07-009 partly fixed. Item 2 now says a Vercel Production change is an owner-approval action; section 11 ("roll back ... when mitigation is safer than diagnosis") is unchanged.
- F-DOC-07-010 partly fixed. Baseline paragraph now says it is history and not today's figures.
- F-X16-005 partly fixed for this slice. INCIDENT_RESPONSE and the LAZYWAIT parts (db push, delivery retry) fixed; PAYMENTS and OPERATIONS_ALERTS_DIGEST not in this slice.

LAZYWAIT.md:

- F-DOC-08-001 fixed. Retry bullets verified against code: `POS_RETRY_OFFSETS_MIN = [0, 1, 3, 6, 9]`, `MAX_POS_ATTEMPTS = 5`, `POS_DEADLINE_MINUTES = 10`, the BEFORE trigger nulling `sync_next_attempt_at`, the claims selecting only `pending`, `computeBackoffMs` and `MAX_SYNC_ATTEMPTS` having no non-test caller, and `retryAfterMs` never read by the worker.
- F-DOC-08-002 fixed. Reaper default 5, branches and log reasons match `reap_stale_lazywait_syncs`.
- F-DOC-08-003 fixed. Ambiguous 2xx goes to `confirmation_required` with the `ambiguous_create_order (...)` text; requeue refuses it.
- F-DOC-08-004 fixed. `customer_id`, `customer_cell`, `country_code` are sent (`lazywait.ts:993-1000`).
- F-DOC-08-005 fixed. Deployment block no longer tells the reader to run `db push`.
- F-DOC-08-006 fixed. Gate writes one `skipped` row for cancelled, refund-started and order-progressed orders.
- F-DOC-08-007 fixed. Both "not applied" statements corrected (ledger rows 117 and 78).
- F-DOC-08-008 fixed. Scheduler note matches the scheduler migration (job `lazywait-sync`, bare function call, Vault).
- F-DOC-08-009 fixed. Watchdog rules 12 and 13 cover unpaid orders (migration header).
- F-DOC-08-010 partly fixed. The section heading is now "history, removed 2026-11-19". Not fixed: `:591` still cites a heading that does not exist ("The separate payment call is removed"), and `:1440` still says "the live call is the one in 'Online payment' above", which the retitled heading now contradicts in plain words.
- F-DOC-08-011 fixed. Q8 item struck as done.
- F-DOC-08-012 fixed. History note, the Q10 paragraph and the "three live modifiers" line corrected.
- F-DOC-08-013 fixed. The resolve-before-reaper bullet corrected (worker order checked at `lazywait-sync/index.ts:127-197`).
- F-DOC-08-014 fixed. Allowlist deploy now pointed to the allowlist section.
- F-DOC-08-015 fixed. The v15 correction note is true: `5c78d17` is an ancestor of the step 9 commit.
- F-DOC-08-016 fixed. Pointer to later deploys added; v26 and v27 are recorded.
- F-DOC-08-017 not fixed. Testing section unchanged.
- F-DOC-08-018 not fixed. Deploy statements remain scattered; v26 and v27 added.
- F-X17-001, F-X17-002, F-X17-003, F-X17-005 partly fixed for the three files (G1, G2 and the refund bullets; the retry description; the "not applied" sentences at LAZYWAIT:346). Other documents named in those findings were outside this slice.
- F-EFL-05-S002, F-EFL-03-004 and F-DBM-05-S004 (document halves in LAZYWAIT.md): the retry and reaper text now describes the worker's real behaviour; code comments those findings flag were not changed by this delta.

## DELTA-19.md

Nothing in this section is counted as a finding. Evidence is the delta tip.

- F-DOC-09-001: partly fixed. The `cron.schedule` snippet is now marked DO NOT RUN and the not-scheduled claim is struck (docs/LAZYWAIT_PILOT.md:59-66, :365-372). The section 2.4 heading still says "not auto-scheduled" (:166), and the new text mis-states where the secret lives (F-DELTA-19-001, F-DELTA-19-002).
- F-DOC-09-002: fixed. Row 5 and the GO criterion now describe `confirmation_required`, the 429 and never-connected `safe_retry`, the 5-attempt cap and the trigger that clears the schedule (:297, :398-402); checked against lazywait.ts:343-368, lazywait-sync/index.ts:683-750 and 20260813143000_manual_only_pos_resend.sql:72-84.
- F-DOC-09-003: fixed. Retry limits, the retired raw-SQL requeue and the `confirmation_required` correction are at :331-364; the eligibility function was called on a clone and returns `requeued`, `deadline_expired`, `attempt_limit_reached`, `not_retryable`, `may_have_sent` as described.
- F-DOC-09-004: fixed. Delivery GO/NO-GO items are struck and marked retired (:397, :409).
- F-DOC-09-005: partly fixed. The lead-in and the merge-form SQL are added (:127-150; the merge form was run in a rolled-back transaction on a clone and keeps `enabled`, `api_token`, `webhook_secret` and `base_url`), but the field list still includes `sync_trigger_secret` (F-DELTA-19-002 b).
- F-DOC-09-006: fixed. The kill-switch paragraph now says queued orders are dead-lettered while the integration is off (:315-324), consistent with docs/LAZYWAIT.md:1210 and the reaper sweep in 20260721120000_lazywait_confirmation_lifecycle.sql:633-650.
- F-DOC-09-007: fixed. `supabase db push` is replaced by the owner-approved workflow (:81, :104-114).
- F-DOC-09-008: partly fixed. :224-225 and :416 correct the `price_id`, add-on, customer and delivery statements; the scope sentence at :22-23 still says no `price_id` (F-DELTA-19-002 d).
- F-DOC-09-009: fixed. :232-236 explains that READY needs every active product mapped, matching 20260708150000_lazywait_catalog_mapping.sql:233 and LazywaitCatalogMapping.tsx:208.
- F-DOC-09-010: partly fixed. The navigation path (System, then Integrations) and the sample response are corrected (:130, :172, :214); the panel name is still wrong in four places (F-DELTA-19-002 c).
- F-DOC-09-011: fixed. A dated banner now flags the three payment-dependent verdicts (docs/LEGAL_DOCUMENTS_AUDIT.md:146-156); its last sentence is the new F-DELTA-19-003.
- F-DOC-09-012: fixed. docs/LEGAL_DOCUMENTS_AUDIT.md:58-68 supersedes the "added when placed" row and :16-24 flags it at the top.
- F-DOC-09-013: fixed. :16-30 and :47-49 say the version label was not re-checked per row and that the table describes four rows on that date.
- F-DOC-09-014: fixed. :112-118 records that `whatsapp_message_logs` is outside the sweep (matches RECORD_OF_PROCESSING.md:120-122), and :125-129 dates the unobserved-tick caveat (matches OWNER_ACTIONS.md:2429).
- F-DOC-10-001: fixed. docs/LOYALTY.md:3-12 corrects the "earned today" claim, :679-690 adds the section 7 banner and :765-768 annotates the "placed" item; checked against the type check and PG-21 and PG-22.
- F-DOC-10-002: fixed. :52-56 now names all five ledger types (the check on a clone reads earn, redeem, adjustment, expire, earn_pending) and :654-655 adds the missing suites; every suite named exists under supabase/tests.
- F-DOC-10-003: fixed. :87-93, :118 and :901-902 say merged and applied; `effectiveLoyaltyRedemption` and `decideLoyaltyRedemptionChange` are at checkoutGuards.ts:222 and :271, and ledger row 105 is in docs/MIGRATIONS.md:1951.
- F-DOC-10-004: fixed. docs/MAPS.md:82-89 adds the Geocoding API.
- F-DOC-10-005: fixed. docs/MAPS.md:227-235 says the table is native-only; no gm_authFailure or captureMessage exists in the web picker and the native script_error and mapbox_error reasons are at LocationPickerMap.tsx:92 and :125.
- F-DOC-10-006: fixed. docs/MAPS.md:204-209 is now accurate: iosPurposeStrings.test.ts:37 and webExportConfig.test.ts:21 read app.json, the unit job runs on every pull request (design-system.yml:152), and nothing asserts the query scheme.

## DELTA-20.md

The delta is largely the owner-approved answer to DMG-01 (documents audit of this file). Status at tip, with evidence in docs/MIGRATIONS.md unless another path is named.

Fixed:

- F-DMG-01-002: rows 122 and 123 are class B with live versions (:1968-1969); headings and notes of sections 69 and 70 now say APPLIED (:10327, :10482).
- F-DMG-01-003: a single "Current position" block was added at :13-44.
- F-DMG-01-005: section 5 retitled with the 39 of 169 count (:1834-1836); the 39 recomputed.
- F-DMG-01-006: dated note at :1641.
- F-DMG-01-007: note under section 21's heading (:3446-3457) and the section 11 note (:2684-2685).
- F-DMG-01-010: "safe to ship" now marked superseded by section 43 (:5609).
- F-DMG-01-011 and -012: sections 40 and 41 retitled and annotated (:5948-5955, :6023-6035).
- F-DMG-01-013: parenthesis corrected (:57-61).
- F-DMG-01-014: banner closed with "failures**." (:565).
- F-DMG-01-015: the block explains which section number is meant (:38-44).
- F-DMG-01-016: harness note corrected (:977-984).
- F-DMG-01-017: the four bullets now read "Snapshot as of 2026-08-22 only, kept as history" (:1481).
- F-DMG-01-020 and -021: corrected (:1633-1637, :1792-1796, :1721-1722).
- F-DMG-01-022: three cells recomputed (:1921, :1925, :1926; all 86 cells reproduce, see the method).
- F-DMG-01-024: row 76 now says 66 added and 1 removed (:1922; verified by diff).
- F-DMG-01-025: corrections in row 93 and row 98 (:1939-1944).
- F-DMG-01-026 and -027: false "not recoverable" retracted (:1832); dangling fragments replaced (:1926-1927).
- F-DMG-01-029: reconciliation recomputed (:1980-1990; 130 and 128 verified).
- F-DMG-01-030, -031, -033, -034, -035, -036: dated notes and corrections (:2410, :2401-2406, :2436-2440, :2451-2458, :2050 and neighbours, :2135).
- F-DMG-01-032: 38 corrected to 65 (:2267).
- F-DMG-01-037, -038, -039, -040, -041, -042: corrected (:3070, :3582, :2720, :3089, :5650, :5187).
- F-DMG-01-044, -045, -046, -047, -048, -049, -050, -051: corrected (:4883, :5657, :4617, :4670 and :4686, :4437, :4664-4677, :5491, :4443).
- F-DMG-01-052: the administrator's profile id is removed from the file (:5133; `grep -c` of its prefix is 0). It remains in git history of a public repository, which the delta cannot undo.
- F-DMG-01-053, -054, -055, -058, -059, -060, -061, -062, -063, -067: corrected or annotated (:5963, :5880, :7435 and :7546, :8481-8486, :8072, :8199-8214, notes in every section from 54 to 64 and 69 to 77, :10155, :9198, :5885). The 61 check: sections 65 to 68 carry their own "kept as it was written" marker.
- F-DBM-21-001 and F-DBM-22-007: ledger rows 75, 79 and 80 hold values that reproduce (:1921, :1925, :1926).

Partly fixed:

- F-DMG-01-004: the block admits exceptions but the order is unchanged and the exception list is incomplete (see F-DELTA-20-005).
- F-DMG-01-008: count and "current body" corrected (:4141-4173), but "predates all three" remains (F-DELTA-20-003).
- F-DMG-01-009: section 9-B's count corrected (:2573-2578) and notes added in sections 17, 18, 19, 22 and 23, two of whose facts are wrong (F-DELTA-20-002).
- F-DMG-01-018: dated and flagged as unknown (:1578-1581), still no owner or tracker.
- F-DMG-01-023, -028, -043, -070: the value is flagged as not reproducible or not reconciled (:1903-1904, :1934, :4779, :9831) and left in place.
- F-DMG-01-056: parts (a) and (b) fixed (:6388, :6344); part (c), the section 48 reconciliation, is not.
- F-DMG-01-057: the duplicated paragraph is removed (:7302-7313); the run-on openings were not rechecked.
- F-DBM-17-014: row 58's skeleton is flagged not reproducible (:1904).
- F-GOV-03-006 and F-GOV-03-S003: the new block at :13-44 and the "not recorded here" wording at :1968-1969 give one current position and say two applies went unrecorded; the gap in recording itself is unchanged.

Not fixed:

- F-DMG-01-001: :8498-8500 still says "Online payment is off, so none of this is reachable today" and "Before online payment is enabled, the payment change must refuse such a snapshot". The 2026-11-26 correction inserted at :8481-8486 sits four lines above it and leaves it standing, although `online_payment_enabled` is true (`CLAUDE.md:88`).
- F-DMG-01-019: section 4 still lists `order_idempotency` as class H and its live twin as class F (:1754-1758) against row 15 (:1858).
- F-DMG-01-065, -066, -069.
- F-DBM-27-004: `complete_checkout_session` still named at :891.
- F-DBM-07-S004: the four-argument helper statement at :3941 is unchanged.
- F-DBM-01-013, F-DBM-20-003, F-DBM-20-008, F-DBM-20-S013: ledger text unchanged. F-GOV-03-012 concerns CLAUDE.md and is unaffected here.

Worsened: none in this file. The splice in F-DELTA-20-001 is new damage in text the earlier audit did not see.

## DELTA-21.md

Earlier findings are in `results/findings/`. Status is for this slice's files only; a finding that also names a file outside the slice is marked partly where the other file is untouched.

- F-DMG-02-001 (reconciliation note presented as current): partly. `docs/MIGRATION_RECONCILIATION_20260812.md:3-10` now carries a SUPERSEDED banner and a correct 169-file count. The pointers still call it "latest" in `README.md:196`, `supabase/README.md:199` and `PROJECT_STATUS.md:270`, outside this slice.
- F-DMG-02-002 (fourteen vs thirteen): fixed, `docs/MIGRATION_APPLICATION_20260822.md:124-134`.
- F-DMG-02-003 (base commit lacks the 97th file): partly. The text now says the count cannot be reproduced at `0eeb66d` (96 files, none dated 08-22; both confirmed with `git ls-tree`), but the base is unchanged.
- F-DMG-02-004 (two follow-ups presented as open): fixed for the section 1 follow-up note (`:229`) and the hook lockout (`:273-277`, hook text at `.claude/hooks/protect-default-branch.sh:757,786`); section 8 still opens with the old follow-up (F-DELTA-21-006).
- F-DMG-02-005 (rollback block order): fixed, `docs/MIGRATION_RUNBOOK_20260801_ADDRESS_DELETE.md:387-391`.
- F-DMG-02-006 (Step 0 cannot run, "never executed"): fixed in a note (`:87-95`); the CI wording is imprecise (F-DELTA-21-004).
- F-DMG-02-007 (4.3 expects exact equality): fixed, `:344-346`.
- F-DOC-10-008 (NODE_VERSION overstates, six surfaces, stale line): fixed, `docs/NODE_VERSION.md:5-14,33,40-44,51-55`.
- F-DOC-11-001 (digest footer "NOT YET APPLIED"): fixed, `docs/OPERATIONS_ALERTS_DIGEST.md:900-918`.
- F-DOC-11-002 (dispatcher deploy status): fixed, `:23,37-42,502,706,885-898`.
- F-DOC-11-003 and F-DBM-07-S004 (rollback names the four-argument helper): fixed in `docs/OPERATIONS_HEALTH_CENTER_ROLLBACK.md:8-26`. The helper stays unused by the live snapshot.
- F-DOC-11-004 (rollback plan omits a job): fixed, `docs/OPERATIONS_ALERTS_DIGEST.md:966-978`.
- F-DOC-11-005 (four critical systems): fixed, `docs/OPERATIONS_HEALTH_CENTER.md:38-45`.
- F-DOC-11-006 (cron count): fixed, `docs/OPERATIONS_ALERTS_DIGEST.md:598-604`.
- F-DOC-11-007 (Moyasar relabel waits for apply): fixed in the apply facts, `docs/OPERATIONS_HEALTH_CENTER.md:171-181`; the branch sentence before it is a leftover (F-DELTA-21-006).
- F-DOC-11-008 (at most once): fixed, `docs/OPERATIONS_ALERTS_DIGEST.md:87`, checked against the migration header lines 78-88.
- F-DOC-11-009 (durable ledger, never delete): fixed, `:325,655-660`.
- F-DOC-11-010 (test counts): partly. The 14-case claim became "cases 1 to 11 with 21 assertions" (true); the 35-case and 34-case claims were turned into "recount before quoting".
- F-DOC-11-011 (severity floor and language not visible): partly. The delta adds the note but repeats the finding's wrong half (F-DELTA-21-001).
- F-DOC-11-012 and F-DBM-09-S001 (a dead evaluator cannot self-report): the document is fixed, `:635-645`; the code gap is unchanged.
- F-DOC-13-001, -002, -003, -005, -007, -008 (watchdog: key count, stranded cascade, `confirmed_at`, rollback, R18 job state, change control and retention): fixed, `docs/ORDER_INTEGRITY_WATCHDOG.md:51-62,244-251,358-390,449-475,480-489`; the pause comment names the wrong alert (F-DELTA-21-003).
- F-DOC-13-004 (three small inaccuracies): partly, two corrected (`checkout_sessions`, R14-R18 to R12-R18); the third was not identified.
- F-DOC-13-009, -010, -011, -012, -013 and F-MAU-03-003 (OTP documentation): fixed in the document, `docs/OTP_AUTOFILL.md:13-22,76-124,126-144,153-177`. The app still starts a WebOTP request that never completes; that is code, not this slice.
- F-DOC-12-001 to -017, -020 to -024 (order-flow document): fixed in the places the delta touches (the three `cancelled_refund_*` states at `docs/ORDER_CONFIRMATION_FLOW.md:105-107`, the refund paragraph `:237-253`, the five-file bundle `:1018-1044`, the refund conditions `:1437-1443`, the "does not cover" paragraph `:1517-1537`, the pickup preselection note `:2668-2678`, the closed gaps `:2711-2767`, and others). -020 and -021 are partly fixed (some automatic-retry and `tapVerify` mentions were reworded, the text at `:1899-1906` keeps Tap names under a note).
- F-DOC-12-018, -019, -025, -026, -027, -029: not touched by the delta.
- F-DBM-10-S008 (remediation SQL ends with a statement that fails): fixed in the SQL block, `docs/ORDER_CONFIRMATION_FLOW.md:1776-1786`; the "header points at the wrong section" half was not examined.
- F-DBM-06-005 (`updated_by`/`updated_at` auditing claimed but not maintained): not touched, `docs/ORDER_INTEGRITY_WATCHDOG.md:282-283` unchanged.
- Earlier findings in other files that merely cite these documents (F-DOC-16-011, F-DOC-16-012, F-CFG-01-006, F-SQH-01-007) are outside this slice.

## DELTA-22.md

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

## DELTA-23.md

Fixed by this delta (evidence is the changed text at tip, checked against code where it states a fact):

- F-DOC-16-001 fixed: `docs/PLAY_STORE_SUBMISSION.md:484-485` now lists Google and Apple for Address and Precise location, with `LocationPickerMap.tsx:107` and `:188` (both verified).
- F-DOC-16-002 partly: `PLAY_STORE_SUBMISSION.md:493` and `:569-572` now say the condition fails; the heading at `:567` stays future tense (F-DELTA-23-007).
- F-DOC-16-003 fixed: heading at `:60` and the correction at `:76`; counts 210 files and 49 commits recomputed and match.
- F-DOC-16-004 partly: R8 row (`:1178`) and SDK note (`:1227`) say uploaded versus source; the 16 KB measurement is still unmeasured, which the text says.
- F-DOC-16-005 fixed (`:997`; graphic measured 1024 x 500, `docs/store/LISTING_COPY.md` exists).
- F-DOC-16-006 fixed (purpose column reads Analytics at `:490-491`; "twelve" at `:603`, counted).
- F-DOC-16-007 fixed (`:767`). F-DOC-16-008 partly (flagged "unverified" at `:607`, answer still Yes). F-DOC-16-009 fixed (note at `:1209`, matches `CheckoutScreen.tsx:289-299`). F-DOC-16-010 fixed for the changed rows (lines 409/420/426 verified; Sentry cites replaced by names).
- F-DOC-16-011 fixed (`docs/README.md:39`). F-DOC-16-012 fixed in the listed parts (ADMIN_PUSH, RECORD_OF_PROCESSING, MIGRATION_APPLICATION, latency doc linked; `docs:check` text matches `package.json:28`).
- F-DMG-02-001 partly (README pointers now say historical, 79 files / 85 rows verified; the reconciliation file itself is in another slice). F-DLG-05-003 partly (README row only). F-DRF-02-001 partly (README row only). F-DLG-09-008 partly (source count now twelve; the quoting draft is another file). F-DLG-10-010 partly (PLAY section 1 only).
- F-DOC-17-001 and F-DOW-01-001 (high) fixed in `RELEASE_CHECKLIST.md:358`: digits-only query with a known-positive instruction; run read-only on the clone template, `regexp_replace(... '\D' ...)` returns the digits and 0 rows for an unenrolled number. Whether hosted Auth stores the number without a plus is not run live (the document says so).
- F-DOC-17-002 and F-DOC-07-003 fixed for `ROLLBACK.md:174` (refund worker active; `PAYMENTS.md` section 6 and `OWNER_ACTIONS.md` 47.16 verified). F-DOC-17-007 fixed (`ROLLBACK.md:145`; six later migrations counted from the files: 0820…, 0820…, 0925…, 1003…, 1013…, 1016…). F-DOC-17-008 fixed in `ROLLBACK.md:49` and `RELEASE_CHECKLIST.md:100`. F-DOC-17-006 and F-DOC-17-009 fixed (`RELEASE_CHECKLIST.md:3`, `:37`).
- F-DOC-17-003, F-DOC-17-004, F-DOC-17-005 fixed in substance (activities 1, 3, 4, 16 and findings 7 to 9 verified against code), with the residual inaccuracies in F-DELTA-23-002 and F-DELTA-23-004. F-DLG-06-001 partly (RECORD finding 6 now says online payment is on). F-DOC-09-014 not touched (the record already states the send log has no limit).
- F-DOC-18-001, F-DOC-18-003, F-DOC-18-004 fixed; F-DOC-18-002 fixed for the `db push` recipe lines; F-DOC-18-005 partly (banner and the "20 tables as counted" note; the branch credential store "not yet applied" and 501-stub statements remain under the banner). The banner itself introduced F-DELTA-23-001.
- F-DOC-19-001, F-DOC-19-002, F-DOC-19-003, F-DOC-19-004, F-DOC-19-007 fixed in `STAFF_MANUAL.md` (checked against `ItemsTab.tsx:172`, `StaffAccessPanel.tsx`, `useOpsLang.ts:69`, `AccountDeletionReviewPanel.tsx`); F-DOC-19-005 and F-DOC-19-006 partly (Arabic payment paragraph and the new held-deletion section are bilingual; the rest of the Arabic gap and the blank escalation table remain, and the banner says so).
- F-DOC-19-008 and F-DOC-19-009 fixed (`SUPABASE_API_KEYS.md:5-12`, `:128-131`, `:172`, `:238`, `:275`, `:334`; five files confirmed at `restNoSupabaseJs.test.ts:132-138`; `0b7d453` is #487). F-DOC-19-010 partly (dated note only). The residual is F-DELTA-23-006.
- F-DOC-20-003, F-DOC-20-004 fixed (`account-deletion-scheduler.md:12`, `:14`, `:61`, `:89-92`; the three migrations and the `cron.schedule` call verified; `apiKeys.test.ts:119` pins the processor's refusal). F-DOC-20-005, F-DOC-20-006, F-DOC-20-009 fixed (`WHATSAPP_LOGIN.md:109`, `:551`, `:567`, `:684`; ledger row 111 verified). F-DOC-20-007 partly (items a and b fixed; version history v3 versus v5 for 2026-08-23 still unreconciled, see Not verified). F-DOC-20-008 partly (note added at `:443`, `:907`; v2 versus v4 still unreconciled, and the document says so). F-DOC-20-010 not touched (empty-result case unchanged). F-DOC-20-011 fixed (`ZERO_TAP_SIGN_IN.md:243`; `apps/mobile/package.json:23` `expo ~58.0.23`, #430 dated 2026-11-11).
- F-DRF-01-004 fixed (`decisions/README.md:36`). F-DRF-01-005 and F-DRF-01-006 partly (status-line notes added; the body sentences they cite are unchanged by the decisions' own no-edit rule).
- F-DLG-01-001, F-DLG-01-002, F-DLG-01-004 fixed in `Lazywait_API_Reference.md` (`:94`, `:114-119`, `:200`, `:216`, `:228-229`; builder fields verified at `lazywaitApi.ts:631-643`). F-DLG-01-003 partly (rows `:45` and `:201` fixed; `:328-329` remain, F-DELTA-23-005). F-DLG-01-005 partly (a dated warning added to the latency ticket; internal detail still in the file, now flagged). F-DLG-01-006 to F-DLG-01-011 fixed in `Moyasar_API_Reference.md` (resolution rows verified against `moyasarRefund.ts:165-200` and the test at `moyasarRefund.test.ts:153-156`; webhook 503 deferral verified at `payment-webhook/index.ts:99-122`). F-EFL-03-003 partly (doc note only; the builder is unchanged).
- F-DLG-02-001, F-DLG-02-002, F-DLG-02-003, F-DLG-02-004, F-DLG-02-005 fixed or substantially fixed in `Moyasar_Static_IP_Proxy.md` (names verified at `moyasarVerify.ts:83`, `payment-initiate/index.ts:331`, `moyasar.ts:1132`; cancelled-orders guard row 117 verified); F-DLG-02-001 residual: two review-log entries still cite `index.ts:` line numbers. F-DLG-03-001 fixed (`functionRegion.ts:29-34` verified). F-DLG-03-003 partly (own-server price fixed here; the recommendation question is in the companion file).
- Not touched by this delta: F-DOC-11-003, F-DBM-07-S004, F-MLB-01-S001, F-DLG-04-005, F-EFL-03-002, F-GOV-03-016.

Worsened: none.

## DELTA-24.md

Fixed:

- F-DRF-01-001 fixed: `docs/readiness/20260810-server-modifier-contract.md:3,5,7` now say the invariant covers cash orders only and that online orders are priced by `compute_order_snapshot`, which does not reject a repeated id or a missing required group. Checked: the trigger returns early for non-cash (`supabase/migrations/20260810…_order_modifier_contract.sql:53`) and the last `compute_order_snapshot` has no `max_select` check (`grep` finds none in `20260924…_place_order_variant_availability.sql`).
- F-DRF-01-007 fixed: `docs/readiness/20260810-pr185-stranded-order-health.md:6` says the reason can no longer be produced and four historical orders stay parked. Checked against `supabase/migrations/20261016…_refund_retry_backoff.sql:579,800` (the exclusion is still in the watchdog) and `CLAUDE.md` §8.
- F-DRF-02-001, F-DRF-02-002, F-DRF-02-003, F-DRF-02-004 fixed: `docs/readiness/20261111-app-hardening-checklist.md:9` (amended eight times, named), `:88` and `:248` (section 51 and the migration ledger sections, each checked against `docs/OWNER_ACTIONS.md` and `docs/MIGRATIONS.md` headings), `:156` (D04, the connection-string-shaped label in `src/components/DatabasePlayground.tsx:42`, dev-only at `src/App.tsx:160`), `:141` (CLAUDE.md sizes 184,259 and 185,132 bytes confirmed with `git show`).
- F-DRF-04-001 fixed for four of the five reviews: the added block at `:9-10` of the cancellation, payment, privacy and store reviews names `04eb351`. The fifth review (`proxy_comparison_pricing.review.md`) was not touched. F-DRF-04-002 fixed: `payment_policy.review.md:35` retracts the false "always applies your whole points balance" wording; the server code (`supabase/migrations/20261019…_loyalty_points_reservation.sql:571-575`) confirms the retraction.
- F-DRF-03-002, F-DRF-03-003 fixed in the new top block (`docs/readiness/20261113-card-payments-gaps.md:11-14`); F-DRF-03-001 fixed there (`:15`, checked against `20261003…_moyasar_only_payments.sql:271`) while the row text at `:143` stays as written history.
- F-DOC-20-001 and F-DOC-20-002 fixed: `docs/lazywait-delivery-open-questions.md:11-16,102-111,190-200` (Q7 and Q10), checked against `supabase/functions/_shared/posPaidFlag.ts:56-63`, `supabase/functions/lazywait-sync/index.ts:396-418` and `supabase/migrations/20260826…_import_lazywait_addon_groups.sql:195-198`. F-DOC-20-013 fixed in substance (Q3 and Q6, `:77-79,95-100`, and the closing section `:223-231`); see F-DELTA-24-006(c) for a wording residue. The stale `is_paid` comments in `supabase/functions/_shared/lazywait.ts:479-482` and `:1039` (F-EFL-02-001) are still there and now contradict this document.
- F-DLG-03-001 fixed: `docs/integrations/Saudi_Apps_Static_Egress_20261113.md:329` says the pin is done (`apps/mobile/src/lib/functionRegion.ts`, `supabase/functions/_shared/functionRegion.ts`; added by #496, 2026-11-18). F-DLG-03-002 fixed in substance (`:43-48`, see F-DELTA-24-006(a)). F-DLG-03-004 fixed (`:12-20` re-check note).
- F-DOC-21-002 and F-DOC-21-003 fixed: `docs/ownership.json:33` (`paymentTestCheckout.ts`), `:98-102` (`posPaidFlag.ts`), `:343-372` (`staff-accounts`, `admin-edge-gate`, `provider-secrets`); the seven functions named under `admin-edge-gate` all import `adminAuth` (`grep` over `supabase/functions/*/index.ts`). F-DOC-21-006(a) fixed (`:42` indent). F-DOC-21-004 partly: the limit is now stated in the rule text (`:221`) but the rule still cannot see a watchdog migration without the word in its name. F-DOC-21-001 not fixed and applies to the new rules (`staff-accounts` and `admin-edge-gate` each name the whole `docs/ARCHITECTURE.md`). F-DOC-21-006(b) not fixed.
- F-DLG-10-007 withdrawn on re-check: `CLAUDE.md:56` is headed "Moyasar is the provider" and the "not been selected" text is under a section marked "Superseded 2026-11-11" (`CLAUDE.md:116-120`).
- F-DLG-10-003, F-DLG-10-004 and the listing's stale character counts: the counts at `docs/store/LISTING_COPY.md:149,191` now equal the real lengths (1183 and 1349; recomputed). The two wording findings are listed for the owner in the review file and remain unchanged in the text by design.

Partly fixed (a dated note was added in a banner; the stale text or customer sentence is unchanged on purpose):

- F-DLG-04-001, F-DLG-04-002, F-DLG-04-003, F-DLG-04-004 and F-DLG-04-006: state note at `docs/legal/CANCELLATION_REFUND_POLICY_CARD_PAYMENTS_DRAFT.md:3-11` and sections 1 of `docs/legal/DRAFTS_STATE_REVIEW_20261126.md`. Each fact in the note was checked (migration names and apply dates against `docs/MIGRATIONS.md` ledger rows 117 to 128, receipt states at `apps/mobile/src/features/orders/orderConfirmation.ts:29-39`, R14 to R18 in the two migrations). F-DLG-04-006's wording is carried over with the F-DELTA-24-001 error.
- F-DLG-05-001, F-DLG-05-002, F-DLG-05-004: note at `docs/legal/OFFERS_LOYALTY_TERMS_DRAFT.md:38-43`; the minimum-after-cap claim checks against `20261019…_loyalty_points_reservation.sql:571-579`.
- F-DLG-06-001, F-DLG-06-002, F-DLG-06-004, F-DLG-06-005, F-DLG-06-006: note at `docs/legal/PAYMENT_POLICY_CARD_PAYMENTS_DRAFT.md:3-15`; PAY-6 checked (`place_order` is not executable by `authenticated`, `place_customer_order` is, and it refuses an online method: `20261012…_cancelled_orders_guard.sql:378`).
- F-DLG-07-001, F-DLG-07-002, F-DLG-07-004, F-DLG-07-005, F-DLG-07-006: note at `docs/legal/PRIVACY_POLICY_CARD_PAYMENTS_DRAFT.md:3-14` and the added paragraph at `:655-666`.
- F-DLG-08-001, F-DLG-08-002, F-DLG-08-003, F-DLG-08-004: notes at `docs/legal/PRIVACY_POLICY_MAP_PROCESSOR_CORRECTION.md:3`, `docs/legal/PRIVACY_POLICY_LOCATION_USES_CORRECTION.md:3` (the reverse-geocode claim is true: `apps/mobile/src/components/LocationPickerMap.tsx:186-195`) and `docs/legal/TERMS_CONDITIONS_CARD_PAYMENTS_DRAFT.md:3-10`.
- F-DLG-09-002, F-DLG-09-003: banner at `docs/store/CARD_PAYMENTS_STORE_ANSWERS_DRAFT.md:3`; F-DLG-10-001: banner at `docs/store/LISTING_COPY.md:11-12`. The answers themselves are the owner's.
- F-DRF-03-004: a newest-wins block now heads the register (`docs/readiness/20261113-card-payments-gaps.md:9`), which helps, and is one more layer (see F-DELTA-24-005). F-DRF-03-005: the register now says most citations no longer land (`:18`), and the reviews carry the same note; the citations themselves are unchanged.
- F-EFA-01-005 and F-EFA-01-S005: `supabase/functions/README.md:73` (refund job) and `:69,71,103-110` (test-checkout switches) are corrected and checked against `supabase/functions/_shared/paymentTestCheckout.ts:10-17,40-50` and the webhook and initiate code; the inventory at `:17` still omits `staff-accounts`, `admin-push-dispatch` and `operations-alert-dispatch`, and `:77` is unchanged.

Not fixed, listed for the owner only: F-DLG-09-001, F-DLG-09-004, F-DLG-09-005, F-DLG-09-006 (store answers draft; section 7 of the review lists them, the draft is untouched), F-DLG-10-009.

## DELTA-25.md

- F-DRF-05-004 (trigger list has non-triggers): worsened. The delta adds two more
  names that are not triggers, `v20261023_note` and `v20261023_drop`, both created
  on a temporary table inside a verification block
  (`supabase/migrations/20261023120000_payment_records_retention_and_limits.sql:618,620`,
  table `v20261023_cs` created `on commit drop`). The page now says "90 trigger
  names" (docs/reference/database.md:353), of which five are not in `pg_trigger`
  on the clone (`audit_probe`, `probe`, `set_`, and these two). The eight missing
  names (six dynamic `set_<table>_updated_at`, two constraint triggers) are
  unchanged. The new real triggers (`set_orders_refund_progress_guard`, three
  `trg_*_guard_open_checkout`, `trg_checkout_sessions_*`) are right.
- F-DRF-05-002 (functions the chain drops are listed): not fixed.
  docs/reference/database.md:340-341 still list both `tap_*` rows.
- F-DRF-05-003 (policy count counts create statements): not fixed. The clone
  comparison gives the same 11 differences (`push_devices` 4 vs 1, the two
  Lazywait catalog tables "none declared" vs 1, and eight others). None of the
  delta's new or changed table rows is affected.
- F-DRF-05-005 (testing.md does not mark quarantined suites): not fixed.
  docs/reference/testing.md:82 and :87 still list `lazywait_mapping_test.sql` and
  `lazywait_sync_scheduler_test.sql` unmarked, `.github/sql-ci/known-failing.txt`
  still holds exactly those two, and `.claude/hooks/protect-default-branch.test.sh`
  is still not in the inventory. The delta's seven new SQL suites are not
  quarantined.
- F-DRF-05-006 (edge-functions Purpose cells and privilege): not fixed. Rows at
  docs/reference/edge-functions.md:24, :30 and :33 are unchanged;
  `supabase/config.toml` still has 13 `verify_jwt = false` lines.
- F-DRF-04-004 (blank or wrong panel purposes): not fixed. docs/reference/app-surface.md:72
  (`@license`) and :82 (`—`) and the other five rows are unchanged. The new
  `AccountDeletionReviewPanel` row (:70) has a proper description.
- F-DRF-04-005 (route table prints route groups): not fixed. Rows 19 and 21 of
  docs/reference/app-surface.md are unchanged.
- F-DRF-05-008 (`docs:check` proves equality, not truth): confirmed again. The
  generator output is internally consistent at the tip and the two new findings
  above would pass `--check`.

