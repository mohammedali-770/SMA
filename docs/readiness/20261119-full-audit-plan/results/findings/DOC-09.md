# DOC-09 findings: Lazywait pilot runbook and legal documents audit

Package: `docs/LAZYWAIT_PILOT.md` (lines 1-350, blob `9eee032ad5d7`) and
`docs/LEGAL_DOCUMENTS_AUDIT.md` (lines 1-174, blob `cdcd8bcab824`), both read
in full at the pinned commit. Blobs recomputed with `git hash-object` on disk
and equal to `ledger.tsv`. The package has no code units (`units.tsv` holds no
DOC-09 row). Lenses: PLAN.md 5.1 on every line and 5.8 (claims register at
`results/notes/claims/DOC-09.md`). Every finding was re-opened in the current
tree (`auditcur3`, 50a2241). Between the two trees `docs/LEGAL_DOCUMENTS_AUDIT.md`
is byte-identical, and `docs/LAZYWAIT_PILOT.md` differs in one paragraph
(line 340, corrected on 2026-11-24), which partly fixes
F-DOC-09-008. The code, migrations and admin components the findings rest on
were compared in both trees and are unchanged on every point cited.

The local Postgres cluster (`/var/run/postgresql`, cluster 16/main) was down,
and the template database could not be reached, so nothing here was executed
against a database. Each finding that rests on SQL behaviour says so and names
the migration text it rests on instead.

No critical or high finding. `LAZYWAIT_PILOT.md` carries a historical banner
(lines 3-9) that retires only the delivery rows. The rest of the runbook is
presented as runnable, and several of its recipes are false or harmful against
the system as it stands: six medium findings. The legal audit is a living
document (it has entries dated 2026-09-09 and 2026-11-18) that still presents
2026-09-08 verdicts as current: two medium findings, two low.

### F-DOC-09-001 The pilot runbook says the worker is not scheduled and gives a `cron.schedule` snippet that would replace the live scheduler with one that stores the secret in plain text

- Severity: medium
- Aspect: documentation truth, runbook harm, secrets
- Where: `docs/LAZYWAIT_PILOT.md:50-51`, `:274-275`, `:299-307`; `supabase/migrations/20260720120000_lazywait_sync_scheduler.sql:310-314`; job name `lazywait-sync`
- Effective: yes
- What is wrong: Section 0 states "The worker is not scheduled" and section 7 offers a `cron.schedule('lazywait-sync', '* * * * *', ...)` statement that calls `net.http_post` with the trigger secret written inline in the command. A cron job named `lazywait-sync` has existed since `20260720120000_lazywait_sync_scheduler.sql`, which calls `public.invoke_lazywait_sync_processor()`, reads the secret live from `integration_settings` and never stores it in `cron.job`. The same runbook says elsewhere (line 142) that "the live `lazywait-sync` cron job sends no Supabase key", so the document contradicts itself. In pg_cron, scheduling an existing name replaces that job; the repository's own comment says so. Section 7's "Stop the worker entirely: simply stop triggering it" is also wrong: the cron job runs every minute and `order-intake` kicks the worker per order, so stopping requires `cron.unschedule` and disabling the integration, not "stop triggering".
- Evidence: `docs/LAZYWAIT_PILOT.md:50` "1. **The worker is not scheduled** — trigger `lazywait-sync` manually during the pilot (§2), or add a `pg_cron` schedule (§7 has the snippet)."; `:305` `'x-sync-secret','<SYNC_TRIGGER_SECRET>'),`; `:274` "**Stop the worker entirely:** simply stop triggering it." Migration `20260720120000_lazywait_sync_scheduler.sql:310-314` `select cron.schedule('lazywait-sync','* * * * *','select public.invoke_lazywait_sync_processor();');` and `:26` "The secret is NEVER copied into Vault, cron.job, Edge env, the ledger, the health view, or logs." and `:81` "SELF-VERIFYING: refuses to apply if a 'lazywait-sync' cron job already exists." Upsert behaviour: `20260911120000_otp_retention_sweep.sql:53` "safe: cron.schedule(name, ...) upserts by name." Known positive for the job name: `:89` `from cron.job where jobname = 'lazywait-sync'`.
- How to reproduce or confirm: on a clone of the template (not run here, cluster down), `select cron.schedule('lazywait-sync','* * * * *','select 1');` then `select jobid, command from cron.job where jobname='lazywait-sync';` and expect one row carrying the new command. Compare with the migration's job row. The live job's existence is a Phase 7 read.
- Impact: an operator following section 7 on Production overwrites the durable-ledger driver (`lazywait_sync_requests`, `lazywait_sync_cron_health`, the health center and alerts that watch that job) with a driver that has no ledger, and writes the sync trigger secret into `cron.job.command`, readable by anyone who can read `cron.job`. The worker still runs, so the failure is quiet: monitors that depend on the ledger go blind, and the secret now lives where the design says it must never be.
- Confidence: likely. The replace-on-same-name behaviour is the repository's own stated property of pg_cron, not run by this auditor.
- Suggested fix: delete the "not scheduled" claim and the snippet; say the job exists, how to read `lazywait_sync_cron_health`, and that stopping is `cron.unschedule('lazywait-sync')` plus the Enabled switch.
- Live step implied: none for the fix. Whether the job and its command are as the migration left them is a Phase 7 read of `cron.job`.
- Fixed since the pinned commit: no. Current `docs/LAZYWAIT_PILOT.md:50`, `:274`, `:301` are unchanged. `docs/LAZYWAIT.md:1338-1339` carries the same example (another package).

### F-DOC-09-002 The failure table and the GO criteria describe automatic retry and an 8-attempt dead-letter that the worker no longer performs

- Severity: medium
- Aspect: documentation truth, state machine, runbook
- Where: `docs/LAZYWAIT_PILOT.md:44`, `:256-257`, `:326`; code `supabase/functions/_shared/lazywait.ts:44`, `:56`, `:333-351`; `supabase/functions/lazywait-sync/index.ts:603-674`; `supabase/migrations/20260813143000_manual_only_pos_resend.sql:1-31`, `:67-72`
- Effective: yes
- What is wrong: Row 5 says a 5xx or network error makes the order `failed` with `sync_next_attempt_at = now()+backoff`, that it auto-retries, and that "after 8 attempts" it becomes `dead_letter`. Row 6 says a recovered ref-less order goes "`failed` (requeued)". Section 8 makes "a retryable error retries with backoff" a critical GO item. None of that holds. Since the confirmation lifecycle (`20260721120000`) a 5xx, a timeout and a network failure are classed **ambiguous** and end in `confirmation_required`, never auto-retried, because Create Order has no idempotency key. Only HTTP 429 is a safe retry, bounded by `MAX_POS_ATTEMPTS = 5` and a 10-minute deadline. Since `20260813143000_manual_only_pos_resend.sql` the claim RPCs take `pending` only and a trigger forces `sync_next_attempt_at` to null for `failed`, `dead_letter` and `blocked`, so a `failed` row is inert. The "8" is `MAX_SYNC_ATTEMPTS`, a constant used only by a backoff unit test. A wrong `base_url` does not make orders `failed` either: the worker returns 500 before claiming anything. Line 44 also says the Retry button "resets attempt count"; the redefinition in `20260721120000` was written precisely because that behaviour "produc[ed] exactly that false success".
- Evidence: `docs/LAZYWAIT_PILOT.md:256` "| 5 | **Retryable network/5xx** — (e.g. wrong `base_url` host, or Lazywait 5xx) | order → `failed`, `sync_attempt_count++`, `sync_next_attempt_at=now()+backoff`; auto-retries; after 8 attempts → `dead_letter` |"; `:326` "safely; a retryable error retries with backoff."; `:44` "resets attempt count". Code: `supabase/functions/_shared/lazywait.ts:345-347` "if (status >= 500) { // 5xx: the POS could have processed the order before failing. Ambiguous."; `:334-344` status 0 ambiguous; `:333` `if (status === 429) return { kind: 'safe_retry', ...`; `:56` `export const MAX_POS_ATTEMPTS = 5;`; `:44` `export const MAX_SYNC_ATTEMPTS = 8;` (a search for its uses outside tests found none; positive control: the same search finds the definition). Worker `index.ts:643-659` ambiguous writes `lazywait_sync_state: 'confirmation_required'`, `sync_next_attempt_at: null`. Migration `20260813143000_manual_only_pos_resend.sql:4` "A failed order is inert: the scheduled worker cannot claim it again." and `:12` `where lazywait_sync_state = 'pending'`. The unit test that pins the classification: `supabase/functions/_shared/lazywait.test.ts:971-974` "5xx is AMBIGUOUS (provider_5xx)". `20260721120000_lazywait_confirmation_lifecycle.sql:676-677` "The prior definition (20260708140000) reset the attempt count and left the expired deadline in place, producing exactly that false success."
- How to reproduce or confirm: read the cited lines; run `npx vitest run supabase/functions/_shared/lazywait.test.ts` and see the 5xx case assert `ambiguous`. A SQL replay of the claim predicate on a clone was not run (cluster down).
- Impact: an operator running the failure drills expects to watch an order retry and dead-letter after eight tries, sees `confirmation_required` instead, and either concludes the pilot failed or builds an acceptance record against behaviour that cannot occur. The one GO item that tests retry cannot be satisfied except by provoking a 429.
- Confidence: confirmed
- Suggested fix: rewrite rows 4 to 6 and the GO item from the current classifier (429 retries up to five attempts inside ten minutes; 5xx, timeout and network error go to `confirmation_required` and need a human), and drop "resets attempt count".
- Live step implied: none
- Fixed since the pinned commit: no. Current `docs/LAZYWAIT_PILOT.md:44`, `:256`, `:326` are unchanged, and the code cited is unchanged in 50a2241.

### F-DOC-09-003 The recovery recipes (Retry, raw-SQL requeue, "mark it synced manually") do not work as written and one contradicts the worker's states

- Severity: medium
- Aspect: documentation truth, runbook harm, duplicate or lost POS tickets
- Where: `docs/LAZYWAIT_PILOT.md:255`, `:276-282`, `:291-298`; `supabase/migrations/20260721120000_lazywait_confirmation_lifecycle.sql:105-116`, `:633-650`; `20260813143000_manual_only_pos_resend.sql:25-26`; `20260827120000_lazywait_delivery_sync.sql:121-133`; `20260721130000_lazywait_synced_ref_guard.sql:1-19`
- Effective: yes
- What is wrong: (a) Row 4 says "fix token + **Retry**". `lazywait_requeue_eligibility` refuses with `deadline_expired` once ten minutes have passed since the order first became `pending`; the deadline is "anchored to FIRST eligibility and is never reset by a later retry/requeue". An operator who rotates the token after the test order is more than ten minutes old gets a refusal, not a retry. (b) The raw `update ... set lazywait_sync_state='pending'` recipe does not get around that: the claim requires `now() < pos_sync_deadline_at`, and the reaper's branch (d) then sweeps a `pending` order past its deadline to `dead_letter` and queues a customer-visible `pos_failed` notification. The recipe also resets `sync_attempt_count`, which the RPC deliberately does not, and skips the cancelled-order and eligibility checks the RPC applies. (c) Lines 296-298 tell the operator to look for a `blocked` order whose reason is `created_without_ref` or `unexpected_response`. Those outcomes are now `confirmation_required` (`pos_confirmation_reason` set, `sync_blocked_reason` empty), so a search keyed on `blocked` finds nothing, and the surfacing path is `list_pos_confirmation_required`. (d) "Mark it synced manually" has no safe method: `record_lazywait_sync` coerces any `synced` request without a usable ref to `confirmation_required`, so only a raw table update could do it, and the doc offers none.
- Evidence: `docs/LAZYWAIT_PILOT.md:279-281` "update public.orders set lazywait_sync_state='pending', sync_attempt_count=0, sync_next_attempt_at=now(), sync_last_error=null, sync_blocked_reason=null where id='<ORDER_ID>';"; `:296-298` "If a `blocked` order's reason is `created_without_ref`/`unexpected_response`, **check the POS first** ... (mark it synced manually or leave blocked)". `20260721120000_lazywait_confirmation_lifecycle.sql:105-106` "anchored to FIRST eligibility and is never reset by a later retry/requeue"; `:633-634` "(d) budget expired while still queued (past deadline, never confirmed) -> dead_letter"; `:649` `select 'pos_sync', id, 'pos_failed', 'pending' from swept`. `20260813143000_manual_only_pos_resend.sql:25` `and (pos_sync_deadline_at is null or now() < pos_sync_deadline_at)`. `20260827120000_lazywait_delivery_sync.sql:131` `when p_deadline_at is not null and now() >= p_deadline_at then 'deadline_expired'`. Worker `lazywait-sync/index.ts:643-659` and `lazywait.ts:326-331` (2xx without a usable ref is `ambiguous`, reasons `created_without_ref` or `unexpected_response`). `20260721130000_lazywait_synced_ref_guard.sql:13-16` "any requested `synced` transition without a canonical USABLE ref is coerced atomically to `confirmation_required`".
- How to reproduce or confirm: on a clone, insert a test order, wait out or backdate `pos_sync_deadline_at`, call `requeue_lazywait_order` as an admin and read the `deadline_expired` refusal. Not run here (cluster down); the refusal text is in `20260827120000_lazywait_delivery_sync.sql:166-175`.
- Impact: the runbook's own safety net ("rely on the built-in guards and do not manually re-POST") is undermined by a raw-SQL recipe that bypasses two of those guards, and its recovery path for the most dangerous outcome (a 2xx with no ref, where a ticket may exist) points at the wrong state. A customer can receive a "failed" message for an order an operator thought they had revived.
- Confidence: confirmed for the text and the predicates; the end-to-end sweep after a raw requeue is read from SQL and not executed.
- Suggested fix: replace with "Retry works only inside the ten-minute window; after that verify at the POS" and point ambiguous outcomes at the confirmation-required list; drop the raw requeue recipe.
- Live step implied: none for the fix.
- Fixed since the pinned commit: no. Current `docs/LAZYWAIT_PILOT.md:255`, `:276-298` are unchanged.

### F-DOC-09-004 The GO / NO-GO decision still requires a delivery order to be blocked and treats a transmitted delivery order as a halt condition

- Severity: medium
- Aspect: documentation truth, internal contradiction, runbook harm
- Where: `docs/LAZYWAIT_PILOT.md:324`, `:333`, `:349-350`; compare `:3-9`, `:75`, `:254`
- Effective: yes
- What is wrong: The banner and two of the three delivery items are struck through as retired on 2026-08-27 (checklist item at line 75, failure row 3 at line 254). The third and fourth places that carry the same rule are not: the section 8 GO list says "A delivery order is `blocked` and never sent" as a critical item, and the NO-GO list says "A delivery order is transmitted to the POS" is a reason to halt. Section 9 still says to revisit delivery "once Lazywait confirms those schemas". Delivery has synced since 2026-08-27, so a correct run today fails the GO criterion and trips the NO-GO one.
- Evidence: `docs/LAZYWAIT_PILOT.md:324` "- [ ] **[C]** A delivery order is `blocked` and never sent."; `:333` "- A **delivery** order is transmitted to the POS."; `:75` "~~**[C]** Delivery sync verified **blocked** ...~~ **Retired 2026-08-27**". Code: `supabase/functions/lazywait-sync/index.ts:22-23` "PICKUP AND DELIVERY are both synced. Delivery was enabled on 2026-08-27"; `src/components/admin/LazywaitPanel.tsx:197` "Delivery orders sync like pickup."
- How to reproduce or confirm: read the cited lines; there is no other reading of "transmitted" for a delivery order.
- Impact: someone who follows section 8 as the acceptance gate reads a healthy system as NO-GO and is instructed to "halt (flip Enabled OFF)". That stops all POS sync, including pickup orders for real customers, and triggers the consequences in F-DOC-09-006.
- Confidence: confirmed
- Suggested fix: strike lines 324 and 333 and line 349-350 with the same dated annotation used at line 75.
- Live step implied: none
- Fixed since the pinned commit: no. Current `docs/LAZYWAIT_PILOT.md:324`, `:333`, `:349-350` are unchanged; only line 340 was edited.

### F-DOC-09-005 The "preferred" Admin UI path cannot set the one secret the worker requires, and the SQL alternative replaces the whole configuration and switches the integration off

- Severity: medium
- Aspect: documentation truth, runbook harm, configuration
- Where: `docs/LAZYWAIT_PILOT.md:102-125`; `src/components/admin/IntegrationCard.tsx:86-104`; `supabase/migrations/20260710170000_email_integration.sql:47-60`; `supabase/functions/lazywait-sync/index.ts:42-45`
- Effective: yes
- What is wrong: Section 2.3 lists `sync_trigger_secret` among the values to enter in the Admin UI Lazywait card and calls it REQUIRED (the worker returns 503 without it). The card offers `api_token` and `webhook_secret` only, so the required secret cannot be set from the UI. The fallback SQL, `update public.integration_settings set enabled=false, public_config=jsonb_build_object(...), secret_config=jsonb_build_object(...)`, assigns whole objects: any other key already in either object is dropped, `enabled` is forced to `false` (which turns the live POS sync off), and a placeholder for `webhook_secret` left unfilled would overwrite the stored value. The Admin UI path merges (`||`) on save; the runbook's SQL does the opposite.
- Evidence: `docs/LAZYWAIT_PILOT.md:108-110` "`sync_trigger_secret` = `<SYNC_TRIGGER_SECRET>` (secret; **REQUIRED** — the `lazywait-sync` worker fails closed and returns 503 until this is set". `src/components/admin/IntegrationCard.tsx:101-104` `secretFields: [ { key: 'api_token', label: 'API Token (lw_live_…)' }, { key: 'webhook_secret', label: 'Webhook Secret' }, ],`. A search of `src` and `apps` for `sync_trigger_secret` finds only `src/components/admin/IntegrationCard.test.ts:58` (an assertion that it is not a public field); positive control: the same search finds `webhook_secret` in the card. Worker `index.ts:42-45` "if (!triggerSecret) { return json({ error: 'sync trigger secret not configured' }, 503); }". SQL: `docs/LAZYWAIT_PILOT.md:116-124`. Merge on save: `20260710170000_email_integration.sql:56-59` `then coalesce(s.secret_config, '{}'::jsonb) || p_secret_config`.
- How to reproduce or confirm: open `IntegrationCard.tsx` and list the lazywait `secretFields`; read the worker gate. The SQL effect on `enabled` is read from the statement, not run.
- Impact: a person setting up or rotating credentials from this section cannot satisfy the required secret through the console and is pushed to hand-written SQL, whose literal text disables the integration and rewrites both config objects. Run against Production that stops POS sync and, after ten minutes of queued orders, dead-letters them (F-DOC-09-006). A token pasted into the SQL editor also stays in editor history.
- Confidence: confirmed
- Suggested fix: state that the trigger secret is set in SQL only, give a merge form (`secret_config = secret_config || jsonb_build_object(...)`, no `enabled` assignment), or add the field to the card.
- Live step implied: none for the fix. Adding a card field is a console change, not a deploy of anything frozen.
- Fixed since the pinned commit: no. Current `docs/LAZYWAIT_PILOT.md:102-125` is unchanged and the current card still lists two secret fields. `supabase/migrations/20260720120000_lazywait_sync_scheduler.sql:24-25` ("Rotating it in the Admin UI takes effect on the next tick") carries the same false premise.

### F-DOC-09-006 The "fastest kill switch" omits that orders queued while the integration is off are dead-lettered and customers are told they failed

- Severity: medium
- Aspect: documentation truth, runbook harm, order lifecycle
- Where: `docs/LAZYWAIT_PILOT.md:268-273`, `:315`, `:327`; `supabase/functions/lazywait-sync/index.ts:34-35`, `:146-162`; `supabase/migrations/20260721120000_lazywait_confirmation_lifecycle.sql:633-650`
- Effective: yes
- What is wrong: Section 7 says that with Enabled OFF "New orders still queue as `pending` but are never transmitted", and section 8 treats halting as flipping Enabled OFF. It does not say what happens next. Each order gets a ten-minute deadline when it first becomes `pending`. The worker returns `disabled` before it runs the reaper, so nothing sweeps while off. When the integration is switched back on, the first run's reaper (branch d) moves every `pending` or `failed` order past its deadline to `dead_letter` and queues a `pos_failed` notification for each. Those orders are never sent to the POS, and the claim predicate refuses them. A short switch-off therefore converts every order placed meanwhile into a failure the customer is told about; recovery is the manual customer or admin resend path, which the runbook does not mention.
- Evidence: `docs/LAZYWAIT_PILOT.md:270-273` "toggle **Enabled OFF** ... The worker then returns `{"status":"disabled"}` and sends nothing. New orders still queue as `pending` but are never transmitted." Worker `index.ts:35` `if (!cfg || !cfg.enabled) return json({ status: 'disabled', reason: 'lazywait not enabled' }, 200);` before the reaper call at `:147`. Reaper `20260721120000_lazywait_confirmation_lifecycle.sql:633-651` (state `dead_letter`, `sync_last_error = 'pos_sync_deadline_exceeded'`, `notification_log ... 'pos_failed'`). The worker is the reaper's only production caller: a search for `reap_stale_lazywait_syncs` across `supabase/functions` finds the call at `lazywait-sync/index.ts:147` and a comment in `order-intake/index.ts:242`; positive control: that search finds both.
- How to reproduce or confirm: on a clone, create a `pending` order, set its `pos_sync_deadline_at` in the past, call `reap_stale_lazywait_syncs()` and read the state and the `notification_log` row. Not run here (cluster down).
- Impact: a pilot operator, or someone using this page as the incident procedure, treats the switch as harmless and reversible. For a branch taking real cash orders it silently turns each queued order into a failure and a customer notification, with the kitchen never receiving it.
- Confidence: likely. The path is read from the migration and worker; the notification fan-out to a real device is not exercised.
- Suggested fix: add the ten-minute rule and the dead-letter-on-resume consequence to the kill-switch bullet, with the resend path.
- Live step implied: none
- Fixed since the pinned commit: no. Current `docs/LAZYWAIT_PILOT.md:268-273` is unchanged.

### F-DOC-09-007 The deployment section tells the operator to run `supabase db push`

- Severity: low
- Aspect: documentation truth, change control
- Where: `docs/LAZYWAIT_PILOT.md:66`, `:88-92`, `:319`
- Effective: yes
- What is wrong: Section 2.1 gives `supabase db push  # applies all migrations, incl. the 3 lazywait ones`, and the checklist item at line 66 is "DB migrations pushed". `CLAUDE.md` section 8 says `supabase db push` is permanently forbidden against Production, and the repository hook denies it. A bulk push would also take the frozen Moyasar file first, as `CLAUDE.md` section 8 explains at length. The banner at lines 3-9 retires the delivery rows only, so this command is not marked historical.
- Evidence: `docs/LAZYWAIT_PILOT.md:90` `supabase db push          # applies all migrations, incl. the 3 lazywait ones`. `CLAUDE.md:188` "`supabase db push` and `supabase migration repair` are **PERMANENTLY FORBIDDEN** against Production." `.claude/hooks/protect-default-branch.sh:16` names `db push` among the denied commands.
- How to reproduce or confirm: read the three locations.
- Impact: low, because the hook blocks the command for agents and the migrations in question have long been applied by another route; the page still teaches a forbidden command.
- Confidence: confirmed
- Suggested fix: replace with a pointer to `docs/MIGRATIONS.md` and the named-target apply procedure.
- Live step implied: none
- Fixed since the pinned commit: no. Same lines in `auditcur3`. `docs/readiness/20261119-full-audit-plan/results/cross/X16-observability.md:244` records the same defect in `docs/LAZYWAIT.md` (another package).

### F-DOC-09-008 Statements of what the POS does and does not receive are stale (price tier, add-ons, customer fields, delivery)

- Severity: low
- Aspect: documentation truth
- Where: `docs/LAZYWAIT_PILOT.md:187-188`, `:340-342`, `:349-350`; code `supabase/functions/_shared/lazywait.ts:735`, `:742-743`, `:952-958`
- Effective: yes
- What is wrong: Line 188 says a chosen price variant is "stored for **reference only**, not sent". Lines 340-342 list delivery, add-ons, `price_id`, `customer_id`/`customer_cell` and the online-payment update as not sent. The worker sends `price_id`, mapped `addons[]`, `customer_id`, `customer_cell` and delivery fields, and sends `is_paid` and `order_payments` for a verified card order. The current tree corrects the paragraph at line 340 (2026-11-24) but not line 188 or line 349-350.
- Evidence: `docs/LAZYWAIT_PILOT.md:188` "the price variant — stored for **reference only**, not sent.)". `supabase/functions/_shared/lazywait.ts:735` `if (it.priceId != null && String(it.priceId) !== '') item.price_id = it.priceId;` and `:743` `item.addons = mapped.map(...)`; `:952` `payload.customer_id = input.customerId;` `:958` `payload.customer_cell = phone.cell;`. Current tree `docs/LAZYWAIT_PILOT.md:340` "**Corrected 2026-11-24: this paragraph described the pilot as written, and most of it is no longer true.**"
- How to reproduce or confirm: `grep -n "price_id\|customer_cell" supabase/functions/_shared/lazywait.ts`.
- Impact: low. An operator mapping a price tier is told it has no effect on the ticket, when it selects the POS price line. The scope sentence at line 14 ("no addons/modifiers, no `price_id`") is a scope statement for the pilot and reads correctly as history.
- Confidence: confirmed
- Suggested fix: annotate line 188 and lines 349-350 as the 2026-11-24 correction annotated line 340.
- Live step implied: none
- Fixed since the pinned commit: partly. Current `docs/LAZYWAIT_PILOT.md:340` carries the correction; `:188` and `:349-350` do not.

### F-DOC-09-009 The pilot's own success criterion, a READY readiness card with one or two products mapped, cannot be reached

- Severity: low
- Aspect: documentation truth, runbook
- Where: `docs/LAZYWAIT_PILOT.md:189-196`, `:321`; `supabase/migrations/20260708150000_lazywait_catalog_mapping.sql:233`; `src/components/admin/LazywaitCatalogMapping.tsx:208`, `:259`
- Effective: yes
- What is wrong: Section 3 maps one or two test products, then says "The card then reads **READY**". `lazywait_mapping_status()` sets `active_products_mapped` only when every active product is mapped, and the card labels that line "All active products mapped". With two of sixty mapped the card reads NOT READY. The same section also describes the check as "_active products mapped_" without saying "all".
- Evidence: `docs/LAZYWAIT_PILOT.md:195-196` "The card then reads **READY**, and you can run the §4 test order." Migration `20260708150000_lazywait_catalog_mapping.sql:233` `v_ready_products := v_prod_total > 0 and v_prod_mapped = v_prod_total;`. UI `LazywaitCatalogMapping.tsx:208` `{ ok: status.readiness.active_products_mapped, label: 'All active products mapped' },` and `:259` `label={status.readiness.ready ? 'READY' : 'NOT READY'}`.
- How to reproduce or confirm: read the cited lines.
- Impact: low; an operator may map more products, or ignore the card, to make it green. The card is advisory and the worker does not read it.
- Confidence: confirmed
- Suggested fix: say the card stays NOT READY until every active product is mapped and that this is expected for the pilot.
- Live step implied: none
- Fixed since the pinned commit: no. Same lines in `auditcur3`.

### F-DOC-09-010 Navigation path, response shape and widget names in the runbook do not match the console or the worker

- Severity: low
- Aspect: documentation truth, references
- Where: `docs/LAZYWAIT_PILOT.md:46`, `:103`, `:178`, `:136`; `src/components/admin/view/adminNav.ts:65`, `:143-146`; `src/components/admin/LazywaitPanel.tsx:85`; `supabase/functions/lazywait-sync/index.ts:183-186`, `:743`
- Effective: yes
- What is wrong: Three places send the operator to "Settings → Integrations". Integrations is its own tab under the System group, beside Settings, not inside it. The sample worker response at line 136 shows a `"failed":0` key that the worker does not return; it returns `retrying`, `confirmation_required`, `skipped`, `notified` and `targeted`. The panel heading is "Lazywait POS — Sync Monitor", not a separately named "Lazywait Sync Monitor".
- Evidence: `docs/LAZYWAIT_PILOT.md:178` "1. Open **Settings → Integrations**."; `adminNav.ts:65` `{ tab: 'integrations', icon: Plug, en: 'Integrations', ...}` and `:144-145` `id: 'system' ... tabs: ['integrations', 'settings', 'legal']`; worker `index.ts:183-186` `const summary = { claimed: orders.length, synced: 0, retrying: 0, confirmation_required: 0, dead_letter: 0, blocked: 0, skipped: 0, };` and `:743` `return json({ status: 'ok', ...summary, reaped, notified, targeted }, 200);`; doc `:136` `# → {"status":"ok","claimed":N,"synced":N,"failed":0,"blocked":0,"dead_letter":0,"reaped":{...}}`.
- How to reproduce or confirm: read the cited lines.
- Impact: low; the operator finds the card after a short search, and extra keys in a response are harmless.
- Confidence: confirmed
- Suggested fix: correct the path to "System → Integrations" and update the sample response.
- Live step implied: none
- Fixed since the pinned commit: no. Same lines in `auditcur3`.

### F-DOC-09-011 The legal audit's "Verified accurate" verdicts on the payment, cancellation and terms documents are presented without a note that card payment has made them stale

- Severity: medium
- Aspect: documentation truth, store and legal compliance
- Where: `docs/LEGAL_DOCUMENTS_AUDIT.md:101-125` (`payment_policy`, `cancellation_refund_policy`, `terms_conditions`); compare `docs/OWNER_ACTIONS.md:4690-4712`, `docs/readiness/20261113-card-payments-gaps.md:132`
- Effective: yes
- What is wrong: The section "Verified accurate — no change needed" says the payment policy matches because `online_payment_enabled` is false and the provider row is `tap`, disabled, "and the document correctly says none has been selected"; the cancellation policy's "cash-only wording matches the settings"; and the terms are right on "cash-payment statements". Moyasar was chosen on 2026-11-11, the repository's own later documents read `online_payment_enabled` as `true` on 2026-11-22 and 2026-11-24, and the owner-actions list says all three documents must change before customers can pay by card ("v2.0 ... says 'Orders are paid in cash at pickup or on delivery'"). The legal audit is a living document (it carries notes dated 2026-09-09 and 2026-11-18) but the verdicts in this section carry no date and no pointer to the supersession. Its heading "read against the code, 2026-09-08" is the only dating.
- Evidence: `docs/LEGAL_DOCUMENTS_AUDIT.md:105-107` "`online_payment_enabled` is false; the provider row is `tap`, disabled, and the document correctly says none has been selected."; `:109` "**`cancellation_refund_policy`** — cash-only wording matches the settings". `docs/OWNER_ACTIONS.md:4703-4705` "**`payment_policy`** and **`cancellation_refund_policy`**: on 2026-09-03 both said payment is cash, that no online provider is selected". Current `docs/PAYMENTS.md:22` "read live on 2026-11-24, `online_payment_enabled` is `true`" (the pinned `docs/PAYMENTS.md:68` still reads false).
- How to reproduce or confirm: read the cited lines. Whether the live rows were rewritten is a Phase 7 read of `legal_documents` (version and content hash only; no customer data).
- Impact: a reader who treats this file as the current verdict concludes the three policies need no work while card payment is on. If the live rows still say cash only, customers pay by card under terms that say they cannot. The publish plan exists (`OWNER_ACTIONS.md` 47.15, gap PG-08), so the exposure is tracked elsewhere; this document just contradicts it.
- Confidence: confirmed for the document; likely for the live legal text (unread by this auditor)
- Suggested fix: date each verdict ("as of 2026-09-08") and add a banner pointing at gap PG-08 and `OWNER_ACTIONS.md` 47.15 for the card-payment change.
- Live step implied: none for the document. Publishing the card-payment policies is an owner action under `CLAUDE.md` section 5.
- Fixed since the pinned commit: no. `docs/LEGAL_DOCUMENTS_AUDIT.md` is byte-identical in `auditcur3`.

### F-DOC-09-012 The corrected loyalty wording recorded here, "added when the order is placed", has been false since earning moved to delivery on 2026-09-14

- Severity: medium
- Aspect: documentation truth, legal text against behaviour, loyalty
- Where: `docs/LEGAL_DOCUMENTS_AUDIT.md:36`; `docs/legal/OFFERS_LOYALTY_TERMS_DRAFT.md:58` (the published v2.2 text); `docs/LOYALTY.md:831-858`
- Effective: yes
- What is wrong: The first row of the corrections table says the true rule is points "added when the order is **placed**", and the published `offers_loyalty_terms` v2.2 says "Points are added when you place the order, and your balance updates immediately." Since `20260918120000_loyalty_earn_on_settlement.sql` (applied 2026-09-14) `place_order` records an `earn_pending` row and the balance moves only when an admin marks the order delivered, and, for an online order, only when it is paid. The audit file was updated on 2026-09-09 and 2026-11-18 and was not touched for this change. The repository tracks the mismatch under PG-22 (points "stay pending until an admin marks the order Delivered, and nobody does"), so the customer-visible text is wrong and the audit still records the wrong text as the corrected truth.
- Evidence: `docs/LEGAL_DOCUMENTS_AUDIT.md:36` "added when the order is **placed**; cancellation only, clamped to the surviving balance". `docs/legal/OFFERS_LOYALTY_TERMS_DRAFT.md:58` "Points are added when you place the order, and your balance updates immediately." `docs/LOYALTY.md:857-858` "| Order created | An `earn_pending` ledger row records the points. The balance does **not** move. | ... | Order delivered | `admin_set_order_status` promotes it". `docs/readiness/20261113-card-payments-gaps.md:158` PG-22.
- How to reproduce or confirm: read the cited lines; the live text is a Phase 7 read of `legal_documents.content_en` for `offers_loyalty_terms`.
- Impact: customers are told in a document that binds them that their balance updates at once. If the deferral stands, that sentence misstates the programme; if points are credited late or never (PG-22), customers see a balance that does not move. The audit file records this as the verified-correct wording.
- Confidence: confirmed for the three documents; likely for the live row (unread)
- Suggested fix: flag the table row as superseded on 2026-09-14 and link to `LOYALTY.md` section "Points are earned at DELIVERY"; the terms change itself is the owner's decision (gap list).
- Live step implied: editing the live row is a `CLAUDE.md` section 5 write.
- Fixed since the pinned commit: no. `docs/LEGAL_DOCUMENTS_AUDIT.md` is byte-identical in `auditcur3`.

### F-DOC-09-013 Version labels in the legal audit contradict each other and other documents

- Severity: low
- Aspect: documentation truth, internal contradiction
- Where: `docs/LEGAL_DOCUMENTS_AUDIT.md:16-17`, `:32`, `:163-165`; compare `docs/OWNER_ACTIONS.md:4711-4712`
- Effective: yes
- What is wrong: Line 17 says "The other eight rows are unchanged at 2.1", and line 32 heads the corrections table "(all now version 2.1)". Line 163-165 of the same file says `privacy_policy` went to v2.2 and then v2.3 on 2026-09-16. `docs/OWNER_ACTIONS.md` reads live `terms_conditions` as "v2.0 (2026-08-18)". So at most seven rows can have been "unchanged at 2.1" on 2026-09-09, `terms_conditions` was never at 2.1 on that evidence, and the claim reads as current.
- Evidence: `docs/LEGAL_DOCUMENTS_AUDIT.md:17` "The other eight rows are unchanged at 2.1."; `:163-165` "`privacy_policy` went to v2.2 and then v2.3 on 2026-09-16"; `docs/OWNER_ACTIONS.md:4711` "`terms_conditions`: v2.0 (2026-08-18) says".
- How to reproduce or confirm: read the cited lines. The live versions are a Phase 7 read of `legal_documents.version`.
- Impact: low; a reader cannot tell which version of which document was verified.
- Confidence: likely (the live `terms_conditions` version was not read by this auditor)
- Suggested fix: replace "unchanged at 2.1" with the version actually read for each row, dated.
- Live step implied: none
- Fixed since the pinned commit: no. Byte-identical in `auditcur3`.

### F-DOC-09-014 The retention conclusion covers verification codes only; the send log that holds phone numbers has no time limit, and the sweep's first scheduled run was never recorded as observed

- Severity: low
- Aspect: documentation truth, data protection, completeness
- Where: `docs/LEGAL_DOCUMENTS_AUDIT.md:46-99`; `docs/RECORD_OF_PROCESSING.md:55`, `:106`
- Effective: yes
- What is wrong: The audit says every checkable claim in the nine documents was traced, and its retention section closes the verification-code promise by running the sweep once. The sweep deletes `otp_challenges` rows 24 hours after expiry and `otp_send_reservations` after two days. It does not touch `whatsapp_message_logs`, which stores `phone_e164` for every code sent and is kept "until the account is deleted — no time limit" by the processing record's own account. The policy's retention section lists only "Verification codes: a short period, then deleted", so the policy sentence is satisfied, but the audit does not mention the neighbouring table or the processing record's finding. Separately, lines 86-88 say the sweep's first scheduled tick "has still not been observed"; no later document in the repository records it being observed.
- Evidence: `docs/LEGAL_DOCUMENTS_AUDIT.md:86-87` "**The sweep's own first scheduled tick has still not been observed** — that is 2026-09-09 00:40 UTC." `supabase/migrations/20260911120000_otp_retention_sweep.sql:78-87` deletes only `otp_challenges` and `otp_send_reservations`. `docs/RECORD_OF_PROCESSING.md:55` "Send records (`whatsapp_message_logs`): **until the account is deleted — no time limit** (see Findings)". Search: a grep for `whatsapp_message_logs` deletes in `supabase/migrations` finds only the account-erasure paths (`20260715120000`, `20260806120000`, `20260827110000`, `20260919120000`); positive control: the same grep finds the erasure `delete` at `20260806120000_erasure_phone_normalization.sql:175`.
- How to reproduce or confirm: the grep above; for the tick, read `cron.job_run_details` for `otp-retention-sweep` (Phase 7, aggregates only).
- Impact: low; the policy wording is met. The audit reads as a complete retention check when it checked one table, and the "unobserved" caveat has aged without a close-out.
- Confidence: confirmed for the table gap; unknown for the tick (live)
- Suggested fix: add one line pointing at the processing record's finding and date the unobserved-tick caveat, or close it with a read of the run history.
- Live step implied: none for the document.
- Fixed since the pinned commit: no. Byte-identical in `auditcur3`.
