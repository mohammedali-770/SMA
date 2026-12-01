# DLG-10 findings

Package: `docs/store/LISTING_COPY.md` (230 lines), read in full, lines 1 to 230. The current tree (`50a2241`) differs from the pinned file in one place only: the C-CASH table row at line 32 gained a "Flagged 2026-11-24" sentence. Every other line is byte-identical. Checked against the mobile code, `push-dispatch`, `LOYALTY.md`, `GO_LIVE_READINESS.md`, `OWNER_ACTIONS.md`, `PLAY_STORE_SUBMISSION.md` and `CLAUDE.md`, with the Arabic and English compared bullet by bullet. The claims are in `results/notes/claims/DLG-10.md`.

No critical or high finding. Twelve findings: one medium, nine low, two info. The listing has not been published, so none of the false claims has reached a customer yet.

### F-DLG-10-001 The "Payment" text says cash only, while the document itself records online payment as switched on

- Severity: medium
- Aspect: documents (§5.8, store promises against behaviour); payments
- Where: `docs/store/LISTING_COPY.md:133-134` (Arabic full), `:175-176` (English full), `:205` and `:219` (release notes), claim row `:32`
- Effective: yes (the text is false whenever `online_payment_enabled` is true; live value is a Phase 7 read)
- What is wrong: The four "Payment" lines promise cash only. The same file says at `:48` "Read live 2026-11-19 04:22 UTC: `online_payment_enabled` is TRUE ... so C-CASH is false today". The mobile checkout offers card when that switch is on (`apps/mobile/src/features/checkout/CheckoutScreen.tsx:224` uses `payment.onlineEnabled`). Nothing in the file marks the four text blocks as blocked. An owner pasting the fenced blocks publishes a false factual claim, which the file itself calls "a policy matter" (`:26-27`).
- Evidence: `LISTING_COPY.md:175` "Payment", `:176` "Cash on pickup at the branch, or cash on delivery"; `:48-50` quoted above.
- How to reproduce or confirm: read the three line ranges above; Phase 7 read of `app_settings.online_payment_enabled`.
- Impact: Play listing out of step with the app and with the privacy policy and Data Safety answers it is cross-checked against, if published before the text is rewritten.
- Confidence: confirmed for the text and the app code; the live value is the document's own reading and was not re-read.
- Suggested fix: put a "DO NOT PUBLISH while online payment is on" banner above the Payment blocks, or keep a second text variant ready (`store/CARD_PAYMENTS_STORE_ANSWERS_DRAFT.md` holds drafts).
- Live step implied: none for the document; publishing is an owner action.
- Fixed since the pinned commit: partly. `auditcur3/docs/store/LISTING_COPY.md:32` now flags that the condition fails (and points to `OWNER_ACTIONS.md` §65); the four text blocks are unchanged.

### F-DLG-10-002 One paragraph says the copy is still true, the next says it is false today

- Severity: low
- Aspect: documents (contradiction inside one document)
- Where: `docs/store/LISTING_COPY.md:40-46` against `:48-54`
- Effective: yes
- What is wrong: `:43-45` says "The switch was off on 2026-11-11 (read-only), so the copy below is still true and is **not changed here**", in the present tense. `:48` says the switch is TRUE and C-CASH false today. The first paragraph is history, but it is not marked as superseded, so a reader who stops at it concludes the copy is safe.
- Evidence: the two quoted passages.
- How to reproduce or confirm: read lines 40-54.
- Impact: a reader skimming paragraph one misses the warning in paragraph two.
- Confidence: confirmed.
- Suggested fix: mark the 2026-11-11 paragraph "superseded by the reading below" or merge the two.
- Live step implied: none.
- Fixed since the pinned commit: no (`auditcur3/docs/store/LISTING_COPY.md:40-54` unchanged).

### F-DLG-10-003 "My Orders keeps every past order" is false above twenty orders

- Severity: low
- Aspect: documents (store promise against behaviour); mobile
- Where: `docs/store/LISTING_COPY.md:123` (Arabic), `:165` (English); behaviour at `apps/mobile/src/features/orders/ordersRefresh.ts:13`, `apps/mobile/src/services/api.ts:383`, `apps/mobile/src/features/orders/OrdersScreen.tsx:29`
- Effective: yes
- What is wrong: The list loads `orders.listWithItems(ORDERS_PAGE_LIMIT)` once, and the constant is 20, and the screen calls it once (`OrdersScreen.tsx:29`); `grep -c "loadMore\|hasMore" OrdersScreen.tsx` returns 0, but those terms were not tested on a known positive, so "no paging" rests on reading the load function, not on that grep. A customer with 21 or more orders cannot reach the oldest in the app.
- Evidence: `ordersRefresh.ts:13` `export const ORDERS_PAGE_LIMIT = 20;`; `api.ts:383` `listWithItems: async (limit = 20) =>` with `.limit(limit)` at `:389`; listing `:165` "My Orders keeps every past order with its itemised invoice".
- How to reproduce or confirm: read the three locations. A live check would need an account with more than 20 orders, which was not done.
- Impact: small today, grows with repeat customers; the data export still returns all orders.
- Confidence: likely (code read, not run).
- Suggested fix: reword to "your recent orders", or add paging.
- Live step implied: a listing edit; a code fix would need an EAS build.
- Fixed since the pinned commit: no (`auditcur3` `ordersRefresh.ts:13` and `api.ts:389` unchanged).

### F-DLG-10-004 "Itemised invoice" against the app's own statement that its receipt is not the VAT invoice

- Severity: low
- Aspect: documents (store promise against behaviour); legal wording
- Where: `docs/store/LISTING_COPY.md:123` («مع الفاتورة التفصيلية») and `:165` ("with its itemised invoice"); `apps/mobile/src/i18n/strings.ts:205-206` and `:591-592`; `apps/mobile/src/features/orders/vatInvoiceNote.ts:2-5`
- Effective: yes
- What is wrong: `vatInvoiceNote.ts` says "the app's receipt is not the tax invoice", and the strings tell the customer "Your VAT invoice is issued by the branch and handed to you". The listing promises an "invoice" in the app. In Arabic, «الفاتورة» is also the word the app uses on its receipt button («عرض الفاتورة», `strings.ts:637`), so the app itself uses one word for both.
- Evidence: the quoted lines.
- How to reproduce or confirm: read the three locations.
- Impact: a customer or reviewer may read the listing as promising a tax invoice in the app.
- Confidence: likely; whether it misleads is a wording judgement for the owner.
- Suggested fix: say "receipt" (إيصال) in the listing.
- Live step implied: a listing edit.
- Fixed since the pinned commit: no (`auditcur3` `strings.ts:207` and `:601` still carry the VAT-invoice note).

### F-DLG-10-005 C-EXPORT says the export screen needs the next build; other documents say it is already in the binaries

- Severity: low
- Aspect: documents (stale claim, contradiction between documents)
- Where: `docs/store/LISTING_COPY.md:36`, `:64-67`; `docs/GO_LIVE_READINESS.md:83`
- Effective: yes
- What is wrong: The listing says "the **screen** needs the next EAS build" and "reaches customers only in the next EAS build". `GO_LIVE_READINESS.md:83` says "Corrected 2026-09-16: the build exists ... the screen is **in both binaries**", and that iOS 1.0.0 (27) carries it. The listing was drafted the same day (`:9`) and was not updated. The screen exists in the tree (`apps/mobile/src/features/profile/AccountSettingsScreen.tsx:10,32`).
- Evidence: quoted lines.
- How to reproduce or confirm: read both locations; `git grep -l export_my_data f82cecbe -- apps/mobile/` (cited in `GO_LIVE_READINESS.md:83`, not re-run here).
- Impact: a publisher following the file deletes a true bullet, or checks the wrong build.
- Confidence: likely.
- Suggested fix: restate the condition as "the shipped build contains the export screen" and name how to check it.
- Live step implied: none.
- Fixed since the pinned commit: no (`auditcur3/docs/store/LISTING_COPY.md:36,64` unchanged).

### F-DLG-10-006 The recorded character counts of both full descriptions are wrong

- Severity: low
- Aspect: documents (stale figures)
- Where: `docs/store/LISTING_COPY.md:145` ("1195 characters") and `:187` ("1361 characters")
- Effective: yes
- What is wrong: Counting the fenced blocks as Unicode code points gives 1183 (Arabic) and 1349 (English), each 12 fewer than recorded. The other four counts match (72, 78, 365, 411). The file edit that changed the two full descriptions was not followed by a recount.
- Evidence: a script over the fenced blocks of the pinned file printed `ar 1183`, `en 1349`, `ar 72`, `en 78`, `ar 365`, `en 411` (block indices 4 to 7 and 2 to 3 of the file).
- How to reproduce or confirm: a Python regex over the fenced blocks, `len(block.rstrip('\n'))`.
- Impact: none against the 4000 limit; it shows the "byte-accurate" claim (`:3`) was not rechecked after the last edit.
- Confidence: confirmed.
- Suggested fix: recompute, or drop the counts.
- Live step implied: none.
- Fixed since the pinned commit: no.

### F-DLG-10-007 The listing says the owner chose Moyasar and cites `CLAUDE.md` §6, which says no provider is selected

- Severity: low
- Aspect: documents (contradiction between documents)
- Where: `docs/store/LISTING_COPY.md:32` and `:41`; `CLAUDE.md:111` (pinned) and `auditcur3/CLAUDE.md:120`; `docs/OWNER_ACTIONS.md:4229-4231`
- Effective: yes
- What is wrong: The listing and `OWNER_ACTIONS.md` §47 say the owner decided on 2026-11-11 that Moyasar is the provider, and cite `CLAUDE.md` §6 for it. `CLAUDE.md` §6 still says "The final payment provider has **not been selected**" and "It is not a selection". One of the two is stale. `CLAUDE.md` is the document that defines what the freeze covers.
- Evidence: `CLAUDE.md:111` quoted; `LISTING_COPY.md:41` "the owner chose Moyasar as the payment provider".
- How to reproduce or confirm: read the lines.
- Impact: an agent or owner reading only one document gets the opposite answer about whether payment work is frozen. Cross-reference for the `GOV-03` finding on `CLAUDE.md` §6.
- Confidence: confirmed that they disagree; which is right is the owner's call.
- Suggested fix: update `CLAUDE.md` §6 to record the decision, or soften the listing's wording.
- Live step implied: none.
- Fixed since the pinned commit: no (`auditcur3/CLAUDE.md:120` unchanged).

### F-DLG-10-008 `OWNER_ACTIONS.md` §47.15 tells the owner to change "the new C-CARD" claim, which does not exist here

- Severity: low
- Aspect: documents (broken cross-reference)
- Where: `docs/OWNER_ACTIONS.md:4717`; `docs/store/LISTING_COPY.md:29-38`
- Effective: yes
- What is wrong: §47.15 lists "the listing (C-CASH and the new C-CARD, `store/LISTING_COPY.md`)". The claims table has eight rows and no C-CARD. `grep -n 'C-CARD' docs/store/LISTING_COPY.md` returns nothing; the same grep finds the one known positive in `OWNER_ACTIONS.md:4717`, so the term works.
- Evidence: the grep output.
- How to reproduce or confirm: run that grep on both files.
- Impact: the go-live step has no row to update, so a card-payment claim could be added to the listing without a recorded condition.
- Confidence: confirmed.
- Suggested fix: add the C-CARD row, or correct §47.15.
- Live step implied: none.
- Fixed since the pinned commit: no.

### F-DLG-10-009 English short description says points on "every pickup"; Arabic says points on pickup

- Severity: low
- Aspect: documents (English and Arabic differ)
- Where: `docs/store/LISTING_COPY.md:92` (Arabic) and `:97` (English)
- Effective: yes
- What is wrong: The Arabic is «مع نقاط ولاء على الاستلام» ("with loyalty points on pickup"); the English is "with points on every pickup". "Every" is wrong: per-item exclusion (`products.earns_loyalty_points`), the minimum and the rule that the delivery fee never earns are documented in `docs/LOYALTY.md`; and since the 2026-09-18 earn-on-settlement migration points are credited on delivery or settlement, not on placing the order (see `F-DLG-05-001`).
- Evidence: the two lines.
- How to reproduce or confirm: compare the lines; read `docs/LOYALTY.md`.
- Impact: slight overstatement in the English short description, the first text a customer reads.
- Confidence: confirmed for the difference; the overstatement is a wording judgement.
- Suggested fix: drop "every".
- Live step implied: none.
- Fixed since the pinned commit: no.

### F-DLG-10-010 Release notes are pinned to "the first release, versionCode 2", but later builds exist

- Severity: low
- Aspect: documents (stale reference)
- Where: `docs/store/LISTING_COPY.md:193`; `docs/OWNER_ACTIONS.md:3508-3521`; `docs/PLAY_STORE_SUBMISSION.md:62`
- Effective: yes
- What is wrong: The notes are labelled for `v1.0.0` versionCode 2 and say "الإصدار الأول". `OWNER_ACTIONS.md` records Android versionCode 3, then 4 (commit `9db239ed`), as superseding builds with the customer half of per-size closing and card-payment code since. The listing does not say which build it describes, so the bullets (and the cash-only line) may not match the build actually shipped.
- Evidence: quoted lines.
- How to reproduce or confirm: read the three locations.
- Impact: low; release notes are re-checked at submission.
- Confidence: likely.
- Suggested fix: record the build the notes were written for and the rule for choosing a newer one.
- Live step implied: none.
- Fixed since the pinned commit: no.

### F-DLG-10-011 Arabic wording is inconsistent inside the drafted text

- Severity: info
- Aspect: documents (Arabic quality)
- Where: `docs/store/LISTING_COPY.md:106` against `:111`; `:106` against the app's «منذ 1997» (`apps/mobile/src/components/Logo.tsx:51`)
- Effective: yes
- What is wrong: «سندويتشات» (`:106`) and «ساندويتش» (`:111`) spell the same word two ways in one text. «من 1997» is used where the app says «منذ 1997». The file already says the Arabic has had no native read (`:11`), so this is recorded, not argued.
- Evidence: the lines. Bullet counts match in every section (4/4, 3/3, 2/2, 3/3, 1/1, 1/1, 1/1, 2/2) and in the release notes (6 and a payment line each).
- How to reproduce or confirm: read the lines.
- Impact: cosmetic.
- Confidence: confirmed.
- Suggested fix: native read before pasting.
- Live step implied: none.
- Fixed since the pinned commit: no.

### F-DLG-10-012 What the listing leaves out

- Severity: info
- Aspect: documents (store promises, consent, data collected)
- Where: `docs/store/LISTING_COPY.md:130-132` (sign-in), `:121-123` (notifications)
- Effective: yes
- What is wrong: Nothing stated is false, but three facts a reviewer may weigh are absent: sign-in works only for Saudi mobile numbers (`docs/GO_LIVE_READINESS.md:98`, "WhatsApp OTP to a Saudi mobile only"); promotional notifications are on by default after the OS permission is granted (`CLAUDE.md` §7); and the app uses device location for nearest branches and delivery pins (`apps/mobile/app.json:19`). The consent screen and the privacy policy are where those are disclosed; the listing is not required to repeat them.
- Evidence: quoted locations.
- How to reproduce or confirm: read them.
- Impact: none today.
- Confidence: confirmed that they are absent.
- Suggested fix: owner decision whether to mention Saudi-only sign-in.
- Live step implied: none.
- Fixed since the pinned commit: no.
