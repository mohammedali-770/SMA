# DELTA-11 findings

Slice: 22 console files in `src/components/admin/` changed between fe53628 and 6220ee3 (the held-account-deletion panel, the branch editor, delivery-zone, coupon bounds, integration switches, legal documents, live-order status, loyalty adjustments, and their tests).

Method: every diff read in full, every changed file read whole (the three files over 400 lines were read around every hunk), claims in new text checked against the code. The 12 test files of the slice were run in a scratch copy of the tip (`git archive`, `node_modules` linked, the mobile `tsconfig.json` removed in the copy only because Expo is not installed): 12 files, 152 tests, all passed. Nine mutants were applied to the scratch copy only; results are in the findings and file notes. One probe test rendered the loyalty panel with an over-deduction. The template database was read only (catalog and function bodies); no clone was needed.

No critical or high finding. Four earlier findings are fixed in these files, five are partly fixed.

### F-DELTA-11-001 The Payment (and Email, SMS) enable switch still saves with no prompt; the stated reason, the payment freeze, is no longer in CLAUDE.md, and a test pins the gap

- Severity: medium
- Aspect: destructive and unrecallable actions (lens 5.6); truth of comments (lens 5.1 item 8); tests
- Where: `src/components/admin/IntegrationCard.tsx:190-203` (the prompt applies to `lazywait`, `push` and `whatsapp` only; comment at `:192-193`); `src/components/admin/IntegrationCard.switches.test.tsx:7-9` and `:158-166`; `src/components/admin/IntegrationCard.tsx:329-338` (the checkbox, shared by every card)
- Effective: yes
- What is wrong: F-WAD-03-002 asked for a confirmation on every switch that turns a live system on or off, naming payment first. The fix covers the POS feed, push and WhatsApp. It leaves out the Payment card, and the comment says why: "The payment card is not touched by this: it keeps its own LIVE prompt above and nothing else (CLAUDE.md section 6)". At the tip CLAUDE.md section 6 is titled "Payments — Moyasar is the provider (owner decision, 2026-11-11)" and states the freeze no longer applies to repository work; online card payment is live. The reason for leaving the card out has gone, and the last test of the new suite asserts the gap as intended behaviour. The enable flag on the payment row is not cosmetic: the server refuses to start or finish card payments when it is false. The Email card's flag likewise gates the operations-alert mail dispatcher (when the external-dispatch flag is on).
- Evidence: `IntegrationCard.tsx:194` `if (providerType === 'lazywait' || providerType === 'push' || providerType === 'whatsapp') {`. `IntegrationCard.switches.test.tsx:159-165` test "toggling the payment card’s enable switch adds no prompt" calls `toggle(); save();` then `expect(onSave).toHaveBeenCalledTimes(1)` and `expect(confirm).not.toHaveBeenCalled()`. `supabase/functions/_shared/moyasar.ts:264` `if (!enabled) return { ok: false, reason: 'disabled', ...base };`; callers pass the row's flag: `payment-initiate/index.ts:387`, `:505`, `:593`, `payment-verify/index.ts:203-205`, and `payment-webhook/index.ts:59` `if (!cfg.enabled) return await answerUnprocessable(admin, cfg, evt, 'provider_disabled', ...)`. `operations-alert-dispatch/index.ts:187-189` `if (!cfg || !cfg.enabled) { return json({ status: 'disabled', reason: 'email provider disabled' }, 200); }`. `CLAUDE.md:56` `## 6. Payments — Moyasar is the provider (owner decision, 2026-11-11)`.
- How to reproduce or confirm: run `npx vitest run src/components/admin/IntegrationCard.switches.test.tsx` and read the last test, which passes by saving `enabled: true` on the payment card with no `window.confirm` call; untick instead and the same path saves `enabled: false`.
- Impact: an administrator can switch online card payment off for every customer with two clicks and no warning, while the three cards that now ask are the less customer-facing ones for money. Customers then reach the payment step and are refused; a payment finished while the flag is off is answered as unprocessable by the webhook until it is turned back on. A later reader of the test and comment will also take the freeze to be in force.
- Confidence: confirmed (code read, test run, server gates read). Whether the owner wants a prompt on this card is a decision; the stated reason for not having one is no longer true.
- Suggested fix: confirm the payment enable switch (and the email switch while external dispatch can be on), with text that states the effect; correct the comment and the test header.
- Live step implied: console deploy only.

### F-DELTA-11-002 The loyalty adjustment prompt shows a negative balance for an over-deduction and prices points at 0.1 when the configured rate is 0

- Severity: low
- Aspect: money and time (lens 5.1 item 7); truth of comments and names
- Where: `src/components/admin/LoyaltyLedgerSection.tsx:61` (`const rate = discountPerPoint || 0.1;`), `:133-144` (`setPoints`), `:284` (`handleDeductPoints`); `src/lib/confirmCopy.ts:188-211` (`loyaltyAdjustConfirmMessage`)
- Effective: yes
- What is wrong: the new confirmation is meant to state the delta, the new balance and its riyal worth. Two of its statements can be false. (1) A typed Deduct larger than the balance is passed through unclamped (`setPoints(customer, currentPoints - val)`), so the prompt reads "Remove 100 points ... Balance: 40 → -60"; the server clamps at zero and records a movement of minus 40. The quick "-50" button clamps with `Math.max(0, ...)`, the typed button does not. (2) A configured rate of 0 is replaced by 0.1 at `:61`, so an "Add" prompt states that the points "are worth up to SAR 10.00" for 100 points where the programme's rate is 0 (the defect F-WLB-04-003 recorded for the tiles, now also in a prompt).
- Evidence: probe test (scratch copy) with one customer holding 40 points and `discountPerPoint={0}`: typing 100 and pressing Deduct produced `Remove 100 points from Customer 1? Balance: 40 → -60. It takes effect immediately...`; pressing Add produced `Add 100 points to Customer 1? Balance: 40 → 140. At 0.1 SAR per point they are worth up to SAR 10.00 off the customer’s orders.` The RPC on the template: `set loyalty_points = greatest(0, coalesce(v_old, 0) + coalesce(p_delta, 0))` and the ledger row stores `v_profile.loyalty_points - coalesce(v_old, 0)`.
- How to reproduce or confirm: render `LoyaltyLedgerSection` with the data layer mocked as in `LoyaltyLedgerSection.test.tsx`, one customer at 40 points, `window.confirm` spied; type 100 and press Deduct.
- Impact: small. An operator is shown a figure the system will not apply, in a prompt whose purpose is to state the effect exactly. The ceiling (1,000 points) is also only in the console: the RPC still takes any integer and the console still passes no reason (F-WAD-04-001 stays partly open).
- Confidence: confirmed (executed).
- Suggested fix: clamp the target at zero in `setPoints` for a typed deduction (as the quick button does) and have the prompt show the applied delta; do not substitute 0.1 for a saved 0.
- Live step implied: none.

### F-DELTA-11-003 The legal-document save prompt says the text is "live for every customer immediately" for any save, including an inactive document and the save that switches one off

- Severity: low
- Aspect: truth of comments and names; destructive actions (lens 5.6)
- Where: `src/lib/confirmCopy.ts:216-219` (`legalSaveConfirmMessage`); `src/components/admin/LegalDocumentsPanel.tsx:104-108` (the two prompts), `:154-158` (error notice with a Retry button)
- Effective: yes
- What is wrong: `save()` always shows `legalSaveConfirmMessage`, whose sentence "The new text is live for every customer immediately, in both languages" is true only when the document is active after the save. For an inactive document the app does not show it; for the save that switches a policy off the admin is first told it "is removed from the app for every customer immediately" and then, in the next prompt, that "the new text is live". A policy edit on an inactive document therefore asks the operator to confirm an effect that will not happen. Separately, a blank-text refusal is shown in the same notice that carries a "Retry" button, which reloads the list rather than retrying anything.
- Evidence: `confirmCopy.ts:219` `` `Save changes to “${title}”? The new text is live for every customer immediately, in both languages, and the previous text is not kept.` ``. `LegalDocumentsPanel.tsx:107` `if (selected.is_active && !draft.is_active && !window.confirm(legalDeactivateConfirmMessage(title, isRTL))) return;` followed at `:108` by `if (!window.confirm(legalSaveConfirmMessage(title, isRTL))) return;`. The suite `LegalDocumentsPanel.save.test.tsx:121-131` accepts both prompts in that order and only asserts the count, not that the second still says "live".
- How to reproduce or confirm: open an inactive document, change the version, press Save, read the prompt.
- Impact: small. The prompt is a safeguard that overstates the effect on an inactive document, which trains operators to click through it.
- Confidence: confirmed (text and control flow read).
- Suggested fix: choose the sentence from `draft.is_active`, and drop the second prompt's "live" claim when the first one has already said the policy is being removed.
- Live step implied: none.

### F-DELTA-11-004 Four of the new behaviours survive a mutant that removes them

- Severity: low
- Aspect: tests (lens 5.1 item 10)
- Where: `src/components/admin/LegalDocumentsPanel.save.test.tsx:90-104` (blank text); `src/components/admin/BranchEditModal.test.tsx:93-148` and `:150-178` (pin handling); `src/components/admin/DeliveryZoneModal.test.tsx:167-197` (Clear)
- Effective: yes
- What is wrong: each mutant below was applied to a scratch copy of the tip and the file's own suite re-run; the suite stayed green.
  1. `LegalDocumentsPanel.tsx:100` reduced to `[draft.title_en, draft.content_en].every(...)`: 8 of 8 pass. Only the two English fields are exercised, so a blank Arabic title or content (the policy is bilingual) is unpinned.
  2. `BranchEditModal.tsx:124` (`out.longitude = lng ?? 0;`) removed: 13 of 13 pass. No test saves a changed pin; the "phone edit" test only shows the pin is absent, and the coordinate tests only read the input text. A changed pin would reach the database with one coordinate.
  3. The pin-pair rule at `:100` made one-directional (`latText.trim() !== '' && lngText.trim() === ''`): 13 of 13 pass. The test clears longitude only.
  4. `DeliveryZoneModal.tsx:282` with `existingZone &&` removed (so Clear prompts even when nothing is saved): 7 of 7 pass. The comment says no prompt is wanted there; no test pins it.
     Killed, for contrast: removing the "not for a cancel" condition in `LiveOrdersPanel.tsx:112` fails one test, so that prompt is pinned.
- Evidence: the four runs above (`vitest run <file>` printed "8 passed (8)", "13 passed (13)", "13 passed (13)", "7 passed (7)"); the live-order mutant printed "1 failed | 28 passed (29)". Known positive: the same runs on the unmutated files pass, and the live-order mutant fails.
- How to reproduce or confirm: apply the one-line edits to a scratch copy and run the named file.
- Impact: the blank-Arabic and one-coordinate cases are the two new data-quality guards in this slice; a later edit could remove either unnoticed.
- Confidence: confirmed (mutants executed).
- Suggested fix: add cases for blank Arabic title and content, a changed pin asserting both coordinates in the payload, a pin with only latitude blank, and Clear with no saved zone.
- Live step implied: none.

### F-DELTA-11-005 Comments and headers that the same change made untrue

- Severity: low
- Aspect: truth of comments and names (lens 5.1 item 8)
- Where: `src/components/admin/BranchEditModal.tsx:49-50`; `src/components/admin/LazywaitCatalogMapping.tsx:25-29` against `:431-436`; `src/components/admin/IntegrationCard.switches.test.tsx:7-9` and `IntegrationCard.tsx:192-193` (covered in F-DELTA-11-001)
- Effective: yes (comments only)
- What is wrong: (1) The branch editor header says "Validation, the save payload and the read-only mode are carried over exactly." This change added four refusals (`lat`/`lng` not numbers, pin with one coordinate, fee and minimum not numbers) and replaced the full-row payload with changed fields only; only the read-only mode is unchanged. (2) The mapping file header says "Every call, argument, confirmation prompt and piece of copy in this file is the one that was here before"; the footer copy was rewritten at `:431-436` in this delta. (F-WAD-03-006 item 4 had already recorded the second.)
- Evidence: `BranchEditModal.tsx:49` ` * Validation, the save payload and the read-only mode are carried over exactly.` against `:99-107` (new messages) and `:111-133` (`changedPatch`). `LazywaitCatalogMapping.tsx:27-28` "piece of copy in this file is the one that was here before" against `git diff fe53628 HEAD` for the file (footer lines replaced).
- How to reproduce or confirm: read the two headers beside the code.
- Impact: a maintainer relying on "carried over exactly" would not look for the new refusals or for the partial payload when debugging a branch save.
- Confidence: confirmed.
- Suggested fix: reword both headers to say what the change did.
- Live step implied: none.

## Earlier findings touched

- F-X11-001 (account deletions held in manual review have no exit): fixed in this slice. `AccountDeletionReviewPanel.tsx:85-119` calls the existing RPC through `accountDeletionReview.resolve`; mounted behind `canTriage` at `AdminDashboard.tsx:360`; Retry hidden where the RPC would refuse (`canRetry` mirrors `user_id` and `identity_verified_at`, the same guard as the RPC); no policy or grant was added (no changed migration touches the table). Residual: the list is limited to 200 rows with no notice.
- F-X11-006 (non-admin browsers call an admin-only verification RPC every minute): fixed for the verification card, `LiveOrdersPanel.tsx:157-161` passes `canRead`; the card does not request or poll without it (`LiveOrdersPanel.test.tsx` role cases pass). The payments-attention card was already admin-only.
- F-X09-004 and F-WAD-03-005 (stale integration form overwrites newer values): fixed. `IntegrationCard.tsx:166`, `:213-216` send `expectedUpdatedAt`, `:222-230` resync on `IntegrationConflictError`; the LIVE-mode prompt compares with `base` (`:182`). The check is compare-then-write in `src/lib/api.ts:508`, so a millisecond window remains, as its comment states.
- F-WAD-03-002 (enable switches change live systems with no prompt): partly fixed. Lazywait, push, the WhatsApp integration and customer login now ask (`IntegrationCard.tsx:194-203`); Payment, Email and SMS do not (F-DELTA-11-001).
- F-WAD-03-006 (stale copy in the Lazywait panels): partly fixed. Item 1, the mapping footer, is replaced and each claim in the new text is true (`_shared/lazywait.ts:774` price_id, `:782` add-ons, `:989` delivery address, unmapped add-ons in details). Items 2 and 3 are unchanged (`LazywaitCatalogMapping.tsx:257` "Pickup sync readiness", `:230-232` "typed confirmation"), and the header claim is now contradicted (F-DELTA-11-005).
- F-WAD-01-003 (typing a fee or coordinate drops digits): fixed (`BranchEditModal.tsx:36-41`, `:69-74`; tests at `BranchEditModal.test.tsx:96-129` pass).
- F-WAD-01-002 (editor saves every field from a snapshot): fixed for the branch row (`changedPatch`, `:112-133`; tests `:151-169`). Partly: working hours are still written whole whenever they loaded (`:150`), so a concurrent hours edit is still overwritten.
- F-WAD-01-011 (ETA cannot be cleared, edits before hours load lost, half-cleared pin saved): partly fixed. The half-cleared pin is now refused (`:100`). The ETA is still skipped when blank (`:128`, `etaMin.trim() !== ''`), and the hours editor is unchanged.
- F-WAV-02-001 (clearing a branch ETA never reaches the database): not fixed, same line `BranchEditModal.tsx:128`.
- F-WAD-01-001 (Save does not wait for the branch write): not fixed. `updateBranchSettings` is still `(id, updates) => void` (`AppContext.tsx:1178`); the modal now says so in a comment (`BranchEditModal.tsx:145-149`) and that comment is accurate.
- F-WAD-01-004 (the hours data-loss test cannot fail): not touched; `BranchEditModal.test.tsx:64-74` is unchanged and still ends in `waitFor(() => expect(...).not.toHaveBeenCalled())`.
- F-WAV-02-003 (Close Branch, Delivery, Pickup go live on one click): fixed; `BranchPoliciesPanel.test.tsx:181-263` pins the prompts, and the production call is `BranchCard.tsx:83` (outside this slice).
- F-WAD-02-002 (delivery-zone Save and Clear are live at once): fixed for the prompt (`DeliveryZoneModal.tsx:264`, `:282`); the "no sanity bound" half is untouched. F-WAD-02-005 (no test): partly fixed, the confirmation wiring is tested (7 tests), drawing and provider paths are not. F-WAD-02-003 (Clear wipes the drawing before the server call, no restore on failure): partly; a declined prompt now leaves the map alone (`:282-283`), a failed call still does not restore it. F-WAD-02-004 and F-WAD-02-006 (Mapbox re-save, Google marker name as HTML at `:79`): not touched.
- F-WLB-03-001 and F-WAD-02-007 (cap on a fixed code in the Bounds editor): fixed for the cap (`CouponsPanel.tsx:676-678`, type passed at `:692`, dropped in `couponsApi.ts:389`). The other half of F-WAD-02-007 (the editor skips `validateDraft`) is not touched.
- F-WAD-04-001 (loyalty adjustments commit on one click): partly fixed. Confirmation and a 1,000-point ceiling in the console (`LoyaltyLedgerSection.tsx:137-144`); still no reason passed (`adjustPoints(customer.id, delta)` at `:149`) and the RPC has no ceiling. See F-DELTA-11-002.
- F-WLB-04-003 (a saved rate of 0 is shown as 0.1): not fixed (`LoyaltyLedgerSection.tsx:61`), and now also appears in the adjustment prompt.
- F-WAD-04-002 (legal editor saves on one click, accepts blank text, can switch a policy off): fixed for the prompts and for blank text, with the test gap in F-DELTA-11-004 and the overstated sentence in F-DELTA-11-003. F-WAD-04-011 (whole draft written, no version check): not fixed (`LegalDocumentsPanel.tsx:111-117`).
- F-WAD-04-004 and F-WAV-03-001 (status select commits terminal moves on one change event): fixed. `LiveOrdersPanel.tsx:112-117`; the wording claims (forward-only, push sent, Delivered final) match `admin_set_order_status` on the template. F-WAV-03-002 (cancel prompt did not state the refund): fixed in `confirmCopy.ts:29-50`, outside this slice, and exercised by the receipt flow here.
- F-WLB-04-001 (Retry offered on orders the server refuses): partly. The offer is unchanged (client mirror still cannot see refund or order state); the refusal is now shown verbatim and pinned (`LazywaitPanel.test.tsx:117-132`).

## Not verified

- No browser or device run: every behaviour above is from code reading, jsdom tests and the probes listed. The Google Maps drawing path in `DeliveryZoneModal.tsx` was not exercised (the tests use the Mapbox stubs only).
- The Arabic copy of every new confirmation is engineering-drafted (`confirmCopy.ts:7-8` says so); it was not given a native read.
- Production state: whether the Payment, Email or SMS cards are enabled today, and whether any account deletion is held in manual review now. The template database was read for function bodies and grants only; Production may differ.
- Whether the 200-row limit in `accountDeletionReviewApi.ts:59` is ever reached.
- Whether `numeric(10,2)` rounding of a fee typed with three decimals (`10.055`) is acceptable: the editor now keeps what was typed and saves it as is; the database column rounds.
