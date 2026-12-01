# Findings: DLG-08 (legal drafts: location uses, map processor, terms and conditions card payments)

Pinned tree `fe53628` plus plan; "current" is `50a2241`. The only change to these three files since the pinned commit is two lazywait-sync line anchors in the terms draft (re-anchored 2026-11-24 at `99b79d8`).

### F-DLG-08-001 Map-processor correction is still presented as an open draft, and its replacement text re-introduces the sentence that was retracted

- Severity: medium
- Aspect: documentation truth, legal disclosure, operator runbook
- Where: docs/legal/PRIVACY_POLICY_MAP_PROCESSOR_CORRECTION.md:3-9, :11-13, :58-62, :77-105, :137-145
- Effective: yes
- Fixed since the pinned commit: no (file identical at current docs/legal/PRIVACY_POLICY_MAP_PROCESSOR_CORRECTION.md)
- What is wrong: The file says "Status: DRAFT, awaiting owner publication", describes live v2.1 with the Mapbox line, and tells the owner to publish Option A or B and bump to v2.2. That item is closed: GO_LIVE_READINESS.md:343 and OWNER_ACTIONS.md:2604 record `privacy_policy` v2.3 live since 2026-09-16, with Google named and Apple named for the iPhone reverse-geocode. Both options in the file say "the map and address search you use". OWNER_ACTIONS.md says v2.2 carried exactly that wording, was wrong because "there is no address search in either customer channel", and was replaced by v2.3. The file's claim that `apps/mobile/src/lib/googleMaps.ts` and `src/components/MapSearchBox.tsx` use Google Places for customers is also wrong: the first path does not exist (the module is `src/lib/googleMaps.ts`), and `MapSearchBox` is imported only by admin screens. Neither option names Apple. The "precise location" section (:107-135) is a competing replacement for the same Device-location line that the location-uses draft replaces.
- Evidence: map doc :3 `Status: DRAFT, awaiting owner publication.`; :84 `Google — the map and address search you use to choose a delivery location.`; GO_LIVE_READINESS.md:343 `v2.2, half an hour earlier, said "the map and address search", promising Google received something customers cannot send it`; OWNER_ACTIONS.md:2604 `## 34. ~~Privacy policy map sub-processor~~ — CLOSED 2026-09-16`. `ls apps/mobile/src/lib/googleMaps*` returns no such file; `grep -rn MapSearchBox src apps/mobile/src` lists only `src/components/admin/DeliveryZoneModal.tsx:351` and `src/components/mobile/LocationPicker.tsx:141`, and the latter is lazy-imported only from `src/components/admin/BranchEditModal.tsx:19`. Known positive for the search: both admin importers were found.
- How to reproduce or confirm: run the greps above in the pinned tree; read OWNER_ACTIONS.md:2604-2640.
- Impact: An owner or agent who follows the file as "a copy-paste in the admin console" would publish a version below the live v2.3 numbering (v2.2), put back a processor claim already found false, and drop Apple. The document says nothing a reader could use to notice it is closed.
- Confidence: confirmed (document-to-document and code facts); what the live row says today is Phase 7.
- Suggested fix: mark the file closed and historical at the top, point to OWNER_ACTIONS 34, and either delete the "precise location" section or move it into the location-uses draft.
- Live step implied: none for the fix; any publication of legal text stays an owner action under CLAUDE.md 5.

### F-DLG-08-002 Location-uses draft says only the picked point leaves the phone; "Use my location" sends the device fix to a reverse geocoder first

- Severity: low
- Aspect: documentation truth, data flow, privacy disclosure
- Where: docs/legal/PRIVACY_POLICY_LOCATION_USES_CORRECTION.md:26 (table row "Delivery map"), :43-45, :50
- Effective: yes
- Fixed since the pinned commit: no (same file and same code in current tree: apps/mobile/src/components/LocationPickerMap.tsx:188 and LocationPickerMap.web.tsx)
- What is wrong: The row says the only thing that leaves the phone is "the point the customer then picks". On a successful live fix, `applyFix(latitude, longitude, true)` calls `Location.reverseGeocodeAsync` (native) or `new g.Geocoder().geocode` (web), so the rounded device position goes to Apple, Google or Android's geocoder before the customer has confirmed any pin. The privacy card-payments draft (docs/legal/PRIVACY_POLICY_CARD_PAYMENTS_DRAFT.md:295) and OWNER_ACTIONS.md:2604 already say who does the geocoding; this draft's evidence table does not. The proposed text "only the delivery point you choose is saved" stays true; the "leaves the phone" column does not.
- Evidence: LocationPickerMap.tsx:226 `Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.High })`; :233 `applyFix(latitude, longitude, true);`; :188 `Location.reverseGeocodeAsync({ latitude: rLa, longitude: rLn })`; LocationPickerMap.web.tsx:128 `new g.Geocoder().geocode(`.
- How to reproduce or confirm: read the lines above; the pickup tab (OrderTypeSelectScreen.tsx:76-80) and the checkout warning (CheckoutScreen.tsx:288-296) do keep the fix on the device, so the "No" in those two rows holds.
- Impact: The owner or counsel reads the table as proof that no location reaches a third party. The policy line itself is already disclosed in v2.3, so this is an evidence error, not a missing disclosure.
- Confidence: confirmed
- Suggested fix: change the first row to say the device position is sent to the platform geocoder to name the address, and keep the other two rows.
- Live step implied: none

### F-DLG-08-003 Terms draft's product-gap notes TC-1 and TC-4 are superseded by code in the pinned tree

- Severity: medium
- Aspect: documentation truth, refunds, operator runbook
- Where: docs/legal/TERMS_CONDITIONS_CARD_PAYMENTS_DRAFT.md:353-361, :468-498, :526-541, :301-312
- Effective: yes
- Fixed since the pinned commit: no (the code fix is in the pinned tree itself; the draft was not updated, identical in current)
- What is wrong: TC-1 says a paid order we cancel "is refunded only by hand in the Moyasar dashboard" and that `admin_set_order_status` "does not touch `order_refunds`". The repository now holds `supabase/migrations/20261018*_refund_cancelled_paid_orders.sql` (owner decision 2026-11-19: "do the auto refund"), whose header says "The hand procedure (refund it in Moyasar's dashboard) is retired from the moment this file is applied", and OWNER_ACTIONS.md:5747 and :5772 record PG-13 closed. TC-4 says the receipt "never reads `orders.status`" and keeps "Order confirmed" after a cancel; `apps/mobile/src/features/orders/orderConfirmation.ts` now has states `order_cancelled`, `cancelled_refund_pending`, `cancelled_refunded`, `cancelled_refund_failed`, with a comment that the cancelled state "comes from `orders.status`". Titles `oc_cancelled` exist at strings.ts:410 and :771.
- Evidence: orderConfirmation.ts:21-35 (state list and comment); migration header lines 1-8 quoted above; terms draft :477 `is refunded only by hand in the Moyasar dashboard`.
- How to reproduce or confirm: read the three locations. Whether the migration is applied in Production is unknown to this audit (Phase 7).
- Impact: A staff member or agent who trusts TC-1 would refund a cancelled order by hand in Moyasar after the automatic refund has run or is queued, which is a double refund. The customer-facing text itself is unaffected.
- Confidence: confirmed for the repository state; likely for live state.
- Suggested fix: re-date TC-1 and TC-4 as resolved, or mark them with the migration and the app state names.
- Live step implied: none for the doc; the migration apply is a separate owner action already tracked in OWNER_ACTIONS 47.20.

### F-DLG-08-004 Terms draft says a TEST-mode gateway refuses every customer checkout; the code has an exception since #493

- Severity: low
- Aspect: documentation truth, payments
- Where: docs/legal/TERMS_CONDITIONS_CARD_PAYMENTS_DRAFT.md:307 (row 2), :499-517 (TC-2), :582-583
- Effective: yes
- Fixed since the pinned commit: no
- What is wrong: The draft (written 2026-11-13) states that while the payment row is in TEST mode "every customer checkout is refused" and that payment-initiate refuses in TEST at four cited lines. Since #493 (2026-11-18) `payment-initiate` refuses only when `m.mode !== 'live' && !allowTestModeCheckout()`, and `PAYMENT_ALLOW_TEST_CHECKOUT` set to exactly `true` lets a customer pay a real order with Moyasar test cards. The cited lines (:354-356, :418, :432, :495, :509) are no longer the refusal code.
- Evidence: payment-initiate/index.ts:441 `if (m.mode !== 'live' && !allowTestModeCheckout()) return refuseTestModeCheckout('order', 'configured');`; _shared/paymentTestCheckout.ts:21-26 reads the secret and compares to `'true'`; moyasarVerify.ts:341-342 also allows a test attempt when the switch is on.
- How to reproduce or confirm: read the lines. Whether the secret is set in Production is unknown (it is a function secret; not readable here).
- Impact: A reader of the draft believes a TEST-mode gateway fails closed in all cases. With the switch on, a test card marks a real order paid; the switch's own comment says it must be unset before go-live. The legal text is unaffected.
- Confidence: confirmed (code); live secret state unknown.
- Suggested fix: add the exception to TC-2 and row 2 and re-anchor the lines.
- Live step implied: none

### F-DLG-08-005 Many path:line citations in the three drafts do not point at the cited text

- Severity: low
- Aspect: documentation truth (cross-references)
- Where: docs/legal/TERMS_CONDITIONS_CARD_PAYMENTS_DRAFT.md (rows 2-3, "Left unchanged on purpose", TC-1 to TC-4, Open owner decisions 3, Fix log); docs/legal/PRIVACY_POLICY_LOCATION_USES_CORRECTION.md:26-28
- Effective: yes
- Fixed since the pinned commit: partly (only the two lazywait-sync anchors, re-anchored at current terms draft :342 and :651 to `index.ts:649-680`)
- What is wrong: The terms draft says it read the default branch at `04eb351`; the tree has moved and the cites were not refreshed. Checked in the pinned tree: payment.ts `:53` and `:45-55` (cash and online checks are at :60-61, helper at :51-53); payment-initiate `:354-356, :418, :432, :495, :509` (refusal now :361, :441, :456, :521, :536); CheckoutScreen `:770-786, :778-781, :1128, :73-77` (payment flow around :880-950, consent line :1292, legal list :76-80); moyasarVerify `:550-556` (pending logic :559-613); lazywait-sync `:528-545` (reference and number write is :570-595); strings.ts `:374, :718, :367, :351, :698` (now :398, :763, :391, :371, :739); src/lib/api.ts `:911-923` (status change and push call :984-994); apps/mobile/src/services/api.ts `:285-289` (:295-299); LISTING_COPY.md `:124, :166` (terms mention at :141, :183); ORDER_CONFIRMATION_FLOW.md `:1665-1671` (section 10c-bis at :1878-1905); PAYMENTS.md section 7 step 11 `420-426` (:961-969). Location draft: LocationPickerMap.tsx `:203` (High accuracy is :226), OrderTypeSelectScreen `:44,71,82` (:76, :78, :239), CheckoutScreen `:258` (:288-294). Cites that still hold: LoginScreen.tsx:83-93, push-dispatch/index.ts:107-110 and ~:431-435, src/legal/main.ts:126, legalPage.ts:73, onlinePaymentGate.ts:13-15, payment-initiate/index.ts:19-23, moyasar.ts:261 and :336-354, LEGAL_DOCUMENTS_AUDIT Method rules 4, 6, 7.
- Evidence: each line printed with `sed -n` in the pinned tree during this audit; the substance of each claim was found at the new location, so no claim is false because of this.
- How to reproduce or confirm: `sed -n` on each cited range.
- Impact: a reviewer or counsel following the cites lands on unrelated code, which weakens a document whose job is to be checkable.
- Confidence: confirmed
- Suggested fix: cite by symbol or function name instead of line number, as OWNER_ACTIONS does elsewhere.
- Live step implied: none
