# DOC-17 findings: record of processing, release checklist, rollback

Package files: `docs/RECORD_OF_PROCESSING.md` (159 lines), `docs/RELEASE_CHECKLIST.md` (477 lines), `docs/ROLLBACK.md` (227 lines). All three were read in full in the pinned tree. `RELEASE_CHECKLIST.md` differs in the current tree (50a2241) at line 15 only; `ROLLBACK.md` is byte-identical; `RECORD_OF_PROCESSING.md` gained the 2026-11-24 privacy-audit corrections. The package has no code units. Lenses: PLAN.md 5.1 and 5.8. The claims register is `results/notes/claims/DOC-17.md`.

One high finding (F-DOC-17-001). Method: every code, string, file, workflow and document reference was opened in the pinned tree; the three documents were then diffed against the current tree. The local database cluster was down (socket refused), so no SQL was executed; the migration claims were checked by reading the migration files.

### F-DOC-17-001 The reviewer test-number uniqueness check cannot fail

- Severity: high
- Aspect: Documents (5.8 runbooks), customer data, authorization
- Where: `docs/RELEASE_CHECKLIST.md:356`; the same query at `docs/OWNER_ACTIONS.md:1922` (another package)
- Effective: yes
- Fixed since the pinned commit: no. Line 356 is unchanged at `docs/RELEASE_CHECKLIST.md:356` in 50a2241, and the query is unchanged at `docs/OWNER_ACTIONS.md:1922`.
- What is wrong: The only guard against mapping an App Review test code onto a real customer's number is `select count(*) from auth.users where phone = '+9665XXXXXXXX';` ("must return **0**"). The repository's own migration records that Supabase Auth stores `auth.users.phone` without a leading plus. A query that looks for a plus-prefixed value therefore returns 0 even when the number is enrolled, so the guard passes in exactly the case it exists to catch.
- Evidence: `docs/RELEASE_CHECKLIST.md:356`: "First verify the number is UNUSED — `select count(*) from auth.users where phone = '+9665XXXXXXXX';` must return **0**. A number already enrolled signs the reviewer into that person's existing account (orders, saved addresses)". `supabase/migrations/20260806120000_erasure_phone_normalization.sql:15-16`: "`profiles.phone_number` is copied verbatim from `auth.users.phone` ... GoTrue stores that WITHOUT a leading '+'." and `:23`: "0 of 1 `auth.users.phone` values carry a '+', 3 of 3 `otp_challenges` rows do". `docs/OWNER_ACTIONS.md:1908-1909`: "Measured live 2026-09-03: 4 of 9 `auth.users` rows already carry a phone number." Same migration, `:132-136`, shows the code normalizing before comparing, which the query does not.
- How to reproduce or confirm: read-only against Production (Phase 7, aggregates only): `select count(*) filter (where phone like '+%'), count(*) filter (where phone is not null) from auth.users;` should show zero plus-prefixed values. Locally, GoTrue is not in the chain harness, so this was not executed; the finding rests on the migration's measured statement.
- Impact: The reviewer login is published in the App Store Connect notes and the Play record as a permanent reusable login. If the number is a real customer's, the reviewer (and anyone reading the notes) signs into that person's account: order history and saved delivery addresses. 4 of 9 auth users held a phone on 2026-09-03, so the case is realistic, not remote. Once a staff account has a phone enrolled it reaches the console.
- Confidence: likely. The plus-less storage is stated as a Production measurement in a migration header, but the live format was not re-read here. A live aggregate read settles it.
- Suggested fix: Make the check compare the digits-only form and the plus form (for example `phone in ('9665XXXXXXXX', '+9665XXXXXXXX')`, or normalize both sides), and say which shape is stored. Change both copies, and add the opposite sample (a number known to be enrolled must return 1) as a procedure step.
- Live step implied: none for the document edit. Phase 7 read to confirm the stored shape.

### F-DOC-17-002 Rollback runbook tells an operator to keep the refund worker off, but it was switched on 2026-11-19

- Severity: medium
- Aspect: Documents (5.8 runbooks), money
- Where: `docs/ROLLBACK.md:173-174` (heading at `:169`, section 7); related `docs/OWNER_ACTIONS.md:119-123` (another package)
- Effective: yes
- Fixed since the pinned commit: no. `docs/ROLLBACK.md` is byte-identical in 50a2241.
- What is wrong: Section 7 lists as a safety rule "keep `payment-refund-worker` in its expected state: off until the owner re-enables it (`OWNER_ACTIONS.md` §47.16)". Section 47.16 is marked done: the job was switched on 2026-11-19 and the owner chose automatic refunds of cancelled paid orders. The expected state is now active. The sibling list in `docs/RELEASE_CHECKLIST.md:452` is worded correctly ("inactive until ... active after it"); the rollback runbook is not.
- Evidence: `docs/ROLLBACK.md:174`: "keep `payment-refund-worker` in its expected state: off until the owner re-enables it (`OWNER_ACTIONS.md` §47.16);". `docs/OWNER_ACTIONS.md:4765-4768`: "**DONE 2026-11-19.** The refund job was switched on at 04:47 UTC on the owner's approval ... cron job 6, `payment-refund-worker`, active". `supabase/migrations/20261018120000_refund_cancelled_paid_orders.sql:112-114`: "The refund job (payment-refund-worker) was switched on 2026-11-19 04:47 UTC on the owner's approval".
- How to reproduce or confirm: read `ROLLBACK.md:174` against `OWNER_ACTIONS.md:4765`. Live state (cron.job `active`) is a Phase 7 read.
- Impact: Someone restoring or rebuilding the environment who follows section 7 literally would treat an active worker as a deviation and switch it off, leaving cancelled paid card orders unrefunded with no alert. Switching a refund job is a payment action and needs owner approval, which limits but does not remove the risk of a wrong correction in an incident.
- Confidence: confirmed (the three statements are quoted). Live state not read.
- Suggested fix: State the expected state as "active since 2026-11-19, per `OWNER_ACTIONS.md` §47.16", keep the instruction to re-verify after a restore, and remove "off until".
- Live step implied: none.

### F-DOC-17-003 Record of processing described the sign-in path as holding a code hash and an IP hash, which the login hook does not

- Severity: medium
- Aspect: Documents (5.8, legal record), personal data
- Where: `docs/RECORD_OF_PROCESSING.md:55` (activity 1)
- Effective: yes
- Fixed since the pinned commit: yes. Current `docs/RECORD_OF_PROCESSING.md:62` rewrites activity 1 (hook stores no code, code hash or IP hash; Supabase Auth's own records named; older verification path separated).
- What is wrong: At the pinned commit the row said the data held for sign-in is "the one-time code's hash and expiry; a hash of the IP address; a record that a code was sent". The customer login path is the Supabase Auth send hook, which generates and stores no code and writes no `otp_challenges` row. Only the older `whatsapp-send-otp` function writes a hash, and its IP hash is an unsalted SHA-256. The row also says nothing of what Supabase Auth itself keeps. A record of processing that misstates what is held is a PDPL Art 31 record that is wrong on its first row.
- Evidence: `supabase/functions/auth-send-sms-whatsapp/index.ts:10`: "generates no code, and stores no `otp_challenges` row — it only _delivers_". `supabase/functions/whatsapp-send-otp/index.ts:14` and `:50`: `crypto.subtle.digest('SHA-256', ...)` and `const ipHash = ip ? await sha256Hex(ip) : null;` (no salt or pepper). `supabase/functions/_shared/whatsappSend.ts:155`: `p_ip_hash: meta.ipHash ?? null`.
- How to reproduce or confirm: read the three quoted locations beside `RECORD_OF_PROCESSING.md:55`.
- Impact: Counsel and SDAIA would be given an inaccurate inventory (data not held is listed; data held by Supabase Auth is missing, including its audit log). Low operational risk, real legal-accuracy risk.
- Confidence: confirmed.
- Suggested fix: already made in the current tree; confirm the current wording stays true when the sign-in path changes.
- Live step implied: none.

### F-DOC-17-004 Record of processing was silent that erasure does not reach the POS, and incomplete about what the POS receives

- Severity: medium
- Aspect: Documents (5.8, legal record), personal data, deletion
- Where: `docs/RECORD_OF_PROCESSING.md:57` (activity 3 retention cell and recipients cell), `:85` (transfer table), `:104-137` (findings)
- Effective: yes
- Fixed since the pinned commit: yes. Current `docs/RECORD_OF_PROCESSING.md:64`, the transfer row, and new finding 7 state it.
- What is wrong: The retention cell says that on deletion "the name, number, notes and address on retained orders are cleared". That is true of our database only. The POS (Lazywait) receives the name, number, address and notes on every ticket, and the server also searches its customer list by phone and stores the returned id on the profile. Nothing in the repository asks Lazywait to forget any of it, and the pinned record neither said so nor listed the profile's POS customer id. It also listed Lazywait against activity 3 only in the transfer table although activity 15 names it as a recipient.
- Evidence: `supabase/migrations/20260919120000_security_audit_db_hardening.sql:63-66`: the erasure nulls `customer_name`, `customer_phone`, `notes`, `address_snapshot` on `orders` only. `supabase/functions/lazywait-sync/index.ts:295` and `:312`: `path: '/crm/customers/search', query: { query: phone }`. `supabase/migrations/20260708130000_lazywait_integration.sql:29`: `profiles.lazywait_customer_id text`. A search of `supabase/functions/account-delete-process/index.ts` for `lazywait` finds nothing; the same search on `lazywait-sync/index.ts` finds the calls above, so the search term works. The wrapper `_shared/lazywait.ts` DELETE support is for catalog items (comment at `:1115`).
- How to reproduce or confirm: `grep -in lazywait supabase/functions/account-delete-process/index.ts` returns no lines; `grep -n "crm/customers" supabase/functions/lazywait-sync/index.ts` returns the two calls.
- Impact: The app's deletion text and the privacy policy promise anonymization of retained records; the record gave no signal that a processor keeps personal data outside that. A data-subject erasure request cannot be fully honoured and the inventory did not say so.
- Confidence: confirmed for the repository; what Lazywait keeps is unknown from the repository.
- Suggested fix: already in the current tree; the underlying gap (erasure request to the POS, or a vendor statement) is X06's finding and an owner decision.
- Live step implied: none for the document.

### F-DOC-17-005 Record of processing omitted the checkout-attempt table, which keeps a copy of the whole address row and the notes with no retention

- Severity: medium
- Aspect: Documents (5.8, legal record), personal data, retention
- Where: `docs/RECORD_OF_PROCESSING.md:53-69` (the table lists 15 activities; none covers `checkout_sessions`)
- Effective: yes
- Fixed since the pinned commit: yes. Current `docs/RECORD_OF_PROCESSING.md:78` adds activity 16.
- What is wrong: `checkout_sessions` stores the order note, the coupon code and a snapshot containing the saved-address row and the item notes, once per online checkout attempt. Sessions expire after 30 minutes but no job deletes them, and deleting a saved address leaves the copies. The pinned record's activity 4 says an address is kept "until the customer deletes the address" and activity 3 describes the order copy; neither mentions the session copy.
- Evidence: `supabase/migrations/20260924120000_place_order_variant_availability.sql:554`: `case when v_address.id is not null then to_jsonb(v_address) else null end,` inside the snapshot. The only deletes of `checkout_sessions` are in the erasure and idempotent-replacement code: `grep -ln "delete from public.checkout_sessions" supabase/migrations/*.sql` lists `20260715120000`, `20260806120000`, `20260826110000`, `20260827110000`, `20260919120000`; a search of the migrations for a cron or sweep on `checkout_sessions` finds only status updates to `expired` (`20260712160000:521`, `20261003120000:267`). The search was first run on `whatsapp_message_logs`, where the known delete is found.
- How to reproduce or confirm: run the two greps above; for the live row count, a Phase 7 aggregate (`count(*)` by status) only.
- Impact: Personal data (address, notes) held beyond the stated retention rule and beyond deletion of the saved address; inventory incomplete.
- Confidence: confirmed in source; live volume not read.
- Suggested fix: already documented in the current tree; the retention period is an owner decision.
- Live step implied: a retention sweep would be a migration (owner approval), not part of the document fix.

### F-DOC-17-006 Release checklist header says updated 2026-08-12 but the body carries amendments to 2026-11-18

- Severity: low
- Aspect: Documents (5.8), truth of comments
- Where: `docs/RELEASE_CHECKLIST.md:3`
- Effective: yes
- Fixed since the pinned commit: no. Line 3 is unchanged in 50a2241 (the only diff is line 15).
- What is wrong: The banner says "Updated 2026-08-12. Keep this checklist aligned with the actual workflow files. A stale checklist is a release risk". The body has dated sections and edits from 2026-09-16, 2026-11-10, 2026-11-11, 2026-11-12, 2026-11-14, 2026-11-17 and 2026-11-18. A reader who trusts the banner discounts the checklist as three months old, or cannot tell which parts were re-verified on which date.
- Evidence: `docs/RELEASE_CHECKLIST.md:3` against `:15` ("_Added 2026-11-18._"), `:162` ("added 2026-11-12"), `:270` ("added 2026-11-10").
- How to reproduce or confirm: read lines 3, 15, 162, 270.
- Impact: Misleads about currency; no harm path by itself.
- Confidence: confirmed.
- Suggested fix: date the banner to the last full re-read and keep the per-section dates.
- Live step implied: none.

### F-DOC-17-007 Rollback runbook counts three later redefinitions of `operations_health_snapshot_internal`; the chain has six

- Severity: low
- Aspect: Documents (5.8), truth of counts
- Where: `docs/ROLLBACK.md:145-146`
- Effective: yes
- Fixed since the pinned commit: no. The file is identical in 50a2241.
- What is wrong: The text says the July body that the `20260807150000` footer re-applies "three later migrations have redefined". Six migrations after it define the function. The conclusion (the footer would drop later cards) is right and is made stronger, but the count is wrong in a section whose point is to be measured.
- Evidence: `grep -c "create or replace function public.operations_health_snapshot_internal"` is 1 in each of `20260820150000_sweeper_operations_health.sql`, `20260820160000_branch_availability_health_card.sql`, `20260925120000_health_card_variant_coverage.sql`, `20261003120000_moyasar_only_payments.sql`, `20261013120000_payment_refund_visibility.sql`, `20261016120000_refund_retry_backoff.sql`. The footer text is at `supabase/migrations/20260807150000_order_flow_health_card.sql:1056-1061`.
- How to reproduce or confirm: `grep -ln "function public.operations_health_snapshot_internal(" supabase/migrations/*.sql` and count the files sorted after `20260807150000`.
- Impact: Minor. Reader may under-estimate how far the footer is out of date.
- Confidence: confirmed.
- Suggested fix: say "later migrations" or give the measured count with its date.
- Live step implied: none.

### F-DOC-17-008 Both runbooks send the operator to a "controlled deployment workflow" that cannot run

- Severity: low
- Aspect: Documents (5.8 runbooks), failure
- Where: `docs/ROLLBACK.md:49`; `docs/RELEASE_CHECKLIST.md:98`
- Effective: yes
- Fixed since the pinned commit: no. Both lines are unchanged in 50a2241.
- What is wrong: Step 5 of the Edge Function rollback says "Use the controlled deployment workflow with the exact function name(s)". The workflow needs the repository secret `SUPABASE_ACCESS_TOKEN`, which has never existed and which `OWNER_ACTIONS.md` section 15 recommends against creating. `DEPLOY.md` says a deploy is by hand (dashboard or CLI), and the same rollback page forbids "the old direct CLI pattern". Following the steps in order during an incident reaches a step with no working path.
- Evidence: `.github/workflows/deploy-functions.yml:21-22`: "SUPABASE_ACCESS_TOKEN has never existed, so all four of its runs died at the CLI"; `:129-130`: "SUPABASE_ACCESS_TOKEN is not set, so nothing can be deployed". `docs/DEPLOY.md:340-343`: "As far as the record shows, the workflow has never deployed anything ... A deploy by hand (Supabase dashboard or CLI) must use the same `verify_jwt` values". `docs/ROLLBACK.md:41`: "Do not use the old direct CLI pattern".
- How to reproduce or confirm: read the three locations together.
- Impact: Delay and improvisation while an Edge Function is failing; the improvisation could skip the `verify_jwt` check that step 3 exists for.
- Confidence: confirmed for the repository; whether the secret exists now is dashboard state (unknown).
- Suggested fix: name the actual approved path (owner-approved deploy through the tool the owner uses, with the `verify_jwt` table in `DEPLOY.md` section 12) or state that the workflow is unarmed.
- Live step implied: none for the document.

### F-DOC-17-009 Release checklist's "full set" of local checks omits gates CI runs

- Severity: low
- Aspect: Documents (5.8 runbooks), tests
- Where: `docs/RELEASE_CHECKLIST.md:23-35`, `:46`
- Effective: yes
- Fixed since the pinned commit: no.
- What is wrong: Section 1 says "for a normal application release run the full set" and lists lint, unit tests, mobile typecheck, design-system check and build. CI also runs the browser end-to-end test, the Edge Function handler tests (`deno test`), and the documentation gate; the checklist names only the Deno typecheck. A release prepared strictly from this list can pass locally and fail the three CI gates it does not mention.
- Evidence: `.github/workflows/production-gates.yml:93-95` (`npm run test:e2e`), `:120-121` (`deno test --no-lock --node-modules-dir=none --allow-env supabase/functions/*/*_test.ts`); `package.json` script `docs:check` runs the generated-reference diff, ownership map, recorded-hash and phone-number checks. The documentation context is itself listed as not required at `RELEASE_CHECKLIST.md:64-66`, so it is the check most likely to be skipped.
- How to reproduce or confirm: compare the workflow steps with the checklist commands.
- Impact: Late CI failures; the documentation gate being advisory means a skipped `docs:check` can merge.
- Confidence: confirmed.
- Suggested fix: add `npm run docs:check`, the end-to-end run and the Deno handler tests to the list.
- Live step implied: none.
