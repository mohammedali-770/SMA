# DLG-02 cross-references

- `moyasarHttp.ts` is the only Moyasar transport; all six call sites use it (X03).
- The refund cron: the document's "inactive" wording versus the current tree's
  "switched on 2026-11-19" is a Phase 7 check (`cron.job`, `payment-refund-worker`).
- Live checks implied: whether the `MOYASAR_PROXY_URL` secret exists, runtime version
  of hosted functions, `20261012120000` in `schema_migrations`.
- Customer-facing documents that name the proxy (`PRIVACY_POLICY_CARD_PAYMENTS_DRAFT.md`
  lines 497-503) are another package (DLG).
