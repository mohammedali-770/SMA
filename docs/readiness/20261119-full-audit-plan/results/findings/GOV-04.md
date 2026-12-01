# GOV-04 findings: `SECURITY.md`

Package: `SECURITY.md` (83 lines, blob `4748eef12f51`), read 1-83 at the pinned
commit `fe53628`. Lenses: PLAN.md §5.1, §5.7, §5.8.

`SECURITY.md` is the external vulnerability-disclosure policy. It holds no code
and no code units. Most of its factual claims check true against the tree (the
register is `results/notes/claims/GOV-04.md`). It makes no claim about the guard
hook, which belongs to GOV-01, so no hook bypass attempts were run in this
package.

The reporting address at line 9 names a person. It is not repeated in these
results; it is referred to as "the line-9 mailbox".

Three findings: one low, two info. None is critical or high.

### F-GOV-04-001 The only reporting channel is one named personal mailbox, published nowhere a researcher would look, with no internal procedure behind its response targets

- Severity: low
- Aspect: security process; documentation truth; operational resilience
- Where: `SECURITY.md:9-10`, `SECURITY.md:20-21`, `SECURITY.md:25-29`; `docs/INCIDENT_RESPONSE.md:208`; `public/` (no `.well-known/security.txt`)
- Effective: unknown (whether the mailbox exists and is watched is live state)
- What is wrong: The policy offers one channel: the line-9 mailbox, an individual's named address on a domain that no customer-facing surface in the repository uses. Every customer contact in the tree is on the brand domains instead (`apps/mobile/src/lib/supportContact.ts:99`, `src/legal/main.ts:67`, `docs/RECORD_OF_PROCESSING.md:43`). The policy commits to acknowledgement in 3 business days and assessment in 10, but nothing in the repository says who reads the mailbox, who covers absence, or how a report is triaged. The one internal document that mentions security reports, `docs/INCIDENT_RESPONSE.md:208`, points back to `SECURITY.md`, which is written for the reporter and holds no handling steps. The web surfaces publish no `security.txt` (RFC 9116), so a researcher who finds an issue in `/app` or the console has no way to find this file unless they can see the repository. `scripts/check-test-phone-numbers.mjs:9` says "This repository is PUBLIC", which would make the file reachable on GitHub, but visibility is dashboard state (CLAUDE.md §12) and was not checked live; and a researcher starting from the app or the website is not pointed to the repository.
- Evidence: `SECURITY.md:9` "**Email:** `<the line-9 mailbox>`". `SECURITY.md:27-28` "Acknowledgement | within **3 business days**" / "Initial assessment | within **10 business days**". `docs/INCIDENT_RESPONSE.md:208` "- follow the project's security reporting/contact policy in `SECURITY.md` where applicable." `git grep -l -F <line-9 address> fe53628` finds `SECURITY.md` plus three test fixtures (`apps/mobile/src/lib/observability/sanitize.test.ts:71`, `src/components/admin/staffAccounts.test.ts:9`, `supabase/functions/staff-accounts/guards.test.ts:42-43`) and no other document or product surface. `git ls-files | grep -c -i well-known` returns 0; the same listing does find the files under `public/` (`public/manifest.webmanifest`, `public/sw.js`), so the search can match. `git grep -n 'SECURITY\.md' fe53628` finds only `docs/INCIDENT_RESPONSE.md:208` and `docs/README.md:100,138`. `docs/GO_LIVE_READINESS.md` row E2 records a single administrator, and row E5 says contacts and escalation still need confirming as real reachable people.
- How to reproduce or confirm: In the pinned checkout, run the searches above. Whether the mailbox receives mail and who reads it can only be settled by the owner.
- Impact: A report can go unacknowledged if the one person is away or the mailbox is not watched, which breaks the stated targets. A researcher outside the repository may not find the channel at all, so a real issue goes unreported or is disclosed elsewhere. Under PDPL, a report about personal data starts the 72-hour clock (`docs/INCIDENT_RESPONSE.md:210-214`) when the company learns of it, so an unwatched mailbox costs time the company cannot get back. Today the impact is small: it needs a real report and an absence at the same moment.
- Confidence: confirmed for the text and the absences above; unknown whether the mailbox is monitored, aliased or forwarded.
- Suggested fix: Use a role address on the brand domain (for example a `security@` alias that reaches more than one person), publish a `security.txt` under `public/.well-known/` with that contact and an expiry date, and add a short handling procedure to `docs/INCIDENT_RESPONSE.md` §10 (who reads, who acknowledges, how the 3-day target is met, how a personal-data report triggers §10b).
- Live step implied: Owner decision on the mailbox and alias (mail provider), and a web deploy for `security.txt` (every merge ships the web build, CLAUDE.md §13).

### F-GOV-04-002 "Every order in this system reaches an actual kitchen" is broader than the code

- Severity: info
- Aspect: documentation truth
- Where: `SECURITY.md:59-61`; `supabase/migrations/20260827120000_lazywait_delivery_sync.sql:48-67` (`public.set_lazywait_initial_sync`, the latest definition)
- Effective: yes
- What is wrong: The sentence says every order reaches a kitchen. An unpaid online order does not: the insert trigger parks it at `awaiting_payment` and never queues it for the POS until it is paid. Rows parked under retired block reasons are also never sent (CLAUDE.md §8). The sentence errs on the side of caution, since it is there to stop researchers placing fake orders, so it needs no action on its own.
- Evidence: `SECURITY.md:59-61` "Every order in this system reaches an actual kitchen and can cause real food to be prepared and real money to move." `supabase/migrations/20260827120000_lazywait_delivery_sync.sql:56-57` "if new.payment_method = 'online' and new.payment_status <> 'paid' then" / "new.lazywait_sync_state := 'awaiting_payment';". A search for every `create or replace function public.set_lazywait_initial_sync` finds three definitions (`20260708130000:68`, `20260709140000:441`, `20260827120000:48`); the last one is the one that runs.
- How to reproduce or confirm: On a clone of `sma_chain_template`, insert an online order with `payment_status` not `paid` and read back `lazywait_sync_state`.
- Impact: None for customers. A reader could take the sentence as a statement of how the system works.
- Confidence: confirmed by reading the trigger; not executed on a local clone.
- Suggested fix: Say "any order you place may reach a real kitchen".
- Live step implied: none.

### F-GOV-04-003 The "Last reviewed" date cannot be verified and comes before security-relevant changes

- Severity: info
- Aspect: documentation currency
- Where: `SECURITY.md:83`
- Effective: yes (the file at the pinned commit is the current policy)
- What is wrong: The footer says the policy was last reviewed on 2026-08-03. The checkout is shallow (`git rev-parse --is-shallow-repository` prints `true`), and the only commit that touches the file is `0abfcdd` (2026-09-13), which is the boundary commit and adds all 83 lines, so the history cannot confirm the date. Since 2026-08-03 the tree records new surfaces in the policy's scope: a live staff web-push channel (`docs/ADMIN_PUSH_NOTIFICATIONS.md:3`, live since 2026-09-20) and the payment-provider choice (`docs/SECURITY_REVIEW.md:12`, Moyasar chosen 2026-11-11). The policy's wording still covers them (line 39 "The admin/staff console", line 40 "Edge Functions", line 50 "the payment provider", which names no provider), so nothing in it is false. Only the review stamp is out of date.
- Evidence: `SECURITY.md:83` "_Last reviewed: 2026-08-03_". `git log --format='%h %ad %s' --date=short fe53628 -- SECURITY.md` prints one line: `0abfcdd 2026-09-13 Bulk import for branch trading hours and delivery areas (#368)`; `git show 0abfcdd --stat` lists `SECURITY.md | 83 +`.
- How to reproduce or confirm: Run the commands above. A full-history clone would show when the file really changed.
- Impact: None directly. A reader cannot tell whether the scope was reconsidered when card payments and staff push went live.
- Confidence: confirmed that the date cannot be verified from this checkout and comes before the changes; whether a review happened later is unknown.
- Suggested fix: Re-review the scope against the current surfaces (card payments, staff web push) and update the stamp.
- Live step implied: none.

## Reconciliation

Reconciled by a third reader who re-opened `SECURITY.md` (pinned `fe53628` and
current `auditcur3` at `50a2241`; `cmp` reports the two copies identical, so
every finding below is still present at that tip, and "Fixed since the pinned
commit" is no for all of them) and each file the findings cite. The real tip is
newer than `50a2241`; that is unknown.

| id                                         | made by | outcome                  | one-line evidence                                                                                                                                                                                                                                                                                                                                                                                            |
| ------------------------------------------ | ------- | ------------------------ | ------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------ |
| F-GOV-04-001 (same issue as F-GOV-04-S001) | both    | confirmed (low, agree)   | `SECURITY.md:9` is the only channel; `git ls-files \| grep -c -i well-known` prints 0 while `git ls-files public` lists `public/favicon.png`; `docs/INCIDENT_RESPONSE.md:208` (207 at the tip) points back to `SECURITY.md`. Both rate it low; the described effect agrees.                                                                                                                                  |
| F-GOV-04-002                               | first   | confirmed (info)         | `SECURITY.md:59-61` says every order reaches a kitchen; `20260827120000_lazywait_delivery_sync.sql:56-57` parks an unpaid online order at `awaiting_payment`; the same three definitions exist at the tip and `20260827120000` is still the last one.                                                                                                                                                        |
| F-GOV-04-003 (same issue as F-GOV-04-S004) | both    | confirmed (info, agree)  | `SECURITY.md:83` "_Last reviewed: 2026-08-03_"; `git log` on the file prints one commit, `0abfcdd 2026-09-13`, and the checkout is shallow (`true`). Both rate it info.                                                                                                                                                                                                                                      |
| F-GOV-04-S001                              | second  | confirmed (low, agree)   | See F-GOV-04-001. Two of its citations were slightly off and do not change the finding: `SettingsPanel.tsx:897` is not the support placeholder (it is at `:972`, `support@spicymeal.sa`), and `INCIDENT_RESPONSE.md:207` is the current-tree line, not the pinned one.                                                                                                                                       |
| F-GOV-04-S002                              | second  | downgraded (low to info) | `SECURITY.md:59` forbids orders "you do not intend to pay for"; it does not forbid paying for a test order, so a researcher can exercise the order path at their own cost. The missing sandbox is real (`grep -n -i -E 'sandbox\|staging\|test account\|test order' SECURITY.md` finds nothing, exit 1; the same grep finds `docs/DEPLOY.md:307`), but the effect is a wording gap, not a blocked test path. |
| F-GOV-04-S003                              | second  | confirmed (info)         | `SECURITY.md:29` "shared once assessed", `:63` "before we have had a chance to fix it" (no deadline), `:65-66` "we will not pursue or support legal action", `:27-28` "business days" undefined. The text quotes are exact. Whether counsel approved the wording is unknown.                                                                                                                                 |
| F-GOV-04-S004 (extra points beyond 003)    | second  | confirmed (info)         | `SECURITY.md:49-50` names "Supabase, Vercel, Expo, the payment provider" and omits the POS vendor and the WhatsApp/Meta platform, although `:41` puts the WhatsApp OTP flow in scope. `grep -rn 'SECURITY\.md' scripts .github docs/ownership.json` prints nothing at both trees, so no check reads the date.                                                                                                |

Corrections to evidence, none of which changes an outcome. The first read's
F-GOV-04-001 says the line-9 address appears in three test fixtures; only
`apps/mobile/src/lib/observability/sanitize.test.ts:71` carries it, and the
other two (`staffAccounts.test.ts:9`, `guards.test.ts:42-43`) use a different
address on the same domain. Its statement "no other document or product surface"
also overlooks `docs/GO_LIVE_READINESS.md:149`, which names a different
address on the brand domain; the point stands (the reporting address is
published nowhere a researcher would look). The second read's S004 lists "an
inert payment-provider integration" as a post-review change; that was true at
the 2026-08-03 date but `docs/SECURITY_REVIEW.md:12` records Moyasar as chosen
on 2026-11-11, which strengthens the stale-scope point rather than weakening
it.

No finding was refuted, and no severity changed except F-GOV-04-S002
(low to info). Nothing critical or high.

What the disagreements say: the package is one 83-line policy document with no
code, and the two readers converged on its two real weaknesses (a single named
mailbox with no discovery file or handling procedure, and a review stamp that
no one can check). The first read alone contributed the one claim about the
code, the order-to-kitchen sentence, which holds. The second read alone
contributed two wording findings: F-GOV-04-S003 stands as written, and
F-GOV-04-S002 stands as info. Both keep their F-GOV-04-S ids. The only
disagreements were about reach and evidence precision, not about what the file
says, which fits a package that contains no executable behaviour.
