# MOR-03 findings: mobile order receipt views, refresh policy and receipt gate

Package files, all read in full from disk at the pinned tree (blobs recomputed
with `git hash-object` and equal to `ledger.tsv`; line counts equal):
`apps/mobile/src/features/orders/ordersRefresh.ts` (1-130),
`receiptGate.test.ts` (1-98), `receiptGate.ts` (1-34),
`vatInvoiceNote.test.ts` (1-48), `vatInvoiceNote.ts` (1-19),
`view/ConfirmationHero.tsx` (1-77), `view/OrderCard.tsx` (1-150),
`view/OrderWaitingView.tsx` (1-196), `view/ReceiptBody.tsx` (1-187),
`view/ReceiptRow.tsx` (1-66), `view/Skeletons.tsx` (1-102),
`view/confirmationTone.ts` (1-29).

Method. Lenses §5.1 on every line and §5.5. Executed locally only:
`vitest run` on `receiptGate.test.ts`, `vatInvoiceNote.test.ts` and the
neighbouring `ordersRefresh.test.ts` (3 files, 36 tests, all pass);
`vitest run apps/mobile/src/theme/paletteBinding.test.ts` (passes);
`tsc --noEmit -p apps/mobile/tsconfig.json --noUnusedLocals` filtered to this
package; WCAG contrast of every `TONE_COLOR` foreground on its tint, computed
with a scratch script outside the repository. Callers and dependencies read
for context: `ReceiptScreen.tsx`, `OrdersScreen.tsx`, `orderConfirmation.ts`,
`loyaltyEarnState.ts`, `lib/mappers.ts`, `types/db.ts`, `types/models.ts`,
`i18n/strings.ts`, `design-system/generated/tokens.ts`, `theme/palette.ts`,
`theme/paletteBinding.test.ts`, `design-system/ui/Chip.tsx`,
`supabase/functions/order-intake/index.ts`. No database was needed: nothing in
this package calls an RPC or a query; every figure it renders comes from an
`Order` already mapped by `lib/mappers.ts`. `git status` after the runs shows
no change outside `results/`.

No critical or high findings.

### F-MOR-03-001 The receipt hero groups the Resend button, its error and the refund status into one accessibility element, so VoiceOver cannot reach the only way to resend an order

- Severity: medium
- Aspect: accessibility, failure
- Where: `apps/mobile/src/features/orders/view/ConfirmationHero.tsx:30` (`<View style={styles.wrap} accessible accessibilityLiveRegion="polite" accessibilityLabel={…}>`), `:66` (Resend `Button` and `resendError` text inside that View), `:67` (refund status block inside that View); `ConfirmationHero`
- Effective: yes (shipped client code)
- What is wrong: the hero's root `View` is `accessible`, which in React Native makes it a single accessibility element that groups its children. On iOS its descendants are not separately focusable by VoiceOver, and the group itself has no `onPress`. The Resend order `Button` (`:66`) is a descendant, so a VoiceOver user cannot focus or activate it. The group's `accessibilityLabel` (`:30`) is built from the branch number, the title and the body only, so the resend error text and the refund status (`:67`, "Refund status: Refund pending / Refunded / Refund failed") are never announced either. `accessibilityLiveRegion` is an Android-only prop, so on iOS nothing announces a change. The body text tells the customer to act: "Tap Resend order below when you want to try again. Nothing will be resent automatically." (`:18-19`). The sibling waiting view shows the intended pattern: its accessible `center` View (`OrderWaitingView.tsx:84-91`) holds no control, and its only button sits outside it (`:132-136`).
- Evidence: `ConfirmationHero.tsx:30` and `:66-67` as quoted. `grep -n "accessib" branchNumberCard.test.ts cancelledOrderWiring.test.ts` returns nothing, so no test covers the hero's accessibility tree.
- How to reproduce or confirm: on an iOS device or simulator with VoiceOver on, open the receipt of an order in `branch_failed_retry_available` or `unpaid_branch_failed_retry_available` (`src/dev/OrderFixtures.tsx` renders the hero). Swipe through the elements: the hero is read as one element and the Resend button is never focused. Android TalkBack may still focus the nested clickable child; that needs a separate device check.
- Impact: a blind or low-vision customer whose order did not reach the branch cannot resend it and is not told the refund status. The copy says nothing is resent automatically, so the order stays unsent until they get sighted help or contact the branch.
- Confidence: likely. The grouping semantics of `accessible` on iOS are documented React Native behaviour; a VoiceOver pass on a device would settle it.
- Suggested fix: make only the informational part (logo, number card, pill, body) the accessible group, and render the action block and the refund block as siblings outside it, as `OrderWaitingView` does.
- Live step implied: EAS build.

### F-MOR-03-002 `TONE_COLOR` freezes the light palette and draws status words in the hue colours the repository measured below AA; the dark-mode guard cannot see it

- Severity: low
- Aspect: accessibility, truth of comments, tests
- Where: `apps/mobile/src/features/orders/view/confirmationTone.ts:12` (`import { color } from '../../../design-system/generated/tokens'`), `:16-21` (`TONE_COLOR`), `:23` (comment "so a chip and a hero never disagree"); consumers `view/ConfirmationHero.tsx:24`, `:60-62`, `:67`, and `view/OrderWaitingView.tsx:35`, `:96-102`; guard `apps/mobile/src/theme/paletteBinding.test.ts:26` and `:86-87`
- Effective: yes
- What is wrong: (1) `TONE_COLOR` is built at module scope from the generated `color` object, which `paletteBinding.test.ts:4-8` calls "the canonical LIGHT palette" and says no runtime surface may read directly. The receipt hero pill and the waiting view's "Payment received" pill therefore keep light tints (`infoTint: '#EAF3FD'`, `mintTint: '#E6F6ED'`) in dark mode, although `theme/palette.ts:57-64` defines dark tints. (2) The words on those pills use `fg: color.sky`, `color.mint`, `color.danger` (`:17-20`). `tokens.ts` says of exactly these hues: "as 11.5px pill labels on their own tints they measured 3.01, 3.63 and 4.23:1 (R07#2, 2026-11-12), all under WCAG AA". `StatusPill` was fixed to the inks (`Chip.tsx:59-62`, `mintInk`, `dangerInk`, `skyInk`), and this map was not. Recomputed here: sky on infoTint 3.63, mint on mintTint 3.01, danger on dangerTint 4.23, amberInk on warnTint 5.74. (3) So the comment's promise that "a chip and a hero never disagree" (`:23`) is false: for the same tone the My Orders chip draws `skyInk` on the themed tint, and the hero draws `sky` on the light tint. (4) The guard passes anyway. It walks only `.tsx` files (`paletteBinding.test.ts:26`, `else if (p.endsWith('.tsx'))`), and it skips any `color.` read outside a function (`:86-87`, `if (enclosing === undefined) continue;`), so a module-scope map in a `.ts` file is invisible to it.
- Evidence: the lines quoted; `vitest run apps/mobile/src/theme/paletteBinding.test.ts` prints "Tests 2 passed (2)" on this tree while `confirmationTone.ts:16-21` reads `color.infoTint` and five more light tokens. The contrast figures come from the standard WCAG relative-luminance formula, and three of them reproduce the repository's own measurements.
- How to reproduce or confirm: switch the app to dark theme and open a confirmed receipt and an online-paid waiting window: the pills are light-tinted. Measure pill label contrast in light theme.
- Impact: status labels on the receipt are under AA for low-vision customers in both themes, and look out of place in dark mode. The body sentence below each pill repeats the meaning, so information is not lost.
- Confidence: confirmed for the code, the contrast ratios and the guard gap; the dark-mode appearance is inferred from the token values, not observed on a device.
- Suggested fix: resolve the tone map from `useThemeColors()` at render time and use the ink colours for text; widen the guard to `.ts` files and to module-scope reads.
- Live step implied: EAS build.

### F-MOR-03-003 The fast-poll comment says order-intake stops waiting at 5 s; the constant is 11 s

- Severity: low
- Aspect: truth of comments
- Where: `apps/mobile/src/features/orders/ordersRefresh.ts:25-31` (doc of `RECEIPT_PENDING_POLL_MS`); the same claim in `apps/mobile/src/features/orders/ReceiptScreen.tsx:96-97` (package MOR-02); actual value `supabase/functions/order-intake/index.ts:133`
- Effective: no (comment only)
- What is wrong: the comment says "`order-intake` stops waiting for the POS after SYNC_TIMEOUT_MS (5 s)". The function declares `const SYNC_TIMEOUT_MS = 11_000;` (`order-intake/index.ts:133`), and its own header says "RE-CUT THIS TO 5 s once a build carrying both client changes is out, not before" (`:129-130`). The rest of the reasoning (fast poll while the number is pending) still holds.
- Evidence: the lines quoted; `_shared/orderIntakeSyncWiring.test.ts:237` pins `const SYNC_TIMEOUT_MS = 11_000;`.
- How to reproduce or confirm: read the three locations side by side.
- Impact: a maintainer sizing the poll window could reason from a timeout that is not in force.
- Confidence: confirmed.
- Suggested fix: name the current value, or refer to the constant without a number.
- Live step implied: none.

### F-MOR-03-004 The receipt-gate test claims "every other state" but lists 12 of the 15; the three cancelled-refund states are never checked

- Severity: low
- Aspect: tests
- Where: `apps/mobile/src/features/orders/receiptGate.test.ts:17-33` (`it('shows the page at once for every other state', …)`); union at `apps/mobile/src/features/orders/orderConfirmation.ts:10-39`
- Effective: yes
- What is wrong: `others` is a hand-written `CustomerOrderState[]` of 12 states. The union has 16 members, so 15 besides `sending_to_branch`: it also contains `cancelled_refund_pending`, `cancelled_refunded` and `cancelled_refund_failed` (`orderConfirmation.ts:36-38`), which the list omits. A change to `awaitingBranchNumber` that returned true for a cancelled-refund state would put a cancelled order behind the "keep the app open" window and pass this test. Any state added later is skipped in the same way. This is the same defect shape as F-MOR-02-003 in a different suite.
- Evidence: the list at `:18-31` and the union members at `orderConfirmation.ts:11-38`. The suite runs and passes, so the loop at `:32` executes over the 12 listed states only.
- How to reproduce or confirm: change `receiptGate.ts:27` to `return state === 'sending_to_branch' || state === 'cancelled_refund_pending';` in a scratch copy and run the suite: it still passes.
- Impact: a regression that hides a cancelled order's refund status behind the waiting window would not be caught. Current behaviour is correct.
- Confidence: confirmed by reading; the mutant was reasoned, not run.
- Suggested fix: derive the list from an exhaustive source (for example the keys of the presentation table, or a `Record<CustomerOrderState, true>`).
- Live step implied: none.

### F-MOR-03-005 The pending loyalty row reads "Loyalty points once delivered" on pickup orders, which are the only orders that earn

- Severity: low
- Aspect: bilingual copy, correctness
- Where: `apps/mobile/src/features/orders/view/ReceiptBody.tsx:161-169` (`ReceiptBody`); string `apps/mobile/src/i18n/strings.ts:269` (`loyaltyPointsOnDelivery: 'Loyalty points once delivered'`) and `:642` (`'نقاط الولاء عند التسليم'`); state from `apps/mobile/src/features/orders/loyaltyEarnState.ts`
- Effective: yes
- What is wrong: any non-forfeited, non-credited earn state renders `t('loyaltyPointsOnDelivery')`. Loyalty is pickup-only while `loyalty_pickup_only` is on (`CLAUDE.md` §8 records it on by default), so the orders that carry points are pickup orders, and the English label promises points "once delivered" for an order the customer collects. The status value `delivered` is reused for pickup completion (F-MOR-02-004). The label is also shown for an online order already `delivered` but unpaid (`loyaltyEarnState` returns `pending`), where "once delivered" is already in the past and the server will not credit later (F-MOR-02-001). The Arabic «عند التسليم» ("on handover") fits both fulfilment types better than the English.
- Evidence: the lines quoted.
- How to reproduce or confirm: render `ReceiptBody` with `{orderType:'pickup', status:'preparing', loyaltyPointsEarned:64}`; the row reads "+64 Loyalty points once delivered".
- Impact: confusing copy for the customers who actually earn points; no points are lost.
- Confidence: confirmed.
- Suggested fix: choose the label by `orderType` ("once collected" for pickup), or use neutral wording such as "once your order is complete".
- Live step implied: EAS build.

### F-MOR-03-006 My Orders cards with no branch number are titled "My Orders", and the card and the receipt print the branch number two different ways

- Severity: low
- Aspect: correctness, accessibility, duplicate rule
- Where: `apps/mobile/src/features/orders/view/OrderCard.tsx:20-23` (`visibleBranchNumber`), `:47`, `:53` (`OrderCard`); `view/ConfirmationHero.tsx:25-29`
- Effective: yes
- What is wrong: (1) The card title is `{branchNo ?? t('orderHistory')}` (`:53`), and `orderHistory` is "My Orders" / «طلباتي» (`strings.ts:260`, `:634`). Every order without a branch number (pending payment, not sent, delivery with no POS step, cancelled before sync) is titled "My Orders" inside the My Orders list. The accessibility label uses a different fallback, `t(confirmation.titleKey)` (`:47`), so a screen reader hears something other than what is shown. (2) `visibleBranchNumber` strips a leading `#` and adds one back (`:22`), while the hero prints the POS string verbatim and explains why: "stripping the '#' would print something the cashier cannot match against their system" (`ConfirmationHero.tsx:25-28`). If the POS ever returns "10" rather than "#10", the list says "#10" and the receipt says "10". The two rules for one value disagree.
- Evidence: the lines quoted.
- How to reproduce or confirm: render `OrderCard` with an order whose `lazywaitOrderNumber` is null; the title reads "My Orders". Render with `lazywaitOrderNumber: '10'` and compare with `ConfirmationHero` for the same order.
- Impact: a meaningless card title for orders still in progress or failed; a possible mismatch between list and receipt. Nothing is lost.
- Confidence: confirmed for the code; whether Lazywait ever returns an unprefixed number is unknown (the hero comment says it returns "#1", "#10").
- Suggested fix: fall back to a real descriptor (date, branch, or the state title) and use the same value for the label; use `orderDisplayNumber` in both places.
- Live step implied: EAS build.

### F-MOR-03-007 The slow waiting window promises "We will let you know as soon as it is confirmed", which depends on push the customer may not have

- Severity: low
- Aspect: truth of copy, failure
- Where: `apps/mobile/src/features/orders/view/OrderWaitingView.tsx:79-80`, `:127-129` (`OrderWaitingView`); strings `apps/mobile/src/i18n/strings.ts:390` and `:755`
- Effective: yes
- What is wrong: after 30 s the window says "Your order is safe. We will let you know as soon as it is confirmed, and you can follow it in My Orders." The only channel that could "let you know" outside the app is push (`pos_confirmed` and the other POS-outcome pushes, `CLAUDE.md` §7). Push is consent-gated: a customer who chose "Not now" or denied the OS prompt receives nothing. `ordersRefresh.ts:33-36` itself treats push as "a channel that is allowed to fail" and refuses to depend on it. The in-app path (the receipt replacing the window) works only while the app stays open, which the slow copy no longer asks for.
- Evidence: the lines quoted.
- How to reproduce or confirm: with notifications denied, place an order whose POS sync is slow, wait 30 s, leave the app; no notice arrives.
- Impact: a customer may leave expecting a notification that never comes, and not learn of a later POS failure until they reopen My Orders.
- Confidence: confirmed for the copy and the dependency; how often POS sync exceeds 30 s is unknown.
- Suggested fix: make the promise conditional on notification permission, or point only to My Orders.
- Live step implied: EAS build.

### F-MOR-03-008 ConfirmationHero.tsx is partly machine-compressed, and the ledger classed it as text

- Severity: low
- Aspect: maintainability, audit tooling
- Where: `apps/mobile/src/features/orders/view/ConfirmationHero.tsx:16-24`, `:30`, `:66-67`, `:70-77`
- Effective: yes
- What is wrong: `manualFlowBody`, the component's first statement block and the style factory are written as single lines with no spaces. Lines 17, 18 and 19 are 409, 481 and 419 characters long, above the 400-character threshold §2.1 uses for `compressed`, yet `ledger.tsv` gives the file kind `text`. Other compressed files carry a finding of their own (F-MOR-02-007, F-MAU-01-005). The file mixes this with normally formatted JSX and long explanatory comments, which is why the classifier may have missed it.
- Evidence: `awk '{ if (length($0)>200) print FNR": "length($0)}'` prints `17: 409`, `18: 481`, `19: 419` among nine lines over 200 characters.
- How to reproduce or confirm: run the `awk` above on the file.
- Impact: review of the bilingual customer copy in `manualFlowBody` and of the accessibility wiring at `:30` and `:66` is harder than it needs to be; F-MOR-03-001 sits on one of these lines.
- Confidence: confirmed.
- Suggested fix: format the file with the repository's Prettier config in a separate change.
- Live step implied: none.

### F-MOR-03-009 Dead imports in five view files, an unused style, and a skeleton shaped like a removed badge

- Severity: info
- Aspect: dead code, truth of comments
- Where: `view/ConfirmationHero.tsx:6` (`type as typeScale`), `:77` (`badge` style); `view/ReceiptBody.tsx:17` (`StyleSheet`), `:21` (`color`), `:25` (`orderDisplayNumber`); `view/ReceiptRow.tsx:9` (`StyleSheet`), `:12` (`color`); `view/Skeletons.tsx:13` (`StyleSheet`), `:15` (`color`), `:8-10` and `:69` (`disc`, 76 × 76); `ReceiptSkeleton`
- Effective: no
- What is wrong: `tsc --noUnusedLocals` reports `typeScale`, `StyleSheet`, `color` and `orderDisplayNumber` as never read in these files (plus the usual unused `React` default imports). `ConfirmationHero`'s `badge` style (76 × 76 disc) has no consumer; the hero now leads with `<Logo hero />` (`:35`). `ReceiptSkeleton` still draws a 76 × 76 disc (`Skeletons.tsx:96-99`) and the file says skeletons are "shaped like the real layouts on purpose" (`:8-10`), so the skeleton matches a hero layout that no longer exists. The unused `color` imports are worth removing because the generated `color` object is the light palette that `paletteBinding.test.ts` exists to keep out of components.
- Evidence: `tsc` output lines `ReceiptBody.tsx(17,10)`, `(21,10)`, `(25,1)`, `ReceiptRow.tsx(9,10)`, `(12,10)`, `Skeletons.tsx(13,10)`, `(15,10)`, `ConfirmationHero.tsx(6,45)`, each "TS6133 … is declared but its value is never read".
- How to reproduce or confirm: `node_modules/.bin/tsc --noEmit -p apps/mobile/tsconfig.json --noUnusedLocals` from `apps/mobile`.
- Impact: none at runtime.
- Confidence: confirmed.
- Suggested fix: remove the imports and the style; reshape the skeleton hero to the logo plus pill.
- Live step implied: none.

## What could not be verified

- VoiceOver and TalkBack behaviour of F-MOR-03-001 on a device; no simulator was run.
- Dark-mode rendering of F-MOR-03-002 on a device; inferred from token values.
- Whether Lazywait ever returns an order number without a leading `#` (F-MOR-03-006).
- The claim at `ordersRefresh.ts:28-29` that the `pos_confirmed` push is "data-free and only navigates when TAPPED" was not traced through `push-dispatch` and the notification handler.
- The Arabic strings hard-coded through `pick()` in `ConfirmationHero.tsx:17-19`, `OrderCard.tsx:71-92` and `ReceiptBody.tsx:47-59` read correctly to this auditor but have not had a native read.
