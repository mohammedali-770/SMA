# DLG-04 cross-references for other packages

- `apps/mobile/src/i18n/strings.ts:406-410` (pinned) carries a comment saying
  "No refund is promised: whether a cancelled card order is refunded
  automatically is an open owner decision", directly above strings that promise
  an automatic refund (`oc_cancelled_refund_pending_body`, line 412). The owner
  decided on 2026-11-19 (`20261018120000` header). Comment is stale; for the
  string-table package.
- `docs/ORDER_INTEGRITY_WATCHDOG.md:186-189` is cited by the refund draft as the
  place where `REFUND_STUCK` is "not implemented"; the same document now
  defines R18 at line 97 and 225. The refund draft is stale, not the watchdog
  document (see F-DLG-04-003).
- `docs/legal/TERMS_CONDITIONS_CARD_PAYMENTS_DRAFT.md` (DLG-08) is the sibling
  whose TC-1 the refund draft answers with D14. The auditor of DLG-08 should
  compare D14's "do not use for any reason" with the terms draft's wording.
- `docs/legal/PAYMENT_POLICY_CARD_PAYMENTS_DRAFT.md` (DLG-06) quotes this
  draft's old line 10; the refund draft says so itself at lines 395-400.
- `docs/readiness/20261113-card-payments-gaps.md` PG-13 ("Cancelling a paid card
  order refunds nothing", its line 143) is stale against `20261018120000`.
