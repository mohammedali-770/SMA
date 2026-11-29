# DRF-04 claims register

Claims in the four card-payments reviews and the three generated reference files, each checked against code at three points: `04eb351` (the commit the reviews name), the pin `fe53628` and the tip `50a2241`. "Result" is the status at the commit the review names; the last column says what changed since. "Live" means a claim about Production, which was not read (PLAN.md section 7.2) and is marked unverifiable.

Short forms: PR = `payment_policy.review.md`, PV = `privacy_policy.review.md`, PX = `proxy_comparison_pricing.review.md`, SA = `store_answers.review.md`.

| doc:line | claim | checked against | result | evidence and status since |
| --- | --- | --- | --- | --- |
| PR:27 | `redeemingPoints = redeemPoints && loyaltyChannelOk ? availablePoints : 0` at CheckoutScreen.tsx:415 | file at 04eb351 | true | line 415 matches exactly; at the pin the line moved and is a comment |
| PR:28 | points discount is capped at the order value, previewTotals.ts:132-136 | file at 04eb351; compute_order_snapshot at the pin | true | `loyaltyCap = max(0, subtotal - couponDiscount)`; SQL `least(...)` at the 20260924 migration lines 460-463 |
| PR:29 | zero total settles at once: "Zero-total (fully covered)" in the 20260826 checkout_zero_total_idempotency migration, line 123 | migration file | true | line 123 matches; CheckoutScreen.tsx:777-779 `session.order_id` then receipt |
| PR:33 | app message `payBelowMinimum` says "use fewer points", strings.ts:208 and :569 | strings.ts at 04eb351 | true | both lines match; at the pin the text is "Turn off points for this order, or pay in cash." (lines 228, 610): fixed |
| PR:36-43 | closing the payment page leaves the saved session and blocks the cash path, moyasarVerify.ts:584, pendingSession.ts:79-85, CheckoutScreen.tsx:727-733 | all three at 04eb351 | true | each line matches; at the pin `recoverPendingSession` has an `abandon` hook, used only when the cart changed (pendingSession.ts:208-226), so a same-cart cash order is still blocked: partly fixed (PG-04) |
| PR:42 | invoice expiry 30 minutes, bounded 5 to 60, moyasar.ts:259-260 | moyasar.ts at 04eb351 | true | `Math.min(60, Math.max(5, ...))` |
| PR:66 | server receives masked number, name and payer IP and discards them, moyasar.ts:726-741, :742-768 | moyasar.ts and moyasar.test.ts:647-676 | true | `sanitizeMoyasarPayment` keeps type, company, last_four, message, reference, authorisation, response code, issuer name and country |
| PR:80 | only refund route is moyasarRefund.ts:260-262 | file | true | `buildMoyasarRefundBody` returns `{ amount }` |
| PR:105 | receipt shows only the branch's number, ReceiptScreen.tsx:12-14 | file | true | "The internal SM-... order number is never displayed" |
| PR:129 | web build hides online payment, payment.ts:45-55 | file | true | `onlineSupportedOn` returns `platform !== 'web'` |
| PR:128 | proxy is a CONNECT tunnel, moyasarHttp.ts:26-29 | file | true | comment at lines 24-28 |
| PR:17 | live terms_conditions v2.0 says cash only; OWNER_ACTIONS.md 4173-4189 does not list it | OWNER_ACTIONS.md at 04eb351 | true (doc half); live half unverifiable | section 47.15 lists privacy, payment, cancellation only at that commit; the draft's fix log records that it lists terms since 2026-11-13 |
| PR:133 | live claims: payment row moyasar, enabled, test, SAR, 30 | Production | unverifiable | not read |
| PR:132 | place_order, insert_order_from_snapshot and admin_set_order_status write `earn_pending` | local chain, pin | true | all three bodies match `earn_pending` |
| PR:118 | place_customer_order forwards `p_payment_method` and accepts online | pin | stale | at the pin it refuses an online order (hint `online_orders_use_checkout`); fixed after 04eb351 |
| PV:20 | anonymize_account_data deletes checkout_sessions with no status filter, security_audit_db_hardening.sql:88 | file | true | line 88 matches; FK `payment_records_checkout_session_id_fkey` was ON DELETE CASCADE; at the tip the 20261023 payment_records_retention_and_limits migration sets SET NULL and adds a before-delete trigger (F-DBM-04-001); applied state unknown |
| PV:25 | RECORD_OF_PROCESSING.md:63 "Account deletion does not clear it" is wrong | doc at 04eb351 | true | the sentence is on row 63 of that table |
| PV:60-62 | payment push to Lazywait sends Trans_Amount, Approval_No, Card_Type, paymentSync.ts:62-73 | file at 04eb351 | true | at the pin the call was removed (`paymentSync.ts:9-12`, owner decision 2026-11-19): stale by fix |
| PV:70 | attempts are created with a session and no order, moyasar_only_payments migration lines 306-313 | migration file | true | insert into payment_records with `checkout_session_id` and no `order_id` |
| PV:72 | no job purges sessions or payment records | cron list on the local chain (tip) | true | 12 jobs, none touches checkout_sessions or payment_records |
| PV:99 | cash_payment_enabled enforced in place_order, payment_methods migration lines 26, 167 | not opened | unverifiable here | not re-checked; low weight |
| PV:124 | export_my_data reads no payment table | export_my_data in the chain | stale | the 20261014 export_my_data_payments migration added payment_records; the function now mentions it |
| PV:134-136 | invoice body has no customer field; card number never reaches the server; WebView injects no script, checkout.tsx:153-190 | moyasar.ts:336-354, checkout.tsx | true | `enableApplePay` comment at 177-188 states the library injects nothing |
| PV:145 | account-delete-process counts pending_payment sessions as a blocker, lines 109-116 | file | true | `.eq('status', 'pending_payment')` at line 115 in the review's commit; line 115 at the pin |
| PX:121 | `api.moyasar.com` resolves to two IPv4 addresses and no AAAA | DNS | unverifiable | no network lookup made |
| PX:124 | our code accepts only http and https proxy URLs and drops the path | moyasarHttp.ts:69-73 | true | protocol test, then `${url.protocol}//${url.host}` |
| PX:116 | createHttpClient absent at runtime 1.68.0, present at 1.69.0 | vendor source; moyasarHttp.ts:24 | unverifiable here (vendor tags not fetched); code comment says 1.68.0 | the runbooks agree with 1.69.0; the comment is wrong per F-DLG-02-006 and F-DOC-14-010 |
| PX:20-22,40-57 | Fixie quota stop, QuotaGuard soft limits, SLA text, trial card requirement | vendor pages | unverifiable | external pages, not re-fetched |
| SA:18 | LISTING_COPY.md:126 and :165 point readers at the terms | file at 04eb351 | false | the sentences are at lines 124 (Arabic) and 166 (English); F-DRF-04-001 |
| SA:20 | OWNER_ACTIONS.md:4173-4188 lists privacy, payment, cancellation but not terms | file | true | same lines as PR:17 |
| SA:34-36 | server fetches Moyasar's full payment and keeps scheme, last four, issuer; test drops the BIN, token, name, IP | moyasarVerify.ts:297-298, :331-333, moyasar.test.ts:647-676 | true | lines match |
| SA:43-45 | duplicate payment is recorded, moyasar.ts:930-934, moyasarVerify.ts:144-263 | files | true | `recordDuplicatePayment` comment at 144-148; `selectInvoicePayment` comment at 928-936 |
| SA:48 | attempt expiry set from now(), not capped by the session, migration line 253 | migration file | true | `v_expires := now() + make_interval(mins => greatest(5, least(60, ...)))` |
| SA:57 | without live key and webhook token payment-initiate answers "Online payment is not available", payment-initiate/index.ts:414-416 | file | true | lines 413-417 |
| SA:74 | OWNER_ACTIONS.md:2647-2675 says "A legal correction is two steps, not one" | file at 04eb351 | false (off by 3 lines) | the sentence is at line 2678; F-DRF-04-001 |
| SA:82 | online path has no phone-verified or order-limit check; server_input_bounds lines 61-68 say so | migration; local chain | true | quote at lines 59-69; begin_checkout_session has neither check at the pin and at the tip; PG-17, `results/cross/X03-payments-refunds.md` |
| SA:88 | payment_records FKs are ON DELETE CASCADE | pin migrations | true at the pin; stale at the tip | tip chain: `payment_records_checkout_session_id_fkey` is SET NULL after the 20261023 migration |
| SA:103 | export_my_data says "Everything Spicy Meal holds about you ..." but reads no payment_records | migration line 72 | true then; stale now | wording matches at line 72; the 20261014 migration adds payment records |
| SA:125 | card fields are shown to staff, PaymentDetails.tsx:91 | file | true | `rec.card_scheme`, `rec.card_last_four` at lines 91-92 |
| PR:1-8, PV:1-8, SA:1-8, PX:1-8 | "Every finding is answered in the draft's Fix log" | the four drafts' fix and review logs | true | payment B1-B4, S1-S6, N1-N9; privacy 1-15 and aside; store B1-N11; proxy S1-S8, N1-N11 each have an entry |
| README:26 | `docs:check` is "drift, ownership, and recorded-hash freshness" | package.json, docs.yml:83 | false (incomplete) | four commands run; F-DRF-04-003 |
| README:13-20 | the six linked reference files exist | docs/reference | true | edge-functions, database, testing, environment, ci-and-scripts, app-surface all present |
| app-surface:15 | the file path is the route | returnPath.ts:29-34 | false for group folders | F-DRF-04-005 |
| app-surface:27-29 | dev-fixture, dev-preview, dev-sentry are development only | the three files | true | `__DEV__` gates at dev-fixture:97, dev-preview:81, dev-sentry:31, each redirects to `/` |
| app-surface:68-91 | purpose column is "summarised from each file's header comment" | panel sources, generator | false for 7 of 22 | F-DRF-04-004 |
| ci-and-scripts:17-28 | ten workflows, names, triggers, job contexts | .github/workflows | true | all ten files, `name:` values and `on:` triggers match; eas-build push is tags only |
| ci-and-scripts:34-58 | 23 npm scripts and their commands | package.json | true | all 23 match one for one |
| ci-and-scripts:60-85 | every file in scripts/ is listed | ls scripts | true | 24 entries, 24 rows; three descriptions wrong or missing (F-DRF-04-004) |
