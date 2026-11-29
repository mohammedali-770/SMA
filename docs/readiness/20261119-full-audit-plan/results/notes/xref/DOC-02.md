# DOC-02 cross-references for other packages

- `docs/APP_STORE_SUBMISSION.md:900-924` and `:570-576` still say card payment
  is off and cash only; the 2026-11-24 read in `docs/PAYMENTS.md` says it is on.
  The store-form packages (`DOC-*` for `PLAY_STORE_SUBMISSION.md`,
  `store/LISTING_COPY.md`) should check the same condition (OWNER_ACTIONS 65).
- `supabase/functions/payment-initiate/index.ts` (EFP) has a testing-phase switch
  `PAYMENT_ALLOW_TEST_CHECKOUT`. Documents that call TEST checkout "refused"
  (`docs/ARCHITECTURE.md:472`) omit it. Phase 7: is the secret set today.
- `docs/APP_STORE_SUBMISSION.md:647-651` expects the reviewer test login to be
  removed by a step that lives in `docs/RELEASE_CHECKLIST.md:476`. Whoever
  audits the checklist should confirm that step is verifiable.
- Phase 7 live reads implied: `online_payment_enabled`, `variant_closing_enabled`,
  profile and order counts (A:394, A:753-754), `whatsapp_login_enabled()`.
