# MCA-02 cross-references

- **Banner fetch (`apps/mobile/src/services/api.ts:126-132`)** selects 11
  columns from `homepage_banners`. All of them exist on the local chain
  template, and `anon` holds SELECT on every column through the table grant.
  `storage_path`, `updated_at` and `updated_by` are not selected. RLS:
  `homepage_banners_select_public` (anon and authenticated, active and in
  window) and `homepage_banners_select_staff` (`is_staff()`, which means
  admin or accountant at AAL2, so it returns every row). The client does not
  filter `is_active` or the window itself (F-MCA-02-003).
- **Console banner editor
  (`src/components/admin/BannerManagementPanel.tsx:289-302`)** offers a
  `category` tap action that the customer app does not implement
  (`BannerCarousel.tsx:124`, `:170`). `action_value` is free text in the
  database (`20260712130000_homepage_banners.sql:28`). For WAD or WCO
  packages: check whether the console's `Field numeric` mangles a uuid
  (F-MCA-02-002).
- **Cart provider (`apps/mobile/src/store/CartProvider.tsx:78`)** is the only
  caller of `noteCartAdd`. It passes `itemsRef.current`, the basket before the
  add, which is what `suggestionStore.ts:126-128` requires.
- **Cart screen (`apps/mobile/src/features/cart/CartScreen.tsx:32`)** is the
  only caller of `useCartSuggestions`. Cart is a stack route
  (`apps/mobile/src/app/cart.tsx`), so the hook's refs reset on every visit.
  The scoring decisions (`eligibleCandidates`, `pickSuggestions`,
  `stillEligible`, `MIN_RENDER`) live in `suggestionScoring.ts`, which
  belongs to another package.
- **Navigation latch tests (`apps/mobile/src/lib/navigationLatch.test.ts:97-104`)**
  pin `HomeMenuScreen`'s three latched pushes. The banner push in
  `BannerCarousel.tsx:123` is not latched and not tested (F-MCA-02-001).
- **Dev route (`apps/mobile/src/app/dev-preview.tsx:29`)** imports
  `ProductCard` through the re-export at `HomeMenuScreen.tsx:43`, and is the
  only importer. Its production reachability is for the dev-route package.
- **Storage keys (`apps/mobile/src/lib/storageKeys.ts:21`)**: no code ever
  removes `spicymeal.suggestions`, on sign-out or on account deletion
  (F-MCA-02-007). The MAU and MCO packages should check the cart and
  order-context keys the same way.
