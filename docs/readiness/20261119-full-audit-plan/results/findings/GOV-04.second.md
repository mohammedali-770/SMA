# GOV-04 second read: findings

Package GOV-04 contains one file, `SECURITY.md` (83 lines, blob 4748eef12f51). Second, independent read; the first reader's results were not opened. No unit rows exist for this package (`units.tsv` has none). All four findings are low or info; nothing is critical or high. The file is byte-identical in the current tree (`auditcur3`, 50a2241), so every finding is still present there.

### F-GOV-04-S001 All vulnerability reports go to one named person's mailbox, with no alias, no backup and no security.txt

- Severity: low
- Aspect: failure; authorization (who can act on a report); truth of names
- Where: SECURITY.md:9-10 (the single reporting address) and SECURITY.md:25-29 (the response-time table); docs/INCIDENT_RESPONSE.md:207 (section 10)
- Effective: yes
- What is wrong: The only reporting channel is an individual's mailbox on the company domain, not a role address. The policy promises acknowledgement within 3 business days and assessment within 10, but names no deputy or monitor. The repository has no `security.txt` (so scanners and researchers cannot discover the channel), and the incident procedure that should back the policy points straight back at it, so the chain is circular.
- Evidence: SECURITY.md:9 `**Email:** ...` (a personal-name mailbox); SECURITY.md:27 `| Acknowledgement | within **3 business days** |`. docs/INCIDENT_RESPONSE.md:207 `- follow the project's security reporting/contact policy in \`SECURITY.md\` where applicable.`Search for a discovery file:`ls apps/web/public/.well-known public/.well-known`in the current tree returns "No such file or directory" for both;`git ls-files | grep -i security`lists only SECURITY.md, docs/SECURITY_REVIEW.md, two migrations and one SQL test. Positive control for the grep: the same pattern finds SECURITY.md. Elsewhere the product uses a separate support address (src/components/admin/SettingsPanel.tsx:897 placeholder`support@...`), so a role-style address is already a pattern the company uses.
- How to reproduce or confirm: read SECURITY.md:7-29; run `git ls-files | grep -i -E 'security|well-known'` in the pinned tree; read docs/INCIDENT_RESPONSE.md section 10.
- Impact: if that one person is away, or the mailbox is filtered, a researcher's report about customer data goes unanswered and the PDPL 72-hour clock (INCIDENT_RESPONSE section 10b) starts without anyone knowing. This is a process risk, not a code defect.
- Confidence: likely. Whether the mailbox is monitored, and by whom else, is not verifiable from the repository: unknown.
- Suggested fix: direction only: use a role mailbox that several people receive, add a backup contact, publish `/.well-known/security.txt`, and make INCIDENT_RESPONSE section 10 name who reads that mailbox.
- Live step implied: owner decision on the address; a Vercel/web deploy if security.txt is added.
- Fixed since the pinned commit: no. Current tree SECURITY.md:9 is identical (whole file diffed identical).

### F-GOV-04-S002 The policy puts order and payment flows in scope but forbids placing real orders, and offers no test environment

- Severity: low
- Aspect: correctness of the document against its own rules; failure
- Where: SECURITY.md:36-41 (in scope) against SECURITY.md:59-61 (do not place real orders)
- Effective: yes
- What is wrong: In scope are the RPCs, Edge Functions and the customer apps, whose main business logic is order placement, loyalty, coupons and checkout. The rules then say not to place orders you do not intend to pay for, because every order reaches a real kitchen. A researcher cannot test order-path authorization, price tampering or idempotency without doing exactly that, and the policy offers no sandbox, test branch or test account, nor a way to ask for one. The two paragraphs also leave the researcher unprotected by the safe harbour whichever way they choose.
- Evidence: SECURITY.md:40 `- The Supabase backend: RLS policies, RPCs, Edge Functions`; SECURITY.md:59-61 `- Place real orders you do not intend to pay for, or interfere with real orders. Every order in this system reaches an actual kitchen and can cause real food to be prepared and real money to move.` SECURITY.md offers no test route: `grep -n -i -E 'sandbox|staging|test account|test order' SECURITY.md` prints nothing (exit 1). The same pattern finds known positives elsewhere (`docs/DEPLOY.md:307` and `:313` contain "sandbox"), so the pattern works. (A plain `test` grep matches SECURITY.md:45 "stress testing", which is unrelated.)
- How to reproduce or confirm: read SECURITY.md:34-61 and run the grep above.
- Impact: well-meaning researchers either skip the order path (so the riskiest surface is least tested by outsiders) or test it and create real kitchen orders. Low, because it is wording and process.
- Confidence: confirmed (the text), likely (the practical effect).
- Suggested fix: direction only: state how to test the order path safely (a request for a test account or a documented test branch/order type), or say plainly that order-path testing is only on request.
- Live step implied: owner decision; no deploy.
- Fixed since the pinned commit: no. Current tree SECURITY.md:36-61 identical.

### F-GOV-04-S003 Safe-harbour and disclosure terms are legal commitments with gaps: no disclosure deadline, third parties not covered, "business days" undefined

- Severity: info
- Aspect: truth of comments and names; failure
- Where: SECURITY.md:27-29, SECURITY.md:63, SECURITY.md:65-66
- Effective: yes
- What is wrong: (1) The fix timeline is "shared once assessed", while researchers are asked not to disclose "before we have had a chance to fix it": no outer limit, so the embargo is open-ended and is the usual reason researchers disregard such policies. (2) "We will not pursue or support legal action" is a legal undertaking in the company's name; it cannot cover the platform providers' own terms (Supabase, Vercel, Expo, Meta), which the scope names as out of scope, and the text does not say so. (3) "Business days" is undefined for a Saudi entity (Sunday to Thursday working week) and public holidays.
- Evidence: SECURITY.md:29 `| Fix timeline | shared once assessed; critical issues are prioritised immediately |`; SECURITY.md:63 `- Disclose publicly before we have had a chance to fix it.`; SECURITY.md:65-66 `Acting in good faith within this policy, we will not pursue or support legal action against you.`
- How to reproduce or confirm: read SECURITY.md:23-29, 54-66.
- Impact: ambiguity only; no code or data exposure.
- Confidence: confirmed (text). Whether counsel has approved the safe-harbour wording is unknown from the repository.
- Suggested fix: direction only: counsel review of the safe-harbour sentence; add a stated disclosure window; define business days.
- Live step implied: owner and legal decision.
- Fixed since the pinned commit: no. Current tree SECURITY.md:27-66 identical.

### F-GOV-04-S004 Stale review date and scope: no mention of newer surfaces; nothing enforces the date

- Severity: info
- Aspect: truth of comments; dead and duplicate documentation
- Where: SECURITY.md:83 (`_Last reviewed: 2026-08-03_`), SECURITY.md:36-51 (scope lists)
- Effective: yes
- What is wrong: The file claims review on 2026-08-03. Since then the product gained staff-console web push (a separate function and queue), operations-alert email dispatch, a POS (Lazywait) sync including a database-held key, and an inert payment-provider integration. The generic scope line "RLS policies, RPCs, Edge Functions" arguably covers the first three, but the out-of-scope third-party list names Supabase, Vercel, Expo and "the payment provider" and omits the POS vendor and the WhatsApp/Meta messaging platform that the login flow depends on, so a finding in either integration has no stated owner. No check fails when the date goes stale.
- Evidence: SECURITY.md:83 `_Last reviewed: 2026-08-03_`; SECURITY.md:49-50 `- Vulnerabilities in third-party platforms themselves (Supabase, Vercel, Expo, the payment provider)`. No repo check reads the date: `grep -rn "SECURITY.md" scripts .github docs/ownership.json` in the current tree prints nothing, and `grep -n "Last reviewed" SECURITY.md` finds SECURITY.md:83 as a positive control for the phrase.
- How to reproduce or confirm: read SECURITY.md:36-51 and 83; compare with docs/README.md section list of surfaces.
- Impact: a reader cannot tell whether the policy reflects the present system. Negligible security impact.
- Confidence: likely.
- Suggested fix: direction only: refresh the date with each scope change; name the POS and messaging providers in the third-party line; consider a docs check on the date.
- Live step implied: none.
- Fixed since the pinned commit: no. Current tree SECURITY.md:83 still reads 2026-08-03.
