# DOW-01 findings: docs/OWNER_ACTIONS.md (consolidated)

Package file: `docs/OWNER_ACTIONS.md` (5791 lines at the pinned commit, blob dc509ecf7879), audited in four slices (1-1406, 1407-3010, 3011-4566, 4567-5791) by separate agents and consolidated here. The package has no code units (`units.tsv` has no rows for DOW-01). Lenses: PLAN.md 5.1 and 5.8. The current tree is the default-branch tip `50a2241` (6167 lines in this file, 376 more than pinned); every finding below carries its "Fixed since the pinned commit" mark.

## Summary

32 findings: 0 critical, 1 high, 4 medium, 23 low, 4 info. The pinned file is a decision register and a runbook. Most defects are statements that were true on their date and were never marked superseded; the one high finding is a runbook step that cannot return the answer it exists to give.

| Severity | Findings           |
| -------- | ------------------ |
| high     | 001                |
| medium   | 002, 003, 004, 005 |
| low      | 006 to 028         |
| info     | 029 to 032         |

## Reconciliation

- Coverage check: the four slice files exist and their ranges are exactly 1-1406, 1407-3010, 3011-4566 and 4567-5791, with no gap and no overlap. Slice 1 read four lines past its range (to 1410) for context and did not audit them.
- Duplicates: no exact duplicates. Two slice findings describing the same pattern (`closeout rule` in sections 22-35 and in 48-58) were merged into 022. Two findings share a root cause in the code (the test-checkout switch admits every customer, code finding `F-EFP-05-001`): 002 covers the sections that state the refusal as unconditional, 003 covers section 60 not warning about it; they cite different lines and were kept apart, with cross-references.
- Contradictions between slices: none. Slice 3 (002) says the code was narrowed on 2026-11-22; slice 4 (003) says the document's amendment states the narrowed code is "NOT deployed". I read the current passage (`docs/OWNER_ACTIONS.md:5871-5905`) and both are right; 002 now records the not-deployed qualifier.
- Contradictions inside the document, read at both places by me: reviewer-login query format (001, re-verified against the migrations and the checklist copy); sections 47 head, 55, 58 and 47.16 on the refund job and Online Payment (folded into 010); section 28 against section 46 (009); section 34 against section 39 (013); sections 17 against 19 (017); 47.18 step 4 against 47.20 and 61 (004). The marketing-consent position is consistent inside the file (opt-in since 2026-11-18, `docs/OWNER_ACTIONS.md:350-390`) and with `apps/mobile/src/features/notifications/notificationPolicy.ts:107` (`promosEnabled: false`) in both trees. `CLAUDE.md` section 7 still describes the 2026-08-20 opt-out; that belongs to the GOV package that audits `CLAUDE.md`, and is noted here only because this document is the one that records the change.
- Not a finding: statements marked "superseded" or "kept because" in this file are history on purpose and were treated as stale only where they are presented as current.

Slice finding ids map to final ids as follows (slice id, final id).

| Slice id | Final id |
| -------- | -------- |
| S1-001   | 021      |
| S1-002   | 015      |
| S1-003   | 016      |
| S1-004   | 012      |
| S1-005   | 023      |
| S1-006   | 024      |
| S1-007   | 017      |
| S1-008   | 029      |
| S2-001   | 001      |
| S2-002   | 009      |
| S2-003   | 011      |
| S2-004   | 013      |
| S2-005   | 014      |
| S2-006   | 025      |
| S2-007   | 020      |
| S2-008   | 026      |
| S2-009   | 027      |
| S2-010   | 022      |
| S2-011   | 030      |
| S3-001   | 002      |
| S3-002   | 010      |
| S3-003   | 028      |
| S3-004   | 018      |
| S3-005   | 019      |
| S3-006   | 007      |
| S3-007   | 031      |
| S4-001   | 003      |
| S4-002   | 004      |
| S4-003   | 006      |
| S4-004   | 005      |
| S4-005   | 008      |
| S4-006   | 022      |
| S4-007   | 032      |

## Findings

### F-DOW-01-001 The reviewer-login safety query tests the wrong phone format, so it cannot fail for the case it guards

- Severity: high
- Aspect: Documentation truth (X17), access control (customer data exposure), evidence quality ("a check that cannot fail")
- Where: `docs/OWNER_ACTIONS.md:1918-1925` (the query and its verdict), with context at `:1896-1916` and `:1981`; the same query is copied into `docs/RELEASE_CHECKLIST.md:356`
- Effective: yes
- What is wrong: step 1 of the reviewer-login action tells the owner to prove a number is unused by running a count over `auth.users` with the phone written with a leading plus, and says "Zero means safe to use." The repository's own migrations record that GoTrue stores `auth.users.phone` without a leading plus. A number that is already enrolled is therefore stored as digits only, the plus-prefixed equality matches nothing, the count is 0, and the check approves exactly the number it exists to reject. The section itself says four of nine live `auth.users` rows already carry a phone, so the condition is realistic, and the section's own description of the consequence is that the published review credential signs the reviewer into an existing customer's account, with that customer's order history and saved delivery addresses.
- Evidence: `docs/OWNER_ACTIONS.md:1921-1925`:

  ```
  select count(*) from auth.users where phone = '+9665XXXXXXXX';
  ```

  followed by "**Zero means safe to use. Anything else: pick a different number.**" Against that, `supabase/migrations/20260806..._erasure_phone_normalization.sql:15-17`: "`profiles.phone_number` is copied verbatim from `auth.users.phone` by `handle_new_user` ... GoTrue stores that WITHOUT a leading '+'." and `:23`: "0 of 1 `auth.users.phone` values carry a '+'" (measured on Production on 2026-08-06, shape only). `supabase/tests/erasure_phone_normalization_test.sql:12` repeats it ("GoTrue stores WITHOUT a leading '+'"), and `supabase/migrations/20260827..._admin_search_phone_normalization.sql:14` records that the source "may or may not carry a '+' depending on which trigger wrote it". The repository's own safe pattern is to normalise both sides: `supabase/migrations/20260827..._comp_members_by_phone.sql:344-345`, `where public.normalize_ksa_e164(u.phone) = v_phone`. The migration helper `normalize_ksa_e164` exists and is used there precisely because plain equality is unreliable.

- Consolidation check: I re-read the quoted migration lines and the checklist copy myself. `supabase/migrations/20260806…_erasure_phone_normalization.sql:15-17` says GoTrue stores the number "WITHOUT a leading '+'" and `:23` records "0 of 1 `auth.users.phone` values carry a '+'"; `supabase/migrations/20260827…_comp_members_by_phone.sql:344-345` compares `public.normalize_ksa_e164(u.phone) = v_phone`; `docs/RELEASE_CHECKLIST.md:356` carries the same plus-prefixed query with "must return **0**". The doc text at `docs/OWNER_ACTIONS.md:1918-1925` is byte-identical in the current tree (`cmp` of lines 1893-1985 printed no difference). The 2026-08-06 measurement is one row, so the live shape is a Phase 7 read, but the query has no positive control either way.
- How to reproduce or confirm: on a local clone, insert a row into `auth.users` with `phone = '9665XXXXXXXX'` (digits only, the shape GoTrue writes) and run the quoted query, which tests `'+9665XXXXXXXX'` (with the plus); it returns 0. Run the normalised form (`normalize_ksa_e164(phone) = '+9665XXXXXXXX'`) and it returns 1. I did not run this: the local template's `auth.users` is a harness stub, not GoTrue, so it would test the harness rather than the product. The format claim rests on the repository's own production measurement above, and the real format of the live rows is unknown to me offline. A read-only count of rows whose phone lacks a plus, on Production, would settle it (Phase 7, catalog and aggregates only).
- Impact: the owner, following the written procedure, can map a fixed code to a number that already belongs to a customer, put the number and code in the App Store Connect review notes, and give anyone who reads them a persistent login to that customer's account (orders, addresses, loyalty balance) until the entry is removed. The section correctly says the check is "the only way to be sure"; it is the one step that carries the whole safeguard, and it is the step that cannot return the answer it is there to give.
- Confidence: likely. The format fact is the repository's own live measurement from 2026-08-06 plus two later notes; what would settle it is the Production aggregate above or a single read of one enrolled row's shape.
- Suggested fix: compare in a format-insensitive way (strip a leading plus on both sides, or call `normalize_ksa_e164` on `auth.users.phone`), say that the check must be run for both shapes, and add a positive control to the instructions ("run it first with a number you know is enrolled and confirm it returns 1"). Fix the copy in `docs/RELEASE_CHECKLIST.md:356` in the same change.
- Live step implied: none for the document fix. If the owner has already mapped a number using this query, a read-only recheck of that number with the corrected query.
- Fixed since the pinned commit: no. Current `docs/OWNER_ACTIONS.md:1921-1925` and `docs/RELEASE_CHECKLIST.md:356` are unchanged.

### F-DOW-01-002 Section 47 says customer checkout is refused in TEST mode, so a test card can never pay a real order; the code lets a secret switch override that, and the console accepts test mode

- Severity: medium
- Aspect: Documentation truth (X17), payments (X03)
- Where: `docs/OWNER_ACTIONS.md:4322-4323` (47.1), `:4420-4422` (47.4), `:4501-4503` and `:4505-4508` (47.9)
- Effective: yes
- What is wrong: four passages state the TEST-mode refusal as an unconditional property, and one of them uses it as the reason a step is safe. At the pinned commit the refusal is conditional: `payment-initiate` and the confirmation both give way when the Edge Function secret `PAYMENT_ALLOW_TEST_CHECKOUT` is the string `true`, and at that commit the switch admitted every signed-in customer. The console no longer requires live mode either.
- Evidence:
  - `docs/OWNER_ACTIONS.md:4322-4323`: "Settings → Payment Methods lets Online Payment be switched **on** only while the payment row is enabled, names Moyasar and is in live mode."
  - `src/lib/onlinePaymentGate.ts:31-33`: `const mode = String(row.public_config?.mode ?? '').toLowerCase(); return mode === 'live' || mode === 'test';` and `src/components/admin/SettingsPanel.tsx:86` ("in live or test mode"), `:95` (the refusal text a user sees: "Enable Moyasar first, in live or test mode.").
  - `docs/OWNER_ACTIONS.md:4420-4422`: "Customer checkout stays refused while the row is in TEST mode: `payment-initiate` answers `{status:'disabled', reason:'test_mode'}`."
  - `docs/OWNER_ACTIONS.md:4501-4503`: "Customer checkout is refused in TEST mode by design, so a test card can never pay for a real order." Lines 4505-4508: "Enable it here, in TEST mode. That lets no customer pay, because the Online Payment switch stays off and `payment-initiate` refuses customer checkout in TEST mode."
  - `supabase/functions/payment-initiate/index.ts:354-355`: "Both checks give way only to the testing-phase switch PAYMENT_ALLOW_TEST_CHECKOUT"; `:378-379`: `return attemptMode === 'test' && configuredMode === 'test' && allowTestModeCheckout();`. `supabase/functions/_shared/paymentTestCheckout.ts:7-10` (pinned): "Both refusals stay exactly as they are unless the Edge Function secret PAYMENT_ALLOW_TEST_CHECKOUT is the exact string 'true'"; `:24-25`: `return Deno.env.get(PAYMENT_ALLOW_TEST_CHECKOUT_ENV) === 'true';` with no customer condition.
  - The same defect, found from the code side, is `F-EFP-05-001` in `results/findings/EFP-05.md:58`.
- How to reproduce or confirm: `sed -n 4322,4323p docs/OWNER_ACTIONS.md`, then `sed -n 10,34p src/lib/onlinePaymentGate.ts` and `sed -n 374,380p supabase/functions/payment-initiate/index.ts`. Section 60 of the same file (pinned line 5681, current line 5808) documents the switch, so the document contradicts itself.
- Impact: an operator or agent following 47.9 (enable the payment row in TEST mode because "no customer can pay") or reading 47.1 (the console only allows the switch in live mode) is told the opposite of what the code does once the secret is set. The test-card path then lets real food reach a kitchen for no money. The statements were true on 2026-11-13, when they were written, and the 47.9 text carries that date; the defect is that they are phrased as a standing guarantee and were not revisited when the switch was added on 2026-11-18.
- Confidence: confirmed (code and document read side by side). Whether the secret is set today is live state and unknown.
- Suggested fix: add "unless `PAYMENT_ALLOW_TEST_CHECKOUT` is set (section 60)" to each passage, or mark them as the 2026-11-13 position; correct 47.1 to "live or test mode".
- Live step implied: none for the document. Checking and unsetting the secret is a section 5 action and is the code finding's subject.
- Related: the same root cause is `F-DOW-01-003` (section 60 does not warn that the switch admits every customer) and the code finding `F-EFP-05-001` (high).
- Fixed since the pinned commit: partly. The code was narrowed on 2026-11-22 so that the switch also needs a listed customer (`supabase/functions/_shared/paymentTestCheckout.ts:10-22` at `50a2241`; `payment-initiate/index.ts:424`). The document passages are unchanged at the current tip (`docs/OWNER_ACTIONS.md:4436-4437`, `:4535-4537`, `:4616-4618`, `:4620-4623`), and the console still accepts test mode (`SettingsPanel.tsx:87,96`). The same document's amendment at current `docs/OWNER_ACTIONS.md:5871-5905` says the narrowed code was "Written on `fix/payment-initiate-single-invoice-20261122`, NOT deployed", so whether production runs the narrowed code is unknown (Phase 7); I read that passage in the consolidation.

### F-DOW-01-003 Section 60's testing-phase switch is presented as safe for the owner's own test orders, but at the pinned commit it let any signed-in customer pay a real order with Moyasar's published test cards, and turning Online Payment on is global

- Severity: medium
- Aspect: Documentation truth (X17), payments (X03), access (X01)
- Where: `docs/OWNER_ACTIONS.md:5689-5694` (what the switch does), `:5711-5729` (steps, especially step 4 and step 5), `:5731-5734` ("Every test order is a real order"); also `:4645-4646` (47.13 step 0 names only one secret). Code: `supabase/functions/_shared/paymentTestCheckout.ts:21-28` (`allowTestModeCheckout`), `docs/PAYMENTS.md:405-445`
- Effective: yes at the pinned commit. In the current tree the document is amended (lines 5865-5905) and the code reads a second secret, but the amendment says "NOT deployed", so whether production runs the new code is unknown.
- What is wrong: section 60 says the switch gives way to one secret "only when it is exactly `true`" and then tells the owner to turn on Online Payment (step 4) and pay with test cards (step 5). It never says that the switch has no notion of who is paying. The pinned code is:

  ```
  export function allowTestModeCheckout(): boolean {
    try {
      return Deno.env.get(PAYMENT_ALLOW_TEST_CHECKOUT_ENV) === 'true';
  ```

  (`paymentTestCheckout.ts:24-25`). No customer, role or allow-list is consulted. So while the secret is set and Online Payment is on, every signed-in customer of the live app is offered card payment, and anyone holding Moyasar's published test cards can pay a real order for nothing. The order is created paid, goes to the branch POS as a real kitchen ticket and earns loyalty points on delivery, which the section itself states at `:5731-5734`, but only as something the owner should warn the branch about. The one global-switch warning that does exist (`:4852-4853`, "Online payment is one global setting ... offered to every customer") sits in 47.18 and is written for the LIVE step, so a reader following section 60 does not meet it. `docs/PAYMENTS.md` section 3 (lines 405-445) has the same gap.

- Evidence: the closure of the import graph (script run on `supabase/functions`) shows the switch reaches `payment-initiate`, `payment-verify`, `payment-webhook` and `payment-test-config`, none of which has a customer filter in `allowTestModeCheckout`. The doc's own current-tree amendment (line 5865 onward) says: "As built on 2026-11-18 the switch admitted EVERY signed-in customer: while it was on, anyone with Moyasar's published test cards could pay a real order for nothing." That sentence is the owner-facing admission that the pinned text was incomplete. Current code now has `PAYMENT_TEST_CHECKOUT_CUSTOMER_IDS_ENV` at `supabase/functions/_shared/paymentTestCheckout.ts:32` and the id check at `:56`.
- How to reproduce or confirm: `sed -n 15,30p supabase/functions/_shared/paymentTestCheckout.ts` in the pinned tree; read section 60 and check for any sentence limiting who can use the switch.
- Impact: free food orders, with kitchen tickets and loyalty points, for any customer who finds the test cards, for as long as the secret and the global switch are both on. Real customers who are not testing also see a card option that can only be paid with test cards. Whether this window was ever open depends on live state this audit does not read (the secret, the Online Payment switch, the payment mode).
- Confidence: confirmed for the pinned text and code; unknown for live exposure (needs a names-only read of the function secrets and the payment settings, Phase 7).
- Suggested fix: state in section 60 and `PAYMENTS.md` section 3 that the switch admits every signed-in customer, tell the owner to keep Online Payment off until the customer-id list is deployed, and make 47.13 step 0 name both secrets.
- Live step implied: none for the document. Deploying the code that reads the id list is its own approval (CLAUDE.md section 5).
- Related: `F-DOW-01-002` (the earlier passages that state the TEST-mode refusal as unconditional) and code finding `F-EFP-05-001`.
- Fixed since the pinned commit: partly. The document now carries the amendment and the code reads the id list (merged), but the amendment says "NOT deployed" and 47.13 step 0 (current line 4760) still names only `PAYMENT_ALLOW_TEST_CHECKOUT`.

### F-DOW-01-004 47.18 step 4 tells the owner "cancelling the order does not refund it", which is false once the cancelled-paid-order refund is applied, and following it leads to a hand refund that raises a critical incident

- Severity: medium
- Aspect: Documentation truth (X17), payments (X03), runbooks
- Where: `docs/OWNER_ACTIONS.md:4876-4879`; contradicted by `:4942-4950` (47.20 first bullet) and `:5741-5757` (section 61)
- Effective: yes in the current tree (the apply is in force); at the pinned commit the apply was not yet recorded, so the sentence was true but already contradicted by a decision recorded two sections below.
- What is wrong: step 4 says:

  > **One automatic refund, seen end to end.** **Read 47.20 first: cancelling the order does not refund it.** The automatic refund runs only for a paid order that never reached the POS after the customer's resends.

  47.20's first bullet is struck through and says that from the apply of `20261018…_refund_cancelled_paid_orders`, "the cancellation of a paid card order enrols one automatic refund in full ... and **staff must not also refund a cancelled order by hand**", because the automatic attempt after a hand refund "raises a critical R14 `REFUND_FAILED` incident for a refund that was made" (lines 4946-4950). The current tree records the apply (live, found by a read on 2026-11-22) and says the refund job is active (read 2026-11-24). Step 4 was written before the decision and never revisited.

- Evidence: pinned `:4876-4879` as quoted; current `docs/OWNER_ACTIONS.md:4991-4994` is byte-identical. Current `:5909` ("step 3 is in force: staff do not also refund a cancelled order by hand").
- How to reproduce or confirm: read 47.18 step 4, then 47.20 first bullet, then section 61 DONE note, in the current tree.
- Impact: an operator who trusts step 4 and cancels a paid test order, then refunds it by hand "as the doc says", gets a second automatic attempt, a critical R14 incident and a refund history that disagrees with Moyasar. In the other direction, an operator who wants a refund end to end could be told no cancellation route exists when one does.
- Confidence: confirmed (two statements in the same file disagree; applied state taken from the document's own current text and not read live).
- Suggested fix: rewrite step 4 to say that cancelling a paid card order now refunds it automatically and that a hand refund must not follow, and keep the POS-failure route as the second way to produce a refund.
- Live step implied: none.
- Fixed since the pinned commit: no.

### F-DOW-01-005 Sections 59 and 61 present two applied migrations as open owner steps, and the current tree admits the applies were never recorded

- Severity: medium
- Aspect: Documentation truth (X17), change control (X18), payments (X03)
- Where: `docs/OWNER_ACTIONS.md:5640-5679` (section 59), `:5741-5778` (section 61); current `:5765-5767` and `:5907-5909`
- Effective: yes
- What is wrong: both sections are written as pending steps ("Merge", "Apply ... by name", "Check afterwards"). They were not pending. The pinned `CLAUDE.md` says so itself ("`20261017…_advisor_fixes` is APPLIED, although the paragraph below and `docs/MIGRATIONS.md` row 122 still describe it as unapplied", around its line 308). The current tree then adds banners with this text: "The apply was not recorded when it happened, so who applied it and how is not recorded" (section 59) and "The apply was not recorded when it happened" (section 61). Section 61's migration is payment and refund work, which CLAUDE.md sections 5 and 6 reserve for explicit owner approval, one action at a time. This document is the register where that approval is meant to be recorded, and for these two applies it records nothing. I cannot tell from the repository whether the approval existed.
- Evidence: pinned `:5640-5679` and `:5741-5778` carry no DONE note; current `:5767`: "**DONE.** `20261017…_advisor_fixes` is applied (live version `20261118…`) ... The apply was not recorded when it happened, so who applied it and how is not recorded"; current `:5909` repeats the point for section 61.
- How to reproduce or confirm: read the two headings and first paragraphs in the pinned and the current tree.
- Impact: an agent or the owner following section 59 or 61 would try to apply an already-applied file (harmless for 59, which is idempotent, but a wasted live write and a confusing history row count), and the change-control record has two gaps (a schema change and a refund-behaviour change) with no recorded approval.
- Confidence: confirmed for the document; likely for the approval gap (the document says it is unrecorded; whether the owner approved is for the owner to say).
- Suggested fix: the owner records the approval, or states that none was given. The audit report should list both applies under change-control follow-up.
- Live step implied: none.
- Fixed since the pinned commit: partly. The banners are added; the missing approval record is still missing by the document's own words.

### F-DOW-01-006 47.20 keeps instructions the later sections supersede: a hand-refund rule, a "once applied" tense for an applied migration, and, at the pinned commit, "nothing alerts" on duplicate payments

- Severity: low
- Aspect: Documentation truth (X17)
- Where: `docs/OWNER_ACTIONS.md:4951-4961` (hand-refund paragraph and "Once `20261012…` is applied (§54)"), `:4966-4970` ("**Nothing alerts on it**")
- Effective: yes
- What is wrong:
  - the first bullet's strike-through covers only its first sentence. The remaining text still says "Until the apply, the paragraph below still applies ... Until that changes, refund a cancelled paid order by hand in the Moyasar dashboard" and "Once `20261012…` is applied (§54), the POS-failure rule also skips a cancelled order". Section 54 (lines 4671-4674 and 5310-5312) records that apply on 2026-11-14, so "once applied" is a stale tense;
  - the duplicate-payment bullet says "**Nothing alerts on it**: the watchdog's `MULTIPLE_SUCCESSFUL_CAPTURES` rule counts paid rows only". Section 55 of the same file (lines 5351-5355) says a customer charged twice raises a critical incident, section 58 (line 5590) points the owner at "the R15 row on the same card", and the migration defines it (`supabase/migrations/20261013…_payment_refund_visibility.sql:710-717`, `R15 DUPLICATE_PAYMENT_RECORDED`). `docs/PAYMENTS.md:1220` also still says "Live today, nothing alerts on it either" next to a sentence saying R15 fires.
- Evidence: the lines quoted above; known positive for the search: `grep -n DUPLICATE_PAYMENT_RECORDED` finds the migration lines and `PAYMENTS.md:1225`.
- How to reproduce or confirm: compare 47.20 bullet 2 with section 55's second bullet group.
- Impact: low. The superseding notes exist beside most of these lines; the risk is a reader who stops at the bullet.
- Confidence: confirmed.
- Suggested fix: strike or delete the superseded paragraphs rather than annotating them, and fix the tense.
- Live step implied: none.
- Fixed since the pinned commit: partly. The current tree adds an italic "Superseded 2026-11-17" note to the duplicate-payment bullet (current `:5082`) and an "applied" note to the first bullet (current `:5056-5060` region); the hand-refund sentence (current `:5071`) and the "once applied" tense (current `:5073`) are unchanged.

### F-DOW-01-007 Section 42 step 9 says the legacy-key kick in the live payment bundles is "idle while online payment is off"; the current copy of the file records online payment as on

- Severity: low
- Aspect: Documentation truth (X17), payments (X03)
- Where: `docs/OWNER_ACTIONS.md:3914-3922`, `:3953-3959`
- Effective: unknown
- What is wrong: the text says the four live payment bundles (`payment-initiate`, `-verify`, `-webhook`, `-test-config`) still carry the post-payment kick that sends the legacy `SUPABASE_ANON_KEY`, that it "is idle while online payment is off", and that after step 8 it should be treated as refused at the gateway with a cost of "at most about a minute of POS latency". Step 8 was done on 2026-11-18 (line 3924). The current copy of the file records online payment as on by 2026-11-22, so the premise that makes this harmless no longer holds, and the section does not record whether the four functions were redeployed.
- Evidence: `docs/OWNER_ACTIONS.md:3919-3922`: "The live bundles keep the old read until those four are redeployed, which is its own approval. It is idle while online payment is off." The source side is fixed in both trees: `supabase/functions/_shared/paymentSync.ts:29` now only mentions the old read, in a comment, and `:62` uses `publishableKey()`. The current copy says online payment is TRUE at `docs/OWNER_ACTIONS.md:4358`.
- How to reproduce or confirm: read the four deployed bundles' `paymentSync` code (live, Phase 7) and the gateway log for refused kicks after the first paid online order.
- Impact: if the bundles are not redeployed, every online order waits for the once-a-minute worker instead of being started at once. The section's own estimate is one minute, so this is a latency defect, not a loss.
- Confidence: likely (the premise changed; the deployed bundle contents are live state)
- Suggested fix: record the redeploy, or state that the four bundles still carry the old kick and that online payment is on.
- Live step implied: a redeploy of the four payment functions would be a section 5 and section 6 owner action.
- Fixed since the pinned commit: partly. The code fix is in both trees (`paymentSync.ts:29,62`). The document text is unchanged at `docs/OWNER_ACTIONS.md:4034` at `50a2241`; the redeploy state is not recorded.

### F-DOW-01-008 Section 52 has no status, says "now in progress (§53)" when section 53 is DONE, and says "one deploy can carry this and §51's broadcast log" after section 51's deploys

- Severity: low
- Aspect: Documentation truth (X17), push (X05)
- Where: `docs/OWNER_ACTIONS.md:5202-5236` (`:5222-5223` the "one deploy" sentence, `:5230-5233` the follow-up sentence)
- Effective: yes
- What is wrong:
  - `:5230` reads "**Follow-up, now in progress (§53):**". Section 53 says "**DONE 2026-11-13, all five steps.**" (line 5240), including the policy drop that removes the raw-token read;
  - `:5222-5223` says one deploy can carry the Expo token and section 51's broadcast log "once `20261007…` is applied". Section 51 records `push-dispatch` v9 on 2026-11-13 and section 57 records v10 on 2026-11-18, so the code carrying the token header (`supabase/functions/push-dispatch/expoHeaders.ts`) has already shipped inside those deploys;
  - the section has no "opened", "done" or "open" marker for steps 1, 2, 4 and 5, so a reader cannot tell whether the secret is set or Enhanced Security is on. This is the checklist's S03 gap, which the readiness record calls Failing.
- Evidence: `expoHeaders.ts:1-40` reads the secret and adds the header only when it is non-blank. The current tree adds a status paragraph (`:5348-5358`, "Status, corrected 2026-11-24 (not closed)") that says steps 1, 2, 4 and 5 "are recorded nowhere in this repository".
- How to reproduce or confirm: read section 52 and compare with the DONE lines of sections 51, 53 and 57.
- Impact: low in the repository; whether live push accepts an unauthenticated token (Enhanced Security off) is a live fact for Phase 7.
- Confidence: confirmed for the stale wording; unknown for live state.
- Suggested fix: add a status line with the version and date of the deploy that carried `expoHeaders.ts`, delete "now in progress", and record steps 1, 2, 4 and 5 with dates once done.
- Live step implied: steps 1, 2, 4, 5 of the section are live owner actions and remain the owner's.
- Fixed since the pinned commit: partly. A corrected-status paragraph exists at current `:5348-5358`; "now in progress (§53)" is still present at current `:5346`.

### F-DOW-01-009 Section 28 still lists two prerequisites as outstanding that section 46 records as done, and says the only dispatcher deploy is version 1

- Severity: low
- Aspect: Documentation truth, contradiction inside one document
- Where: `docs/OWNER_ACTIONS.md:2031-2032` ("Amended 2026-11-11: that action now has two prerequisites, §46 steps 3 and 4"), `:2151-2159` ("Two steps come first ... the only recorded deploy (v1, 2026-09-07) predates the SMTP guard, so the running dispatcher may not check the endpoint at all")
- Effective: yes
- What is wrong: section 46 of the same file says the opposite. `docs/OWNER_ACTIONS.md:4154` (pinned numbering; section 46 starts at `:4140`): "**Status 2026-11-18: all four steps DONE.**", with `SMTP_ALLOWED_HOSTS` set by the owner and `operations-alert-dispatch` redeployed ("went v4 → **v5**", `:4163`). So the deployed dispatcher is not v1, the guard is deployed, and the prerequisites section 28 tells the owner to perform are done. Section 28's own step 4 therefore still reads as blocked behind work that is finished.
- Evidence: the two quoted passages above against `:4154` and `:4163`. In the current tree the same section 46 text sits at `:4253` onward and later records "v9" for the dispatcher at `:6107` of the current file, which makes "only recorded deploy (v1)" wrong by two more versions.
- How to reproduce or confirm: read the three passages. Nothing to run.
- Impact: an operator planning to turn alert mail on is told to do two things first that are done, and may redeploy a function for nothing or delay the one remaining step. Low, because the redundant steps are harmless ("Redeploying is harmless while dispatch is off", `:4217`).
- Confidence: confirmed (document against document).
- Suggested fix: strike the two prerequisites in section 28 with a pointer to section 46's status, and drop the "only recorded deploy (v1)" sentence.
- Live step implied: none.
- Fixed since the pinned commit: no. Unchanged at the same lines in the current tree.

### F-DOW-01-010 Progress notes at the head of section 47 say online payment is off, the refund job inactive, and that step 47.10 is next

- Severity: low
- Aspect: Documentation truth (X17)
- Where: `docs/OWNER_ACTIONS.md:4245`, `:4253`, `:4275`, `:4297`
- Effective: yes
- What is wrong: the lines are dated 2026-11-13 and their wording is present tense: "**Online Payment is still off**" (4253), "Card payments are still off: the payment row is **disabled**" (4275-4276), "the `payment-refund-worker` cron job is inactive" (4297), "47.7-47.9 are DONE, and 47.10 is next" (4245). The section also says "**Every numbered step below is its own CLAUDE.md section 5 approval**" and records nothing about steps 47.10 to 47.19 in the first part of the section. The current copy of the file shows how far the state moved: online payment on, the refund cron job active, 19 online orders paid.
- Evidence: `docs/OWNER_ACTIONS.md:4253`: "check rather than a switch. Online Payment is still off. Evidence: CLAUDE.md §6." The current tip adds at `docs/OWNER_ACTIONS.md:4358`: "**Newest read, 2026-11-24 ...: `app_settings.online_payment_enabled` is TRUE, the `payment-refund-worker` cron job is ACTIVE, and 19 online orders have `payment_status` paid.** This supersedes 'Online Payment is still off' ... Of steps 47.10 to 47.19 only 47.16 carries a DONE mark; how and when the others were done, if they were, is not recorded in this section".
- Cross-document check made at consolidation: inside the pinned file itself the refund-job state is given three incompatible ways with no single "state as of" line. Line 4297 (the 2026-11-11 before-picture) says the job is inactive; lines 5375-5376 and 5616-5620 (sections 55 and 58, dated 2026-11-17) say "still inactive ... until §47.16"; and 47.16 at `docs/OWNER_ACTIONS.md:4764-4768` says "**DONE 2026-11-19.** ... cron job 6, `payment-refund-worker`, active". Each is dated, so none is wrong on its date, but a reader who lands on section 55 or 58 first is told that no refund runs. Online Payment has the same pattern (`:4253` against section 60 step 4 telling the owner to switch it on).
- How to reproduce or confirm: `diff` the slice against the same range in the current tree (three single-line edits and one added paragraph, listed at the top of this file).
- Impact: a reader of the pinned copy who relies on the headline paragraph believes card payments are off and the section 6 freeze position has not moved. The dated notes are history kept on purpose, so this is low, but the note that supersedes them is the only reader of the live state and is absent at the pinned commit.
- Confidence: confirmed for the text; the live state at the pinned date is unknown.
- Suggested fix: give the progress block a single "state as of" line at its head that is rewritten at each step, and keep older notes under a "superseded" heading.
- Live step implied: none
- Fixed since the pinned commit: partly. `docs/OWNER_ACTIONS.md:4358` (new paragraph), `:4368` ("Online Payment was still off at that read"), `:4390`, `:4412` now say so. The heading line "47.7-47.9 are DONE, and 47.10 is next" is unchanged at `:4360`.

### F-DOW-01-011 The scheduler driver does not "raise" on a missing Vault secret once enabled; it stays silent until an email row is pending

- Severity: low
- Aspect: Documentation truth (X17), failure visibility
- Where: `docs/OWNER_ACTIONS.md:2291-2295`; code `supabase/migrations/20260903..._operations_alert_dispatch_scheduler.sql:165-188`
- Effective: yes
- What is wrong: the document says "Once enabled, a missing secret **raises** rather than returning quietly — silence would look exactly like 'nothing to send'". The driver has a second early return before it reads Vault: when the email outbox has no pending or processing row it returns null. So after the flag is turned on, an incomplete Vault configuration is not detected by any tick until the first real email row exists; the first alert is then the thing that finds the fault. The doc's own check ("Verify without printing it", `:2262-2269`) is the only thing that catches it earlier.
- Evidence: `docs/OWNER_ACTIONS.md:2293-2295`: "Once enabled, a missing secret **raises** rather than returning quietly". Migration `:172-176`: `if v_pending = 0 then return null; end if;` followed at `:179-188` by the Vault reads and `raise exception 'operations alert dispatch Vault configuration is incomplete'`. The migration's own comment at `:60-62` says the flag-false case is silent; it does not claim the empty-queue case raises.
- How to reproduce or confirm: on a local clone with the flag on and no Vault rows, call `public.invoke_operations_alert_dispatch()` with an empty outbox (returns null) and again with one pending `email` row (raises). Not run here.
- Impact: small. The sentence overstates the safeguard, so an owner could treat "flag on and ticks succeed" as proof that Vault is configured. The two Vault secrets were created and measured on 2026-09-07 (unverifiable offline), so this is a wording defect, not a live fault.
- Confidence: confirmed against the migration text; the call was not executed.
- Suggested fix: say that it raises only when there is something to send, and keep the length check as the real verification.
- Live step implied: none.
- Fixed since the pinned commit: no. The migration is unchanged in the current tree and the document line is identical.

### F-DOW-01-012 Section 10 still says the 10-second Expo send timeout is "not live until `push-dispatch` is redeployed"; the file records two later deploys from source that contains it

- Severity: low
- Aspect: Documentation truth, live state (Phase 7 candidate)
- Where: `docs/OWNER_ACTIONS.md:311`, `:313`, `:344-348`
- Effective: yes
- What is wrong: the subsection is titled "written 2026-11-11, live only after a `push-dispatch` deploy" and its status reads "SOURCE CONFIRMED; not live until `push-dispatch` is redeployed". Line 346 says "The live version was not read for this change." The timeout landed in commit 35a3528 (#439, 2026-11-12). The same file later records `push-dispatch` v9 deployed 2026-11-13 "read back byte-identical to the merged source" (section 51, pinned line 5150) and v10 deployed 2026-11-18 from `0dd6a20` with its eight bundle files read back (pinned lines 5521-5526). 35a3528 is an ancestor of 0dd6a20 (`git merge-base --is-ancestor`), so v10 at least carries `AbortSignal.timeout(EXPO_SEND_TIMEOUT_MS)`. The subsection was never updated, so it still tells the owner a deploy is pending, and still lists the "deploy is a section 5 action" step.
- Evidence: `docs/OWNER_ACTIONS.md:313`: `**Status:** SOURCE CONFIRMED; not live until `push-dispatch` is redeployed.` `push-dispatch/index.ts:66` `export const EXPO_SEND_TIMEOUT_MS = 10_000;` and `:224` `signal: AbortSignal.timeout(EXPO_SEND_TIMEOUT_MS),`. `git merge-base --is-ancestor 35a3528 0dd6a20` succeeds.
- How to reproduce or confirm: read lines 311-348, then `grep -n "push-dispatch. v9\|as version 10" docs/OWNER_ACTIONS.md`. Whether the deployed function is actually v10 today is unknown from the tree; it needs a live read of the function version and bundle (Phase 7).
- Impact: an owner can approve a redundant deploy of a live customer channel, or misjudge how a stalled Expo send behaves in production (the doc says it still hangs).
- Confidence: likely (the deploy records are the file's own claims; the live version was not read).
- Suggested fix: mark the subsection live from the first later deploy, keep the behaviour description.
- Live step implied: none for the document fix; a live function-version read would settle it.
- Fixed since the pinned commit: no (lines 311-348 identical at `50a2241`; the later deploy records are also in the current file).

### F-DOW-01-013 Section 34 presents the effective-date mismatch as a new live defect that is "still open"; section 39 and the readiness list say it was corrected the same day

- Severity: low
- Aspect: Documentation truth, contradiction inside one document
- Where: `docs/OWNER_ACTIONS.md:2737-2760` ("This is a new, live defect", "See `GO_LIVE_READINESS.md` **A10**, and §39 below for the action") and `:2797-2802` ("that is §39, and it is still open")
- Effective: yes
- What is wrong: the heading of section 34 says "CLOSED 2026-09-16 (both steps done)". Section 39 (read at `:3314-3328` as a cross-reference) is headed "CORRECTED 2026-09-16" and says "Opened and closed on 2026-09-16". `docs/GO_LIVE_READINESS.md:350` marks A10 "CORRECTED 2026-09-16, hours after it was found" with a tick. The paragraph that describes the defect and the checklist note that says it is open are not marked superseded.
- Evidence: the passages above. The history-kept-on-purpose rule applies only if the text is not presented as current; here "a new, live defect" and "it is still open" are written in the present tense under a closed heading.
- How to reproduce or confirm: read `docs/OWNER_ACTIONS.md:2737-2760` and `:2797-2802`, then the section 39 heading (`CORRECTED 2026-09-16`) and `docs/GO_LIVE_READINESS.md:350`; `grep -n "still open" docs/OWNER_ACTIONS.md`.
- Impact: a reader who stops in section 34 believes the live privacy policy still carries two effective dates. Low, since the heading and section 39 are one page-turn away.
- Confidence: confirmed.
- Suggested fix: add a one-line "superseded by section 39, corrected the same day" marker at both passages.
- Live step implied: none.
- Fixed since the pinned commit: no. Unchanged.

### F-DOW-01-014 Section 34 gives two different lifetimes for privacy-policy version 2.2

- Severity: low
- Aspect: Documentation truth, contradiction inside one document
- Where: `docs/OWNER_ACTIONS.md:2620` ("**v2.2 lasted about half an hour**") against `:2671-2673` and `:2680` ("the nine minutes it was the active row (07:40:34 → 07:49:39 UTC)", "The exposure was nine minutes"); `docs/GO_LIVE_READINESS.md:343` also says "half an hour earlier"
- Effective: yes
- What is wrong: 07:40:34 to 07:49:39 is 9 minutes 5 seconds. The "half an hour" figure appears in the paragraph about the fix and in the readiness list; the "nine minutes" figure appears in the paragraph that corrects an earlier false claim and is the one with timestamps. The review correction on #386 changed one and left the other. I cannot tell offline which duration is right: the live `legal_documents` history is not in the repository.
- Evidence: the quoted lines.
- How to reproduce or confirm: `grep -n "half an hour\|nine minutes\|07:40:34" docs/OWNER_ACTIONS.md docs/GO_LIVE_READINESS.md` (I ran it at consolidation: lines 2620, 2671, 2672, 2680 and `GO_LIVE_READINESS.md:343`); 07:40:34 to 07:49:39 is 9 minutes 5 seconds.
- Impact: this is the record of how long a known-inaccurate sub-processor disclosure was customer-visible, which matters if the owner or counsel ever cites it. Low because both figures are short.
- Confidence: confirmed that the document disagrees with itself; which figure is right is unknown (Phase 7: the row timestamps).
- Suggested fix: keep the timestamped figure everywhere, or state both measurements and what each measures.
- Live step implied: a read of the two `legal_documents` rows' `created_at` and the activation window, to settle it.
- Fixed since the pinned commit: no.

### F-DOW-01-015 "Still true on 2026-11-12" says the payment catches show the provider's English error text; they have shown a localised message since 2026-11-19

- Severity: low
- Aspect: Documentation truth, customer-facing messaging
- Where: `docs/OWNER_ACTIONS.md:521-530`
- Effective: yes
- What is wrong: lines 521-525 say "a customer who hits a payment failure can still be shown the provider's raw error text, which is written for developers ... and is not translated", and lines 527-530 add "Still true on 2026-11-12, on the Moyasar-only branch: the catches in `runOnlinePayment` and `verifyPaymentSession` still show `payment-initiate`'s English error text." Both catches now build their message with `failureMessage(e, t, ...)`, which returns `t(messageKey)`, a translated key. The dated sentence was true on its date and is now false, and nothing marks it as superseded, so it reads as the current state and as an open defect.
- Evidence: `apps/mobile/src/features/checkout/CheckoutScreen.tsx:975` (pinned) `message: failureMessage(e, t, { subsystem: 'payment', op: 'initiate', fallbackKey: 'payFailed' }),` and `:1039` `message: failureMessage(e, t, { subsystem: 'payment', op: 'verify', fallbackKey: 'payUnknown' }),`; current tree lines 1021 and 1085. `apps/mobile/src/lib/errors/reportFailure.ts` `failureMessage` returns `t(reportFailure(err, options).messageKey)`. `git log -S"fallbackKey: 'payFailed'"` dates the change to commit db6aa8f, 2026-11-19. The comment at `CheckoutScreen.tsx:1033` reads "Localized, as in the catch in runOnlinePayment above".
- How to reproduce or confirm: open the two lines above; `git log --format='%h %ad' --date=short -S"fallbackKey: 'payFailed'" -- apps/mobile/src/features/checkout/CheckoutScreen.tsx`.
- Impact: an owner or agent reading this can decide a display fix is still needed, or can approve unneeded work; the "Consequence, stated plainly" paragraph is an open-defect claim with no live defect behind it. Whether a given provider message can still reach a customer through a different branch of `failureMessage` was not examined and is outside this slice.
- Confidence: confirmed for the two catch sites; unknown for other paths.
- Suggested fix: mark the 2026-11-12 sentence superseded by the 2026-11-19 change, or delete the paragraph.
- Live step implied: none
- Fixed since the pinned commit: the code was fixed before the pinned commit (2026-11-19); the document was not corrected in either tree (lines 521-530 identical at `50a2241`).

### F-DOW-01-016 "Note for CI" says the payments ownership rule fires nothing for the mobile app; the rule has listed the mobile payment paths since 2026-11-12

- Severity: low
- Aspect: Documentation truth, change control (X18)
- Where: `docs/OWNER_ACTIONS.md:532-535`
- Effective: yes
- What is wrong: the note says the `payments` ownership rule "covers only `supabase/functions/payment-*`, `tap-*` and the shared payment helpers. A freeze-touching change in the **mobile** app fires no rule at all ... Worth widening the rule if these keep appearing." The rule was widened. It lists `apps/mobile/src/app/payment/**`, `PaymentWebView*.tsx`, `apps/mobile/src/features/checkout/CheckoutScreen.tsx` and four more checkout paths, and its own `why` text records that a branch once took a self-declared exception in `CheckoutScreen` and "CI had nothing to say about it". The widening is in commit c15928c (#446, 2026-11-12), the same commit that wrote the "Still true on 2026-11-12" sentence five lines above.
- Evidence: `docs/ownership.json` payments rule, `sources` lines 37-42: `"apps/mobile/src/app/payment/**"`, `"apps/mobile/src/components/PaymentWebView*.tsx"`, `"apps/mobile/src/features/checkout/CheckoutScreen.tsx"`. Current tree: lines 39 and 41. `git log -S"CheckoutScreen.tsx" -- docs/ownership.json` returns c15928c.
- How to reproduce or confirm: `grep -n "CheckoutScreen" docs/ownership.json`. Search validated on a known positive: `grep -c "supabase/functions/payment-" docs/ownership.json` is non-zero.
- Impact: tells a reader that a control is missing when it exists, so the freeze and approval discussion in section 10 under-states what CI already enforces. Read together with DOC-21's finding that any one listed document satisfies a rule, the rule is weaker than "fires", but that is a different defect.
- Confidence: confirmed
- Suggested fix: replace the note with a statement of what the rule covers now, or delete it.
- Live step implied: none
- Fixed since the pinned commit: no (lines 532-535 identical at `50a2241`; the rule itself is unchanged for these paths).

### F-DOW-01-017 Section 17 says the `lazywait-sync` deploy "remains held", and its supersession banner dates the release to 2026-11-18; sections 19 to 22 record the deploys in August

- Severity: low
- Aspect: Contradiction inside one document (X17)
- Where: `docs/OWNER_ACTIONS.md:959-966`, `:968-969`, `:1014-1021` against `:1191-1202`, `:1231`, `:1321`, `:1378-1379`
- Effective: yes
- What is wrong: section 17's body, written 2026-08-24, says "The `lazywait-sync` deploy remains held" (line 968) and "Option 3 remains the current state" (line 1018), meaning hold the deploy. Section 19 records `lazywait-sync` redeployed as v3 on 2026-08-25 (line 1191), v4 on 2026-08-26 (line 1231), v5 on 2026-08-26 (line 1321) and v6 on 2026-08-27 (line 1379), and states at lines 1195-1202 that the v3 deploy shipped add-on and modifier support. The banner added at lines 959-966 says "Superseded 2026-11-18: the deploy is no longer held ... `lazywait-sync` v14 already carried the unmapped-modifier fold-in ... deployed as v15", which implies the hold ran until November. A reader of section 17 alone gets the wrong date and the wrong reason for the release; the banner also does not say that option 3 ended on 2026-08-25. The heat-level decision (option 1) is stated to be open, and section 19 line 1209 says heat level now reaches the kitchen as `details` text, which is option 2 live.
- Evidence: `docs/OWNER_ACTIONS.md:968`: `**Status:** OWNER DECISION, narrowed. **The `lazywait-sync` deploy remains held —`; line 1018: `Option 3 remains the current state, chosen by the owner on 2026-08-24`; line 1191: `**Closed 2026-08-25 — `lazywait-sync` redeployed (version 3).**`.
- How to reproduce or confirm: read the five line ranges; the banner and the body are 9 lines apart.
- Impact: low. The section is under a supersession banner, but the banner's account of why and when is inconsistent with the rest of the register, which is what an owner uses to decide whether a deploy is still pending.
- Confidence: confirmed
- Suggested fix: add to the banner that the hold ended with the 2026-08-25 deploy (section 19) and that the November inventory only found the fold-in already live.
- Live step implied: none
- Fixed since the pinned commit: no (identical at `50a2241`).

### F-DOW-01-018 Section 38 step 5 has a sentence with no verb, and a following paragraph refers to "that prerequisite" which is no longer named

- Severity: low
- Aspect: Documentation truth (X17)
- Where: `docs/OWNER_ACTIONS.md:3289-3290`, `:3294-3296`
- Effective: yes
- What is wrong: step 5 ends with a bare list of two commands: "`eas credentials --platform android`, or a path in `eas.json`. **Do not commit the key itself**". It no longer says what to do with them (upload the key to EAS) because the section was cut from 461 lines (line 3239 says so) and the clause that carried the verb was removed. Directly after the step list, "**That prerequisite is now satisfied, and the ordering it warned about was already reversed.**" refers to a prerequisite and a warned ordering that the shortened section does not contain; the reader has to guess it means the section 34 privacy-policy correction.
- Evidence: `docs/OWNER_ACTIONS.md:3289`: "`eas credentials --platform android`, or a path in `eas.json`. **Do not commit"; `:3294`: "**That prerequisite is now satisfied, and the ordering it warned about was".
- How to reproduce or confirm: `sed -n 3274,3302p docs/OWNER_ACTIONS.md`.
- Impact: step 5 is the one open step of the Play first-release list and the one that needs the private key, so the instruction should be complete. The consequence is a confused reader, not harm.
- Confidence: confirmed
- Suggested fix: restore "Do this with" before the commands, and either name the prerequisite (the section 34 correction, privacy policy v2.3) or delete the paragraph.
- Live step implied: none
- Fixed since the pinned commit: no. Present at `docs/OWNER_ACTIONS.md:3402` and `:3407` at `50a2241`.

### F-DOW-01-019 Section 40.4 says all five Arabic strings are in the branch console and the staff manual and none is customer-facing; one is in the customer app

- Severity: low
- Aspect: Documentation truth (X17)
- Where: `docs/OWNER_ACTIONS.md:3594-3596`, `:3604`, `:3607-3608`
- Effective: yes
- What is wrong: line 3594 says the five strings "reached the branch console and the staff manual", and line 3607 says "None of this is customer-facing money copy, so it is not blocking". The fifth row of the table (line 3604) is «جميع الأحجام غير متوفرة في هذا الفرع حالياً.» "customer app, blocked item". It is customer-facing; only the "money copy" qualifier saves the second statement, and the first is wrong about where it lives.
- Evidence: `apps/mobile/src/i18n/strings.ts` contains that string (found by `git grep -F`); it is absent from `src/components/ops/opsStrings.ts`. The other four are in `opsStrings.ts` and the first is also in `docs/STAFF_MANUAL.md`.
- How to reproduce or confirm: `git grep -n -F "جميع الأحجام غير متوفرة في هذا الفرع حالياً." -- src apps docs`.
- Impact: the customer-facing line is the one a native reader should see first, and the section's "it is not blocking" wording lowers its priority.
- Confidence: confirmed
- Suggested fix: say "four console strings and one customer-app string" and keep "not blocking" for the four.
- Live step implied: none
- Fixed since the pinned commit: no. Present at `docs/OWNER_ACTIONS.md:3707` at `50a2241`.

### F-DOW-01-020 Section 26 says `ready` is the only status whose push copy branches by fulfilment type; current code also branches `delivered`

- Severity: low
- Aspect: Documentation truth (stale against current code), truth of comments
- Where: `docs/OWNER_ACTIONS.md:1772-1773` ("`ready` is the only status whose meaning differs by fulfilment, so it is the only one that branches") and `:1795-1797` ("collapsing the branch ... fail it"); test title `supabase/functions/_shared/pushReadyCopyWiring.test.ts:52` ("selects delivery copy for ready, and only for ready")
- Effective: yes at the current tree; true at the pinned commit
- What is wrong: at the pinned commit `push-dispatch/index.ts:460` branches only on `ready` and the statement was true. In the current tree `supabase/functions/push-dispatch/index.ts:506-516` branches on both: "Only `ready` and `delivered` differ by fulfilment ... `delivered` is the other one (F-X08-004)", with `DELIVERED_PICKUP_COPY` for a pickup. Section 26 is marked CLOSED and dated 2026-09-03, so it is history; but the sentence is written as a general property ("the only one that branches") and the section 35 additions of 2026-11-24 now describe the new pickup `delivered` title.
- Evidence: pinned `push-dispatch/index.ts:458-461` (`const copy = status === 'ready' && order.order_type === 'delivery' ? READY_DELIVERY_COPY : STATUS_COPY[status];`) against current `:512-516` (adds `status === 'delivered' && order.order_type === 'pickup' ? DELIVERED_PICKUP_COPY`).
- How to reproduce or confirm: compare `supabase/functions/push-dispatch/index.ts:458-461` in the pinned tree with `:506-516` in the current tree, and `docs/OWNER_ACTIONS.md:1772-1773`.
- Impact: none to customers. A reader relying on section 26 to reason about which statuses vary would be wrong. Low.
- Confidence: confirmed.
- Suggested fix: add "as of 2026-09-03" to the sentence, or point to the current `DELIVERED_PICKUP_COPY` branch.
- Live step implied: none.
- Fixed since the pinned commit: not applicable (the code moved, the document did not).

### F-DOW-01-021 The file's own header and opening sentence describe a different document

- Severity: low
- Aspect: Documentation truth (X17)
- Where: `docs/OWNER_ACTIONS.md:3`, `:5`
- Effective: yes
- What is wrong: line 3 says the file was "Updated 2026-08-24". The slice alone records decisions dated 2026-11-11, 2026-11-12 and 2026-11-18 (lines 32-45, 527, 546, 959-966), and the file runs to section 61 with later dates. Line 5 says "Historical solved items remain available in Git/PR history; they are not repeated here as if they were still open." The slice repeats solved items at length, several under a "closed" or "done" heading: section 12 ("resolved 2026-08-12"), section 18's resolved ledger contradiction, section 19's three "Closed" blocks, section 21 ("APPLIED ... (closed)") and section 22's apply and deploy tables. The sentence is the reader's instruction for how to treat everything below it, and it is untrue of the file.
- Evidence: `docs/OWNER_ACTIONS.md:3`: `> **Updated 2026-08-24.** This file lists work that cannot be completed safely ...`. Line 5: `Historical solved items remain available in Git/PR history; they are not repeated here as if they were still open.` Section headings at lines 556, 1329, 1372 (`APPLIED + DEPLOYED 2026-08-27`). `git log -1 -- docs/OWNER_ACTIONS.md` in the current tree: last edit 2026-11-25.
- How to reproduce or confirm: `sed -n 3,5p docs/OWNER_ACTIONS.md`; `grep -n "2026-11" docs/OWNER_ACTIONS.md | head`.
- Impact: a reader who trusts line 3 treats sections written after 2026-08-24 as out-of-date, and one who trusts line 5 skips the dated "superseded" banners the file uses to mark current from historical.
- Confidence: confirmed
- Suggested fix: date the header by the last edit or drop the date, and say that closed sections are kept as the apply and deploy record.
- Live step implied: none
- Fixed since the pinned commit: no. Lines 3 and 5 are identical at `50a2241`.

### F-DOW-01-022 Finished sections keep their pre-apply narrative, and several live-state statements carry no date, against the file's own closeout rule

- Severity: low
- Aspect: Documentation truth (X17), document structure, ownership and closeout rule
- Where: `docs/OWNER_ACTIONS.md` sections 23 (`:1614-1670`), 24 (`:1672-1690`), 26 (`:1742-1848`), 30 (`:2357-2395`, plus the old item kept to `:2429`), 32 (`:2464-2555`), 34 (`:2604-2802`), and sections 48 (`:4992-5074`), 49 (`:5076-5102`), 50 (`:5104-5145`, note at `:5113-5114`), 51 (`:5147-5200`), 53 to 58; undated live-state statements at `:1709-1710`, `:2034-2036`, `:2046-2047`; the rule is the "Owner-action closeout rule" at the end of the file (`:5780-5789` pinned). Merged from two slice findings that describe the same pattern in sections 22-35 and 48-58.
- Effective: yes
- What is wrong: the closeout rule says to "remove or mark the item resolved", to "avoid leaving 'currently' statements that depend on an old dashboard snapshot", and that "This file is a current decision register, not an incident diary." The file does the opposite in two places. (a) Sections 24 and 25 themselves say "On completion ... delete this section" while larger closed sections are kept with their full narrative, and several snapshot statements carry no "as of": "every Meta delivery-status callback has been rejected with a 503 for as long as the row has been in this state" (`:1709-1710`), "Nothing has been enabled and no alert has reached anyone. The flag is still false" (`:2034-2036`), "`INCIDENT_RESPONSE.md` §1b's named watcher is still what actually tells you when something breaks" (`:2046-2047`), all written between 2026-09-02 and 2026-09-07. (b) Most of sections 48-58 begin with a DONE paragraph and then keep "**Opened 2026-11-12.** ... is written, validated and NOT applied", "Proposed" number tables, "Live fact, read 2026-11-12" and future-tense numbered steps. Section 48 records the owner's chosen numbers 50/5/10 in its DONE paragraph and then asks the owner to "Decide the three numbers" (`:5047`); section 50 line 5113 still carries "_This number may need renumbering: a parallel pull request also adds an owner-action section._" for a section that has been number 50 for a week; section 54 interrupts its numbered list with a DONE paragraph between steps 1 and 2 (`:5310-5312`).
- Evidence: the quoted lines; the rule text is at the end of the file. Related: `F-DOW-01-021` (the header says the file does not repeat solved items) and `F-DOW-01-005` (the cost of this pattern: two applied migrations still read as open steps).
- How to reproduce or confirm: read the first two paragraphs of each section from 48 to 58, and the three live-state sentences above.
- Impact: low. It makes the register long (the file grew by 376 lines in the following week) and hides what is still open: an owner scanning for pending actions has to read each DONE section to know. For Phase 7 the undated statements need rechecking before any is read as true today.
- Confidence: confirmed that the pattern exists; whether each live statement is still true is unknown offline.
- Suggested fix: add an "as of" date to each live-state sentence, move finished sections to a history document and keep this file to open items with a one-line pointer per finished one.
- Live step implied: read-only recheck in Phase 7 of the `whatsapp` integration row (key presence only), `operations_alert_settings.external_dispatch_enabled`, and the outbox email-row count.
- Fixed since the pinned commit: no. The current file is longer (6167 lines) and keeps the same pattern.

### F-DOW-01-023 Section 12 labels a 79-file, 85-row ledger snapshot "Current verified snapshot", and says MIGRATIONS.md is 137 KB

- Severity: low
- Aspect: Documentation truth (X17)
- Where: `docs/OWNER_ACTIONS.md:556-574`
- Effective: yes
- What is wrong: the section is titled "resolved 2026-08-12" and its list is introduced with "Current verified snapshot:", giving 79 repository migration files, 85 live history rows and latest version 20260810 (the digits are in the file). The repository holds 162 migration files at the pinned commit and 169 in the current tree. Line 574 says "The 137 KB `MIGRATIONS.md` historical ledger"; the file is 816 093 bytes at the pinned commit and 923 902 bytes now. `CLAUDE.md` section 8 carries the live counts and says never to extend a dated count by arithmetic, so the number is bounded in time, but the word "Current" is not.
- Evidence: `docs/OWNER_ACTIONS.md:562-566`: `Current verified snapshot:` / `- repository migration files: **79**;` / `- live ... rows: **85**;`. `ls supabase/migrations/*.sql | wc -l` gives 162 (pinned) and 169 (current). `wc -c docs/MIGRATIONS.md` gives 816093 (pinned) and 923902 (current).
- How to reproduce or confirm: the two commands above.
- Impact: low; the section is marked resolved and dated. It is a stale present-tense label in a register the file calls "Current Decision Register".
- Confidence: confirmed
- Suggested fix: relabel as "Snapshot on 2026-08-12" and drop the KB figure or recompute it.
- Live step implied: none
- Fixed since the pinned commit: no (lines 556-574 identical at `50a2241`).

### F-DOW-01-024 Section 16 cites path:line locations that no longer resolve, and says "three consequences" before five bullets

- Severity: low
- Aspect: Documentation truth, references (X17)
- Where: `docs/OWNER_ACTIONS.md:903-904`, `:907`, `:921-922`, `:836-838`
- Effective: yes
- What is wrong: four things.
  1. Line 903-904 cites `index.ts:198-204` for `profile?.role === 'admin' ? user.id : null`. That is the pre-fix code; the file now carries it only inside a comment block at `push-dispatch/index.ts:268` (pinned) and `:317` (current), and lines 198-204 are unrelated send code.
  2. Line 907 cites `supabase/config.toml:43-44` for `verify_jwt = false` on `push-dispatch`. The setting is at lines 47-48 (both trees).
  3. Lines 921-922 cite `docs/SECURITY_REVIEW.md` `:107, :181, :206, :295` as the places that call `push-dispatch` an inert stub. At the pinned commit the lines that say so are 143, 239-240, 264 and 353 (a 36-line correction note was added at the top, lines 23-34), and the cited lines are about other things (line 107 "still needs a valid signature + amount match", 181 about `legacyKeyGuard`, 206 about auto-refresh, 295 a summary sentence). The correction note at `docs/SECURITY_REVIEW.md:23-25` names the four places by section (4, 8, 9 and the closing risk list), not by line.
  4. Line 836 says "Three consequences the owner should hold:" and five top-level bullets follow (lines 838, 867, 902, 921, 926).
- Evidence: `grep -n "role === 'admin'" supabase/functions/push-dispatch/index.ts` gives 268 (pinned) and 317 (current), both inside a block comment. `grep -n "functions.push-dispatch" -A1 supabase/config.toml` gives 47-48. `grep -n "push-dispatch" docs/SECURITY_REVIEW.md` gives 23, 24, 34, 37, 143, 239, 264, 353; `sed -n 107p` and the other three cited lines contain no mention of `push-dispatch`. Positive control for the search: line 143 matches.
- How to reproduce or confirm: the commands above.
- Impact: a reader trying to confirm the history of the AAL1 broadcast defect lands on unrelated lines; the historical claim itself (the old check, the `verify_jwt = false` setting) is correct.
- Confidence: confirmed
- Suggested fix: cite by symbol or heading rather than line; fix the count word.
- Live step implied: none
- Fixed since the pinned commit: no (lines identical at `50a2241`).

### F-DOW-01-025 Two code line references in section 34 no longer point at what they describe

- Severity: low
- Aspect: Documentation truth, references that resolve
- Where: `docs/OWNER_ACTIONS.md:2669-2670`
- Effective: yes
- What is wrong: the text says `src/legal/main.ts:122` "fetches `legal_documents` on page load" and `apps/mobile/src/services/api.ts:238` "queries the same table from the app". In the pinned tree, `src/legal/main.ts:122` is `docs = null;` (the fetch is at `:125`), and `apps/mobile/src/services/api.ts:238` is the signature of `readLoyaltyExpiry` on the `app_settings` table; the `legal_documents` queries are at `:295` and `:299` (`:301` and `:305` in the current tree). The other four references in the section (`MapSearchBox.tsx:51`, `LocationPickerMap.tsx:188`, `LocationPickerMap.web.tsx:126`, `loginAvailability.ts:85`) resolve correctly.
- Evidence: `sed -n 122p src/legal/main.ts` gives `docs = null;`; `sed -n 238p apps/mobile/src/services/api.ts` gives the `readLoyaltyExpiry` line; `grep -n legal_documents` gives `main.ts:125` and `api.ts:295,299`.
- How to reproduce or confirm: `sed -n 122p src/legal/main.ts`; `sed -n 238p apps/mobile/src/services/api.ts`; `grep -n legal_documents src/legal/main.ts apps/mobile/src/services/api.ts`.
- Impact: a reader following the reference to confirm the "customer-visible for nine minutes" claim lands on the wrong code. Cosmetic.
- Confidence: confirmed.
- Suggested fix: cite by function name (`legal.list`, the fetch in `main.ts`) rather than by line number, since line numbers rot.
- Live step implied: none.
- Fixed since the pinned commit: no. Current lines are `main.ts:125` and `api.ts:301,305`; the document text is unchanged.

### F-DOW-01-026 Section 22 says the ticket "surfaced three further items"; the section lists five lettered items

- Severity: low
- Aspect: Documentation truth, counts
- Where: `docs/OWNER_ACTIONS.md:1412` ("That ticket surfaced three further items, below.") against the items A to E at `:1422`, `:1434`, `:1443`, `:1473`, `:1479`
- Effective: yes
- What is wrong: five lettered items follow, A to E, and the numbered list above them has two more. A, C, D and E are struck or marked done; B (report the Arabic reversal to the POS vendor) carries no done marker. The section heading says "(one action open)", which matches B only if the reader works that out.
- Evidence: the quoted lines.
- How to reproduce or confirm: count the lettered items between `docs/OWNER_ACTIONS.md:1412` and `:1479`.
- Impact: none beyond a reader being unsure whether items were dropped. Low.
- Confidence: confirmed.
- Suggested fix: correct the count or remove it, and name item B as the open action in the heading.
- Live step implied: for B, whether the vendor has fixed the receipt rendering is unknown.
- Fixed since the pinned commit: no.

### F-DOW-01-027 Section 22 still says the Moyasar migration is "the only unapplied migration" and "the frozen one"

- Severity: low
- Aspect: Documentation truth, history presented as current
- Where: `docs/OWNER_ACTIONS.md:1466-1471` ("**`20260824..._moyasar_payment_provider` is now the only unapplied migration** ... that target is the frozen one (§6)")
- Effective: yes
- What is wrong: section 2 of the same file is headed "DECIDED 2026-11-11: Moyasar" and `CLAUDE.md:107` (pinned) says "**Superseded 2026-11-11: the freeze below is kept as history.**" Section 47.2 (`:4330`) is the step that applies that file. The 2026-08-27 sentence is accurate for its date and is not marked as superseded, and the dated heading of section 22 does not say "as of".
- Evidence: the quoted lines against `docs/OWNER_ACTIONS.md:32` (current numbering, section 2 heading) and `CLAUDE.md:107`.
- How to reproduce or confirm: read `docs/OWNER_ACTIONS.md:1466-1471` beside the section 2 heading and `CLAUDE.md:107` (pinned).
- Impact: low; a reader sees a dated paragraph in a dated section. It also repeats the "name the target by version" instruction, which remains correct.
- Confidence: confirmed.
- Suggested fix: prefix with "As of 2026-08-27" and a pointer to section 47.
- Live step implied: none.
- Fixed since the pinned commit: no.

### F-DOW-01-028 Section 45 says sections 43 and 44 are "taken by the PDPL work in an open pull request"; both are in this file

- Severity: low
- Aspect: Documentation truth (X17)
- Where: `docs/OWNER_ACTIONS.md:4120-4121`
- Effective: yes
- What is wrong: the sentence explains why the numbering skips from 42 to 45 when section 45 was written in parallel with the PDPL work. Sections 43 ("Privacy policy — device location", line 3966) and 44 ("PDPL", line 4002) are now immediately above it, so the sentence names an open pull request that has merged and describes a gap that does not exist.
- Evidence: `docs/OWNER_ACTIONS.md:4120-4121`: "(§43 and §44 are taken by the PDPL work in an open pull request.)"; the headings at `:3966` and `:4002`.
- How to reproduce or confirm: `grep -n "taken by the PDPL work\|^## 43\.\|^## 44\." docs/OWNER_ACTIONS.md`.
- Impact: none beyond a stale sentence that suggests unfinished work.
- Confidence: confirmed
- Suggested fix: delete the parenthesis.
- Live step implied: none
- Fixed since the pinned commit: no. Present at `docs/OWNER_ACTIONS.md:4233-4234` at `50a2241`.

### F-DOW-01-029 "`google-services.json` ... contains no secret" omits that it holds a Google API key

- Severity: info
- Aspect: Secrets and data boundaries (X03), documentation truth
- Where: `docs/OWNER_ACTIONS.md:297` (`contains no secret`), `:539` (`client-visible config and is safe to commit`)
- Effective: yes
- What is wrong: `apps/mobile/google-services.json` contains a `current_key` entry that starts `AIza` (first four characters recorded, per plan rule 5). That is a Firebase client API key, designed to ship in the app, so committing it is normal and line 539's "client-visible config" is the accurate description. Line 297's "contains no secret" is true only in that sense. Secret scanners flag the pattern, and whether the key is restricted to the app's package name and the Firebase APIs in Google Cloud is not stated anywhere in the slice and cannot be seen from the tree.
- Evidence: `apps/mobile/google-services.json:18` `"current_key": "AIza…"` (value shortened); line 12 `"package_name": "sa.com.spicymeal.app"`.
- How to reproduce or confirm: `grep -n current_key apps/mobile/google-services.json`. Whether the key has application and API restrictions is unknown (Google Cloud console).
- Impact: none by itself; an unrestricted key could be used for billing abuse of Firebase and Google APIs.
- Confidence: confirmed for the key's presence; suspected for the missing restriction.
- Suggested fix: say "a public client API key, no private credential" and record whether it is restricted.
- Live step implied: a check of the key's restrictions in the Google Cloud console, owner action.
- Fixed since the pinned commit: no (file and lines unchanged at `50a2241`).

### F-DOW-01-030 Section 23 says the only mention of `latency-probe` across the repository is that section

- Severity: info
- Aspect: Documentation truth, "a search proves nothing" claims
- Where: `docs/OWNER_ACTIONS.md:1634` ("across every ref and the whole object store the only mention is this section")
- Effective: yes
- What is wrong: it was a dated verification (2026-09-03). In the pinned tree `docs/GO_LIVE_READINESS.md:376` (D8, "withdrawn 2026-09-10") and `docs/BACKUP_RECOVERY.md:246` both name `latency-probe`, and `docs/OWNER_ACTIONS.md:3205` (section 37) does too. All of these point back to section 23, so nothing is hidden; the sentence is simply no longer true as written. The other claims in that row hold in the pinned tree: no `supabase/functions/latency-probe/` directory, no `config.toml` stanza.
- Evidence: `grep -rn latency-probe` over the pinned tree lists those files; known positive: section 23's own heading line.
- How to reproduce or confirm: `grep -rn latency-probe docs` in the pinned tree (known positive: the section 23 heading line); then `ls supabase/functions | grep latency` returns nothing, as the section says.
- Impact: none.
- Confidence: confirmed.
- Suggested fix: date the claim "as of 2026-09-03" or say "no source or configuration, only documentation".
- Live step implied: none.
- Fixed since the pinned commit: no. The same three documents mention it in the current tree.

### F-DOW-01-031 Section 40's "never tested" rows and device inventory are dated 2026-09-20/21 and are not revisited anywhere in the file

- Severity: info
- Aspect: Documentation truth (X17)
- Where: `docs/OWNER_ACTIONS.md:3411-3418`, `:3445-3466`
- Effective: unknown
- What is wrong: the status table says checkout refusal by name and the all-sizes-closed case were "NEVER TESTED", and the precondition paragraph says 5 active iOS devices were last seen 2026-09-16 and four of them predate the customer half. Neither statement has a later dated update in the file (the slice is identical to the current tip here), although the file records the owner moving to iOS build 29 on 2026-11-18 (line 3899) and many more builds. It is not clear whether the per-size closing work was ever closed out.
- Evidence: `docs/OWNER_ACTIONS.md:3417-3418`: "**checkout refuses by name** | **NEVER TESTED** | no evidence of any kind". The only dated measurements are 2026-09-20 and 2026-09-21.
- How to reproduce or confirm: live read of `branch_variant_availability` audit trail for any closure after 2026-09-21 (Phase 7).
- Impact: none by itself; a reader cannot tell whether the open items are still open.
- Confidence: suspected
- Suggested fix: add a "state as of" line, or close the section with the date it was last checked.
- Live step implied: none
- Fixed since the pinned commit: no. Present at `docs/OWNER_ACTIONS.md:3530-3531` at `50a2241`.

### F-DOW-01-032 The document says a code comment names the wrong runtime version; the comment is unchanged

- Severity: info
- Aspect: Truth of comments (X17)
- Where: `docs/OWNER_ACTIONS.md:4571-4572`; `supabase/functions/_shared/moyasarHttp.ts:24`
- Effective: yes
- What is wrong: the document says "the edge-runtime source has it from 1.69.0 (the code comment says 1.68.0, one release early)". The code comment still reads "PR #515 (merged 2025-03-18, released in 1.68.0) exposed Deno.createHttpClient to user workers". The proxy document (`docs/integrations/Moyasar_Static_IP_Proxy.md`, current lines 397-404) agrees that the source shows 1.69.0. The version does not change behaviour, because production runs 1.77.9 per the same paragraph. It is recorded as known and left in place.
- Evidence: the two lines quoted. The search for "1.68" found the comment, so the grep was proven on a known positive.
- How to reproduce or confirm: `grep -n "released in 1.6" supabase/functions/_shared/moyasarHttp.ts`.
- Impact: none today; a reader of the code is told a wrong version by a comment the repository itself calls wrong.
- Confidence: confirmed (the claim about 1.69.0 itself is an external source reading I did not re-verify).
- Suggested fix: correct the comment when the file is next touched.
- Live step implied: none (a comment-only edit changes no bundle's behaviour, but any edit to the file changes its hash for the deploy read-back).
- Fixed since the pinned commit: no.

## Not verified (all live state, left for Phase 7)

- Required-check configuration, plan, database size and backup state, token scope, repository visibility, number of Supabase projects (section 5, 7, 11, 16).
- Deployed function versions and read-back hashes in sections 16, 19, 20, 22, 46, 51, 55, 57 and 60, including whether `push-dispatch` is at v10 or later and whether the four payment bundles were redeployed after the `paymentSync.ts` fix (006, 011).
- Whether `PAYMENT_ALLOW_TEST_CHECKOUT` and `PAYMENT_TEST_CHECKOUT_CUSTOMER_IDS` are set, whether Online Payment is on, and the payment row's mode (002, 003).
- Whether the two applies in sections 59 and 61 had owner approval (005); `EXPO_ACCESS_TOKEN` and Enhanced Security state (008).
- The live shape of `auth.users.phone` (a count of rows without a leading plus, aggregate only) and whether any reviewer number was mapped with the section 27 query (001).
- Row timestamps of the privacy policy versions 2.2 and 2.3 (014); restrictions on the Firebase client key in Google Cloud (029); Play and Apple deadlines quoted from vendor pages; legal citations in section 44; Moyasar, QuotaGuard and Supabase runtime statements in 47.11, 47.12 and 47.18.
