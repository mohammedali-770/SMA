# DELTA-17: CLAUDE.md and fifteen documents under docs/

Slice DELTA-17 of the delta audit (pinned fe53628, tip 6220ee3). Sixteen files,
all documents. Every changed hunk was read from the diff and in the current file;
claims about code, counts, commits and migrations were checked against the tree
at the tip (method in the TSV notes). Live-state claims were not re-read and are
listed under "Not verified". No critical or high findings. Six low or info
findings.

### F-DELTA-17-001 The section 8 pointer says each "Current position" or "Superseded" paragraph supersedes the ones after it, which is false for the first block

- Severity: low
- Aspect: documents (contradiction inside one document, plan 5.8)
- Where: CLAUDE.md:204 (the new pointer), CLAUDE.md:208-298 (the August "Superseded" paragraphs and the table), CLAUDE.md:320 (the newest position)
- Effective: yes (the text is the operating rulebook; no code runs it)
- What is wrong: line 204 gives a reading rule, "each 'Current position' or 'Superseded' paragraph supersedes the ones after it in the text". That holds from line 320 down (newest first). It does not hold for lines 208-298, where the 2026-08-25, 08-26, 08-27 and 08-28 "Superseded" paragraphs sit ABOVE the newest paragraph and are the oldest in time. Read literally, "Superseded 2026-08-25" supersedes everything after it, including the 2026-11-24 position. The first half of the sentence (go to the paragraph headed "Current position 2026-11-24 (later)") is correct and is the part that works.
- Evidence: `CLAUDE.md:204`: "…and each "Current position" or "Superseded" paragraph supersedes the ones after it in the text." `CLAUDE.md:208`: "**Superseded 2026-08-25 — the two variant migrations are now APPLIED.**" `CLAUDE.md:296`: "**Superseded 2026-08-28 — read the paragraph below this table before acting on any count here.**" `CLAUDE.md:320`: "**Current position 2026-11-24 (later)…". A search for the heading style (`grep -n "^\*\*Superseded\|^\*\*Current position" CLAUDE.md`) returns lines 208, 210, 223, 242, 276, 296, 320, 322, 324, 377 and on, so the search term finds known positives.
- How to reproduce or confirm: `grep -n "^\*\*Superseded\|^\*\*Current position" CLAUDE.md | head -12` and compare the dates in order.
- Impact: a reader or agent who applies the rule literally to the first block can take an August paragraph as the standing position. The pointer's first sentence names the right paragraph, so the harm needs a reader to follow the second sentence instead of the first. Plan 5.8 asks that the current position be unambiguous; it now is, by the first sentence only.
- Confidence: confirmed (text comparison)
- Suggested fix: restate the rule as "from the 2026-11-24 paragraph downwards, newer paragraphs come first; the August paragraphs above it are the per-file apply record and supersede nothing".
- Live step implied: none (a documentation change on a purpose branch)

### F-DELTA-17-002 The retention audit's new banner says all three gaps are closed; the order-number prefix is closed on one screen only

- Severity: low
- Aspect: documents (claim versus code)
- Where: docs/BRANCH_FEATURE_RETENTION_AUDIT.md:7-18 (banner), :140-146 (gap 3 text); apps/mobile/src/features/orders/view/ConfirmationHero.tsx:29,54; apps/mobile/src/features/orders/view/OrderCard.tsx:20-23; apps/mobile/src/lib/mappers.ts:351-356
- Effective: yes (describes shipped code)
- What is wrong: the banner says gap 3 is closed because "`features/orders/view/OrderCard.tsx` prefixes the order number with `#`". The gap, as the document states it, is a visible `#` prefix for branch-facing order numbers, "applied once" through the shared formatter, at "every receipt/card location". The prefix is added in a private helper inside `OrderCard.tsx`; `orderDisplayNumber()` is unchanged and returns the bare number; the order confirmation hero renders the bare number.
- Evidence: `OrderCard.tsx:20-23`: `function visibleBranchNumber(...) { const raw = orderDisplayNumber(order); return raw ? \`#${raw.replace(/^#/, '')}\` : null; }`. `ConfirmationHero.tsx:29`: `const branchNumber=orderDisplayNumber(order);`and`:54`: `<Text ... style={styles.number} ...>{branchNumber}</Text>`with no`#`. `mappers.ts:351-356`: `orderDisplayNumber`returns`pos`unprefixed. Gaps 1 and 2 were confirmed closed (ThemeProvider at`apps/mobile/src/theme/ThemeProvider.tsx`, `"userInterfaceStyle": "automatic"`at`apps/mobile/app.json:10`, language toggle at `select.tsx:22-29`, admin `src/theme-dark.css`).
- How to reproduce or confirm: read the three files above; whether the hero is a "receipt/card location" is the one judgement call.
- Impact: the document tells a reader a feature regression is fully repaired when one surface still shows the old form. No customer harm; the audit is a historical record and says it does not decide branch deletion.
- Confidence: likely (settled by the owner saying whether the hero must show `#`)
- Suggested fix: say "closed on the order card only; the confirmation hero and the shared formatter still show the bare number".
- Live step implied: none

### F-DELTA-17-003 BACKUP_RECOVERY counts "four" omitted secrets, names three, and one of them is in the generated list

- Severity: low
- Aspect: documents (counts, evidence standard)
- Where: docs/BACKUP_RECOVERY.md:260-269 (secrets paragraph), :439 (checklist item); docs/reference/environment.md:45-55; supabase/functions/_shared/paymentTestCheckout.ts:31-32,53-56
- Effective: yes (restore runbook)
- What is wrong: the paragraph says "and four that the generated list omits" and then names `EXPO_ACCESS_TOKEN`, `MOYASAR_PROXY_URL` and `PAYMENT_ALLOW_TEST_CHECKOUT`, and in the same sentence says the generated list "does include" `EXPO_ACCESS_TOKEN`. So the list omits two of the names given, not four. A real third omission, `PAYMENT_TEST_CHECKOUT_CUSTOMER_IDS`, is read through a named constant exactly like the other two and is not named anywhere in the runbook. (Other secrets read through variables, or the platform-supplied ones, may exist; only these were checked.)
- Evidence: `BACKUP_RECOVERY.md`: "**and four that the generated list omits** … `EXPO_ACCESS_TOKEN` (customer push headers; the generated list does include it, …)". `docs/reference/environment.md:49`: "- `EXPO_ACCESS_TOKEN`". `grep -rn "Deno.env.get(" supabase/functions` shows `Deno.env.get(PAYMENT_ALLOW_TEST_CHECKOUT_ENV)`, `Deno.env.get(MOYASAR_PROXY_ENV)` and `paymentTestCheckout.ts:56`: `testCheckoutCustomerIds(Deno.env.get(PAYMENT_TEST_CHECKOUT_CUSTOMER_IDS_ENV))`. Known-positive check: the same grep finds `Deno.env.get('EXPO_ACCESS_TOKEN')`, which is in the generated list.
- How to reproduce or confirm: compare the paragraph with `docs/reference/environment.md` lines 45-55 and the grep above.
- Impact: an operator rebuilding the project follows a list whose count does not match its names, and has no prompt to carry or delete the allowlist secret. Because the checklist requires `PAYMENT_ALLOW_TEST_CHECKOUT` to be unset, the allowlist alone admits nobody, so the practical risk is small.
- Confidence: confirmed
- Suggested fix: correct the count to match the names and add `PAYMENT_TEST_CHECKOUT_CUSTOMER_IDS` with the same "must not exist on a live project" rule.
- Live step implied: none

### F-DELTA-17-004 APP_STORE_SUBMISSION flags the card-payment answers only in part; the section heading and neighbouring review-note sentences still read as "off" and "cash"

- Severity: low
- Aspect: documents (store documents, plan 5.8)
- Where: docs/APP_STORE_SUBMISSION.md:406 ("Financial Info: NO"), :409 (heading), :932 and :937-938 (paste-ready review notes), :955 (the new flag)
- Effective: yes (text meant to be pasted into App Store Connect)
- What is wrong: the delta adds correct flags at :401, :411-412, :576 and :955: card payment is read ON, so the "off" conditions fail. Left as written: the section heading still says "OWNER DECISION PENDING, before online payment is switched on" (it is on); the notes sentence "pay in cash when they collect or receive the order" and the bullet's trailing "Customers pay cash." sit outside the one flagged bullet; and the data-type summary line `Financial Info: NO` carries no marker although the section below says that answer is now due for re-decision.
- Evidence: `APP_STORE_SUBMISSION.md:409`: "### Card payment through Moyasar — OWNER DECISION PENDING, before online payment is switched on". `:932`: "they collect or receive the order." preceded by "pay in cash when". `:937-938`: "switched OFF, and no customer can use it. Customers pay cash." `:955`: "**Flagged 2026-11-26: the "Card payment" bullet above is false …**". Known positive for the search: `grep -n "Customers pay cash"` returns the line.
- How to reproduce or confirm: read lines 401-420 and 925-960.
- Impact: an operator who pastes the notes after deleting only the flagged bullet would still tell App Review that customers pay cash, which contradicts the live setting. The flag text itself says not to paste, so this is a partial-fix residue rather than a trap.
- Confidence: confirmed
- Suggested fix: retitle the section for the state "switch on, re-decision due", and extend the flag to the whole notes block and to the summary line.
- Live step implied: none (the owner's answer decides the store text, owner action in `docs/OWNER_ACTIONS.md` section 65)

### F-DELTA-17-005 BUTTON_FIELD_INVENTORY says deleted surfaces move to `RETIRED_SURFACES`; no such constant exists

- Severity: info
- Aspect: documents (names and claims)
- Where: docs/BUTTON_FIELD_INVENTORY.md:28-31; scripts/check-design-system-hygiene.mjs:283-289 and :348-357
- Effective: no (a description of a comment)
- What is wrong: the new text says "a deleted surface moves to `RETIRED_SURFACES`". The script's header comment says the same, but the only things named `RETIRED_SURFACES` in the script are that comment; the deleted file is recorded in an unnamed comment block after `MIGRATED_SURFACES`, and no code reads it.
- Evidence: `grep -n -i "retired" scripts/check-design-system-hygiene.mjs` returns only line 286 ("moves to RETIRED_SURFACES below"); `grep -n "MIGRATED_SURFACES"` returns lines 290 and 363 (known positive). The block at :348-357 is a plain comment about `VerifyPhoneWhatsApp.tsx`.
- How to reproduce or confirm: the two greps above.
- Impact: none beyond a name that cannot be searched for.
- Confidence: confirmed
- Suggested fix: describe it as "recorded in a comment block", or add the constant.
- Live step implied: none

### F-DELTA-17-006 The one re-wrapped comment in the deployed lazywait bundle is given as lines 496-499 in one place and 496-497 in two others

- Severity: info
- Aspect: documents (internal consistency of dated state)
- Where: CLAUDE.md:82 (lazywait-sync v26 note, "lines 496-499"), CLAUDE.md:156 and docs/OWNER_ACTIONS.md:6235 ("496-497")
- Effective: no
- What is wrong: three records describe the same read-back difference in `_shared/lazywait.ts` with two different ranges. The v26 and v27 read-backs were separate, so both may be right; the text does not say so, and the current file's comment spans lines 494-499.
- Evidence: `grep -n "496-499\|496-497" CLAUDE.md docs/OWNER_ACTIONS.md` returns CLAUDE.md:82 (499), CLAUDE.md:156 (497) and OWNER_ACTIONS.md:6235 (497). `supabase/functions/_shared/lazywait.ts:494-499` is one doc comment.
- How to reproduce or confirm: the grep above.
- Impact: none; a reader cannot tell whether the deployed v27 differs by two lines or four.
- Confidence: confirmed (the discrepancy), unknown (which range matches the live bundle)
- Suggested fix: state the range once, with the version it was read from.
- Live step implied: none

## Earlier findings touched

Fixed by this delta (evidence is the changed line):

- F-DOC-01-001 fixed (`docs/.scheduler-deployment-checklist.md:8`, do not align or repair history).
- F-DOC-01-002 partly (`:6` names the gateway, `:13` dated note; completeness and the documentation-map link not changed).
- F-DOC-01-003, -004, -005, -006, -007, -008, -009 fixed (`docs/ADMIN_PUSH_NOTIFICATIONS.md:15,88,101,105,160-175,194-206,305-314,423,523-545,600-606`). Re-checked: 105 cases in `adminPush.test.ts` (run on a copy: 105 passed), `webPush.ts` is 417 lines, 8 `-- CASE` blocks in the SQL suite.
- F-DOC-02-001 partly (flags at `docs/APP_STORE_SUBMISSION.md:401,411,576,955`; residue is F-DELTA-17-004).
- F-DOC-02-002, -005, -006 fixed (`docs/ARCHITECTURE.md:3,34,469-478,548`).
- F-DOC-02-003, -004 fixed (`APP_STORE_SUBMISSION.md:449,859,861,914,916,807,646-664`).
- F-DOC-03-001 fixed, F-DOC-03-004 fixed, F-DOC-03-002 partly, F-DOC-03-003 partly, F-DOC-07-003 partly (`docs/BACKUP_RECOVERY.md:104,213-215,227,231-237,260-280,332-336,347,439`; the count error is F-DELTA-17-003).
- F-DOC-03-005 fixed (`docs/BRANCH_DELETION.md:8-19`; fourteen cascade keys recounted).
- F-DOC-03-006 partly (banner at `docs/BRANCH_FEATURE_RETENTION_AUDIT.md:7-18`; residue is F-DELTA-17-002).
- F-DOC-03-007 fixed (`docs/BRANCH_ONBOARDING.md:3,65,76,105`).
- F-DOC-03-008 fixed, minor residue F-DELTA-17-005 (`docs/BUTTON_FIELD_INVENTORY.md:28-31,48,64,209-216`).
- F-DOC-03-009 fixed (`docs/CONTRIBUTING.md:113-119,192-202`).
- F-DOC-04-001, -002, -003, -004, -006, -007 fixed (`docs/DEPLOY.md:150-153,322-327,355-359`; `docs/DEPENDENCY_ADVISORIES.md:135,535-536,1021-1029`; `docs/DEV_VISUAL_REVIEW.md:54-60`).
- F-DOC-04-005 and F-DEP-01-002 partly (re-read paragraph at `docs/DEPENDENCY_ADVISORIES.md:45-53`; the gate exception and the section 3.3 text are unchanged).
- F-DOC-05-001, -002, -003, -005, -006, -009, -010, -011 fixed (`docs/DISCOUNTS_CAMPAIGNS.md:8,46-49,178-180,243-244,310-312,501-528,770-774`; `docs/FASTER_CARD_PAYMENT.md:42-63,78-79,137-143,184`).
- F-DOC-05-004 partly (`DISCOUNTS_CAMPAIGNS.md:778-780` now records the gap is still open); F-DOC-05-007 partly (`:214,221-226,410` corrected, other pointers not re-checked).
- F-DOC-12-014 fixed for `docs/ARCHITECTURE.md:340-345`.
- F-GOV-03-007 and F-GOV-03-S004 (the line-148 part) fixed (`CLAUDE.md:155-157` now says the code half is deployed).
- F-GOV-03-008 and F-GOV-03-S002 fixed for section 6 (`CLAUDE.md:77-109`, "read live 2026-11-24 … supersedes"), the section 8 dated passages at `:392-394,441-443,457`.
- F-GOV-03-006 partly (pointer at `CLAUDE.md:204`; see F-DELTA-17-001 for what the pointer gets wrong).

Not fixed by this delta (still present at the tip):

- F-GOV-03-005: `CLAUDE.md:83` still says the console switch "opens only for an enabled, live Moyasar row"; `src/lib/onlinePaymentGate.ts:28-33` accepts mode `live` or `test`.
- F-GOV-03-014 and F-GOV-03-S005: `CLAUDE.md:2102` still says "while payment is frozen".
- F-DOC-03-010, F-DOC-05-008, F-CFG-01-002, F-DRF-02-001, F-SQH-01-004, F-DBM-14-002: the files named for them were not touched in the relevant lines.

Worsened: none found.

## Not verified

- Every live-state claim: `online_payment_enabled` true, the refund job active, 19 paid online orders, history 175 rows, function version numbers and ezbr digests, the 2026-11-24 deploy and read-back statements, the 2026-09-13 empty working-hours tables, whether any Edge Function secret is set. Production was not read (plan rule 3); these are recorded as the documents' own claims.
- The 2026-11-26 audit re-read in `docs/DEPENDENCY_ADVISORIES.md:45-53` (0 high, 0 critical; 4 and 6 moderate): `npm audit` needs the live advisory database. Both lockfiles are unchanged since the pinned commit (picomatch 4.0.5 web, 4.0.7 mobile), so the change would be on the advisory side.
- That GoTrue stores `auth.users.phone` without a plus sign (`APP_STORE_SUBMISSION.md:646-658`): the migration header records a measurement ("0 of 1 values carry a plus", the erasure phone-normalization migration of 2026-08-06, line 23), and the document itself says it was not run live.
- That the POS prints the labelled customer note on the kitchen ticket (`CLAUDE.md:156`): the document says so itself.
- Whether the Apple Pay sheet works in the payment WebView, and whether a test order earns loyalty points on delivery (`FASTER_CARD_PAYMENT.md:42-63`): design claims, not read from code.
- The 25 "Superseded" and "AMENDED" section 8 paragraphs outside the changed hunks were not re-read; only their ordering relative to the new pointer was checked.
