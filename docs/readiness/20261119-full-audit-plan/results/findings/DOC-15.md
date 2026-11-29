# Findings: DOC-15 (`docs/PAYMENT_POSTPONEMENT.md`, 753 lines)

Audited at the pinned commit. "Current tree" is the default-branch tip (`50a2241`). The document differs between the two trees only at lines 30-31 (`diff` of the two copies, checked), so every line number below is the same in both.

No critical or high findings. The document carries a SUPERSEDED banner (lines 3-18) saying it is history and that a dated note sits beside any passage that reads as a current instruction and is now wrong. The findings below are the passages where that promise is not kept.

### F-DOC-15-001 Present-tense claims about Production that the 2026-11-13 deploy made false

- Severity: low
- Aspect: documentation truth, runbook safety
- Where: docs/PAYMENT_POSTPONEMENT.md:132-134, 196-199, 501-513 (each in a section with no dated note beside it)
- Effective: yes
- What is wrong: three passages state Production facts in the present tense that stopped being true on 2026-11-13. Line 132-134: "`payment-test-config` remains at the deployed version it had before this change ... so Production still runs the role-only gate for it." Line 196-197: "**Current state:** `payment-test-config` is fixed in the repository and still runs the role-only gate in Production." Lines 501-509: "four independent things keep it that way" (the migration `20260824_moyasar_payment_provider` unapplied, no function deployed). The banner at lines 473-480 corrects only the §9.1 table of the four things, and only in part; it does not touch §2.
- Evidence: `docs/OWNER_ACTIONS.md:4419-4421`: "This deploy also makes `payment-test-config`'s AAL2 admin gate live, which closes the exception recorded in `GO_LIVE_READINESS.md` D3." `docs/GO_LIVE_READINESS.md:136`: D3 "closed 2026-11-13". `docs/PAYMENTS.md:52-54`: "The three payment migrations are applied (ledger rows 114-116) and the seven payment functions are deployed and verified byte-identical". `CLAUDE.md:304` (pinned tree): the Moyasar migration "was applied by name on 2026-11-13 (ledger row 114)".
- How to reproduce or confirm: open the three line ranges above and compare against the four cited lines.
- Impact: a reader taking §2 at face value believes an admin without TOTP can still drive `verify_order` against real orders in Production, and that the Moyasar RPCs are absent. Neither is true. The error errs toward alarm, not toward a harmful action, which is why it is low.
- Confidence: confirmed (the contradicting documents are quoted; the live deploy itself is unverified here and is marked for Phase 7)
- Suggested fix: direction only: add a dated "History, 2026-11-13" note beside each of the three passages, or mark §2's "Deployment was ATTEMPTED" subsection as closed.
- Live step implied: none. Fixed since the pinned commit: no (same lines at the current tree, `docs/PAYMENT_POSTPONEMENT.md:132-134, 196-199, 501-513`).

### F-DOC-15-002 The wiring-test and Moyasar-test descriptions name code that no longer exists or has changed

- Severity: low
- Aspect: documentation truth (code claims)
- Where: docs/PAYMENT_POSTPONEMENT.md:125-130 and 497-498
- Effective: yes
- What is wrong: line 125-130 says `adminAuthWiring.test.ts` "now pins the Tap surface as a freeze tripwire: the four actions, the forced TEST key, the TEST-mode guard on charge creation, and the `validateAndConfirmTapCharge` call site." The test no longer mentions Tap except to assert its absence. Line 497-498 describes `supabase/tests/moyasar_begin_attempt_test.sql` as "Ten cases against a fresh 98-migration database"; the file now has at least 13 cases and covers two migrations.
- Evidence: `supabase/functions/_shared/adminAuthWiring.test.ts:239-245`: "Tap's calls were pinned here while the §6 freeze covered them; with Tap removed, the same tripwire now holds the Moyasar calls that replaced them"; lines 265-266: `expect(code('payment-test-config')).not.toContain('resolveTapConfig')`. `supabase/tests/moyasar_begin_attempt_test.sql:3-4`: "migrations 20260824_moyasar_payment_provider.sql and 20261003_moyasar_only_payments.sql" (names shortened); line 625: "CASE 13". Searched for the old call site first: `validateAndConfirmTapCharge` is absent from `payment-test-config/index.ts`, and `verifyMoyasarAttempt` (the replacement) is present at the test's marker list, so the search term is sound.
- How to reproduce or confirm: `grep -n "Tap" supabase/functions/_shared/adminAuthWiring.test.ts`; `grep -ci "^-- case [0-9]" supabase/tests/moyasar_begin_attempt_test.sql` (counts 13 numbered cases).
- Impact: a reader trying to find the tripwire the document describes will not find it as written.
- Confidence: confirmed
- Suggested fix: direction only: a "History" note stating the test now pins the Moyasar calls, and that the case count and chain size are as of 2026-08-24.
- Live step implied: none. Fixed since the pinned commit: no (`docs/PAYMENT_POSTPONEMENT.md:125-130, 497-498` unchanged at the current tree).

### F-DOC-15-003 The refund trigger secret is still described as "unknown whether non-blank"

- Severity: low
- Aspect: documentation truth (live state, stale)
- Where: docs/PAYMENT_POSTPONEMENT.md:276-284
- Effective: yes
- What is wrong: the 2026-11-11 correction says the key was listed on the payment row but "its value was not read, so whether it is non-blank is unknown (check by length, `OWNER_ACTIONS.md` §47.16)". That question was settled two days later.
- Evidence: `docs/PAYMENTS.md:58`: "`refund_trigger_secret` is present on the row (length 64)"; `docs/PAYMENTS.md:879`: "**Settled 2026-11-13: `refund_trigger_secret` is present on the payment row**"; `docs/OWNER_ACTIONS.md:4278-4279`: "(length 64), so 47.16 generates nothing and only re-enables the job".
- How to reproduce or confirm: open the three cited lines.
- Impact: an operator may generate a new secret to be safe, which would be an unneeded rotation of a refund-trigger credential.
- Confidence: confirmed against the documents; the live length is unverified here (Phase 7)
- Suggested fix: direction only: append "Settled 2026-11-13: present, length 64 (`PAYMENTS.md` §6)".
- Live step implied: none. Fixed since the pinned commit: no (same lines at the current tree).

### F-DOC-15-004 §11 says the rule lives in one pair of files and the picker starts empty; the app has since added a remembered preselection

- Severity: low
- Aspect: documentation truth (code claims)
- Where: docs/PAYMENT_POSTPONEMENT.md:674, 687-692, 719-740
- Effective: yes
- What is wrong: §11.1 says "Nothing is selected; the customer taps to choose", §11.3 says "The picker now starts empty", and §11.5 says the rule lives in `payment.ts` and its mirror "and nowhere else" with a helper that "can never invent one". On 2026-11-19 the app gained `rememberedPreselection`, which preselects the customer's own last choice when it was online. The 2026-11-11 note at lines 727-733 covers the platform parameter but not this.
- Evidence: `apps/mobile/src/lib/payment.ts:18-24`: "AMENDED 2026-11-19 (owner: ...): a returning customer's OWN last choice is remembered, and preselected only when it was ONLINE." Lines 94-101: `export function rememberedPreselection(...)` returns `'online'` only when remembered is online and offered. Also `apps/mobile/src/features/checkout/lastPaymentMethodStore.ts`, described at `docs/PAYMENTS.md` §4 "A returning customer's last method". The no-invention guarantee still holds (the function returns the customer's own earlier pick, or null); cash is never preselected, so the 2026-09-14 reason stands. Known-positive for the "deleted" claim: `resolveDefaultMethod` and `onlineUnavailableCashOn` appear only in comments (`src/lib/payment.ts:10`, `apps/mobile/src/lib/payment.ts:13`), so that part of §11.5 is true.
- How to reproduce or confirm: `grep -n "rememberedPreselection" apps/mobile/src/lib/payment.ts`.
- Impact: a maintainer relying on §11 would treat a preselected online method as a regression of the owner's 2026-09-14 instruction and revert a feature the owner asked for on 2026-11-19.
- Confidence: confirmed
- Suggested fix: direction only: a dated note under §11.3 pointing to `PAYMENTS.md` §4, "A returning customer's last method".
- Live step implied: none. Fixed since the pinned commit: no (`docs/PAYMENT_POSTPONEMENT.md:674, 687-692` unchanged at the current tree).

### F-DOC-15-005 Opening paragraph contradicted its own banner (fixed since the pinned commit)

- Severity: low
- Aspect: documentation truth (internal contradiction)
- Where: docs/PAYMENT_POSTPONEMENT.md:30-31 (pinned tree)
- Effective: no
- What is wrong: lines 3-18 say the document "is now history", while lines 30-31 said "This document is the authoritative record of the postponement. It supplements — and does not replace — the standing freeze in `CLAUDE.md` §6." Both are in the top 31 lines of one document.
- Evidence: pinned `docs/PAYMENT_POSTPONEMENT.md:30-31`. Current tree `docs/PAYMENT_POSTPONEMENT.md:30-31`: "This document was the authoritative record of the postponement, and is history since 2026-11-11 (see the note at the top). It supplemented, and did not replace, the freeze that `CLAUDE.md` §6 then recorded."
- How to reproduce or confirm: `diff` of the pinned and current copies shows exactly this hunk and no other.
- Impact: a reader skimming past the banner could treat the document as the live authority.
- Confidence: confirmed
- Suggested fix: already applied.
- Live step implied: none. Fixed since the pinned commit: yes (`docs/PAYMENT_POSTPONEMENT.md:30-31` at the current tree).

### F-DOC-15-006 Deleted-file references and point-in-time lists left without a marker

- Severity: info
- Aspect: documentation truth (links, history)
- Where: docs/PAYMENT_POSTPONEMENT.md:87, 246-257, 358, 366
- Effective: yes
- What is wrong: (a) The §2 table (line 87) lists `tap-diag-temp` and `tap-return-probe`; the history note at lines 69-79 names the renames of `tap-admin-test-return` but never says these two were removed. Neither exists in the tree. (b) Lines 358 and 366 point at "Q3 in the Tap reference" and "the Tap reference §2" with no marker that the file is deleted; lines 336-337 and 432 do say so. (c) §4 (lines 246-257) says "The five operational crons stay ACTIVE" with job ids; the migrations now schedule 12 distinct jobs.
- Evidence: `ls supabase/functions | grep -E "tap|payment"` lists only `payment-*` functions (the same listing finds `payment-admin-test-return`, a known positive). `docs/PAYMENT_POSTPONEMENT.md:658-659`: "The Tap API reference that this table once listed was deleted on 2026-11-11". `grep` of `cron.schedule` in `supabase/migrations` returns twelve job names, including `admin-push-dispatch`, `loyalty-expiry` and `otp-retention-sweep`.
- How to reproduce or confirm: the two commands above.
- Impact: none beyond reader confusion; these are history, not instructions.
- Confidence: confirmed
- Suggested fix: direction only: one line in the history note, "`tap-diag-temp` and `tap-return-probe` were deleted too", and a "(deleted 2026-11-11)" after the two Tap-reference pointers.
- Live step implied: none. Fixed since the pinned commit: no (same lines at the current tree).
