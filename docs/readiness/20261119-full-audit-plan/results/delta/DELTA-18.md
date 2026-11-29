# DELTA-18: GO_LIVE_READINESS.md, INCIDENT_RESPONSE.md, LAZYWAIT.md

Slice scope: the changes between fe53628 and 6220ee3 in three documents. The
delta is two documentation pull requests of 2026-11-25 and 2026-11-26 (the
"document audit" corrections, #544 and #550, with #546 and #547 touching
GO_LIVE_READINESS) plus the 2026-11-24 deploy notes. No code or migration
changes in these three files. Every claim the changed text makes about code was
checked against the tree at 6220ee3; claims about live state were not (see
"Not verified"). Online card payment is treated as live, as the owner stated.

Overall result: the delta is a large, mostly accurate correction pass. Of the
roughly 60 checkable statements it adds or rewrites about code, migrations,
ledger rows and counts, all but the five below held up. It fixes or narrows
most of the earlier findings against these files (listed at the end).

### F-DELTA-18-001 The new "no automatic retry" correction is dated 2026-11-24, but it was written on 2026-11-26 and describes behaviour from 2026-08-13

- Severity: low
- Aspect: documentation truth, provenance of dated corrections (§5.8)
- Where: `docs/LAZYWAIT.md:977` ("Correction 2026-11-24: there is no automatic retry."), `docs/LAZYWAIT.md:1117` ("see the 2026-11-24 correction above"); source of the behaviour `supabase/migrations/` file `manual_only_pos_resend` (header lines 1-6)
- Effective: yes (the text is what readers see)
- What is wrong: The bullet that replaces the old retry-schedule description carries the dateline 2026-11-24, and a second paragraph points back to "the 2026-11-24 correction". The sentence was added by commit 6220ee3 on 2026-11-26 (pull request #550); `git log -S"there is no automatic retry"` returns that commit only. The behaviour it describes is older still: the database stopped claiming `failed` orders when the manual-only resend migration was written on 2026-08-13. A dateline of 2026-11-24 reads as "the system changed on 2026-11-24" (the same day as the real worker changes v26 and v27 described a few hundred lines later), when nothing about retry changed that day. Every other correction in the same pull request is dated 2026-11-26.
- Evidence: `git -C <tree> log -S"there is no automatic retry" --format='%h %ci' -- docs/LAZYWAIT.md` prints `6220ee3 2026-11-26 08:10:51 +0300 docs: correct runbook, integration ... (#550)`. Positive control for the search form: the same `-S` search for "Correction 2026-11-26: v15" also returns 6220ee3, as expected. Migration header line 4: "A failed order is inert: the scheduled worker cannot claim it again."
- How to reproduce or confirm: run the `git log -S` command above in the delta tree; read the migration header.
- Impact: a reader or auditor reconstructing "when did retry stop" gets a wrong date, and may look for a code change on 2026-11-24 that does not exist. No operational harm.
- Confidence: confirmed
- Suggested fix: date the bullet 2026-11-26 and say the behaviour dates from the manual-only resend migration of 2026-08-13.
- Live step implied: none

### F-DELTA-18-002 The go-live banner's list of rows "corrected in place on 2026-11-26" omits six corrected rows and files one row under the wrong heading

- Severity: low
- Aspect: documentation truth, freshness statements (§5.8)
- Where: `docs/GO_LIVE_READINESS.md:47-52` (banner), against the corrected cells at `:154` (D7), `:113` (B7, CSP note), `:361` (A9, Places note), `:375` (purpose-strings addendum row, F-DOC-06-019 note), `:381` (G8, coupon-message note) and the card-payment bullets at `:277-283` and `:296-311`
- Effective: yes
- What is wrong: The banner says the rows named were "corrected in place on 2026-11-26: G5, G7, E2, D6, E3, B9, A6, X1, X2, the iOS privacy-manifest row in 'Corrections to claims already in this document', the go/no-go summary (...) and the closing paragraph", and "Rows dated 2026-09 that are not named were not re-read." The diff also edits D7 (SDK 58 note), B7 (CSP correction F-DOC-06-018), A9 (Places note), G8 (coupon message note), the purpose-strings addendum row (F-DOC-06-019) and two refund bullets in the card-payment section. None is named, so the banner both understates what changed and invites a reader to treat those rows as untouched. It also places the iOS privacy-manifest row under "Corrections to claims already in this document" (heading at line 237), but the row is at line 272, under "Should-fix, cash launch" (heading at line 259). The earlier finding F-DOC-06-011 was about exactly this: freshness statements that are false for many rows.
- Evidence: `git diff fe53628 HEAD -- docs/GO_LIVE_READINESS.md` hunks at new lines 110-118 (B7), 150-157 (D7), 269-283 and 296-311 (card-payment bullets), 358-364 (A9) and 372-384 (purpose-strings note and G8); banner text at `:47-52`; `awk 'NR>=225 && NR<=290 && /^#/'` prints heading lines 237, 259 and 274, and the row text "No iOS app-level privacy manifest" is at line 272.
- How to reproduce or confirm: `git diff fe53628 HEAD --stat` and the hunk list for the file; compare the named rows with the hunks.
- Impact: low. Each unnamed row carries its own "Corrected 2026-11-26" note in its cell, which the banner tells readers to trust over itself.
- Confidence: confirmed
- Suggested fix: drop the enumerated list (the banner already says to trust each row's dateline) or generate it from the diff.
- Live step implied: none

### F-DELTA-18-003 LAZYWAIT.md names CLAUDE.md section 8 as the deploy ledger; the lazywait-sync v27 record is in section 7

- Severity: low
- Aspect: documentation truth, cross-references (§5.8)
- Where: `docs/LAZYWAIT.md:1693-1697` ("The deploy ledger is `docs/OWNER_ACTIONS.md` and `CLAUDE.md` §8, not this file."); `CLAUDE.md:156` (the v27 record, inside section 7); `docs/INCIDENT_RESPONSE.md:28` (cites section 7 for the sibling dispatch deploy)
- Effective: yes
- What is wrong: The correction note says `CLAUDE.md` records `lazywait-sync` v27 and then names section 8 as a deploy ledger. Section 8 ("Production migration commands", from line 198) does not mention any `lazywait-sync` version after v6; the v27 record is line 156, inside section 7 ("Push notifications"). The same pull request cites section 7 correctly in INCIDENT_RESPONSE.md for the v9 mail-function deploy, so the two documents now disagree on where deploys are recorded.
- Evidence: `grep -n "lazywait-sync" CLAUDE.md | awk -F: '$1<198'` lists line 156 (`lazywait-sync` v27, deployed 2026-11-24 11:12 UTC); the same search restricted to lines after 198 finds only the 2026-08-27 v6 and earlier v3 notes. Positive control: the search finds line 156, which is known to exist.
- How to reproduce or confirm: the two greps above.
- Impact: a responder following the pointer finds no current deploy record in section 8.
- Confidence: confirmed
- Suggested fix: point to `CLAUDE.md` section 7 (and `OWNER_ACTIONS.md` section 64), or say "CLAUDE.md" without a section.
- Live step implied: none

### F-DELTA-18-004 The runbook names the refund-worker stop lever as a database call without saying it is an owner-approval Production write

- Severity: low
- Aspect: runbook safety (§5.8 "a step that would cause harm if followed")
- Where: `docs/INCIDENT_RESPONSE.md:172` ("stopping it is `active := false` there"); compare `:121-130` (section 5) and `CLAUDE.md` section 5 ("live Supabase writes of any kind")
- Effective: yes
- What is wrong: The new sentence about the refund worker tells the reader how it was switched on and "stopping it is `active := false` there" (the `alter_job` call in `OWNER_ACTIONS.md` 47.16). In a payment incident (section 7, steps 5 and 6: unexpected refund is SEV-1) that reads as the quick lever, but it is a privileged Production write that needs explicit owner approval, which the same file says in section 5 ("Do not normalize emergency SQL-editor edits into a general runbook ... treat that as both an approval-gated action and a product/operations gap"). The supported, always-allowed lever in the same section is the Online Payment switch, which does not stop the refund worker. The paragraph does not say which of the two a responder may use, or that stopping refunds is an owner decision.
- Evidence: `docs/INCIDENT_RESPONSE.md:172` full sentence; `docs/OWNER_ACTIONS.md:5027` and `:5073` ("To stop the job again, run the same `alter_job` with `active := false`"); `docs/INCIDENT_RESPONSE.md:128-130`.
- How to reproduce or confirm: read the three passages in order.
- Impact: low. A responder who acts on the sentence without approval makes an unauthorised live write; one who does not still has no stated way to pause automatic refunds.
- Confidence: likely (the harm needs a responder to read the descriptive sentence as an instruction; settled by asking whether a responder is pre-authorised under section 2, which is unfilled)
- Suggested fix: say the stop is an owner-approved write, name who may approve it, and state that the Online Payment switch does not pause refunds.
- Live step implied: none for the document; an owner decision on who may pause the worker.

### F-DELTA-18-005 The corrected go/no-go item 3 measures staleness from build 23's commit and calls build 23 "the newest iOS build"

- Severity: info
- Aspect: documentation truth (§5.8)
- Where: `docs/GO_LIVE_READINESS.md:503-515` (item 3 correction), `:224` (X2 row note); `docs/APP_STORE_SUBMISSION.md` section 1 (build 27 row)
- Effective: yes
- What is wrong: The correction says "the newest iOS build, 1.0.0 (23), is from `f82cecbe`" and that "`git diff --name-only f82cecbe HEAD -- apps/mobile/` lists 210 files". The 210 is right and reproduced. But the newest iOS build is 1.0.0 (27), commit `0969b1f8` (finished 2026-09-20), per APP_STORE_SUBMISSION.md section 1, and the same correction two lines later says build 27 is in daily use. Measured against build 27's commit the figure is 197 files, not 210. The conclusion (the builds predate later mobile work) holds for both. The sentence is a 2026-09-16 reading carried forward in present tense.
- Evidence: `git diff --name-only f82cecbe HEAD -- apps/mobile/ | wc -l` prints 210; the same with `0969b1f8` prints 197; `git merge-base --is-ancestor f82cecbe 0969b1f8` succeeds.
- How to reproduce or confirm: the three git commands above in the delta tree.
- Impact: none beyond precision; no decision depends on 210 against 197.
- Confidence: confirmed
- Suggested fix: name build 27 and its commit as the baseline for iOS, or label the 210 as "against the build 23 and Android bundle commit".
- Live step implied: none

## Earlier findings touched

Ids are from `results/findings/DOC-06.md`, `DOC-07.md`, `DOC-08.md` and `results/cross/`. "Fixed" means the changed text now agrees with the code or ledger I checked, at the cited line of the delta tree.

GO_LIVE_READINESS.md:

- F-DOC-06-001 fixed. G5 status cell and closing sentence withdrawn (`GO_LIVE_READINESS.md:193`, "Corrected 2026-11-26 (F-DOC-06-001): that sentence is withdrawn"); it says the live legal text is not known from the repository, matching `OWNER_ACTIONS.md:6326`.
- F-DOC-06-002 fixed. Correction block and inline note at `:459-487`.
- F-DOC-06-003 fixed. G7 now leads with current state (`:195`); `list_failed_order_refunds` has no call site in `src` or `apps` (grep, with a positive control on `begin_checkout_session`).
- F-DOC-06-004 fixed. Items 3 and 4 annotated at `:503-520`. See new F-DELTA-18-005 for a small residue.
- F-DOC-06-005 fixed. Items 6 and 7 annotated at `:528-539`.
- F-DOC-06-006 fixed. The count is stated once at `:468-476` and I reproduced it from the list (ten numbered items plus A5).
- F-DOC-06-007 fixed. Privacy-manifest row corrected at `:272`, agreeing with B4 and `APP_STORE_SUBMISSION.md` section 5.
- F-DOC-06-008 fixed. X2 note at `:224`; the 210 reproduced.
- F-DOC-06-009 not fixed. Two rows still use the id B8 (`:114` and `:369`).
- F-DOC-06-010 not fixed. B2 still has the extra cell (`:108`); the X2 row is unchanged in structure.
- F-DOC-06-011 partly fixed. Banner and closing paragraph corrected (`:38-52`, `:637-643`); the new list is itself incomplete (F-DELTA-18-002).
- F-DOC-06-012 fixed. B9 corrected.
- F-DOC-06-013 fixed. E3 now says 13 then, 18 supported; `ORDER_INTEGRITY_WATCHDOG.md:70` heading "Rules (18 supported)".
- F-DOC-06-014 not fixed. The X4 row still cites `_layout.tsx:39` and "62 mobile test files" (`:232`).
- F-DOC-06-015 not fixed. F5 still says the payment screen is left deliberately (`:181`).
- F-DOC-06-016 partly fixed. D7 corrected; C11 (`:134`), F3 and B3 untouched.
- F-DOC-06-017 partly fixed. "changes nothing until it is applied" corrected in place; "at /app once merged" remains in A6 (`:97`).
- F-DOC-06-018 fixed. B7 note (`:113`) matches `vercel.json:74` (script hash added in #451) and the test comment at `src/legal/prerender.test.ts:111`.
- F-DOC-06-019 fixed. Row note at `:375` cites build 24 and 27 and B4; `APP_STORE_SUBMISSION.md` section 1 agrees.
- F-DOC-06-020 fixed. A9 note matches the tree: Places call in `src/components/MapSearchBox.tsx`, used only by `BranchEditModal` and `DeliveryZoneModal` (admin); `googleMaps.ts` has no Places or autocomplete text (count 0).
- F-DOC-06-021 fixed. G8 dated note present.
- F-DOC-06-022 fixed. The "no operator surface" bullet and the summary G7 line corrected.
- F-DOC-06-023 not fixed. D10 and the Tap-era card bullets are unchanged apart from "job was then off".
- F-DOC-06-024 fixed. No staff address remains in the three files (grep for the `@spicymeal` domain finds only the public support address).
- F-DOC-06-025 not fixed. G6 unchanged.
- F-DLG-10-005 not touched by this delta (A6 amendments do not address the listing-copy conflict).

INCIDENT_RESPONSE.md:

- F-DOC-07-001 fixed. Section 7 first paragraph now says on as of 2026-11-22 and 2026-11-24.
- F-DOC-07-002 fixed. R15 alerting, automatic cancelled-order refund, and "do not also refund by hand" all match `PAYMENTS.md` section 6, `ORDER_INTEGRITY_WATCHDOG.md` rule 15, and the migration header ("no backfill", "in full").
- F-DOC-07-003 partly fixed on this side (the worker is stated on and active); the restore and rollback documents were not in this slice.
- F-DOC-07-004 fixed. Heading and text of section 1b updated; `CLAUDE.md:157` confirms the v9 deploy.
- F-DOC-07-005 not fixed. All role tables remain unfilled (`:32-37`, `:88-96`, `:242-247`).
- F-DOC-07-006 partly fixed. Banner now says later sections carry their own dates.
- F-DOC-07-007 fixed. The switch sentence names `begin_checkout_session` and `place_order`; `place_order` raises when online is off (loyalty migration, `v_pay_method = 'online' and not v_online_on`).
- F-DOC-07-008 not fixed. No push or lockout procedure added.
- F-DOC-07-009 partly fixed. Item 2 now says a Vercel Production change is an owner-approval action; section 11 ("roll back ... when mitigation is safer than diagnosis") is unchanged.
- F-DOC-07-010 partly fixed. Baseline paragraph now says it is history and not today's figures.
- F-X16-005 partly fixed for this slice. INCIDENT_RESPONSE and the LAZYWAIT parts (db push, delivery retry) fixed; PAYMENTS and OPERATIONS_ALERTS_DIGEST not in this slice.

LAZYWAIT.md:

- F-DOC-08-001 fixed. Retry bullets verified against code: `POS_RETRY_OFFSETS_MIN = [0, 1, 3, 6, 9]`, `MAX_POS_ATTEMPTS = 5`, `POS_DEADLINE_MINUTES = 10`, the BEFORE trigger nulling `sync_next_attempt_at`, the claims selecting only `pending`, `computeBackoffMs` and `MAX_SYNC_ATTEMPTS` having no non-test caller, and `retryAfterMs` never read by the worker.
- F-DOC-08-002 fixed. Reaper default 5, branches and log reasons match `reap_stale_lazywait_syncs`.
- F-DOC-08-003 fixed. Ambiguous 2xx goes to `confirmation_required` with the `ambiguous_create_order (...)` text; requeue refuses it.
- F-DOC-08-004 fixed. `customer_id`, `customer_cell`, `country_code` are sent (`lazywait.ts:993-1000`).
- F-DOC-08-005 fixed. Deployment block no longer tells the reader to run `db push`.
- F-DOC-08-006 fixed. Gate writes one `skipped` row for cancelled, refund-started and order-progressed orders.
- F-DOC-08-007 fixed. Both "not applied" statements corrected (ledger rows 117 and 78).
- F-DOC-08-008 fixed. Scheduler note matches the scheduler migration (job `lazywait-sync`, bare function call, Vault).
- F-DOC-08-009 fixed. Watchdog rules 12 and 13 cover unpaid orders (migration header).
- F-DOC-08-010 partly fixed. The section heading is now "history, removed 2026-11-19". Not fixed: `:591` still cites a heading that does not exist ("The separate payment call is removed"), and `:1440` still says "the live call is the one in 'Online payment' above", which the retitled heading now contradicts in plain words.
- F-DOC-08-011 fixed. Q8 item struck as done.
- F-DOC-08-012 fixed. History note, the Q10 paragraph and the "three live modifiers" line corrected.
- F-DOC-08-013 fixed. The resolve-before-reaper bullet corrected (worker order checked at `lazywait-sync/index.ts:127-197`).
- F-DOC-08-014 fixed. Allowlist deploy now pointed to the allowlist section.
- F-DOC-08-015 fixed. The v15 correction note is true: `5c78d17` is an ancestor of the step 9 commit.
- F-DOC-08-016 fixed. Pointer to later deploys added; v26 and v27 are recorded.
- F-DOC-08-017 not fixed. Testing section unchanged.
- F-DOC-08-018 not fixed. Deploy statements remain scattered; v26 and v27 added.
- F-X17-001, F-X17-002, F-X17-003, F-X17-005 partly fixed for the three files (G1, G2 and the refund bullets; the retry description; the "not applied" sentences at LAZYWAIT:346). Other documents named in those findings were outside this slice.
- F-EFL-05-S002, F-EFL-03-004 and F-DBM-05-S004 (document halves in LAZYWAIT.md): the retry and reaper text now describes the worker's real behaviour; code comments those findings flag were not changed by this delta.

## Not verified

- Every "read live 2026-11-24" fact (online payment on, 19 online orders paid, refund job active) and every deploy fact (lazywait-sync v25, v26, v27; mail functions v9 and v10; refund job switched on 2026-11-19 at 04:47 UTC): taken from `CLAUDE.md` and `OWNER_ACTIONS.md`, which are the repository's own records. Nothing live was read, by rule.
- Whether the POS prints `order_details` verbatim, and so whether the new customer-note label appears on a ticket: the document itself says this is unknown; it cannot be checked from the repository.
- Whether the Deno runtime's connect-failure error text matches the markers in `classifyConnectFailure`: the document says this is taken from hyper's documented error kinds; I read the classifier and its sets only, and did not run it against a real runtime error.
- The one-word line-wrap difference at lines 496-497 of `_shared/lazywait.ts` between the live and repository copies (v27 note): needs the live bundle.
- The "ten mapped add-ons at price 0.00" and "current number of mapped modifiers": live data.
- Rendering of the changed GO_LIVE_READINESS tables on GitHub (cell counts of the corrected rows): not rendered; the two pre-existing rendering defects (F-DOC-06-010) were checked only by reading.
- Rows and sections of GO_LIVE_READINESS.md and LAZYWAIT.md that this delta did not change were not re-audited here (the pinned-commit audit covered them).
- Database execution (the clone of the chain template) was not needed: every claim about function behaviour was settled by reading migration bodies and worker code, and none depends on a runtime outcome.
