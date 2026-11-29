# DOW-01 slice 4 findings: `docs/OWNER_ACTIONS.md` lines 4567-5791

Package file: `docs/OWNER_ACTIONS.md` (5791 lines at the pinned commit, blob dc509ecf7879,
read 4567-5791 in full, in four consecutive reads: 4567-4886, 4887-5196, 5197-5516, 5517-5791).
This slice runs from the middle of section 47.10 (the proxy service choice) through 47.11-47.20 and
sections 48-61, then the closeout rule. I looked at no other line of the file for audit purposes. I
opened the heading list of the whole file only to resolve section cross-references (47.x, 28, 34, 35,
43, 44, 46).

Current tree: `auditcur3` at 50a2241. `docs/OWNER_ACTIONS.md` there has 6167 lines. Against the pinned
file, `git diff fe53628 HEAD` changes eight hunks inside this slice's region: the 47.20 first bullet
(a "found applied" note), the 47.20 duplicate-payment bullet (R15 note), a status paragraph in
section 52, the heading and a DONE note on sections 59 and 61, an amendment to section 60, and two
"Done looks like" lines. Everything else in the slice is byte-identical to the pinned file.

Method.

- Read every line against the artifact each claim names. Claims that name code were opened in the
  pinned tree, and again in the current tree where a finding depends on them.
- Searches were first run on a known positive. The import-closure script found the four functions
  that import `_shared/moyasarVerify.ts` before I trusted it for the "exactly four" claim. The
  orders.status writer search found `admin_set_order_status` before I trusted its "only one" result.
- Hashes were recomputed from the file: the section 57 hashes and lengths for
  `begin_lazywait_create_attempt` and `requeue_lazywait_order` were recomputed from the migration
  file's two function bodies. The section 56 `export_my_data` hash and the section 58 retry delays
  were read from the local template database `sma_chain_template`. That template is built from the
  current tree, not the pinned one. I only read it, with no clone and no write.
- Verified true (not findings): see "Claims checked and found true" at the end.

### F-DOW-01-S4-001  Section 60's testing-phase switch is presented as safe for the owner's own test orders, but at the pinned commit it let any signed-in customer pay a real order with Moyasar's published test cards, and turning Online Payment on is global

- Severity: medium
- Aspect: Documentation truth (X17), payments (X03), access (X01)
- Where: `docs/OWNER_ACTIONS.md:5689-5694` (what the switch does), `:5711-5729` (steps, especially step 4 and step 5), `:5731-5734` ("Every test order is a real order"); also `:4645-4646` (47.13 step 0 names only one secret). Code: `supabase/functions/_shared/paymentTestCheckout.ts:21-28` (`allowTestModeCheckout`), `docs/PAYMENTS.md:405-445`
- Effective: yes at the pinned commit. In the current tree the document is amended (lines 5865-5905) and the code reads a second secret, but the amendment says "NOT deployed", so whether production runs the new code is unknown.
- What is wrong: section 60 says the switch gives way to one secret "only when it is exactly `true`" and then tells the owner to turn on Online Payment (step 4) and pay with test cards (step 5). It never says that the switch has no notion of who is paying. The pinned code is:

  ```
  export function allowTestModeCheckout(): boolean {
    try {
      return Deno.env.get(PAYMENT_ALLOW_TEST_CHECKOUT_ENV) === 'true';
  ```

  (`paymentTestCheckout.ts:24-25`). No customer, role or allow-list is consulted. So while the secret is set and Online Payment is on, every signed-in customer of the live app is offered card payment, and anyone holding Moyasar's published test cards can pay a real order for nothing. The order is created paid, goes to the branch POS as a real kitchen ticket and earns loyalty points on delivery, which the section itself states at `:5731-5734`, but only as something the owner should warn the branch about. The one global-switch warning that does exist (`:4852-4853`, "Online payment is one global setting ... offered to every customer") sits in 47.18 and is written for the LIVE step, so a reader following section 60 does not meet it. `docs/PAYMENTS.md` section 3 (lines 405-445) has the same gap.
- Evidence: the closure of the import graph (script run on `supabase/functions`) shows the switch reaches `payment-initiate`, `payment-verify`, `payment-webhook` and `payment-test-config`, none of which has a customer filter in `allowTestModeCheckout`. The doc's own current-tree amendment (line 5865 onward) says: "As built on 2026-11-18 the switch admitted EVERY signed-in customer: while it was on, anyone with Moyasar's published test cards could pay a real order for nothing." That sentence is the owner-facing admission that the pinned text was incomplete. Current code now has `PAYMENT_TEST_CHECKOUT_CUSTOMER_IDS_ENV` at `supabase/functions/_shared/paymentTestCheckout.ts:32` and the id check at `:56`.
- How to reproduce or confirm: `sed -n 15,30p supabase/functions/_shared/paymentTestCheckout.ts` in the pinned tree; read section 60 and check for any sentence limiting who can use the switch.
- Impact: free food orders, with kitchen tickets and loyalty points, for any customer who finds the test cards, for as long as the secret and the global switch are both on. Real customers who are not testing also see a card option that can only be paid with test cards. Whether this window was ever open depends on live state this audit does not read (the secret, the Online Payment switch, the payment mode).
- Confidence: confirmed for the pinned text and code; unknown for live exposure (needs a names-only read of the function secrets and the payment settings, Phase 7).
- Suggested fix: state in section 60 and `PAYMENTS.md` section 3 that the switch admits every signed-in customer, tell the owner to keep Online Payment off until the customer-id list is deployed, and make 47.13 step 0 name both secrets.
- Live step implied: none for the document. Deploying the code that reads the id list is its own approval (CLAUDE.md section 5).
- Fixed since the pinned commit: partly. The document now carries the amendment and the code reads the id list (merged), but the amendment says "NOT deployed" and 47.13 step 0 (current line 4760) still names only `PAYMENT_ALLOW_TEST_CHECKOUT`.

### F-DOW-01-S4-002  47.18 step 4 tells the owner "cancelling the order does not refund it", which is false once the cancelled-paid-order refund is applied, and following it leads to a hand refund that raises a critical incident

- Severity: medium
- Aspect: Documentation truth (X17), payments (X03), runbooks
- Where: `docs/OWNER_ACTIONS.md:4876-4879`; contradicted by `:4942-4950` (47.20 first bullet) and `:5741-5757` (section 61)
- Effective: yes in the current tree (the apply is in force); at the pinned commit the apply was not yet recorded, so the sentence was true but already contradicted by a decision recorded two sections below.
- What is wrong: step 4 says:

  > **One automatic refund, seen end to end.** **Read 47.20 first: cancelling the order does not refund it.** The automatic refund runs only for a paid order that never reached the POS after the customer's resends.

  47.20's first bullet is struck through and says that from the apply of `20261018…_refund_cancelled_paid_orders`, "the cancellation of a paid card order enrols one automatic refund in full ... and **staff must not also refund a cancelled order by hand**", because the automatic attempt after a hand refund "raises a critical R14 `REFUND_FAILED` incident for a refund that was made" (lines 4946-4950). The current tree records the apply (live, found by a read on 2026-11-22) and says the refund job is active (read 2026-11-24). Step 4 was written before the decision and never revisited.
- Evidence: pinned `:4876-4879` as quoted; current `docs/OWNER_ACTIONS.md:4991-4994` is byte-identical. Current `:5909` ("step 3 is in force: staff do not also refund a cancelled order by hand").
- How to reproduce or confirm: read 47.18 step 4, then 47.20 first bullet, then section 61 DONE note, in the current tree.
- Impact: an operator who trusts step 4 and cancels a paid test order, then refunds it by hand "as the doc says", gets a second automatic attempt, a critical R14 incident and a refund history that disagrees with Moyasar. In the other direction, an operator who wants a refund end to end could be told no cancellation route exists when one does.
- Confidence: confirmed (two statements in the same file disagree; applied state taken from the document's own current text and not read live).
- Suggested fix: rewrite step 4 to say that cancelling a paid card order now refunds it automatically and that a hand refund must not follow, and keep the POS-failure route as the second way to produce a refund.
- Live step implied: none.
- Fixed since the pinned commit: no.

### F-DOW-01-S4-003  47.20 keeps instructions the later sections supersede: a hand-refund rule, a "once applied" tense for an applied migration, and, at the pinned commit, "nothing alerts" on duplicate payments

- Severity: low
- Aspect: Documentation truth (X17)
- Where: `docs/OWNER_ACTIONS.md:4951-4961` (hand-refund paragraph and "Once `20261012…` is applied (§54)"), `:4966-4970` ("**Nothing alerts on it**")
- Effective: yes
- What is wrong:
  - the first bullet's strike-through covers only its first sentence. The remaining text still says "Until the apply, the paragraph below still applies ... Until that changes, refund a cancelled paid order by hand in the Moyasar dashboard" and "Once `20261012…` is applied (§54), the POS-failure rule also skips a cancelled order". Section 54 (lines 4671-4674 and 5310-5312) records that apply on 2026-11-14, so "once applied" is a stale tense;
  - the duplicate-payment bullet says "**Nothing alerts on it**: the watchdog's `MULTIPLE_SUCCESSFUL_CAPTURES` rule counts paid rows only". Section 55 of the same file (lines 5351-5355) says a customer charged twice raises a critical incident, section 58 (line 5590) points the owner at "the R15 row on the same card", and the migration defines it (`supabase/migrations/20261013…_payment_refund_visibility.sql:710-717`, `R15 DUPLICATE_PAYMENT_RECORDED`). `docs/PAYMENTS.md:1220` also still says "Live today, nothing alerts on it either" next to a sentence saying R15 fires.
- Evidence: the lines quoted above; known positive for the search: `grep -n DUPLICATE_PAYMENT_RECORDED` finds the migration lines and `PAYMENTS.md:1225`.
- How to reproduce or confirm: compare 47.20 bullet 2 with section 55's second bullet group.
- Impact: low. The superseding notes exist beside most of these lines; the risk is a reader who stops at the bullet.
- Confidence: confirmed.
- Suggested fix: strike or delete the superseded paragraphs rather than annotating them, and fix the tense.
- Live step implied: none.
- Fixed since the pinned commit: partly. The current tree adds an italic "Superseded 2026-11-17" note to the duplicate-payment bullet (current `:5082`) and an "applied" note to the first bullet (current `:5056-5060` region); the hand-refund sentence (current `:5071`) and the "once applied" tense (current `:5073`) are unchanged.

### F-DOW-01-S4-004  Sections 59 and 61 present two applied migrations as open owner steps, and the current tree admits the applies were never recorded

- Severity: medium
- Aspect: Documentation truth (X17), change control (X18), payments (X03)
- Where: `docs/OWNER_ACTIONS.md:5640-5679` (section 59), `:5741-5778` (section 61); current `:5765-5767` and `:5907-5909`
- Effective: yes
- What is wrong: both sections are written as pending steps ("Merge", "Apply ... by name", "Check afterwards"). They were not pending. The pinned `CLAUDE.md` says so itself ("`20261017…_advisor_fixes` is APPLIED, although the paragraph below and `docs/MIGRATIONS.md` row 122 still describe it as unapplied", around its line 308). The current tree then adds banners with this text: "The apply was not recorded when it happened, so who applied it and how is not recorded" (section 59) and "The apply was not recorded when it happened" (section 61). Section 61's migration is payment and refund work, which CLAUDE.md sections 5 and 6 reserve for explicit owner approval, one action at a time. This document is the register where that approval is meant to be recorded, and for these two applies it records nothing. I cannot tell from the repository whether the approval existed.
- Evidence: pinned `:5640-5679` and `:5741-5778` carry no DONE note; current `:5767`: "**DONE.** `20261017…_advisor_fixes` is applied (live version `20261118…`) ... The apply was not recorded when it happened, so who applied it and how is not recorded"; current `:5909` repeats the point for section 61.
- How to reproduce or confirm: read the two headings and first paragraphs in the pinned and the current tree.
- Impact: an agent or the owner following section 59 or 61 would try to apply an already-applied file (harmless for 59, which is idempotent, but a wasted live write and a confusing history row count), and the change-control record has two gaps (a schema change and a refund-behaviour change) with no recorded approval.
- Confidence: confirmed for the document; likely for the approval gap (the document says it is unrecorded; whether the owner approved is for the owner to say).
- Suggested fix: the owner records the approval, or states that none was given. The audit report should list both applies under change-control follow-up.
- Live step implied: none.
- Fixed since the pinned commit: partly. The banners are added; the missing approval record is still missing by the document's own words.

### F-DOW-01-S4-005  Section 52 has no status, says "now in progress (§53)" when section 53 is DONE, and says "one deploy can carry this and §51's broadcast log" after section 51's deploys

- Severity: low
- Aspect: Documentation truth (X17), push (X05)
- Where: `docs/OWNER_ACTIONS.md:5202-5236` (`:5222-5223` the "one deploy" sentence, `:5230-5233` the follow-up sentence)
- Effective: yes
- What is wrong:
  - `:5230` reads "**Follow-up, now in progress (§53):**". Section 53 says "**DONE 2026-11-13, all five steps.**" (line 5240), including the policy drop that removes the raw-token read;
  - `:5222-5223` says one deploy can carry the Expo token and section 51's broadcast log "once `20261007…` is applied". Section 51 records `push-dispatch` v9 on 2026-11-13 and section 57 records v10 on 2026-11-18, so the code carrying the token header (`supabase/functions/push-dispatch/expoHeaders.ts`) has already shipped inside those deploys;
  - the section has no "opened", "done" or "open" marker for steps 1, 2, 4 and 5, so a reader cannot tell whether the secret is set or Enhanced Security is on. This is the checklist's S03 gap, which the readiness record calls Failing.
- Evidence: `expoHeaders.ts:1-40` reads the secret and adds the header only when it is non-blank. The current tree adds a status paragraph (`:5348-5358`, "Status, corrected 2026-11-24 (not closed)") that says steps 1, 2, 4 and 5 "are recorded nowhere in this repository".
- How to reproduce or confirm: read section 52 and compare with the DONE lines of sections 51, 53 and 57.
- Impact: low in the repository; whether live push accepts an unauthenticated token (Enhanced Security off) is a live fact for Phase 7.
- Confidence: confirmed for the stale wording; unknown for live state.
- Suggested fix: add a status line with the version and date of the deploy that carried `expoHeaders.ts`, delete "now in progress", and record steps 1, 2, 4 and 5 with dates once done.
- Live step implied: steps 1, 2, 4, 5 of the section are live owner actions and remain the owner's.
- Fixed since the pinned commit: partly. A corrected-status paragraph exists at current `:5348-5358`; "now in progress (§53)" is still present at current `:5346`.

### F-DOW-01-S4-006  Finished sections keep their pre-apply text under a DONE banner, against the file's own closeout rule

- Severity: low
- Aspect: Documentation truth (X17), document structure
- Where: sections 48 (`:4992-5074`), 49 (`:5076-5102`), 50 (`:5104-5145`, note at `:5113-5114`), 51 (`:5147-5200`), 53, 54, 55, 56, 57, 58; rule at `:5780-5789`
- Effective: yes
- What is wrong: the closeout rule says "update the owning operational document with the verified result; remove or mark the item resolved here ... avoid leaving 'currently' statements that depend on an old dashboard snapshot", and ends "This file is a current decision register, not an incident diary." Most of sections 48-58 are a diary: each begins with a DONE paragraph and then keeps "**Opened 2026-11-12.** ... is written, validated and NOT applied", tables of "Proposed" numbers and "Live fact, read 2026-11-12", and numbered steps in the future tense. Section 48 is the clearest case: it records the owner's chosen numbers 50/5/10 in the DONE paragraph and then asks the owner to "Decide the three numbers" (`:5047`). Section 50 line 5113 still carries "*This number may need renumbering: a parallel pull request also adds an owner-action section.*" for a section that has been number 50 for a week. Section 54 interrupts its numbered list with a DONE paragraph between steps 1 and 2 (`:5310-5312`), so the list renders as 1, paragraph, 2.
- Evidence: the lines cited. Section 48's DONE paragraph is `:4994-4998`, its "Opened" paragraph `:5000-5002`.
- How to reproduce or confirm: read the first two paragraphs of each section from 48 to 58.
- Impact: low. It makes the register long (the file grew by 376 lines in the following week) and hides what is still open: an owner scanning for pending actions has to read each DONE section to know. This is also how S4-004 went unnoticed.
- Confidence: confirmed.
- Suggested fix: move finished sections to a history document and keep this file to open items and a one-line pointer per finished one.
- Live step implied: none.
- Fixed since the pinned commit: no. The current file is longer (6167 lines) and keeps the same pattern.

### F-DOW-01-S4-007  The document says a code comment names the wrong runtime version; the comment is unchanged

- Severity: info
- Aspect: Truth of comments (X17)
- Where: `docs/OWNER_ACTIONS.md:4571-4572`; `supabase/functions/_shared/moyasarHttp.ts:24`
- Effective: yes
- What is wrong: the document says "the edge-runtime source has it from 1.69.0 (the code comment says 1.68.0, one release early)". The code comment still reads "PR #515 (merged 2025-03-18, released in 1.68.0) exposed Deno.createHttpClient to user workers". The proxy document (`docs/integrations/Moyasar_Static_IP_Proxy.md`, current lines 397-404) agrees that the source shows 1.69.0. The version does not change behaviour, because production runs 1.77.9 per the same paragraph. It is recorded as known and left in place.
- Evidence: the two lines quoted. The search for "1.68" found the comment, so the grep was proven on a known positive.
- How to reproduce or confirm: `grep -n "released in 1.6" supabase/functions/_shared/moyasarHttp.ts`.
- Impact: none today; a reader of the code is told a wrong version by a comment the repository itself calls wrong.
- Confidence: confirmed (the claim about 1.69.0 itself is an external source reading I did not re-verify).
- Suggested fix: correct the comment when the file is next touched.
- Live step implied: none (a comment-only edit changes no bundle's behaviour, but any edit to the file changes its hash for the deploy read-back).
- Fixed since the pinned commit: no.

## Claims checked and found true (not findings)

Each was checked against the artifact on the pinned tree unless noted.

- 47.11: `Deno.createHttpClient({ proxy })` is used and fails closed with `moyasar_proxy_unsupported` / `moyasar_proxy_invalid` (`moyasarHttp.ts:89,121-138,174`); `HTTPS_PROXY` is not read (comment `:34-37`).
- 47.11 "Done looks like": the message strings and the "any answer other than 401 or 403 is OK" rule are at `payment-test-config/index.ts:110,160-168`; a wrong proxy password would reach the generic "Could not reach Moyasar" branch (not run).
- 47.16: `refund_trigger_secret` is read from `secret_config` by the driver (`20261003…_moyasar_only_payments.sql:491`) and by `payment-refund/index.ts:66-68`; no migration creates it (same file, line 85); the job runs every 5 minutes (`20260729…_payment_refund_scheduler.sql:276`); `upsert_integration_settings` merges secrets (`20260710…_email_integration.sql:56-58`); the three statuses are 503 (no secret), 401 (wrong), 200 "disabled" (`payment-refund/index.ts:57-70`). The SQL form of `cron.job_run_details` columns (`status`, `return_message`, `start_time`) exists on the local template; `extensions.gen_random_bytes` is in the `extensions` schema there. `cron.alter_job` itself was not run (the template's pg_cron is in `public`).
- 47.17: `expo-web-browser` is gone from `apps/mobile` (a test pins its absence, `paymentWebViewWiring.test.ts:28`); #470, #471, #472, #473, #478, #481, #456, #457, #461, #462 match the squash subjects of the commits named in sections 47.17 and 48-58.
- 47.19 versus the proxy document's section 7: all twelve email questions exist in both places (the methods question appears twice in 47.19).
- 48: `MAX_LINE_QUANTITY = 50` (`quantityLimit.ts:13`), `order_limit_open` default 5 and `order_limit_per_hour` default 10 (`20261005…_server_input_bounds.sql:391-392`), assertions 6.6 and 6.7 exist, the suite's CASES 1, 7, 8, 11 exist. "Only `admin_set_order_status` writes `orders.status`": a statement-level search over the migrations found only that function's updates (the other hits are test fixtures), and the Edge Functions write `lazywait_status`, not `status`.
- 51: the audit triggers cover exactly `products`, `product_variants`, `coupons`, `categories`, `app_settings`; `push-dispatch/broadcastLog.ts:58` and `staff-accounts/audit.ts:21` implement the PGRST204 and PGRST202 fallbacks described.
- 52: `expoHeaders.ts` adds `Authorization: Bearer` only when the secret is non-blank.
- 54-58: ledger rows 105-108, 111-113, 117-121 match `docs/MIGRATIONS.md` headings; apply order and times are consistent (rows 118 then 119 at 11:49:22 and 11:49:24).
- 55: "5 claims a run, up to 1,440 a day" is 5 x 288; `payment-refund` caps at 5 per run (`index.ts:48`).
- 56: `md5(prosrc)` of `export_my_data` is `26eba366...` on the local template (current tree build); the 2026-11-14 live order counts are live facts, not read.
- 57: the recorded hashes and lengths (`365fcc1b...` / 1854 and `5b83a99c...` / 2062) were recomputed from the two function bodies in `20261015…_cancelled_order_followups.sql` and match.
- 58: the retry schedule 5, 10, 20, 40, 80, 160, 320 minutes then 6 hours is what `refund_retry_delay` returns on the local template (called for attempts 1 to 10); the "about 23 hours" figure is 22.6 hours.
- 59: the migration file has 21 `create index` statements.
- 60: the import closure over `supabase/functions` reaches `_shared/moyasarVerify.ts` and `_shared/paymentTestCheckout.ts` from exactly `payment-initiate`, `payment-verify`, `payment-webhook` and `payment-test-config`; the five test card numbers listed are in `docs/integrations/Moyasar_API_Reference.md:584-585` and nearby (I did not copy them here); `src/lib/onlinePaymentGate.ts:32` accepts `live` or `test`; the "payment_test_mode_allowed" log event exists.
- 61: `oc_failed_refund_pending_body` in `apps/mobile/src/i18n/strings.ts:399` is the sentence the section says would be wrong for a cancelled order.
- Cross-references: sections 28, 34, 35, 43, 44, 46 exist; `PAYMENTS.md` sections 3, 6, 9 B, 10, 12, `ORDER_CONFIRMATION_FLOW.md` section 11 and the linked drafts and readiness files exist in both trees.

## For Phase 7 (live state; not verified here)

- 47.14: "enabled, in TEST mode, since 2026-11-13 18:17:02 UTC" (payment row state).
- 47.16: "cron job 6, `payment-refund-worker`, active", 0 refunds queued at 04:47 UTC on 2026-11-19.
- 47.13: three cancelled online orders from 2026-07-12 still unpaid (read 2026-11-14).
- 47.15: live versions of `privacy_policy` (2.4 / 2.5), the other three at 2.1, and `terms_conditions` 2.0.
- 48: 5 profiles without a verified phone on 2026-11-12; `app_settings` reads 5 and 10.
- 52: whether `EXPO_ACCESS_TOKEN` is set and Enhanced Security is on.
- 55: `payment-refund` v5, 12:03:44 UTC on 2026-11-17; 56: counts of orders and rows; 59 and 61: whether the two applies were approved.
- 60: whether `PAYMENT_ALLOW_TEST_CHECKOUT` is set, whether Online Payment is on, and the payment mode.
- Every "applied at" time and every ledger row against the live `schema_migrations` read.

## Not verified

- Moyasar's own statements quoted in 47.12 and 47.18 (Allowed IPs behaviour, refund times), QuotaGuard's pricing, and the Supabase runtime source claims in 47.11: all external.
- The section 56 per-customer order ceilings (about 132, 199, 301, 93): method is in `MIGRATIONS.md` section 66; I did not rebuild it.
- Counts from the 2026-11-12 to 2026-11-18 live reads in sections 48-61.
- `cron.alter_job` argument names: the template has no `cron` schema function by that name in a position I could read; the documented call matches the pg_cron signature from memory, which I did not re-verify.
