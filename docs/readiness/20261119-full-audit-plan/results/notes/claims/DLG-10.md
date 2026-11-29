# Claims checked by DLG-10

Claims in `docs/store/LISTING_COPY.md` (pinned tree), checked against the pinned code and documents. "Phase 7" means the claim is about live state and was not read here.

| doc:line | claim | checked against | result | evidence |
| --- | --- | --- | --- | --- |
| LISTING_COPY.md:31 | C-PICKUP: points earned on pickup orders when `loyalty_pickup_only` is true | `docs/LOYALTY.md:21`, `previewTotals.ts:187-188` | true (live value: Phase 7) | default true; channel check `!pickupOnly \|\| orderType === 'pickup'` |
| :32, :133-134, :175-176, :205, :219 | C-CASH: payment is cash only | `CheckoutScreen.tsx:224`, `LISTING_COPY.md:48` | false while online payment is on | F-DLG-10-001 |
| :32, :41 | the owner chose Moyasar on 2026-11-11 (CLAUDE.md §6) | `CLAUDE.md:111` | false against CLAUDE.md | F-DLG-10-007 |
| :33, :114, :156 | C-VAT: displayed prices include VAT | `TotalsCard.tsx:80-82`, `previewTotals`, `vatLabel.ts` | true | "VAT is a NOTE, not an amount: prices are VAT-inclusive" |
| :34 | C-REDEEM: points redeemed at checkout once 100 whole points fit (SAR 10.00 at 0.10) | `LOYALTY.md:19-20`, `previewTotals.ts:49-55` | true (live values: Phase 7) | min and rate in the doc and the preview |
| :35 | C-DELIVERY: delivery orders reach the POS, live since 2026-08-27 | `CLAUDE.md` §8 | true per CLAUDE.md; not re-measured | not live-read |
| :36, :64-67, :140, :182 | C-EXPORT: the export screen needs the next EAS build | `GO_LIVE_READINESS.md:83`, `AccountSettingsScreen.tsx:10,32` | stale | F-DLG-10-005 |
| :37 | C-NOPROMO: campaigns have no customer UI | `GO_LIVE_READINESS.md:180` (G6) | true per G6 | not re-measured in the app |
| :38, :228-230 | production has 1 active branch of 40; the marketing site says 16 | none in the repository | unverifiable | live data and an external site |
| :4-8 | companion links resolve | `docs/legal/OFFERS_LOYALTY_TERMS_DRAFT.md`, `docs/PLAY_STORE_SUBMISSION.md`, `docs/LOYALTY.md`, `docs/OWNER_ACTIONS.md`, `docs/LAZYWAIT.md`, `docs/DISCOUNTS_CAMPAIGNS.md`, `GO_LIVE_READINESS.md` | true | all exist in the pinned tree |
| :32, :45, :51, :61 | OWNER_ACTIONS §47, §47.15, §47.17, §47.18 | `OWNER_ACTIONS.md:4229,4693,4820,4842` | true | headings exist; the "new C-CARD" it names does not exist (F-DLG-10-008) |
| :34, :56 | gap PG-31 | `readiness/20261113-card-payments-gaps.md`, `previewTotals.ts` | true | PG-31 exists; fixed in the app per the X03 note |
| :75-77, :83-85 | app name max 30 characters; both names are under it | script count | true for the length; the 30 limit is unverifiable here | 10 and 10 characters; Play limit not re-fetched |
| :89, :94, :99 | short description max 80; counts 72 and 78 | script count | true | 72, 78 |
| :103, :145, :187 | full description max 4000; counts 1195 and 1361 | script count | false (counts) | 1183 and 1349 (F-DLG-10-006) |
| :191, :207, :221 | release notes max 500; counts 365 and 411 | script count | true | 365, 411 |
| :193 | first release is v1.0.0, versionCode 2 | `PLAY_STORE_SUBMISSION.md:62`, `OWNER_ACTIONS.md:3508-3521` | stale | later builds 3 and 4 (F-DLG-10-010) |
| :106, :148 | since 1997 | `Logo.tsx:51`, `index.tsx:54` | true | app says "Since 1997" / «منذ 1997» |
| :111, :153 | menu sections: meals, sandwiches, sides, drinks, sauces | categories are imported from the POS | unverifiable | live data (Phase 7) |
| :112, :154 | choose a size or variant; add a note to any item | `ProductDetailScreen.tsx:79,123-124` | true | note state and `cart.addItem(..., note, ...)` |
| :113, :155 | kitchen note on the whole order | `CheckoutScreen.tsx:866,1224`, `strings.ts:180` | true | "Notes for the kitchen" |
| :117-119, :159-161 | saved addresses, map pin, branch open state | `AddressEditScreen.tsx:10`, `OrderTypeSelectScreen.tsx:254` | true | `OpenClosedBadge` shown |
| :122, :164 | an instant notification at each status change: preparing, ready, on the way, delivered | `push-dispatch/index.ts:79-110` | true in substance | copy exists for each; `received` is no longer pushed on order placement (CLAUDE.md §7), `cancelled` has copy |
| :123, :165 | My Orders keeps every past order with its itemised invoice | `ordersRefresh.ts:13`, `vatInvoiceNote.ts:2-5` | false in part | F-DLG-10-003, F-DLG-10-004 |
| :92, :97 | points on pickup / on every pickup | `LOYALTY.md` | false in part (English) | F-DLG-10-009 |
| :126-128, :168-170 | earn on branch pickup; redeem as a discount; balance shown in the profile | `ProfileScreen.tsx:119`, `previewTotals.ts` | true | loyalty card in Profile |
| :131, :173 | sign in with the mobile number over WhatsApp, no password | `PhoneOtpLogin.tsx:2-8` | true; Saudi numbers only is not stated | F-DLG-10-012 |
| :137, :179 | Arabic and English, light and dark | `app.json` (`userInterfaceStyle: automatic`, locales ar and en) | true | config |
| :140, :182 | request a copy of your data or delete your account from inside the app | `AccountSettingsScreen.tsx:32`, `ProfileScreen.tsx` delete row | true | both paths exist |
| :141, :183 | privacy policy at app.spicymeal.com.sa/privacy | `vercel.json:25-26` | true for the route | `/privacy` rewrites to `/legal.html`; live content not read |
| :143, :185 | contact info@spicymeal.com.sa | `src/legal/main.ts:67`, `accountDeletion.ts:11` | true | same address in code |
| :227-229 | `metadata.json` describes the monorepo; `index.html`'s title advertises the POS | `metadata.json:3`, `index.html:18` | true | "Saudi Fast-Food Delivery & POS" |
| :26-27 | Play cross-checks the listing against the Data Safety form and the privacy policy | Google's help pages | unverifiable | not fetched |
