# DOC-19 findings

Package: `docs/STAFF_MANUAL.md` (572 lines) and `docs/SUPABASE_API_KEYS.md` (361 lines), each read in full from line 1 to the last line in consecutive ranges. Checked against the pinned tree (`fe53628`, working copy `auditplan`) and compared with the current tree (`50a2241`, `auditcur3`). `SUPABASE_API_KEYS.md` is identical in both trees, so its findings are all still present today. `STAFF_MANUAL.md` changed in two places since the pinned commit (payment paragraphs, and a new held-account-deletion section).

No critical or high finding. Ten findings: two medium, seven low, one info. The package has no code units, so the units file holds only its header. Claims register: `results/notes/claims/DOC-19.md`.

Could not verify: (1) every live-state statement (whether online payment and the refund job are on, the 25 live functions, deploy versions and hashes, whether per-size closing is switched on, log measurements), left for Phase 7; (2) the guard test's mutation claims in `SUPABASE_API_KEYS.md` section 5, because running the test suite would write caches inside the audited tree; (3) whether the POS ticket renders item and order notes (the code sends them; rendering is the open Q8); (4) the local Postgres database was not needed, since every claim here concerns documents, UI strings and migration text.

### F-DOC-19-001 STAFF_MANUAL tells staff that refunds are owner actions in the Moyasar dashboard, with no word that a cancelled paid card order is refunded automatically, so a hand refund on top would collide with the automatic one

- Severity: medium
- Aspect: documents (§5.8: runbook step that would cause harm if followed), payments
- Where: `docs/STAFF_MANUAL.md:39` and `:65` (English), `:51` and `:77` (Arabic)
- Effective: yes for the pinned document; no for the current one.
- What is wrong: By the pinned commit the repository decided and implemented automatic refunds of cancelled paid card orders. The manual still says "refunds are owner-controlled" and "Financial corrections, refunds included, are owner actions in the Moyasar dashboard", and does not mention the automatic path. An owner or manager who cancels a paid card order and then refunds it by hand in the dashboard, as the manual implies, races the refund worker.
- Evidence: `CLAUDE.md:61` "a cancelled paid order is refunded automatically through Moyasar"; `supabase/migrations/20261018120000_refund_cancelled_paid_orders.sql:1-8` "a cancelled paid card order is refunded automatically, in full ... The hand procedure (refund it in Moyasar's dashboard) is retired from the moment this file is applied"; `docs/PAYMENTS.md:718-720` "After the apply, staff must not also refund a cancelled order by hand." Pinned manual line 65: "Financial corrections, refunds included, are owner actions in the Moyasar dashboard."
- How to reproduce or confirm: `grep -n -i "automatic" docs/STAFF_MANUAL.md` on the pinned tree returns no line about refunds (the search term finds the phrase in `docs/PAYMENTS.md`, a known positive). Whether the migration is applied live is not known here.
- Impact: PAYMENTS.md says the worker's attempt after a full hand refund is expected to be refused and recorded `failed`, raising a critical R14 `REFUND_FAILED` alert. So the likely cost is a false critical alert and an operator hunting a non-problem, not a double payout; that expectation is from Moyasar's public documentation and is untested.
- Confidence: confirmed for the document; the live state of the migration and the refund job is unknown until Phase 7.
- Fixed since the pinned commit: yes. Current `docs/STAFF_MANUAL.md:39,65,77` say a cancelled paid card order is refunded automatically and must not also be refunded by hand.
- Suggested fix: Already made in the current tree. Keep the English and Arabic sentences in step.
- Live step implied: none.

### F-DOC-19-002 STAFF_MANUAL states the online-payment on/off position as fact and tells staff a paid online order is "unexpected"

- Severity: low
- Aspect: documents (live-state claim presented as current)
- Where: `docs/STAFF_MANUAL.md:39`, `:65`, `:77`
- Effective: yes for the pinned document; no for the current one.
- What is wrong: The manual says online payment "was switched off on 2026-11-11, so a customer who paid online is unexpected until the owner turns it on". That is a dated reading of a switch (`app_settings.online_payment_enabled`) that the owner can change at any time. Staff told that a paid card order is unexpected may escalate or distrust a genuine one.
- Evidence: Pinned `docs/STAFF_MANUAL.md:65` "Online payment was switched off on that date, so a customer who paid online is unexpected until the owner turns it on." Current `:65` "was read as on again on 2026-11-24, so a customer who paid online is possible. Check the order's payment state in the console rather than assuming either way."
- How to reproduce or confirm: Diff the two trees' manuals. The live value is a Phase 7 item.
- Impact: Operational noise and mistrust of a real paid order; no money moves from this alone.
- Confidence: confirmed (document); live value unknown.
- Fixed since the pinned commit: yes (current `:39,65,77`), but the current text again embeds a dated reading ("read as on ... 2026-11-24"), which will go stale the same way.
- Suggested fix: Tell staff to read the order's payment state in the console, and keep the switch position in `docs/PAYMENTS.md` only.
- Live step implied: none.

### F-DOC-19-003 STAFF_MANUAL says "Reopen all" puts everything back, but it reopens closed items only, not closed sizes or options, and the button is absent when only sizes or options are closed

- Severity: low
- Aspect: documents (claim about code), correctness
- Where: `docs/STAFF_MANUAL.md:106-109`; code `src/components/ops/branchConsole.ts:377-379`, `src/components/ops/branch/ItemsTab.tsx:170-178`, `src/components/ops/BranchConsole.tsx:299-312`
- Effective: yes
- What is wrong: The manual says "One tap puts everything back. When anything is closed the top strip carries a Reopen all button ... reopens every closed item at your branch". The button renders only when `closed.length > 0`, where `closed` is closed products, and the action reopens exactly those product ids. Closed sizes (`closedTierCount`) and closed options are deliberately excluded.
- Evidence: `ItemsTab.tsx:170` `{closed.length > 0 ? (` ... `label={t('reopenAll')}`; `branchConsole.ts:377` `export function reopenAllTargets(closed: ClosedItem[]): string[] { return closed.map((c) => c.product.id); }`; `ItemsTab.tsx:35-36` "COUNTED SEPARATELY AND DELIBERATELY NOT ADDED TO `closed`".
- How to reproduce or confirm: In `BranchConsole.test.tsx` style, render with one closed size and no closed product: no `reopen-all` button. Not executed here; read from code.
- Impact: A cashier at close of shift taps Reopen all, believes the menu is whole, and a size or option stays off sale until its timer ends. Lost sales, not wrong orders.
- Confidence: confirmed (code reading).
- Fixed since the pinned commit: no. Same text at current `docs/STAFF_MANUAL.md:106-109`; current `src/components/ops/branch/ItemsTab.tsx:170` unchanged.
- Suggested fix: Say that Reopen all covers closed items only, and that sizes and options are reopened from their own lists.
- Live step implied: none.

### F-DOC-19-004 STAFF_MANUAL sends administrators to a "Settings → Staff accounts" screen that does not exist, and implies it creates every staff role

- Severity: low
- Aspect: documents (runbook step that cannot work as written)
- Where: `docs/STAFF_MANUAL.md:414` and `:427-428`; code `src/components/admin/view/adminNav.ts:65,74,145`, `src/components/admin/IntegrationsPanel.tsx:43,163-164`, `src/components/admin/StaffAccessPanel.tsx:195-198`; also the comment at `src/components/AuthScreen.tsx:17-19`
- Effective: yes
- What is wrong: Staff accounts are created in the Integrations tab (System group), sub-tab "Staff Access", section "Accounts". The Settings tab has no staff content. The panel also says admin and accountant accounts cannot be created there ("Granting admin or accountant requires an existing account"), only branch and call-centre accounts.
- Evidence: Manual `:414` "**Settings → Staff accounts**"; `adminNav.ts:74` `{ tab: 'settings', ... en: 'Settings' }` and `:65` `{ tab: 'integrations', ... en: 'Integrations' }`; `IntegrationsPanel.tsx:43` `label: ... 'Staff Access'`; `StaffAccessPanel.tsx:198` "Branch and call-centre accounts are created in the Accounts section below". Search check: `grep -n -i "staff\|account" src/components/admin/SettingsPanel.tsx` returns only payment and loyalty lines, with no staff-account control.
- How to reproduce or confirm: Open the admin console and look under Settings. Not run here.
- Impact: A manager told to ask an administrator "to create it" may be told to look in the wrong tab; an administrator cannot create an admin or accountant account from the console at all.
- Confidence: confirmed (code reading).
- Fixed since the pinned commit: no. Current `docs/STAFF_MANUAL.md:414` unchanged; current `IntegrationsPanel.tsx:43` still "Staff Access".
- Suggested fix: Name the real path (System → Integrations → Staff Access → Accounts) and state which roles it creates; fix the matching comment in `AuthScreen.tsx`.
- Live step implied: none.

### F-DOC-19-005 The Arabic half of STAFF_MANUAL omits most of what the English half added since August, including credential handling and delivery-closure requests

- Severity: low
- Aspect: documents (English/Arabic parity)
- Where: English `docs/STAFF_MANUAL.md:87-291` against Arabic `:293-347`; English `:39` against Arabic `:51`
- Effective: yes (partly fixed)
- What is wrong: The Arabic section 4 lacks: the four-tab layout, the item grid and Reopen all, the removal of Refresh, the call-centre board, the branch delivery-closure request (one waiting request, one-hour expiry, withdraw), the branch reference sheet (who sees what, credentials in Vault, masked, every reveal logged), "closed" versus "blocked", "Earliest return", and the muted alert sound. The console defaults to Arabic for branch and call-centre staff (`useOpsLang` fallback `'ar'`), so the Arabic reader is the main reader. Arabic `:51` also drops "refunds are owner-controlled".
- Evidence: `sed -n 293,347p docs/STAFF_MANUAL.md | grep -c -E "إتاحة الكل|طلب إغلاق|Vault|كلمات المرور"` prints 0. The two console labels used as known positives exist in `src/components/ops/opsStrings.ts:226` («إتاحة الكل في هذا الفرع») and `:178` («طلب إغلاق التوصيل»), so their absence from the Arabic block is real. English `:215-238` describes Vault storage and logged reveals; nothing equivalent appears in Arabic.
- How to reproduce or confirm: Read the two halves side by side.
- Impact: Arabic-reading branch staff are not told how to request a delivery closure or that credential reveals are recorded.
- Confidence: confirmed.
- Fixed since the pinned commit: partly. Current adds a bilingual held-account-deletion section (`docs/STAFF_MANUAL.md:468-477`) and updates the Arabic payment paragraph, but not the section 4 gaps.
- Suggested fix: Translate the missing blocks, or say at the top that the English half is the fuller one.
- Live step implied: none.

### F-DOC-19-006 STAFF_MANUAL carries a stale "Updated 2026-08-12" banner and an escalation table with no contacts

- Severity: low
- Aspect: documents (stale, unfinished)
- Where: `docs/STAFF_MANUAL.md:3`, `:555-565`
- Effective: yes
- What is wrong: The banner says "Updated 2026-08-12", yet the file describes changes of September to November 2026 (for example `:157-158`, `:411`, `:517`). The escalation table says "Fill this in with real operational contacts before printing/distributing" and every Primary and Backup cell is an empty box, while sections 2, 3 and 6 send staff to "the manager/owner" with no way to reach them.
- Evidence: `:3` "> **Updated 2026-08-12.**"; `:411` "Until 2026-11-12 it also had"; `:557` "Fill this in with real operational contacts before printing/distributing the manual." and rows such as `:561` "| Order/POS issue | ☐ | ☐ |".
- How to reproduce or confirm: Read the file.
- Impact: Readers cannot tell how current the manual is; a printed copy has no escalation route.
- Confidence: confirmed.
- Fixed since the pinned commit: no. Current `:3` and `:567` unchanged.
- Suggested fix: Update the banner on every edit; have the owner fill the table, or link it to the contacts list in `docs/INCIDENT_RESPONSE.md`.
- Live step implied: owner supplies contacts.

### F-DOC-19-007 STAFF_MANUAL says the console is in Arabic unless changed, but the sign-in screen, access notices and the administrator console default to English

- Severity: low
- Aspect: documents (claim about code)
- Where: `docs/STAFF_MANUAL.md:157-160`; code `src/components/AuthScreen.tsx:27`, `src/components/AccessNotices.tsx:69,107`, `src/context/AppContext.tsx:388`
- Effective: yes
- What is wrong: Only the branch and call-centre consoles use the Arabic fallback (`OpsConsole.tsx:30` `useOpsLang()`). The sign-in screen and the "not a staff account" notices call `useOpsLang('en')`, and the administrator console starts `adminLang` at `'en'`.
- Evidence: `AuthScreen.tsx:27` `useOpsLang('en')`; `AppContext.tsx:388` `useState<'en' | 'ar'>('en')`; `useOpsLang.ts` fallback parameter default `'ar'`.
- How to reproduce or confirm: Open the console signed out with no stored language.
- Impact: A staff member may expect Arabic and get English on first sign-in; low.
- Confidence: confirmed (code reading).
- Fixed since the pinned commit: no. Current `AuthScreen.tsx:27` and `AppContext.tsx:389` unchanged (a later change made the shell bilingual, but did not alter these defaults).
- Suggested fix: Qualify the sentence to the branch and call-centre consoles.
- Live step implied: none.

### F-DOC-19-008 SUPABASE_API_KEYS says the order-intake deploy bundle is four files; the repository's own test pins five, so a hand deploy that follows the runbook omits one and the function fails at boot

- Severity: medium
- Aspect: documents (runbook step that would cause harm if followed), deploy
- Where: `docs/SUPABASE_API_KEYS.md:232` and `:328`; code `supabase/functions/_shared/restNoSupabaseJs.test.ts:125-141`, `supabase/functions/order-intake/index.ts:2`
- Effective: yes
- What is wrong: Step 4 says "`order-intake` (all four bundle files ...)" and section 5 says "`order-intake` is four files". The graph test names five: `apiKeys.ts`, `cors.ts`, `functionRegion.ts`, `rest.ts` and `order-intake/index.ts`. `functionRegion.ts` joined on 2026-11-18 in #496. The step 9 redeploy list is still to do (line 178), and `order-intake` is on it.
- Evidence: Test `:125` "is exactly the five files the deploy must send" and `:130-131` "`_shared/functionRegion.ts` joined on 2026-11-18"; `order-intake/index.ts:2` `import { internalFunctionUrl } from '../_shared/functionRegion.ts';`. The CLI deploy workflow bundles automatically (`.github/workflows/deploy-functions.yml:183`), so the risk is for deploys sent with an explicit file list. `docs/ORDER_CONFIRMATION_FLOW.md:982-986` (another package) repeats "four" and "must send all four".
- How to reproduce or confirm: Run the graph test, or list the relative imports of `order-intake/index.ts` and its imports. Not run here, since running tests writes caches in the audited tree; the five files were enumerated by reading imports (`cors.ts`, `functionRegion.ts`, `rest.ts`, `apiKeys.ts`).
- Impact: A deploy of `order-intake` missing a file produces a function that fails at boot: checkout is down, cash orders included, until corrected. The step's own smoke test (place a test order) would catch it, after the fact.
- Confidence: confirmed (test and imports); whether any redeploy has been done by hand since is unknown.
- Fixed since the pinned commit: no. The document is byte-identical in the current tree; the current test still pins five.
- Suggested fix: Say "five files" and point to the test as the manifest, here and in `ORDER_CONFIRMATION_FLOW.md`.
- Live step implied: none (documentation only).

### F-DOC-19-009 SUPABASE_API_KEYS contradicts itself about step 9: three places say it is not merged and one says the paymentSync read remains, while the file also records it merged

- Severity: low
- Aspect: documents (internal contradiction, stale)
- Where: `docs/SUPABASE_API_KEYS.md:7-10`, `:126-128`, `:166`, `:269` against `:130-136` and `:178`
- Effective: yes
- What is wrong: The banner says the step 9 change "may be merged only after step 8"; `:166` says "Step 9 is written and NOT merged"; `:269` heads section 5 "(written 2026-11-18, not merged)"; `:126-127` says "`_shared/paymentSync.ts:25` still reads `SUPABASE_ANON_KEY` directly". Yet `:130` says "Fixed by step 9 (#487)" and `:178` says "merged 2026-11-18 as `0b7d453`". Git confirms it: `0b7d453` is an ancestor of the pinned tree, and `paymentSync.ts` now calls `publishableKey()`.
- Evidence: `git log` shows `0b7d453 2026-11-18 Remove the legacy Supabase API-key fallbacks (key switch-over step 9) (#487)`; `supabase/functions/_shared/paymentSync.ts:62` `const apikey = publishableKey()?.value;`.
- How to reproduce or confirm: `grep -n "not merged\|NOT merged\|still reads" docs/SUPABASE_API_KEYS.md`.
- Impact: A reader could believe the merge preconditions (section 5) are still open, or that a legacy read remains in the payment bundle.
- Confidence: confirmed.
- Fixed since the pinned commit: no (file identical).
- Suggested fix: Mark section 5 and the banner as done, and delete or date-stamp the "still reads" sentence.
- Live step implied: none.

### F-DOC-19-010 SUPABASE_API_KEYS quotes Supabase's migration timetable and header rules in terms the hosted page no longer uses

- Severity: info
- Aspect: documents (external claim), unverifiable then, partly contradicted now
- Where: `docs/SUPABASE_API_KEYS.md:14-17`, `:27-38`
- Effective: unknown
- What is wrong: The document quotes the guide as saying the legacy keys "keep working until the end of 2026" and "Late 2026, TBC", and that for the new keys "the gateway does not verify the `apikey` header". Fetched on 2026-11-25, the page says "Supabase is deprecating the `anon` and `service_role` keys by the end of 2026" and gives no other date; its known-limitations section says the `verify_jwt` check "also accepts them on `Authorization: Bearer`" for migration compatibility, while warning it "doesn't authenticate the caller". The runbook's design (apikey only, check in code) stays safe either way.
- Evidence: Page text as returned by the fetch above, quoted in the sentence. Document lines as cited.
- How to reproduce or confirm: Open the Supabase guide named at `:15`.
- Impact: None today. The deadline statement drives the plan's timing ("finish in December").
- Confidence: likely. A fetch summary is not a primary copy, and the wording may have changed since 2026-11-09.
- Fixed since the pinned commit: no.
- Suggested fix: Re-read the guide, date the quotation, and soften the dated deadline claims.
- Live step implied: none.
