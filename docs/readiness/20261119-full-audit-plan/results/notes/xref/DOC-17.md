# Cross-references from DOC-17

- `docs/OWNER_ACTIONS.md:1922` carries the same fail-open reviewer-number query as `RELEASE_CHECKLIST.md:356` (F-DOC-17-001). The owning package must fix both. `auth.users.phone` is stored without a plus (`20260806120000_erasure_phone_normalization.sql:17,23`).
- `docs/OWNER_ACTIONS.md:119-123` still says the refund worker is expected inactive until step 47.16, while 47.16 (`:4765`) is marked DONE 2026-11-19. Same staleness as F-DOC-17-002.
- The POS-erasure gap (F-DOC-17-004) and the checkout-sessions retention gap (F-DOC-17-005) belong to cross-cutting audit X06 (privacy); the current RoP already records them.
- `20261018120000_refund_cancelled_paid_orders.sql:112-114` says the refund job was switched on 2026-11-19 but its header also says "NOT APPLIED TO PRODUCTION"; the apply state is a Phase 7 read.
- `RB:104-106` ("no SQL-standard bodies") is true today; any future `begin atomic` function would make `pg_depend` see calls and invalidate the paragraph.
