# Findings: DRF-04 (card-payments fact-checks, four files; generated reference, three files)

Audited at the pinned commit `fe53628`. Every line of all seven files was read in one consecutive range each. "Current tree" is the default-branch tip `50a2241`.

No critical or high findings.

The four dated reviews are point-in-time evidence by their own banner, and they hold up: of about 55 code, migration and document citations checked, every one that can be tested resolved at the commit the reviews name (`04eb351`, 43 commits before the pin), apart from the three wrong line numbers in F-DRF-04-001. Every finding in them is answered in the matching draft's fix log (payment 4 blocking, 6 should-fix, 9 nits; privacy 2, 5, 8 and an aside; store 3, 10, 11; proxy 8 and 11). The five product defects they record are tracked elsewhere and were not re-filed here: the account-erasure cascade of payment records (F-DBM-04-001, fixed in the current tree by the `20261023` payment_records_retention_and_limits migration), the missing phone and order-limit checks on the online path (PG-17, `results/cross/X03-payments-refunds.md`, still open at the pin and in the current tree), the saved payment session that blocks a cash order for the same cart (PG-04, partly addressed), the code comment that dates the proxy client to runtime 1.68.0 (F-DLG-02-006, F-DOC-14-010), and the removed `update-online-payment` call (stale-by-fix, see the claims register).

The three generated files were regenerated from a clean export of `fe53628` with `node scripts/docs-generate.mjs`: all three are byte-identical to the tracked copies. `--check` reports "up to date", and a one-line edit to the scratch copy made `--check` fail with exit 1, so the check can fail. On a clean export of `50a2241` the check also passes; `README.md` and `ci-and-scripts.md` are identical to the pinned copies, and `app-surface.md` differs only in three counts and one added panel row.

## Reconciliation

Not applicable: DRF is not a critical-tier family.

### F-DRF-04-001 The reviews cite code by `path:line` at a commit the banner never names, and 15 of 23 sampled citations no longer resolve

- Severity: low
- Aspect: documentation truth, traceability
- Where: `docs/readiness/20261113-card-payments-reviews/payment_policy.review.md:3-8` and `:11`; `privacy_policy.review.md:3-8` and `:12`; `store_answers.review.md:3-8` and `:12`; wrong even at the named commit: `store_answers.review.md:18` and `:74`
- Effective: yes
- What is wrong: the banner in each file says that line numbers such as "Draft L234" refer to the earlier draft. It does not say that the code, migration and document line numbers refer to `04eb351`; that commit is named only in one body line of each file (payment L11, privacy L12, store L12). The proxy review has no code line numbers, so it is not affected. Since `04eb351` the checkout, payment and verification code moved, so the citations are unusable against any current tree. Three citations were wrong at `04eb351` as well: `LISTING_COPY.md:126, 165` for the sentence that points readers at the terms, and `OWNER_ACTIONS.md:2647-2675` for "A legal correction is two steps, not one".
- Evidence: a script tested 23 citations (file, line range, expected text) against three exports. At `04eb351`: 21 of 23 resolve; the two misses are both `LISTING_COPY.md`. At the pin `fe53628`: 8 of 23. At the tip `50a2241`: 7 of 23. Examples that miss at the pin: `CheckoutScreen.tsx:415` (now a comment about `loyaltyOverride`), `CheckoutScreen.tsx:727-733`, `strings.ts:208` and `:569` (`payBelowMinimum` is now at 228 and 610), `moyasarVerify.ts:584`, `payment/checkout.tsx:187`. At `04eb351` the terms sentence is at `LISTING_COPY.md:124` (Arabic) and `:166` (English), and the quoted two-steps sentence is at `OWNER_ACTIONS.md:2678`. The 21 of 23 at the named commit is the positive control that shows the method finds real hits.
- How to reproduce or confirm: export the three trees with `git archive <commit> | tar -x`, then read each cited range, or `sed -n '415p' apps/mobile/src/features/checkout/CheckoutScreen.tsx` in the pinned tree.
- Impact: a maintainer who follows a review's `path:line` in the current tree lands on unrelated code and may conclude that the claim is false or already fixed. The reviews are evidence for owner decisions on legal text, so a reader who cannot re-check them leans on the reviewer's word. No customer or money effect.
- Confidence: confirmed
- Suggested fix: direction only: state `04eb351` in each banner as the commit every code reference is relative to, and correct the three wrong citations.
- Live step implied: none.
- Fixed since the pinned commit: no. The five review files have the same blobs at the tip (`payment_policy.review.md` is `44324372` at both); 7 of 23 citations resolve there.

### F-DRF-04-002 The payment-policy review contradicts itself on how many points the app applies, and its suggested wording is the false half

- Severity: low
- Aspect: documentation truth, legal wording
- Where: `docs/readiness/20261113-card-payments-reviews/payment_policy.review.md:26` and `:28` against `:31` (and `:32` in Arabic)
- Effective: yes
- What is wrong: finding B2 first states the true rule, then proposes wording that denies it. Line 26 quotes the live Loyalty Terms: "your whole available balance is applied, up to the value of the order". Line 28 says the points discount "is capped at the order value" and quotes `least(round(...), v_pre_loyalty)`. Line 31 then proposes for the policy: "the app always applies your whole points balance, not part of it". That is false whenever the balance exceeds the order, and the Arabic on line 32 says the same. The draft's own fix log catches it and does not use it (`docs/legal/PAYMENT_POLICY_CARD_PAYMENTS_DRAFT.md`, fix log entry B2: "untrue when the balance exceeds the order ... so the Loyalty Terms' own words are used"). The same file, and the privacy and proxy reviews, carry other suggested wordings that the matching draft rejected or changed, each with a reason in its fix log: payment N4 ("once the branch accepts the order"), privacy item 13 (the masculine and feminine example), privacy item 4 ("receives"), proxy S2 (the "Your IPs are yours alone" quote answers an Enterprise question) and proxy S7 (the replacement reason was not adopted).
- Evidence: `payment_policy.review.md:26` "Live offers_loyalty_terms v2.2: ... your whole available balance is applied, up to the value of the order."; `:28` "The points discount is capped at the order value"; `:31` "the app always applies your whole points balance, not part of it". In the pinned tree `compute_order_snapshot` (latest definition: the 20260924 place_order_variant_availability migration in `supabase/migrations`, lines 460-463) sets `v_loyalty_redeemed := least(..., floor(v_pre_loyalty / v_per_point)::int)`, and `place_order` does the same at line 933 of that file, so only up to the order value is applied.
- How to reproduce or confirm: read the three review lines; read the SQL lines above.
- Impact: a person who copies the review's "Correction" text into the published Payment Policy would put a false statement about customers' points into a legal document, in both languages. The banner tells the reader to read the draft for the current text, which is the only thing that prevents this.
- Confidence: confirmed
- Suggested fix: direction only: mark the retracted "Correction" lines in each review with a pointer to the fix-log entry that supersedes them, or remove the suggested wording from the review.
- Live step implied: none. Publishing the policy text is an owner action, and the draft already carries the correct sentence.
- Fixed since the pinned commit: no. The file is identical at the tip.

### F-DRF-04-003 The generated README says `docs:check` does three things; it does four

- Severity: low
- Aspect: documentation truth
- Where: `docs/reference/README.md:26` (source `scripts/docs-generate.mjs:696`); `package.json` script `docs:check`
- Effective: yes
- What is wrong: the README labels the command "drift, ownership, and recorded-hash freshness". The script chains four commands: `docs-generate.mjs --check`, `docs-check-ownership.mjs`, `check-recorded-hashes.mjs` and `check-test-phone-numbers.mjs`. The fourth is the phone-number allowlist, which fails a change that adds number-shaped text. A contributor who reads the README does not learn that a plain document edit can fail on a number.
- Evidence: `docs/reference/README.md:26` "npm run docs:check   # drift, ownership, and recorded-hash freshness"; `docs/reference/ci-and-scripts.md:41` lists all four commands for the same script; `.github/workflows/docs.yml:83` calls the phone check "The fourth member of `npm run docs:check`".
- How to reproduce or confirm: `node -e "console.log(require('./package.json').scripts['docs:check'])"` prints the four commands.
- Impact: a documentation author hits an unexplained CI failure on a date, identifier or hash that looks like a phone number. Slight.
- Confidence: confirmed
- Suggested fix: direction only: change the comment in the generator, then regenerate.
- Live step implied: none.
- Fixed since the pinned commit: no. `docs/reference/README.md` is identical at the tip.

### F-DRF-04-004 The "Purpose" columns of the generated reference are blank or wrong for 7 of 22 panels and 3 of 24 scripts

- Severity: low
- Aspect: documentation truth, generator output
- Where: `docs/reference/app-surface.md:71` (BranchDataImportPanel), `:72` (BranchPoliciesPanel), `:81` (MenuManagementPanel), `:83` (OperationsAlertsPanel), `:87` (ReportsPanel), `:88` (SettingsPanel), `:89` (StaffAccessPanel); `docs/reference/ci-and-scripts.md:65`, `:75`, `:77`
- Effective: yes
- What is wrong: the generator takes the first comment in each file as its description. Seven panel rows are not descriptions: one is the licence tag, two are comments about implementation, and four are an em dash. In the script list, `check-test-phone-numbers.mjs` is described by its licence tag, and `branch-audit.sh` and `checkout-preview-parity.sh` have no description although both open with a comment block. The generator's comment reader handles `/* */` and `//` headers only, not `#`.
- Evidence: `app-surface.md:71` "BranchDataImportPanel | @license SPDX-License-Identifier: Apache-2.0"; `:72` "BranchPoliciesPanel | Lazy so mapbox-gl loads only when an admin opens the zone editor"; `:83` "OperationsAlertsPanel | The three filter selects. Native <select> is deliberate"; `:81` "MenuManagementPanel | —". `ci-and-scripts.md:75` "check-test-phone-numbers.mjs — @license SPDX-License-Identifier: Apache-2.0". `scripts/branch-audit.sh:3` starts "# branch-audit.sh — classify every remote branch as merged / stale / active." The doc's own intro (`app-surface.md:66`) promises each row is "summarised from each file's header comment".
- How to reproduce or confirm: open the rows above; run `head -8 scripts/branch-audit.sh`.
- Impact: the reference exists "to find the code for a screen someone is describing"; for a third of the panels it does not help. No effect on behaviour.
- Confidence: confirmed
- Suggested fix: direction only: skip licence-tag comments, accept `#` headers, and require the leading comment to come before the first import.
- Live step implied: none.
- Fixed since the pinned commit: no. The same rows are present at the tip (`app-surface.md` at the tip has one more panel, AccountDeletionReviewPanel, and the same defects).

### F-DRF-04-005 The route table says "the file path is the route", and prints route-group folders that never appear in a URL

- Severity: low
- Aspect: documentation truth, generator output
- Where: `docs/reference/app-surface.md:15` and `:19-23`; generator `scripts/docs-generate.mjs`, function `toUrl` inside `generateAppSurface`
- Effective: yes
- What is wrong: the text says the file path is the route. In expo-router a folder in parentheses is a group and is not part of the URL. The table prints `/(auth)/login`, `/(tabs)`, `/(tabs)/orders` and `/(tabs)/profile` as routes, and prints `/` (from `app/index.tsx`) and `/(tabs)` (from `app/(tabs)/index.tsx`), which are both the root URL, as two different routes. The app's own code knows both spellings: `returnPath.ts:29-34` maps `/orders` to `/(tabs)/orders` and calls the map "keyed by every spelling the app produces". A reader who builds a deep link from the table (`spicymeal://(tabs)/orders`) gets the wrong URL.
- Evidence: `apps/mobile/src/features/auth/returnPath.ts:33-34`: `'/orders': '/(tabs)/orders', '/(tabs)/orders': '/(tabs)/orders'`; `:29` "keyed by every spelling the app produces for them"; `:39` "as `usePathname()` reports them". `apps/mobile/app.json:9` `"scheme": "spicymeal"`. `app-surface.md:19` and `:21`: `/` and `/(tabs)` both listed.
- How to reproduce or confirm: compare `app-surface.md:19-23` with `returnPath.ts:29-34`.
- Impact: a wrong deep link or URL in a runbook or a support answer. The file column is still correct, so the harm is small.
- Confidence: likely (the URL rule is expo-router's documented behaviour; the app's own mapping shows both forms, and no device was run)
- Suggested fix: direction only: strip group segments in the URL column and add a column for the file-based route, or explain the notation.
- Live step implied: none.
- Fixed since the pinned commit: no. Rows 19-23 are identical at the tip.
