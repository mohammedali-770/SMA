# DOC-03 findings: backup, branch and contributing documents

Package files, each read in full from disk at the pinned tree (blobs recomputed
with `git hash-object` and equal to `ledger.tsv`): `docs/BACKUP_RECOVERY.md`
(1-458), `docs/BRANCH_DELETION.md` (1-41), `docs/BRANCH_FEATURE_RETENTION_AUDIT.md`
(1-146), `docs/BRANCH_ONBOARDING.md` (1-225), `docs/BUTTON_FIELD_INVENTORY.md`
(1-211), `docs/CONTRIBUTING.md` (1-233). The package has no code units.

Method: lenses 5.1 and 5.8. Every checkable claim went into the claims note
(`results/notes/claims/DOC-03.md`). Code claims were checked against the pinned
tree and again against the current default-branch tip (`50a2241`). Every
backticked path and markdown link was resolved in both trees. The migration chain
was run locally in a cloned database to confirm the cron jobs, the pg_net
callers, the switch columns and the provider rows. Nothing live was touched.

Between the pinned commit and the current tip only one of the six documents
changed (`BUTTON_FIELD_INVENTORY.md` line 61, now struck through with a deletion
note). Every finding below is therefore still present in the document today;
"Fixed since" refers to that.

No critical or high findings.

### F-DOC-03-001 The recovery runbook says push-dispatch needs no credential; the code reads one

- Severity: low
- Aspect: truth of comments, recovery documentation
- Where: `docs/BACKUP_RECOVERY.md:229-231` (claim), `docs/BACKUP_RECOVERY.md:249-257` (secret list); code `supabase/functions/push-dispatch/index.ts:222`
- Effective: yes (document); the code behaviour it misdescribes is live
- What is wrong: the document says "`push-dispatch` sends to Expo with no credential of its own (`supabase/functions/push-dispatch/index.ts:203-207`), so a token is all a sender needs." Lines 203-207 are only parameter declarations of `sendToDevices`. The fetch is at `:222` and builds its headers from `Deno.env.get('EXPO_ACCESS_TOKEN')`. The secret list in section 4.4 omits `EXPO_ACCESS_TOKEN` too, although the generated `docs/reference/environment.md` lists it. A restorer following section 4.4 would redeploy `push-dispatch` without the token. Whether Expo then still delivers depends on the Enhanced Security setting (`OWNER_ACTIONS.md` section 52), which this document does not mention.
- Evidence: `index.ts:222` reads `headers: expoPushHeaders(Deno.env.get('EXPO_ACCESS_TOKEN')),`. A search for the same name over `docs/reference/environment.md` finds it at line 49, so the search term was validated on a known positive. `BACKUP_RECOVERY.md:252-254` lists only `ADMIN_PUSH_*`, `SEND_SMS_HOOK_SECRET`, `SMTP_ALLOWED_HOSTS` and `WHATSAPP_OTP_HMAC_SECRET`.
- How to reproduce or confirm: `grep -n EXPO_ACCESS_TOKEN supabase/functions/push-dispatch/index.ts docs/reference/environment.md docs/BACKUP_RECOVERY.md`; the last returns nothing.
- Impact: a recovered project could send customer push without the access token while Expo's Enhanced Security is on, and nobody would be told to check. Customer order-status pushes would fail quietly. Reachable only in a recovery.
- Confidence: confirmed (the claim is false as written); the Expo-side behaviour when the token is absent is unknown, because it depends on the Expo account setting.
- Suggested fix: correct the sentence and add the secret to section 4.4 and to the section 8 checklist.
- Live step implied: none (document change). Fixed since the pinned commit: no. Current tree: same text, code now at `push-dispatch/index.ts:271`.

### F-DOC-03-002 The recovery runbook is missing the Moyasar-era recovery steps and secrets

- Severity: medium
- Aspect: runbook completeness, payments
- Where: `docs/BACKUP_RECOVERY.md:215-241` (4.3), `:243-278` (4.4), `:397-416` (section 8 checklist)
- Effective: yes (document)
- What is wrong: sections 4.3, 4.4 and 8 describe what a rebuild must recreate, but none of them mentions what card payment needs outside the database. CLAUDE.md section 6 names: the Edge Function secret `MOYASAR_PROXY_URL` (the static-IP proxy that satisfies Moyasar's live Allowed IPs), the Moyasar dashboard webhook registration and its one-time verification code, the Allowed IPs list, and the secret `PAYMENT_ALLOW_TEST_CHECKOUT` that must stay unset. A new project has a new functions URL, so the webhook registered in Moyasar points at the old project. The provider-row key names in 4.3 are the retired Tap names (`live_secret_key`, `test_secret_key`); the code reads `moyasar_test_secret_key`, `moyasar_live_secret_key` and the webhook-token keys.
- Evidence: `supabase/functions/_shared/moyasarHttp.ts:47` `export const MOYASAR_PROXY_ENV = 'MOYASAR_PROXY_URL';`; `moyasar.ts:239` `secretConfig.moyasar_live_secret_key : secretConfig.moyasar_test_secret_key`; `BACKUP_RECOVERY.md:225` lists `live_secret_key`, `refund_trigger_secret`, `test_secret_key`. `docs/reference/environment.md` does not list `MOYASAR_PROXY_URL` or `PAYMENT_ALLOW_TEST_CHECKOUT` at all (grep finds neither), because the generator only matches a literal `Deno.env.get('NAME')` and these two are read through a named constant (`paymentTestCheckout.ts:21,25`, `moyasarHttp.ts:47`). The runbook copies the generated list, so it inherits the gap.
- How to reproduce or confirm: `grep -rn "MOYASAR_PROXY_URL" docs/BACKUP_RECOVERY.md docs/reference/environment.md` returns nothing; `grep -rn MOYASAR_PROXY_URL supabase/functions/_shared/moyasarHttp.ts` finds the read.
- Impact: after a real recovery, card payment would fail at the provider, or its webhooks would never arrive, and a restorer following the document would not know why. Online payment is off today, so the effect begins when it goes live. The unset-this-secret rule for `PAYMENT_ALLOW_TEST_CHECKOUT` is also absent from the post-restore checklist.
- Confidence: confirmed for the omissions. Whether the live project holds the proxy secret is unknown (no read-only tool lists Edge Function secrets).
- Suggested fix: add a Moyasar subsection (proxy secret, Allowed IPs, webhook re-registration, key names) and a checklist line; extend the generator to read named env constants.
- Live step implied: none for the document; the generator change is a repository change.
- Fixed since the pinned commit: no (document unchanged at the current tip).

### F-DOC-03-003 BACKUP_RECOVERY layers dated corrections on stale text, and part of it is now out of date

- Severity: low
- Aspect: stale document, internal contradiction
- Where: `docs/BACKUP_RECOVERY.md:104-111`, `:225`, `:289-292`, `:306-312`, `:321-323`, `:424`; `docs/OWNER_ACTIONS.md` section 3
- Effective: yes (document)
- What is wrong: (a) The payment row at `:225` is shown as `payment` (`tap`) with Tap key names, followed by an italic note that "the live read of 2026-11-11 recorded in CLAUDE.md section 6 found this row named moyasar, so the two readings were taken at different times". CLAUDE.md section 6 says that same read "was wrong when written", so the note leans on a reading its own source retracts. (b) Section 3 says the prune job's first run "is 01:10 UTC on 2026-11-12"; `MIGRATIONS.md` row 104 records the first and third runs as done and the backlog gone. (c) Section 4.6 says Moyasar's first file and the advisor-hardening file are "unapplied"; CLAUDE.md section 6 and `MIGRATIONS.md` section 51 record both applied on 2026-11-13. (d) Four "_Changed 2026-11-12_" asides sit on top of text they contradict, against `CONTRIBUTING.md:70` ("delete the old description rather than layering a correction"). Each statement is dated, and the document tells the reader to re-read CLAUDE.md, so none is a false current claim; together they make the payment sections hard to follow.
- Evidence: `BACKUP_RECOVERY.md:104` "**The fix is applied, and its first run is 01:10 UTC on 2026-11-12.**"; `MIGRATIONS.md` row 104 "**Third night, measured 2026-11-14:** all three runs `succeeded`"; CLAUDE.md section 6 "(**wrong when written**: the row's last write, which disabled it, is 10:55:54 UTC".
- How to reproduce or confirm: read the three cited places.
- Impact: low. A reader may under- or over-trust the document's payment picture; the capacity warning is still correct in substance.
- Confidence: confirmed.
- Suggested fix: rewrite the affected rows as current statements with their read dates; keep history in one dated block.
- Live step implied: none. Fixed since the pinned commit: no.

### F-DOC-03-004 BACKUP_RECOVERY sends the reader to BRANCH_ONBOARDING for text that is not there

- Severity: low
- Aspect: cross-reference
- Where: `docs/BACKUP_RECOVERY.md:212-213`; `docs/BRANCH_ONBOARDING.md` (whole file)
- Effective: yes (document)
- What is wrong: "Once the branch reference sheet holds credentials (`BRANCH_ONBOARDING.md`), they live in Vault too." `BRANCH_ONBOARDING.md` has no mention of the branch reference sheet or of credentials held for a branch; the only hit for "credential" is a staff-sharing rule at line 97. The feature (`branch_reference_entries`, `docs/MIGRATIONS.md` row 91) is documented elsewhere.
- Evidence: `grep -n -i "reference sheet\|credential" docs/BRANCH_ONBOARDING.md` returns only line 97; the same search over `docs/*.md` finds the sheet in `MIGRATIONS.md` and `BACKUP_RECOVERY.md` only. The search term was validated on `MIGRATIONS.md` first.
- How to reproduce or confirm: the grep above.
- Impact: low; a restorer cannot learn from the named document that branch credentials sit in Vault and must be re-entered.
- Confidence: confirmed.
- Suggested fix: add a short section to the onboarding checklist, or repoint the reference to the document that owns the feature.
- Live step implied: none. Fixed since the pinned commit: no.

### F-DOC-03-005 BRANCH_DELETION and the confirmation dialog name two cascades; at least ten tables cascade

- Severity: medium
- Aspect: truth of documentation, destructive action
- Where: `docs/BRANCH_DELETION.md:6-9`; `src/components/admin/branchDeletion.ts:21`; foreign keys listed below
- Effective: yes (document and dialog text)
- What is wrong: the document says deleting a branch "also removes the branch's delivery area and product-availability settings (both cascade with the branch)", and the dialog says the same. In the pinned schema these further tables reference `branches(id)` with `on delete cascade`: `staff_branch_assignments`, `branch_working_hours`, `branch_delivery_events`, `branch_delivery_requests`, `branch_reference_entries`, `branch_reference_reveals`, the per-size and modifier availability tables, `campaigns` and `loyalty_multipliers` (branch-scoped rows); `admin_push_outbox.branch_id` is set to null. Two of those are audit trails (`branch_delivery_events`, `branch_reference_reveals`, the log of every credential reveal), and `staff_branch_assignments` pins a branch operator account to the branch. The one restriction that stops a delete is order history, as documented, so an admin can still delete a branch with no orders and silently erase its audit rows and its operators' assignments after typing the name.
- Evidence: `20260820100500_ops_branch_scoping.sql:40`, `20260820120000_branch_delivery_control.sql:63,85,101`, `20260916120000_branch_delivery_requests.sql:43`, `20260917120000_branch_reference_entries.sql:49,82`, `20260923120000_branch_variant_availability.sql:52`, `20260820140000_branch_modifier_availability.sql:23`, `20260728120000_discounts_campaigns.sql:52`, `20260910120000_loyalty_multipliers.sql:87` all read `branch_id uuid ... references public.branches(id) on delete cascade`; `20260928120000_admin_push_closure_notifications.sql:106` reads `on delete set null`. `branchDeletion.ts:21` reads "This also deletes its delivery area and all product-availability settings, and cannot be undone." The client pre-check (`src/lib/api.ts:1085-1089`) counts only orders and checkout sessions.
- How to reproduce or confirm: `grep -n "references public.branches" supabase/migrations/*.sql`; on a cloned local database, create a branch with a reference entry and delete it.
- Impact: an administrator can lose audit rows and staff assignments without being told. Admin-only, requires typing the branch name, and blocked for any branch with orders, so exposure is small; the data lost is not recoverable (no backup exists, section 1 of `BACKUP_RECOVERY.md`).
- Confidence: confirmed from the migrations. I did not execute a delete.
- Suggested fix: list the cascaded data in the document and the dialog, or move the audit tables to `restrict` or to a soft delete.
- Live step implied: a migration if the foreign keys change.
- Fixed since the pinned commit: no (`branchDeletion.ts:21` unchanged at the current tip).

### F-DOC-03-006 BRANCH_FEATURE_RETENTION_AUDIT lists three "confirmed gaps" that are now closed and calls payment frozen

- Severity: low
- Aspect: stale document, contradiction between documents
- Where: `docs/BRANCH_FEATURE_RETENTION_AUDIT.md:47,62,85,115-133,144`; compare `docs/BUTTON_FIELD_INVENTORY.md:203-211`
- Effective: yes (document)
- What is wrong: the document is undated and describes a pre-Build-5 position. Its "Confirmed retention gaps to port" are (1) dark mode, (2) a language switch on the order-type screen, (3) a `#` prefix on order numbers. Today all three exist: `apps/mobile/src/theme/ThemeProvider.tsx` and `palette.ts` with a dark palette, an Appearance row in `ProfileScreen.tsx:192-198`, `apps/mobile/app.json:10` `"userInterfaceStyle": "automatic"` (the document says fixed to light), a language toggle at `apps/mobile/src/app/select.tsx:27-29`, and `OrderCard.tsx:22` which prefixes `#`. Rows 47, 62 and 85 describe the payment area as frozen or "intentionally inactive", which CLAUDE.md section 6 retired on 2026-11-11, and which `CONTRIBUTING.md:72` forbids stating. It also contradicts `BUTTON_FIELD_INVENTORY.md:211` about whether the web console has shared Button and Field primitives (it does; see F-DOC-03-008).
- Evidence: the cited lines; a search for `ThemeProvider` over `apps/mobile/src` first found a known positive (`apps/mobile/src/theme/ThemeProvider.tsx`).
- How to reproduce or confirm: open the cited files.
- Impact: low. Someone using it to decide whether an old branch is safe to delete would be told work is outstanding that is done.
- Confidence: confirmed.
- Suggested fix: date it, mark the gaps closed, or move it to `docs/readiness/` as history.
- Live step implied: none. Fixed since the pinned commit: no.

### F-DOC-03-007 BRANCH_ONBOARDING is headed "Updated 2026-08-12" and parts are stale or contradict its own later sections

- Severity: low
- Aspect: stale document, internal contradiction
- Where: `docs/BRANCH_ONBOARDING.md:3,63-65,76,102-108`
- Effective: yes (document)
- What is wrong: the header date predates content added on 2026-08-27 and 2026-09-13. Section 5 (`:63-65`) says the repository "has historically not had a full automatic branch-hours model", while section 7b (`:102-191`) describes working-hours and delivery-area editors and a bulk import, and the schema has `branch_working_hours`. Line 76 says "while the payment area is frozen"; the freeze was lifted on 2026-11-11 (CLAUDE.md section 6). The checklist has no step for the per-branch closing controls, delivery requests or the reference sheet, all live features. The section 7b counts ("40 branch rows, zero working-hours rows") are dated 2026-09-13 and are not re-read.
- Evidence: the cited lines; `supabase/migrations/20260820120000_branch_delivery_control.sql:84` creates `branch_working_hours`.
- How to reproduce or confirm: read the cited lines.
- Impact: low; a checklist that is partly out of date can lead a new branch to launch without the controls that now exist. Claims about the branch import (`src/lib/branchImport.ts`: header required, closed tokens `closed`, `off`, `-`, `x`, `مغلق`, midnight-crossing windows, formula-lead escaping at `:395`) were checked and are true.
- Confidence: confirmed.
- Suggested fix: refresh the header and sections 5 and 6; add the missing controls.
- Live step implied: none. Fixed since the pinned commit: no.

### F-DOC-03-008 BUTTON_FIELD_INVENTORY's legacy counts, progress table and guard description are out of date

- Severity: low
- Aspect: stale document, dead tracker
- Where: `docs/BUTTON_FIELD_INVENTORY.md:25-28,45-51,201-211`
- Effective: yes (document)
- What is wrong: (a) it says the web side "has no shared Button or Field at all" and counts 129 raw `<button>` (24 `glass-btn-*`) and 72 raw `<input>`; the web tree now has `src/design-system/ui/Button.tsx` and `Field.tsx`, used by 22 admin files, and the counts are 115 `<button>`, 59 `<input>`, and zero `glass-*` class uses. (b) The progress table shows every Admin surface as not started. (c) Lines 25-28 say the hygiene check holds a `MIGRATED_SURFACES` list that files "may not" violate, while lines 179-183 say the guard became a global ban; `scripts/check-design-system-hygiene.mjs:282-290` now describes the list as "kept as a record, and as a guard that these files continue to exist". (d) Line 61 names `features/profile/VerifyPhoneWhatsApp.tsx`, which no longer exists; the current tree has already struck it through.
- Evidence: `grep -rn "<button" src --include=*.tsx | grep -v test | wc -l` gives 115 (a search for `<button` finds a known positive in that tree); `ls src/design-system/ui` lists `Button.tsx` and `Field.tsx`; `grep -rln "design-system/ui/Button" src/components/admin | wc -l` gives 22.
- How to reproduce or confirm: the commands above.
- Impact: low; a tracker that says the opposite of the tree wastes planning effort.
- Confidence: confirmed.
- Suggested fix: retire the tracker or refresh it; correct the guard description.
- Live step implied: none. Fixed since the pinned commit: partly (`BUTTON_FIELD_INVENTORY.md:61` in the current tree strikes through the deleted file; the rest is unchanged).

### F-DOC-03-009 CONTRIBUTING says one of its four docs checks does not run in CI; it does, and its sections are misnumbered

- Severity: low
- Aspect: truth of comments, stale document
- Where: `docs/CONTRIBUTING.md:113-118,191-198`; `.github/workflows/docs.yml:89`; `package.json:28`
- Effective: yes (document)
- What is wrong: "Four checks run as `npm run docs:check`. Three of them run in CI; the fourth does not, and that is a defect rather than a design... It is wired in as of 2026-09-16." The first clause now contradicts the last: `docs.yml:89` runs `check-test-phone-numbers.mjs`, so all four run. That fourth check has no section of its own. The headings run 1, 2, 3, then a second "3. Source must stay readable", which is `format-check.mjs`, and that is not part of `docs:check` at all (it runs from `design-system.yml:138-141` via `format:check`).
- Evidence: `package.json:28` `"docs:check": "node scripts/docs-generate.mjs --check && node scripts/docs-check-ownership.mjs && node scripts/check-recorded-hashes.mjs && node scripts/check-test-phone-numbers.mjs"`; `docs.yml:71,81,89,102` run the four scripts.
- How to reproduce or confirm: read the cited lines.
- Impact: low; a contributor may think a CI gate is missing, or look for the phone-number rule in the wrong place.
- Confidence: confirmed.
- Suggested fix: rewrite the paragraph as a present-tense statement, number the sections, and add the phone-number check.
- Live step implied: none. Fixed since the pinned commit: no.

### F-DOC-03-010 The cron stop snippet in the restore runbook could not be executed locally

- Severity: info
- Aspect: runbook verification
- Where: `docs/BACKUP_RECOVERY.md:157-167`
- Effective: unknown
- What is wrong: nothing found. The local migration chain provides only a stub `cron` schema (`schedule`, `unschedule`), so `cron.alter_job(job_id := ..., active := false)` could not be run. The job names in the snippet were checked: the local chain schedules exactly twelve jobs, all active, and the five named ones are the five whose functions call `net.http_post`.
- Evidence: `select proname from pg_proc where pronamespace='cron'::regnamespace` returned `schedule` and `unschedule` only; the five invoker functions returned by a search of `prosrc` for `net.http_` match the five names.
- How to reproduce or confirm: run the snippet against a real pg_cron database; unknown here.
- Impact: none known.
- Confidence: suspected only that the call works as documented; it matches pg_cron's documented signature.
- Suggested fix: none.
- Live step implied: none. Fixed since the pinned commit: not applicable.
