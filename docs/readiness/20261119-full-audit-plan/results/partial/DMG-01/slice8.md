# DMG-01 slice 8 findings: docs/MIGRATIONS.md lines 7205-8775

Package file: `docs/MIGRATIONS.md` (10197 lines, blob b9fa7661fbd0, matches `ledger.tsv`; `git hash-object` in the plan worktree gives the same value).
Slice read: 7205-8775 in six consecutive reads (7205-7464, 7465-7724, 7725-7984, 7985-8254, 8255-8524, 8525-8784). The last read ran nine lines past the slice (8776-8784, the end of section 63 and the start of section 64); those nine lines only showed where the slice ends and are not claimed. No other part of the package file was read.

Current tree: `auditcur3` at 50a2241. I extracted pinned lines 7205-8775 and current lines 7278-8848 and diffed them: **zero differences**. Every pinned line of this slice is unchanged in the current tree; the line mapping is pinned n to current n+73. So every finding below is "Effective: yes" and "Fixed since the pinned commit: no" for the document text. Where the code the text describes changed since, I say so.

No code units apply to this document (documents are covered by ranges and the claims register).

## What the slice is

The tail of section 52 (guest read of `product_variants`, from its "what it changed" part) and sections 53 to 63 in full, plus the first line of section 64: the per-migration records for the eleven migrations dated 2026-10-01 to 2026-10-11 in their file names (run-history prune, staff actor foreign keys, Moyasar-only payment objects, Tap RPC drop, server input bounds, RLS init-plans, audit trail, admin loyalty stats, Lazywait sync monitor, push device counts, `push_devices_admin_select` drop). All eleven were applied on 2026-11-11 and 2026-11-13.

## What I checked, and what held

- **Fingerprints.** For each of the eleven migrations I recomputed sha256, line count and byte count from the file and compared the full sha256 string the slice records. All eleven match, in both trees (for example the prune file: 289 lines, 13 908 bytes; the Moyasar-only file: 2 299 lines, 112 061 bytes; server input bounds: 747 lines, 38 126 bytes). Test that it can fail: the same script printed eleven different hashes, and a mismatch would have printed 0 for the in-slice count.
- **Stored-text claim (§53, lines 7343-7352).** The prune file is 13 908 bytes and 13 906 characters (two `§`), and md5 over the 13 906 characters is `c95300da…`, the value recorded. The function body between `$$` is 4 307 characters with md5 `43547fcf…`, as recorded. Row 103's file (section 52) is 5 317 bytes and 5 308 characters with md5 `7e653d1b…`, as recorded.
- **Expected-hash table (§55, lines 7787-7795).** I extracted the seven function bodies from the Moyasar-only file and hashed them: all seven `md5(prosrc)` values and character counts equal the table (4 862, 3 429, 2 677, 1 139, 49 281, 2 632 and 2 123 characters). The file holds 50 `\u` escapes, as line 7656 says, and the JavaScript trim set enumerated with Node 22 is exactly 25 code points, matching line 7805 and the 25 escapes in the file.
- **Source line ranges (§55, lines 7749-7755).** All seven `path:start-end` ranges open on a `create or replace function` line and close on `$$;` or `end $$;`. The guard ported "from `20260712…:253-267`" is exactly that block.
- **Counts that can be recomputed.** Mutant totals add up in every section (16, 8, 12 plus 8, 7, 7, 8, 6, 5, 4, 3); the "eleven assertions" in section 60 list as eleven; the twelve bidi characters in section 57 are twelve; the 14 `\u` escapes in the server-input-bounds file are 14; the 14 seeded devices split 7 + 4 + 3; the 230 seeded orders give a default window of exactly `LWMON-229` to `LWMON-175` (50 non-skipped rows); suite case counts for the paired suites match (12 cases in `server_input_bounds_test.sql` and `audit_trail_test.sql`, 4 in the push, loyalty and drop-policy suites, 5 in the Lazywait monitor suite). Test and suite counts of migrations and suites (145/83, 146/83, 150/87, 151/88) are internally consistent (passed plus two quarantined equals suites run).
- **Date arithmetic.** 01:10 UTC is 04:10 in Riyadh; the first run cut-offs (14 and 30 days before 2026-11-12 and 2026-11-14) are right; "five a minute" is 409 over 82 minutes; 20 decoded escapes shorten a body by exactly 100 characters (49 281 to 49 181).
- **Code claims against the tree.** `resolveMoyasarConfig` (`supabase/functions/_shared/moyasar.ts:218-266`) does read the mode-prefixed key, the mode token with `??` falling back to the shared one, and no merchant id, as lines 7709-7717 say; `is_staff()` is "admin/accountant role plus AAL2" (`20260810…_remove_anon_role_helper_rpcs.sql:100`); the order-limit statuses and windows (`20261005…_server_input_bounds.sql:490-502`: four statuses, 24 hours and 1 hour); the audit trail's five trigger tables and `WHEN (old.status is distinct from new.status)` (`20261007…_audit_trail.sql:184-187, 354-380`); the two `record_admin_action` actions (`:259-260`); `address_description_is_usable` now trims `\x0B` (`20261005……:336-337`); the staff FK migration changes exactly four keys and one NOT NULL (`20261002……:39-60`); the line cap and the 1.00 SAR minimum are in both attempt functions (`20261003……:271-272, 386`). The `E'\v'` claim is right: `E'\v'` is the letter v in PostgreSQL.
- **"Only `admin_set_order_status` writes `orders.status`" (lines 8054-8056).** I searched every migration with a comment-stripped, multi-line regex for `update … orders … set … status =`. Positive control: it finds the three historical definitions of `admin_set_order_status` (`20260724…:255`, `20260810…:144`, `20260918…:794`). It also finds `20261018…_refund_cancelled_paid_orders.sql:351`, which is inside a verification probe, not a function. No Edge Function writes `status` (`lazywait-webhook/index.ts:85` and `lazywait-sync/index.ts:576` write only `lazywait_*` columns). In the current tree the later hits are the `admin_set_order_status` redefinition (`20261019…:1293`) and test probes (`20261022…:705-739`). The claim holds.
- **Cross-references resolve.** `docs/OWNER_ACTIONS.md` §48, 50, 51, 52 and 53 exist and §48 repeats the "5 orders in any rolling 24 hours" interaction; `docs/DEPLOY.md` §9 exists and says what lines 7237-7242 say; ledger rows 104-117 exist and agree with every "APPLIED … (ledger row N)" heading and live version in this slice; commits `2974cac`, `2b69ab1`, `8df5408` and `577e7e7` exist; the referenced test files (`rpcContractParity.test.ts`, `broadcastLog.test.ts`, `audit.test.ts`, `auditTrailWiring.test.ts`, the thirteen paired suites) exist; `tap_reference_order_opaque_test.sql` is gone as line 7974 says; the Tap RPC rollback sources (`20260724…`, `20260712…`) are the latest definitions of the two functions.

Live-state claims in this slice are not checkable here and belong to Phase 7; I rely on none of them. They include the database size and plan, the row counts and run durations of the prune nights, the Production hash readings, the 17 anon-visible policies, the number of unverified profiles (5), the deployed function versions (`payment-initiate` v8, `push-dispatch` v9, `staff-accounts` v5), and everything said about Supabase's storage server source (`d0461d8`, an external repository that is not in this tree: unknown, no network).

## Findings

### F-DMG-01-S8-001 The verified-phone rule and the open/hourly order limits do not apply to online (card) orders, and the section records this as "on purpose" with no go-live gate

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

### F-DMG-01-S8-002 Section 57 still says the online path is "frozen under CLAUDE.md §6", after §6 lifted the freeze, and describes as future a line cap that section 55 had already added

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

### F-DMG-01-S8-003 Section 55 records the payment row as "enabled" on 2026-11-11, a reading `CLAUDE.md` calls wrong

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

### F-DMG-01-S8-004 Section 55 says the buggy trim set is "still used" in `address_description_is_usable`, which section 57 and ledger row 111 had fixed 43 minutes before section 55 was applied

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

### F-DMG-01-S8-005 Sections 54 to 58, 60 and 63 keep their "awaiting owner approval" status lines and imperative "Applying it" steps under an APPLIED heading, with no marker that they are pre-apply text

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

### F-DMG-01-S8-006 Layout inconsistencies in the slice: double blank lines after headings, unwrapped paragraphs, and section order that does not follow file-name order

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
