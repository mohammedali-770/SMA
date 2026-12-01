# WAD-03 findings: integrations console (card, panel, Lazywait monitor and mapping, email panel)

Package files, all read in full, line 1 to last (nine files under `src/components/admin/`):
`EmailServerPanel.tsx` (148), `IntegrationCard.payment.test.tsx` (93), `IntegrationCard.test.ts` (120),
`IntegrationCard.tsx` (316), `IntegrationsPanel.test.tsx` (92), `IntegrationsPanel.tsx` (170),
`LazywaitCatalogMapping.tsx` (448), `LazywaitPanel.test.tsx` (122), `LazywaitPanel.tsx` (202).

Pinned tree: `wt/auditplan`. Current tree: `wt/auditcur3` (50a2241). The `diff` of each package file against the
current tree shows: `EmailServerPanel.tsx`, `IntegrationsPanel.tsx`, `LazywaitPanel.tsx` identical;
`IntegrationCard.tsx` gained the compare-then-write conflict handling (`base` state, `expectedUpdatedAt`,
`IntegrationConflictError`); `LazywaitCatalogMapping.tsx` changed only the footer paragraph (four lines).
Supporting server code read to judge the console: `upsert_integration_settings` (`20260710170000_email_integration.sql:16-70`),
`import_lazywait_catalog` (`20260826080000_import_lazywait_addon_groups.sql:295-600`), `set_lazywait_mapping` and
`clear_lazywait_mapping` (`20260824120000_product_variants.sql:151-242`), `admin_lazywait_sync_monitor`
(`20261009120000_admin_lazywait_sync_monitor.sql`), `requeue_lazywait_order` (`20261015120000_cancelled_order_followups.sql:253-308`),
the `lazywait-catalog` and `email-test-config` functions, `_shared/moyasar.ts`, `_shared/lazywait.ts`.

Access control summary (no finding, stated so it is not re-derived): every write the console makes is gated on
`is_admin()` (role and AAL2) server-side: `upsert_integration_settings` (`:39`), `set_lazywait_mapping`
(`product_variants.sql:166`), `clear_lazywait_mapping` (`:218`), `import_lazywait_catalog` (`import_lazywait_addon_groups.sql:335`),
`requeue_lazywait_order` (`cancelled_order_followups.sql:263`), `lazywait-catalog` (`index.ts:37`), `email-test-config`
(`decideAdminAuthorization`, `index.ts:50-53`). The `disabled` props are presentation only and the server does not depend
on them. No critical or high finding.

Method note: the React components were read and traced, not rendered, except through the package's own vitest files, which
were read but not executed by this audit.

### F-WAD-03-001 "Import to App" is enabled by any cached row and can hide the whole menu after a partial first pull

- Severity: medium
- Aspect: Correctness; Failure; Destructive and unrecallable actions (§5.6)
- Where: `src/components/admin/LazywaitCatalogMapping.tsx:233-239` (button gate `items.length === 0`), `:125-131` (confirm text); server: `supabase/migrations/20260826080000_import_lazywait_addon_groups.sql:542-587` (`import_lazywait_catalog`, section "4. REPLACE"); `supabase/functions/lazywait-catalog/index.ts:61-112`
- Effective: yes
- What is wrong: the button is disabled only when the cache holds zero rows of any kind. The import then deactivates every local product, variant and category whose Lazywait id is not in the cached `item` or `category` rows. If the cache holds branch rows but no item or category rows, which is what a first pull leaves when the items endpoint failed (`status: 'partial'`), the import deactivates every product and every category. The confirm dialog says local items "NOT in Lazywait are hidden" but gives no count, no pull age and no warning that the last pull was partial. The pull function protects an existing cache (a failed or empty endpoint never prunes), so the realistic trigger is an empty or newly emptied cache, not a routine run.
- Evidence: `LazywaitCatalogMapping.tsx:236` `disabled={disabled || importing || pulling || loading || items.length === 0}`. `LazywaitCatalogMapping.tsx:126-130` the whole confirm text: "Import the Lazywait catalog into your app menu? ... any local items NOT in Lazywait are hidden (deactivated, not deleted)...". Server: `update public.products set is_active = false ... where is_active = true and (lazywait_item_id is null or lazywait_item_id not in (select lazywait_id from public.lazywait_catalog_items where entity_type = 'item'))` and the same for categories. `lazywait-catalog/index.ts:100-106` "Only when the pull succeeded with records, so a failed or empty endpoint never wipes the cache." The component keeps the last pull result only in memory (`pull` state, line 86), so after a reload the partial status is gone; `status.last_pull_at` is shown but not its status.
- How to reproduce or confirm: local only. On a clone of the template database, delete the `item` and `category` rows from `lazywait_catalog_items`, keep one `branch` row, call `public.import_lazywait_catalog()` as an admin with AAL2 (set the claims as other suites do) and count products with `is_active` before and after. The UI half is the `items.length` gate above.
- Impact: the customer menu goes empty until a good pull and a second import; orders stop. Reversible (rows are deactivated, not deleted), admin-only, needs AAL2 and an unusual cache state.
- Confidence: likely. The server body and the gate are quoted; the empty-cache scenario was not executed here because the template clone was not needed to read the predicate.
- Suggested fix: refuse the import in the RPC when the cache has no `item` or no `category` rows, or when the newest `lazywait_catalog_pulls` row is not `success`; show the counts and pull age in the confirm text; disable the button unless `candidatesByType.item` is non-empty.
- Live step implied: a migration (RPC guard) and a console deploy, each an owner action under §5.
- Fixed since the pinned commit: no. Current: `src/components/admin/LazywaitCatalogMapping.tsx:236` is unchanged; `20261124130000_catalog_image_url_checks.sql` redefines the importer for image URLs only (`:10`, `:621-637`).

### F-WAD-03-002 Generic "Enable this integration" checkbox switches live systems on and off with one click and no confirmation (only the payment LIVE switch is confirmed)

- Severity: medium
- Aspect: Destructive and unrecallable actions (§5.6); Correctness; Failure
- Where: `src/components/admin/IntegrationCard.tsx:157` (state), `:292-301` (checkbox), `:168-179` (the only confirmation), `:306-311` (Save)
- Effective: yes
- What is wrong: `handleSave` asks for confirmation in exactly one case, a mode change from not-live to `live` on the payment card. Every other effect of a save is silent: unticking Lazywait stops POS sync, unticking Push stops all customer order-status pushes, ticking Payment while the mode is already live starts real charges, and the WhatsApp card's "Enable WhatsApp customer LOGIN" select decides whether customers can sign in at all. The card also carries no hint of what each switch does apart from the push subtitle.
- Evidence: `lazywait-sync/index.ts:35` `if (!cfg || !cfg.enabled) return json({ status: 'disabled', reason: 'lazywait not enabled' }, 200);`. `push-dispatch/index.ts:330` `if (!cfg || !cfg.enabled) return json({ status: 'disabled', reason: 'push integration disabled' }, 200);`. `auth-send-sms-whatsapp/index.ts:73` `if (publicConfig.whatsapp_login_enabled !== true) {` (login hook refused). The card: `IntegrationCard.tsx:170-179` confirms only `providerType === 'payment'` with `newMode === 'live' && oldMode !== 'live'`; `:297` `onChange={(e) => setEnabled(e.target.checked)}` and `:189` saves it without a prompt. CLAUDE.md §5 names "turning the push master flag on or off" as an owner action; the console path for it has no confirmation step.
- How to reproduce or confirm: render `IntegrationCard` for `lazywait` with `window.confirm` spied; untick the box, press Save; `onSave` is called with `enabled: false` and `confirm` is never called. The existing payment test (`IntegrationCard.payment.test.tsx:73-92`) covers only the mode switch.
- Impact: an admin can stop the kitchen feed or all order pushes with two clicks and no warning; the effect is visible only as orders not arriving or, for Lazywait, as the monitor going quiet.
- Confidence: confirmed (the code path is quoted and unambiguous). Whether the owner considers a confirmation necessary is a product decision.
- Suggested fix: confirm any change to `enabled` for payment, lazywait, push and the WhatsApp login flag, with text that states the effect; consider AAL2 re-prompt for push.
- Live step implied: console deploy only.
- Fixed since the pinned commit: no. Current: `src/components/admin/IntegrationCard.tsx:314-317` (checkbox) and `:174-185` (payment-only confirmation) unchanged.

### F-WAD-03-003 One `has_secret` boolean stamps every secret field "configured", including a LIVE key or webhook token that was never entered

- Severity: medium
- Aspect: Correctness; Truth of names; Money (misleading go-live control)
- Where: `src/components/admin/IntegrationCard.tsx:163` (`hasSecret`), `:264-269` (badge), `:277` (placeholder), `:190`/`:188` (only typed keys are sent); `supabase/migrations/20260710170000_email_integration.sql:67` (`has_secret` = any secret present)
- Effective: yes
- What is wrong: the server reports one boolean for the whole `secret_config`. The card shows "configured" and the placeholder "•••••••• (leave blank to keep)" under all four Moyasar secrets (test and live key, test and live webhook token) as soon as any one of them is stored. After the test key alone is saved, the Live Secret Key and Live Webhook Secret Token fields claim to be configured. The LIVE confirmation text tells the admin to "make sure the LIVE secret key and the LIVE webhook secret token are configured", and the card gives the false answer to that check. The truthful readiness booleans are in the `MoyasarPaymentPanel` below (`test_key_set`, `live_key_set`, `webhook_secret_set`), which this card does not consult.
- Evidence: `IntegrationCard.tsx:264` `{hasSecret && (` rendered inside `spec.secretFields.map` (line 259) for each field; `:277` `placeholder={hasSecret ? '•••••••• (leave blank to keep)' : 'not set — enter to configure'}`. `20260710170000_email_integration.sql:67` `(v_row.secret_config is not null and v_row.secret_config <> '{}'::jsonb) as has_secret`. Moyasar status fields: `src/lib/api.ts:560-561` `test_key_set`, `live_key_set`.
- How to reproduce or confirm: render the payment card with `has_secret: true` (as `IntegrationCard.payment.test.tsx:27-34` already does for a stale row) and count the "configured" badges: one per secret field.
- Impact: an operator can switch to LIVE believing the live webhook token exists; Moyasar signs nothing and the token is the only webhook authentication, so a live payment would not be confirmable until it is entered (the server refuses to act on the webhook). Also affects the Lazywait card (api token versus webhook secret) and WhatsApp (four secrets).
- Confidence: confirmed for the display; the server-side consequence of a missing live token is stated in the card's own comment (`:62-64`) and `moyasar.ts`.
- Suggested fix: return per-key presence (a list of stored key names, never values) from `list_integration_settings` and badge each field from that.
- Live step implied: a migration (RPC projection change) and a console deploy.
- Fixed since the pinned commit: no. Current: `src/components/admin/IntegrationCard.tsx:167` (`hasSecret`), `:281` (badge) unchanged.

### F-WAD-03-004 The mapping table pre-selects the best suggestion, including `low` and `medium` matches, so "Confirm" maps a possibly wrong POS id in one click

- Severity: medium
- Aspect: Correctness; Inputs; Failure
- Where: `src/components/admin/LazywaitCatalogMapping.tsx:338` (`selectedId`), `:370-379` (select), `:399-409` (Confirm), `:42-45` (comment on the pill tones); `src/lib/lazywaitMatch.ts:1-12,125` (header "SUGGEST (never auto-apply)")
- Effective: yes
- What is wrong: `selectedId = chosen[row.id] ?? row.currentId ?? suggestion?.candidate.lazywait_id ?? ''`. For an unmapped row the dropdown therefore opens on the suggestion and the Confirm button is already enabled. `suggestBestMatch` returns any candidate with score 0.3 or more (`low`), which is a Jaccard overlap of a third of the words. The only guard is a small pill reading "low · review" or "medium · review". The component's own comment says splitting medium from low "invited an operator to treat `medium` as good enough to confirm blind", yet the selection is pre-filled, which does the same thing for every level.
- Evidence: `LazywaitCatalogMapping.tsx:338` as quoted; `lazywaitMatch.ts:73-75` `if (score >= 0.995) return 'high'; if (score >= 0.6) return 'medium'; if (score >= 0.3) return 'low';`; `:125` `best.requiresConfirmation = best.level !== 'high';`; `LazywaitCatalogMapping.tsx:402` `disabled={disabled || !selectedId || busy === row.id}` (the pre-filled id enables the button).
- How to reproduce or confirm: render the mapping with one local product "Chicken Burger" and a catalog containing only "Burger Sauce": the select opens on "Burger Sauce" with a low pill and Confirm enabled. Scores come from `pairScore` (substring branch `0.6 + 0.3 * shorter/longer`).
- Impact: a wrong product or branch mapping makes the sync worker send that POS item or branch id; the kitchen gets the wrong dish or the wrong branch gets the ticket, and the order looks successful. Admin-only, needs a careless click.
- Confidence: confirmed (selection logic quoted). Frequency in practice is unknown.
- Suggested fix: pre-select only `high` matches (or none) and keep Confirm disabled until the operator has touched the select for `medium` and `low`; show an "already mapped to" marker beside candidates.
- Live step implied: console deploy only.
- Fixed since the pinned commit: no. Current: `src/components/admin/LazywaitCatalogMapping.tsx:338` unchanged.

### F-WAD-03-005 A card built from a stale row saves its whole copy of `public_config` and `enabled` over newer values

- Severity: medium
- Aspect: Concurrency and idempotency; Data
- Where: `src/components/admin/IntegrationCard.tsx:155-166` (state captured once), `:189` (save); `src/lib/api.ts` (pinned) `integrations.upsert` and `supabase/migrations/20260710170000_email_integration.sql:53-55` (`public_config = excluded.public_config`, `enabled = excluded.enabled`)
- Effective: yes in the pinned tree
- What is wrong: the card copies `row.public_config` and `row.enabled` into `useState` once. A console tab that stays open, or a second admin, makes that copy stale. Saving sends the entire object and the RPC replaces `public_config` and `enabled` wholesale; only `secret_config` is merged. A save of one field (say, the currency) silently reverts another admin's mode change or disable.
- Evidence: `IntegrationCard.tsx:157` `useState<boolean>(row?.enabled ?? false)`, `:161` `useState(() => ({ ...(row?.public_config ?? {}) }))`, `:189` `onSave({ providerType, providerName, enabled, publicConfig: pub, secretConfig })`; migration `:53-55` `provider_name = excluded.provider_name, enabled = excluded.enabled, public_config = excluded.public_config`. The payment LIVE confirmation also compares against the prop `row` (`:172`), so a stale `row` hides or invents the prompt.
- How to reproduce or confirm: open the card in two sessions, disable in A and save, then change any field in B and save: B's save re-enables.
- Impact: lost configuration changes and, worst case, a silently re-enabled integration. Admin-only and needs overlapping edits.
- Confidence: confirmed.
- Suggested fix: a server-side compare-and-set on `updated_at` (an `p_expected_updated_at` argument), plus a field-level merge for public config.
- Live step implied: a migration for the server half.
- Fixed since the pinned commit: partly. Current `IntegrationCard.tsx:157-160` keeps `base`, `:193-197` sends `expectedUpdatedAt`, `:202-210` reloads the form on `IntegrationConflictError`, and `src/lib/api.ts:503-515` compares against a fresh read before the RPC. The api comment states the remaining millisecond window needs a server-side `p_expected_updated_at`, which has not been added.

### F-WAD-03-006 Stale or untrue copy and comments in the Lazywait panels

- Severity: low
- Aspect: Truth of comments and names
- Where: `src/components/admin/LazywaitCatalogMapping.tsx:431-436` (footer), `:257` ("Pickup sync readiness"), `:230-232` (comment "its own typed confirmation"), `:25-29` ("RESTYLED ONLY. Every call ... is the one that was here before"); `src/components/admin/LazywaitPanel.tsx:196-199`
- Effective: yes (pinned); footer fixed in current
- What is wrong: (1) the mapping footer says "price_id, addons/modifiers and delivery are mapped for reference but intentionally NOT sent in Create Order yet", while the panel above it says "Delivery orders sync like pickup. The destination is sent as `delivery_address`" (`LazywaitPanel.tsx:197`) and variants and add-ons are mapped and sent (`20260824120000_product_variants.sql`, `20260826080000_import_lazywait_addon_groups.sql`, `lazywait-sync`). An operator reading the footer would conclude price and add-on mappings are inert and be less careful. (2) The readiness card is titled "Pickup sync readiness" although delivery syncs too (`lazywait_requeue_eligibility`, `20260827120000`). (3) The comment at `:230-232` promises "its own typed confirmation" for Import; the code uses `window.confirm` (`:126`), which types nothing. (4) The "RESTYLED ONLY ... unchanged" claim is a history statement that cannot be checked from the tree.
- Evidence: `LazywaitCatalogMapping.tsx:434-435` "price_id, addons/modifiers and delivery are mapped for reference but intentionally NOT sent in Create Order yet."; `LazywaitPanel.tsx:197` "Delivery orders sync like pickup."; `:232` "and its own typed confirmation. */".
- How to reproduce or confirm: read the two paragraphs side by side in the console's Integrations, POS & Delivery tab.
- Impact: misleading operator guidance on a money-adjacent mapping screen; no behaviour change.
- Confidence: confirmed.
- Suggested fix: replace the footer with the true behaviour, rename the readiness label, correct the comment.
- Live step implied: console deploy only.
- Fixed since the pinned commit: partly. The footer was rewritten (current `LazywaitCatalogMapping.tsx:434-438` "A confirmed mapping is used when an order is sent to the POS ..."). Items (2) and (3) are unchanged at current `:257` and `:232`.

### F-WAD-03-007 The sync monitor shows `confirmation_required` and `awaiting_payment` as grey, and gives no reason or action for `confirmation_required`

- Severity: low
- Aspect: Failure (visible to someone who can act); Correctness
- Where: `src/components/admin/LazywaitPanel.tsx:21-30` (`STATE_TONE`, `RETRYABLE`), `:134` (`eligMsg`), `:141` (pill)
- Effective: yes
- What is wrong: the CHECK constraint allows nine states (`pending, syncing, synced, failed, blocked, dead_letter, skipped, awaiting_payment, confirmation_required`, `20260721120000_lazywait_confirmation_lifecycle.sql:62-64`) and the monitor feed returns every one except `skipped`. `STATE_TONE` has no entry for the last two, so they fall back to `neutral`, the same as `pending`. `confirmation_required` is the ambiguous-outcome state (a ticket may or may not exist at the POS), and `requeueEligibilityMessage` has a `confirmation_required` case, but `eligMsg` is computed only when the state is in `RETRYABLE`, which excludes it. The row therefore shows a grey pill, no Retry and no explanation.
- Evidence: `LazywaitPanel.tsx:134` `const eligMsg = RETRYABLE.has(state) ? requeueEligibilityMessage(elig) : null;`; `lazywaitRequeue.ts:62` `if (state === 'confirmation_required') return 'confirmation_required';` (the mirror knows the state). The separate "Orders Requiring Verification" card (`view/orders/OrdersRequiringVerificationCard.tsx`) covers the case elsewhere, which limits the impact.
- How to reproduce or confirm: render the panel with a row `lazywait_sync_state: 'confirmation_required'`; the pill is neutral and the last column is empty.
- Impact: low; an operator scanning this table can read an ambiguous order as just queued.
- Confidence: confirmed.
- Suggested fix: map both states to warning tones and show the eligibility message for any state that is not `synced`.
- Live step implied: console deploy only.
- Fixed since the pinned commit: no. Current `src/components/admin/LazywaitPanel.tsx:21-30` unchanged.

### F-WAD-03-008 Secrets are stored exactly as typed; only Moyasar trims them on use

- Severity: low
- Aspect: Inputs; Failure
- Where: `src/components/admin/IntegrationCard.tsx:184-188` (`if (v.trim() !== '') typed[k] = v;`); `supabase/functions/_shared/lazywait.ts:73` and `:1173`; `supabase/functions/_shared/whatsappSend.ts:112`; compare `supabase/functions/_shared/moyasar.ts:238-256` (all `.trim()`)
- Effective: yes
- What is wrong: the form tests `v.trim() !== ''` but stores `v`. A token pasted with a trailing newline or space is saved with it. `resolveMoyasarConfig` trims every key, but the Lazywait token is used raw in `Authorization: Bearer ${cfg.apiToken}` and the WhatsApp token is read through `str(sec.access_token)` with no trim. A newline in a header value makes `fetch` throw, so every call fails.
- Evidence: `lazywait.ts:73` `apiToken: String((cfg.secretConfig as Record<string, unknown>).api_token ?? ''),` and `:1173` `Authorization: \`Bearer ${cfg.apiToken}\`,`; `whatsappSend.ts:59` `function str(v: unknown): string { return typeof v === 'string' ? v : ''; }`.
- How to reproduce or confirm: local only: call the Lazywait fetch helper with a token ending in a newline and observe the header error; or inspect `secret_config` after a save in a local clone.
- Impact: a visible failure (every POS or WhatsApp call errors) with a hard-to-spot cause; recoverable by re-entering the token. The SMTP password is legitimately untrimmed, so the fix must be per field.
- Confidence: likely (the header rejection is standard fetch behaviour but was not run here).
- Suggested fix: trim non-password secrets in the card, or in `getProviderConfig`.
- Live step implied: console deploy (and an Edge Function deploy if done server-side).
- Fixed since the pinned commit: no. Current `IntegrationCard.tsx:190` unchanged.

### F-WAD-03-009 Payment "Mode" is a free-text box where a typo silently means TEST, and boolean selects mis-read string values

- Severity: low
- Aspect: Inputs; Correctness
- Where: `src/components/admin/IntegrationCard.tsx:53` (`mode`, `type: 'text'`), `:171-173` (parse), `:229` (`pub[f.key] ? 'true' : 'false'`); `supabase/functions/_shared/moyasar.ts:225-226`
- Effective: yes
- What is wrong: the server reads `String(publicConfig.mode ?? 'test').toLowerCase() === 'live' ? 'live' : 'test'` with no trim, so `Live ` with a trailing space, `production` or `liv` are all TEST. The client mirrors the same rule, so the confirmation is consistent, but nothing tells the admin that the value was not understood; the readiness panel will show TEST while the admin believes they went live. Separately the bool selects use JavaScript truthiness: a stored string `"false"` renders as "Yes". The server reads `pub.secure === true` and `whatsapp_login_enabled !== true`, i.e. strictly boolean, so the screen and the server disagree for string-typed values. Stored values written through the card are always real booleans, so this needs an out-of-band write to occur.
- Evidence: `moyasar.ts:226` as quoted; `IntegrationCard.tsx:172` `.toLowerCase()` without trim; `email-test-config/index.ts:124` `secure: pub.secure === true,`.
- How to reproduce or confirm: type `live ` in the Mode field of the payment card; the confirmation does not appear and `resolveMoyasarConfig` returns `mode: 'test'`.
- Impact: low; fails safe toward TEST.
- Confidence: confirmed.
- Suggested fix: a `<select>` of `test` and `live` for mode; compare booleans strictly.
- Live step implied: console deploy only.
- Fixed since the pinned commit: no. Current `IntegrationCard.tsx:53`, `:175`, `:246` unchanged.

### F-WAD-03-010 Nothing prevents two local records mapping to the same Lazywait id

- Severity: low
- Aspect: Correctness; Concurrency and idempotency; Data
- Where: `src/components/admin/LazywaitCatalogMapping.tsx:378` (all candidates offered), `:165-186` (`confirm`); `supabase/migrations/20260708130000_lazywait_integration.sql:32-33` (non-unique indexes on `branches.lazywait_branch_id` and `products.lazywait_item_id`); `supabase/migrations/20260824120000_product_variants.sql:151-203` (`set_lazywait_mapping` has no duplicate check)
- Effective: yes
- What is wrong: the dropdown lists every pulled candidate with no marker for ones already mapped, and neither the RPC nor the indexes on branches, categories or products reject a second local row with the same Lazywait id. `modifier_groups` has a unique index (`20260826080000...:78`) and add-ons are deliberately non-unique (`:47`), so the protection is uneven. Two products on one POS item would both be sent as that item.
- Evidence: `20260708130000_lazywait_integration.sql:32` `create index if not exists branches_lazywait_branch_id_idx on public.branches(lazywait_branch_id) where lazywait_branch_id is not null;` (non-unique; the same grep for `lazywait_category_id` found no index of any kind, and the grep found the known `modifier_groups_lazywait_group_id_key` unique index, so the search works).
- How to reproduce or confirm: map two local products to the same candidate; both calls succeed.
- Impact: low; the next import also treats both rows as the same POS item.
- Confidence: confirmed for the absence of a constraint; practical frequency unknown.
- Suggested fix: warn in the UI when a candidate is already mapped, and add partial unique indexes for branch, category and product ids.
- Live step implied: a migration (after checking live data for existing duplicates).
- Fixed since the pinned commit: no. Current `LazywaitCatalogMapping.tsx:378` region unchanged.

### F-WAD-03-011 These panels are English only and use English `window.confirm` text inside a bilingual console

- Severity: low
- Aspect: Inputs (Arabic text); Truth of names
- Where: `src/components/admin/IntegrationCard.tsx` (titles, labels, `'Saved securely'`, `:174-176` confirm), `src/components/admin/LazywaitCatalogMapping.tsx` (all copy, `:126-130` confirm), `src/components/admin/LazywaitPanel.tsx` (all copy), `src/components/admin/EmailServerPanel.tsx:45` (`'Sent.'`, `'Failed.'`)
- Effective: yes
- What is wrong: `IntegrationsPanel.tsx` and most of `EmailServerPanel.tsx` switch on `adminLang`, but the cards and Lazywait panels below them never read it, so an Arabic-language admin sees a mixed screen, including the LIVE-mode confirmation, which is the one safety prompt. The mapping table does render Arabic names with `dir="rtl"` (`:345`).
- Evidence: `IntegrationsPanel.tsx:32` `const isRTL = adminLang === 'ar';` versus `IntegrationCard.tsx:174-176` English string literal in `window.confirm`.
- How to reproduce or confirm: set the console language to Arabic and open Integrations, POS and Delivery.
- Impact: low (admin-only, and many admins read English).
- Confidence: confirmed.
- Suggested fix: pass `adminLang` through and translate, starting with the confirmations.
- Live step implied: console deploy only.
- Fixed since the pinned commit: no. The package files are unchanged apart from the items above (`diff` against current).

### F-WAD-03-012 Test gaps on the destructive and role-gated paths of this package

- Severity: low
- Aspect: Tests
- Where: no test for `LazywaitCatalogMapping.tsx` (it is mocked in `LazywaitPanel.test.tsx:334`), none for `EmailServerPanel.tsx`; `IntegrationsPanel.test.tsx:85-91` covers one case; `IntegrationCard.test.ts:77-130` (the server-key check)
- Effective: yes
- What is wrong: (1) `runImport`, `confirm` with the price fallback (`prices[0]`, `:173-176`), `clear`, `runPull` and the pull-error display have no test; the import is the most destructive action in the package. (2) `IntegrationsPanel` has no test for the accountant notice, the Staff Access tab, the loading and error branches. (3) `IntegrationCard.test.ts` proves every card key is read by `moyasar.ts` but not the reverse, so a server key the card cannot set goes unnoticed: `statement_descriptor` (`moyasar.ts:261`) and the generic `moyasar_webhook_secret_token` fallback (`:255`) have no field. (4) Nothing tests enable toggles (F-WAD-03-002), trimmed secrets or the "configured" badge (F-WAD-03-003). Each assertion present in the package files was checked for whether it can fail; the ones in `IntegrationCard.payment.test.tsx:73-92` can (`confirm` call count and `onSave` not called).
- Evidence: `LazywaitPanel.test.tsx:334` `vi.mock('./LazywaitCatalogMapping', () => ({ LazywaitCatalogMapping: () => null }));`; `IntegrationCard.test.ts` loop `for (const key of publicKeys) expect(serverPublic).toContain(key);` (one direction only). A search for test files naming the two components found only `LazywaitPanel.test.tsx` and `consoleClock.test.tsx`; the same search finds `LazywaitPanel` (known positive), so it is meaningful.
- How to reproduce or confirm: `grep -rln "LazywaitCatalogMapping\|EmailServerPanel" src --include=*.test.*`.
- Impact: regressions in these paths would not be caught by CI.
- Confidence: confirmed.
- Suggested fix: add component tests for import (confirm declined, accepted), mapping confirm and clear, and an accountant render of `IntegrationsPanel`.
- Live step implied: none.
- Fixed since the pinned commit: no. Current `LazywaitPanel.test.tsx` gained 17 lines and `IntegrationCard.payment.test.tsx` 32 lines; `LazywaitCatalogMapping` and `EmailServerPanel` still have no test.

### F-WAD-03-013 `EmailServerPanel` quality: the `Indicator` component is defined inside the render, there is no unmount guard, and results are English only

- Severity: low
- Aspect: Correctness; Dead and duplicate code
- Where: `src/components/admin/EmailServerPanel.tsx:51-59` (`Indicator`), `:32-38` (`load`), `:45`
- Effective: yes
- What is wrong: `Indicator` is a new component type on every render, so React unmounts and remounts all six indicators on every keystroke in the recipient field (state lives in the same component). `load` sets state after an `await` with no cancellation, so a response arriving after the tab is closed updates an unmounted component. `'Sent.'` and `'Failed.'` are English literals (F-WAD-03-011).
- Evidence: `EmailServerPanel.tsx:51` `const Indicator: React.FC<{ label: string; ok: boolean }> = ({ label, ok }) => (` inside `EmailServerPanel`; `:38` `useEffect(() => { void load(); }, []);`.
- How to reproduce or confirm: type in the "To" field with React DevTools highlighting remounts.
- Impact: negligible functionally; wasted renders.
- Confidence: confirmed.
- Suggested fix: hoist `Indicator`, pass `isRTL` as a prop.
- Live step implied: none.
- Fixed since the pinned commit: no. Current `EmailServerPanel.tsx:51` unchanged.

### F-WAD-03-014 The SMTP test-send has no rate limit or audit trail and will send from the company's mail account to any recipient

- Severity: low
- Aspect: Authorization; Concurrency and idempotency; Data
- Where: `supabase/functions/email-test-config/index.ts:76-100` (called from `src/components/admin/EmailServerPanel.tsx:40-49`)
- Effective: yes
- What is wrong: the function is correctly gated (`is_admin()` and AAL2, `:50-53`) and validates the SMTP endpoint (`:66-74`), but `to` is any syntactically valid address, there is no throttle, and nothing records who sent what. A compromised or careless admin session can use the stored relay to send the fixed test message to arbitrary recipients at whatever rate the provider allows; the sender identity is the shop's domain.
- Evidence: `index.ts:76-77` `const to = str(payload.to).trim(); if (!EMAIL_RE.test(to)) return json(...)`; no call to a limiter or log table in the file (read in full, 131 lines).
- How to reproduce or confirm: read the handler; the only guards are the admin gate and the regex.
- Impact: low (a fixed harmless body; admin plus AAL2 required). Worth noting because the relay's reputation is shared with order and alert mail.
- Confidence: confirmed for the absence of limit and audit; impact is a judgement.
- Suggested fix: restrict recipients to the caller's own address or a small allow-list, and rate limit per admin.
- Live step implied: an Edge Function deploy, an owner action under §5.
- Fixed since the pinned commit: no. Current `supabase/functions/email-test-config/index.ts` differs only by `replyTo` coming from `target.replyTo` (`diff` output: lines 79 and 94).

### F-WAD-03-015 Switching sub-tab discards unsaved card edits without warning

- Severity: low
- Aspect: Failure; Correctness
- Where: `src/components/admin/IntegrationsPanel.tsx:70-98` (conditional render per `group`), `:140-161` (tabs); `src/components/admin/IntegrationCard.tsx:157-165` (state local to the card)
- Effective: yes
- What is wrong: each group's cards mount only while their group is selected and hold the form in local state. Typing a field, clicking another sub-tab and coming back resets the card to the stored row. Typed secrets are lost too (they are intentionally never retained, but nothing says so).
- Evidence: `IntegrationsPanel.tsx:70` `{group === 'payments' && (` and `:148` `onClick={() => setGroup(g.key)}`.
- How to reproduce or confirm: type in the Lazywait base URL, open "Payments", return.
- Impact: low; lost typing.
- Confidence: confirmed.
- Suggested fix: keep cards mounted and hide with CSS, or warn on dirty state.
- Live step implied: none.
- Fixed since the pinned commit: no. Current `IntegrationsPanel.tsx:70-93` unchanged.

### F-WAD-03-016 `LocalRow.product` is set but never read

- Severity: info
- Aspect: Dead and duplicate code
- Where: `src/components/admin/LazywaitCatalogMapping.tsx:62` (type), `:159` (assignment)
- Effective: yes
- What is wrong: the optional `product` field carries the whole `DbProduct` into every product row, and no code reads `row.product` (a search for `row.product` and `.product\b` in the file returns nothing; the same search finds the `product: p` assignment at `:159`, so the pattern works).
- Evidence: `LazywaitCatalogMapping.tsx:159` `... currentId: p.lazywait_item_id ?? null, product: p }));`.
- How to reproduce or confirm: `grep -n "row\.product" src/components/admin/LazywaitCatalogMapping.tsx` returns nothing.
- Impact: none.
- Confidence: confirmed.
- Suggested fix: remove the field.
- Live step implied: none.
- Fixed since the pinned commit: no. Current `LazywaitCatalogMapping.tsx:62` unchanged.
