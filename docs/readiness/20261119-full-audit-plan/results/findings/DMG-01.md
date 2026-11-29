# DMG-01 findings: docs/MIGRATIONS.md (10197 lines, blob b9fa7661fbd0)

Package DMG-01, consolidated from nine slice records (`results/partial/DMG-01/slice1..9`). The nine slice ranges are exactly 1-1448, 1449-1735, 1736-1755, 1756-2316, 2317-3913, 3914-5564, 5565-7204, 7205-8775 and 8776-10197, with no gap and no overlap.

Pinned commit: `fe53628`. Current default-branch tip checked by each slice: `50a2241` (working copy `auditcur3`). Every finding carries "Effective", "Fixed since the pinned commit" and "Still present today". The slices recorded no critical or high finding, and the consolidation found none. No code units apply to this document, so there is no `results/units/DMG-01.tsv`.

Slice findings: 72. Duplicates removed: the same "39 of 162 files have no ledger row" finding came from two slices (merged into F-DMG-01-005), and the same "rows 122 and 123 / sections 69 and 70 say NOT APPLIED" defect came from three slices (merged into F-DMG-01-002). One cross-slice finding was added (F-DMG-01-003) and one slice finding extended after re-reading both places (F-DMG-01-026, the "not recoverable" claim, which is also false for row 79). Two of the slice findings were adjusted for pinned versus current counts (F-DMG-01-009). Final count: 70 findings (medium 12, low 51, info 7).

Notes: a 14-digit migration version or a long hash that a slice quoted is shortened here to its first 8 digits or 12 characters (PLAN 2.2). One real account identifier a slice quoted is shortened to 8 characters (F-DMG-01-052).

### F-DMG-01-001 The verified-phone rule and the open/hourly order limits do not apply to online (card) orders, and the section records this as "on purpose" with no go-live gate

- Severity: medium
- Aspect: Documentation truth (X17), order lifecycle, access control
- Where: `docs/MIGRATIONS.md:8019-8021, 8080-8094` (section 57); mechanism in `supabase/migrations/20261005…_server_input_bounds.sql:423` (`place_customer_order`) against `supabase/migrations/20260826…_checkout_zero_total_idempotency.sql:44` (`begin_checkout_session`, the online entry); current tree `supabase/migrations/20261024…_cash_order_input_match_expired_session_lookup.sql:237-457`
- Effective: yes
- What is wrong: the section says the migration "changes live ordering behaviour": a customer with no verified phone, or over the limits, "is refused from the moment it is applied". That is true only of the cash wrapper. Line 8092-8094 admits "The phone rule and the order limits do not cover online orders either. Online payment is off, so none of this is reachable today." Since `20261012…` the cash wrapper refuses online orders and card payment goes only through `begin_checkout_session`, which has neither check. Nothing in this section, `docs/OWNER_ACTIONS.md` §48, `docs/PAYMENTS.md` or `docs/GO_LIVE_READINESS.md` makes closing the gap a condition of turning online payment on. The only "before online payment is enabled" requirement the section states (line 8090-8092) is the line cap, and that one was done later in section 55. The two controls the owner chose (50 / 5 / 10 and a verified phone) therefore disappear on exactly the path that is about to go live.
- Evidence: lines 8092-8094: "The phone rule and the order limits do not cover online orders either. Online payment is off, so none of this is reachable today." Positive control, the cash wrapper has both: `20261012…_cancelled_orders_guard.sql:405` (`select p.phone_verified into v_verified`) and `:415` (`select s.order_limit_open, s.order_limit_per_hour`). Search on the online entry: `awk 'NR>=44' 20260826…_checkout_zero_total_idempotency.sql | grep -n -i "phone_verified\|order_limit"` prints nothing; in the current tree `begin_checkout_session` spans `20261024…:237-457` and `sed -n 237,457p … | grep -n -i "phone\|order_limit\|advisory"` prints nothing, while the same search over `place_customer_order` (`:469-657`) finds `phone_verified` at `:563`. `supabase/functions/payment-initiate` does not mention `phone_verified` either.
- How to reproduce or confirm: run the greps above on the two migration files in the pinned or the current tree. On the local chain, call `begin_checkout_session` as an email-only customer (a profile with `phone_verified = false`) with online payment enabled in a scratch database and compare with `place_customer_order` for the same profile, which refuses.
- Impact: once online payment is enabled (the owner's stated next step), an account with no verified phone can place card orders, and one customer can hold more than five open orders or place more than ten in an hour; only the quantity cap (section 55) and payment itself bound the abuse. The cost of one unverified order is a kitchen ticket for a person the shop cannot call; the order-flood exposure is the one S07#1 was raised for.
- Confidence: confirmed for the code gap (both bodies read, with a positive control); likely for the impact, because whether a payment-gated order flood is a real harm is a product judgement. Would settle it: the owner's decision on whether the rule is meant to cover card orders.
- Suggested fix: direction only. State the decision in the section and in `docs/OWNER_ACTIONS.md` §48 (covered or deliberately not), and if covered, apply the same checks in `begin_checkout_session` before online payment is enabled; add the item to the go-live list.
- Live step implied: a migration apply if the checks are added; none for the documentation change.
- Fixed since the pinned commit: no. Current `begin_checkout_session` (`20261024…:237-457`) still has neither check; the document text is unchanged at current `:8153-8167`.
- Still present today: yes
- Slice finding: S8-001

### F-DMG-01-002 Ledger rows 122 and 123 and sections 69 and 70 say NOT APPLIED for two migrations that were already applied before the pinned commit, and a banner records the contradiction without resolving it

- Severity: medium
- Aspect: Documentation truth (X17), change control (X18), migration ledger; live-state claim for Phase 7
- Where: `docs/MIGRATIONS.md:1778` (row 122) and `:1779` (row 123); `:1786` ("row 122 does not, because it is written and not applied (class E)"); section headings `:9898` (section 69) and `:10049` (section 70) with bodies `:9900-9903` and `:10051-10058`; the 2026-11-19 banner `:61-71`
- Effective: yes at the pinned commit; no in the current tree for the rows and headings; yes for the banner sentence, which is now false
- What is wrong: The ledger rows and the headings of sections 69 and 70 state that `20261017…_advisor_fixes` and `20261018…_refund_cancelled_paid_orders` are unapplied (class E, "apply on explicit owner approval"). The current tree records live versions for both (`20261118…`, 2026-11-18 12:01 UTC, and `20261119…`, 2026-11-19 05:17 UTC) and says they were "found applied by a live read on 2026-11-22" and that the apply "was not recorded in this ledger when it happened". Both times are before the pinned commit (2026-11-19 13:54 +03, which is 10:54 UTC). So at the pinned commit the ledger told a reader that two migrations were waiting for approval, one of which (section 70) turns on automatic refunds of cancelled paid card orders, when both were live. The 2026-11-19 banner in the same file knew about the first: it says `advisor_fixes` "IS applied (by name), although ledger row 122 and §69 on the default branch still say otherwise; that record is not this change's to rewrite", and then calls the second file "exactly ONE" outstanding although that file was applied seven minutes after the banner's own 05:10 live read. A document that says both "applied" and "not applied" about the same file is the self-contradiction CLAUDE.md §8 warns about. The two applies also have no recorded approval trail (CLAUDE.md §5 and §8 require a named owner approval for each); the current tree says who applied them and how "is not recorded here".
- Evidence: `docs/MIGRATIONS.md:1778`: "| 122 | 20261017… | advisor_fixes | `f7880fc0b55a` | — | — | — | E | **NOT APPLIED** (read live 2026-11-18: no history row; `checkout_sessions_select_own` still bare; none of the 21 index names exists) | CONFIRMED | apply on explicit owner approval, **named by version** |". `:1779`: "**NOT APPLIED** (written 2026-11-19; no live read made by this change)". `:9898`: "## 69. Advisor fixes: one RLS init-plan and 21 covering indexes — WRITTEN 2026-11-18, NOT APPLIED (ledger row 122)"; `:10049`: "## 70. A cancelled paid card order is refunded automatically — WRITTEN 2026-11-19, NOT APPLIED (ledger row 123)". Banner `:65-67`: "20261017…_advisor_fixes IS applied (by name), although ledger row 122 and §69 on the default branch still say otherwise". Current tree `docs/MIGRATIONS.md:1825-1826`: "**Applied (live version `20261118…`); found applied by a live read on 2026-11-22. The apply was not recorded in this ledger when it happened, so who applied it and how is not recorded here.**" (and the same for row 123); current headings `:9971` and `:10124` read "APPLIED (found live 2026-11-22; ledger row 122)". `git log -1 --format=%cI fe53628` gives 2026-11-19T13:54:17+03:00. `git log --format='%h %cI %s' fe53628 -- supabase/migrations/20261017…_advisor_fixes.sql` gives `f14d8e0 2026-11-18T14:54:44+03:00 Advisor fixes: ... (unapplied) (#491)`, so the file was merged at 11:54 UTC and applied about seven minutes later. A recount of the pinned table (lines 1653-1779) gives 123 data rows, 119 with a live version; the rows without are 8, 9, 122 and 123, while the reconciliation paragraph at `:1781-1789` says "122 repository rows, 119 of which carry a live version" and names only row 122 (a second, smaller lapse of the same kind).
- How to reproduce or confirm: Compare `docs/MIGRATIONS.md:1778-1779`, `:9898`, `:10049` and `:61-71` in the pinned tree with `:1825-1826`, `:9971` and `:10124` in the current tree. Phase 7, catalog read only: `select version, name from supabase_migrations.schema_migrations` for the two stamps.
- Impact: An operator or agent reading the pinned ledger would believe a refund-enrolment change and 21 indexes were outstanding, and would size the effect of cancelling a paid card order wrongly while the refund worker was about to be switched on. Because the ledger says to name the target by version and read before applying, a re-apply attempt would be checked first, so the harm is a wrong picture of live state and a missing approval record, not a bad write.
- Confidence: confirmed for the stale wording and for the dates (version stamps and commit times); who applied the two files, and on what approval, is unknown
- Suggested fix: Direction only. Record an apply in the ledger in the same step that performs it; do not merge a banner that says a record is wrong without correcting the record; keep the 2026-11-19 banner in step with the rows.
- Live step implied: none (Phase 7 catalog read of the two version stamps)
- Fixed since the pinned commit: partly. Rows 122 and 123 and the two headings are corrected in the current tree (`docs/MIGRATIONS.md:1825-1826`, `:9971-9973`, `:10124-10126`). The banner itself is unchanged (current `:104-114`) and its sentence "still say otherwise" is now false; the missing approval record cannot be recovered. The same gap-then-close pattern appears in rows 73 and 74, which CLAUDE.md §8 says were first written as gap rows.
- Still present today: partly (rows and headings corrected in the current tree; the banner sentence is now stale)
- Slice finding: S1-002, S4-001, S9-001 (the same defect seen in the banner, the ledger rows and the section headings)

### F-DMG-01-003 The file gives incompatible answers to "which migrations are unapplied", and nowhere states the current position in one place

- Severity: medium
- Aspect: Documentation truth (X17), contradictions inside one document (PLAN 5.8), change control (X18)
- Where: `docs/MIGRATIONS.md:27-30` (SIX), `:40-43` (NINE), `:49-50` (NOTHING), `:68-69` (exactly ONE), `:296-299` (pointer), `:1313-1316` ("Unapplied repository files: 0"), `:1465-1467` ("every repository migration is applied"), `:1778-1779` (two class E rows), `:2208` ("class E is empty"), headings `:5590`, `:5658`, `:9898`, `:10049`
- Effective: yes
- What is wrong: At the pinned commit the document answers "what is outstanding" in at least seven incompatible ways, with no marker saying which is current: the outstanding set is SIX files (banner at the top), then NINE (the next banner, which refers to "the eight listed in the note below"), then "NOTHING is outstanding", then "exactly ONE"; section 1 later says "Unapplied repository files: 0" and "every repository migration is applied and verified"; section 5 ends with "class E is empty" while two of its own rows are class E; and four section headings say WRITTEN, NOT APPLIED for migrations that, by the document's own later rows, were applied (sections 40 and 41 on 2026-09-01, sections 69 and 70 on 2026-11-18 and 2026-11-19). Each statement was true for its date; only the banners carry a date, they are not in date order (the SIX and NINE banners sit above the later NOTHING and ONE banners), and one of them is headed "Updated 2026-11-11" while citing pull requests "merged 2026-11-12". The document tells the reader (`:296-299`) to take the current position from CLAUDE.md §8 and the ledger, but the ledger is one of the contradicting places, and CLAUDE.md §8 is a second stack of dated banners (PLAN 5.8 asks whether the current position there is unambiguous; for this file it is not). The individual stale statements are recorded as their own findings: F-DMG-01-004 (banner order), F-DMG-01-002 (rows 122 and 123, sections 69 and 70), F-DMG-01-006 (schema alignment), F-DMG-01-011 (sections 40 and 41), F-DMG-01-017 (the 2026-08-22 bullets), F-DMG-01-030 (class E empty), F-DMG-01-031 and F-DMG-01-033 (stale totals), F-DMG-01-055 (section 51) and F-DMG-01-061 (sections 54 to 63). This finding records the combined effect, which none of them states: a reader can reach any answer from zero to nine by choosing where to stop reading.
- Evidence: Line 27-30: "On merge the outstanding set is SIX: `20260824…`, `20260929…` (§51), `20261002…` (§54, #436, merged 2026-11-12), `20261005…` (§57, #445, merged 2026-11-12) and these two." Line 40-43: "On merge it joins the unapplied set, which is the eight listed in the note below, so NINE." Line 49-50: "the Moyasar go-live chain is APPLIED, and NOTHING is outstanding." Line 68-69: "the outstanding set is exactly ONE, this file: 162 files = 159 applied + 2 superseded (rows 8-9) + 1 unapplied." Line 1313-1316: "Unapplied repository files: **0**". Line 1465-1467: "The production schema is **functionally aligned with the repository in full**: every repository migration is applied and verified". Line 2208: "**There is no repository-only/UNAPPLIED file** (class E is empty)." Lines 1778-1779: rows 122 and 123, class E, NOT APPLIED. I read each of these places myself (`sed -n` over the cited lines in the pinned tree) in addition to the slice readers.
- How to reproduce or confirm: Read `docs/MIGRATIONS.md` lines 1-72, 296-299, 1313-1316, 1465-1467, 1778-1779 and 2206-2209 in order and write down the outstanding set each implies; `grep -n "WRITTEN, NOT APPLIED" docs/MIGRATIONS.md` returns the four headings.
- Impact: The document exists to stop an unnamed "apply the outstanding migrations" from sweeping in the wrong file, and it opens with the answer most likely to be wrong. An operator or agent who stops at the first banner believes six or nine files are unapplied (most of them are applied); one who stops at section 5 believes none are. Because every banner also says to name the target by version, the harm is bounded to confusion and to wasted or mistaken approvals, not to an unnamed apply.
- Confidence: confirmed for the text; the true outstanding set at the pinned commit is a live fact (the current tree's rows and banners say nothing was outstanding) and is settled only by a Phase 7 read of `schema_migrations`
- Suggested fix: Direction only. One dated "Current position" block at the top, checked on each apply, with the older banners moved below it as labelled history in strict date order; derive the counts in section 1 and section 5 from the table instead of restating them; date every undated present-tense status sentence.
- Live step implied: none for the document; a read-only catalog read of `schema_migrations` settles the live set
- Fixed since the pinned commit: partly. The current tree adds a 2026-11-22 banner and two 2026-11-24 banners at `docs/MIGRATIONS.md:27-53` that say nothing is outstanding, but the SIX and NINE banners remain at current `:54-90` with no supersession note, and the other statements are unchanged (current `:13-14`, `:1356-1359`, `:1388`, `:1508-1510`, `:2256`, `:2262`).
- Still present today: yes (new banners at the top of the current file say nothing is outstanding, but the other statements are unchanged)
- Slice finding: new at consolidation (cross-slice contradiction)

### F-DMG-01-004 Section 1 opens with the oldest outstanding-set banners, which contradict the newer ones directly below them

- Severity: medium
- Aspect: Documentation truth (X17), change control (X18)
- Where: `docs/MIGRATIONS.md:27-47` (the 2026-11-11 and 2026-11-12 banners), against `:49-59` and `:61-71`; also `:13-14`, `:296-299`
- Effective: yes
- What is wrong: the file says it is the single source of truth and must be read for the current position, yet the first two banners a reader meets state an outstanding set of SIX and then NINE files, and the next banner says "NOTHING is outstanding", and the one after says "exactly ONE". The banners are newest-first except these two, which belong after the 2026-11-13 and later ones. The first banner is also headed "Updated 2026-11-11" while its text cites two pull requests "merged 2026-11-12" (lines 31-32), so it was edited after its date without a new date. Lines 41-42 say "the eight listed in the note below", but the note that lists eight is not the next one. Lines 296-299 then admit the entries below "stop at 2026-09-16" and send the reader to `CLAUDE.md` §8 and the ledger for the current position, and `CLAUDE.md` §8 has the same stacked structure. Section 1 never states the current position in one place that a reader can find without reading about 1,290 lines.
- Evidence: line 27-30: "On merge the outstanding set is SIX: `20260824…`, `20260929…` (§51), `20261002…` (§54, #436, merged 2026-11-12), `20261005…` (§57, #445, merged 2026-11-12) and these two." Line 40-43: "On merge it joins the unapplied set, which is the eight listed in the note below, so NINE." Line 49-50: "the Moyasar go-live chain is APPLIED, and NOTHING is outstanding." Line 68-69: "the outstanding set is exactly ONE, this file". Line 296-299: "The entries below stop at 2026-09-16 ... Read the current position from `CLAUDE.md` §8 and the ledger, not from the newest entry here."
- How to reproduce or confirm: read lines 1-72 in order; compare the outstanding counts. The row-number and version checks in the banners agree with §5 (I checked), so the counts are each right for their own date; the defect is order and the lack of a current-state block.
- Impact: an operator or an agent that reads the top of the file and stops gets a wrong outstanding set (six or nine files, most of which are applied). Every banner says "name the target by version", which limits the harm, but the document exists to prevent exactly the "apply the outstanding migrations" instruction.
- Confidence: confirmed
- Suggested fix: direction only. One dated "Current position" block at the top, regenerated or checked on each apply, and the history moved below it; keep old banners as history, labelled as such, in strict date order.
- Live step implied: none
- Fixed since the pinned commit: partly. The current tree inserts a 2026-11-22 banner and two 2026-11-24 banners at `docs/MIGRATIONS.md:27-53` that say nothing is outstanding. That banner says it supersedes only the banners that call "any of these files written or unapplied" (the five audit-fix files), so the SIX and NINE banners remain at current `:54-90` with no supersession note.
- Still present today: partly
- Slice finding: S1-001

### F-DMG-01-005 Section 5 is titled "Complete authoritative migration ledger" and the file calls it the full mapping, yet 39 of the 162 migration files have no row

- Severity: medium
- Aspect: Documentation truth (X17), migration ledger (X18), migrations (X06)
- Where: `docs/MIGRATIONS.md:1646` (heading); `:1608-1610` (scope note); `:1712-1713` (jump from row 56 to row 57); `:1731` (row 75: "an acknowledged subset"); `:3-7` (single source of truth); `:25` ("the row-level detail in §5"); `:1331-1332` ("§5 maps a subset of the rows"); `:1351-1360` (the three 2026-08-05 files, recorded only in section 1); `:1469-1473` ("the full mapping is in §5"); cross-reference `:2195-2210` ("rows ... have deliberately not been re-derived")
- Effective: yes at the pinned commit; no for the heading in the current tree, yes for the rest
- What is wrong: The heading and the surrounding prose present section 5 as complete; the scope note two screens above it, row 75 and section 1 all say it is a subset. Counted by name against `supabase/migrations`, 39 of the 162 files have no row whose repository-version or name cell matches (35 are not named anywhere in section 5's text). They include the five account-deletion migrations (`account_deletion`, `account_deletion_lock`, three `account_deletion_scheduler_*`); `address_single_default`, `checkout_session_address_fk_set_null` and `address_description_trim_all_whitespace`; `erasure_phone_normalization`, `admin_ranged_orders_and_stats`, `order_flow_health_card` and `order_flow_alert_condition`; the 2026-08-10 group of ten (`order_status_cancellation_integrity` through `remove_anon_role_helper_rpcs`); `revoke_refund_trigger_rpc_execute`; `manual_only_pos_resend`; the thirteen operations-roles, branch-availability and branch-delivery files of 2026-08-20; and `branch_availability_retention`. Row 56 is the 2026-07-29 wave and row 57 is 2026-08-22, so the gap sits inside a numbered series; row 75's sentence "the ledger, which stops at row 56 for 2026-07-29" is also misleading, because rows 57 to 74 exist. For the three 2026-08-05 files the applied versions exist only in prose, and "class B" (line 1346) is a classification no row carries for them.
- Evidence: `docs/MIGRATIONS.md:1331-1332`: "§4 carries that full class-by-class algebra, reconciling both sides exactly as of that date; §5 maps a subset of the rows." Script over `supabase/migrations/*.sql` against the table (cut from `## 5.` to `## 6.`): "files=162 missing_by_repo_version=39 rows=123"; a looser test (version string anywhere in section 5) still leaves 35. Positive control: the same loop finds all 123 files that do have rows, and a version known to be present (the 20260819 order-note file at row 57) was not reported.
- How to reproduce or confirm: `s=$(grep -n '^## 5\.' docs/MIGRATIONS.md | cut -d: -f1); e=$(grep -n '^## 6\.' docs/MIGRATIONS.md | cut -d: -f1); sed -n "${s},${e}p" docs/MIGRATIONS.md > /tmp/ledger.txt; for f in supabase/migrations/*.sql; do v=$(basename $f | cut -c1-14); grep -q -E "\| $v \|" /tmp/ledger.txt || echo $f; done | wc -l` (local only, writes outside the repository); or list `supabase/migrations`, extract column 3 of the table, `comm -23`.
- Impact: A reader or script that treats the table as the completeness oracle (as the heading and the section 2 rule "consult this ledger plus live object verification" invite) concludes that 39 applied migrations are unknown or unapplied, and the 2026-08-07 reconciliation ("both sides reconcile exactly") cannot be redone from the table. In the other direction, alignment or replay-risk work would skip them. The harm is documentation reliability, not a wrong apply.
- Confidence: confirmed for the counts; the reason (a deliberate subset or an omission) is stated in some places and contradicted in others
- Suggested fix: Direction only. Either add the missing rows or retitle section 5 and fix the sentences that call it complete or "the full mapping"; keep section 4's algebra tied to whichever set is meant.
- Live step implied: none
- Fixed since the pinned commit: partly. The current heading reads "## 5. Migration ledger — rows 1 to 130, a subset (39 of the 169 repository files have no row)" (`docs/MIGRATIONS.md:1691-1693`) with the same 39 files. The sentence "the full mapping is in §5" is still present at current `:1516`, and the scope note and row 75 wording are unchanged.
- Still present today: partly
- Slice finding: S1-003, S2-002 (merged as exact duplicates; the S1 text added the section 1 locations)

### F-DMG-01-006 "Schema alignment" says every repository migration is applied and verified, with no date, while the document's own header says files are unapplied

- Severity: medium
- Aspect: Documentation truth (X17), change control (X18), migrations (X06)
- Where: `docs/MIGRATIONS.md:1465-1467` (pinned); current `:1508-1510`. Contradicted by the header at `:11-40` (pinned).
- Effective: yes
- What is wrong: the subsection under "Earlier applications" states the present tense with no date: "The production schema is **functionally aligned with the repository in full**: every repository migration is applied and verified". The same file's header (`:11-13`, `:27-37`) says the opposite for the pinned period: `20260824…_moyasar_payment_provider.sql` is unapplied on purpose, and "On merge the outstanding set is SIX". The header's "As of 2026-08-22 class E is empty" sentence is explicitly marked superseded; this one is not. The subsection reads as a dated 2026-07 snapshot (it is followed by "The 2026-07-14 trigger-function grant hardening is applied") but nothing says so.
- Evidence: `docs/MIGRATIONS.md:1465-1467`: "The production schema is **functionally aligned with the repository in full**: / every repository migration is applied and verified, based on catalog/object-state". Header, `:27-28`: "two Moyasar-only files are written, validated and NOT applied". The pinned tree holds `supabase/migrations/20260824…_moyasar_payment_provider.sql` and `20261003…_moyasar_only_payments.sql` (`ls supabase/migrations | grep -i moyasar`, positive control: both listed). `CLAUDE.md` section 8 records the same unapplied files.
- How to reproduce or confirm: `sed -n '1463,1473p;11,40p' docs/MIGRATIONS.md`.
- Impact: an operator or agent reading section 1 to learn "what is outstanding" gets "nothing" from this paragraph and "six files" from the header. The risk the repository spends most of `CLAUDE.md` section 8 on (an unnamed "apply what is outstanding" sweeping the frozen payment file in) is exactly the case where a reader who trusts "everything is applied" does not see a frozen file coming.
- Confidence: confirmed (text and header); the live state itself is Phase 7.
- Suggested fix: direction only. Date the subsection ("as of 2026-07-14") or replace the sentence with a pointer to the current position in `CLAUDE.md` section 8.
- Live step implied: none.
- Fixed since the pinned commit: no. Current `:1508-1510` is byte-identical.
- Still present today: yes
- Slice finding: S2-001

### F-DMG-01-007 Section 21 (and the notes that point at it) present the payment freeze as standing; it was lifted 2026-11-11 and the refund job was switched on 2026-11-19

- Severity: medium
- Aspect: Documentation truth, stale-as-current (PLAN 5.8)
- Where: `docs/MIGRATIONS.md:3162-3201` (section 21; current `3235-3274`), with `2443-2446` (section 11, current `2517-2519`), `2873-2876` (section 18 box, current `2946-2949`)
- Effective: yes
- What is wrong: Section 21 says "No payment migration may be created, edited or applied while the postponement stands", that the cron job is `active = false` and that re-enabling it needs a one-line `cron.alter_job` call. Section 11 says "While the payment postponement (section 21) stands, disable that job immediately after building the environment". `docs/PAYMENT_POSTPONEMENT.md` opens with "SUPERSEDED 2026-11-11. This document is now history", and section 21 names that file as "the authoritative record". Later sections of this same file record payment migrations applied on 2026-11-13 and after (section 55 "Moyasar-only payment objects", section 56, rows 115-121). `docs/PAYMENTS.md:709-711` (pinned) records that the refund job was switched on 2026-11-19 at 04:47 UTC: "cron job 6, `payment-refund-worker`, active". The section carries no dated note saying any of this.
- Evidence: `docs/MIGRATIONS.md:3169` "**No payment migration may be created, edited or applied** while the postponement stands."; `docs/PAYMENT_POSTPONEMENT.md:3` "SUPERSEDED 2026-11-11"; `docs/PAYMENTS.md:709-711`; `CLAUDE.md:116` in the current tree "Superseded 2026-11-11: the freeze below is kept as history". The text of section 21 is identical in the current file.
- How to reproduce or confirm: read the four places side by side; `grep -n "stands" docs/MIGRATIONS.md`.
- Impact: A reader of the migration ledger is told the prohibition on payment migrations is in force and that the refund job is off. Both are wrong today. It can make an agent refuse owner-approved payment work, or leave an operator believing that no automatic refund can run when one can.
- Confidence: confirmed for the document claims; the live state of the job is for Phase 7.
- Suggested fix: Add the same dated "superseded" header that `CLAUDE.md` and `PAYMENT_POSTPONEMENT.md` have, state the current refund-job position by pointing at `PAYMENTS.md`, and reword section 11's advice (the job should still be checked after a rebuild, but the reason changed).
- Live step implied: none.
- Fixed since the pinned commit: no.
- Still present today: yes
- Slice finding: S5-003

### F-DMG-01-008 The "rollback is superseded and unsafe" note in section 25 under-counts the later redefinitions and points at the wrong "current body"

- Severity: medium
- Aspect: Documentation truth, rollback runbooks (PLAN 5.8)
- Where: `docs/MIGRATIONS.md:3827-3857` (current file `3900-3930`); the function is `operations_health_snapshot_internal`
- Effective: yes
- What is wrong: The note (added 2026-11-11) says "Three later migrations redefined that function" (`20260820_sweeper_operations_health`, `20260820_branch_availability_health_card`, `20260925_health_card_variant_coverage`) and tells the reader to "derive a corrective migration from the current body (`20260925`)". Three more migrations redefine the same function after that one, so `20260925` is not the current body, and a corrective migration derived from it would silently drop what the later three added.
- Evidence: `grep -l 'create or replace function public.operations_health_snapshot_internal' supabase/migrations/*.sql` returns nine files; after `20260925_health_card_variant_coverage` come `20261003_moyasar_only_payments`, `20261013_payment_refund_visibility` and `20261016_refund_retry_backoff` (the last is the newest). Its body lists the refund and payment attention rules that the `20260925` body does not contain: `20261016_refund_retry_backoff.sql` snapshot body, comment lines "-- 20261013: the four refund and payment rules R14-R17" and "-- 20261016: R18", with `REFUND_FAILED` ... `REFUND_STUCK` in the rule list; `grep -c refund` on the extracted bodies gives 2 for `20261016` and 0 for `20260925`. The "names it four times" claim is true for the `20260925` body (4 hits for `branch-availability-sweep`), and the `20261016` body also has 4. The same note is still in the current file, unchanged. Consolidation re-check: the same nine files define the function in the pinned tree and in the current tree (no migration after the pinned commit redefines it), so the note is still wrong today.
- How to reproduce or confirm: run the `grep -l` above in either tree; extract each file's `operations_health_snapshot_internal` body (from `create or replace function` to the first line `$$;`) and `grep -c refund`.
- Impact: An operator or agent who follows the note to remove the order-flow card would start from a body that predates the payment and refund health rules, and ship a corrective migration that removes them without any error (the same silent regression the note warns about for the July body). The refund rules matter more now that the refund job is on.
- Confidence: confirmed
- Suggested fix: Say "six later migrations", name all of them, and point at the newest definition (or say "the last migration that defines it, found with the search above") instead of a file name that goes stale.
- Live step implied: none for the document.
- Fixed since the pinned commit: no (current `docs/MIGRATIONS.md:3900-3930`).
- Still present today: yes
- Slice finding: S5-001

### F-DMG-01-009 Section 9-B says "two documented rollbacks are already unsafe (section 25, section 27)"; at least four more in this slice are unsafe in the same way and carry no warning

- Severity: medium
- Aspect: Documentation truth, rollback runbooks (PLAN 5.8)
- Where: count at `docs/MIGRATIONS.md:2338-2339` (current `2412-2413`); unflagged rollbacks at `2851-2853` (section 17, current `2924-2926`), `2980-2986` (section 18, current `3053-3059`), `3306-3308` (section 22, current `3379-3381`), `3452-3454` (section 23, current `3525-3527`)
- Effective: yes
- What is wrong: `docs/ROLLBACK.md` section 5 states the rule: re-applying an old function body "silently reverts every later change to that function", and dropping a function succeeds while other function bodies still call it. Four rollbacks in this slice do exactly that, and the count in 9-B.4 tells the reader only two are affected.
  - Section 17: "Re-apply the prior definitions of the two functions from `20260723_smart_operations_alerts_digest.sql`". `operations_health_snapshot_internal` has seven definitions after section 17's own and `operations_alerts_derive` five (the order-flow arm, the stranded-order alert, the platform roll-up suppression, the branch card, the variant card, and so on).
  - Section 18: drop "the new triggers, functions and `order_refunds` table". Several later migrations reference `order_refunds` (ten files in all at the pinned commit, twelve in the current tree; for example `20261013_payment_refund_visibility`, `20261016_refund_retry_backoff`, `20261018_refund_cancelled_paid_orders`, and `20261022_pos_resend_refund_guards` in the current tree only), and the watchdog and export functions call into them.
  - Section 22: "restore the previous `anonymize_account_data` body from `20260715_account_deletion.sql:228-295`". Two later migrations redefine it at the pinned commit (`20260827_comp_erasure`, `20260919_security_audit_db_hardening`) and a third, `20261023_payment_records_retention_and_limits`, in the current tree; restoring the July body would revert them, including the erasure of order item notes.
  - Section 23: "restore `admin_list_orders_with_items` from `20260724:179-232`". Three later migrations redefine it (`20260821_order_item_notes`, `20260824_place_order_variants`, `20261006_rls_initplan_live_board_order_year`).
    Each of sections 22 and 23 does add "prefer fixing forward", and section 18 and 17 say "separate owner-approved follow-up migration", which softens but does not warn.
- Evidence: `grep -l 'function public.anonymize_account_data' supabase/migrations/*.sql` gives the five files above plus the original; `grep -l 'function public.admin_list_orders_with_items'` gives five files; `grep -l 'order_refunds'` gives twelve files, eleven after section 18's own migration; `grep -l 'create or replace function public.operations_alerts_derive'` gives seven files, five after section 17's own. Quoted text at the cited lines. Consolidation re-count, pinned tree versus current tree (`grep -l` over `supabase/migrations`): `anonymize_account_data` is defined in 4 files at the pin (2 after section 22's own) and 5 now; `admin_list_orders_with_items` 5 files in both (3 after section 23's own); `operations_alerts_derive` 7 in both (5 after section 17's own); `operations_health_snapshot_internal` 9 in both (7 after section 17's own); `order_refunds` is named in 10 files at the pin and 12 now. At the pinned commit the claim therefore holds with slightly smaller counts; the conclusion does not change.
- How to reproduce or confirm: run the four `grep -l` commands in the current tree.
- Impact: The documented rollback for four live objects would regress later fixes (a privacy regression for section 22) if followed literally in an incident. Medium rather than low because these are the steps an operator reaches for under pressure.
- Confidence: confirmed (the later redefinitions are in the tree); that Production holds the later bodies is likely, per the ledger rows that record them as applied.
- Suggested fix: Replace the count with a pointer to `ROLLBACK.md` section 5 and mark each recorded rollback "valid only against the schema as of its apply date", or add the same "superseded" note that section 25 has.
- Live step implied: none.
- Fixed since the pinned commit: no.
- Still present today: yes
- Slice finding: S5-002

### F-DMG-01-010 Section 35 says the app build is "safe to ship now" because the two new columns exist; they existed but `authenticated` could not read them, and the build failed every order read for weeks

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
- Still present today: yes
- Slice finding: S6-001

### F-DMG-01-011 Sections 40 and 41 are headed "WRITTEN, NOT APPLIED" for two migrations that were applied on 2026-09-01

- Severity: medium
- Aspect: Documentation truth, migration ledger
- Where: `docs/MIGRATIONS.md:5590` (heading `## 40. ... WRITTEN, NOT APPLIED (2026-08-31)`), `:5592-5595`, `:5658` (heading `## 41. ... WRITTEN, NOT APPLIED (2026-08-31)`), `:5660`; current tree `:5663-5668`, `:5731`, `:5733`. The contradicting rows are in the same file at `:1732` (row 76) and `:1733` (row 77).
- Effective: yes
- What is wrong: both sections state a status that stopped being true the next day, with no "superseded" or "applied" marker anywhere in the section. Every neighbouring section was updated to `APPLIED ... (row N)` (section 42 is headed `APPLIED 2026-09-02 (row 78)`); these two were not. Row 76 records `20260831…_watchdog_cash_order_coverage` as applied 2026-09-01 11:54:57 UTC, and row 77 records `20260831…_otp_login_rate_limit` as applied 2026-09-01 12:46:15 UTC, with `auth-send-sms-whatsapp` deployed as v2 on 2026-09-02.
- Evidence: `:5592` "`20260831…_watchdog_cash_order_coverage.sql`. **Not applied. Applying it is a separate §5 owner action and the target must be named explicitly**"; `:5660` "`20260831…_otp_login_rate_limit.sql`. **Not applied.**". Row 77 at `:1733`: "**Applied 2026-09-01 12:46:15 UTC** on explicit owner approval". CLAUDE.md section 8 also lists both as applied.
- How to reproduce or confirm: `grep -n "WRITTEN, NOT APPLIED" docs/MIGRATIONS.md` returns lines 5590 and 5658 in the pinned tree and 5663 and 5731 in the current tree; `grep -n "^| 7[67] |" docs/MIGRATIONS.md` returns the two applied rows.
- Impact: a reader who opens the sections by heading (the document's own table of contents is its section headings) believes two migrations are outstanding. The repository's own rule is that "apply the outstanding migrations" is dangerous because the outstanding set is not what a reader thinks. A wrong outstanding set is the very hazard CLAUDE.md section 8 spends thousands of words on.
- Confidence: confirmed
- Suggested fix: retitle both sections `APPLIED 2026-09-01 (row 76 / row 77)` and add one line pointing at the row, keeping the original text as history.
- Live step implied: none. Documentation only.
- Fixed since the pinned commit: no (same text at current `:5663` and `:5731`).
- Still present today: yes
- Slice finding: S7-001

### F-DMG-01-012 Section 41 says the OTP migration "implies two" function deploys; the ledger and the login document retract that, and following it makes a pointless production deploy

- Severity: medium
- Aspect: Documentation truth, runbook safety (deploys)
- Where: `docs/MIGRATIONS.md:5660-5663`; current tree `:5733-5736`. Retraction at `:1733` (row 77, "CORRECTION, recorded rather than edited away"), and `docs/WHATSAPP_LOGIN.md` (current tree `:414-428`, the correction heading at `:419`, and `:490-498`).
- Effective: yes
- What is wrong: section 41 says the migration "now implies **two** separate function deploys as well — `auth-send-sms-whatsapp` and `whatsapp-send-otp`, because `otp_begin_send` changed. Apply the migration **first**: both functions call RPCs it defines." It implies one. `otp_begin_send` was replaced body-only under a byte-identical signature, so the already-deployed `whatsapp-send-otp` binds to the new body without a redeploy; the PR touched no file in that function's bundle. Row 77 says so, and says "redeploying `whatsapp-send-otp` would have been a production write that changed nothing". The section was never given the correction, so the file contradicts itself, and the section is the one a reader finds when they search for "OTP deploy". The second half is also wrong for `whatsapp-send-otp`: it calls `otp_begin_send`, which already existed.
- Evidence: `:5660-5663` quoted above. `:1733`: "the applied file's own header says the apply *\"implies TWO function deploys\"* ... It implies **one**." Current `docs/WHATSAPP_LOGIN.md:419`: "**CORRECTED 2026-09-01 — this paragraph, and the migration's own header, said the apply implies TWO deploys ... It implies ONE.**"
- How to reproduce or confirm: read lines 5660-5663 and then line 1733 of the same file.
- Impact: low probability, real cost. An operator following section 41 would redeploy `whatsapp-send-otp`, a live Edge Function that sends WhatsApp login codes, for no effect. CLAUDE.md section 5 makes every Edge Function deployment an owner-approval action, so the harm is a wasted approval and an avoidable production write on the login path, not data loss.
- Confidence: confirmed
- Suggested fix: replace the sentence with the corrected one-deploy statement (or mark the paragraph superseded by row 77), as was done in `WHATSAPP_LOGIN.md`.
- Live step implied: none.
- Fixed since the pinned commit: no (same text at current `:5733-5736`).
- Still present today: yes
- Slice finding: S7-002

### F-DMG-01-013 A superseded note names the wrong position as the one in CLAUDE.md section 8

- Severity: low
- Aspect: Documentation truth (X17)
- Where: `docs/MIGRATIONS.md:16-25`
- Effective: yes
- What is wrong: the note says "the current position is in CLAUDE.md §8 (**107 repository files / 112 live rows**)". `CLAUDE.md` §8 never presented 107/112 as the current position in the pinned tree: its "Current position" paragraph at `CLAUDE.md:332-333` reads "160 repository files on the default branch / 166 live history rows" (2026-11-18). The figure 107/112 belongs to a 2026-08-26 snapshot. The sentence is inside a note headed "Superseded", so it is partly protected, but it is a pointer plus a number, and the number is not what the pointer leads to.
- Evidence: line 23-25 quoted above; `CLAUDE.md:332`: "Current position 2026-11-18, read live AFTER the refund back-off apply: 160 repository files on the default branch / 166 live history rows".
- How to reproduce or confirm: read the two lines.
- Impact: a reader chasing the pointer finds a different, newer number and has to work out which is meant.
- Confidence: confirmed
- Suggested fix: direction only. Give the date with the number, or drop the number.
- Live step implied: none
- Fixed since the pinned commit: no. Unchanged at current `:24`; current `CLAUDE.md` §8 now has a "Where the current position is" pointer at `CLAUDE.md:204`, and its newest position is 169 / 175.
- Still present today: yes
- Slice finding: S1-004

### F-DMG-01-014 A banner ends mid-sentence

- Severity: low
- Aspect: Truth of comments and names, documentation quality
- Where: `docs/MIGRATIONS.md:509-510`
- Effective: yes
- What is wrong: the last sentence of the `20260919…_security_audit_db_hardening` banner stops at "**0 new" with an unclosed bold marker and no continuation. The sibling banners finish with "failures**." (lines 591-592, 798-799). The loss also drops that banner's mutation-testing sentence, so the banner's validation claim is incomplete.
- Evidence: line 509: "> Cold chain: 132 migrations, 73 suites, 71 passed, 2 quarantined, **0 new" then a blank line at 510.
- How to reproduce or confirm: read lines 505-512.
- Impact: small. The unclosed bold also depends on the Markdown renderer to recover.
- Confidence: confirmed
- Suggested fix: direction only. Restore the sentence from the commit that introduced it.
- Live step implied: none
- Fixed since the pinned commit: no. Unchanged at current `:552`.
- Still present today: yes
- Slice finding: S1-005

### F-DMG-01-015 Section references use two numbering schemes and relative pointers that no longer resolve

- Severity: low
- Aspect: Documentation truth (X17), links and references
- Where: `docs/MIGRATIONS.md:260`, `:281`, `:412`, `:485`, `:563`, `:796`, `:990`, `:1037` (and `:363`); relative pointers at `:41-42`, `:1233-1234`
- Effective: yes
- What is wrong: the banners write "§6", "§5" and "§15" meaning `CLAUDE.md` sections (payment freeze, owner-approval actions, "verify the artifact"), in the same sentence as MIGRATIONS.md sections ("Moyasar (frozen, §6), `20260929…` (§51)"). In this file §5 is the ledger, §6 is "Why `db push` is unsafe" and §15 is "Completed migration: Order Integrity Watchdog (2026-07-22)". The repeated instruction "re-hash the MERGED copy before applying, per §15" therefore points, inside this file, at the watchdog migration; the rule it means is `CLAUDE.md` §15 and this file's own §9-B.7 (which line 836 cites correctly). Separately, "the eight listed in the note below" (lines 41-42) and "per the block at the top of this section" (line 1233-1234) were true when written and are not now: later banners were inserted above them.
- Evidence: line 281: "Moyasar (frozen, §6), `20260929…` (§51) and this file (§53)". Line 412: "re-hash the MERGED copy before applying, per §15." Heading at line 2599: "## 15. Completed migration: Order Integrity Watchdog (2026-07-22)"; heading at line 2211: "## 6. Why `db push` is unsafe". Line 1233-1234: "superseded hours later by `20260907…_loyalty_pickup_only`, per the block at the top of this section".
- How to reproduce or confirm: `grep -n -E '^## (5|6|15)\.' docs/MIGRATIONS.md`.
- Impact: a reader following the pointer reads the wrong section. I found no case where this changes an apply.
- Confidence: confirmed
- Suggested fix: direction only. Write "CLAUDE.md §N" for the other document, as line 238 and line 836 already do; avoid "above"/"below" in banners that will be stacked.
- Live step implied: none
- Fixed since the pinned commit: no (all lines unchanged, shifted).
- Still present today: yes
- Slice finding: S1-006

### F-DMG-01-016 The local-harness note names the wrong file for the Vault stub

- Severity: low
- Aspect: Truth of comments and names
- Where: `docs/MIGRATIONS.md:840-855`
- Effective: yes
- What is wrong: the note says the harness stubs Vault "(`.github/sql-ci/harness.sql`)" and that an existing `vault.create_secret` stub was in `harness.sql`. Both stubs were moved to `bootstrap.sql` on 2026-09-19 so that migrations can call them, and `harness.sql` now says so. The note's lesson is still valid; its file reference is not.
- Evidence: `.github/sql-ci/harness.sql:70`: "-- vault.create_secret / vault.update_secret MOVED TO bootstrap.sql."; `.github/sql-ci/bootstrap.sql:497-` defines `vault.create_secret(new_secret text, new_name text default null, new_description text default '')` (three arguments, as the note says).
- How to reproduce or confirm: open the two files at those lines. Search validated: `create_secret` is found in `bootstrap.sql` and is mentioned in `harness.sql`.
- Impact: low. A reader looking for the stub looks in the wrong file.
- Confidence: confirmed
- Suggested fix: direction only. Name `bootstrap.sql`, or say where it was when the note was written.
- Live step implied: none
- Fixed since the pinned commit: no. The text is unchanged (current `:883`); `harness.sql:70` in the current tree still says MOVED.
- Still present today: yes
- Slice finding: S1-007

### F-DMG-01-017 The 2026-08-22 status block and its two follow-on paragraphs read as current, and one is misplaced

- Severity: low
- Aspect: Documentation truth (X17)
- Where: `docs/MIGRATIONS.md:13-14` (first bold sentence of §1), `:1313-1324` (four undated status bullets), `:1345-1349` (version-alignment paragraph)
- Effective: yes
- What is wrong: the section called "Purpose and production status" begins with "As of 2026-08-22 class E is empty again: every repository migration is applied to Production", which is false today and is only corrected by a "Superseded" banner under it. Near the end the section restates that snapshot as four undated bullets in present tense: "Repository migration files ...: **97**", "Live `schema_migrations` rows: **103**", "Unapplied repository files: **0**", "Latest live version: **`20260822…`**". Production has since moved to 167 rows (pinned) and 175 (current). The bullets sit under a sentence that dates them ("Two files were applied on 2026-08-22") but a reader who scrolls to them or searches for "Latest live version" finds a 3-month-old position. Separately, the paragraph at 1345-1349 explains why version alignment was not done for "the three applied on 2026-08-05", yet it follows the 2026-08-22 table and comes before the heading that introduces the 08-05 files at line 1351.
- Evidence: line 13-14 and 1313-1316 as quoted; line 1345-1346: "Version alignment was deliberately NOT performed (run-book Step 3, §9-D). `apply_migration` stamped apply-time versions that differ from the repository filenames, so the three applied on 2026-08-05 are class **B**".
- How to reproduce or confirm: read lines 1293-1360.
- Impact: low; the dated heading sentence limits it.
- Confidence: confirmed
- Suggested fix: direction only. Date each bullet, or fold the 2026-08-22 block under a "Snapshot" heading, and move the alignment paragraph under the 2026-08-05 heading.
- Live step implied: none
- Fixed since the pinned commit: no (unchanged at current `:13-14`, `:1356-1359`, `:1388`).
- Still present today: yes
- Slice finding: S1-008

### F-DMG-01-018 One open item has no owner, date or tracker, and one live-state claim has no date

- Severity: low
- Aspect: Documentation truth (X17), runbook (X18)
- Where: `docs/MIGRATIONS.md:1405-1408`, `:1437-1441`
- Effective: unknown
- What is wrong: "**Still outstanding: the application smoke test** (run-book Step 4.5) ... has **not** been done" is the 2026-08-05 address-default smoke test, left open in a section that is otherwise records. I found no other document that tracks it (`OWNER_ACTIONS.md` and `GO_LIVE_READINESS.md` have no mention of this test; the search was validated, since both files contain other "smoke" hits and the term finds `MIGRATION_APPLICATION_20260822.md`). It is unknowable from the repository whether it has since been done. The bold sentence "The refund worker scheduled by `payment_refund_scheduler` is DISABLED" is correct in context (it was set inactive on 2026-07-29) and later banners (lines 91, 134) say it is still inactive at 2026-11-18, but it is a live-state statement without a date at line 1437, in a repository where the Moyasar go-live (`OWNER_ACTIONS.md` §47.16) re-enables the job.
- Evidence: line 1405-1408: "Still outstanding: the application smoke test (run-book Step 4.5). Adding two addresses and promoting one, and the three delete cases, must be exercised in the mobile app as a real customer. That needs a device and a signed-in account and has **not** been done." Line 1437: "**The refund worker scheduled by `payment_refund_scheduler` is DISABLED.**"
- How to reproduce or confirm: the smoke test cannot be confirmed from the repository; Phase 7 can read the cron job row (`active`) as catalog only.
- Impact: low. An undated open item is either done and unrecorded or forgotten; an undated "DISABLED" can be wrong after the §47.16 step.
- Confidence: suspected (stale), settled by the owner for the first item and by a catalog read for the second
- Suggested fix: direction only. Date the claim, and either close the smoke item or move it to `OWNER_ACTIONS.md`.
- Live step implied: a read of `cron.job` for the second item (Phase 7); an owner statement for the first.
- Fixed since the pinned commit: no (unchanged at current `:1448`, `:1480`).
- Still present today: yes
- Slice finding: S1-009

### F-DMG-01-019 Section 4 puts `order_idempotency` in class H and its live twin in class F, while row 15 maps them as one class B row

- Severity: low
- Aspect: Documentation truth (X17), migrations (X06)
- Where: `docs/MIGRATIONS.md:1574-1580` (pinned) against `:1668` (row 15). Also `:1325-1331` (cross-reference, outside the slice) and the repeated reconciliation lines near the top of the file ("1 applied under a longer name (row 15, `order_idempotency_and_place_order`) + 2 superseded (rows 8-9)").
- Effective: yes
- What is wrong: section 4 says "H was 2, is 3. The repository-only files are `place_order`, `loyalty` and ... `order_idempotency`", and lists `order_idempotency_and_place_order` among the five live-only F rows, giving `A 8 + B 54 + C 3 + H 3 = 68` and `... + F 5 = 70`. Row 15 says the opposite: repo `order_idempotency` matches live `order_idempotency_and_place_order`, class B, "content-identical; live name is a longer descriptive variant of the same file", and its fingerprint cell reproduces from the file (`cea1fcd356d9`). The newest reconciliations at the top of the file also use "2 superseded (rows 8-9)" and "applied under a longer name (row 15)". Only one of the two readings can hold. The row totals (68 files, 70 rows) survive either reading, because moving one file out of H and one name out of F changes both sides by one; the class totals and the H and F lists do not.
- Evidence: `docs/MIGRATIONS.md:1574-1578` quoted above; `:1668` "| 15 | 20260707… | order_idempotency | `cea1fcd356d9` | 20260708… | order_idempotency_and_place_order | = | B |". Section 5 itself has H rows only for 8 and 9 (`:1661-1662`) and F rows only for the three at `:1669`, `:1689`, `:1690`. The 2026-07-14 live count in section 3 (39 rows, `:1503`) equals 36 rows of 1-38 that have a live version plus those 3 F rows, which also fits row 15 being B.
- How to reproduce or confirm: `sed -n '1571,1580p;1661,1669p' docs/MIGRATIONS.md`.
- Impact: the "authoritative class algebra" (the section 4 table, called authoritative at `:2198`) carries a classification that the detailed rows contradict, so the H and F counts cannot both be used as a baseline for later reconciliation.
- Confidence: confirmed for the contradiction; which side is right is a live question (Phase 7), though row 15 and the newest reconciliations agree with each other.
- Suggested fix: direction only. Recompute H, F and B once against live and make section 4, row 15 and the header agree.
- Live step implied: none (a read-only live catalog check settles it).
- Fixed since the pinned commit: no. Current `:1617-1621` is unchanged and still disagrees with current row 15 at `:1715`.
- Still present today: yes
- Slice finding: S2-003

### F-DMG-01-020 The account-deletion paragraph says "not yet itemized" and "64 / 65 totals above"; section 4 says "itemized now"; section 5 has no rows for them; no 64 or 65 total exists above

- Severity: low
- Aspect: Documentation truth (X17)
- Where: `docs/MIGRATIONS.md:1456-1461`, `:1582-1587`, `:1608` (pinned)
- Effective: yes
- What is wrong: three statements about the same five migrations that cannot all be true. `:1456-1461`: they "are applied and live but **not yet itemized/classified in §4/§5** ... They are counted in the 64 / 65 totals above." `:1585-1587`: "Earlier revisions listed them as 'applied and live but not yet itemized'; they are itemized now." Section 5 has no row for them (the five are the first five names of the F-DMG-01-005 list). And "the 64 / 65 totals above" points at nothing: the only other occurrence of that pair in the whole file is `:1608`, below it, and section 4 states 68 and 70.
- Evidence: `grep -n '64 */ *65\|64/65' docs/MIGRATIONS.md` returns `:1461` and `:1608` (and an unrelated row at `:1749`); `grep -n 'account_deletion' docs/MIGRATIONS.md` inside lines 1652-1779 returns nothing, positive control `grep -n 'support_contact'` in the same range returns row 36.
- How to reproduce or confirm: as above.
- Impact: a reader cannot tell whether the five deletion migrations (the account-erasure path, a PDPL-relevant function) are classified, counted, or neither. Low, because the files are applied and the counts elsewhere do include them in class A.
- Confidence: confirmed.
- Suggested fix: direction only. Pick one statement, delete the other, and remove the dangling pointer.
- Live step implied: none.
- Fixed since the pinned commit: partly. The new section 5 paragraph (current `:1693`) names the five as having no row, which settles the "itemized" question for the table; the sentences at current `:1499-1504` and `:1630`, and the dangling "64 / 65", are unchanged.
- Still present today: partly
- Slice finding: S2-004

### F-DMG-01-021 The scope note says section 4 is "authoritative for counts" and that section 5 moved "to 64/65 with the addition of rows 62 to 64"; section 4 is a 2026-08-07 snapshot and rows 62 to 64 are different migrations

- Severity: low
- Aspect: Documentation truth (X17)
- Where: `docs/MIGRATIONS.md:1535-1536` and `:1601-1610` (pinned)
- Effective: yes
- What is wrong: three stale pieces in one place. (a) `:1535-1536`: "Recomputed from live data on 2026-08-07 and now covering ALL 68 repository files and ALL 70 live rows", while the table that follows sits above a ledger that by the pinned commit has 123 numbered rows while `CLAUDE.md` section 8 records 144 repository files and 148 live rows on 2026-11-11. (b) `:1607-1608`: "only its row list and the arithmetic over it have moved, to **64/65** with the addition of rows 62 to 64"; at the pinned commit rows 62 to 64 are `compute_order_snapshot_variant_fallback`, `place_order_single_tier_resolution` and `import_lazywait_addon_groups` (all 2026-08-26), not the 2026-08-06 and 2026-08-07 additions the sentence is about, because the table was renumbered after the note was written. (c) `:1609-1610` still says to "treat §4 as authoritative for counts".
- Evidence: `:1535-1536`, `:1607-1610` quoted; rows 62-64 at `:1718-1720`. Count of numbered rows: 123 (script above).
- How to reproduce or confirm: `sed -n '1535,1536p;1601,1610p;1718,1720p' docs/MIGRATIONS.md`.
- Impact: a stale statement of authority, not a harmful instruction. The header already says its counts are a dated snapshot, which limits the damage.
- Confidence: confirmed.
- Suggested fix: direction only. Date the section 4 table as a snapshot (done in the current tree for its first sentence) and rewrite or delete the scope note.
- Live step implied: none.
- Fixed since the pinned commit: partly. Current `:1578-1579` now reads "as of THAT date ... This is a dated snapshot, not the current position ... the current counts are in `CLAUDE.md` §8", which fixes (a). The scope note at current `:1644-1653` ((b) and (c)) is unchanged.
- Still present today: partly
- Slice finding: S2-005

### F-DMG-01-022 Three `repo skel` cells and their notes do not match the definition they cite: row 75 matches nothing, row 79 uses a third transform, row 42 holds a sha256

- Severity: low
- Aspect: Documentation truth (X17), evidence standard (§3.2)
- Where: `docs/MIGRATIONS.md:1731` (row 75), `:1735` (row 79), `:1698` (row 42), `:1628-1633` (the definition), `:1635-1644` (the drift paragraph); pinned
- Effective: yes for the notes; no for the row 75 and 79 cells in the current tree
- What is wrong: section 4 defines `skel` as the md5 (first 12 hex) of the SQL after removing comments, all whitespace and semicolons, lowercased. Recomputed from the pinned files: row 75's cell is `5a295c494ffc`, but the skeleton is `b3aa4d444af2` and the sha256 prefix is `d1126bcfc585`; the cell matches neither, yet the row note says "§4's skeleton transform over the merged file gives `5a295c494ffc`". Row 79's cell `d3ea9fce042f` is the sha256 of the comment-stripped, whitespace-collapsed text, which is the transform the row 79 note spells out "because §4 names it without defining it"; but `:1628-1630` does define section 4's transform, and it is a different one (the skeleton is `f6fc27eb01a4`). So row 79's `=` compares two values computed under a rule that is not the one the column header cites. Row 42's cell `0f4de301255c` is the file's sha256 prefix, not a skeleton, while the drift paragraph at `:1635-1637` says the column "drifted from that definition at row 93". Rows 73, 74, 76, 77 and 78 reproduce exactly (positive control).
- Evidence: the script described in the method note: row 75 cell `5a295c494ffc` vs skel b3aa4d444af2 vs sha d1126bcfc585 vs collapsed-sha d28623f7bce7; row 79 cell `d3ea9fce042f` equals collapsed-sha, skel f6fc27eb01a4, sha 87030c05fcc6; row 42 cell `0f4de301255c` equals sha 0f4de301255c, skel 4e523779. The current tree's own 2026-11-24 recomputation paragraph reports the same two corrections (b3aa4d444af2 and f6fc27eb01a4), which is independent agreement.
- How to reproduce or confirm: strip `--` comments with a regex, delete `[\s;]+`, lowercase, md5, take 12 hex, for `supabase/migrations/20260828…_customer_order_state_inflight.sql` and `20260903…_operations_alert_email_dispatch.sql`.
- Impact: the fingerprint is the evidence behind each "content-identical" class B claim (`:1631-1633`). Where it does not reproduce, the claim rests on the surrounding prose and the body-hash checks quoted in the same notes, which do reproduce (rows 75 and 79 quote file sha256 prefixes that match). The apply itself is not in question.
- Confidence: confirmed (recomputed); the live-side values in these cells are not checkable offline.
- Suggested fix: direction only. Recompute the three cells and notes with one stated transform, and state the row 42 exception in the drift paragraph.
- Live step implied: none (the live-side half needs a read-only catalog read in Phase 7).
- Fixed since the pinned commit: partly. Current rows 75 and 79 hold `b3aa4d444af2` and `f6fc27eb01a4` (`:1778`, `:1782`) and the new paragraph at `:1689` explains it; but the row 75 note still says the transform gives `5a295c494ffc`, row 79's note still says "§4 names it without defining it", and row 42 and the "drifted ... at row 93" sentence (`:1678`) are unchanged.
- Still present today: partly
- Slice finding: S2-006

### F-DMG-01-023 Rows 57 and 58 quote 32-hex "skel" values that do not reproduce from the repository files

- Severity: low
- Aspect: Documentation truth (X17), evidence standard (§3.2)
- Where: `docs/MIGRATIONS.md:1713` (row 57), `:1714` (row 58); pinned
- Effective: yes
- What is wrong: row 57: "Executable SQL identical to the file (`skel` `0262280dd198` both sides)". Row 58: "(`skel` `89e6adeef95a` both sides)". Section 4's transform over the pinned files gives `822b757e2d37...` and `2d6cddccd85e...`. I also tried skipping the lowercase step, keeping semicolons, stripping only whole-line comments, and hashing the raw file: no variant reproduces either value. Rows 59 and 60, written the same way, do reproduce (their 32-hex values begin with the same 12 hex as the recomputed skeleton). The values are also 32 hex where section 4 defines 12.
- Evidence: Python over `supabase/migrations/20260819…_order_note_length_limit.sql` and `20260821…_order_item_notes.sql`: standard transform md5 822b757e2d37... and 2d6cddccd85e...; four variants each, none equal to the quoted value. Positive control: the same code reproduces rows 59 (`5de875f4a230`) and 60 (`bbe1a916bc9a`). (The two quoted skel values are 32 hex characters in the document; they are shown shortened to 12 characters in this record.)
- How to reproduce or confirm: as above.
- Impact: the "identical both sides" statement for these two applies (the ones the owner asked to see correctly attributed, `:1713`) cannot be re-derived. The body hashes in other notes do reproduce, so this is a record-keeping gap, not a sign the apply was wrong.
- Confidence: confirmed for non-reproduction; the cause (a different input text, for example the live condensed text) is unknown.
- Suggested fix: direction only. Recompute against the file and state which text was hashed.
- Live step implied: none.
- Fixed since the pinned commit: no. Both quoted values are still present in the current tree.
- Still present today: yes
- Slice finding: S2-007

### F-DMG-01-024 Row 76 states the diff against row 72 as "54 lines added and zero removed"; the real diff is 66 added and 1 removed

- Severity: low
- Aspect: Documentation truth (X17)
- Where: `docs/MIGRATIONS.md:1732` (pinned)
- Effective: yes
- What is wrong: "A `diff` of this function body against row 72's shows **54 lines added and zero removed**, so every pre-existing rule is byte-identical". Extracting `order_integrity_watchdog` from the two migrations (from `create or replace function` to the closing `$$;`, 439 and 504 lines) and diffing gives two hunks: 63 lines inserted after line 314 (the R12 and R13 blocks) and one comment line replaced by three comment lines; that is 66 lines added (33 code, 31 comment, 2 blank) and 1 removed. The removed line is the comment "this v1 stays at the approved 11-rule scope", which the new file edits because the scope is now 13 (the file says so in the replacement text). So the conclusion holds for executable code (nothing existing changed) but "byte-identical" and "zero removed" do not.
- Evidence: `diff w72.sql w76.sql` hunks `314a315,377` and `324c387,389`; positive control, the same extraction applied to row 72 against the original watchdog body gives exactly the two `order_type = 'pickup'` lines row 72 claims.
- How to reproduce or confirm: `awk '/create or replace function public.order_integrity_watchdog/{f=1} f{print} f&&/^\$\$;/{exit}'` on both files, then `diff`.
- Impact: none for behaviour. A reader repeating the check gets a different number and may doubt the row.
- Confidence: confirmed.
- Suggested fix: direction only. State the figure measured, or say "no executable line removed".
- Live step implied: none.
- Fixed since the pinned commit: no. The sentence is present at current `:1779`.
- Still present today: yes
- Slice finding: S2-008

### F-DMG-01-025 Row 93 still carries two claims the same file retracts, and row 98 points at a correction row 93 does not contain

- Severity: low
- Aspect: Documentation truth (X17), internal contradiction
- Where: `docs/MIGRATIONS.md:1749` (row 93, `loyalty_earn_snapshot_path`); `:1754` (row 98); the retraction at `:670-750` (status block for `20260921…`)
- Effective: yes
- What is wrong: Row 93 says that calling the function inside an aborted transaction would "fire POS-sync enrolment and change-event emission for food nobody ordered", and that "The only differences are **three string literals**". The status block of the same file retracts both: it calls the first "wrong" (11 of the 12 triggers on `orders` are transactional; only a `nextval` gap survives an abort) and says "It is NOT true that the only changes are three string literals, and the first version of this row said so", adding that "the record now says what was actually done". The row was not changed. Row 98 then writes "(row 93's correction)" for the sequence-number residue, a correction that exists only in the status block.
- Evidence: `docs/MIGRATIONS.md:1749`: "the identifier sets of the old and new bodies are **identical in both directions** ... The only differences are **three string literals**: `'earn'` -> `'earn_pending'` and the reason text." and "calling it, even inside a transaction aborted by a `RAISE`, fires POS-sync enrolment and change-event emission for food nobody ordered". Retraction at `:704-707`: "**It is NOT true that the only changes are three string literals**". Diff of the function body in `20260826…_comp_order_totals.sql` against `20260921…_loyalty_earn_snapshot_path.sql` (comments stripped, `insert_order_from_snapshot`, 98 lines each) shows three changed statements, two of them arithmetic: `set loyalty_points = greatest(0, v_bal_start - v_redeemed + v_earned)` became `greatest(0, v_bal_start - v_redeemed)`, and the redeem row's `v_bal_new - v_earned` became `v_bal_new`, besides the `'earn'` to `'earn_pending'` insert and its reason text.
- How to reproduce or confirm: `sed -n 1749p docs/MIGRATIONS.md | grep -c "three string literals"` prints 1; the same phrase at line 704 is inside the retraction. Extract the function from each migration and diff with comments removed.
- Impact: The ledger row is the one an applier reads as the precedent for "how this apply was verified". It overstates what the identifier-set check proves (it cannot exclude an operator error in the two arithmetic edits) and gives a reader a false reason not to run a rollback-safe probe. No code or data is affected.
- Confidence: confirmed (the diff and both texts are in the tree).
- Suggested fix: Replace the two sentences in row 93 with the corrected wording already written at `:670-750`, or reduce the row to a pointer to that block; make row 98's "row 93's correction" point to the section.
- Live step implied: none.
- Fixed since the pinned commit: no. The row is unchanged at `auditcur3/docs/MIGRATIONS.md:1796`, and the retraction still exists in the current file.
- Still present today: yes
- Slice finding: S3-001

### F-DMG-01-026 The current tree replaced the correct fingerprint cells of rows 79 and 80 and says their derivation "is not recoverable"; the rows' own prose still gives the old values

- Severity: low
- Aspect: Documentation truth (X17), counts and hashes
- Where: pinned `docs/MIGRATIONS.md:1736` (cell 4 and the "The `=` is earned" sentence); current `auditcur3/docs/MIGRATIONS.md:1783` (cell 4), `:1689` (the 2026-11-24 recompute note)
- Effective: no in the pinned tree (row 80 is correct and consistent there); yes in the current tree
- What is wrong: At the pinned commit, cell 4 holds `3109efb9c96a` and the prose says the value is the sha256 (first 12 hex) of the file after stripping `--` comments, collapsing whitespace and trimming, "over the merged repository file and `3109efb9c96a` over the live row's joined statements". I reproduced exactly that value from the file. The current tree's note at `:1689` says rows 75, 79 and 80 held values that "match neither the skeleton nor the sha256 of their files, and how they were computed is not recoverable", and rewrote row 80's cell to `f6bdec587ec8`. Row 80's prose in the current tree was not changed and still quotes `3109efb9c96a` twice, so the cell and its own explanation now disagree, and the "not recoverable" statement is false for this row. Consolidation check, which also covers row 79: the same comment-stripped, whitespace-collapsed sha256 reproduces row 79's old cell `d3ea9fce042f` from `20260903…_operations_alert_email_dispatch.sql` and row 80's old cell `3109efb9c96a` from `20260903…_operations_alert_dispatch_scheduler.sql`, while row 75's old cell `5a295c494ffc` matches no transform tried (collapsed sha256 `d28623f7bce7`). So "how they were computed is not recoverable" is true of row 75 only; for rows 79 and 80 the transform is written in the rows' own notes. The other slice that read this note (the one covering rows 1 to 79, F-DMG-01-022) treats it as an improvement and does not test the "not recoverable" claim.
- Evidence: transform run on `supabase/migrations/20260903…_operations_alert_dispatch_scheduler.sql` (267 lines, sha256 starts `c5dbc10e78fe`): `' '.join(' '.join(re.sub(r'--.*$','',l) for l in lines).split())` then sha256, first 12 hex = `3109efb9c96a`. A different normalisation (drop comment-only and blank lines, keep newlines) gives `f3b63f076591`, so the match is not accidental. `sed -n 1783p auditcur3/docs/MIGRATIONS.md | grep -o 3109efb9c96a | wc -l` prints 2. Consolidation run (pinned tree, Python): row 79 collapsed sha256 `d3ea9fce042f`, skeleton `f6fc27eb01a4`, file sha256 prefix `87030c05fcc6`; row 80 collapsed `3109efb9c96a`, skeleton `f6bdec587ec8`, file sha256 prefix `c5dbc10e78fe`; row 75 collapsed `d28623f7bce7`, skeleton `b3aa4d444af2`, sha256 `d1126bcfc585`. In the current file `grep -o 3109efb9c96a docs/MIGRATIONS.md | wc -l` prints 3 (the note at `:1689` and row 80's prose twice) and `d3ea9fce042f` prints 2.
- How to reproduce or confirm: the one-line transform above, any Python 3; compare with the two cells.
- Impact: A reader who follows the row's own recipe gets a value that no longer matches the cell, and the "not recoverable" note discourages anyone from trying. The fingerprint is a comparison aid only; no apply depends on it now.
- Confidence: confirmed for row 80. Rows 75 and 79 were not checked (outside this slice).
- Suggested fix: Restore `3109efb9c96a` in row 80 (or change the prose to match the new cell) and correct the sentence at `:1689`, after re-testing rows 75 and 79 with the same transform.
- Live step implied: none.
- Fixed since the pinned commit: no. The pinned row was right; the divergence was introduced after the pin (current `:1689` and `:1783`).
- Still present today: yes (introduced after the pinned commit)
- Slice finding: S3-002

### F-DMG-01-027 Rows 80 and 81 end in a dangling fragment

- Severity: low
- Aspect: Documentation truth (X17), dead text
- Where: `docs/MIGRATIONS.md:1736` and `:1737` (last words of the notes cell)
- Effective: yes
- What is wrong: Both rows finish with the bold phrase "**Current latest live version**" and no value, then the closing pipe. It reads as a template line whose value was never filled, and "current latest live version" is a claim that goes stale the day after it is written. Rows 82-99 do not carry it.
- Evidence: `docs/MIGRATIONS.md:1736`: "... **Version NOT aligned** — live carries the apply-time stamp `20260907…` (§9-D). **Current latest live version** |"; `:1737` ends the same way after "`20260908…`".
- How to reproduce or confirm: `sed -n '1736,1737p' docs/MIGRATIONS.md | grep -o 'Current latest live version\*\* |$'` prints twice.
- Impact: None operationally. It is a truncated sentence in the authoritative ledger.
- Confidence: confirmed.
- Suggested fix: Delete the fragment.
- Live step implied: none.
- Fixed since the pinned commit: no (`auditcur3/docs/MIGRATIONS.md:1783-1784` end identically).
- Still present today: yes
- Slice finding: S3-003

### F-DMG-01-028 Row 88's "14 cases" matches no way of counting the paired suite

- Severity: low
- Aspect: Documentation truth (X17), counts
- Where: `docs/MIGRATIONS.md:1744` (row 88, "Coverage: `platform_rollup_suppression_test.sql`, 14 cases"); the same figure at `docs/OPERATIONS_ALERTS_DIGEST.md:173`
- Effective: yes
- What is wrong: The suite has 11 numbered cases (1 to 11, with sub-assertions 1a-1b, 2a-2c, 4a-4b, 8a-8b, 10a-10d, 11a-11c), 13 calls to `operations_alerts_derive`, and 21 `raise exception 'case ...'` assertions. None of those is 14. Every other case count in this slice reproduces (7, 8, 13, 12, 10, 6), which is why this one stands out.
- Evidence: `grep -c "^\s*raise exception 'case" supabase/tests/platform_rollup_suppression_test.sql` prints 21 (the same grep on `alert_recovery_email_pairing_test.sql` finds the labels 1a-10e that row 87 calls 10 cases); `grep -c "operations_alerts_derive(" ...` prints 13; the numbered headings run 1 to 11.
- How to reproduce or confirm: the two greps above.
- Impact: Minor. A recorded count is the kind of figure the ledger asks later readers to recompute, and it cannot be.
- Confidence: confirmed that no obvious counting gives 14; the author's counting rule is unknown.
- Suggested fix: State the counting rule or correct the figure in both documents.
- Live step implied: none.
- Fixed since the pinned commit: no (test file byte-identical in the current tree; `auditcur3/docs/MIGRATIONS.md:1791` and `OPERATIONS_ALERTS_DIGEST.md:173` still say 14).
- Still present today: yes
- Slice finding: S3-004

### F-DMG-01-029 The reconciliation count says 122 rows and names row 122 as the only unapplied one; the table holds 123 rows

- Severity: low
- Aspect: Documentation truth (X17), counts
- Where: `docs/MIGRATIONS.md:1781-1789` (the "Reconciliation check" paragraph), `:1805` ("Rows 89-121 are not described in the narrative")
- Effective: yes at the pinned commit; no in the current tree
- What is wrong: the paragraph says "the rows above detail **122 repository rows, 119 of which carry a live version**" and that row 122 is the one without a version besides rows 8 and 9. It then gives its own method: "every data row between the header and this paragraph, split on whether column 2 and column 5 hold a 14-digit version". Applying that method to the pinned table gives 123 data rows, 119 with both versions; the rows without are 8, 9, 122 and 123. Row 123 was added without updating the paragraph. Line 1805 stops at row 121 although rows 122 and 123 exist.
- Evidence: the count was recomputed with a script over `docs/MIGRATIONS.md` lines 1653-1779 (header at 1652): `data rows 123`, `live 119`, non-live rows 8, 9, 122, 123. The paragraph's own history line records that it is recomputed by hand each time ("it read 121 / 119 when row 121 was marked applied..."). The correction paragraph at `:1791-1803` explains that an earlier stale figure here ("88 repository / 89 live") went unnoticed for thirteen rows.
- How to reproduce or confirm: count rows whose first cell is an integer between the header row and `:1780`, and test cells 3 and 6 for 14 digits.
- Impact: low. The figure is a stated, reproducible check and this is its second known lapse. A reader relying on it for "how many rows are unapplied" gets one too few.
- Confidence: confirmed.
- Suggested fix: recompute when a row is added, or replace the sentence with the script's output. The current tree did the recompute (130 / 128).
- Live step implied: none.
- Fixed since the pinned commit: yes. Current `docs/MIGRATIONS.md:1835` (130 rows, 128 live) and `:1859` (rows 89 to 130).
- Still present today: no
- Slice finding: S4-002

### F-DMG-01-030 "There is no repository-only/UNAPPLIED file (class E is empty)" in the same section as two class E rows; section 6 also says every file is already applied

- Severity: low
- Aspect: Documentation truth (X17), contradiction inside one document
- Where: `docs/MIGRATIONS.md:2208` (and `:2220-2221`, "even though **every one of them is in fact already applied**"); contradicted by `:1778` and `:1779` (class E)
- Effective: yes at the pinned commit; partly in the current tree
- What is wrong: the end of section 5 states, undated, that class E is empty. Two rows of the table 430 lines above are class E at the pinned commit. Section 6's argument that `db push` would replay files "even though every one of them is in fact already applied" has the same fault. Both sentences are carried from 2026-08-07 and 2026-08-22, when they were true, and were not dated or re-checked when the file grew.
- Evidence: `docs/MIGRATIONS.md:2208`: "**There is no repository-only/UNAPPLIED file** (class E is empty). The live-only F-class rows carry no repository file." `:1786`: "row 122 does not, because it is written and **not applied** (class E)".
- How to reproduce or confirm: read `:1778`, `:1779`, then `:2208`.
- Impact: a reader taking the section 5 summary at face value would believe nothing is outstanding. Low, because the dangerous version of this belief (which file is outstanding) is handled in CLAUDE.md section 8, not here.
- Confidence: confirmed.
- Suggested fix: date the sentence ("as of 2026-08-22") or derive it from the table.
- Live step implied: none.
- Fixed since the pinned commit: partly. The text is unchanged at current `docs/MIGRATIONS.md:2262` and `:2274-2275`, but rows 122 and 123 are now class B, so the sentence is true again by accident, not by repair.
- Still present today: partly
- Slice finding: S4-003

### F-DMG-01-031 "Current totals are 107 files / 112 rows" next to a table that records 160 files and 166 live rows

- Severity: low
- Aspect: Documentation truth (X17), counts presented as current
- Where: `docs/MIGRATIONS.md:2200-2203`
- Effective: yes
- What is wrong: the end of section 5 says section 1 carries a 2026-08-22 snapshot (97 files / 103 rows) "superseded by the note directly beneath it, the current totals are **107 files / 112 rows**". Those were the totals on 2026-08-26 or 2026-08-27. The ledger rows 119 to 121 above in the same slice state 158 to 160 files and 164 to 166 live rows, and the repository holds 162 migration files at the pinned commit (`ls supabase/migrations/*.sql | wc -l`). The sentence uses "current" and is not dated, and it points the reader to CLAUDE.md section 8 for the real figure only indirectly.
- Evidence: `docs/MIGRATIONS.md:2201-2203`: "superseded by the note directly beneath it — the current totals are **107 files / 112 rows**". Row 121 (`:1777`): "160 files = 158 applied + 2 superseded (rows 8-9) + **0 unapplied**" and "Live history **165 to 166**".
- How to reproduce or confirm: `ls supabase/migrations/*.sql | wc -l` gives 162 in the pinned tree (169 in the current tree).
- Impact: low. A stale count in a paragraph about stale counts. The same count is in `docs/MIGRATIONS.md` section 1 (outside this slice).
- Confidence: confirmed.
- Suggested fix: remove the number and point to CLAUDE.md section 8, or date it.
- Live step implied: none.
- Fixed since the pinned commit: no. Current `docs/MIGRATIONS.md:2256`.
- Still present today: yes
- Slice finding: S4-004

### F-DMG-01-032 The row 86 narrative says the function reads "38 distinct columns" and, two sentences later, that "all 65" are present

- Severity: low
- Aspect: Documentation truth (X17), contradiction inside one paragraph
- Where: `docs/MIGRATIONS.md:2064-2067`
- Effective: yes
- What is wrong: the narrative for row 86 says "This function reads 38 distinct columns across seven tables ... All 65 are present in live `information_schema` (0 missing)". Row 86 in the table (`:1742`) records that the original text said "38 columns across six tables", that review corrected it on #350 to "65 distinct columns across SEVEN tables", and that a count quoted as evidence must be recomputed from the artifact. The table row and CLAUDE.md section 8 carry the corrected 65; the narrative had "six" changed to "seven" and the 38 left.
- Evidence: `docs/MIGRATIONS.md:2064-2067`: "This function reads 38 distinct columns across seven tables, so one renamed column would have shipped a data-rights endpoint ... All 65 are present in live `information_schema` (0 missing)". `:1742`: "This function reads **65 distinct columns across SEVEN tables**".
- How to reproduce or confirm: grep `38 distinct` in `docs/MIGRATIONS.md`; the migration (`supabase/migrations/20260912…_export_my_data.sql`) is the artifact to recount; I did not recount the 65 here (the later migration `20261014…_export_my_data_payments.sql` redefines the function, so the live function no longer matches the 2026-09-09 figure in any case).
- Impact: low. It is the exact failure the paragraph about review on #350 exists to prevent, left in the document that records the lesson.
- Confidence: confirmed (the contradiction); the right figure is unverified.
- Suggested fix: change 38 to 65.
- Live step implied: none.
- Fixed since the pinned commit: no. Current `docs/MIGRATIONS.md:2118-2121`.
- Still present today: yes
- Slice finding: S4-005

### F-DMG-01-033 Section 6 presents "eight aligned, 60 of 68 files" as current; the repository holds 162 files

- Severity: low
- Aspect: Documentation truth (X17), counts presented as current
- Where: `docs/MIGRATIONS.md:2213-2230`
- Effective: yes
- What is wrong: "Currently **eight** repository versions match ... would still consider the remaining **60 repository files** (68 - 8) unapplied ... it is now **60 against 68**". The 68 is the 2026-08-07 file count; the pinned tree has 162 migration files, so the remaining set is about 154 (by this paragraph's own arithmetic). The ledger table in the same slice marks every applied-since row "Version NOT aligned", so the aligned set is still three July-14 files plus five deletion files, but the unaligned set is not 60. The tail of the paragraph ("the count grows with every migration applied through `apply_migration`") predicts exactly this and then stops updating.
- Evidence: `docs/MIGRATIONS.md:2213-2215`: "Currently **eight** repository versions match live migration-history versions". `:2227-2230`: "it is now **60 against 68**. `db push` gets _more_ dangerous over time". Count of rows in the pinned table whose repository version equals the live version: three (rows 36, 37, 38); the five deletion migrations are not in the table by the ledger's own note.
- How to reproduce or confirm: `ls supabase/migrations/*.sql | wc -l` is 162 in the pinned tree; the eight filenames named in the paragraph all exist there.
- Impact: low, and it understates the danger the section exists to state. The prohibition on `db push` is unaffected.
- Confidence: confirmed for the file count; the aligned count (eight) depends on live history and is unverified.
- Suggested fix: date the figures or compute them; keep the conclusion.
- Live step implied: none.
- Fixed since the pinned commit: no. Current `docs/MIGRATIONS.md:2267-2283`.
- Still present today: yes
- Slice finding: S4-006

### F-DMG-01-034 Section 6 says replaying the refund scheduler migration would re-create and re-activate the worker; the file refuses to run when the job exists

- Severity: low
- Aspect: Documentation truth (X17), claim about code
- Where: `docs/MIGRATIONS.md:2242-2243`
- Effective: yes
- What is wrong: the replay-risk list says "re-running the refund scheduler migration would re-create and re-activate the `payment-refund-worker` cron, defeating the deliberate disable in section 21". The migration (`20260729…_payment_refund_scheduler.sql`) guards against exactly this: a `DO` block raises if a job named `payment-refund-worker` exists. Section 21 says the job was disabled, not removed ("The job row ... retained"), so on Production the replay would abort at that block and, being one transaction, change nothing. The real hazard of a `db push` replay at that file is the abort in the middle of a batch (already listed above it), not a silent re-activation. The statement also contradicts `docs/MIGRATIONS.md:3186` (section 21): "The job row, its `*/5 * * * *` schedule and its command are **retained**".
- Evidence: `supabase/migrations/20260729…_payment_refund_scheduler.sql:101-102`: "SELF-VERIFYING: refuses to apply if a 'payment-refund-worker' cron job already exists, so a re-apply can never create a duplicate schedule." and `:116-121`: `if exists (select 1 from cron.job where jobname = 'payment-refund-worker') then raise exception 'a cron job named "payment-refund-worker" already exists ...'`. The only `cron.schedule` is at `:274`, after the guard. The file is identical in the current tree.
- How to reproduce or confirm: read the two line ranges. I did not execute it: the guard is a plain `raise` inside a `DO` block, which reading settles; running the file would need a clone with pg_cron and a job of that name.
- Impact: low. It is an overstatement that makes the replay look worse than it is in one respect; the conclusion that `db push` is forbidden stands.
- Confidence: confirmed by reading. It would be wrong only if the job were deleted in Production, which section 21 and rows 119 to 121 say it is not.
- Suggested fix: replace the bullet with the actual behaviour (abort at the guard, mid-batch).
- Live step implied: none.
- Fixed since the pinned commit: no. Current `docs/MIGRATIONS.md:2296`.
- Still present today: yes
- Slice finding: S4-007

### F-DMG-01-035 The per-row narrative cites "totals move to N/N+1 above" for rows 77 to 88; no such totals exist above, and the document retracts the 88/89 figure

- Severity: low
- Aspect: Documentation truth (X17), dangling reference
- Where: `docs/MIGRATIONS.md:1832-1839`, `:1848`, `:1853`, `:1869`, `:1885`, `:1908`, `:1917`, `:1946`, `:1980`, `:2023`, `:2058`, `:2101`, `:2129`
- Effective: yes
- What is wrong: each of these says the "totals move to **77/78 ... 88/89** above". The paragraph "above" (the reconciliation check) holds one pair, 122 / 119, measured a different way. The correction at `:1791-1803` says the earlier "88 repository / 89 live" line was a plain row count and "89 live matched nothing in the table and has no recorded derivation", and that it was replaced rather than incremented. So thirteen narrative sentences carry increments of a figure the document itself calls unfounded, and point at a place where it no longer is. `:1848` adds "see row 78 for where they stand now", which sends the reader to a row that holds no totals.
- Evidence: `:1848`: "totals moved to **77/78** at the time — see row 78 for where they stand now." `:2129`: "Class B, so the totals move to **88/89** above." `:1795-1799`: "'88 repository' was a plain row count and '89 live' matched nothing in the table and has no recorded derivation."
- How to reproduce or confirm: grep `totals move` in the pinned and current files (11 single-line hits in the slice; `:1838-1839` and `:1869-1870` are split across lines, and the 81/82 sentence at `:1908` wraps too, which makes 13 in all).
- Impact: low. A reader checking the narrative against the paragraph above finds nothing to check it against.
- Confidence: confirmed.
- Suggested fix: delete the "totals move to" clauses or mark them as the historical pair they were.
- Live step implied: none.
- Fixed since the pinned commit: no. Current `docs/MIGRATIONS.md:1902` onwards (same sentences, same wording).
- Still present today: yes
- Slice finding: S4-008

### F-DMG-01-036 The loyalty-terms gap is narrated as open; it was closed on the day of the apply

- Severity: low
- Aspect: Documentation truth (X17), history presented as current
- Where: `docs/MIGRATIONS.md:1936-1942` (row 82 narrative), `:2016-2020` (row 84 narrative)
- Effective: yes
- What is wrong: row 82's narrative says `offers_loyalty_terms` v2.1 "describes neither channel, and its redemption sentence is now misleading on delivery. That is recorded as an owner action (`OWNER_ACTIONS.md` section 32) rather than fixed in passing". Row 84's says the terms "promise advance notice ... and it is already behind on pickup-only. Expiry is the second item queued behind that one correction". `docs/OWNER_ACTIONS.md` section 32 is titled "CLOSED 2026-09-09 — loyalty terms corrected to v2.2": v2.2 was published at 07:56:15 UTC the same day, stating pickup-only for both earning and redeeming. CLAUDE.md section 8 says the same. Neither passage in this document is marked as superseded, and `docs/MIGRATIONS.md` never mentions v2.2 (grep `v2.2` finds nothing in either tree). The present-tense wording ("is now misleading", "is already behind") is what a reader meets. The pointer does lead to a section that says CLOSED, which softens it.
- Evidence: `docs/MIGRATIONS.md:1936-1942` and `:2016-2020` as quoted; `docs/OWNER_ACTIONS.md` heading "## 32. CLOSED 2026-09-09 — loyalty terms corrected to v2.2".
- How to reproduce or confirm: grep `v2.2` in `docs/MIGRATIONS.md` (no hits); read `docs/OWNER_ACTIONS.md` section 32.
- Impact: low. A reader of the ledger alone would think a live legal document is wrong today. Per PLAN 5.8, history kept on purpose is not stale unless presented as current; here it is in the present tense.
- Confidence: confirmed.
- Suggested fix: add one sentence to each passage ("closed the same day by v2.2, `OWNER_ACTIONS.md` section 32").
- Live step implied: none.
- Fixed since the pinned commit: no. Current `docs/MIGRATIONS.md:1992` and `:2072`.
- Still present today: yes
- Slice finding: S4-009

### F-DMG-01-037 Section 17 said both functions it redefines are SECURITY DEFINER; `operations_alerts_derive` is not

- Severity: low
- Aspect: Documentation truth (PLAN 5.8), security contract stated wrongly
- Where: `docs/MIGRATIONS.md:2821-2824` (current `2895-2897`)
- Effective: no (corrected in the current tree)
- What is wrong: "Two `create or replace function` statements only, both ... preserving the exact prior security contract (SECURITY DEFINER / STABLE / `search_path=public`; grants unchanged)". Only `operations_health_snapshot_internal` is SECURITY DEFINER.
- Evidence: `supabase/migrations/20260723_operations_automation_cron_health.sql:63` `security definer` belongs to the snapshot function; the derive function at line 881 reads `language plpgsql / stable / set search_path = public` with no `security definer`.
- How to reproduce or confirm: `sed -n 881,886p` of that migration.
- Impact: A reader auditing grants and definer functions from this record would count one definer function too many. No exposure.
- Confidence: confirmed
- Suggested fix: Already applied in the current file, which states "`operations_alerts_derive`: STABLE, SECURITY INVOKER ... corrected 2026-11-24".
- Live step implied: none.
- Fixed since the pinned commit: yes (current `docs/MIGRATIONS.md:2897`).
- Still present today: no
- Slice finding: S5-004

### F-DMG-01-038 Section 22 says the test has "15 normalizer assertions"; it has 12

- Severity: low
- Aspect: Documentation truth, counts (PLAN 5.8)
- Where: `docs/MIGRATIONS.md:3284-3285` (current `3357-3358`)
- Effective: yes
- What is wrong: "`supabase/tests/erasure_phone_normalization_test.sql` - 6 cases plus 15 normalizer assertions - reported `ALL CASES PASSED`". Case 0 of the test holds twelve `normalize_ksa_e164` assertions (six positive shapes, six fail-closed shapes). The six numbered cases are right.
- Evidence: `grep -c "FAIL(0)" supabase/tests/erasure_phone_normalization_test.sql` returns 12 in both trees; `grep -c "normalize_ksa_e164("` returns 12 on the same file. The shallow clone has no history, so whether the file ever held 15 is unknown.
- How to reproduce or confirm: the two `grep -c` commands above.
- Impact: A recorded count that does not match the file it describes, in a record whose purpose is evidence. Negligible operational impact.
- Confidence: confirmed that the file has 12 today; the count may have been right at the time of the run (unknown).
- Suggested fix: Correct to 12, or drop the number.
- Live step implied: none.
- Fixed since the pinned commit: no.
- Still present today: yes
- Slice finding: S5-005

### F-DMG-01-039 Section 12 still says the ledger "records the state as of the 2026-07-29 update" and that "this documentation PR" authorizes nothing

- Severity: low
- Aspect: Documentation truth, stale text (PLAN 5.8)
- Where: `docs/MIGRATIONS.md:2476-2479` and `2491-2492` (current `2550-2553` and `2565-2566`)
- Effective: yes
- What is wrong: "This ledger records the state as of the 2026-07-29 update. It must be updated after every approved live migration application", and "No version-alignment action is authorized by this documentation PR." The same file now records applies through November (section 25 onward, rows to 130), so the first sentence is false as a description of the file, and "this documentation PR" refers to a pull request that merged long ago, so the sentence reads as a live statement about an unknown PR. The rule it states (update the ledger after every apply) is still correct.
- Evidence: the quoted lines; `docs/MIGRATIONS.md` section 5 in the current tree is titled "rows 1 to 130".
- How to reproduce or confirm: read section 12 against the current section 5 heading.
- Impact: Low. A reader may think the later sections are not part of the ledger.
- Confidence: confirmed
- Suggested fix: Date-stamp the sentence as history or reword it to "updated after every approved apply; see section 5 for the current count".
- Live step implied: none.
- Fixed since the pinned commit: no.
- Still present today: yes
- Slice finding: S5-006

### F-DMG-01-040 Section 17's "Note on the job allowlist" states present-tense facts that have since changed

- Severity: low
- Aspect: Documentation truth, stale-as-current (PLAN 5.8)
- Where: `docs/MIGRATIONS.md:2837-2841` (current `2910-2914`)
- Effective: yes
- What is wrong: "The card monitors a 5-job allowlist ... The `payment-refund-worker` cron ... is not in that allowlist, so disabling it (section 21) does not register as a health regression." The allowlist in the newest snapshot body now has six jobs (`branch-availability-sweep` was added by `20260820_sweeper_operations_health`), and the refund worker is no longer disabled (see F-DMG-01-007). The advice at the end ("the Operations Health card is not the place to confirm the refund worker's state; query `cron.job` directly") is still sound.
- Evidence: `supabase/migrations/20261016_refund_retry_backoff.sql` snapshot body, `with expected(jobname, ...)` values: six rows ending `branch-availability-sweep`.
- How to reproduce or confirm: `sed -n '/with expected(jobname/,/)$/p'` on that migration.
- Impact: Low; the section is a dated record, but the sentence is written in the present tense.
- Confidence: confirmed
- Suggested fix: Date-stamp it ("at 2026-07-29") or update the count.
- Live step implied: none.
- Fixed since the pinned commit: no.
- Still present today: yes
- Slice finding: S5-007

### F-DMG-01-041 Section 36 quotes sha256 prefixes for two files that have since been edited; only one of the three still matches

- Severity: low
- Aspect: Documentation truth (X17), migration records
- Where: `docs/MIGRATIONS.md:5294-5296` (current 5367-5369); files `supabase/migrations/20260827…_admin_search_phone_normalization.sql`, `supabase/migrations/20260827…_comp_members_by_phone.sql`
- Effective: yes
- What is wrong: "each file was hashed against its merged copy — `18958be51618`, `59a534d72224`, `ab22ecc4807c` — before being sent". Today the sha256 prefixes of the three files are `3c20c8182964`, `c3e17be5afe4` and `ab22ecc4807c`. Only the third equals the quoted value. Commit `e43dfe8` (PR 370, "Remove a live customer phone number from this public repository") edited the first two applied files, replacing a real number in a comment, and its message says "no recorded hash moves". The recorded values were not updated.
- Evidence: `sha256sum` of the two files gives the values above; none of sha256, sha1, md5 or sha512 of the file, with or without the trailing newline, contains the quoted `18958be5…` or `59a534d7…` (tested, the third value is found as the sha256 prefix, so the test method works). `git show e43dfe8` shows the diff to `20260827…_admin_search_phone_normalization.sql` at line 7 (a comment).
- How to reproduce or confirm: compute `sha256sum supabase/migrations/20260827…_*.sql supabase/migrations/20260827…_*.sql` and compare with line 5296.
- Impact: low. The edit was to a comment in an already-applied file, so live state is unaffected, and the quoted values were the apply-time hashes. The cost is the one `CLAUDE.md` section 8 describes: a recorded fingerprint that matches no file looks the same as a tampered file. `docs:check`'s "recorded sha256 matches no file" test does not catch it because these are 16-character prefixes.
- Confidence: confirmed.
- Suggested fix: add a sentence saying the first two fingerprints describe the files as applied, before the 2026-09-14 comment edit, or record both values.
- Live step implied: none.
- Fixed since the pinned commit: no. The files and the line are unchanged at current `docs/MIGRATIONS.md:5369`.
- Still present today: yes
- Slice finding: S6-002

### F-DMG-01-042 Section 33 cites "section 8" for the lazywait-sync deploy-order warning; in this document section 8 is "Approved strategy" and has no such warning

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
- Still present today: yes
- Slice finding: S6-003

### F-DMG-01-043 Section 29 gives the applied text as 304 lines and, a few paragraphs later, as 283 lines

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
- Still present today: yes
- Slice finding: S6-004

### F-DMG-01-044 Section 31 says the item-notes migration calls `order_note_normalized` seven times; it calls it five times (six mentions)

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
- Still present today: yes
- Slice finding: S6-005

### F-DMG-01-045 Section 36 says the comp-by-phone migration adds "four admin RPCs"; it defines three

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
- Still present today: yes
- Slice finding: S6-006

### F-DMG-01-046 Section 28 says migrations 8, 12 and 13 re-emit functions "without re-granting anything"; each issues revoke and grant statements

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
- Still present today: yes
- Slice finding: S6-007

### F-DMG-01-047 Section 28 still says the item-notes migration is "not applied to Production" and that "three actions remain" in OWNER_ACTIONS section 16; both were overtaken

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
- Still present today: yes
- Slice finding: S6-008

### F-DMG-01-048 Section 26 points to a "Production reality check" heading in `PROJECT_STATUS.md` that does not exist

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
- Still present today: yes
- Slice finding: S6-009

### F-DMG-01-049 Section 27's rollback paragraph names the "last definition" of `place_order` and `insert_order_from_snapshot`; a later migration redefines both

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
- Still present today: yes (became wrong after the pinned commit)
- Slice finding: S6-010

### F-DMG-01-050 Section 34's closing "Verification status" subsection describes the work as unrun and unapplied, after the subsection that records it applied and verified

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
- Still present today: yes
- Slice finding: S6-011

### F-DMG-01-051 Section 26's premise "no opening-hours data of any kind" was overtaken by `branch_working_hours` two weeks later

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
- Still present today: yes
- Slice finding: S6-012

### F-DMG-01-052 Section 32 prints a real administrator's full profile id in a public repository, next to an account of acting under that identity without that person's session

- Severity: low
- Aspect: Data (personal data in documents), change control
- Where: `docs/MIGRATIONS.md:4789-4801` (id at 4794-4795; current 4862-4868)
- Effective: yes
- What is wrong: the paragraph says the catalog import was run after setting `request.jwt.claims` "to a **real admin who holds a verified TOTP factor** (`b05de808…`) with `aal: aal2`", and that this "bypassed the AAL2 requirement added on 2026-08-23, on the owner's explicit instruction". The full id of a real account (shown in this record as its first 8 characters only) is in a repository the project's own history describes as public (`e43dfe8`). The plan's rule is to shorten ids to eight characters. The same paragraph records a session-claim substitution used to pass `is_admin()` for a data-writing function: the 16 branches and the catalog changes it made were written under that administrator's identity.
- Evidence: `docs/MIGRATIONS.md:4794-4795`. `grep -rn "b05de808" docs` finds the id only in this paragraph (pinned and current).
- How to reproduce or confirm: the grep.
- Impact: low. A profile id is not credentials and the paragraph is honest; the exposure is the identifier of a real staff account, and the open question is whether any audit row attributes the import to that administrator rather than to the session that ran it (Phase 7 or the importer's own logging; not checked here).
- Confidence: confirmed that the id is present; unknown whether any audit trail misattributes the action.
- Suggested fix: shorten the id to eight characters.
- Live step implied: none for the text. A history rewrite to remove the id is an owner decision under `CLAUDE.md` section 5, as `e43dfe8` itself says for the earlier number.
- Fixed since the pinned commit: no (current 4868).
- Still present today: yes
- Slice finding: S6-013

### F-DMG-01-053 Section 40 repeats the count that row 76 retracts: "63 of 65 orders are `payment_method='cash'`"

- Severity: low
- Aspect: Documentation truth, claims about live data
- Where: `docs/MIGRATIONS.md:5599-5602`; current tree `:5672-5675`. Retraction at `:1732` (row 76) and `docs/ORDER_INTEGRITY_WATCHDOG.md` (current `:141-157`).
- Effective: yes
- What is wrong: section 40 says "**63 of 65 orders are `payment_method='cash'`**, therefore `payment_status='pending'` with `paid_at` NULL for their whole life". Row 76 says this attributes the count to the wrong column: `payment_status='pending'` is 63, `payment_method='cash'` is 61, and both paid orders are themselves cash-method comped orders, "so cash does **not** imply pending". The section's "therefore" is the inference row 76 shows is false.
- Evidence: `:5599-5601` as quoted; `:1732`: "it says *\"63 of 65 orders are `payment_method='cash'`\"*, attributing the count to the wrong column. Live: `payment_status='pending'` is **63**; `payment_method='cash'` is **61**".
- How to reproduce or confirm: read the two passages. The live counts are a Phase 7 check.
- Impact: small. The rules the section justifies key on `payment_status is distinct from 'paid'`, so the design is unaffected; only the stated reason is wrong. A reader who trusts the section would think "cash order" and "unpaid order" are the same set.
- Confidence: confirmed that the document disagrees with itself; the live figures are as recorded in row 76 (unverified here).
- Suggested fix: change the column in the sentence, or add a one-line pointer to row 76's correction.
- Live step implied: none.
- Fixed since the pinned commit: no.
- Still present today: yes
- Slice finding: S7-003

### F-DMG-01-054 Section 43 says `20260826…_comp_order_totals.sql` added the two comp columns; they were added by `20260826…_comp_members.sql`

- Severity: low
- Aspect: Documentation truth (claim about code)
- Where: `docs/MIGRATIONS.md:5879-5880`; current tree `:5952-5953`. Source of the error: header of the applied migration `supabase/migrations/20260922…_orders_comp_columns_customer_grant.sql:14-15`.
- Effective: yes
- What is wrong: the section says "`20260826…_comp_order_totals.sql` added `orders.is_comped` and `orders.comp_discount_amount` and granted neither." The columns are created in `20260826…_comp_members.sql`. `20260826…_comp_order_totals.sql` only reads, stamps and returns them. The conclusion ("granted neither") is right for both files.
- Evidence: `supabase/migrations/20260826…_comp_members.sql:125-129`: `add column if not exists is_comped boolean not null default false;` and `add column if not exists comp_discount_amount numeric(10,2) not null default 0`. `grep -n "add column" supabase/migrations/20260826…_comp_order_totals.sql` finds no `is_comped`; its references to the columns are at `:29`, `:392`, `:765-766`, `:804`, `:823-824` (stamping and returning). Both files are identical in the pinned and current trees.
- How to reproduce or confirm: the two `grep` commands above.
- Impact: the postmortem section for a customer outage points a future investigator at the wrong migration. Small, but this is the section that explains why the grant was missing.
- Confidence: confirmed
- Suggested fix: name `20260826…_comp_members.sql` as the file that added the columns, and note that the applied grant migration's header carries the same slip and was left unedited on purpose.
- Live step implied: none.
- Fixed since the pinned commit: no.
- Still present today: yes
- Slice finding: S7-004

### F-DMG-01-055 Section 51 is headed APPLIED but its body still reads as a pending migration, and section 52 calls it "still unapplied"

- Severity: low
- Aspect: Documentation truth, internal contradiction
- Where: `docs/MIGRATIONS.md:7047` (heading), `:7050-7054` (applied note), `:7056-7057` ("**Written 2026-11-09, validated, awaiting owner approval.**"), `:7151-7152` ("**Applying it is a §5 action, named by version.** Afterwards, re-read the advisors: expect 0011 at 0, 0028 at 1 and 0029 at 85."), and section 52 at `:7163-7164` ("§51's file is **still unapplied**"). Current tree: add 73.
- Effective: yes
- What is wrong: the heading and the first paragraph say section 51 was applied 2026-11-13 12:57:02 UTC (row 109). The next paragraph still says awaiting approval and the last says applying it is a future action. Section 52, written on 2026-11-11, correctly said "still unapplied" on that day, but is presented in present tense and was not amended when section 51 was applied two days later. The first paragraph partly mitigates this by saying "The advisor counts predicted below were not re-read", which is honest, but the "awaiting owner approval" sentence has no matching "superseded" note, unlike every other applied section in this file.
- Evidence: the quoted lines.
- How to reproduce or confirm: read `:7047-7057` and `:7151-7152`.
- Impact: low. A reader gets a clear signal from the heading; the harm is a document that argues with itself, which the plan's lens 5.8 asks to be recorded. History kept on purpose is not stale, but here the stale sentences are not labelled as history.
- Confidence: confirmed
- Suggested fix: change the two sentences to past tense or prefix them "As written before the apply:", as section 52 does at `:7202+` ("The description below is as written before the apply").
- Live step implied: none.
- Fixed since the pinned commit: no.
- Still present today: yes
- Slice finding: S7-005

### F-DMG-01-056 Three counts in the slice do not agree with other text in the same file or with the repository

- Severity: low
- Aspect: Documentation truth, numbers
- Where: (a) `docs/MIGRATIONS.md:6008-6009` against `:6781-6783`; (b) `:5965-5966` against `:6597` and, outside the slice (read only to resolve the cross-reference), `:7206` and `:4781`; (c) `:6616-6621` against `:6610-6611`. Current tree: add 73.
- Effective: yes
- What is wrong: 
  - (a) Section 44 says "8 of its 11 `service_role` expectations do not describe Production" in `supabase/tests/operations_alerts_digest_test.sql`. Section 49 says "8 of the 13 `\"svc\"` expectations" and "all 13 are `svc=true`". The suite holds 13 entries in its matrix (`:70-82`), and held 13 at both commits in its history (`git show 0abfcdd:...` and `182f670:...`: `grep -c '"svc"'` is 13 each). The "11" is wrong.
  - (b) Section 44 says "**144 `product_variants` rows**" while section 48 says "147 variants (144 active)" and section 52 says "147 tiers, 144 active". The 144 in section 44 is the active count, called rows.
  - (c) The reconciliation in section 48 says 140 files, 145 rows, one unapplied, three files that match live rows under other names and five live names without a file. By the plain reading that is 140 - 1 - 3 = 136 same-name files, plus 3 renamed, plus 5 file-less = 144 live rows, not 145. The sentence may use "three" and "five" with an overlap the text does not state (CLAUDE.md section 8 speaks of two superseded July files, not three), so this is suspected, not confirmed.
- Evidence: as quoted above; the history check for (a) was run in the current checkout.
- How to reproduce or confirm: (a) `grep -c '"svc"' supabase/tests/operations_alerts_digest_test.sql` gives 13; (c) needs the live history list, which is a Phase 7 step.
- Impact: low. These are figures offered as evidence and nobody acts on them, but the file's own rule is that "a count quoted as evidence has to be recomputed from the artifact".
- Confidence: confirmed for (a) and (b); suspected for (c), settled by the live migration list
- Suggested fix: correct 11 to 13; say "144 active of 147"; restate the (c) reconciliation with the overlap explicit.
- Live step implied: (c) a read-only live read of `schema_migrations`.
- Fixed since the pinned commit: no.
- Still present today: yes
- Slice finding: S7-006

### F-DMG-01-057 Editorial defects: one paragraph is duplicated, and three section openings run a new paragraph into the last one

- Severity: low
- Aspect: Documentation quality
- Where: `docs/MIGRATIONS.md:6919-6922` and `:6924-6927` (identical paragraph twice, section 50); `:6040-6041` (section 45: "...The description below is kept as written. The second of what became four files. It is the one that makes §44 mean anything" with the old text spliced onto the apply note, no break); the same splice pattern at `:5952-5954` (section 44) and `:6213-6217` (section 46); stray double blank lines at `:5941-5942` and `:7048-7049`. Current tree: add 73.
- Effective: yes
- What is wrong: "It adds `app_settings.admin_push_enabled`, an `admin_push_outbox` queue, two bilingual copy composers, an enqueue trigger on each of the two closure audit tables, claim/finalize RPCs, an HMAC signature verifier, a pg_cron driver and the job that runs it." appears twice in a row. The "kept as written" notes in sections 44 to 46 are run into the original first sentence instead of being set apart, so "The second of what became four files" reads as part of the apply note.
- Evidence: the quoted lines.
- How to reproduce or confirm: read the line ranges.
- Impact: reading friction only.
- Confidence: confirmed
- Suggested fix: delete one copy; put a paragraph break and a "Written before the apply:" label at each splice.
- Live step implied: none.
- Fixed since the pinned commit: no.
- Still present today: yes
- Slice finding: S7-007

### F-DMG-01-058 Section 57 still says the online path is "frozen under CLAUDE.md §6", after §6 lifted the freeze, and describes as future a line cap that section 55 had already added

- Severity: low
- Aspect: Documentation truth (X17)
- Where: `docs/MIGRATIONS.md:8080-8094` (section 57); against `CLAUDE.md:56-66, 107-109` (pinned) and `docs/MIGRATIONS.md:7874-7890` (section 55); same sentence in `docs/OWNER_ACTIONS.md:5036-5042`
- Effective: yes
- What is wrong: line 8080 says "The online checkout-session path is frozen under CLAUDE.md §6, and this file leaves it exactly as it is", and line 8085-8086 that a CHECK "changes frozen payment behaviour even while it is dormant". `CLAUDE.md` §6 now reads "Payments — Moyasar is the provider (owner decision, 2026-11-11)": "The freeze recorded below no longer applies to repository work that keeps Moyasar the only provider" and "Superseded 2026-11-11: the freeze below is kept as history". The section was written on 2026-11-12, a day after that. Lines 8090-8092 say the payment change "must refuse such a snapshot before any charge" before online payment is enabled; section 55 (lines 7874-7890) records that this was done in `begin_session_attempt` with 23514 `order_items_quantity_max`, and it is applied (ledger row 115). The two sections written the same day disagree about whether that work is pending, and one of them cites a freeze that no longer exists. The reason given for placing the cap in the cash wrapper rather than in a table CHECK remains sound (a CHECK would bind `insert_order_from_snapshot`), but "frozen" is no longer the reason.
- Evidence: line 8080-8082: "**The online checkout-session path** is frozen under CLAUDE.md §6, and this file leaves it exactly as it is." Line 8090-8092: "Before online payment is enabled, the payment change must refuse such a snapshot before any charge, and can add the table CHECK then." `CLAUDE.md:107`: "**Superseded 2026-11-11: the freeze below is kept as history.**" `docs/MIGRATIONS.md:7874-7877`: "The 2026-11-12 line cap … `begin_session_attempt` refuses a snapshot line of more than 50 of one item with 23514".
- How to reproduce or confirm: read the three passages in order.
- Impact: a reader is told that payment code is frozen and that a refusal of oversized online lines is still to be written; neither is so. An agent that believed the freeze would refuse legitimate payment work under rule §5/§6, or would re-implement the cap.
- Confidence: confirmed
- Suggested fix: direction only. Replace "frozen under §6" by the real reason (the CHECK would bind the post-capture snapshot insert) and point to section 55 for the payment-side cap.
- Live step implied: none
- Fixed since the pinned commit: no. Unchanged at current `docs/MIGRATIONS.md:8153-8167`; the same wording is at current `docs/OWNER_ACTIONS.md` (copied from this section).
- Still present today: yes
- Slice finding: S8-002

### F-DMG-01-059 Section 55 records the payment row as "enabled" on 2026-11-11, a reading `CLAUDE.md` calls wrong

- Severity: low
- Aspect: Documentation truth (X17), payments
- Where: `docs/MIGRATIONS.md:7679-7681` (section 55); against `CLAUDE.md:96` and `:102` (pinned), current `CLAUDE.md:105` and `:111`
- Effective: yes
- What is wrong: section 55 says "What it fixes, measured live 2026-11-11. Read-only, with the payment row at provider `moyasar`, enabled, mode `test`". `CLAUDE.md` records that the row was last written at 10:55:54 UTC that day (the write that disabled it) and that the read calling it "enabled" came after 10:56, so it "was wrong on this point" and was "**wrong when written**". The migration record repeats the faulty reading as a measurement and was never corrected, although it is the record of the apply that touched the payment card's `configured` logic. Online card payments were off.
- Evidence: `docs/MIGRATIONS.md:7681`: "Read-only, with the payment row at provider `moyasar`, enabled, mode `test`:". `CLAUDE.md:102`: "the payment row is provider `moyasar`, enabled, mode `test` (**wrong when written**: the row's last write, which disabled it, is 10:55:54 UTC, and this read came after 10:56);".
- How to reproduce or confirm: compare the two passages. The live fact itself is a Phase 7 check (one catalog read of the `integration_settings` payment row's `enabled` and `updated_at`).
- Impact: the migration ledger, which says it is the record of live state, gives a reader the impression that card payments were enabled on 2026-11-11; no action follows from it, but it contradicts the governing document on a payment fact.
- Confidence: confirmed that the two documents disagree; the true live value at the time is unknown to me (live read, not made).
- Suggested fix: direction only. Correct the word in place with a dated note, as `CLAUDE.md` did.
- Live step implied: none
- Fixed since the pinned commit: no (current `docs/MIGRATIONS.md:7754` is identical, and current `CLAUDE.md:111` still says the reading was wrong).
- Still present today: yes
- Slice finding: S8-003

### F-DMG-01-060 Section 55 says the buggy trim set is "still used" in `address_description_is_usable`, which section 57 and ledger row 111 had fixed 43 minutes before section 55 was applied

- Severity: low
- Aspect: Documentation truth (X17)
- Where: `docs/MIGRATIONS.md:7808-7814` (section 55); against `:8037` (section 57) and ledger row 111
- Effective: yes
- What is wrong: section 55 lists two places where the `E' \t\n\r\f\v'` trim set "is still used … this file does not touch": the email card of the health snapshot, and `address_description_is_usable` ("trims a lowercase v from either end of a delivery landmark, so `villa` measures 4 and is refused"). The second was fixed by `20261005…` (section 57: `E' \t\r\n\f\x0B'`, `'villa'` now accepted), applied 2026-11-13 16:43:01 UTC; section 55's migration was applied at 17:26:09 UTC the same day. The ledger row 111 records "`address_description_is_usable('villa')` true" live. Only the email card (`host`, `from_email`) still uses the broken set. The statement was true when written on 2026-11-11 and is false now, in a section that is labelled APPLIED.
- Evidence: `docs/MIGRATIONS.md:7810-7812`: "`address_description_is_usable` (`20260802…`). It trims a lowercase v from either end of a delivery landmark, so `villa` measures 4 and is refused (measured on the local chain)." Section 57 table, line 8037: "`address_description_is_usable` trims `E' \t\r\n\f\x0B'` … `E'\v'` is the letter v, so `'villa'` trimmed to `'illa'` and was refused". Code: `20261005…_server_input_bounds.sql:336-337` uses `\x0B`; the email card still uses `\v` at `20261016…_refund_retry_backoff.sql:1761-1762` (positive control for the search `grep -rnF "\v'" … | grep -F "E'"`, which also lists the older definitions).
- How to reproduce or confirm: the grep above, in either tree.
- Impact: an operator or agent reading section 55 would believe the delivery landmark bug is still open and might try to fix it again. The email-card residue is recorded in the same list (line 7809), so it is not lost; its practical effect is small (a `host` or `from_email` made only of the letter v would read as blank).
- Confidence: confirmed
- Suggested fix: direction only. Amend section 55's second bullet to say the landmark function was fixed by section 57, leaving the email card as the one place that remains.
- Live step implied: none for the document; a migration only if the email-card residue is fixed later.
- Fixed since the pinned commit: no. The email card still uses `\v` in the current tree (`20261016……:1761-1762`) and the document is unchanged (current `:7881-7887`).
- Still present today: yes
- Slice finding: S8-004

### F-DMG-01-061 Sections 54 to 58, 60 and 63 keep their "awaiting owner approval" status lines and imperative "Applying it" steps under an APPLIED heading, with no marker that they are pre-apply text

- Severity: low
- Aspect: Documentation truth (X17), change control (X18)
- Where: `docs/MIGRATIONS.md:7583-7584, 7645-7646` (section 54); `:7659-7660, 7737-7739, 7908-7917` (55); `:7926-7927, 7939-7944, 7991-7999` (56); `:8011-8012, 8149-8159` (57); `:8168-8169, 8290-8297` (58); `:8408-8409, 8559-8567` (60); `:8730-8731, 8770-8776` (63)
- Effective: yes
- What is wrong: sections 52 and 53 mark their old description with "**The description below is as written before the apply.** It is kept because its reasoning is the point." Sections 54 to 58, 60 and 63 do not. Each opens with a paragraph that says APPLIED, then, a few lines later, "**Written 2026-11-11, validated, awaiting owner approval.**" and later present-tense facts about the pre-apply world: "The live `payment-initiate` (v8, deployed 2026-07-13) still calls both functions" (7941), "the Moyasar file is still unapplied unless it was applied on its own approval" (8297), "20260824… still sorts ahead of every outstanding file" (7737-7738), and a numbered "Applying it" list. In section 55 the list's step 1 is "Apply `20260824…` by name", although that file was applied first (row 114), and line 7727-7728 of the same section says a later apply of it "would silently put the unguarded body back". An operator who follows section 55's list as a current runbook, or an agent that treats "awaiting owner approval" as live, is being steered toward a Production write that would revert a guarded function. It remains an owner-approval action (CLAUDE.md §5), which limits the harm, and sections 59, 61 and 62 were rewritten so that status and history read correctly, so the inconsistency is within this slice.
- Evidence: line 7926-7927: "`20261004…_drop_tap_payment_rpcs.sql`. **Written 2026-11-11, validated, awaiting owner approval.**" directly after "**APPLIED 2026-11-13 17:45:00 UTC** … `tap_begin_%` functions: 0." Line 7910-7912: "1. Apply `20260824…` by name. … 2. Apply `20261003…` by name, after re-hashing the merged copy." Line 7993-7994: "1. Confirm that the Moyasar-only `payment-initiate` is deployed: `list_edge_functions` shows a version newer than v8."
- How to reproduce or confirm: read each section's first thirty lines and its "Applying it" list; compare with sections 52/53 and with the "APPLIED" paragraph at the head of each.
- Impact: a stale status can be read as current by a person or agent that stops at the middle of a section; low because every one of these sections opens with an unmistakable APPLIED paragraph and ledger rows 104-117 carry the facts.
- Confidence: confirmed
- Suggested fix: direction only. Use the section 52/53 marker consistently, or turn "Applying it" into "How it was applied".
- Live step implied: none
- Fixed since the pinned commit: no (slice unchanged in the current tree; current lines are these plus 73).
- Still present today: yes
- Slice finding: S8-005

### F-DMG-01-062 Section 68 says the snapshot migration "carries the same six `\u` escapes"; it carries 25

- Severity: low
- Aspect: Documentation truth (X17)
- Where: `docs/MIGRATIONS.md:9725-9727` (section 68); contradicted by `:9109` (section 65) and `:8986-8988`
- Effective: yes
- What is wrong: section 68 describes `20261016…` (refund back-off) as carrying "the same six `\u` escapes as `20261013…`, all inside the health snapshot's payment configuration read". Section 65 states the snapshot carries 25 `\u` escapes, 20 at or above U+0020 and five control characters. The count matters because the section tells the approver how the apply transport changes the stored body.
- Evidence: `docs/MIGRATIONS.md:9726`: "`\u` escapes as `20261013…`, all inside the health snapshot's payment configuration read (see the post-image table)". `docs/MIGRATIONS.md:9109`: "The snapshot carries 25 `\u` escapes." Command: `grep -o '\\u[0-9a-fA-F]\{4\}' supabase/migrations/20261016…_refund_retry_backoff.sql | wc -l` returns 25, the same for `20261013…`; the escapes sit on three consecutive lines (1581-1583 and 1402-1404) inside one `E'...'` whitespace list. The stored lengths in section 68's own table, 50 878 as written against 50 778 as stored, differ by 100 = 20 escapes times 5 characters, which agrees with 25 escapes (20 decoded, 5 control characters left as written) and not with six. A search term check: the same grep found the known positive in `20261013…`.
- How to reproduce or confirm: the command above, in the pinned worktree; compare the two table rows at `:9810-9811`.
- Impact: low. The decoded-length figures in the same section are right, so an approver who follows the hashes is not misled; one who follows the count would expect a different decoded length.
- Confidence: confirmed
- Suggested fix: direction only: state 25 (20 decoded, 5 left as written), or point to section 65's sentence.
- Live step implied: none
- Fixed since the pinned commit: no (the sentence is identical in the current tree at `docs/MIGRATIONS.md:9799`)
- Still present today: yes
- Slice finding: S9-002

### F-DMG-01-063 Section 64's title and body present "a cancelled order is never refunded automatically" as standing; section 70 reverses it and section 64 never says so

- Severity: low
- Aspect: Documentation truth (X17), contradictions between sections
- Where: `docs/MIGRATIONS.md:8778` (title), `:8827-8830`, `:8866-8867` (PG-13 left to the owner); reversed by `:10049-10101` (section 70); no `§70` reference anywhere in `:8778-8975`
- Effective: yes
- What is wrong: the section 64 title says a cancelled order is "never resent, sent, refunded automatically or paid". Since `20261018…` (section 70, live from 2026-11-19 05:17 UTC) a paid card order that is cancelled is enrolled for an automatic refund with reason `order_cancelled`. Section 64's own suite had a case pinning the opposite ("a cancelled order is refunded by hand, never automatically", CASE 13), which section 70 records it changed on purpose. Section 64 keeps the history text correctly ("kept as it was written"), but its title and the ledger-style heading are read as the current rule, and nothing in the section points forward to section 70. The PG-13 decision it lists as the owner's is made in section 70 (`:10054`, "do the auto refund").
- Evidence: `docs/MIGRATIONS.md:8778`: `## 64. A cancelled order is never resent, sent, refunded automatically or paid — APPLIED 2026-11-14`. `:10146-10152`: "`cancelled_orders_guard_test.sql` CASE 13 pinned 'a cancelled order is refunded by hand, never automatically'. It was changed deliberately". `sed -n 8778,8975p docs/MIGRATIONS.md | grep -c '§70\|20261018'` returns 0 (the search term was validated: the same grep over 10049-10197 finds both). The same title is repeated in `docs/OWNER_ACTIONS.md:5287` (other package).
- How to reproduce or confirm: read the title, then section 70's "What it changes".
- Impact: low. Section 70 follows within the same document and says what changed; the operator step "stop refunding cancelled orders by hand" is in `docs/OWNER_ACTIONS.md` section 61, so the double-refund risk is covered where the steps are. The title still reads as a present-tense rule that is no longer true for paid card orders.
- Confidence: confirmed
- Suggested fix: direction only: a one-line "partly superseded by section 70" note under the heading, or a title that names what the file does (the claim and enrolment guards).
- Live step implied: none
- Fixed since the pinned commit: no (title unchanged at `docs/MIGRATIONS.md:8851` in the current tree)
- Still present today: yes
- Slice finding: S9-003

### F-DMG-01-064 Claims in this slice that I checked and found true (recorded so the consolidator does not re-check them)

- Severity: info
- Aspect: Documentation truth (X17)
- Where: `docs/MIGRATIONS.md:1449-1454`, `:1475-1492`, `:1500-1531`, `:1541-1567`, `:1654-1735`
- Effective: yes
- What is wrong: nothing; this is the positive record.
- Evidence: 
  - Live versions in the "Earlier applications" list (`:1447-1454`) equal rows 39 to 46 exactly, and the cited section numbers (13, 14, 15, 16, 20) exist with matching titles.
  - Section 4 arithmetic: `8+54+3+3 = 68` and `8+54+3+5 = 70` (`:1554-1555`); class C rows are 10, 32, 34 and class A rows 36 to 38 (+5 unlisted), matching `:1591-1593` and `:1582-1589`; the 39 live rows at 2026-07-14 (`:1503`) equal 36 live-versioned rows of 1 to 38 plus the three F rows.
  - 19 of the 20 squash hashes cited in rows 39 to 79 resolve in the pinned checkout with the stated PR number (c6579e6 #67, 4c3d0bd #71, 411c7c9 #73, 91c11b7 #75, 06c9bb0 #85, aff65ce #222, 0eeb66d #231, b36e7d8 #256, fa0faf8 #269, 47f18f2 #272, c4b46c1 #275, 1837ca6 #281, 32a6f42 #287, d763d79 #286, f7515e5 #205, 14da59f #300, 44a27cf #301, fc3d76a #313, e36fff1 #112); `5d39c64` (row 79, #328) does not resolve in this shallow checkout: unknown. Row 75's claim that `f7515e5` introduced `20260813…_manual_only_pos_resend.sql` and the TypeScript change together is true (`git show --stat`).
  - File facts: row 44 (33198 bytes, sha256 c86412dd413e), row 57 (182 lines), row 58 (833), row 59 (572), row 60 (798), row 72 (474 lines, 24857 bytes, sha 0298a4d9294f), row 76 (553 lines, 29639 bytes), row 77 (231, 11363), row 78 (90, 4999, two executable statements), row 79 (805, 37166), and every quoted sha256 prefix in rows 72 to 79; row 75's "54-line header" is 54 comment lines before the first statement.
  - Code facts: cron names and schedules (rows 39, 43, 46, 55); row 47's two functions; row 64's two partial unique indexes; row 65's six columns and `grant select (profile_id, is_active)`; row 71's 6-argument drop and 7-argument create; row 73's 5242880-byte limit, MIME list and three policies; row 74's two SECURITY DEFINER, `is_admin()`-gated functions and `for update`; row 76's R12 and R13 scoped to `('syncing','blocked')`; row 77's table, two new functions, 13-argument `otp_begin_send` and `pg_advisory_xact_lock(hashtext(...))`; row 79's two added settings columns, three outbox columns, `operations_alert_outbox_v2_dispatch`, three redefined and four created functions; row 63's 23 executable `raise exception` lines (24 raw, one in a comment).
  - Section 2 safety rules agree with `CLAUDE.md` sections 2, 5 and 8.
- How to reproduce or confirm: commands as in the method note.
- Impact: none.
- Confidence: confirmed, except the one hash noted unknown.
- Suggested fix: none.
- Live step implied: none.
- Fixed since the pinned commit: not applicable (nothing to fix).
- Still present today: not applicable (positive record, nothing wrong)
- Slice finding: S2-009

### F-DMG-01-065 Rows 98 and 99 record a thinner approval trail than rows 80-97, against the file's own "each on its own approval" rule

- Severity: info
- Aspect: Change control (X18), record quality
- Where: `docs/MIGRATIONS.md:1754` (row 98), `:1755` (row 99)
- Effective: yes
- What is wrong: Rows 80-97 quote the owner's instruction naming the file by version ("apply 20260…"). Row 98 quotes "do the required migrations", "given against a list naming each file by version", and still calls the target "named explicitly". Row 99 says only "on explicit owner approval" and quotes nothing. `CLAUDE.md` §5 says approval for one action is not blanket approval for later ones, and the file's own section 48 (`:6571-6573`) says the four applications were "each named by version, one call per file". The record is consistent with a per-file approval, but cannot show it for these two rows.
- Evidence: `docs/MIGRATIONS.md:1754`: "on explicit owner approval (\"do the required migrations\", given against a list naming each file by version)"; `:1755`: "on explicit owner approval, via MCP `apply_migration`, **one call, target named explicitly**."
- How to reproduce or confirm: read rows 97, 98, 99 side by side.
- Impact: An after-the-fact reviewer cannot tell from the ledger whether rows 98 (the money-path step) and 99 had their own approvals. Nothing indicates one was missing.
- Confidence: likely a recording gap, not a control failure; the conversation that gave the approval is not in the repository.
- Suggested fix: Record the approval wording for row 99, and for row 98 say whether the list was approved as a set or per file.
- Live step implied: none.
- Fixed since the pinned commit: no (unchanged at `auditcur3/docs/MIGRATIONS.md:1801-1802`).
- Still present today: yes
- Slice finding: S3-005

### F-DMG-01-066 One commit named as a measurement basis cannot be resolved in the pinned repository

- Severity: info
- Aspect: Documentation truth (X17), unverifiable reference
- Where: `docs/MIGRATIONS.md:1796` ("Measured against `c0f9c33`")
- Effective: unknown
- What is wrong: the correction paragraph says the table at `c0f9c33` held 88 data rows with 86 live versions. `git cat-file -t c0f9c33` in the audit worktree fails ("Not a valid object name"), while the other nine commit hashes this slice names all resolve. The repository may have been squashed or the object is not in this clone. I could not recompute the 88 / 86 figure, so the correction's evidence stands unverified, though its conclusion (the old figure was wrong) is independently supported by the table.
- Evidence: `git -C <auditplan> cat-file -t c0f9c33` returned "fatal: Not a valid object name c0f9c33".
- How to reproduce or confirm: run the same command in a full clone.
- Impact: none beyond a reference that cannot be followed from this checkout.
- Confidence: suspected; a full clone would settle it.
- Suggested fix: none needed if the object exists upstream.
- Live step implied: none.
- Fixed since the pinned commit: unknown; the sentence is unchanged in the current tree.
- Still present today: unknown (needs a full clone)
- Slice finding: S4-010

### F-DMG-01-067 Section 39 explains the in-flight defect by a 5-second `SYNC_TIMEOUT_MS` and never says the cut was reverted; the code is at 11 seconds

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
- Still present today: yes
- Slice finding: S6-014

### F-DMG-01-068 Claims in the slice that are about live state or outside the tree and were not verified

- Severity: info
- Aspect: Documentation truth, Phase 7 hand-off
- Where: throughout; main groups below.
- Effective: unknown
- What is wrong: nothing is known to be wrong. These claims cannot be checked from the repository, so they are handed to the live phase or marked unknown. They were not queried because this audit may not touch Production.
- Evidence: not available from the tree.
- How to reproduce or confirm: Not reproducible from the tree. Phase 7: catalog and aggregate reads only (history rows, grants, cron job rows, function body hashes), as the plan allows; no customer rows.
- Impact: none stated.
- Confidence: suspected (nothing is known to be wrong; the claims are unverified offline and a Phase 7 catalog read settles each)
- Suggested fix: none. Re-check in Phase 7 with catalog and aggregate reads only.
- Live step implied: Phase 7 read-only comparison.
- Items: 
  - section 42 (`:5699-5794`): live `idx_scan` counts 45,808 and 34,622, the 66-row `orders` count, index count 18 to 16, the quoted query plan, advisor result "0 ERROR";
  - section 43 (`:5808-5834`, `:5887-5891`): grants 25 to 27, the 73 orders, 5 comped, 12 profiles; history 140 to 141; TestFlight builds 22, 23 and 24 and their dates; the deployed web bundle containing the two columns; PR numbers 391 and 269;
  - sections 44 to 48: pre-image hashes and lengths of `place_order` and `compute_order_snapshot` (`:6078-6079`, `:6184-6186`), the `md5(prosrc)` values at `:6274-6275` and `:6366-6368`, the live `anon` ACL residue on `branch_modifier_availability` at `:5994`, and the section 48 table of versions and history counts;
  - sections 49 and 50: Vault secret creation, cron job 11, tick durations of 15 ms and 5 ms, the ten stored-body hashes (`:6892-6903`), `push_devices` at 5 rows;
  - sections 51 and 52: advisor counts, the 230-second connector timeout, the three apply attempts and their times, PR #424 merging 95 seconds later, the 144 tiers seen as `anon`.
- Fixed since the pinned commit: not applicable (live state).
- Still present today: unknown (live state, Phase 7)
- Slice finding: S7-008

### F-DMG-01-069 Layout inconsistencies in the slice: double blank lines after headings, unwrapped paragraphs, and section order that does not follow file-name order

- Severity: info
- Aspect: Documentation quality
- Where: `docs/MIGRATIONS.md:7576-7577, 8003-8004, 8402-8403, 8723-8724` (two blank lines after the heading); `:8575, 8636, 8655, 8711, 8733, 8768` (single physical lines of 150 to 700 characters where the rest of the file wraps near 80); `:8299, 8401` (section 59 for file `20261008…` before section 60 for `20261007…`)
- Effective: yes
- What is wrong: these sections were edited in place after the fact (the APPLIED paragraph was added and the wrapping was not redone). The order of sections 59 and 60 inverts the file-name order the other sections follow.
- Evidence: the line numbers above; `awk 'length>300 {print NR}'` over the slice lists the long lines.
- How to reproduce or confirm: open the lines.
- Impact: none beyond review diff noise. `docs/MIGRATIONS.md` is not under the Prettier-on-new-files rule, so no gate fails.
- Confidence: confirmed
- Suggested fix: direction only; none required.
- Live step implied: none
- Fixed since the pinned commit: no.
- Still present today: yes
- Slice finding: S8-006

### F-DMG-01-070 Section 66 records no validation result for the full chain run ("see the pull request")

- Severity: info
- Aspect: Documentation truth (X17), evidence standard
- Where: `docs/MIGRATIONS.md:9405-9406`
- Effective: yes
- What is wrong: every other section in the slice records the full-chain result in the document (migrations applied, suites run, passed, quarantined, new failures: `:8941-8945`, `:9153-9156`, `:9622-9627`, `:9842-9847`, `:10004-10010`, `:10136-10141`). Section 66 says only "see the pull request for the final run. The file re-applies cleanly." The run that justified an owner approval and a Production apply is therefore not in the repository; it lives in a pull request thread that CLAUDE.md section 6 and the plan (rule 6) treat as an unreliable carrier.
- Evidence: `docs/MIGRATIONS.md:9405`: "- **Full private chain:** see the pull request for the final run. The file re-applies cleanly."
- How to reproduce or confirm: compare with the neighbouring sections' validation bullets.
- Impact: none today, the migration is applied and its outcomes were verified live (row 118). It is a gap in the record only.
- Confidence: confirmed
- Suggested fix: direction only: copy the numbers into the section (the other sections show the shape).
- Live step implied: none
- Fixed since the pinned commit: no (identical at `docs/MIGRATIONS.md:9478` in the current tree)
- Still present today: yes
- Slice finding: S9-004

## Notes for other packages

These were found while reading this document and belong to other packages. They are not findings of DMG-01.

- `docs/LAZYWAIT.md:338-339` at the pinned commit says the claim filter (`20261012…`) was "written 2026-11-14, ... not applied", while `docs/LAZYWAIT.md:934` says "applied 2026-11-14, ledger row 117" and section 64 of this file agrees with the latter (from slice 9).
- `docs/PAYMENTS.md:712` and `:716` word the cancelled-order refund rule as conditional on `20261018…` being applied, while section 70 here and its ledger row in the current tree show it applied on 2026-11-19 (same family as F-DMG-01-002).
- `docs/OPERATIONS_ALERTS_DIGEST.md:173` repeats the "14 cases" figure recorded in F-DMG-01-028.
- `docs/OWNER_ACTIONS.md:5036-5042` copies the "frozen under CLAUDE.md §6" sentence recorded in F-DMG-01-058, and `docs/OWNER_ACTIONS.md:5287` repeats the section 64 title recorded in F-DMG-01-063.
- Live-state claims (history counts, cron job state, live hashes, advisor counts, grants measured as roles) were not verified by any slice and belong to Phase 7; F-DMG-01-068 lists the main groups.

