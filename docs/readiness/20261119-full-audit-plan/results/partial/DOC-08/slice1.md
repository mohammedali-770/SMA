# DOC-08 slice 1 findings: docs/LAZYWAIT.md lines 1-1463

Package file: `docs/LAZYWAIT.md` (1484 lines pinned, blob 8a01c0bd755d). This slice read lines 1-1463 in six consecutive ranges (1-250, 251-510, 511-770, 771-1030, 1031-1260, 1261-1463). Lines 1464-1484 belong to slice 2 and were not read for audit.

Pinned tree: `wt/auditplan` (fe53628). Current tree: `wt/auditcur3` (50a2241), where the same file is 1629 lines. I diffed the first 1463 pinned lines against the current file: the current file adds many paragraphs and corrects five statements below.

Method. Every claim about code, migrations, constants, file existence and cross-references in the slice was checked against the pinned tree, then against the current tree. Searches were run only after a known positive (for example `computeBackoffMs` was first found at `_shared/lazywait.ts:1080` before its absence from the worker was claimed). Claims about live state (versions deployed, row counts, ticket numbers, cron job ids) were not checked, and are listed at the end. The 25 repository files the document names exist, and its section cross-references resolve (`MIGRATIONS.md` §42 and §67, `OWNER_ACTIONS.md` §17, §20 and §57, `ORDER_CONFIRMATION_FLOW.md` §11, `PAYMENTS.md` §2, `SUPABASE_API_KEYS.md` §2; commit refs `5c78d17` and `536a6cb` exist).

Two things in the document were checked and are true, so they are not findings: the payload fields `is_paid`, `order_payments`/`payment_amount`, `order_delivery_fee`, `delivery_address` plus the `DELIVER TO` duplicate, and `tax_percentage` withheld (`_shared/lazywait.ts:899`, `:941-948`, `:962`, `:988`, `:1017`; `_shared/posPaidFlag.ts:133`); and the base-URL allowlist (https only, no IP literals, `lazywait.com` plus subdomains, `LAZYWAIT_ALLOWED_HOSTS`: `_shared/lazywait.ts:176-246`).

### F-DOC-08-S1-001 The retry section describes an automatic retry schedule that the database discards, and numbers the code does not use

- Severity: medium
- Aspect: Documentation truth (X17), order lifecycle (X10)
- Where: `docs/LAZYWAIT.md:919-922`, `:930-931`, `:1001-1003`; related `:137-139`
- Effective: yes (the pinned text is false against the pinned code). Current tree: partly corrected.
- What is wrong: the bullet says a retryable failure sets `sync_next_attempt_at = now()+backoff (30s→60s→…→1h, ±20% jitter ...)`, that after `MAX_SYNC_ATTEMPTS (8)` the order goes to `dead_letter`, and that the queue index "pulls due `pending`/`failed` rows". None of that is how the system behaves. Since the `20260813_manual_only_pos_resend` migration a BEFORE trigger nulls `sync_next_attempt_at` for `failed`, `dead_letter` and `blocked`, and both claims select `lazywait_sync_state = 'pending'` only, so a `failed` order is never claimed again until a customer resend or an admin Retry. The retry that does exist uses `POS_RETRY_OFFSETS_MIN = [0, 1, 3, 6, 9]` minutes, `MAX_POS_ATTEMPTS = 5` and a 10-minute deadline. `MAX_SYNC_ATTEMPTS = 8` and `computeBackoffMs` (the 30s→1h function) are exported but not called by any non-test code.
- Evidence: `docs/LAZYWAIT.md:919-921`: "Retryable (429, 5xx, network/timeout): `sync_attempt_count++`, `sync_next_attempt_at = now()+backoff` (30s→60s→…→1h, ±20% jitter ... After `MAX_SYNC_ATTEMPTS` (8) → `dead_letter`". `supabase/migrations/20260813_manual_only_pos_resend.sql:74-75`: `if new.lazywait_sync_state in ('failed','dead_letter','blocked') then new.sync_next_attempt_at := null;`. `supabase/migrations/20261012_cancelled_orders_guard.sql:265`: `where lazywait_sync_state = 'pending'` (batch claim; the single claim at `:296` is the same). `supabase/functions/_shared/lazywait.ts:56-64`: `MAX_POS_ATTEMPTS = 5`, `POS_DEADLINE_MINUTES = 10`, `POS_RETRY_OFFSETS_MIN = [0, 1, 3, 6, 9]`. Search for the dead constants, after finding the positive at `_shared/lazywait.ts:44` and `:1080`: `grep -rn "computeBackoffMs\|MAX_SYNC_ATTEMPTS" supabase/functions --include=*.ts` outside `*.test.ts` shows only the definitions (and an unrelated `computeBackoffMs` in `accountDeletion.ts`). The worker's own schedule is `computePosNextAttempt` (`lazywait-sync/index.ts:708`, `:786`).
- How to reproduce or confirm: read the three files above; on the local chain template, insert an order, set `lazywait_sync_state = 'failed'` with a future `sync_next_attempt_at` and confirm the trigger stores null and `claim_lazywait_sync_batch` returns nothing for it (not run here; read-only audit, the SQL and trigger text are unambiguous).
- Impact: an operator or reviewer reading this section believes a failed order retries on its own within an hour. In fact it sits `failed` until someone presses Retry or the customer resends, and the customer is shown a failure with a resend button. The first half of that is a belief that no one will watch a queue that needs a human.
- Confidence: confirmed (code and migration read; trigger behaviour not executed)
- Suggested fix: rewrite the bullet from the current worker and trigger; delete or label the unused 30s→1h schedule and `MAX_SYNC_ATTEMPTS`.
- Live step implied: none
- Fixed since the pinned commit: partly. `docs/LAZYWAIT.md:962-977` (current) now opens with "Correction 2026-11-24: there is no automatic retry" and `:985-986` rewrites the index sentence. But the correction still tells the reader to read "the 30s→1h schedule, as the worker's code", which is wrong (that function is dead; the worker's schedule is 0/1/3/6/9 minutes over 5 attempts), and the residual-risk box (current `:1075-1080`) still says "the retry re-creates it".

### F-DOC-08-S1-002 The stale-syncing reaper section gives the wrong attempt ceiling and leaves out the branch that stops a duplicate ticket

- Severity: medium
- Aspect: Documentation truth (X17), order lifecycle (X10), duplicate ticket risk
- Where: `docs/LAZYWAIT.md:977`, `:981-984`, `:998-1003`
- Effective: yes
- What is wrong: the section lists two outcomes for a stale `syncing` row. With a ref it becomes `synced`. "Without a ref → `failed` with `sync_attempt_count++` and a backoff delay (safe to resend — no POS ticket was created), or `dead_letter` at the ceiling", with `p_max_attempts default 8`. The live definition has three branches. A row with no ref but with `pos_create_attempted_at` set (the Create Order may have been sent) goes to `confirmation_required`, is never resent and notifies the customer "verifying". Only a row whose marker is null is requeued or dead-lettered. The default ceiling is 5, not 8, and the worker passes `MAX_POS_ATTEMPTS` (5).
- Evidence: `docs/LAZYWAIT.md:977`: "`reap_stale_lazywait_syncs(p_timeout_minutes default 10, p_max_attempts default 8)`". `supabase/migrations/20260721_lazywait_confirmation_lifecycle.sql:467-470`: `p_max_attempts    integer default 5`; `:564-573`: `set lazywait_sync_state = 'confirmation_required' ... where o.lazywait_sync_state = 'syncing' and o.updated_at < v_cutoff and o.lazywait_ref is null and o.pos_create_attempted_at is not null`; `:611`: the requeue branch applies only where `o.pos_create_attempted_at is null`. `supabase/functions/lazywait-sync/index.ts:149`: `p_max_attempts: MAX_POS_ATTEMPTS`. No later migration redefines the function (`grep -ln reap_stale_lazywait_syncs supabase/migrations/*.sql` returns the July 8 original and this file only).
- How to reproduce or confirm: read the function; `supabase/tests/lazywait_reap_test.sql` is the suite for it.
- Impact: low-to-medium. The document's phrase "safe to resend — no POS ticket was created" is only true for the proven-not-sent branch. A reader who applies it to every no-ref stale row would resend orders the POS may already hold.
- Confidence: confirmed
- Suggested fix: describe all three branches and the default of 5, and point to `ORDER_CONFIRMATION_FLOW.md` for the customer messages.
- Live step implied: none
- Fixed since the pinned commit: no. Current `docs/LAZYWAIT.md:1051` and `:1056` carry the same text.

### F-DOC-08-S1-003 An ambiguous 2xx is documented as `blocked`; the worker records `confirmation_required`

- Severity: medium
- Aspect: Documentation truth (X17), order lifecycle (X10)
- Where: `docs/LAZYWAIT.md:925-929`
- Effective: yes
- What is wrong: "Ambiguous 2xx (HTTP success but no usable `order_ref`, or `success` not `true`) → `blocked` (`unexpected_response` / `created_without_ref`), NOT retried ... Admin confirms in Lazywait, then **Retry**". The worker routes every ambiguous Create Order result, including those two reasons, to state `confirmation_required` with `sync_last_error = 'ambiguous_create_order (<reason>)'` and the customer message `pos_confirmation_required`. `blocked` is the terminal 4xx outcome. The two reason strings are produced in `classifyCreateOrderResult` and are not state or blocked reasons. The admin Retry button set is "failed/blocked/dead-letter" (line 1177), so the described flow does not reach a `confirmation_required` order.
- Evidence: `docs/LAZYWAIT.md:925-927`. `supabase/functions/_shared/lazywait.ts:328`: `reason: success === true ? 'created_without_ref' : 'unexpected_response',`. `supabase/functions/lazywait-sync/index.ts:643-657`: `if (outcome.kind === 'ambiguous') { ... lazywait_sync_state: 'confirmation_required', ... sync_last_error: \`ambiguous_create_order (${outcome.reason})\` ... p_notify_status: 'pos_confirmation_required'`. The `blocked`branch is the`// ---- TERMINAL`block that follows at`:662`. The strings occur nowhere else (`grep -rn "unexpected_response\|created_without_ref" supabase src`lists`_shared/lazywait.ts`only; positive control: the same grep finds`:328`).
- How to reproduce or confirm: read the two locations.
- Impact: an operator looking for the order under blocked orders will not find it, and may press Retry (not offered) or resend, where the safe step is to verify in the POS first.
- Confidence: confirmed
- Suggested fix: state `confirmation_required` and the verification path.
- Live step implied: none
- Fixed since the pinned commit: no. Current `docs/LAZYWAIT.md:980-982` is unchanged.

### F-DOC-08-S1-004 Two migrations are described as "not applied" that the ledger records as applied

- Severity: low
- Aspect: Documentation truth (X17), migration state (X03)
- Where: `docs/LAZYWAIT.md:338-339`, `:966-968`
- Effective: yes at the pinned commit; no in the current tree
- What is wrong: line 338-339 says the cancelled-order claim guard `20261012_cancelled_orders_guard` was "written 2026-11-14, not applied"; the same file says at line 934 "applied 2026-11-14, ledger row 117" and again at line 1440 for its follower. The second states that `20260902_orders_index_cleanup.sql` is "**written and not applied** ... Until it is applied, expect to see two" indexes; the ledger records it as applied on 2026-09-02. "Not applied" on a file that is applied is the wrong way round for a repository whose rule is to name the target by version before any apply.
- Evidence: `docs/LAZYWAIT.md:338-339`: "(`status <> 'cancelled'`, `20261012`, gap PG-03; written 2026-11-14, not applied)"; `:934`: "(`20261012`, gap PG-03; applied 2026-11-14, ledger row 117)". `docs/MIGRATIONS.md:1773` (row 117): "**Applied 2026-11-14 17:27:37 UTC**"; `:1734` (row 78): "**Applied 2026-09-02 12:37:37 UTC**". `docs/LAZYWAIT.md:966-968`: "it is **written and not applied** (a §5 owner action — see `docs/MIGRATIONS.md` §42)"; `docs/MIGRATIONS.md:5689`: "## 42. `orders` index cleanup — APPLIED 2026-09-02 (row 78)".
- How to reproduce or confirm: read the quoted lines.
- Impact: contradiction inside one document and against the ledger; the live index count claim ("expect to see two") is wrong.
- Confidence: confirmed against the repository ledger; live state not read
- Suggested fix: state the apply date once and cross-reference.
- Live step implied: none
- Fixed since the pinned commit: yes. Current `docs/LAZYWAIT.md:347` ("applied 2026-11-14 17:27 UTC, ledger row 117") and `:1041-1042` ("it was **applied 2026-09-02 12:37 UTC** (ledger row 78 ...)").

### F-DOC-08-S1-005 The deployment runbook told the reader to run `supabase db push`, which CLAUDE.md section 8 forbids against Production

- Severity: medium
- Aspect: Change control (X18), documentation truth (X17)
- Where: `docs/LAZYWAIT.md:1196-1201`, `:1203`
- Effective: yes at the pinned commit; partly today
- What is wrong: step 1 of the "Deployment" block is `supabase db push  # applies 20260708_lazywait_integration + ...`. CLAUDE.md §8 says `supabase db push` and `supabase migration repair` are "PERMANENTLY FORBIDDEN against Production", and §14 lists "direct Production CLI deploy/db-push shortcuts" among things a document must not leave as current. Step 2 is `supabase functions deploy lazywait-sync lazywait-catalog lazywait-webhook payment-webhook`, a raw deploy of four functions including a payment function, with no mention that each deploy is a §5 owner-approved action.
- Evidence: `docs/LAZYWAIT.md:1198`: "supabase db push # applies 20260708_lazywait_integration"; `:1203`: "supabase functions deploy lazywait-sync lazywait-catalog lazywait-webhook payment-webhook". The Change-control hook (`.claude/hooks/protect-default-branch.sh`) denies the `db push` form only when typed as a command, not when quoted in a document, so the text itself is the risk.
- How to reproduce or confirm: read the lines against CLAUDE.md §8, §5 and §14.
- Impact: a new agent or operator following the runbook top to bottom is led to the exact command the repository bans. The block is also incomplete as a runbook for today's schema (about 140 later migrations, vault-backed scheduler).
- Confidence: confirmed
- Suggested fix: replace with a pointer to `docs/MIGRATIONS.md` and `docs/DEPLOY.md`, and mark the function deploy as owner-approved.
- Live step implied: none
- Fixed since the pinned commit: partly. Current `docs/LAZYWAIT.md:1326-1329` replaces step 1 with "NEVER `supabase db push` against Production (CLAUDE.md §8 ...)". Step 2 (`:1334`) still lists `payment-webhook` with no approval caveat.

### F-DOC-08-S1-006 The scheduler example in step 4 conflicts with the scheduler the migrations install

- Severity: low
- Aspect: Documentation truth (X17), secrets handling (X05)
- Where: `docs/LAZYWAIT.md:1207-1212`, `:1215-1216`
- Effective: yes
- What is wrong: step 4 shows `cron.schedule('lazywait-sync','* * * * *', $$ select net.http_post(url := ..., headers := '{"Content-Type":"application/json","x-sync-secret":"<sync_trigger_secret>"}'::jsonb, body := '{"limit":5}'::jsonb) $$)` (commented out). The repository installs a different design: a job of the same name whose command is only `select public.invoke_lazywait_sync_processor();`, which reads the project URL and secret from Vault and writes a per-tick health row. Running the documented example would replace that job (a named `cron.schedule` call overwrites an existing job of the same name) with one that stores the trigger secret in plain text in `cron.job` and bypasses `lazywait_sync_requests` and `lazywait_sync_cron_health`. The same document's own section "The worker has two modes" (line 1070-1072) describes the vault secret `lazywait_sync_project_url`, which the step 4 example does not use.
- Evidence: `supabase/migrations/20260720_lazywait_sync_scheduler.sql:26-28`: "The secret is NEVER copied into ..."; `:309-313`: `select cron.schedule('lazywait-sync','* * * * *','select public.invoke_lazywait_sync_processor();');`. `docs/LAZYWAIT.md:1208-1212` as quoted.
- How to reproduce or confirm: read both; not executed.
- Impact: only if someone un-comments the example. It would put a server secret into a table readable by roles with `cron` access and silently remove the scheduler's health and secret-handling guarantees. Low likelihood, so low severity.
- Confidence: confirmed (text); the overwrite behaviour of a named `cron.schedule` is documented pg_cron behaviour and was not executed here
- Suggested fix: replace with a pointer to the migration and the Vault secret names.
- Live step implied: none
- Fixed since the pinned commit: no. Current `docs/LAZYWAIT.md:1338-1343`.

### F-DOC-08-S1-007 The CRM section says `customer_id` and `customer_cell` are not sent to Create Order; the payload sends both

- Severity: medium
- Aspect: Documentation truth (X17), data sent to a third party (X06)
- Where: `docs/LAZYWAIT.md:1005-1010`, against `:376-379`, `:457-459`, `:1309-1313`
- Effective: yes
- What is wrong: "No Create-Customer endpoint is confirmed — we don't create Lazywait customers, and `customer_id`/`customer_cell` are NOT sent to Create Order." The payload example in the same file shows `"customer_id": "<profiles.lazywait_customer_id>"`, `"customer_cell": "<local number>", "country_code": "+966"`, line 457 describes how the local number is split, and line 1309-1313 marks the old "not sent" statement as superseded. The code sets both fields whenever it has them. The customer's phone number therefore does go to the POS on every order that carries one.
- Evidence: `docs/LAZYWAIT.md:1009-1010`. `supabase/functions/_shared/lazywait.ts:952`: `payload.customer_id = input.customerId;`; `:958-959`: `payload.customer_cell = phone.cell; payload.country_code = phone.countryCode;`. `docs/LAZYWAIT.md:1309-1313`: "~~... `customer_cell`/`customer_id` in Create Order are **not confirmed** → not sent.~~ **Superseded.**"
- How to reproduce or confirm: read the quoted lines; the worker passes the stored phone at `lazywait-sync/index.ts` near `:238-265`.
- Impact: a privacy reader (the PDPL and processor-disclosure checks in package DLG) who relies on this section would miss that the phone number is disclosed to the POS vendor. The document that should state what is sent says the opposite.
- Confidence: confirmed
- Suggested fix: delete the clause; state that `customer_cell`, `country_code` and (when matched) `customer_id` are sent.
- Live step implied: none
- Fixed since the pinned commit: no. Current `docs/LAZYWAIT.md:1082-1083` is identical.

### F-DOC-08-S1-008 A cash order stuck in `syncing` is said to be invisible to the watchdog; two rules added in September cover it

- Severity: low
- Aspect: Documentation truth (X17), monitoring (X15)
- Where: `docs/LAZYWAIT.md:1074-1076`
- Effective: yes
- What is wrong: "a **cash** order stranded in `syncing` with no ref is invisible to the watchdog as well, since R1 and R7 both require `payment_status = 'paid'`." That was true until `20260831_watchdog_cash_order_coverage` added R12 (`syncing`/`blocked`) and R13 (`dead_letter`) for the unpaid population. The doc uses the statement as the reason the reaper must not be skipped.
- Evidence: `supabase/migrations/20260831_watchdog_cash_order_coverage.sql:364-366`: "R12 UNPAID_ORDER_NOT_SYNCED (critical) — the cash blind spot." and `:406`: "R13 UNPAID_ORDER_DEAD_LETTER (critical) — R7 for the same population."; `docs/MIGRATIONS.md` ledger row 76 records it applied 2026-09-01. `docs/LAZYWAIT.md:1074-1076` as quoted.
- How to reproduce or confirm: read both.
- Impact: the conclusion (do not skip the reaper) still holds; the stated reason does not. A reader may think cash-order failures raise nothing.
- Confidence: confirmed
- Suggested fix: say R12 and R13 cover cash orders, and keep the reaper argument on its own merits.
- Live step implied: none
- Fixed since the pinned commit: no. Current `docs/LAZYWAIT.md:1148-1150`.

### F-DOC-08-S1-009 The payment sections still describe a removed call as live, and one cross-reference points at a heading that does not exist

- Severity: low
- Aspect: Documentation truth (X17)
- Where: `docs/LAZYWAIT.md:1083-1098`, `:1252-1255`, `:534-535`
- Effective: yes
- What is wrong: three separate items. (1) The heading "Online payment (prepared, not live)" sits above a paragraph written in the present tense about a best-effort `update-online-payment` call; the next paragraph says the call was removed on 2026-11-19, and elsewhere the document reports 12 of 13 paid card payments, so card payment is live. (2) "Payment endpoints (`update-cash-payment`, `update-online-payment`) are typed/serialized/validated only in this client. _(2026-11-12: ... the live call is the one in "Online payment" above, and it runs only once online payment is on.)_" The live call no longer exists. (3) Line 534-535 says "(see "The separate payment call is removed" below)"; no heading of that name exists (the text is a bold lead-in "**REMOVED 2026-11-19**" at line 1100).
- Evidence: `docs/LAZYWAIT.md:1100`: "**REMOVED 2026-11-19 — the paragraph above is history.** The call was deleted". Code: `grep -rn "update-online-payment" supabase/functions --include=*.ts` outside tests finds only comments (`moyasarVerify.ts:509`, `paymentSync.ts:10`, `posPaidFlag.ts:63-77`) and the typed client's builder `lazywaitApi.ts:642`; no handler calls it. The typed client has no importer in non-test code (`grep -rln "lazywaitApi'"` outside tests is empty), matching the heading "additive, not yet wired live".
- How to reproduce or confirm: run the two greps.
- Impact: a reader may conclude a separate payment call still runs, or that online payment is off.
- Confidence: confirmed
- Suggested fix: retitle, and rewrite the 1252 note; point the cross-reference at "REMOVED 2026-11-19".
- Live step implied: none
- Fixed since the pinned commit: no. Current `docs/LAZYWAIT.md:1211`, `:577`, `:1385-1386`.

### F-DOC-08-S1-010 "Recommended next task" asks to close Q8 and widen "once Q8 is closed", but the same file records Q8 as answered

- Severity: low
- Aspect: Documentation truth (X17), contradiction inside one document
- Where: `docs/LAZYWAIT.md:1340-1354`, against `:766-782`, `:1317-1319`
- Effective: yes
- What is wrong: "1. **Close Q8 by looking at a printed delivery ticket.** If `delivery_address` renders, drop the duplicate line from `order_details`" and "3. **Widen to all branches** once Q8 is closed." Lines 774-782 say "**Q8 is therefore answered ... the POS does not render `delivery_address`**" and "Do **not** remove it". The Lazywait API reference agrees (`docs/integrations/Lazywait_API_Reference.md:296`, "Q8 — ANSWERED, negatively"). The next-task list is a leftover from before the 2026-08-27 inspection, and its step 1 would send an operator to repeat a question already answered. Step 3's gate is already satisfied.
- Evidence: the quoted lines above and `docs/integrations/Lazywait_API_Reference.md:296`.
- How to reproduce or confirm: read both ends.
- Impact: planning confusion; the instruction to "drop the duplicate line" if a row renders is the safe one, but the document should not leave the question open.
- Confidence: confirmed
- Suggested fix: replace the list with the real remaining decisions (the four parked orders, branch rollout owner decision).
- Live step implied: none
- Fixed since the pinned commit: no. Current `docs/LAZYWAIT.md:1480-1494`.

### F-DOC-08-S1-011 Add-on state is contradictory: "never imported" and "no modifier is mapped" against the 2026-08-26 import of ten mapped add-ons

- Severity: low
- Aspect: Documentation truth (X17)
- Where: `docs/LAZYWAIT.md:244-277`, `:441-446`, `:567-586`, `:645-650`, against `:652-739`
- Effective: yes
- What is wrong: lines 244-247 say "Add-on groups have never imported a single record" and 262-273 say what `/menu/addons-groups` returns is something "nobody has captured". Lines 694-739 (the 2026-08-26 pull) describe the real group payload, the import that created two groups and ten mapped add-ons, and the importer that consumes it. Lines 441-446 say the price decomposition is "inert while zero modifiers are mapped ... settle it before mapping the first add-on" (Q10), while ten add-ons carrying `lazywait_addon_id` have been live since 2026-08-26 (at price 0.00, so the subtraction is zero, as line 739 notes). Lines 645-650 say "all **three** live modifiers are unmapped" while line 662 shows 13 modifiers, 10 mapped. Q10 itself is still open (`Lazywait_API_Reference.md:306`), so the warning is still the right one; it is the "before mapping the first" timing that is stale.
- Evidence: `docs/LAZYWAIT.md:244`, `:441-446`, `:662-667` (table "modifiers 3 → 13"), `:736-739`. `supabase/migrations/20260826_import_lazywait_addon_groups.sql:195` inserts `lazywait_addon_id`.
- How to reproduce or confirm: read the lines.
- Impact: low today because every mapped add-on is free; the first priced add-on will test the open Q10 against a document that says nothing is mapped.
- Confidence: confirmed (the contradiction); the live counts are not verified
- Suggested fix: date-stamp the 2026-08-24 paragraphs as history and rewrite the Q10 caution for the present.
- Live step implied: none
- Fixed since the pinned commit: no. Current `docs/LAZYWAIT.md:244`, `:470`, `:690`.

### F-DOC-08-S1-012 The Testing section lists two of the twelve Lazywait SQL suites

- Severity: info
- Aspect: Tests (X19), documentation truth (X17)
- Where: `docs/LAZYWAIT.md:1292-1306`
- Effective: yes
- What is wrong: the section names `lazywait_reap_test.sql` and `lazywait_mapping_test.sql`. `supabase/tests/` holds twelve `lazywait_*` or `admin_lazywait_*` suites, including the fencing, pre-send concurrency, requeue, delivery-sync, scheduler, confirmation-lifecycle and add-on import suites that the document itself relies on elsewhere. The TypeScript list names four test files; seven `lazywait*.test.ts` files exist in `_shared`, plus the wiring and payment suites the document cites elsewhere. The reader cannot tell what protects the retry and gate behaviour described above.
- Evidence: `ls supabase/tests | grep -i lazywait` (positive: both named suites appear in it) returns twelve names.
- How to reproduce or confirm: run the `ls`.
- Impact: none beyond a worse map of coverage.
- Confidence: confirmed
- Suggested fix: link to a generated list or the ownership map instead of enumerating.
- Live step implied: none
- Fixed since the pinned commit: no.

### F-DOC-08-S1-013 Deployment status is scattered and dated: "LIVE, version 4", "v5", "v6", "v15", and a heading saying "source only" above a deployed change

- Severity: info
- Aspect: Documentation truth (X17)
- Where: `docs/LAZYWAIT.md:408-411`, `:622`, `:1119`, `:1150`, `:1248`, `:1394`
- Effective: yes
- What is wrong: the file names `lazywait-sync` as v4, v5, v6 and v15 in different places, each correct as of its date, with no single "current deployed version" statement. The heading "Two silent failure modes, fixed 2026-09-02 (source only — see Deployment)" is followed at line 1150 by "DEPLOYED 2026-09-02 as version 2". History kept on purpose is not stale by itself (PLAN 5.8), but a heading that reads "source only" over a deployed change is presented as current. The current file adds v26 and v27 paragraphs, so the pattern persists.
- Evidence: the quoted lines.
- How to reproduce or confirm: read them. The deployed versions are live state and were not checked.
- Impact: a reader cannot find what runs without reading the whole file.
- Confidence: confirmed (text); live versions unknown
- Suggested fix: one dated "currently deployed" line at the top, owned by the deploy ledger.
- Live step implied: none
- Fixed since the pinned commit: no.

### F-DOC-08-S1-014 New drift after the pin: "resolves it before the stale reaper" is false in the current worker

- Severity: low
- Aspect: Documentation truth (X17)
- Where: `docs/LAZYWAIT.md:121-124` (same line numbers in both trees)
- Effective: yes in the current tree; the statement was true at the pinned commit
- What is wrong: "`lazywait-sync` resolves it **before** the stale reaper and **before** `claim_lazywait_sync_batch`". In the pinned worker the base URL is resolved at `lazywait-sync/index.ts:64` before the reaper at `:147`, so this was true. After the 2026-11-24 change (F-X09-002) the current worker runs the reaper at `:128` and resolves the base URL at `:182`; the current document says so in its new paragraph at `docs/LAZYWAIT.md:1157-1210`, but line 121 was not updated, so the file contradicts itself.
- Evidence: `wt/auditcur3/supabase/functions/lazywait-sync/index.ts:128` (`reap_stale_lazywait_syncs`), `:182` (`resolveLazywaitBaseUrl(...)`), `:213-214` (claims); `wt/auditplan/.../index.ts:64` and `:147`.
- How to reproduce or confirm: read both trees.
- Impact: low; the property that matters (nothing is claimed or sent before the URL is resolved) still holds in both.
- Confidence: confirmed
- Suggested fix: reword to "before any claim".
- Live step implied: none
- Fixed since the pinned commit: not applicable; it is a regression of the document introduced after the pin.

## Cross-references for other packages (not findings of this slice)

- `supabase/functions/_shared/lazywait.ts:462-464` and `:998-1000` still say `is_paid` is "still NOT sent" and that payment work is frozen, while `:962` sets it and `docs/LAZYWAIT.md:521-546` documents it as sent since 2026-11-19. The header comment at `:36-42` still names `paymentSync.ts` as a remaining consumer of `DEFAULT_BASE_URL`; `paymentSync.ts` no longer references it. Both belong to the EFL package.
- `computeBackoffMs` and `MAX_SYNC_ATTEMPTS` in `_shared/lazywait.ts:44`, `:1080` are dead outside tests (see F-DOC-08-S1-001).

## Claims about live state, marked for Phase 7 (not verified here)

Lines 24-27 (live `base_url`, last written 2026-07-24); 408-411 and 622-643 (deployed versions 4 and 5, byte-identical readbacks); 570-586 (mapping counts, pull history); 652-685 (add-on import counts, 55 of 61 products active); 741-746 and 752-756 (tickets #3 and #9); 814-819 (four order timings); 944-957 (applied 2026-11-18, deployed push-dispatch v10); 1032 ("0 of 10 rows"); 1055 ("cron job 2"); 1150-1172 (webhook v2 and probe results); 1389-1396 (lazywait-sync v15, catalog v7, base URL read live); 1421-1430 (step 9 cleanup; "Until then the live bundles keep the old kick"). No secrets, personal data or runs of nine or more digits were found in the lines read; the only addresses are deliberately not quoted (line 763).
