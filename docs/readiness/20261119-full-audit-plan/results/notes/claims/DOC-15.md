# Claims register: DOC-15 (`docs/PAYMENT_POSTPONEMENT.md`)

Columns: doc line, claim, checked against, result, evidence. Result is true, false, stale, or unverifiable (live state, marked for Phase 7). Pinned and current trees differ in this document only at lines 30-31.

| doc:line | claim | checked against | result | evidence |
| --- | --- | --- | --- | --- |
| 3-14 | Owner chose Moyasar on 2026-11-11; Tap and Geidea code removed on `feat/moyasar-only-20261111`; `PAYMENTS.md` is the starting point | `CLAUDE.md` §6 (pinned), `docs/PAYMENTS.md` | true | CLAUDE.md §6 heading "Payments — Moyasar is the provider (owner decision, 2026-11-11)"; PR 446 named there |
| 30-31 | Document is the authoritative record and supplements the freeze | own banner lines 3-18 | stale (fixed in current tree) | F-DOC-15-005 |
| 70-79 | Listed Tap helpers and panels were deleted; panels, `PaymentWebView*`, `payment-admin-test-return` replace them | file listing of both trees | true | `tap.ts`, `tapVerify.ts`, `tapRefund.ts`, `geidea.ts`, `TapPaymentPanel.tsx`, `tapAdminTest.ts` absent; `payment-admin-test-return` present |
| 87 | `tap-diag-temp`, `tap-return-probe` are payment functions | `supabase/functions` listing | stale | absent from tree; not named in the history note (F-DOC-15-006) |
| 88-89, 492-496 | `moyasar.ts`, `moyasarVerify.ts`, `moyasarRefund.ts`, `MoyasarPaymentPanel.tsx`, `moyasarAdminTest.ts` exist | file listing | true | all present |
| 78-79 | Current file list is the `payments` rule in `ownership.json` | `docs/ownership.json` | true | rule id "payments" present with Moyasar sources |
| 95 | Mobile payment surface paths | `apps/mobile/src` | true | `app/payment/checkout.tsx`, `return.tsx`, `PaymentWebView*.tsx`, `checkoutHandoff*`, `pendingSession*`, `webviewPolicy*`, `lib/payment.ts` present; `paymentFlow*` absent as stated |
| 100-130 | `payment-test-config` gate calls `public.is_admin()` (role and AAL2) through the caller's client | `payment-test-config/index.ts:71`, `adminAuthWiring.test.ts:211-236` | true | `caller.rpc('is_admin')` |
| 125-130 | `adminAuthWiring.test.ts` pins the Tap surface | same test | false now | pins Moyasar calls; asserts Tap absent (F-DOC-15-002) |
| 132-134, 196-199 | Production still runs the role-only gate | `OWNER_ACTIONS.md:4419-4421`, `GO_LIVE_READINESS.md:136` | stale | F-DOC-15-001; live value unverifiable here |
| 136-162 | July bundle of `payment-test-config` carried older `tapVerify.ts` and `lazywait.ts` | deployed bundle | unverifiable | bundle is overwritten; Tap helper deleted; Phase 7 cannot recover it |
| 164-187 | Two of the four 2026-08-23 redeploys were not inspected and are unrecoverable | `OWNER_ACTIONS.md:783` | unverifiable | the document says so itself; sources not recoverable |
| 224-229 | The one live change was `cron.alter_job(... active := false)` on `payment-refund-worker` | `20260729_payment_refund_scheduler.sql` | partly true | job name present at lines 117-120 and 274; the alter itself is a live write recorded only here |
| 233-241 | Post-change state (job id 6, 62 history rows, 23 orders) | live DB | unverifiable | dated 2026-07-29; Phase 7 |
| 246-257 | Five operational crons are active, ids 1-5 | `supabase/migrations` | stale as a count; names true | five names present in migrations; twelve distinct job names now (F-DOC-15-006); ids unverifiable |
| 263-274 | Tap row enabled; function versions v6, v4 and so on | live | unverifiable | history; Tap code removed |
| 276-284 | Refund secret in `secret_config`, not Vault; non-blank unknown | `PAYMENTS.md:58, 76, 879` | stale | settled 2026-11-13, length 64 (F-DOC-15-003) |
| 284 | See `PAYMENTS.md` §6 | `PAYMENTS.md` headings | true | "## 6. Refunds" at line 687 |
| 297-305 | Seven retained payment migrations and their live versions | `supabase/migrations` listing; `docs/MIGRATIONS.md` ledger rows 22, 31, 34, 35, 51, 54, 55 | true | all seven files exist; each live version appears in the ledger row for the same name (versions not repeated here) |
| 316-331 | `classifyRefundResponse()` in `tapRefund.ts` released pending claims for retry | file deleted | unverifiable | history; file removed 2026-11-11 |
| 340-366 | Tap `reference.idempotent` covers refunds, expires after 24 hours | Tap documentation (deleted) | unverifiable | document says "Not confirmed by Tap" |
| 383-399 | Moyasar `given_id` is documented for `POST /v1/payments` only; `GET /v1/payments/{id}` gives `status`, `refunded`, `refunded_at` | `docs/integrations/Moyasar_API_Reference.md` §4 (lines 273-276) | true (as a statement about the reference) | line 275 "`given_id` ... makes `POST /v1/payments` idempotent"; external API itself unverified |
| 394-399 | `resolveRefundFromPayment()` in `moyasarRefund.ts`; `payment-refund` runs it before retry; `refund_ambiguous_needs_review` parks the refund | `moyasarRefund.ts:165-208`, `payment-refund/index.ts:9, 191-205` | true | function and failure code present; called in the worker |
| 420-440 | `withTapCardInterop.js` committed dormant | file listing | stale (deleted) | document's own note at 414-418 says deleted; file absent |
| 451-469 | Resume checklist | `PAYMENTS.md` §7 | superseded, labelled | banner at 444-446 |
| 497 | Moyasar test has ten cases on a 98-migration database | `supabase/tests/moyasar_begin_attempt_test.sql` | stale | 13 numbered cases, two migrations (F-DOC-15-002) |
| 503-513 | Four things keep Moyasar inert | `PAYMENTS.md:52-54`, `CLAUDE.md:304` | stale | migration applied and functions deployed 2026-11-13 (F-DOC-15-001) |
| 524-539 | No card data on our backend; amounts are halalas; webhook carries a shared token, not a signature | `Moyasar_API_Reference.md:120-121, 398`, `moyasar.ts:42-89` | true | `toMinorUnits` with the IEEE-754 comment at lines 72-73; `secret_token` at line 398 |
| 543-554 | `provider_checkout_ref` column added; `begin_payment_attempt` and `begin_session_attempt` provider-generic | `20260824_moyasar_payment_provider.sql:16-38, 69-71` | true | present |
| 585-604 | `payment-test-config` imports `moyasar.ts`, `moyasarVerify.ts` | `payment-test-config/index.ts:5-14` | true | imports present |
| 624-625 | `Moyasar_API_Reference.md` §10a records the consequences | reference headings | true | "## 10a ... (history)" at line 600 |
| 640-642 | Seven open questions in reference §11 | reference line 646 | not counted | section exists; count not re-derived (open-question list not read here) |
| 651-659 | Related-documents table paths resolve | file listing | true | `PAYMENTS.md`, `MIGRATIONS.md`, `ORDER_CONFIRMATION_FLOW.md`, `Moyasar_API_Reference.md`, `PROJECT_STATUS.md` all exist |
| 674-676 | Cash no longer preselected; outage notice removed; new delivery and pickup cash copy; "Choose a payment method" | `CheckoutScreen.tsx:635, 1136-1137`; search for the old sentence | true | old sentence absent (known positive: "Choose a payment method" found); the Arabic `payUnavailable` string is a different, error-state message |
| 687-692 | Picker starts empty | `apps/mobile/src/lib/payment.ts:94-101` | stale | remembered online choice is preselected since 2026-11-19 (F-DOC-15-004) |
| 703-707 | `place_order` falls back to `default_payment_method` then first enabled | `20260924_place_order_variant_availability.sql:205-216` | true | CASE: default online, default cash, then online, then cash |
| 708-711 | Admin caption says default is not preselected | `SettingsPanel.tsx:493-496` | true | caption text present, English and Arabic |
| 712-716 | `payment_outage_mode` untouched; admin banner "operations continue on cash" stays | `SettingsPanel.tsx:535`, `20260709_payment_methods.sql:29` | true | banner text present in Arabic at line 535 |
| 721-725 | `resolveDefaultMethod` and `onlineUnavailableCashOn` deleted | `src/lib/payment.ts`, `apps/mobile/src/lib/payment.ts` | true | appear only in comments (lines 10 and 13) |
| 727-733 | App helpers take the platform; web never offered online; console file unchanged | both `payment.ts` files | true | `onlineSupportedOn(platform)`; console signatures have no platform |
| 734-739 | `clearIfUnavailable(settings, chosen)` returns the pick or null; test asserts no slide to the other method | `payment.ts:57-63`; `src/lib/payment.test.ts` | true | signature true for console copy; app copy has an added platform parameter (stated at 727-733); test at `src/lib/payment.test.ts:37-57` asserts clear-only behaviour |
