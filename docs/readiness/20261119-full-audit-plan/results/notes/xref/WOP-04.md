# WOP-04 cross-references

- `src/components/ops/callCentre.ts` receives `products` from `AppContext`
  (`src/context/AppContext.tsx:482`, unfiltered `select('*')` at
  `src/lib/api.ts:783`). Under the policy `products_select_inactive_staff`
  (`is_staff()`, admin or accountant at AAL2) an admin's board therefore holds
  delisted products, while a call-centre operator's does not. Packages auditing
  `CallCentreConsole.tsx` and the products policies should read
  F-WOP-04-003 with that in mind.
- `SizeBlockedProduct.earliestReturn` (callCentre.ts:110-114) is computed but
  read by no component at the pinned commit or at `50a2241`; any future render
  of it inherits F-WOP-04-001.
- `CallCentreConsole.tsx:303-304` adds `blockedProducts` and
  `sizeBlockedProducts` into one "items unavailable" number; the two lists can
  hold the same product (F-WOP-04-002).
- `opsRefreshQueue.ts` is used only by `useOpsChangeFeed.ts:62-63`, which calls
  `run()` fire-and-forget, so a queued caller resolving before its refresh runs
  has no consumer that depends on it.
