# DOC-02 findings: App Store submission record and architecture overview

Package: `docs/APP_STORE_SUBMISSION.md` (lines 1-951) and
`docs/ARCHITECTURE.md` (lines 1-564), both read in full at the pinned commit.
Blobs recomputed from disk and equal to `ledger.tsv`. The package has no code
units. Lenses: PLAN.md 5.1 on every line and 5.8 (claims register at
`results/notes/claims/DOC-02.md`). Every finding was re-opened in the current
tree (`auditcur3`, 50a2241). Commit #544 changed both documents after the
pinned commit and partly fixed F-DOC-02-001 and F-DOC-02-005.

No critical or high finding. Two medium: store-form text that is false while
online payment is on (F-DOC-02-001), and an absolute payment-safety claim that
has an exception (F-DOC-02-002). Four low.

### F-DOC-02-001 Paste-ready App Store text says card payment is off and cash only; the 2026-11-24 read says it is on

- Severity: medium
- Aspect: documentation truth, store compliance, payments
- Where: `docs/APP_STORE_SUBMISSION.md:570-576` (TestFlight descriptions), `:900` (section 11 table), `:917-924` (review notes), `:949-951`; `docs/APP_STORE_SUBMISSION.md:401` and `:411-412` (privacy labels)
- Effective: yes
- What is wrong: Section 6 and section 11 give text to paste into App Store Connect that states no card is taken in the app and that the card option "is switched OFF, and no customer can use it. Customers pay cash." The table row says the live value of `online_payment_enabled` is "off", read 2026-11-10. The 2026-11-24 live read recorded by #544 says it is `true` with 19 paid online orders. The paste-ready block is therefore false today. The section's own subject, guideline 2.5.19, is about not misrepresenting dormant features to App Review. The document does say to re-read switches on the day of submission, which limits the harm but leaves the pasted text itself wrong.
- Evidence: `docs/APP_STORE_SUBMISSION.md:574-575` "Both descriptions say no card is taken in the app. That is true while online payment is off"; `:900` "`app_settings.online_payment_enabled` | **off**"; `:923-924` "It is switched OFF, and no customer can use it. Customers pay cash." Current tree `docs/PAYMENTS.md:20-21` "read live on 2026-11-24, `online_payment_enabled` is `true`". The change that fixed only the labels is visible with `diff` of the two trees: only lines 401 and 411-412 differ.
- How to reproduce or confirm: `diff` the two worktrees' `docs/APP_STORE_SUBMISSION.md` (two hunks only); `grep -n "switched OFF" docs/APP_STORE_SUBMISSION.md` in the current tree still matches line 924. The live value itself was not read: Phase 7 should confirm `app_settings.online_payment_enabled`.
- Impact: whoever submits a build or fills the TestFlight test information from these blocks tells Apple card payment is off while it is on. Risk is rejection or a later 2.5.19 complaint, and an App Privacy label (Payment Info: NO) that does not match the data collected.
- Confidence: confirmed for the text; the live state is "likely" (taken from another document's read, not read by this auditor)
- Suggested fix: add the same dated "flagged" note #544 added at lines 401 and 411 to lines 574, 900 and 923, or make the block conditional on the switch value read on the day.
- Live step implied: none for the fix; entering the corrected answers in App Store Connect is an owner action (OWNER_ACTIONS 65).
- Fixed since the pinned commit: partly. Current `docs/APP_STORE_SUBMISSION.md:401` and `:411-412` carry the 2026-11-24 flag; `:574`, `:900` and `:923-924` are unchanged.

### F-DOC-02-002 Architecture says customer checkout is refused in TEST mode without the testing-phase exception

- Severity: medium
- Aspect: documentation truth, payments, control weaker than documented
- Where: `docs/ARCHITECTURE.md:472` (current `:474`); code `supabase/functions/payment-initiate/index.ts:441,456,521,536`, `supabase/functions/_shared/paymentTestCheckout.ts:21-29`
- Effective: yes
- What is wrong: Section 9 states as an unconditional property that "Customer checkout is refused in TEST mode". Since #493 (2026-11-18) the Edge Function secret `PAYMENT_ALLOW_TEST_CHECKOUT`, when exactly `true`, lets a TEST-mode payment pay a real order. At the pinned commit this applied to any customer. The current code narrows it to customers on an allowlist secret. The document that owns the architecture never mentions the switch, so a reader or auditor relying on it cannot tell that an unset secret is a go-live condition.
- Evidence: `docs/ARCHITECTURE.md:472` "Customer checkout is refused in TEST mode; the sandbox is the console's admin test (`payment-test-config`);" `supabase/functions/payment-initiate/index.ts:441` `if (m.mode !== 'live' && !allowTestModeCheckout()) return refuseTestModeCheckout('order', 'configured');` `supabase/functions/_shared/paymentTestCheckout.ts:25` `return Deno.env.get(PAYMENT_ALLOW_TEST_CHECKOUT_ENV) === 'true';` The switch is documented in `docs/PAYMENTS.md:525` (current) and listed as a go-live check at `docs/PAYMENTS.md:1412`.
- How to reproduce or confirm: `grep -n "allowTestModeCheckout" supabase/functions/payment-initiate/index.ts` returns the guards above (the search was first run on `refuseTestModeCheckout`, a known positive).
- Impact: an operator or reviewer who trusts the architecture page believes a test card can never pay a real order. If the secret is left set after go-live, it can. The page also hides the one condition that must be checked before live payment.
- Confidence: confirmed
- Suggested fix: add one sentence naming the switch, its allowlist and the rule that it must be unset before card payments go live, with a pointer to `PAYMENTS.md`.
- Live step implied: none for the document. Whether the secret is set today can only be read by the owner in the Supabase dashboard.
- Fixed since the pinned commit: no. Current `docs/ARCHITECTURE.md:474` repeats the sentence unchanged.

### F-DOC-02-003 Stale or wrong `path:line` references in the App Store record

- Severity: low
- Aspect: documentation truth, references
- Where: `docs/APP_STORE_SUBMISSION.md:395`, `:449`, `:845`, `:847`, `:902`
- Effective: yes
- What is wrong: Four references point at the wrong lines or the wrong path. `OrderTypeSelectScreen.tsx:44` is the component signature; the location read is at lines 71-78. `CheckoutScreen.tsx:260-266` is address preselection; the device-fix read is at lines 276-296 (current 277-297). `mappers.ts:410` does not exist at that path or line; the setting is read at `apps/mobile/src/lib/mappers.ts:443`. `sanitize.ts:228-233` is request-header handling; the `event.user` rule described is at `apps/mobile/src/lib/observability/sanitize.ts:234-239`. The substance of each claim is true (checked), only the citation is stale, and the Location answers in section 10 rest on those citations.
- Evidence: `apps/mobile/src/features/order/OrderTypeSelectScreen.tsx:71` "if (tab !== 'pickup' || location || askedLocation.current) return;" and `:78` `Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced })`; `apps/mobile/src/features/checkout/CheckoutScreen.tsx:288` `Location.getForegroundPermissionsAsync()`; `apps/mobile/src/lib/mappers.ts:443` `outageMode: Boolean(s.payment_outage_mode_enabled),`; `apps/mobile/src/lib/observability/sanitize.ts:234` `if (event.user) {`. Lines that do match: `LocationPickerMap.tsx:217-226`, `profileService.ts:10`, `reportFailure.ts:65-71`, `BranchConsole.tsx:73-76`.
- How to reproduce or confirm: open each cited line.
- Impact: a reviewer verifying the Shared Location answer follows the citations to unrelated code.
- Confidence: confirmed
- Suggested fix: update the four citations, or cite symbols instead of line numbers.
- Live step implied: none
- Fixed since the pinned commit: no. The same citations stand at `docs/APP_STORE_SUBMISSION.md:449,845,847,902` in the current tree; `CheckoutScreen.tsx` lines moved by one.

### F-DOC-02-004 Two bare section references in the App Store record point at the wrong document

- Severity: low
- Aspect: documentation truth, runbooks
- Where: `docs/APP_STORE_SUBMISSION.md:647-651`, `:793-794`
- Effective: yes
- What is wrong: Lines 647-648 say the reviewer test number "is a permanent reusable login until removed, which is why section 11 removes it", and line 650 says "section 11's removal step has to update both" stores. In this document section 11 is "App Review notes" and has no removal step. The removal step is `RELEASE_CHECKLIST.md` section 11 (line 476). Line 793 says "the section 1 physical-device validation gate"; this document's section 1 is "Where this stands", and the gate is `OWNER_ACTIONS.md` section 1.
- Evidence: `docs/APP_STORE_SUBMISSION.md:647` "login until removed, which is why §11"; `docs/APP_STORE_SUBMISSION.md:878` "## 11. App Review notes"; `docs/RELEASE_CHECKLIST.md:476` "- [ ] **Remove the App Review test-phone entry**"; `docs/OWNER_ACTIONS.md:14` "## 1. Native Build 5 physical-device validation".
- How to reproduce or confirm: read the section headings with `grep -n "^## " docs/APP_STORE_SUBMISSION.md`.
- Impact: someone following this runbook alone does not find the step that removes a permanent test login, which signs a reviewer into a real account if the number was ever enrolled. `RELEASE_CHECKLIST.md` has the step correctly, which limits the harm.
- Confidence: confirmed
- Suggested fix: name the document in each reference.
- Live step implied: none
- Fixed since the pinned commit: no. Lines 647-651 and 793 are unchanged in the current tree.

### F-DOC-02-005 Architecture section 9 and the topology diagram described a branch and a state that no longer hold

- Severity: low
- Aspect: documentation truth, stale document
- Where: `docs/ARCHITECTURE.md:34`, `:464`, `:466`, `:473`
- Effective: no
- What is wrong: At the pinned commit the page says "On the branch `feat/moyasar-only-20261111` Moyasar is the only provider", describes "the code on that branch", says online payment is OFF in the diagram, and says the refund worker cron job "is off". The branch merged as #446. The 2026-11-24 read says online payment is on and the refund worker is active.
- Evidence: pinned `docs/ARCHITECTURE.md:464` "On the branch `feat/moyasar-only-20261111` Moyasar is the only provider"; `:473` "driven by the `payment-refund-worker` cron job, which is off."; current `docs/ARCHITECTURE.md:466` "Moyasar is the only provider on the default branch ... #446".
- How to reproduce or confirm: `diff` the two worktrees' `docs/ARCHITECTURE.md`.
- Impact: a reader at the pinned commit would take refunds as disabled while the job was reported active.
- Confidence: confirmed
- Suggested fix: already made by #544.
- Live step implied: none
- Fixed since the pinned commit: yes. Current `docs/ARCHITECTURE.md:34`, `:466`, `:468`, `:475`. The live values themselves are for Phase 7.

### F-DOC-02-006 Architecture is dated 2026-08-12 but carries later content, and its migration note is out of date

- Severity: low
- Aspect: documentation truth, stale document
- Where: `docs/ARCHITECTURE.md:3`, `:543`, `:559`
- Effective: yes
- What is wrong: The banner says "Updated 2026-08-12" and "describes the current repository architecture", while sections 9 and 10 carry 2026-11-10, 2026-11-11 and 2026-11-18 content, so the date does not say what was last checked. Section 13 says the last full live-count reconciliation was 2026-08-07 and sends the reader to `OWNER_ACTIONS.md` section 12 "before treating the Aug 7 counts as current". Section 12 of that file is titled "Migration ledger reconciliation - resolved 2026-08-12" and the current position is in `CLAUDE.md` section 8 and `MIGRATIONS.md`. Line 559 describes `OWNER_ACTIONS.md` as "current owner/live reconciliation gaps".
- Evidence: `docs/ARCHITECTURE.md:3` "> **Updated 2026-08-12.**"; `:543` "Aug 10 added further migration files, so use [`OWNER_ACTIONS.md`](OWNER_ACTIONS.md) §12"; `docs/OWNER_ACTIONS.md:556` "## 12. Migration ledger reconciliation — resolved 2026-08-12".
- How to reproduce or confirm: read the three lines.
- Impact: a reader is sent to a resolved item for the current migration position. Low, since the same section forbids the dangerous commands correctly.
- Confidence: confirmed
- Suggested fix: update the banner date, and point section 13 at `MIGRATIONS.md` and `CLAUDE.md` section 8.
- Live step implied: none
- Fixed since the pinned commit: no. Current `docs/ARCHITECTURE.md:3` and `:545` are unchanged.
