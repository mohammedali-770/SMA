# DLG-06 slice 2 findings: payment policy draft, lines 651-865

Package file: `docs/legal/PAYMENT_POLICY_CARD_PAYMENTS_DRAFT.md` (865 lines, blob
dde5e60be785, slice 2 of 2). Read: lines 651-865, in two consecutive reads
(651-760 and 760-865). Other lines were opened only to resolve cross-references:
1-21 (status banner), 41-122 (live text and old blocks), 199-263 (whole-document
blocks), 336-372 (Open owner decisions 1-3), 489-615 (PAY-n definitions).

What the slice is: the tail of "Claims the drafter could not verify" (items 10-13),
then the "Fix log" (one line per fact-check finding B1-B4, S1-S6, N1-N9), the
"Independent re-check" (R1-R13) and the "Final review, 2026-11-14".

Trees. Pinned: `wt/auditplan` (fe53628 plus the plan; the file's blob equals the
ledger's). Current: `wt/auditcur3` (50a2241). The slice differs between the two
trees at four places only (current lines 702-703 and 785 here, 584 and 604
outside the slice), all re-anchors of `payment-initiate` and `lazywait-sync`
citations made in #544.

Method. I resolved every `path:line` citation in the slice at three commits
(the doc's own anchors 04eb351 and ebdec3a, the pinned tree, the current tree)
and compared the text there with the claim. I then checked the behavioural
claims behind the citations. Verified true, no finding:

- The two whole-document character counts (English 7 052, Arabic 6 292, lines
  856-857) recompute exactly from the fenced blocks at 203-230 and 234-261.
- The byte-identity claim (lines 748-753) reproduces. Putting the three old
  blocks (lines 65-105) back into the whole-document blocks, with a small
  script, gives English 1 267 characters, md5 `0f883dcd5952`, and Arabic 1 091
  characters, md5 `44e5b1f44f5a`, the two values the draft records for the live
  v2.0 rows. This proves the draft's internal consistency; whether Production
  still holds those rows is a live fact I did not read.
- PAY-1 to PAY-7 map to the gap ids the final review gives (PG-04, PG-05, PG-31,
  PG-02, PG-12, PG-27, PG-22): all seven rows exist in
  `docs/readiness/20261113-card-payments-gaps.md` (pinned and current identical).
  No "PG3" citation survives outside the quotation at line 851.
- S2 (lines 704-705): `sanitizeMoyasarPayment` keeps only `last_four` and the
  scheme, and drops BIN, token, cardholder name and payer IP
  (`supabase/functions/_shared/moyasar.ts:779-808`, `moyasar.test.ts:669-670`,
  the fixture holds `ip: '10.0.0.1'` and `name: 'SARA A'` at `:651-653`).
- S4 (line 711): `buildMoyasarRefundBody` at `moyasarRefund.ts:260-262` is
  unchanged and is the only refund body builder.
- B2 and R1 (lines 683-691, 758-766): redemption is all-or-nothing,
  `CheckoutScreen.tsx:482` (pinned) `const redeemingPoints = redeemPoints &&
loyaltyEnabled && loyaltyChannelOk ? availablePoints : 0;`; the server rule
  `if v_loyalty_redeemed < coalesce(v_settings.min_points_to_redeem, 0)` is in
  `20260924…_place_order_variant_availability.sql:465` and `:934`, and in
  the current tree's unapplied reservation migration at `:578`.
- R4 and item 13 (lines 665-667, 777-782): a retrieve failure returns
  `outcome: 'pending'` with no time limit, `moyasarVerify.ts:579-585` pinned,
  `:611-617` current; `pendingSession.ts` has no client time limit (its
  `TERMINAL_STATUSES` is `failed, cancelled, expired, refunded` only).
- R5 (lines 783-786): `confirmed_by_branch` needs `syncState === 'synced' &&
hasUsablePosRef(o.ref)` (`orderConfirmation.ts:83`), and `lazywait-sync` writes
  `lazywait_ref` and `lazywait_order_number` in the same update
  (`lazywait-sync/index.ts:656-659` current).
- Cross-document claims at 830-858: the status banner and item 6 wording (lines
  22 and 379), item 2 saying all three drafts follow option (a) (privacy draft
  `:745-756`, `:856`), the Moyasar FAQ timing in `Moyasar_API_Reference.md`
  (section 3.2, `:256-257` pinned) and `OWNER_ACTIONS.md` (section 47.18,
  `:4892` pinned), `PAYMENTS.md:15`, `RELEASE_CHECKLIST.md:161-173`, and
  `apps/mobile/app.json` `ios.supportsTablet: false`. All present as stated.
- Not verifiable here: everything the slice says about Production (`24 of 55
active products`, `71 of 71 synced orders`, the live document hashes, the
  live switch state), and Moyasar's own pages (privacy policy revised 8 December
  2025, FAQ refund timing, "Saudi company"). Marked "unknown" below where a
  finding rests on them.

### F-DLG-06-S2-001 Most code citations in the fix log and re-check lines no longer land at the default branch

- Severity: low
- Aspect: Documentation truth (X17), cross-references
- Where: `docs/legal/PAYMENT_POLICY_CARD_PAYMENTS_DRAFT.md:685, 694-695, 703, 705, 713, 720, 722, 724, 733-734, 765, 775, 779, 784-785, 799`
- Effective: yes
- What is wrong: the log says each finding was "re-checked in the default
  branch at `04eb351`" (lines 673-675) and the final review says `ebdec3a`
  (lines 826-827). Every `path:line` after that is a line number at one of those
  two commits. The sentences say "Confirmed in ...", with no commit beside each
  citation, so a reader following them on today's branch lands on other text.
  The file is partly aware of this: the final review re-anchors by section
  "because its file lines move" (lines 838-839, 864-865) and #544 re-anchored
  four citations to a third commit, `99b79d8`. The rest stay at the old numbers,
  and three anchors now coexist in the file.
- Evidence: of about 37 citations in the slice, five land at both the pinned and
  current tree: `moyasarRefund.ts:260-262`, `moyasar.test.ts:669`,
  `checkout.tsx:2-5` (`apps/mobile/src/app/payment/checkout.tsx`),
  `PAYMENTS.md:15`, `RELEASE_CHECKLIST.md:161-173`. The others, each opened at
  04eb351 (text matches the claim there) and at the pinned tree (does not):
  - line 685 `CheckoutScreen.tsx:415`: at 04eb351 `const redeemingPoints =
redeemPoints && loyaltyChannelOk ? availablePoints : 0;`; pinned `:415` is
    `// \`loyaltySettings\` below.`, the statement is at `:482`;
  - line 694 `moyasarVerify.ts:584`: 04eb351 `return { outcome: 'pending', ...
reason: 'no_payment' }`; pinned `:584` is `...(isMoyasarIpNotAllowed(...`,
    the statement is at `:613`;
  - lines 694-695 `pendingSession.ts:79-85`, `:164-188`,
    `PaymentStatusDialog.tsx:112-116`, `CheckoutScreen.tsx:286-297`, `:727-733`:
    04eb351 `export function decidePendingAction`, `recoverPendingSession`,
    `<Button label={labels.continuePayment}`; pinned lines are unrelated
    (`:286-297` is now the `Location` effect);
  - line 703 `payment-initiate/index.ts:495`, `:509`: 04eb351 `if (m.mode !==
'live') return refuseTestModeCheckout('session', 'configured');`; pinned
    `:495` is `lang: CheckoutLanguage,`; the line is `:521`;
  - line 705 `moyasar.ts:732-768`: 04eb351 `export function lastFourOf`; pinned
    `:732` is inside `matchesAnyWebhookSecret`; the sanitizer is `:779-808`;
  - line 713 `PAYMENTS.md:635-637` (SADAD question): pinned `:635` is the
    "On branch `fix/checkout-loyalty-settings-reread-20261117`" paragraph;
    the question is at `:1294`;
  - lines 720, 775 `strings.ts:149-152`, `:374`: pinned `:149-152` is the
    `// product` block and `:374` a comment; `addForPrice` is `:154`,
    `oc_failed` is `:398`;
  - lines 733-734 `moyasarVerify.ts:332-333`, `:375-376`, `:473-474`
    (`const cardScheme = ...`): now `:356-357`, `:399-400`, `:496-497` pinned
    and `:381-382`, `:424-425`, `:528-529` current; the "duplicate helper" at
    `:182-183`, `:197-198` is now `:198-199`, `:213-214` pinned;
  - line 779 `moyasarVerify.ts:550-556`: 04eb351 `if (!retrieved.ok) {`;
    pinned `:579-585`, current `:611-617`;
  - line 784 `orderConfirmation.ts:66` is `:83` in both trees; line 785
    `lazywait-sync/index.ts:528-545` is now `:649-680` (current text, re-anchored
    by #544; verified, `lazywait_ref: ref` is at `:656`);
  - line 799 `PaymentStatusDialog.tsx:125` (the Close button): pinned `:125` is
    `<View style={styles.actions}>`;
  - lines 722 and 770-786 `CheckoutScreen.tsx:770-786`, `:778-781`: pinned text
    is an unrelated comment block (`only blocks when points were actually being
spent`).
    Not checked at current: `CheckoutScreen.tsx:286-297`, `:727-733`,
    `:770-786`, `pendingSession.ts:164-188` (they already fail at the pinned
    tree, so the current tree cannot be better unless the file shrank).
- How to reproduce or confirm: `git -C <tree> show 04eb351:<path> | sed -n
'<a>,<b>p'` against `sed -n '<a>,<b>p' <path>` for each citation. The behaviours
  behind them are all still true (see "Verified" above), so no claim is false,
  only unlocatable.
- Impact: low. A reviewer re-verifying B1-B4 and R1-R13 before publishing the
  policy cannot follow the evidence without checking out 04eb351, which is the
  step the final review's "by section rather than by line" wording tried to avoid.
- Confidence: confirmed.
- Suggested fix: direction only. Put the anchor commit beside each group of
  citations, or cite by function name; do not re-anchor to a moving branch.
- Live step implied: none.
- Fixed since the pinned commit: partly. Current lines 702-703 and 785 (and 584
  and 604 outside the slice) were re-anchored on 2026-11-24 to `99b79d8` and
  verified (`initiateMoyasar` at `payment-initiate/index.ts:492`,
  `lazywait-sync/index.ts:649-680`). The other citations are unchanged
  (current lines 685-799 are byte-identical to the pinned file).

### F-DLG-06-S2-002 N4 and item 11 justify the order-number sentence by app copy that has since been deleted

- Severity: low
- Aspect: Documentation truth (X17), claim stale
- Where: `docs/legal/PAYMENT_POLICY_CARD_PAYMENTS_DRAFT.md:655-657` (item 11) and `:723-728` (N4)
- Effective: yes
- What is wrong: N4 says the proposed wording is "the app's own copy
  (`strings.ts:388`, `:732`)", and item 11 says the text now "says the branch's
  number appears as soon as the branch issues it, which is what the receipt
  does". The two strings cited were `oc_number_pending_hint` (EN "It will appear
  here as soon as the branch issues it.", AR «سيظهر هنا فور إصداره من الفرع»).
  They no longer exist: the owner instructed on 2026-11-18 that a customer is
  never shown the "not issued yet" placeholder, #498 and #499 removed the keys,
  and a test now forbids them. The sentence in the proposed policy is still
  behaviourally true, because the card appears only once a number exists, but
  the evidence given for choosing those words is gone, and the wording has no
  app string to match any more.
- Evidence: `grep -n "oc_number_pending_hint" apps/mobile/src/i18n/strings.ts`
  prints nothing at the pinned and current trees; the same grep at 04eb351
  finds `:388` and `:732`. A positive control: `grep -n "oc_failed:"` finds
  `:398` (pinned) and `:406` (current), so the search method works.
  `apps/mobile/src/features/orders/branchNumberCard.test.ts:33`
  `expect(Object.keys(table).filter((k) => k.startsWith('oc_number_pending'))).toEqual([]);`
  and `:36-39` lists `'as soon as the branch issues it'` among phrases no source
  file may contain. `ConfirmationHero.tsx:43-50` (comment) and `:51`
  `{p.showBranchNumber && branchNumber ? (` show the card is rendered only with a number.
  History: `git log` shows #498 (`5d64a6f`, 2026-11-18) and #499 (`13aac81`,
  2026-11-18) touching that test; the draft's anchors are dated 2026-11-13.
- How to reproduce or confirm: the two greps above, on any tree at or after
  fe53628.
- Impact: low. A reader checking N4 against the app finds no such copy. The
  customer sentence at proposed-text line 163 stays accurate; delivery orders,
  which never get a branch number (`showBranchNumber` is false for
  `accepted_no_pos_channel*`), are covered only by the word "issues".
- Confidence: confirmed.
- Suggested fix: direction only. Re-ground N4 and item 11 on the receipt's
  behaviour (number shown once issued) instead of a string, and say that the
  placeholder was withdrawn on 2026-11-18.
- Live step implied: none.
- Fixed since the pinned commit: no (current lines 655-657 and 723-728 are
  identical to the pinned file; the keys are also absent in the current tree).

### F-DLG-06-S2-003 Present-tense live-state claims were not refreshed after online payment was recorded as on

- Severity: low
- Aspect: Documentation truth (X17), live state (Phase 7), payments (X03)
- Where: `docs/legal/PAYMENT_POLICY_CARD_PAYMENTS_DRAFT.md:656-657` (item 11, "Not exercised with a live online order"), `:665-667` (item 13, "It has not been exercised against a real outage"), `:701-703` (S1, "Confirmed: switch off live, TEST-mode refusal at ..."), `:784-785` ("71 of 71 synced orders live")
- Effective: yes
- What is wrong: these lines state the 2026-11-13 production position as if it
  still held. The sentences are partly dated by line 673-675 ("read-only,
  2026-11-13") but items 11 and 13 carry no date at all. Two newer records in
  the repository contradict the picture:
  - `docs/OWNER_ACTIONS.md:4358` (current tree): "`app_settings.online_payment_enabled`
    is TRUE, the `payment-refund-worker` cron job is ACTIVE, and 19 online orders
    have `payment_status` paid" (read 2026-11-24, "supersedes 'Online Payment is
    still off'"). If that is right, "not exercised with a live online order" is
    superseded, and so is "switch off live".
  - `payment-initiate/index.ts`: the TEST-mode refusal cited in S1 is no longer
    unconditional. Pinned `:521` is `if (m.mode !== 'live' &&
!allowTestModeCheckout()) return refuseTestModeCheckout('session',
'configured');`, with a testing-phase exception added on 2026-11-18; the
    current tree narrows it to an allowlist (`:602`, `allowTestModeCheckout(testCustomer)`).
    The fix-log line is therefore not wrong about 2026-11-13, but it no longer
    supports "customers cannot pay in TEST mode".
    The draft's own status banner (lines 1-8) still says "Not published", with no
    as-of date after 2026-11-14, so a reader cannot tell the log is a snapshot.
    Whether the live `payment_policy` row still reads "Online card payment is not
    currently available" while online payment is on is a slice-1 and Phase 7
    question; I record only that nothing in this slice or the banner says so.
- Evidence: the quoted lines; `OWNER_ACTIONS.md:4358` as above; the two code
  lines as above. The live figures themselves (19 paid orders, switch TRUE) are
  a repository claim that I did not verify against Production.
- How to reproduce or confirm: read `OWNER_ACTIONS.md:4358` in the current tree;
  Phase 7 read-only check of `app_settings.online_payment_enabled` and the
  active `payment_policy` row's md5 against the draft's `0f883dcd5952` / `44e5b1f44f5a`.
- Impact: low as a document defect. It matters at publication: the draft says
  its Fix log "is" the evidence, and a drafter relying on "switch off" would not
  re-read before copy-pasting. Any consequence for the live policy text is for
  the consolidator.
- Confidence: likely for the staleness (the contradicting record is itself an
  unverified repository statement); unknown for live state.
- Suggested fix: direction only. Add an as-of line to items 10-13 and to S1,
  and a banner line pointing at the newer state record.
- Live step implied: none for the document; re-reading the live row is a
  read-only Phase 7 step. Publishing any text stays a CLAUDE.md §5 owner action.
- Fixed since the pinned commit: no (current lines 651-865 match the pinned file
  except 702-703 and 785, which re-anchor code lines but do not touch the state
  claims).
