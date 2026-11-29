# DMG-01 slice 6 findings: `docs/MIGRATIONS.md` lines 3914-5564

Package DMG-01, slice 6 of 9. Lines read, every line in full: 3914-4333,
4334-4753, 4754-5173, 5174-5564. Other lines were opened only to resolve
cross-references (2256-2300 and 2332-2402 for section 8 and section 9, 5564-5589
for the end of section 39, 5800-5900 for section 43, ledger rows 24, 57-72 and
75), and are not audited here.

The slice runs from the middle of section 26 (order-flow alert condition) to the
middle of section 39 (in-flight state-machine correction): sections 27 to 38 in
full. It is narrative records of applied migrations, one section per
application.

Current tree: `auditcur3` at 50a2241. A line-by-line diff of pinned lines
3914-5564 against current lines 3987-5637 is empty: the slice is byte-identical
today, shifted by 73 lines. Every finding below is therefore still present
today, and "current line" is "pinned line + 73".

## What was checked and held

- Migration fingerprints. md5 of each repository file with its trailing newline
  stripped equals the quoted value for all 13 branch-operations files in section
  28, and for the order-note, retention and order-item-notes files in section 31
  (`90ac03009e71`, `9e225cf82479`, `d5a7c98d6564`). The watchdog file's sha256
  prefix quoted in section 38 (`0298a4d9294f`) and the erasure file's in section
  36 (`ab22ecc4807c`) match. Two of the three section 36 prefixes do not: see
  F-DMG-01-S6-002.
- Line counts: order-note file 182, retention file 204, order-item-notes file
  833, delivery-zone file 336, the two variant files 572 + 798 = 1370
  ("about 1 370 lines"), function start lines 151 / 208 / 272 in the variants
  file.
- Section 28: `ALTER TYPE ... ADD VALUE` appears twice in the roles file; the
  sweeper file schedules the cron job; the change-events file adds
  `ops_change_events` to `supabase_realtime`; the 8th revision of
  `place_order` is 305 lines and the 9th-predecessor diff is exactly 18 added
  and 0 removed lines (323 lines), as stated; seven earlier files define
  `place_order`, so the modifier-availability file is the 8th revision and the
  item-notes file the 9th.
- Section 29: the seven comment lines and their positions (74, 97-99, 143, 147,
  154), the header block of 25 lines, 32 absent lines in 7 hunks, and the 0.95
  similarity (2 x 304 / 640) all reproduce from the repository file.
- Section 30: the prune sits in the outer block of the retention file; the
  index, column and 14-day constant exist; the lazywait precedent prune is at
  `20260720…lazywait_sync_scheduler.sql:159-160`; the arithmetic (1,440 rows a
  day, about 526,000 and 130 MB a year, 20,160 = 14 x 1,440) is right; case 5b
  exists in the retention suite.
- Section 31: 182 to 86 and 833 to 721 lines is about 200 stripped lines (208).
- Sections 33 and 34: both refusal blocks exist at lines 229 and 533 of the
  variants file, and "eight-line" and "five executable lines" are both right
  (eight lines from `elsif` to `raise`, three of them comments); both fallback files carry 24 raw and 23 executable `raise
  exception` lines in `place_order`; row 61-63 live versions give the "about two
  hours" and "22 hours" intervals; the commit that added the client's
  `variant_id` (`b36e7d8`) also contains the server migration and its suite, as
  claimed.
- Section 35 and 36: `comp_members_test.sql` has 27 cases (1 to 22 plus 7b, 9b,
  11b, 11c, 12b), the phone-search suite 6; cases 21 and 22 are the two the
  text names; the comp-by-phone file defines exactly seven functions ("the seven
  function definitions"), and the erasure file references `target_phone`, which
  the earlier file adds, so the stated order dependency is real.
- Section 38: the old and new watchdog bodies are both 438 lines and differ in
  exactly the two lines described (`and o.order_type = 'pickup'` removed from R1
  and R7). Commit `c4b46c1` is PR 275 and `47f18f2` is PR 272, as stated.
- Section 39: `f7515e5` (PR 205, 2026-08-13) contains both the
  manual-only-resend migration and the TypeScript change, and 13 to 28 August is
  15 days. The state function in the new migration keeps `p_next_attempt_at`,
  tests `syncing` before the marker, and returns `sending_to_branch` and
  `branch_failed_retry_available` as the table says. The workflow path regex
  `supabase/(migrations|tests)` exists at `.github/workflows/sql-suites.yml:104`.
- Section 26: derive and render_event start at the quoted lines (881 and 1413);
  the order-flow card's `where c > 0` filter and the unreachable `baseline < 1`
  arm are as described; the alert-condition suite's `FAIL(n)` numbers match the
  mutation table.

## Not verifiable here

Every "verified live" figure (history counts, row counts, advisor counts, cron
run ids and timings, live body hashes and character counts, order and ledger
counts, ACLs) needs Phase 7. The recorded function-body hashes in sections 32,
34, 35 and 39 could not be checked offline either: they describe live `prosrc`.
The "ticket printed without an address" statements in section 37 are
observations of a physical ticket. The suite pass counts (41/44, 50/52, 55/57,
56/58) describe runs that cannot be repeated against this slice without the full
chain. No finding rests on any of these.

## Findings

### F-DMG-01-S6-001 Section 35 says the app build is "safe to ship now" because the two new columns exist; they existed but `authenticated` could not read them, and the build failed every order read for weeks

- Severity: medium
- Aspect: Documentation truth (X17), access (column-level grants)
- Where: `docs/MIGRATIONS.md:5261-5265` (current 5334-5338); contradicted by section 43, `docs/MIGRATIONS.md:5800-5900`
- Effective: yes
- What is wrong: the section says of the customer app's order select: "Those columns exist as of row 65, so the build is safe to ship _now_; shipping it _before_ row 65 would have made order history fail entirely". Existence of a column is not readable-ness. `authenticated` holds an allowlist of column-level SELECT grants on `orders`, and the comp migration granted neither new column, so PostgREST refused the whole select with a permission error once a build carrying it ran. Section 43 records exactly that, measured: "`authenticated` could select neither comp column", every My Orders list and receipt failed, "for three weeks", and the fix was a later migration (row 96, 2026-09-16). Section 35 carries no pointer to it and states the safety claim as a present fact about a pending owner action.
- Evidence: `docs/MIGRATIONS.md:5261-5265`:

  ```
  1. **the app build** — `CUSTOMER_ORDER_SELECT` now names `is_comped` and
     `comp_discount_amount`. Those columns exist as of row 65, so the build is
     safe to ship *now*; shipping it *before* row 65 would have made order history
     fail entirely, because PostgREST rejects the whole select when one column is
     missing;
  ```

  `docs/MIGRATIONS.md:5879-5880` (section 43): "`20260826…comp_order_totals.sql` added `orders.is_comped` and `orders.comp_discount_amount` and granted neither." In the repository the only `grant select` in `supabase/migrations/20260826…_comp_order_totals.sql` is absent (grep for `grant select` returns nothing), while `20260824…_product_variants.sql:141` does grant its three `order_items` columns.

- How to reproduce or confirm: `grep -n "grant select" supabase/migrations/20260826…_comp_order_totals.sql` (no output; `grep -n "grant select" supabase/migrations/20260824…_product_variants.sql` prints lines 101 and 141 as a known positive), then read section 43.
- Impact: a reader or agent following section 35 on its own would conclude a client that names a new `orders` column is safe once the column exists, which is the mistake that caused a live customer outage. Section 43 states the correct lesson, but a reader of 35 does not reach it.
- Confidence: confirmed (both statements are in the same file and the grant is absent from the migration).
- Suggested fix: annotate section 35's item 1 as superseded, pointing at section 43, and state "exists and is granted to `authenticated`" as the test.
- Live step implied: none.
- Fixed since the pinned commit: no. Identical text at current `docs/MIGRATIONS.md:5334-5338`.

### F-DMG-01-S6-002 Section 36 quotes sha256 prefixes for two files that have since been edited; only one of the three still matches

- Severity: low
- Aspect: Documentation truth (X17), migration records
- Where: `docs/MIGRATIONS.md:5294-5296` (current 5367-5369); files `supabase/migrations/20260827…_admin_search_phone_normalization.sql`, `supabase/migrations/20260827…_comp_members_by_phone.sql`
- Effective: yes
- What is wrong: "each file was hashed against its merged copy — `18958be51618e252`, `59a534d72224990d`, `ab22ecc4807cb6ad` — before being sent". Today the sha256 prefixes of the three files are `3c20c8182964`, `c3e17be5afe4` and `ab22ecc4807c`. Only the third equals the quoted value. Commit `e43dfe8` (PR 370, "Remove a live customer phone number from this public repository") edited the first two applied files, replacing a real number in a comment, and its message says "no recorded hash moves". The recorded values were not updated.
- Evidence: `sha256sum` of the two files gives the values above; none of sha256, sha1, md5 or sha512 of the file, with or without the trailing newline, contains the quoted `18958be5…` or `59a534d7…` (tested, the third value is found as the sha256 prefix, so the test method works). `git show e43dfe8` shows the diff to `20260827…_admin_search_phone_normalization.sql` at line 7 (a comment).
- How to reproduce or confirm: compute `sha256sum supabase/migrations/20260827…_*.sql supabase/migrations/20260827…_*.sql` and compare with line 5296.
- Impact: low. The edit was to a comment in an already-applied file, so live state is unaffected, and the quoted values were the apply-time hashes. The cost is the one `CLAUDE.md` section 8 describes: a recorded fingerprint that matches no file looks the same as a tampered file. `docs:check`'s "recorded sha256 matches no file" test does not catch it because these are 16-character prefixes.
- Confidence: confirmed.
- Suggested fix: add a sentence saying the first two fingerprints describe the files as applied, before the 2026-09-14 comment edit, or record both values.
- Live step implied: none.
- Fixed since the pinned commit: no. The files and the line are unchanged at current `docs/MIGRATIONS.md:5369`.

### F-DMG-01-S6-003 Section 33 cites "section 8" for the lazywait-sync deploy-order warning; in this document section 8 is "Approved strategy" and has no such warning

- Severity: low
- Aspect: Documentation truth (X17), broken cross-reference
- Where: `docs/MIGRATIONS.md:4847-4849` (current 4920-4922); target `docs/MIGRATIONS.md:2256-2270`
- Effective: yes
- What is wrong: "**§8 warns about exactly this trap in the other direction** — redeploying `lazywait-sync` before `…120000` was applied." The warning exists in `CLAUDE.md` section 8 ("The deploy-order trap is closed", `CLAUDE.md:300`), not in `docs/MIGRATIONS.md` section 8, which lists Strategies A to E. Every other bare section reference in this file (for example "section 9" and "section 15" in the same slice) means this document's own sections, so the reader is sent to the wrong place.
- Evidence: `docs/MIGRATIONS.md:2256`: `## 8. Approved strategy`; `grep -n "before \`…120000\`" docs/MIGRATIONS.md` finds only line 4848 (and `CLAUDE.md:300` carries the real text; the same search on a known positive, `CLAUDE.md`, finds it).
- How to reproduce or confirm: read lines 2256-2270 of `docs/MIGRATIONS.md`.
- Impact: low; a reader looking for the stated trap does not find it.
- Confidence: confirmed.
- Suggested fix: write "`CLAUDE.md` section 8".
- Live step implied: none.
- Fixed since the pinned commit: no (current 4920).

### F-DMG-01-S6-004 Section 29 gives the applied text as 304 lines and, a few paragraphs later, as 283 lines

- Severity: low
- Aspect: Documentation truth (X17), internal contradiction
- Where: `docs/MIGRATIONS.md:4391-4393` and `:4443-4444` (current 4464-4466 and 4516-4517)
- Effective: yes
- What is wrong: the section defines the two artifacts precisely ("the single statement stored on live version `20260709…`, ... **304 lines**") and says it exists so the investigation is reproducible. The "Current state" paragraph then says the historical row "still holds the 283-line text that actually ran in July 2026". The two figures are for the same row. 336 file lines minus the 32 absent lines is 304, which is the consistent value, so 283 is the odd one.
- Evidence: `docs/MIGRATIONS.md:4393`: "§28 — **304 lines**."; `:4443-4444`: "the historical row `20260709…` still holds the 283-line text that actually ran in July 2026". `wc -l supabase/migrations/20260710…_place_order_delivery_zone.sql` is 336, and the table at 4404-4411 sums to 32 (25 + 1 + 3 + 3) lines.
- How to reproduce or confirm: the arithmetic above; the live row itself is Phase 7.
- Impact: low; the section's own purpose is reproducibility and its closing count disagrees with its opening one. The live row was not read here, so which figure is right of the live text is unknown; the file arithmetic supports 304.
- Confidence: confirmed that the two figures disagree; likely that 283 is the error.
- Suggested fix: use one figure, with its scope.
- Live step implied: none.
- Fixed since the pinned commit: no (current 4466 and 4517).

### F-DMG-01-S6-005 Section 31 says the item-notes migration calls `order_note_normalized` seven times; it calls it five times (six mentions)

- Severity: low
- Aspect: Documentation truth (X17)
- Where: `docs/MIGRATIONS.md:4545-4546` (current 4618-4619)
- Effective: yes
- What is wrong: "#3 calls `order_note_normalized` seven times, so it depends on #2." The file has six occurrences of the name, one of them in a comment, so five executable calls. The dependency conclusion is right; the count is not.
- Evidence: `grep -n "order_note_normalized" supabase/migrations/20260821…_order_item_notes.sql` prints lines 89 (comment), 102, 119, 407, 597 and 714: six lines, five executable. The search was validated on the order-note file, which defines the function.
- How to reproduce or confirm: the grep above.
- Impact: low; the same record warns elsewhere (section 29) that an unqualified count is what makes records irreproducible.
- Confidence: confirmed.
- Suggested fix: "five calls" or drop the count.
- Live step implied: none.
- Fixed since the pinned commit: no (current 4618).

### F-DMG-01-S6-006 Section 36 says the comp-by-phone migration adds "four admin RPCs"; it defines three

- Severity: low
- Aspect: Documentation truth (X17)
- Where: `docs/MIGRATIONS.md:5302` (current 5375)
- Effective: yes
- What is wrong: the table cell for `…comp_members_by_phone.sql` lists "**three** ownership-proving hooks (...), four admin RPCs". The file's admin functions are `admin_set_comp_member`, `admin_list_comp_members` and `admin_list_comp_member_audit` (lines 279, 421, 456). The hooks count of three is right (`handle_new_user`, `handle_auth_user_phone_confirmed`, `mark_phone_verified`), and with `claim_comp_membership` the file defines seven functions, which matches the "seven function definitions" re-sent at `:5347`. Four admin RPCs would make eight.
- Evidence: `grep -o "public\.admin_[a-z_]*" supabase/migrations/20260827…_comp_members_by_phone.sql | sort | uniq -c` returns exactly the three names above.
- How to reproduce or confirm: the command above.
- Impact: low; the figure sits next to a count the reader is expected to trust.
- Confidence: confirmed.
- Suggested fix: "three admin RPCs".
- Live step implied: none.
- Fixed since the pinned commit: no (current 5375).

### F-DMG-01-S6-007 Section 28 says migrations 8, 12 and 13 re-emit functions "without re-granting anything"; each issues revoke and grant statements

- Severity: low
- Aspect: Documentation truth (X17), grants
- Where: `docs/MIGRATIONS.md:4286-4287` (current 4359-4360); files `supabase/migrations/20260820…_sweeper_delivery_resume.sql:119-120`, `20260820…_sweeper_operations_health.sql:990-992`, `20260820…_branch_availability_health_card.sql:1183-1185, 1559-1561, 1653-1655`
- Effective: yes
- What is wrong: "`#8`, `#12` and `#13` deliberately re-emit function bodies **without** re-scheduling the cron job or re-granting anything." None of the three schedules a cron job (the only `cron.schedule` text in #8 is a comment). But each ends its function with `revoke all ... from public, anon, authenticated` and `grant execute ... to service_role`; #13 does so for three functions. They restate the existing ACL rather than widening it, which is not what "without re-granting anything" says.
- Evidence: the five grant/revoke locations above (grep for `grant ` and `revoke ` in the three files). `20260820…...sql:39` says "No table, column, constraint, policy, grant or cron job is touched", which is true of what changes, and is the more accurate form.
- How to reproduce or confirm: `grep -n "revoke \|grant " supabase/migrations/20260820…_sweeper_delivery_resume.sql supabase/migrations/20260820…_sweeper_operations_health.sql supabase/migrations/20260820…_branch_availability_health_card.sql`.
- Impact: low. The shared claim is used to say these files cannot change access; an auditor reading the sentence literally would expect no grant statement and find several.
- Confidence: confirmed.
- Suggested fix: "without changing any grant" or "re-asserting the same ACL".
- Live step implied: none.
- Fixed since the pinned commit: no (current 4359).

### F-DMG-01-S6-008 Section 28 still says the item-notes migration is "not applied to Production" and that "three actions remain" in OWNER_ACTIONS section 16; both were overtaken

- Severity: low
- Aspect: Documentation truth (X17), stale text presented as current
- Where: `docs/MIGRATIONS.md:4336-4340` and `:4349-4351` (current 4409-4413 and 4422-4424); `docs/OWNER_ACTIONS.md:765-768`; `docs/MIGRATIONS.md:4533-4545` (section 31)
- Effective: yes
- What is wrong: (a) "`20260821…_order_item_notes.sql` (#231, merged after this application and **not** applied to Production) is the 9th revision of `place_order`." Section 31 of the same file records it applied on 2026-08-22 (ledger row 58). (b) "see OWNER_ACTIONS.md section 16 for the three actions that remain". That section's heading reads "Branch operations — four actions taken, two still gated". Neither paragraph says it is a point-in-time statement. Both are inside a section headed "APPLIED", so a reader takes them as current.
- Evidence: `docs/MIGRATIONS.md:4336-4337`; `docs/MIGRATIONS.md:4541-4543` (section 31 rows 2 and 3); `docs/OWNER_ACTIONS.md:765`: `## 16. Branch operations — four actions taken, two still gated`.
- How to reproduce or confirm: read the three locations.
- Impact: low; the guidance in the same paragraph ("confirm the same before applying any future `place_order` revision") is still right, but its premise (that item-notes is pending) is not.
- Confidence: confirmed.
- Suggested fix: add "(superseded: applied 2026-08-22, section 31)" and "two".
- Live step implied: none.
- Fixed since the pinned commit: no (current 4409 and 4424; OWNER_ACTIONS heading unchanged at `docs/OWNER_ACTIONS.md:765`).

### F-DMG-01-S6-009 Section 26 points to a "Production reality check" heading in `PROJECT_STATUS.md` that does not exist

- Severity: low
- Aspect: Documentation truth (X17), broken cross-reference
- Where: `docs/MIGRATIONS.md:4115-4116` (current 4188-4189)
- Effective: yes
- What is wrong: "the order lifecycle has never completed once in production. See `PROJECT_STATUS.md` → 'Production reality check'." The repository's `PROJECT_STATUS.md` (at the root, not under `docs/`) has twelve numbered sections and none is, or contains, "reality check". The phrase occurs only in this paragraph.
- Evidence: `grep -rIl "Production reality check" --include=*.md .` over the pinned and the current tree returns only `docs/MIGRATIONS.md`; `grep -n -i "reality" PROJECT_STATUS.md` returns nothing, and the same tool finds the `## 5. Deliberately inactive/frozen areas` heading in that file, so the search works.
- How to reproduce or confirm: the two greps above.
- Impact: low. The correction it supports (the empty-flow reading was wrong; the true finding is that the lifecycle had not completed) cannot be followed to its source.
- Confidence: confirmed.
- Suggested fix: remove the reference or cite the section that now holds the figures.
- Live step implied: none.
- Fixed since the pinned commit: no (current 4188).

### F-DMG-01-S6-010 Section 27's rollback paragraph names the "last definition" of `place_order` and `insert_order_from_snapshot`; a later migration redefines both

- Severity: low
- Aspect: Documentation truth (X17), claim true at the pinned commit, stale in the current tree
- Where: `docs/MIGRATIONS.md:4203-4206` (current 4276-4277); `supabase/migrations/20261019…_loyalty_points_reservation.sql:212` and the `insert_order_from_snapshot` definition in the same file
- Effective: no at the pinned commit (the statement is accurate there); yes in the current tree, where it is wrong
- What is wrong: "`place_order` and `compute_order_snapshot` (last defined in `20260924…`), `insert_order_from_snapshot` (last defined in `20260921…`)". At the pinned commit that is right. In the current tree `20261019…_loyalty_points_reservation.sql` redefines `place_order` (line 212) and `insert_order_from_snapshot`, and still calls `order_note_normalized` (lines 536 and 1010). The conclusion of the paragraph (five functions depend on it, do not run the footer) still holds; the "last defined in" pointers send a reader to superseded files, which is the mistake section 28 warns against.
- Evidence: pinned: `grep -ln "create or replace function public.place_order" supabase/migrations/*.sql | tail -1` is `20260924…`; current: the same command is `20261019…`. `grep -n "order_note_normalized" supabase/migrations/20261019…_loyalty_points_reservation.sql` prints lines 536 and 1010.
- How to reproduce or confirm: run the two commands in each tree.
- Impact: low; the rollback is already marked unsafe, so the stale pointer cannot cause the harmful action, only mislead the check the paragraph asks the reader to redo.
- Confidence: confirmed.
- Suggested fix: replace "last defined in" with a command to find it, as section 28's closing rule already recommends.
- Live step implied: none.
- Fixed since the pinned commit: no; it has become wrong since (new migration after the pinned commit).

### F-DMG-01-S6-011 Section 34's closing "Verification status" subsection describes the work as unrun and unapplied, after the subsection that records it applied and verified

- Severity: low
- Aspect: Documentation truth (X17), tense and ordering
- Where: `docs/MIGRATIONS.md:5148-5163` (current 5221-5236) against `:5090-5146`
- Effective: yes
- What is wrong: the section's header says the narrative is kept in the tense of the problem and the state is "fixed and live", and the subsection at 5090 records both applies with hashes. The last subsection then says the SQL suites "could not be run in the authoring container" and "Nothing was applied to Production to validate it either". Taken literally the last paragraph contradicts the one before it. It is a pre-apply paragraph left at the end of an updated section without a marker; the correct reading is "the author could not run the suites; CI did, and the owner-approved apply followed".
- Evidence: `docs/MIGRATIONS.md:5159-5163`: "They could not be run in the authoring container: it has `psql` but no PostgreSQL server reachable ... Nothing was applied to Production to validate it either".
- How to reproduce or confirm: read 5090-5163.
- Impact: low.
- Confidence: confirmed.
- Suggested fix: mark the subsection "as written before the apply" or move it above the applied subsection.
- Live step implied: none.
- Fixed since the pinned commit: no (current 5221).

### F-DMG-01-S6-012 Section 26's premise "no opening-hours data of any kind" was overtaken by `branch_working_hours` two weeks later

- Severity: low
- Aspect: Documentation truth (X17), claim about code that changed
- Where: `docs/MIGRATIONS.md:4117-4123` (current 4190-4196); `supabase/migrations/20260820…_branch_delivery_control.sql` (creates `branch_working_hours`); `docs/MIGRATIONS.md:4321` (section 28)
- Effective: yes
- What is wrong: a callout dated 2026-08-07 says `public.branches` has no opening-hours data "of any kind. So the card cannot know trading hours". Section 28 of the same file, 2026-08-21, records `branch_working_hours` (public trading hours, `anon:SELECT`). The card's `open_branches` still counts `is_active` (current `20261016…_refund_retry_backoff.sql:1853`: `select count(*) filter (where is_active)`), so the card's behaviour in the paragraph is still described correctly; what is stale is "cannot know". No marker ties the two sections together.
- Evidence: `supabase/migrations/20260820…_branch_delivery_control.sql` contains `create table ... branch_working_hours`; `docs/MIGRATIONS.md:4321`.
- How to reproduce or confirm: `grep -ln "create table.*branch_working_hours" supabase/migrations/*.sql`.
- Impact: low; it understates what the card could do, and the document is where a later reader would look for why it does not.
- Confidence: confirmed.
- Suggested fix: add "(since 2026-08-20 a separate `branch_working_hours` table exists; the card does not read it)".
- Live step implied: none.
- Fixed since the pinned commit: no (current 4190).

### F-DMG-01-S6-013 Section 32 prints a real administrator's full profile id in a public repository, next to an account of acting under that identity without that person's session

- Severity: low
- Aspect: Data (personal data in documents), change control
- Where: `docs/MIGRATIONS.md:4789-4801` (id at 4794-4795; current 4862-4868)
- Effective: yes
- What is wrong: the paragraph says the catalog import was run after setting `request.jwt.claims` "to a **real admin who holds a verified TOTP factor** (`b05de808-0666-4d2f-9184-6d3baa07174d`) with `aal: aal2`", and that this "bypassed the AAL2 requirement added on 2026-08-23, on the owner's explicit instruction". The full id of a real account is in a repository the project's own history describes as public (`e43dfe8`). The plan's rule is to shorten ids to eight characters. The same paragraph records a session-claim substitution used to pass `is_admin()` for a data-writing function: the 16 branches and the catalog changes it made were written under that administrator's identity.
- Evidence: `docs/MIGRATIONS.md:4794-4795`. `grep -rn "b05de808" docs` finds the id only in this paragraph (pinned and current).
- How to reproduce or confirm: the grep.
- Impact: low. A profile id is not credentials and the paragraph is honest; the exposure is the identifier of a real staff account, and the open question is whether any audit row attributes the import to that administrator rather than to the session that ran it (Phase 7 or the importer's own logging; not checked here).
- Confidence: confirmed that the id is present; unknown whether any audit trail misattributes the action.
- Suggested fix: shorten the id to eight characters.
- Live step implied: none for the text. A history rewrite to remove the id is an owner decision under `CLAUDE.md` section 5, as `e43dfe8` itself says for the earlier number.
- Fixed since the pinned commit: no (current 4868).

### F-DMG-01-S6-014 Section 39 explains the in-flight defect by a 5-second `SYNC_TIMEOUT_MS` and never says the cut was reverted; the code is at 11 seconds

- Severity: info
- Aspect: Documentation truth (X17), omission
- Where: `docs/MIGRATIONS.md:5525-5527` (current 5598-5600); `supabase/functions/order-intake/index.ts:133`
- Effective: yes
- What is wrong: "It only became reachable when `order-intake`'s `SYNC_TIMEOUT_MS` was cut from 11 s to 5 s, making checkout return mid-send; at 11 s a 7.30 s order had already reached `synced`." As history this is right. But the constant's own header (`order-intake/index.ts:105-123`) says "The cut was reverted anyway, because it was shipped WITHOUT its client half", the value is `11_000` at the pinned commit and today, and "RE-CUT THIS TO 5 s once a build carrying both client changes is out". Section 39 does not mention the revert, so it reads as if production is at 5 s and the failure is live; the only remaining fix it describes is the SQL one.
- Evidence: `supabase/functions/order-intake/index.ts:133`: `const SYNC_TIMEOUT_MS = 11_000;`; `grep -n "SYNC_TIMEOUT_MS" docs/MIGRATIONS.md` finds one line.
- How to reproduce or confirm: read the two locations.
- Impact: none beyond a reader's picture of current behaviour.
- Confidence: confirmed.
- Suggested fix: one sentence stating the cut was reverted and the value is 11 s until the client builds ship.
- Live step implied: none.
- Fixed since the pinned commit: no.
