# MCA-02 findings: mobile cart suggestions, home menu, banners

Package files, all read in full from disk at the pinned tree, each blob
recomputed with `git hash-object` and equal to `ledger.tsv`:
`apps/mobile/src/features/cart/suggestionState.test.ts` (1-200, 201-387),
`suggestionState.ts` (1-200, 201-423), `suggestionStore.ts` (1-160),
`useCartSuggestions.ts` (1-159),
`apps/mobile/src/features/menu/BannerCarousel.tsx` (1-193),
`HomeMenuScreen.tsx` (1-340, 341-686), `bannerFetchOwnership.test.ts` (1-84).

Method. Lenses §5.1 on every line and §5.5. Callers and counterparts followed
and read at the cited lines: `store/CartProvider.tsx:60-95` (the only
`noteCartAdd` caller), `store/CatalogProvider.tsx:225-293`
(`refreshAvailability`), `store/AuthProvider.tsx:149-157` (`signOut`),
`lib/storageKeys.ts`, `lib/useNavigationLatch.ts`,
`lib/navigationLatch.test.ts:97-104`, `services/api.ts:126-132`
(`catalog.banners`), `lib/mappers.ts:21-31`, `types/models.ts:56-63`,
`features/cart/SuggestionStrip.tsx:44-58`, `i18n/rtl.ts:1-20`,
`app/(tabs)/_layout.tsx:69-73`, the console's
`src/components/admin/BannerManagementPanel.tsx:280-303`, and
`supabase/migrations/20260712130000_homepage_banners.sql:27-28`.

Executed locally only:

- `vitest run --root apps/mobile src/features/cart/suggestionState.test.ts src/features/menu/bannerFetchOwnership.test.ts`:
  2 files, 43 tests, all pass.
- Read-only catalog queries on `sma_chain_template` (no clone was needed,
  nothing was written): `pg_policies` and grants for `homepage_banners`,
  `information_schema.columns` for it, and `pg_get_functiondef` of
  `is_staff()`.
- Two mutants of the banner ownership test, built on copies in the session
  scratchpad (outside the repository) and deleted afterwards (F-MCA-02-006).
- `git status` confirmed nothing outside `results/` changed.

Trust boundary (§5.5). No price, total, discount or loyalty figure is
computed for the server in this package. Shown to the customer and computed
or held on the device: `cart.subtotal` in the cart bar
(`HomeMenuScreen.tsx:527`), the delivery fee from the stored order context
(`HomeMenuScreen.tsx:366-367`), and the product card prices from the catalog.
All three are display only; the order is priced by the server's
`place_order` / `compute_order_snapshot` (read in the DBM packages). The
suggestion model uses `cartSubtotal` only to rank cards
(`useCartSuggestions.ts:108`).

No critical or high finding.

### F-MCA-02-001 A banner tap can push the product screen twice

- Severity: low
- Aspect: navigation, double-submit
- Where: `apps/mobile/src/features/menu/BannerCarousel.tsx:122-125`,
  `:172`
- Effective: yes
- What is wrong: the banner's `onTap` calls `router.push` directly. Every
  other navigation on the same screen goes through `useNavigationLatch`
  because a double press pushed a duplicate screen. The banner was left out,
  and the latch tests do not cover it.
- Evidence: `BannerCarousel.tsx:123`
  `if (b.actionType === 'product' && b.actionValue) router.push(`/product/${b.actionValue}`);`.
  Compare `HomeMenuScreen.tsx:85-87` "Choose, Change and the cart bar each
  pushed a duplicate screen on a double press. Only the navigation is
  latched" and `:308`, `:347`, `:516`, which all wrap `router.push` in
  `guardNavigation`. `lib/navigationLatch.test.ts:97-104` asserts those three
  and nothing about `BannerCarousel.tsx`; `grep -in banner
src/lib/navigationLatch*.ts` finds nothing. The same grep for
  `HomeMenuScreen` finds the test at `:97`, so the search term works.
- How to reproduce or confirm: on a device build with one product banner,
  double-tap the banner quickly, then press Back: a second copy of the
  product screen is underneath.
- Impact: any customer who double-taps a product banner gets two stacked
  product screens and has to press Back twice. Nothing is written to the
  server.
- Confidence: likely. The code path is certain. That expo-router 58 `push`
  stacks a duplicate is what the screen's own comment at `:85-86` records,
  and it was not re-measured on a device.
- Suggested fix: accept a `guardNavigation` callback as a prop (or call
  `useNavigationLatch` in the carousel), and add the banner to
  `navigationLatch.test.ts`.
- Live step implied: next EAS build.

### F-MCA-02-002 The console offers a "Category" banner action that the app ignores

- Severity: low
- Aspect: correctness, operator-facing behaviour
- Where: `apps/mobile/src/features/menu/BannerCarousel.tsx:124`, `:170`;
  `src/components/admin/BannerManagementPanel.tsx:289-302`;
  `supabase/migrations/20260712130000_homepage_banners.sql:27-28`
- Effective: yes
- What is wrong: an administrator can save a banner with tap action
  "Category" and a category id. The customer app treats it as `none`: the
  `Pressable` is disabled and nothing happens on tap. The console does not
  warn about this. `action_value` is also free text in the database, with no
  uuid check, and the app puts it unescaped into the route path.
- Evidence: `BannerCarousel.tsx:124` `// 'category' / 'none' -> no navigation
(kept intentionally simple).`; `:170`
  `const tappable = banner.actionType === 'product' && !!banner.actionValue;`.
  The console at `BannerManagementPanel.tsx:290` has
  `<option value="category">{isRTL ? 'فئة' : 'Category'}</option>` and a
  "Category ID" field at `:297`. The migration at `:27-28` has
  `action_type text not null default 'none' check (action_type in ('none', 'category', 'product'))`
  and `action_value text`.
- How to reproduce or confirm: on a local stack, create a banner in the
  console with action Category, then open the customer app home screen and
  tap it.
- Impact: a campaign banner meant to open a category is dead in the app, and
  the administrator gets no signal. A mistyped product id opens a product
  screen for an id that does not exist.
- Confidence: confirmed by reading both sides. The product screen's handling
  of an unknown id is in another package and was not checked here.
- Suggested fix: either implement the category action (scroll the menu to
  that section) or remove the option from the console. Validate
  `action_value` as a uuid on write.
- Live step implied: next EAS build if the app changes; a console deploy if
  the option is removed.

### F-MCA-02-003 Banners are fetched once per app session, so an expired banner stays on screen

- Severity: low
- Aspect: correctness, freshness
- Where: `apps/mobile/src/features/menu/BannerCarousel.tsx:57-67`;
  `HomeMenuScreen.tsx:100-104`, `:140`; `BannerCarousel.tsx:3-4`
- Effective: yes
- What is wrong: `useHomeBanners` fetches inside a `useEffect` with `[]`
  dependencies. It runs once when `HomeMenuScreen` mounts, and that screen is
  the `index` tab, which stays mounted. The screen refreshes availability on
  every focus (`:100-104`) and the provider does so on every foreground
  (`CatalogProvider.tsx:290`), but neither re-reads banners. RLS filters
  `starts_at`, `ends_at` and `is_active` when the request runs, not when the
  banner is shown. So a banner that expires or is switched off while the app
  is open stays visible and tappable until the process restarts, and a new
  banner does not appear. The header comment "RLS returns only active,
  in-window rows" (`:4`) is true at fetch time only. It is also true only for
  anon and customer callers: `homepage_banners_select_staff` (`is_staff()`,
  admin or accountant at AAL2) returns every row, and the client selects
  `is_active, starts_at, ends_at` (`services/api.ts:130`) but filters on
  none of them.
- Evidence: `BannerCarousel.tsx:59-66`
  `useEffect(() => { let alive = true; catalog.banners()… }, []);`. The local
  template `pg_policies` for `homepage_banners` returns
  `homepage_banners_select_public|{anon,authenticated}|SELECT|(is_active AND ((starts_at IS NULL) OR (starts_at <= now())) AND ((ends_at IS NULL) OR (ends_at >= now())))`
  and `homepage_banners_select_staff|{authenticated}|SELECT|is_staff()`.
  `app/(tabs)/_layout.tsx:69-70` declares `Tabs` / `Tabs.Screen name="index"`
  with no `unmountOnBlur`-style option.
- How to reproduce or confirm: on a local stack, open the app, set a shown
  banner's `ends_at` to the past, switch tabs and come back: the banner is
  still there.
- Impact: customers can keep seeing an offer banner after it has ended. The
  server would still refuse an expired promotion, so the customer is misled
  but not charged wrongly.
- Confidence: likely. That the tab stays mounted is React Navigation's
  documented default and was not observed on a device.
- Suggested fix: re-fetch banners in the same focus and foreground refresh,
  or filter the window client-side against `now` as a second check.
- Live step implied: next EAS build.

### F-MCA-02-004 Banners are silent to screen readers and rotate without a pause

- Severity: low
- Aspect: accessibility
- Where: `apps/mobile/src/features/menu/BannerCarousel.tsx:100-110`,
  `:172-180`
- Effective: yes
- What is wrong: `BannerImage` has no `accessibilityLabel`, although each
  banner carries `titleEn` and `titleAr` (`types/models.ts:58-59`, mapped in
  `lib/mappers.ts:25-26` and never read in this file). VoiceOver and TalkBack
  reach a tappable product banner as an unnamed "button". The carousel also
  auto-advances every 4 s for as long as the home tab is focused. It has no
  pause control, ignores the reduce-motion setting (nothing in `apps/mobile`
  calls `isReduceMotionEnabled`), and a timed advance can scroll the carousel
  while the customer is swiping it.
- Evidence: `:172`
  `<Pressable onPress={() => onPress(banner)} disabled={!tappable} style={{ width, height }} accessibilityRole={tappable ? 'button' : 'image'}>`,
  with no label. `:102-108` sets up an interval with `ROTATE_MS = 4000`
  (`:48`). `grep -rn "ReduceMotion" apps/mobile/src` finds nothing. The same
  grep for `AccessibilityInfo` finds `PhoneOtpLogin.tsx:21`, so the search
  works.
- How to reproduce or confirm: turn on VoiceOver or TalkBack on a device and
  focus the banner.
- Impact: screen-reader users cannot tell what a banner offers. Users
  sensitive to motion have no way to stop the rotation (WCAG 2.2.2).
- Confidence: confirmed from source. Device behaviour was not observed.
- Suggested fix: label each banner with `pick(titleEn, titleAr)`, pause
  rotation under reduce motion and while the carousel is being touched, and
  reset the interval after a manual swipe.
- Live step implied: next EAS build.

### F-MCA-02-005 The banner carousel is not mirrored in Arabic

- Severity: low
- Aspect: bilingual, RTL
- Where: `apps/mobile/src/features/menu/BannerCarousel.tsx:139-155`
- Effective: yes
- What is wrong: the app deliberately does not call `I18nManager.forceRTL`
  (`i18n/rtl.ts:5-6`), so each horizontal scroller has to mirror itself. The
  category chip strip does (`HomeMenuScreen.tsx:428`, `:441-447`:
  `row-reverse` plus `scrollToEnd` in RTL), and so does the suggestion rail
  (`SuggestionStrip.tsx:51-54`). The banner carousel does neither. In Arabic
  the banners and dots run left to right and auto-advance leftward, against
  the reading direction of the rest of the screen.
- Evidence: `grep -n "isRTL\|rtl" BannerCarousel.tsx` returns nothing. The
  same grep on `HomeMenuScreen.tsx` finds `:68` and `:428`, so the search
  works.
- How to reproduce or confirm: switch the app to Arabic with two or more
  active banners.
- Impact: a cosmetic and direction inconsistency for Arabic-reading
  customers.
- Confidence: likely. It was not observed on a device.
- Suggested fix: apply the same RTL pattern as `SuggestionStrip` and map the
  index from the mirrored offset.
- Live step implied: next EAS build.

### F-MCA-02-006 Two regressions the banner-ownership test claims to prevent pass it

- Severity: low
- Aspect: tests
- Where: `apps/mobile/src/features/menu/bannerFetchOwnership.test.ts:46-53`,
  `:62-70`
- Effective: yes
- What is wrong: (a) The "called at component scope, not inside the JSX"
  check anchors on `screenCode.indexOf('return <View')`. That string first
  occurs in `ItemSeparator` (`HomeMenuScreen.tsx:535`), not in the main
  render, which is written `return (` followed by a newline and `<View`
  (`:326-327`). Every position in the screen precedes `ItemSeparator`, so the
  assertion cannot fail for a hook moved into the JSX. (b) The "carousel does
  not fetch" check looks only for `catalog.banners(`. A carousel that ignores
  its prop and calls `useHomeBanners()` itself (the deferred-fetch bug the
  file exists to stop) passes.
- Evidence: a Node probe on the comment-stripped source reported
  `return <View at stripped line 491 "\nfunction ItemSeparator() {…"` and the
  main return at stripped line 285. Mutant A added
  `const own = useHomeBanners(); banners = own;` at the top of
  `BannerCarousel`. Mutant B replaced the screen's hook call with one inside
  an IIFE in the main JSX. Each was run with `vitest run --root <scratch
copy>`, and each reported `Tests  5 passed (5)`.
- How to reproduce or confirm: copy the three files to a scratch directory,
  apply either mutant, and run the suite there.
- Impact: the test gives false assurance for the regression it documents. No
  runtime effect today.
- Confidence: confirmed.
- Suggested fix: anchor on the `HomeMenuScreen` function's own top-level
  `return (`, and assert that the carousel body contains no
  `useHomeBanners(` call.
- Live step implied: none.

### F-MCA-02-007 The suggestion profile survives sign-out and account deletion

- Severity: low
- Aspect: data, session and storage
- Where: `apps/mobile/src/features/cart/suggestionStore.ts:45-58`, `:90-113`;
  `apps/mobile/src/lib/storageKeys.ts:21`
- Effective: yes
- What is wrong: the profile under `spicymeal.suggestions` (decayed add
  counts per product and category, and category co-occurrence) is
  device-wide and is never removed. `signOut` (`AuthProvider.tsx:149-157`)
  and the deletion screen's `finish` (which calls `signOut`,
  `DeleteAccountScreen.tsx:150`) leave it in place. A second account signed
  in on the same phone gets cart suggestions ranked on the first account's
  basket history, and a deleted account's purchase pattern stays on the
  device.
- Evidence: `grep -rn "AsyncStorage.removeItem\|multiRemove\|AsyncStorage.clear" apps/mobile/src`
  outside tests returns only `pendingSessionStore.ts:44` and
  `secureSessionStorage.ts:50`, which shows the search finds removals. The
  only other uses of `SUGGESTIONS_STORAGE_KEY` are the set and get at
  `suggestionStore.ts:57` and `:94`.
- How to reproduce or confirm: on a device, add items as account A, sign
  out, sign in as B, add one item and open the cart. The suggestions reflect
  A's history.
- Impact: small. It holds no identity, prices or order ids (as the docblock
  at `suggestionState.ts:9-12` says, confirmed), but it is behavioural data
  that outlives an erasure request and is visible, as ranking, to the next
  account on a shared phone.
- Confidence: confirmed for persistence. Whether the cart and order context
  keys behave the same way belongs to other packages.
- Suggested fix: clear the key, and reset the in-memory `cache`, on account
  deletion at least, and decide whether to do the same on sign-out.
- Live step implied: next EAS build; possibly a privacy-policy sentence.

### F-MCA-02-008 A hook comment claims a write-safety role that the store already provides

- Severity: info
- Aspect: truth of comments
- Where: `apps/mobile/src/features/cart/useCartSuggestions.ts:53-54`
- Effective: no
- What is wrong: "Load-bearing: a write that fires before the read resolves
  would persist EMPTY_STATE over the customer's real profile." No such write
  can happen whatever the hook does. `enqueue` queues every event until
  `hydrated` (`suggestionStore.ts:71-87`) and starts hydration itself, and
  `scheduleWrite` runs only after hydration. The hook's gate decides when the
  slate is ranked (`ready`), not whether a write is safe.
- Evidence: `suggestionStore.ts:72-86` `if (hydrated) { applyEvent(event); scheduleWrite(); return; } … queue.push(event); … if (!hydrating) void hydrateSuggestions()`.
- How to reproduce or confirm: read both files.
- Impact: a future maintainer may keep or "fix" the wrong layer.
- Confidence: confirmed.
- Suggested fix: reword the comment so it says the gate exists so that
  ranking reads the real profile.
- Live step implied: none.

### F-MCA-02-009 The store's queue, replay and self-start logic has no test

- Severity: low
- Aspect: tests
- Where: `apps/mobile/src/features/cart/suggestionStore.ts:71-113`
- Effective: yes
- What is wrong: the file says it is "untested by vitest BY CONSTRUCTION —
  which is exactly why it must stay thin" (`:4-5`). It now holds a bounded
  queue with drop-oldest (`:80`), self-starting hydration (`:86`), replay
  sorted by timestamp (`:103`), and a failed read that is treated as an empty
  profile (`:96`). Once the empty profile is written back, it replaces the
  stored one. None of this is exercised. `grep -rn suggestionStore apps/mobile/src --include=*.test.ts`
  finds no test. The same grep for `suggestionState` finds
  `suggestionState.test.ts`, so the search works.
- Evidence: as quoted.
- How to reproduce or confirm: run the grep.
- Impact: a regression in replay order or the cap would go unnoticed. The
  data is disposable by design (`suggestionState.ts:25-30`), so the worst
  case is worse ranking.
- Confidence: confirmed.
- Suggested fix: inject storage and clock, or mock AsyncStorage in vitest,
  and test enqueue-before-hydrate, the cap and the replay order.
- Live step implied: none.

### F-MCA-02-010 Three suite comments claim more than their assertions check

- Severity: info
- Aspect: tests, truth of comments
- Where: `apps/mobile/src/features/cart/suggestionState.test.ts:69-71`,
  `:148`, `:240-241`
- Effective: no
- What is wrong: `:70-71` says NaN and Infinity "arrive as the strings or
  nulls" and the test covers them, but the payload at `:72` contains only
  negative numbers. `:148` says "the heaviest are the ones kept", but only
  the count is asserted. `:240-241` credits the newcomer's survival to "the
  ascending-key tie-break". It is the eviction exemption
  (`suggestionState.ts:266-270`) that keeps it, and the tie-break would also
  have kept it, so the test cannot tell the two apart.
- Evidence: as quoted.
- How to reproduce or confirm: remove the `protect` argument at
  `suggestionState.ts:266-270`. The test at `:229` still passes, and the one
  at `:322` fails.
- Impact: none at runtime.
- Confidence: confirmed by reading. The mutant was not run.
- Suggested fix: add string and null weights to `:72`, assert the heaviest
  key survives at `:148`, and fix the attribution at `:240-241`.
- Live step implied: none.

### F-MCA-02-011 recordAdd does not apply the key-length limit that parse applies

- Severity: info
- Aspect: correctness, consistency
- Where: `apps/mobile/src/features/cart/suggestionState.ts:230-243`,
  `:311-313`
- Effective: no
- What is wrong: `parseSuggestionState` drops any key longer than
  `MAX_KEY_LEN` (96). `recordAdd` stores `productId` and `categoryId` of any
  length; only the pair key is checked (`:256`). An over-long id would be
  ranked in memory for the session and then silently dropped on the next
  launch.
- Evidence: `:239` `p[productId] = …` and `:242` `c[categoryId] = …`, with
  no `usableKey`. Compare `:337` and `:352` `if (!usableKey(key)) continue;`.
- How to reproduce or confirm: call `recordAdd` with a 200-character
  `productId`, serialise, parse: the row is gone.
- Impact: none today, because ids are 36-character uuids.
- Confidence: confirmed.
- Suggested fix: apply `usableKey` in `recordAdd` and `recordImpressions`.
- Live step implied: none.

## What could not be verified

- Device behaviour (duplicate push, tab stays mounted, RTL scroll direction,
  screen-reader output). No device or simulator was used, so F-001, F-003,
  F-004 and F-005 rest on source and documented framework defaults.
- How the product screen handles an unknown `action_value` id (another
  package).
- Whether `ProductCard` disables Add when the branch is closed, and
  `buildMenuSections` / `needsChoice` (MCA-03 and design-system packages).
- `HomeMenuScreen.tsx:43` re-exports `ProductCard`, and its only importer is
  the development route `app/dev-preview.tsx:29`. Whether that route is
  unreachable in a production build is for the dev-route package.
