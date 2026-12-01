# DLG-07 slice 1 findings: privacy policy card-payments draft, lines 1-925

Package file: `docs/legal/PRIVACY_POLICY_CARD_PAYMENTS_DRAFT.md` (1101 lines, blob a22c3a7b89d4). This slice read lines 1-925 in four consecutive ranges (1-230, 231-460, 461-689, 690-925) of the file in the pinned worktree. Lines 926-1101 belong to slice 2 and were not read for audit purposes.

Pinned tree: `wt/auditplan` (fe53628 plus the plan). Current tree: `wt/auditcur3` (50a2241). The document differs between the two in five places only, all inside this slice: three `account-delete-process/index.ts` re-anchors (current lines 544, 628, 679-683) and one added paragraph (current lines 643-654, the 2026-11-22 note on `20261023120000`).

Method.

- Every `path:line` citation in lines 1-925 was opened in both trees. About half do not resolve at the pinned commit (F-DLG-07-S1-007).
- The quoted live text (v2.3 anchors, lines 108-205) was compared by script against the proposed full-section blocks (lines 232-461). Every anchor line that the proposal says it keeps occurs verbatim; the 18 quoted lines split as the document says. The counts "35 + 3 per language", "12 distinct lines in English, 13 in Arabic" and "seven edits per language" were recomputed from the blocks and are right.
- English and Arabic were compared clause by clause for every changed block (WHAT WE COLLECT Payment line, WHY line, Lazywait line, Moyasar line, PAYMENT section, WHERE gate, HOW LONG line and its three brackets). No divergence in meaning was found. The only asymmetries are deliberate: the Arabic-only bracket on Moyasar's Arabic name (line 406) and the Arabic gender note (lines 849-873). Quality of the Arabic is not judged here (no native read).
- The behaviour claims were checked against the code in both trees: what the invoice carries (`buildInvoicePayload`), what the sanitizer keeps and drops, the absence of payload logging (every `console.*` in `_shared/moyasar*.ts` and `payment-*/index.ts`, none logs a body), what `payment_records` stores (no name, phone or IP column in any migration), what reaches Lazywait (`posOrderPayments`), the account-deletion path, and the refund path.
- Cross-references resolved: all linked documents exist; `OWNER_ACTIONS.md` 47.9 to 47.20 and sections 35, 43, 44, 56 exist; `PAYMENTS.md` sections 2, 3, 5, 10, 11 (Q1, Q5), line 15; `Moyasar_API_Reference.md` 3.2 and 12; `Moyasar_Static_IP_Proxy.md` 2 and 6 (both quotations found at its lines 162/563 and 547); `LEGAL_DOCUMENTS_AUDIT.md` Method rules 4, 6, 7. I read a few lines of those files only to resolve these references.

Not verified (and why). Everything the document says about live state: the two live md5s and character counts, the 76 quoted v2.3 lines against the live row, `online_payment_enabled`, the 12 cron jobs, the 9 `payment_records` rows, the 6 and 5 stale rows, `export_my_data` and function hashes (no Production access in this audit). Moyasar's public privacy policy and FAQ (no network). Whether the Moyasar agreement says anything about location or retention. The Arabic wording quality.

### F-DLG-07-S1-001 The draft's sequencing premise ("online payment is off; publish before it is turned on") is overtaken by the repository's own live-state records

- Severity: high
- Aspect: Documentation truth (X17), legal and privacy promise against behaviour, live-state claim for Phase 7
- Where: `docs/legal/PRIVACY_POLICY_CARD_PAYMENTS_DRAFT.md:14-18`, `:29-30`, `:44-48`, `:696-708` (item 1 of the owner decisions refers to the same session); unchanged at the same lines in the current tree
- Effective: unknown (a statement about live state; the live `legal_documents` row and the live switch were not read)
- What is wrong: the draft is built on three premises. Live `privacy_policy` v2.3 says card payment is not available and promises to name the provider "before the option appears in the app". The session must come "before `OWNER_ACTIONS.md` §47.18 (online payment on)". "Online payment is still off between the session and §47.18". The current tree records the third as no longer true, while the draft still sits unpublished: `app_settings.online_payment_enabled` read TRUE on 2026-11-22 and again on 2026-11-24, with 19 online orders paid and the refund worker active. If the app build and the payment row let customers pay (the first payments could be test-card orders under `PAYMENT_ALLOW_TEST_CHECKOUT`, which the same note says was not read), then v2.3 is a live false statement and v2.3's own promise is already broken. The draft's header, "Timing" block and decision list give the owner no hint that the ordering they describe may already have been passed.
- Evidence: draft `:44-48` "So the session must come **before** `OWNER_ACTIONS.md` §47.18 (online payment on). Online payment is still off between the session and §47.18". Current `CLAUDE.md:88` "`app_settings.online_payment_enabled` is **TRUE**." and `:90` "**19 online orders have `payment_status` paid.** Whether any of them were test-card payments under the `PAYMENT_ALLOW_TEST_CHECKOUT` exception above was not read." Current `docs/PAYMENTS.md:42` "Updated 2026-11-24, read live about 12:15 UTC (read-only): `app_settings.online_payment_enabled` is `true`". The draft in the current tree is unchanged at these lines (`diff` of the two copies shows only the five edits listed above).
- How to reproduce or confirm: read-only, `select online_payment_enabled from app_settings` and the active `privacy_policy` version and `md5(content_en)` in `legal_documents`; compare with the md5 recorded at draft `:67`. Local: none.
- Impact: customers may be paying a processor that the live privacy policy does not name and says does not exist, on a document the owner has not yet been told is late. A PDPL transparency gap and a broken published promise rather than a code defect. It also makes the draft's "paste in one session before the switch" plan impossible as written.
- Confidence: likely. The repository's own records say the switch is on and the documents are drafts. Whether live documents were published since, and whether customers can reach card checkout in the shipped build, is not read here.
- Suggested fix: direction only. Re-read the live switch and the live `privacy_policy` row; if the switch is on, tell the owner at once and re-plan the session around the fact that publishing is now overdue rather than ahead of the switch; add a dated "state at publication" note to the draft's header.
- Live step implied: a read-only live check (owner or Phase 7); any publishing remains a CLAUDE.md §5 action.
- Fixed since the pinned commit: no. The pinned premise was right on the day (online payment off); the document has not been updated since the 2026-11-22 and 2026-11-24 reads.

### F-DLG-07-S1-002 The default proposed text still promises that payment records are deleted when the account is deleted; since 2026-11-22 the code keeps them with the order

- Severity: medium
- Aspect: Documentation truth (X17), legal promise against behaviour, data retention
- Where: `docs/legal/PRIVACY_POLICY_CARD_PAYMENTS_DRAFT.md:336` and `:345` (English HOW LONG line), `:451` and `:460` (Arabic), `:481-482` (rows 10 and 11), `:488-496` (YOUR CONSENT bullet), `:517-585` (the "Finding" section), `:620-642` (PRIV-1), `:747-755` (owner decision 5), `:895` (fix log 1); the current tree adds a note at `:643-654` only
- Effective: yes (the statements are present in the current document, and are now wrong about the code)
- What is wrong: at the pinned commit the text was accurate: erasure deleted the checkout session, and `payment_records.checkout_session_id` was `ON DELETE CASCADE`, so the record went too. `20261023120000_payment_records_retention_and_limits` (written and applied 2026-11-22 as live version 20261122..., ledger row 126) changed the foreign key to `ON DELETE SET NULL`, detaches the records of retained orders, and deletes only order-less records with their session. A paid card order's payment record (Moyasar ids, card network, last four, issuer, codes) now survives account deletion with the anonymised order. The default text, which is what the owner pastes if no bracket is chosen, says "they are deleted when you delete your account"; the order-bounded tail ("never longer than the order they belong to") is still true. The current tree's added note says the bracketed alternative "is now true to publish", but it did not change the default, the Finding section, rows 10 and 11, or the YOUR CONSENT reasoning ("because the code deletes payment records with the account"), and the bracket at `:336` still presents "keep" as the exception that needs a code change first.
- Evidence: draft `:336` "Payment records: for payments made in the app, while your account is open, and never longer than the order they belong to; they are deleted when you delete your account." Draft `:545-546` "So deleting an account deletes the `payment_records` row of every card payment made through the app". Current `supabase/migrations/20261023120000_payment_records_retention_and_limits.sql:40` "1a. The FK becomes ON DELETE SET NULL." and its verification at `:452` ("payment_records_checkout_session_id_fkey is not ON DELETE SET NULL"). Current `docs/MIGRATIONS.md` ledger row 126 "Applied 2026-11-22 07:23:01 UTC". Current `docs/RECORD_OF_PROCESSING.md:76` (activity 15) "Fix applied 2026-11-22". The migration is absent from the pinned tree (`ls supabase/migrations | grep 20261023` finds nothing in `wt/auditplan`).
- How to reproduce or confirm: local, on a clone of `sma_chain_template` carrying the migration: create a paid card order through a checkout session, run `anonymize_account_data`, and count `payment_records` rows for the order (expected: one, `checkout_session_id` null). Not run here (read-only static audit); the migration's own paired suite `supabase/tests/payment_records_retention_and_limits_test.sql` is named in its ledger row.
- Impact: a customer who reads "they are deleted when you delete your account" and then deletes the account would still have a payment record (no name or number, but card network, last four and issuer) retained for as long as the order. The promise is made in a legal document the owner will publish by copy-paste.
- Confidence: confirmed for the code change; the exact customer-visible effect of the default text depends on which bracket the owner picks.
- Suggested fix: direction only. Make the "kept with the order" wording the default in both languages; delete or retire the PRIV-1 owner decision and the Finding section as history; correct the YOUR CONSENT bullet and rows 10 and 11.
- Live step implied: publishing the corrected text is a CLAUDE.md §5 action.
- Fixed since the pinned commit: partly. The code defect is fixed (`20261023120000`, applied). The document got a note (current `:643-654`) but its default text and analysis are not corrected.

### F-DLG-07-S1-003 PRIV-5 (gap PG-27) says the order-first payment path is open to any signed-in caller; `place_customer_order` has refused online orders since 2026-11-14

- Severity: medium
- Aspect: Documentation truth (X17), stale decision input
- Where: `docs/legal/PRIVACY_POLICY_CARD_PAYMENTS_DRAFT.md:51-55`, `:563-573` ("Re-check: the path is open without any old build"), `:679-694` (PRIV-5), `:747-755` (owner decision 5), `:874-885` (unverified item 9), `:895`; unchanged in the current tree
- Effective: yes
- What is wrong: the draft asks the owner whether to close the path by refusing `online` in `place_customer_order`, and says the HOW LONG line's "payments made in the app" hedge exists because any signed-in caller can create an unpaid online order and pay it order-first. `20261012120000_cancelled_orders_guard` already does exactly that and is in the pinned tree: it refuses an online order, asked for or resolved from the default, with hint `online_orders_use_checkout`. The gaps register marks PG-27 "LIVE since 2026-11-14 17:27:37 UTC". `payment-initiate` still serves an order id, so the code path remains, but no new payable online order can be created through the customer API, and `begin_payment_attempt` refuses a cancelled one (the three July rows). The draft's decision 5 half and the third `[OWNER DECISION: PRIV-5 ...]` bracket (the shorter wording) are therefore already answerable.
- Evidence: draft `:563-565` "Re-check: the path is open without any old build. Live `place_customer_order` is executable by `authenticated` ... and accepts `online` whenever `online_payment_enabled` is on". Pinned `supabase/migrations/20261012120000_cancelled_orders_guard.sql:341` "4. place_customer_order places no online order (PG-27)", `:374-379` `if lower(nullif(btrim(coalesce(p_payment_method, '')), '')) = 'online' then raise exception using errcode = 'P0001', message = 'Card payment orders cannot be placed here...', hint = 'online_orders_use_checkout'`. `docs/readiness/20261113-card-payments-gaps.md:163` "**LIVE since 2026-11-14 17:27:37 UTC** (`20261012120000` applied ... ledger row 117".
- How to reproduce or confirm: read the migration's section 4 and its closing verification; local call of `place_customer_order(..., 'online')` on the chain clone should raise P0001. Not run.
- Impact: low in effect (the default wording stays true) but the owner is asked to decide, and to apply a migration, for a change already live; it also overstates a current exposure in a document that feeds a legal decision.
- Confidence: confirmed (migration text and ledger). The live state is repository-recorded, not read.
- Suggested fix: direction only. State that PG-27 is closed; keep the order bound only for the 3 July rows and legacy builds.
- Live step implied: none.
- Fixed since the pinned commit: no (the code fix pre-dates the pinned commit; the document was never updated).

### F-DLG-07-S1-004 The refund-behaviour paragraph says cancelled paid orders are refunded by hand; since 2026-11-19 they are refunded automatically

- Severity: low
- Aspect: Documentation truth (X17), refund behaviour
- Where: `docs/legal/PRIVACY_POLICY_CARD_PAYMENTS_DRAFT.md:506-513`; also `:756-761` (owner decision 6, "stays open"); unchanged in the current tree
- Effective: yes
- What is wrong: "Refund triggers and timings (automatic only for a paid order that never reached the POS after the customer's resends; cancellation and duplicate payments refunded by hand ...)". `20261018120000_refund_cancelled_paid_orders` is in the pinned tree and records the owner's 2026-11-19 decision "do the auto refund": a paid card order that is cancelled is refunded automatically, in full, and "the hand procedure ... is retired". Only duplicate payments stay by hand. The privacy text itself ("make any refund") does not depend on it, so no customer text is wrong; the rationale a reader relies on is.
- Evidence: draft `:507-508` quoted above. Pinned `supabase/migrations/20261018120000_refund_cancelled_paid_orders.sql:1-9` "a cancelled paid card order is refunded automatically, in full ... The hand procedure (refund it in Moyasar's dashboard) is retired from the moment this file is applied. Duplicate payments stay by hand". Current `CLAUDE.md:89` "A cancelled paid card order is therefore refunded automatically, and staff must not also refund it by hand". Ledger row 123 "Applied (live version 20261119...)".
- How to reproduce or confirm: read the three sources; no run needed.
- Impact: an operator or drafter relying on this paragraph would double-refund (once by hand, once by the worker) a cancelled paid order.
- Confidence: confirmed.
- Suggested fix: direction only. Correct the parenthesis; close or update owner decision 6.
- Live step implied: none.
- Fixed since the pinned commit: no.

### F-DLG-07-S1-005 Row 1 says customer checkout is refused in TEST mode; since 2026-11-18 a function secret lifts the refusal

- Severity: low
- Aspect: Documentation truth (X17)
- Where: `docs/legal/PRIVACY_POLICY_CARD_PAYMENTS_DRAFT.md:472` (row 1); unchanged in the current tree
- Effective: yes
- What is wrong: "The payment row is enabled in TEST mode, and `payment-initiate` refuses customer checkout in TEST mode (`docs/PAYMENTS.md` §3)". `PAYMENT_ALLOW_TEST_CHECKOUT` (exactly the string `true`) lets a customer pay a real order with Moyasar test keys and test cards; it was added in #493 on 2026-11-18, before the pinned commit, and `docs/PAYMENTS.md` §3 documents it. The draft is written as if the refusal were unconditional, which is the reason it gives for online payment being safely "off". The secret's value is not readable from the repository.
- Evidence: draft `:472` quoted above. Pinned `supabase/functions/payment-initiate/index.ts:26-31` "The one exception is the testing-phase switch PAYMENT_ALLOW_TEST_CHECKOUT (exactly 'true'; _shared/paymentTestCheckout.ts), which must be unset before card payments go live". `_shared/paymentTestCheckout.ts:25` `return Deno.env.get(PAYMENT_ALLOW_TEST_CHECKOUT_ENV) === 'true'`. Pinned `docs/PAYMENTS.md:405` heading "The testing-phase switch: `PAYMENT_ALLOW_TEST_CHECKOUT`" and `:442` "Cancelling a paid one refunds it through Moyasar with the TEST key".
- How to reproduce or confirm: read the three sources. Whether the secret is set: unknown (Phase 7).
- Impact: low for the text; it feeds F-DLG-07-S1-001 (test-card payments may already be real orders in the kitchen).
- Confidence: confirmed (code); suspected for live effect.
- Suggested fix: direction only. Qualify row 1.
- Live step implied: none.
- Fixed since the pinned commit: no.

### F-DLG-07-S1-006 Row 9 describes a Lazywait call that no longer exists, in the present tense, with citations that cannot resolve

- Severity: low
- Aspect: Documentation truth (X17), history presented as current
- Where: `docs/legal/PRIVACY_POLICY_CARD_PAYMENTS_DRAFT.md:480` (row 9), `:898` (fix log 4)
- Effective: yes (the paragraph is in the current document too)
- What is wrong: row 9 starts correctly ("the separate call described next was removed that day") but then explains the published words "can also receive" with: "It is sent only while the POS holds the order (`:46`), and on every confirmation of the payment ... the only caller is `moyasarVerify.ts:485`". At the pinned commit `pushLazywaitOnlinePayment` is defined nowhere outside tests (search below), `paymentSync.ts:46` is a comment about `runAfterResponse`, and `moyasarVerify.ts:485` is a closing brace. The published sentence stays accurate for a different reason: the same amount, card type, last four digits and Moyasar payment id now travel on the ticket (`posOrderPayments`, `order_payments`). One nuance is not in the sentence: for an Apple Pay payment the POS label is "APPLE PAY - MADA" (`posPaymentNames`), so the POS learns the wallet, not only the card type. "your card's type (such as mada or Visa)" does not say so.
- Evidence: pinned `supabase/functions/_shared/paymentSync.ts:1-12` "The separate update-online-payment call that lived here was removed on 2026-11-19 (owner: "remove it"): Lazywait accepted it and recorded nothing." Search `grep -rn pushLazywaitOnlinePayment supabase/functions --include=*.ts` excluding tests returns nothing in either tree; the search was first checked on the pre-removal name in the draft's own text and on `updateOnlinePayment` (found at `lazywaitApi.ts:926`, no caller). `posPaidFlag.ts:111-146` builds `names`, `amount`, `Card_Type`, `Card_Number` (masked last four), `Approval_No`, `transaction_uuid`; no customer name, phone or address.
- How to reproduce or confirm: the search above; read `posOrderPayments`.
- Impact: low. A reader cannot tell which sentences describe today's code; the disclosure itself is adequate.
- Confidence: confirmed.
- Suggested fix: direction only. Move the call's description to a clearly marked history note and add the Apple Pay label to the disclosure decision.
- Live step implied: none.
- Fixed since the pinned commit: no.

### F-DLG-07-S1-007 About half of the `path:line` citations do not resolve at the pinned commit, and the sibling drafts are cited by names that no file has

- Severity: low
- Aspect: Documentation truth (X17), reference integrity (PLAN 5.8: every `path:line` reference resolves)
- Where: `docs/legal/PRIVACY_POLICY_CARD_PAYMENTS_DRAFT.md` rows 1-3, 6, 8, 9 and the Finding section: `:472-474`, `:477`, `:480`, `:523-531`, `:553`, `:556`, `:628`; names at `:919-921`, `:909` (fix log re-check)
- Effective: yes
- What is wrong: the citations were taken on 2026-11-13 against `04eb351`; later commits (#493, #494, #501, #508) moved the code. Citation (pinned line) against what is there (pinned line):
  - `apps/mobile/src/app/payment/checkout.tsx:156` (`source={{ uri: checkoutUrl }}`) is `hitSlop={8}`; the source is at `:168`. `:179-187` and `:187` (`enableApplePay`) land in `onLoadEnd`; it is at `:205`.
  - `supabase/functions/payment-initiate/index.ts:34-35` ("no language field") is a comment about the minimum; the sentence is at `:36-39`. `:49` is `try { body = ...`; the language read is `:53`. `:73-91` is the start of the legacy flow at `:77-95`. `:263` and `:265-266` are inside `buildInvoicePayload` arguments; `referenceOrder` is `:267` and the return URLs `:269-270`. `:456` and `:529` (`description: 'Spicy Meal order'`) are `:482` and `:558`. `:395-458` is no longer the order-first block.
  - `apps/mobile/src/features/checkout/CheckoutScreen.tsx:770-789` is loyalty comments; `payments.initiateSession` is at `:923`. `apps/mobile/src/services/api.ts:474` is `PaymentVerifyResult`; `initiateSession` is `:487`.
  - `supabase/functions/_shared/moyasar.ts:728-730`, `:732-736`, `:740`, `:742-769` (the sanitizer) land in the webhook-secret helpers; the sanitizer is `:766-830` (`lastFourOf` `:773`, "Drops the BIN, tokens, the payer IP" `:781`, `sanitizeMoyasarPayment` `:783`).
  - `moyasarVerify.ts:332-333`, `:306-310`, `:485`, `:524`: the sanitized payment is written at `:313-324`, the card columns at `:356-361` and `:398-400`, `:496-497`; `:485` and `:524` are a brace and a webhook log row.
  - `payment-refund/index.ts:235-241` ("sent at") is a `finalize_order_refund` call; the Moyasar POST is `:257-262`.
  - Resolved correctly: `payment-initiate/index.ts:19-23`; `payment.ts:6` and `:45-55`; `20260709140000_payment_methods.sql:26,167,186`; `moyasar.ts:6-17`, `:124`, `:336-354`, `:373-386`; `moyasarRefund.ts:261`; the four `payment-webhook/index.ts` ranges; `20261003120000_moyasar_only_payments.sql:306,313,405-406`; `20260919120000_security_audit_db_hardening.sql:88`; `20260712160000_checkout_sessions.sql:84-85`; `account-delete-process/index.ts:28` and `:109-135` at the pinned commit; `order-intake/index.ts:307-320`; `RELEASE_CHECKLIST.md:164-166`; `lazywaitApi.ts:926`; `PaymentDetails.tsx:91`; `moyasarHttp.ts:133`, `:165-180` and `:20-37` (`:26-29` is `:29-30`).
  - The names `payment_policy.md`, `terms_conditions.md`, `store_answers.md`, `cancellation_refund_policy.md`, `product_gaps.md` and `proxy_comparison.md` (lines 909, 919-921) are the drafter's scratch names; the committed files are `docs/legal/PAYMENT_POLICY_CARD_PAYMENTS_DRAFT.md`, `docs/legal/TERMS_CONDITIONS_CARD_PAYMENTS_DRAFT.md`, `docs/store/CARD_PAYMENTS_STORE_ANSWERS_DRAFT.md`, `docs/legal/CANCELLATION_REFUND_POLICY_CARD_PAYMENTS_DRAFT.md` and `docs/integrations/Moyasar_Static_IP_Proxy.md`; no `product_gaps` file exists (the gaps register is `docs/readiness/20261113-card-payments-gaps.md`).
  - The status block (`:3-8`) says the draft was re-checked "as they stood between 22:42 and 22:53 UTC" on 2026-11-13, but the body also carries edits dated 2026-11-14 (`:480`), 2026-11-17 (`:657-659`) and 2026-11-19 (`:480`); a reader cannot tell which statements were re-checked on which date.
- Evidence: `sed -n` of each cited range in both trees (the lines quoted above are what is printed); `grep -n "enableApplePay\|uri: checkoutUrl" apps/mobile/src/app/payment/checkout.tsx` gives `168` and `205` in both trees (the search was first run on a string known to be present, `hitSlop`, at `:156`).
- How to reproduce or confirm: the `sed` and `grep` commands above.
- Impact: low. The substantive claims behind these citations were checked and hold (sanitizer fields, invoice body, deletion path); only the pointers are wrong. The cost is that a counsel or owner reviewer cannot follow the evidence trail as written.
- Confidence: confirmed.
- Suggested fix: direction only. Re-anchor by symbol name rather than line number, or add the commit the numbers were read at.
- Live step implied: none.
- Fixed since the pinned commit: partly. The current tree re-anchors only the three `account-delete-process` citations.

### F-DLG-07-S1-008 Row 2 says the app "refuses any URL that is not https on `moyasar.com`"; the code upgrades `http` to `https`

- Severity: info
- Aspect: Documentation truth (X17)
- Where: `docs/legal/PRIVACY_POLICY_CARD_PAYMENTS_DRAFT.md:473` (row 2); `supabase/functions/_shared/moyasar.ts:381-383`
- Effective: yes
- What is wrong: `customerCheckoutUrl` rejects a host that is not `moyasar.com` or a subdomain, and rejects userinfo, a port, or any scheme other than http or https; an `http:` URL is rewritten to `https:` (`:382`), not refused. The customer-facing text depends on the host rule, which is accurate.
- Evidence: `moyasar.ts:381-383` `if (host !== 'moyasar.com' && !host.endsWith('.moyasar.com')) return null; if (url.protocol === 'http:') url.protocol = 'https:'; if (url.protocol !== 'https:' || url.username || url.password || url.port) return null;` Identical in both trees.
- How to reproduce or confirm: read the function.
- Impact: none for customers.
- Confidence: confirmed.
- Suggested fix: direction only. Say "upgrades or refuses".
- Live step implied: none.
- Fixed since the pinned commit: no.

### F-DLG-07-S1-009 The default WHAT WE COLLECT full-section text reproduces a location sentence that `OWNER_ACTIONS.md` §43 records as inaccurate, with no `[OWNER DECISION]` bracket on it

- Severity: low
- Aspect: Documentation truth (X17), legal promise against behaviour, publishing hazard
- Where: `docs/legal/PRIVACY_POLICY_CARD_PAYMENTS_DRAFT.md:240-243`, `:251` (English), `:356-357`, `:366` (Arabic), `:587-608` (overlap with §43); unchanged in the current tree
- Effective: yes
- What is wrong: the proposed full section carries v2.3's "Device location: your location, only while you are choosing a delivery point on the map, and only if you allow it." `OWNER_ACTIONS.md` §43 records that the app also uses the location on the pickup tab (nearest branches) and at checkout (far-pin warning), so the sentence is false today. The draft says to keep §43's line "if" it is carried in the same session, as prose, and warns that pasting the full section "would undo §43". The gate at `:50` ("Every `[OWNER DECISION: …]` bracket must be settled and removed before the session") cannot catch this because the location line has no bracket. A copy-paste of the full section as written publishes a known inaccuracy, or reverts §43's correction if that is live.
- Evidence: draft `:251` quoted above; `OWNER_ACTIONS.md:3966-3972` (§43) "v2.3 says the device location is used *"only while you are choosing a delivery point on the map"*. The app also uses it on the pickup tab, to list the nearest branches, and at checkout"; the uses exist in code: `apps/mobile/src/features/order/OrderTypeSelectScreen.tsx` and `CheckoutScreen.tsx` import `expo-location` (search `grep -rln "expo-location\|getCurrentPositionAsync" apps/mobile/src`, which also finds the known positive `LocationPickerMap.tsx`).
- How to reproduce or confirm: the search above.
- Impact: a legal document that misdescribes location use, if published from this draft alone. §43 treats it as an existing, separately tracked gap, so this is a publishing-process hazard, not a new defect.
- Confidence: confirmed.
- Suggested fix: direction only. Put the location line behind its own bracket in both languages, or reference §43 as a blocking decision.
- Live step implied: publishing is a CLAUDE.md §5 action.
- Fixed since the pinned commit: no.
