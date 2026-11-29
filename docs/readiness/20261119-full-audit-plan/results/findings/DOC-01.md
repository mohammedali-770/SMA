# DOC-01 findings: scheduler checklist and admin push document

Package files: `docs/.scheduler-deployment-checklist.md` (11 lines) and
`docs/ADMIN_PUSH_NOTIFICATIONS.md` (595 lines). Both were read in full. Blobs
recomputed with `git hash-object` on disk and equal to `ledger.tsv`. Both files
are byte-identical in the current tree (50a2241), so every document finding is
still present there. The package has no code units. Lenses: PLAN.md 5.1 and 5.8.
The claims register is in `results/notes/claims/DOC-01.md`.

No critical or high findings. Nothing was found that exposes data or money.

Method for the code claims: every file the document names was opened in the
pinned tree and compared with the current tree (`cmp`). Only `PushBell.tsx`
differs (one ink class). Test counts were re-measured by running vitest locally
with a config and cache directory outside the repository.

### F-DOC-01-001 Checklist item asks for migration history to be "aligned", which CLAUDE.md forbids repairing

- Severity: medium
- Aspect: Documents (5.8 runbooks), change control
- Where: `docs/.scheduler-deployment-checklist.md:8`
- Effective: yes
- Fixed since the pinned commit: no. The file is byte-identical at `docs/.scheduler-deployment-checklist.md:8` in 50a2241.
- What is wrong: The step reads "Scheduler migration is applied and history-aligned." CLAUDE.md section 8 says applied migrations are not version-aligned by design ("Neither applied file is version-aligned, and that is not a defect"), that realigning is "a separate live history write requiring its own explicit owner approval", and "Never apply/repair anything merely to make history counts match." `supabase migration repair` is permanently forbidden against Production. A reader following the checklist literally is told to make a state true that the repository says not to pursue.
- Evidence: checklist line 8 quoted above. CLAUDE.md section 8 text: "Realigning them is a separate live history write requiring its own explicit owner approval ... do not 'repair' that." Live history stamps differ from file names for every `apply_migration` apply (ledger rows in `docs/MIGRATIONS.md`, for example row 80 file `20260903…` is live `20260907…`).
- How to reproduce or confirm: read line 8 beside CLAUDE.md section 8, paragraph beginning "Neither applied file is version-aligned".
- Impact: An operator or agent doing the checklist could treat the mismatch between file version and live version as a defect and reach for a history write. The hook denies the CLI command, but an MCP write path exists. Low likelihood, high consequence class, so medium.
- Confidence: confirmed (the wording and the contradicting rule are both quoted).
- Suggested fix: Replace with "Scheduler migration applied (live version recorded in the ledger); do not repair history."
- Live step implied: none for the document edit.

### F-DOC-01-002 Checklist is incomplete, unverifiable as written, undated and unreachable from the documentation map

- Severity: low
- Aspect: Documents (5.8 runbooks)
- Where: `docs/.scheduler-deployment-checklist.md:6,10,7,11`; `supabase/migrations/20260716…_account_deletion_scheduler_job.sql:40`; `supabase/functions/account-delete-scheduler/handler.ts:41`
- Effective: yes
- Fixed since the pinned commit: no (identical in 50a2241).
- What is wrong: (a) Item 6 names only `account-delete-process`. The cron job posts to `/functions/v1/account-delete-scheduler` (job migration line 40), and that gateway verifies the secret and then calls `account-delete-process` (handler.ts:41). The gateway is the function the schedule depends on and the checklist never mentions it. (b) Item 10 asks for two invocations "return HTTP 200" with no query. `cron.job_run_details` only records that the SQL ran; the HTTP status sits in `net._http_response`, which the checklist does not name. (c) Items 7 and 11 ("authorized no-op verification", "Queue", "Auth-user counts") name no table, no way to authorize and no baseline. (d) The file is a hidden dotfile with no date, owner, or status mark, is not in `docs/README.md`, and every box is unchecked although the job is live (`docs/BACKUP_RECOVERY.md:133` lists `account-deletion-processor` every minute). It reads as pending work.
- Evidence: checklist line 6 "`account-delete-process` is deployed from the matching merged source"; job migration line 40 `url := rtrim(v_project_url, '/') || '/functions/v1/account-delete-scheduler'`; handler.ts:41 fetches `${url}/functions/v1/account-delete-process`. `grep -n "scheduler-deployment" docs/README.md` finds nothing (checked first on `ADMIN_PUSH_NOTIFICATIONS`, a known positive in `docs/ownership.json`).
- How to reproduce or confirm: read the three cited lines; run the grep above.
- Impact: Redeploying the process function alone would not change what cron calls; a reader could believe the scheduler path was verified without testing the gateway. Wasted effort and a false "all boxes unchecked" signal.
- Confidence: confirmed for (a), (d); likely for (b) (it rests on how `pg_net` records responses, which the ledger row 80 text also describes).
- Suggested fix: Add the gateway deploy, name the response table and the queue table, date it and mark it done or retire it, and link it from `docs/README.md`.
- Live step implied: none.

### F-DOC-01-003 "Four browser push services" is stated where the code and the document's own table list five hosts

- Severity: low
- Aspect: Documents (5.8 contradictions inside one document)
- Where: `docs/ADMIN_PUSH_NOTIFICATIONS.md:15,300,325-331,352`; `supabase/functions/_shared/adminPush.ts:260-266,320`; `supabase/functions/admin-push-dispatch/index.ts:85`; `docs/OWNER_ACTIONS.md:4146`
- Effective: yes
- Fixed since the pinned commit: no (docs identical in 50a2241; code files identical).
- What is wrong: Lines 15 and 300 say the sender admits "only the four browser push services" and "one of the four". The table at 325-331 lists five hosts (`fcm.googleapis.com`, `jmt17.google.com`, `updates.push.services.mozilla.com`, `web.push.apple.com`, `notify.windows.com`), line 352 says "the five hosts", and `DEFAULT_PUSH_SERVICE_HOSTS` holds five. The comments at adminPush.ts:320 and index.ts:85 repeat "four". The count of four predates the `jmt17.google.com` addition (review on 2026-11-12, per adminPush.ts:258).
- Evidence: `adminPush.ts:260`: `export const DEFAULT_PUSH_SERVICE_HOSTS: readonly string[] = [` followed by five entries.
- How to reproduce or confirm: `sed -n 260,266p supabase/functions/_shared/adminPush.ts`.
- Impact: An operator setting `ADMIN_PUSH_ALLOWED_HOSTS` from "four" would drop a host, which silently refuses that browser's endpoints (the doc says refusal never prunes but failures count up). The document's own remedy at line 352 gives the right list, which limits the harm.
- Confidence: confirmed.
- Suggested fix: Say "four vendors, five hosts" or "the five hosts" everywhere, including the two code comments and OWNER_ACTIONS 46.
- Live step implied: none.

### F-DOC-01-004 Decision table says notifications are Arabic always; the migration and sender deliver per-device English or Arabic

- Severity: low
- Aspect: Documents (claim against code)
- Where: `docs/ADMIN_PUSH_NOTIFICATIONS.md:88`; `supabase/migrations/20260928…_admin_push_closure_notifications.sql:109-113,235,251,288`; `supabase/functions/_shared/adminPush.ts:206-211`; `src/lib/adminPushApi.ts:125-126`
- Effective: yes
- Fixed since the pinned commit: no.
- What is wrong: Line 88 records "Language | Arabic, always" as the owner's decision. The queue table stores `title_en`/`body_en` and the migration comment says "Both languages always, because the sender picks per device from `admin_push_subscriptions.lang`". `buildPayload` returns English for a subscription registered with `lang = 'en'`, and the console subscribes with the admin's UI language (`useAdminPush(adminLang, ...)`). The document's own sections (3c) describe the English variant, so it contradicts itself, and the stated decision is not what ships.
- Evidence: adminPush.ts:206 `const english = lang === 'en' && request.titleEn !== null && request.bodyEn !== null;`; migration line 235 `'title_en', 'Size closed — ' || v_branch_en`.
- How to reproduce or confirm: read the cited lines; `grep -n "title_en" supabase/migrations/20260928…_admin_push_closure_notifications.sql`.
- Impact: The document used as the record of "what was a decision and what was a default" (line 37) misreports a decision. If the owner wants Arabic only, the code does not enforce it.
- Confidence: confirmed that code and document differ; whether the owner later agreed to English is unknown.
- Suggested fix: Record the bilingual-by-device behaviour as the shipped behaviour and ask the owner if it replaces the earlier choice.
- Live step implied: none for the document; a behaviour change would need a migration and a deploy.

### F-DOC-01-005 Document structure is stale: sender marked "Written, not deployed", section 1 does not exist, and finished owner steps are not marked done

- Severity: low
- Aspect: Documents (stale text presented as current)
- Where: `docs/ADMIN_PUSH_NOTIFICATIONS.md:191,160,535,517,526-536,419-424`
- Effective: yes
- Fixed since the pinned commit: no.
- What is wrong: (a) The step 3 table says of the handler, "**Written, not deployed.**" (line 191) while lines 3-8 and 538-550 say it has run live since 2026-09-20 and is at v3. (b) Lines 160 and 535 point to "§1" ("See §1"), but the document has no numbered section 1; the numbered headings start at "## 2." (line 77). (c) Section 4 says "Nothing" remains, and section 5 items 2 to 4 are not struck through although the status block says they are done (the VAPID key is in `app_settings` and the sender delivers). (d) The heading at line 417 still reads "The deployed bundle is NOT byte-identical to this repository" with the supersession note below it; a reader scanning headings sees the old claim. (a) and (b) are statements presented as current; (d) is history kept on purpose and is noted only for the heading.
- Evidence: line 191 `| supabase/functions/admin-push-dispatch/index.ts | The handler. **Written, not deployed.** |`; `grep -n "^## " docs/ADMIN_PUSH_NOTIFICATIONS.md` returns "What this is for", "The one constraint...", "2.", "3.", "3b.", "3c.", "3d.", "4.", "5.", "6.", "7." and no "1.".
- How to reproduce or confirm: the grep above.
- Impact: Confusion about what is live; no operational harm because the status block is accurate.
- Confidence: confirmed.
- Suggested fix: Update the line 191 cell, number or retitle the opening sections, and mark items 2-4 done.
- Live step implied: none.

### F-DOC-01-006 Counts quoted as evidence no longer match the tests or the file

- Severity: low
- Aspect: Documents (stale counts)
- Where: `docs/ADMIN_PUSH_NOTIFICATIONS.md:161,187,189,308,381,202`
- Effective: yes
- Fixed since the pinned commit: no.
- What is wrong: Line 189 says `adminPush.test.ts` has "47 cases"; vitest reports 105 passing tests in that file (pinned and current trees). Line 308 says "The 34-case SMTP suite"; `smtpTarget.test.ts` reports 62 in the current tree (the 34 was true when the extraction happened; the file grew). Line 202 says "about 150 lines of standard-library calls" for the sender crypto; `webPush.ts` is 417 lines with 251 non-comment, non-blank lines. Line 161 says the subscription suite has "23 assertions"; the file has 22 `raise exception 'CASE` sites (a recount including non-CASE assertions was not done). Correct: 54 for `webPush.test.ts` (54 measured), 8 and 13 cases for the two SQL suites (8 and 13 `-- CASE n` headers).
- Evidence: `vitest run` JSON report: adminPush.test.ts 105 passed, adminPushWiring.test.ts 29 passed, smtpTarget.test.ts 62 passed, webPush.test.ts 54 passed.
- How to reproduce or confirm: run vitest on those four files with a config whose `cacheDir` is outside the repository.
- Impact: Readers cannot tell whether a count is current; the counts are used to argue coverage.
- Confidence: confirmed for the three vitest figures; the "23" is likely a different counting basis.
- Suggested fix: State counts with a date or drop them. CONTRIBUTING.md's standard for documents asks for recomputed figures.
- Live step implied: none.

### F-DOC-01-007 The "static chip carrying the remedy" shows the remedy only as a hover title and screen-reader label

- Severity: medium
- Aspect: Documents (claim against code), accessibility
- Where: `docs/ADMIN_PUSH_NOTIFICATIONS.md:168-172`; `src/components/admin/view/PushBell.tsx:74-88`
- Effective: yes
- Fixed since the pinned commit: no. The current `PushBell.tsx` differs only at line 105 (`text-mint` to `text-mint-ink`); the static branch at lines 74-88 is unchanged.
- What is wrong: The document says the five non-actionable states render "as a static chip carrying the remedy". The component renders a `span` holding only a `BellOff` icon. The remedy sentence is in `title` and `aria-label` only. On a phone there is no hover, so a sighted iPhone user sees an icon with no text. The two iPhone states, `needs-install` and `needs-reinstall`, are exactly the cases the feature was designed around, and their remedy ("add this console to your Home Screen") is invisible there. The test (`PushBell.test.tsx`) checks the tag name and `aria-disabled` and, for one state, the label text, not visible text.
- Evidence: PushBell.tsx:77-87 `<span className=... title={label} aria-label={label} aria-disabled="true" data-testid="push-bell-static" ...><BellOff .../></span>`. `grep -n "push_needs_install" src/components/admin/adminLocales.ts` finds the English and Arabic sentences (lines 58, 179 in the current tree), used only as the label.
- How to reproduce or confirm: render the component in state `needs-install` and read the visible text; it is empty.
- Impact: An admin on an iPhone in Safari, the situation the document describes at length, gets no visible instruction and may conclude push is broken. The effect is limited to a staff convenience feature.
- Confidence: confirmed for the markup; the user-visible effect on iOS is likely (iOS Safari shows no title tooltip) but was not tested on a device.
- Suggested fix: Show the sentence as visible text or open it on tap; keep the label.
- Live step implied: none (web console change; ships on merge per CLAUDE.md section 13).

### F-DOC-01-008 Section 7 and item 7 leave unclear whether the running sender still accepts the legacy bearer

- Severity: low
- Aspect: Documents (live state, ambiguity)
- Where: `docs/ADMIN_PUSH_NOTIFICATIONS.md:6,419-422,538-542,579-595`
- Effective: yes
- Fixed since the pinned commit: no (identical text in 50a2241).
- What is wrong: Lines 419-422 say the running v3, deployed from `0dd6a20`, "matches the repository at that commit". Section 7 (587-592) says that since step 9 only the secret key on `apikey` is accepted, and "The bundle changes, so `admin-push-dispatch` needs its own redeploy". `0dd6a20` (2026-11-17) is an ancestor of `0b7d453` (#487, 2026-11-18, the step 9 cleanup), so v3 predates the cleanup, and `docs/SUPABASE_API_KEYS.md:178` says the redeploys after #487 are still to do. The document never states plainly that the live function still accepts the legacy bearer while the repository does not. It also reads as if the redeploy might already be done.
- Evidence: `git merge-base --is-ancestor 0dd6a20 0b7d453` succeeds in the current tree; `SUPABASE_API_KEYS.md:178` "Still to do, each its own approval: the 17 non-payment redeploys".
- How to reproduce or confirm: the git command above, then read both documents. The live deployed state itself is not verified here (no live access); that is a Phase 7 check.
- Impact: Someone assuming the legacy bearer was removed in production could be wrong; someone assuming a redeploy already happened could skip it.
- Confidence: likely (the repository order is certain; the live state is unknown).
- Suggested fix: Add a dated line saying which version runs and whether the step 9 redeploy has happened.
- Live step implied: the redeploy itself is a CLAUDE.md section 5 action; nothing here.

### F-DOC-01-009 Remaining small claim errors: service worker "only" jobs, icon provenance

- Severity: low
- Aspect: Documents (claim against code)
- Where: `docs/ADMIN_PUSH_NOTIFICATIONS.md:101,105`; `public/sw.js:24-32`
- Effective: yes
- Fixed since the pinned commit: no (both files unchanged).
- What is wrong: (a) Line 101 says the worker handles "`push` and `notificationclick` only"; `sw.js` also registers `install` (`skipWaiting`) and `activate` (`clients.claim`) handlers. This matters slightly because the document's central safety claim is "no `fetch` handler", which is true, but "only" is not. (b) Line 105 says the three icons were "Generated from `public/logo.png`" with a maskable one inside the 80 percent safe zone. No script in the repository produces `icon-192.png`, `icon-512.png` or `icon-maskable-512.png` (the only matches for those names are `build-play-icon.mjs`, which is for a different file, and a bundle-budget test). The safe-zone claim is true: measured, non-background pixels of the maskable icon reach a radius of 129.8 px against a 204.8 px limit on the cream background (255,247,239). Only the reproducibility is unsupported. (c) The comment in `sw.js:17-18` ("Sending is added in a later change; until an admin subscribes, this worker is installed and idle") is also stale, but `sw.js` belongs to another package.
- Evidence: `grep -n "addEventListener" public/sw.js` lists install, activate, push, notificationclick.
- How to reproduce or confirm: as above; `grep -rn "icon-maskable" . --exclude-dir=node_modules` finds only the manifest and this document.
- Impact: negligible.
- Confidence: confirmed.
- Suggested fix: Say "plus install and activate", and record how the icons are made.
- Live step implied: none.
