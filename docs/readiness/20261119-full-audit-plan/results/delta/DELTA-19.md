# DELTA-19: docs/LAZYWAIT_PILOT.md, docs/LEGAL_DOCUMENTS_AUDIT.md, docs/LOYALTY.md, docs/MAPS.md

Delta fe53628..6220ee3, commit 6220ee3 (document-audit corrections, #550) plus earlier doc edits to LOYALTY.md. Four documents, all read against the delta tip. No critical or high finding. The delta is overwhelmingly accurate: of roughly 60 checkable claims added, all but the four below matched the code, migrations or sibling documents.

### F-DELTA-19-001 The pilot runbook says the cron driver reads the trigger secret from Vault; it reads it from integration_settings, and only the project URL is in Vault

- Severity: low
- Aspect: documents (claim about code), secrets handling
- Where: docs/LAZYWAIT_PILOT.md:62-64 (new text); supabase/migrations/20260720120000_lazywait_sync_scheduler.sql:17-23, :224, :232-233; docs/LAZYWAIT_PILOT.md:369-371 (consistent with the true design)
- Effective: yes (document)
- What is wrong: The 2026-11-26 correction at line 59-66 says the scheduled job's command "reads the project URL and the trigger secret from Vault". The driver reads `sync_trigger_secret` live from `integration_settings.secret_config` and only the non-secret project URL from Vault secret `lazywait_sync_project_url`. The migration states the opposite of the new sentence in terms: "The secret is NEVER copied into Vault, cron.job, Edge env, the ledger, the health view, or logs."
- Evidence: docs/LAZYWAIT_PILOT.md:62-63 "(it reads the project URL and the trigger secret from Vault, and records each tick in `lazywait_sync_cron_health`)". Migration :224 `v_trigger_secret := v_secret_config ->> 'sync_trigger_secret';` and :232-233 `select decrypted_secret into v_project_url from vault.decrypted_secrets where name = 'lazywait_sync_project_url';`; header :17-23 "Only the NON-secret project URL lives in Vault (lazywait_sync_project_url)". Search validated: the grep for `sync_trigger_secret` in the migration is positive (:224, :250), and `invoke_lazywait_sync_processor` is registered on the clone as the only command of cron job `lazywait-sync` (`select jobname, command from cron.job` returns `select public.invoke_lazywait_sync_processor();`).
- How to reproduce or confirm: `grep -n "sync_trigger_secret\|vault" supabase/migrations/20260720120000_lazywait_sync_scheduler.sql`. Local only.
- Impact: An operator rotating the trigger secret who believes it lives in Vault would change the wrong store (or look for it there), and the next ticks would fail the worker's x-sync-secret check (visible as preflight or auth failures in the health view). It also contradicts line 127-131 of the same file, which says the secret is set in SQL on `integration_settings`.
- Confidence: confirmed
- Suggested fix: Say the project URL comes from Vault and the trigger secret from `integration_settings.secret_config`.
- Live step implied: none

### F-DELTA-19-002 The corrected pilot runbook still carries five statements that its own corrections contradict

- Severity: low
- Aspect: documents (internal contradiction, stale after partial correction)
- Where: docs/LAZYWAIT_PILOT.md:166 (heading), :136-138 (bullet list), :91, :206, :217, :254 (widget name), :22-23 versus :224-225, :297 (last sentence)
- Effective: yes (document)
- What is wrong: (a) The section 2.4 heading still reads "Trigger one sync run (worker is not auto-scheduled)", while line 59-66 now says the worker is scheduled every minute and line 64 points back to section 2.4. (b) The new lead-in at lines 127-131 says the Admin card "cannot" set `sync_trigger_secret`, but the list the lead-in introduces ("enter:") still contains `sync_trigger_secret = ... (secret; REQUIRED ...)` at 136-138, so a reader following the list looks for a field that does not exist (the card's secret fields are `api_token` and `webhook_secret` only). (c) The panel is still called "Lazywait Sync Monitor" in four places; the heading in the console is "Lazywait POS — Sync Monitor" (line 55 was corrected, these were not). (d) The pilot scope at line 22-23 still says nothing "else is exercised: ... no `price_id`", while the new text at 224-225 says the chosen tier's `price_id` is sent in Create Order. (e) Failure-table row 5 ends "A wrong `base_url` host returns 500 before anything is claimed": that holds only for a host outside the `lazywait.com` allowlist or a malformed URL. A wrong host on `lazywait.com` (for example a mistyped subdomain) passes `isAllowedLazywaitHost`, the connection fails at DNS, and the worker classifies it `safe_retry` / `connect_failed` and records the order as `failed`.
- Evidence: (a) docs/LAZYWAIT_PILOT.md:166 "### 2.4 Trigger one sync run (worker is not auto-scheduled)" against :59-60 "~~**The worker is not scheduled**~~ **Corrected 2026-11-26: it is.**". (b) :136 "- `sync_trigger_secret` = `<SYNC_TRIGGER_SECRET>` (secret; **REQUIRED**" against src/components/admin/IntegrationCard.tsx:102-105 `secretFields: [ { key: 'api_token', ...}, { key: 'webhook_secret', ...} ]`. (c) src/components/admin/LazywaitPanel.tsx:85 `Lazywait POS — Sync Monitor`. (d) :22-23 and :224-225 against supabase/functions/_shared/lazywait.ts:774 `if (it.priceId != null && String(it.priceId) !== '') item.price_id = it.priceId;`. (e) supabase/functions/_shared/lazywait.ts:228-246 (`allowed = ['lazywait.com', ...extra]`, `host.endsWith('.lazywait.com')`) and :343-361 (`neverConnected` becomes `safe_retry`, `connect_failed`).
- How to reproduce or confirm: read the cited lines; for (e) `isAllowedLazywaitHost('typo.lazywait.com')` is true by the code at :245-246.
- Impact: Low. Each is a small trap in a runbook already marked historical, and the nearby corrections point the right way. (a) and (b) can make a reader doubt the new text.
- Confidence: confirmed
- Suggested fix: Retitle 2.4 ("manual extra run"), drop or flag the `sync_trigger_secret` bullet in the card list, use the console's panel name, qualify the scope sentence at 22-23 and the base_url sentence in row 5.
- Live step implied: none

### F-DELTA-19-003 The legal audit's new staleness note says the account-deletion and support-contact verdicts are unaffected by card payment; the card-payments register says both need review

- Severity: low
- Aspect: documents (new claim contradicts a sibling document), legal promises
- Where: docs/LEGAL_DOCUMENTS_AUDIT.md:146-156 (the new note, last sentence), and the unchanged :3-8 ("five of the nine were already right")
- Effective: yes (document)
- What is wrong: The note limits the staleness to `payment_policy`, `cancellation_refund_policy` and `terms_conditions`, and ends "The other bullets (VAT, account deletion, support contact) are unaffected by this." The register it cites lists two more documents for review before card payment: `account_data_deletion` (PG-06: deleting an account deletes the customer's card payment records through ON DELETE CASCADE) and `contact_support` (PG-20: customers have no order number to quote). The verdicts at :166-171 and :176-178 are therefore not shown to hold for card payments, and the file's own opening claim that five of nine rows were already right is now true of at most two or three.
- Evidence: docs/LEGAL_DOCUMENTS_AUDIT.md:155-156 "The other bullets (VAT, account deletion, support contact) are unaffected by this." Against docs/readiness/20261113-card-payments-gaps.md:246-247 "Review `account_data_deletion` (PG-06), `offers_loyalty_terms` (PG-15, PG-22), `contact_support` (PG-20) and `delivery_pickup_policy` (PG-21)." and the PG-06 row at :141 and the PG-20 row at :160. Search validated: the PG ids were found by grep in that file (PG-08, PG-15, PG-21, PG-22 all positive).
- How to reproduce or confirm: `grep -n "PG-06\|PG-20" docs/readiness/20261113-card-payments-gaps.md`.
- Impact: Low. An owner using this file to decide what must be re-read before publishing the card-payment documents could skip two documents the register says to review. The register, not this file, remains the owner-side list, which the note itself names.
- Confidence: confirmed for the contradiction; whether the live texts need changing is an owner and counsel decision
- Suggested fix: Narrow the sentence to "VAT is unaffected" and point to PG-06 and PG-20 for the other two.
- Live step implied: none

### F-DELTA-19-004 Two overstatements in the new LOYALTY.md text

- Severity: info
- Aspect: documents (overclaim)
- Where: docs/LOYALTY.md:8-10; docs/LOYALTY.md:538-544; src/lib/confirmCopy.ts:57-59 (the same sentence in a code comment)
- Effective: yes (document)
- What is wrong: (1) The corrected status line says the register records "that nothing moves an order past Received (PG-21)". The register's row says an order does not move "unless an administrator clicks it through", and the same sentence of LOYALTY.md, and its section 7 banner at :679-690, say an administrator marks it Delivered. (2) The new cascade paragraph says "the panel has no way to switch a product off, so delete is the only way to take one off the menu". A product can be switched off per branch in the branch policies panel (`toggleProductAvailability`), which does not delete it or its campaigns; only taking it off every branch at once has no single control.
- Evidence: docs/LOYALTY.md:9-10 "and that nothing moves an order past Received (PG-21)" against docs/readiness/20261113-card-payments-gaps.md:168 "Order status never moves past "Received" unless an administrator clicks it through." And docs/LOYALTY.md:543-544 against src/components/admin/BranchPoliciesPanel.tsx:32 and :150 (`toggleProductAvailability(productId, branch.id)`). Search validated: `toggleProductAvailability` is positive in BranchPoliciesPanel and AppContext.
- How to reproduce or confirm: read the cited lines.
- Impact: Info. The first could make a reader think Delivered cannot be reached at all; the second could push an operator to delete a product (and cascade-delete its campaigns) when a per-branch switch would do.
- Confidence: confirmed
- Suggested fix: Add "except by an administrator" to the first; say "no single switch for every branch" in the second (and in confirmCopy.ts).
- Live step implied: none

## Earlier findings touched

Nothing in this section is counted as a finding. Evidence is the delta tip.

- F-DOC-09-001: partly fixed. The `cron.schedule` snippet is now marked DO NOT RUN and the not-scheduled claim is struck (docs/LAZYWAIT_PILOT.md:59-66, :365-372). The section 2.4 heading still says "not auto-scheduled" (:166), and the new text mis-states where the secret lives (F-DELTA-19-001, F-DELTA-19-002).
- F-DOC-09-002: fixed. Row 5 and the GO criterion now describe `confirmation_required`, the 429 and never-connected `safe_retry`, the 5-attempt cap and the trigger that clears the schedule (:297, :398-402); checked against lazywait.ts:343-368, lazywait-sync/index.ts:683-750 and 20260813143000_manual_only_pos_resend.sql:72-84.
- F-DOC-09-003: fixed. Retry limits, the retired raw-SQL requeue and the `confirmation_required` correction are at :331-364; the eligibility function was called on a clone and returns `requeued`, `deadline_expired`, `attempt_limit_reached`, `not_retryable`, `may_have_sent` as described.
- F-DOC-09-004: fixed. Delivery GO/NO-GO items are struck and marked retired (:397, :409).
- F-DOC-09-005: partly fixed. The lead-in and the merge-form SQL are added (:127-150; the merge form was run in a rolled-back transaction on a clone and keeps `enabled`, `api_token`, `webhook_secret` and `base_url`), but the field list still includes `sync_trigger_secret` (F-DELTA-19-002 b).
- F-DOC-09-006: fixed. The kill-switch paragraph now says queued orders are dead-lettered while the integration is off (:315-324), consistent with docs/LAZYWAIT.md:1210 and the reaper sweep in 20260721120000_lazywait_confirmation_lifecycle.sql:633-650.
- F-DOC-09-007: fixed. `supabase db push` is replaced by the owner-approved workflow (:81, :104-114).
- F-DOC-09-008: partly fixed. :224-225 and :416 correct the `price_id`, add-on, customer and delivery statements; the scope sentence at :22-23 still says no `price_id` (F-DELTA-19-002 d).
- F-DOC-09-009: fixed. :232-236 explains that READY needs every active product mapped, matching 20260708150000_lazywait_catalog_mapping.sql:233 and LazywaitCatalogMapping.tsx:208.
- F-DOC-09-010: partly fixed. The navigation path (System, then Integrations) and the sample response are corrected (:130, :172, :214); the panel name is still wrong in four places (F-DELTA-19-002 c).
- F-DOC-09-011: fixed. A dated banner now flags the three payment-dependent verdicts (docs/LEGAL_DOCUMENTS_AUDIT.md:146-156); its last sentence is the new F-DELTA-19-003.
- F-DOC-09-012: fixed. docs/LEGAL_DOCUMENTS_AUDIT.md:58-68 supersedes the "added when placed" row and :16-24 flags it at the top.
- F-DOC-09-013: fixed. :16-30 and :47-49 say the version label was not re-checked per row and that the table describes four rows on that date.
- F-DOC-09-014: fixed. :112-118 records that `whatsapp_message_logs` is outside the sweep (matches RECORD_OF_PROCESSING.md:120-122), and :125-129 dates the unobserved-tick caveat (matches OWNER_ACTIONS.md:2429).
- F-DOC-10-001: fixed. docs/LOYALTY.md:3-12 corrects the "earned today" claim, :679-690 adds the section 7 banner and :765-768 annotates the "placed" item; checked against the type check and PG-21 and PG-22.
- F-DOC-10-002: fixed. :52-56 now names all five ledger types (the check on a clone reads earn, redeem, adjustment, expire, earn_pending) and :654-655 adds the missing suites; every suite named exists under supabase/tests.
- F-DOC-10-003: fixed. :87-93, :118 and :901-902 say merged and applied; `effectiveLoyaltyRedemption` and `decideLoyaltyRedemptionChange` are at checkoutGuards.ts:222 and :271, and ledger row 105 is in docs/MIGRATIONS.md:1951.
- F-DOC-10-004: fixed. docs/MAPS.md:82-89 adds the Geocoding API.
- F-DOC-10-005: fixed. docs/MAPS.md:227-235 says the table is native-only; no gm_authFailure or captureMessage exists in the web picker and the native script_error and mapbox_error reasons are at LocationPickerMap.tsx:92 and :125.
- F-DOC-10-006: fixed. docs/MAPS.md:204-209 is now accurate: iosPurposeStrings.test.ts:37 and webExportConfig.test.ts:21 read app.json, the unit job runs on every pull request (design-system.yml:152), and nothing asserts the query scheme.

## Not verified

- Live state: that the `lazywait-sync` pg_cron job has run every minute since 20260720120000, that `online_payment_enabled` is true, that the five loyalty accounts were owner test accounts, that no customer has been credited since 2026-09-14, the live text and version of every `legal_documents` row, and whether the first `otp-retention-sweep` tick ran. All are Phase 7 reads or owner knowledge; the documents themselves flag most of them as unknown.
- That the 2026-11-24 worker change (sweeps before the disabled exit) is the deployed version: the repository code at supabase/functions/lazywait-sync/index.ts:120-170 does what the runbook says, but which version is live was not read.
- That Google serves `Geocoder` through the Geocoding API and that the production key would answer REQUEST_DENIED (docs/MAPS.md:82-89): this is Google behaviour and key state, not in the repository. The document itself says "not tested against the live key".
- That the EAS build carrying the loyalty checkout messages (OWNER_ACTIONS.md section 47.17) has shipped.
- The claims about Moyasar being chosen on 2026-11-11 and the migration apply of 2026-11-13 were checked only against docs/MIGRATIONS.md ledger row 114 and docs/PAYMENTS.md, not live.
- The Arabic text in confirmCopy.ts and strings.ts quoted by the loyalty section was compared in meaning with the English only for the held-points message; no native read.
