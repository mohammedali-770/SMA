# DOC-16 findings: Play store submission record and documentation index

Package files: `docs/PLAY_STORE_SUBMISSION.md` (1251 lines) and `docs/README.md`
(151 lines). Both read in full; blobs recomputed with `git hash-object` and equal
to `ledger.tsv`. The package has no code units. Lenses: PLAN.md 5.1 and 5.8. The
claims register is `results/notes/claims/DOC-16.md`.

Current tree (50a2241): `docs/README.md` is byte-identical. `PLAY_STORE_SUBMISSION.md`
differs in five hunks (Data Safety rows for name, phone, address, precise and
approximate location, the payment-info row, section 6b, and the feature-graphic
paragraph), all of them corrections dated 2026-11-24. Findings 001, 002, 005 and
the line-reference part of 010 are fixed there; the rest are present.

No critical or high findings. Nothing exposes data or money.

### F-DOC-16-001 Data Safety table said precise location and address go nowhere, though the map is Google's and the address lookup is Google's or Apple's

- Severity: medium
- Aspect: Documents (5.8 store declarations), Data
- Where: `docs/PLAY_STORE_SUBMISSION.md:482-484` (Address, Precise location, Approximate location rows)
- Effective: yes (pinned tree). The table is the record the owner copies into Play Console.
- Fixed since the pinned commit: yes. `docs/PLAY_STORE_SUBMISSION.md:482-484` in 50a2241 names Google and Apple as recipients and says "Corrected 2026-11-24: this row said '—', and that under-declared a recipient."
- What is wrong: The "Leaves our systems to" column read `—` for Precise location (and `POS` only for Address). The delivery map loads Google Maps into the picker page and the picked point is reverse-geocoded by the platform (Google on Android, Apple on iPhone). The same document, section 5 (lines 385-410), states the live privacy policy names Google and Apple for exactly this, and says the form and the policy "now agree". The table contradicted that sentence.
- Evidence: line 483 `| Precise location | Yes, optional | — | App functionality | ...`. `apps/mobile/src/components/LocationPickerMap.tsx:107` `<script async src="https://maps.googleapis.com/maps/api/js?key=...` and `:188` `Location.reverseGeocodeAsync({ latitude: rLa, longitude: rLn })`. Section 6 lines 556-559 say under-disclosing is the dangerous direction.
- How to reproduce or confirm: read line 483 beside line 107 and 188 of the component and lines 385-410 of the document.
- Impact: An owner filling the form from this table would under-declare location sharing, the most sensitive type the app collects, and Play cross-checks the form against the policy. A reviewer would see the contradiction the document says was closed. No evidence the form was in fact filled this way (its entry state is "unknown").
- Confidence: confirmed (source and quoted text). Whether the Console form carries the wrong answer is unknown.
- Suggested fix: Already made in the current tree; confirm the Console answers match the corrected rows.
- Live step implied: Phase 7 check of the Console form by the owner; no repository step.

### F-DOC-16-002 Payment-info "NO" depends on online payment being off, which the document itself dates to 2026-11-11

- Severity: low
- Aspect: Documents (5.8 live-state claims), store declarations
- Where: `docs/PLAY_STORE_SUBMISSION.md:491`, `:565-593` (section 6b), `:787-791`
- Effective: yes (pinned tree)
- Fixed since the pinned commit: partly. In 50a2241 line 491 reads "NO — conditional, and the condition now fails ... Read live 2026-11-24, `app_settings.online_payment_enabled` is `true`" and 6b says the decision "is due, not future". The decision itself is the owner's and is not made in the document.
- What is wrong: The pinned text kept "Payment info: NO" in the table with the caveat "True only while online payment is off", while the same pinned tree ships a complete Moyasar card flow (section 6b lines 577-593 describes the stored card scheme and last four digits). The caveat was correct but the state it depended on had one dated reading (2026-11-11) and no re-reading; a reader could not tell from the table whether the answer was still true.
- Evidence: line 491 quoted in the pinned tree: "**NO** ... **True only while online payment is off — owner decision pending, see §6b**". Line 567-569: "They are true while online payment is off, which it was on 2026-11-11 (read-only)."
- How to reproduce or confirm: read both lines; the live value is a Phase 7 read (`app_settings.online_payment_enabled`). Not read here (no live access).
- Impact: Declaring "no payment info" after card payment is enabled would be a false store declaration. Low because the document flags the dependency and names the owner step.
- Confidence: confirmed that the document leaves the answer undated; live value unknown here.
- Suggested fix: Keep the current wording; add the reading date next to every live-dependent answer.
- Live step implied: owner re-decides the Financial info answers before online payment is switched on (already recorded).

### F-DOC-16-003 "The uploaded bundle is current, and that is measured" is false at the pinned commit

- Severity: low
- Aspect: Documents (5.8 claims), release process
- Where: `docs/PLAY_STORE_SUBMISSION.md:60-74`
- Effective: yes
- Fixed since the pinned commit: no (identical at `docs/PLAY_STORE_SUBMISSION.md:60-74` in 50a2241).
- What is wrong: The heading and the paragraph say the uploaded bundle (versionCode 2, commit f82cecb) carries every mobile change on the branch, evidenced by `git diff --name-only f82cecbe origin/... -- apps/mobile/` printing nothing. At the pinned commit that command lists 203 files across 42 commits (Expo SDK 58, R8, consent screen, guest browsing, Moyasar). The document's dated banner and "re-run that command" mitigate, but the heading is a present-tense claim.
- Evidence: `git diff --name-only f82cecbe fe53628 -- apps/mobile/ | wc -l` prints 203; `git log --oneline f82cecbe..fe53628 -- apps/mobile/ | wc -l` prints 42. `apps/mobile/package.json:23` `"expo": "~58.0.23"` while section 3 line 192-217 treats SDK 58 as "the next bundle".
- How to reproduce or confirm: run the two commands in a checkout of the pinned commit.
- Impact: A reader who stops at the heading believes the store artefact matches the code. The submission of a bundle that does not carry the consent screen or guest browsing would also make section 4's reviewer-login advice wrong for that bundle.
- Confidence: confirmed.
- Suggested fix: Rename to "The uploaded bundle was current on 2026-09-16" or delete the heading once superseded.
- Live step implied: none.

### F-DOC-16-004 Section 16 describes the bundle as SDK 57, React Native 0.86 and without R8, while the source is SDK 58, 0.88.1 and minified

- Severity: low
- Aspect: Documents (5.8), release process
- Where: `docs/PLAY_STORE_SUBMISSION.md:1175` and `:1222-1223`; contradicted internally by `:201-237`
- Effective: yes
- Fixed since the pinned commit: no (present at lines 1176 and 1223 in 50a2241).
- What is wrong: "The app ships with no R8 shrinking today" and "The bundle is built by React Native 0.86 on Expo SDK 57" are true of the uploaded 2026-09 bundle and false of what the next build produces. Section 3 (line 201-203) says the opposite for the next bundle. The 16 KB check ("Record the result here when read") is framed against the old bundle, so the measurement that blocks every update from 2027-02-01 would be taken on the wrong artefact.
- Evidence: `apps/mobile/app.json:104` `"enableMinifyInReleaseBuilds": true`; `apps/mobile/package.json:23` `"expo": "~58.0.23"` and `:41` `"react-native": "0.88.1"`; document line 1222 "built by React Native 0.86 on Expo SDK 57".
- How to reproduce or confirm: read those lines.
- Impact: Confusion about which bundle the 16 KB and DEX checks apply to. Small.
- Confidence: confirmed.
- Suggested fix: State which bundle each sentence describes (uploaded versus next).
- Live step implied: none.

### F-DOC-16-005 Section 11 says the feature graphic and descriptions are still outstanding, contradicting its own asset table

- Severity: low
- Aspect: Documents (5.8 internal contradiction)
- Where: `docs/PLAY_STORE_SUBMISSION.md:993-994` against `:861-863` and `docs/GO_LIVE_READINESS.md` G4
- Effective: yes (pinned)
- Fixed since the pinned commit: yes. `docs/PLAY_STORE_SUBMISSION.md:995` in 50a2241 reads "Corrected 2026-11-24. This paragraph said the 1024 x 500 feature graphic ... still outstanding. The graphic exists".
- What is wrong: The asset table marks the feature graphic committed and CI-checked and the descriptions drafted; the paragraph that closes the section lists the graphic as outstanding.
- Evidence: line 861 `| Feature graphic 1024x500 | ✅ committed, CI-checked | assets/store/play-feature-graphic-1024x500.png |`; line 993 "**Still outstanding on the listing:** the 1024 × 500 feature graphic". File measured 1024 x 500, colour type 2.
- How to reproduce or confirm: read both lines; `ls assets/store`.
- Impact: Minor wasted work or a doubt about the asset.
- Confidence: confirmed.
- Suggested fix: Already made.
- Live step implied: none.

### F-DOC-16-006 Data Safety table and its correction disagree on the Sentry purpose, and the type count is off by one

- Severity: low
- Aspect: Documents (5.8 internal contradiction), store declarations
- Where: `docs/PLAY_STORE_SUBMISSION.md:488-489` against `:599` and `:605-609`
- Effective: yes
- Fixed since the pinned commit: no (lines 488-489 and 601, 607-611 in 50a2241).
- What is wrong: Section 6a says the Sentry rows' purpose was corrected to "Analytics" because "Diagnostics is a data type, not a purpose", but the authoritative table still says `Diagnostics` as the purpose for Crash logs and Diagnostics. Section 6a also says "eleven types are collected"; the table has twelve collected rows (name, phone, email, address, precise location, approximate location, purchase history, user IDs, other user-generated content, crash logs, diagnostics, device IDs).
- Evidence: line 488 `| Crash logs | Yes, **REQUIRED** | Sentry | Diagnostics | ...`; line 599 "eleven types are collected".
- How to reproduce or confirm: count the rows between lines 479 and 490.
- Impact: Someone copying the table into the Console repeats the mistake the document records having corrected.
- Confidence: confirmed for the purpose column; the count could be explained by Play grouping, which the document does not say.
- Suggested fix: Change the table's purpose to Analytics and state how eleven was counted.
- Live step implied: none.

### F-DOC-16-007 App-access answer says the whole app is behind a login wall; section 4 says the menu is browsable as a guest

- Severity: low
- Aspect: Documents (5.8 internal contradiction), store declarations
- Where: `docs/PLAY_STORE_SUBMISSION.md:763` against `:254-267` and `:601`
- Effective: yes (for a build that carries guest browsing)
- Fixed since the pinned commit: no (line 765 in 50a2241).
- What is wrong: App access is declared "All or some functionality is restricted: the whole app is behind the login wall". Section 4 and 6a say a guest opens the menu, picks a branch and fills a cart without an account. "Some functionality" would be accurate; "whole app" is not for the next build.
- Evidence: line 763 quoted; line 254 "Superseded from the next EAS build: the menu is browsable as a guest."
- How to reproduce or confirm: read both.
- Impact: Describes the app wrongly to Play review, though the credentials given still let a reviewer in.
- Confidence: confirmed.
- Suggested fix: Reword to "some functionality restricted: checkout, orders and profile".
- Live step implied: none.

### F-DOC-16-008 "Request some data deleted without deleting the account: Yes" cites an export function and "the account-deletion request path", neither of which deletes part of the data

- Severity: low
- Aspect: Documents (5.8), store declarations, Data (deletion)
- Where: `docs/PLAY_STORE_SUBMISSION.md:603`
- Effective: yes
- Fixed since the pinned commit: no (line 605 in 50a2241).
- What is wrong: The answer's evidence is `export_my_data()` (a read-only copy of the caller's data, per CLAUDE.md section 8) and the account-deletion path (which deletes the account). Neither lets a customer remove some data and keep the account. I found no partial-deletion path in the app source by name search (address delete, notification history), but my search was a keyword search and is not exhaustive.
- Evidence: line 603 quoted; CLAUDE.md section 8, `export_my_data` migration: "reads only the caller's own rows".
- How to reproduce or confirm: search the app for a delete action other than account deletion.
- Impact: A "Yes" Play declaration that may not be true. Play treats declaration accuracy as an enforcement matter.
- Confidence: suspected. Settled by the owner naming the screen that deletes part of the data.
- Suggested fix: Name the screen, or answer "No".
- Live step implied: owner edit of the Console answer if changed.

### F-DOC-16-009 The precise-location declaration draft says location is requested only on the pickup tab and the "Use my location" button; checkout also reads a fix

- Severity: low
- Aspect: Documents (5.8 claims about code), Data
- Where: `docs/PLAY_STORE_SUBMISSION.md:1198-1203` (draft text for Google), `:494-504`; code `apps/mobile/src/features/checkout/CheckoutScreen.tsx:289-299`
- Effective: yes
- Fixed since the pinned commit: no (line 1200 in 50a2241).
- What is wrong: The draft that is to be pasted into the Play declaration says "Location is requested only when the customer opens the pickup tab or taps that button". The delivery checkout reads the device position at `Accuracy.Balanced` whenever permission was already granted, without a prompt, to show an advisory mismatch warning. It is not a permission request, but it is a third read the sentence omits.
- Evidence: `CheckoutScreen.tsx:290` `const { granted } = await Location.getForegroundPermissionsAsync();` `:296` `Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced })`. The fix is used only locally (`deviceFix` feeds `mismatchWarning` at `:564`); I found no other consumer.
- How to reproduce or confirm: read the effect at those lines.
- Impact: A declaration slightly narrower than behaviour. The data stays on the phone.
- Confidence: confirmed for the read; the "stays on the phone" part rests on one search for `deviceFix`.
- Suggested fix: Add "or when a delivery checkout compares the pin with the device position, using an existing grant".
- Live step implied: owner edit before pasting.

### F-DOC-16-010 Line references into code have drifted

- Severity: info
- Aspect: Documents (5.8 references)
- Where: `docs/PLAY_STORE_SUBMISSION.md:479-482` (`lazywait-sync/index.ts:323`, `:333`, `:339`), `:521-528` (`observability/index.ts:106,116`, `sanitize.ts:228-233`)
- Effective: yes
- Fixed since the pinned commit: partly. The lazywait references now read `:409`, `:420`, `:426` in 50a2241 and match; the observability and sanitize references are unchanged.
- What is wrong: In the pinned tree `'Guest'` is at `lazywait-sync/index.ts:338`, `customer_phone` at `:349`, `address_snapshot` at `:355`; `beforeSend` is at `observability/index.ts:119` (cited 116); the user reduction sits at `sanitize.ts:233-236` (cited 228-233). All other cited lines checked are exact: `LocationPickerMap.tsx:226`, `profileService.ts:10`, `observability/index.ts:94`, `webCore.ts:125,145`, `phone.test.ts:52`, `_shared/whatsapp.ts:49`, `mappers.ts:105-124`.
- Evidence: `grep -n "'Guest'" supabase/functions/lazywait-sync/index.ts` prints line 338 in the pinned tree.
- How to reproduce or confirm: same grep.
- Impact: A reader is sent to unrelated code. Negligible.
- Confidence: confirmed.
- Suggested fix: Cite symbols rather than line numbers where the file churns.
- Live step implied: none.

### F-DOC-16-011 Index points to a 2026-08-12 migration snapshot as "latest live reconciliation"

- Severity: low
- Aspect: Documents (5.8 stale), navigation
- Where: `docs/README.md:39`, `:119`
- Effective: yes
- Fixed since the pinned commit: no (byte-identical file in 50a2241).
- What is wrong: Line 39 labels `MIGRATION_RECONCILIATION_20260812.md` "latest live reconciliation" and line 119 "Latest dated read-only production migration snapshot". That document records 79 repository files and 85 live rows (its own table, lines 12-18). CLAUDE.md section 8 records 144 files and 148 rows read on 2026-11-11 and later ledger rows. The 12 August note is three months and about 65 files behind the position CLAUDE.md treats as current.
- Evidence: `docs/MIGRATION_RECONCILIATION_20260812.md:12-18`: "Repository migration files | 79", "Live ... rows | 85".
- How to reproduce or confirm: read the three places.
- Impact: Someone starting a migration task from the index lands on a stale count. CLAUDE.md section 14 forbids carrying dated counts as current.
- Confidence: confirmed.
- Suggested fix: Point to `MIGRATIONS.md` section ledger and CLAUDE.md section 8, and label the August note historical in both rows.
- Live step implied: none.

### F-DOC-16-012 Index omits several documents and understates what `docs:check` runs

- Severity: low
- Aspect: Documents (5.8 navigation)
- Where: `docs/README.md:21`, `:82`; absent links
- Effective: yes
- Fixed since the pinned commit: no.
- What is wrong: (a) The push row (line 82) lists only `OWNER_ACTIONS.md` section 10 and `CLAUDE.md` section 7, which CLAUDE.md says do not govern the staff web-push channel; `docs/ADMIN_PUSH_NOTIFICATIONS.md` is never linked. (b) `docs/RECORD_OF_PROCESSING.md` (the PDPL record cited by this package's Play document) is not linked. (c) Also unlinked: `MIGRATION_APPLICATION_20260822.md`, `integrations/Lazywait_Create_Order_Latency_20260827.md`, `.scheduler-deployment-checklist.md`, `legal/PRIVACY_POLICY_*_CORRECTION.md`. (d) Line 21 describes `docs:check` as "drift + ownership + recorded-hash freshness"; `package.json` `docs:check` also runs `scripts/check-test-phone-numbers.mjs`.
- Evidence: a script comparing every link target in `docs/README.md` with the files under `docs/` lists these as unlinked; `package.json:28` `"docs:check": "node scripts/docs-generate.mjs --check && node scripts/docs-check-ownership.mjs && node scripts/check-recorded-hashes.mjs && node scripts/check-test-phone-numbers.mjs"`.
- How to reproduce or confirm: list `docs/` and search the README for each name.
- Impact: An operator handling a staff push problem or a data-subject request is not pointed to the owning document. Low; the documents are reachable through other documents.
- Confidence: confirmed.
- Suggested fix: Add the missing rows; add the phone-number check to line 21.
- Live step implied: none.
