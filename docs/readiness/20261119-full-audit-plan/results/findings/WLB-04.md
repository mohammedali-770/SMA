# WLB-04 findings: web `src/lib` helpers (image upload, integrations, Lazywait match and requeue, legal, loyalty, map, mappers tests)

Package files, all read in full, line 1 to last: `imageUpload.ts` (155), `imageUploadBrowser.ts` (91),
`immutableAssetNames.test.ts` (63), `integrationProvider.test.ts` (25), `integrationProvider.ts` (21),
`lazywaitMatch.test.ts` (82), `lazywaitMatch.ts` (127), `lazywaitRequeue.test.ts` (121), `lazywaitRequeue.ts` (88),
`legal.test.ts` (47), `legal.ts` (50), `loyaltyCampaignsApi.ts` (96), `loyaltyRulesSummary.test.ts` (145),
`loyaltyRulesSummary.ts` (160), `loyaltyStats.test.ts` (57), `loyaltyStats.ts` (67), `map.ts` (65),
`mappers.test.ts` (358). Every file's git blob on disk matched `ledger.tsv`.

Pinned tree: `wt/auditplan` (fe53628). Current tree: `wt/auditcur3` (50a2241). `cmp` of each package file against the
current tree: 17 of 18 are byte-identical; only `mappers.test.ts` changed (one new test for `mapBrandSettings`, one
fixture field renamed). So every finding below sits at the same line today.

Execution: the package's eight test files were run with the repository's vitest (`8 passed`, `94 passed`). The scorer
in `lazywaitMatch.ts` was run from a scratch script with `node --experimental-strip-types`. One template clone
(`audit_wlb_04_1`) was used for the RLS check in F-WLB-04-005 and dropped afterwards.

Access summary (no finding, stated so it is not re-derived): the only writes this package makes are
`loyaltyCampaignsApi.ts` table writes to `public.loyalty_multipliers`, gated by RLS policies on `public.is_admin()`
(role and AAL2) for insert, update and delete, select on `public.is_staff()` (`20260910120000_loyalty_multipliers.sql:127-141`).
`loyalty_multiplier_for` is revoked from `authenticated` (`:197-200`). The image helpers only shape a file that
`api.ts` uploads under storage RLS. No critical or high finding.

### F-WLB-04-001 The Retry mirror offers Retry on orders the server refuses (cancelled at the pinned commit; also refunded and progressed orders today)

- Severity: low
- Aspect: Correctness; Truth of comments; Dead and duplicate code (mirror claim); Staff console (§5.6)
- Where: `src/lib/lazywaitRequeue.ts:1-7`, `:46-74`, `:80`; `src/components/admin/LazywaitPanel.tsx:132-134`; `src/lib/api.ts:136-149` (`LazywaitMonitorRow`, no `status` or `refund_state`); server: `supabase/migrations/20261015120000_cancelled_order_followups.sql:272-275` (`requeue_lazywait_order`), `:29-33`, `:55`
- Effective: yes
- Fixed since the pinned commit: no. Current `src/lib/lazywaitRequeue.ts:51-74` is byte-identical, and the gap is wider: current `supabase/migrations/20261022120000_pos_resend_refund_guards.sql:49-52` makes `requeue_lazywait_order` (`:404`) also refuse any refund lifecycle (`refund_in_progress`) and any status other than `received` (`order_in_progress`), none of which the mirror or the monitor row can see.
- What is wrong: the header says the mirror exists "so an admin is never offered a retry that would falsely report success. Keep the two in lock-step." It mirrors `lazywait_requeue_eligibility` exactly, but the server Retry (`requeue_lazywait_order`) refuses more than that predicate. Since 20261015120000 it refuses a cancelled order before the predicate is asked, and `begin_lazywait_create_attempt` parks such an order as `blocked` / `order_cancelled` with no ref and no marker. That row satisfies every mirror clause, so the console shows a live Retry button for a cancelled order. Once the 10-minute deadline passes, the same row shows "Automatic POS retry window has expired. Verify the order manually.", an instruction to chase a cancelled order with the POS.
- Evidence: `lazywaitRequeue.ts:60-73` checks only `sync_blocked_reason = 'delivery_schema_unconfirmed'`, ref, state, marker, attempts and deadline. `20261015120000…sql:272` `if v_order.status = 'cancelled' then raise exception 'order_cancelled: …'`. `:29` "parks it in the same locked statement: lazywait_sync_state 'blocked', sync_blocked_reason 'order_cancelled'". `:55` "lazywait_requeue_eligibility and its client mirror are unchanged." `api.ts:136-149` lists the monitor columns: no `status`. `LazywaitPanel.tsx:133` `const canRetry = !disabled && elig === 'requeued';`.
- How to reproduce or confirm: local only. Call `lazywaitRequeueEligibility({ lazywait_sync_state: 'blocked', order_type: 'pickup', sync_blocked_reason: 'order_cancelled', sync_attempt_count: 0, pos_sync_deadline_at: <future> })`. It returns `requeued`. The server raises `order_cancelled` for the same row.
- Impact: no false success. The server refuses and the panel shows the message. The admin is offered an action that cannot succeed, and after the deadline is told to verify a cancelled order manually. The reason column does show `order_cancelled`.
- Confidence: confirmed by reading both sides; the client half was not rendered.
- Suggested fix: add `status` and `refund_state` to `admin_lazywait_sync_monitor` and `LazywaitMonitorRow`, mirror the server refusals ahead of the predicate, and extend `lazywaitRequeue.test.ts` with those cases. Or reword the header so it no longer promises lock-step with the Retry path.
- Live step implied: a migration for the monitor RPC (owner action under CLAUDE.md §5) and a console deploy on merge.

### F-WLB-04-002 The Lazywait name scorer rates unrelated short names "medium" through raw character substrings

- Severity: low
- Aspect: Correctness; Inputs (Arabic and non-ASCII text); Tests
- Where: `src/lib/lazywaitMatch.ts:59-70` (`pairScore`), `:72-77`, `:114-127`; `src/lib/lazywaitMatch.ts:40` (digits); consumer `src/components/admin/LazywaitCatalogMapping.tsx:337-338`
- Effective: yes
- Fixed since the pinned commit: no (current `src/lib/lazywaitMatch.ts:59-70` byte-identical)
- What is wrong: `pairScore` adds `0.6 + 0.3 * shorter/longer` whenever one normalised string contains the other as characters, not as tokens. Any name of 3 or more characters inside a longer word therefore scores at least 0.6, which is `medium`. The scorer then prefers an unrelated word over a genuine near match. Real variants with different spacing score `none`. Separately, line 40 folds Arabic-Indic digits (U+0660-0669) but not Extended Arabic-Indic digits (U+06F0-06F9), so `۳` and `3` do not match.
- Evidence: a scratch run of the pinned file printed `Ice | Rice 0.825 medium`, `Tea | Steak 0.780 medium`, `Cola | Chocolate 0.733 medium`, `Ice | Juice 0.780 medium`, `Pepsi (330ml) | Pepsi 330 ml 0.250 none`, and `normalizeName('۳ قطع')` gives `"۳ قطع"` against `"3 قطع"`. Code: `if (a.length >= 3 && b.length >= 3 && (a.includes(b) || b.includes(a))) { … sub = 0.6 + 0.3 * (shorter / longer); }`. The mapping table preselects the suggestion for an unmapped row whatever its level: `LazywaitCatalogMapping.tsx:338` `chosen[row.id] ?? row.currentId ?? suggestion?.candidate.lazywait_id`. That preselection is F-WAD-03-004.
- How to reproduce or confirm: import `pairScore`, `normalizeName` and `levelForScore` from the pinned file and evaluate the pairs above.
- Impact: the admin sees a confident-looking, preselected wrong POS item. Confirming it maps a menu item to the wrong Lazywait id, so tickets name the wrong dish. A human click is still required and the pill says "review", which keeps this low.
- Confidence: confirmed (executed).
- Suggested fix: require a substring hit on token boundaries (whole-token containment), or cap a substring-only score below `medium`; fold U+06F0-06F9 as well; add the pairs above as negative tests.
- Live step implied: none beyond a console deploy on merge.

### F-WLB-04-003 The loyalty value tiles replace a saved rate of 0 with 0.1, stating a liability the programme does not carry

- Severity: low
- Aspect: Correctness; Money; Truth of comments; Tests
- Where: `src/lib/loyaltyStats.ts:44` (`const rate = discountPerPoint || DEFAULT_DISCOUNT_PER_POINT;`), `:9-12`; `src/lib/loyaltyStats.test.ts:14-17`; same idiom at `src/components/admin/LoyaltyLedgerSection.tsx:58`; server `supabase/migrations/20260707120600_app_settings.sql:19` (`check (discount_per_point >= 0)`), `supabase/migrations/20260910120000_loyalty_multipliers.sql:523`, `:535`
- Effective: yes
- Fixed since the pinned commit: no (current `src/lib/loyaltyStats.ts:44` and `LoyaltyLedgerSection.tsx:58` unchanged)
- What is wrong: the file's principle is that a tile which "falls back to 0 there would state a wrong figure". Yet a saved `discount_per_point` of 0, which the CHECK allows, is replaced with 0.1. The server substitutes 0.10 only for NULL (`coalesce(v_settings.discount_per_point, 0.10)`) and redeems only when `v_per_point > 0`. So at 0, points are worth nothing and cannot be spent, while the tiles show their value at 0.10 SAR a point. The rules summary on the same Settings tab prints "each point is worth 0 SAR", so the two blocks disagree. The test pins the wrong behaviour: `expect(loyaltyTiles({ member_count: 2, points_total: 100 }, 0).value).toBe(10)`.
- Evidence: the lines quoted above. `SettingsPanel.tsx:675` (WAD package) writes `parseFloat(e.target.value) || 0`, so clearing the field and saving stores 0.
- How to reproduce or confirm: `loyaltyTiles({ member_count: 1, points_total: 100 }, 0)` returns `value: 10`. `loyaltyRulesSummary({ …, discountPerPoint: 0 })` says `0 SAR`.
- Impact: an operator reads an outstanding points value that does not exist. Display only; no money moves.
- Confidence: confirmed (read and run).
- Suggested fix: fall back only on `undefined`/non-finite (`??` with a finiteness check), and change the test to expect 0.
- Live step implied: none beyond a console deploy on merge.

### F-WLB-04-004 Nothing records who created, changed or switched off a points campaign: `loyalty_multipliers.updated_by` is never written

- Severity: low
- Aspect: Data; Observability; Truth of comments
- Where: `src/lib/loyaltyCampaignsApi.ts:65-95` (`create`, `setActive`, `remove`), `:83-86`; `supabase/migrations/20260910120000_loyalty_multipliers.sql:93`, `:113-116`
- Effective: yes
- Fixed since the pinned commit: no (current `src/lib/loyaltyCampaignsApi.ts` byte-identical; in the current tree `updated_by` still appears only in the table DDL and the advisor index migration)
- What is wrong: the table has `updated_by uuid references auth.users(id)`, but the client never sends it and the only trigger is `set_updated_at`, whose body is `new.updated_at := now(); return new;`. Every row therefore has `updated_by` NULL, and there is no `created_by`. The comment at `:83-86` prefers deactivating to deleting "so the row stays readable next to the orders it affected". The row stays, but who switched it on or off is not recorded, and `remove` deletes it outright.
- Evidence: `grep -n updated_by` on the migration matches only line 93. On the template: `select pg_get_triggerdef(…) from pg_trigger where tgrelid = 'public.loyalty_multipliers'::regclass and not tgisinternal` returns only `set_loyalty_multipliers_updated_at … EXECUTE FUNCTION set_updated_at()`, and `select prosrc from pg_proc where proname = 'set_updated_at'` returns the two-line body.
- How to reproduce or confirm: on a template clone, insert and update a row as an AAL2 admin and read `updated_by`.
- Impact: campaigns multiply customer earning (up to x10). After a mistaken or unwanted campaign, nothing records who made or stopped it.
- Confidence: confirmed.
- Suggested fix: a BEFORE INSERT/UPDATE trigger setting `updated_by = auth.uid()`, or an audit-log row per change.
- Live step implied: a migration (owner action under CLAUDE.md §5).

### F-WLB-04-005 `setActive` and `remove` report success when RLS lets them change nothing

- Severity: info
- Aspect: Failure; Authorization (§5.6)
- Where: `src/lib/loyaltyCampaignsApi.ts:87-95`; consumer `src/components/admin/LoyaltyCampaignsPanel.tsx:166-176` (`act` refreshes afterwards), `src/components/admin/SettingsPanel.tsx:741` (`readOnly={isAccountant}`)
- Effective: yes
- Fixed since the pinned commit: no (byte-identical today)
- What is wrong: an UPDATE or DELETE that RLS filters to zero rows is not an error in PostgREST, and neither call asks for the affected rows. A caller who can read the table but not write it gets a resolved promise. That is any `is_staff()` caller without `is_admin()`, which means an AAL2 accountant.
- Evidence: executed on clone `audit_wlb_04_1`, with the production `jwt_has_aal2` body restored and the caller impersonated as an accountant at `aal2`: `is_staff t`, `is_admin f`, `visible rows 1`, `updated 0`, `deleted 0`, and afterwards as superuser `still active t`. No error was raised.
- How to reproduce or confirm: the clone script described above (the role switch follows `supabase/tests/admin_loyalty_stats_test.sql:27-50`).
- Impact: small today. The accountant view hides the buttons, and `act` re-lists after the call, so the unchanged row shows. The API module itself would report a stop that did not happen to any other caller.
- Confidence: confirmed (executed).
- Suggested fix: `.select('id')` on both calls and throw when no row comes back.
- Live step implied: none.

### F-WLB-04-006 Kept and fallback uploads keep the photo's metadata, though the header says the canvas drops EXIF GPS; the browser half has no test

- Severity: low
- Aspect: Data (personal data); Truth of comments; Tests
- Where: `src/lib/imageUploadBrowser.ts:11`, `:51`, `:57`, `:79-82`, `:85-87`; thresholds `src/lib/imageUpload.ts:17-19`
- Effective: yes
- Fixed since the pinned commit: no (byte-identical today)
- What is wrong: line 11 says "Drawing to a canvas also drops the file's metadata, EXIF GPS included". That is true only for the encoded path. The function returns the picked `File` unchanged, metadata included, in five cases: no `createImageBitmap`; a `keep` plan (1200 px or less and 300 KB or less); a re-encode that is not smaller when the original already fits; an encoding over 5 MB; any thrown error. The file goes to the public `product-images` or `banner-images` bucket (`api.ts:1210-1217`, `:1273-1280`). No test imports `imageUploadBrowser.ts`: `grep -rln imageUploadBrowser src` lists only `api.ts` and the file itself. Its decisions are tested through `imageUpload.test.ts`, but its wiring is not.
- Evidence: the return statements quoted at the lines above.
- How to reproduce or confirm: upload a JPEG of 1200 px or less and under 300 KB that carries GPS EXIF, then download the public object and read its EXIF.
- Impact: a staff member's phone location can be published with a menu photo. Most phone photos exceed both thresholds and take the encoded path, which keeps the exposure small.
- Confidence: likely. The paths are confirmed by reading; the upload was not performed.
- Suggested fix: always re-encode JPEG input (or strip metadata on the keep path), correct the header, and add a jsdom or browser test of `prepareImageForUpload`'s branches.
- Live step implied: none beyond a console deploy on merge.

### F-WLB-04-007 The legal registry is two hand-kept copies with no parity test; the web header says it lives in one place

- Severity: low
- Aspect: Dead and duplicate code; Truth of comments; Tests
- Where: `src/lib/legal.ts:1-5`, `:6-31`, `:34-37`; `apps/mobile/src/lib/legal.ts:1-6`, `:7-36`; `src/lib/legal.test.ts:7-18`
- Effective: yes
- Fixed since the pinned commit: no (both files byte-identical in the current tree, as far as `src/lib/legal.ts` is concerned; the mobile copy is out of this package)
- What is wrong: `src/lib/legal.ts:1-5` says the types, order and the "active only" rule "the mobile app relies on live in one place". The mobile app imports none of it. It has its own `LEGAL_DOCUMENT_TYPES`, `LEGAL_DOC_TITLES` and `legalDocOrder` ("Mirrors the web app's src/lib/legal.ts"), and applies "active only" itself (`LegalDocScreen.tsx:40`). The two copies match today, compared by eye line for line. `legal.test.ts` tests only the web copy, and no test reads both: `grep` for imports of either `lib/legal` in test files finds only `src/legal/legalPage.test.ts`, which imports the web copy. The table column is free text (`legal_documents.document_type text unique not null`), so the database will not catch drift either.
- Evidence: the lines quoted above.
- How to reproduce or confirm: change a title or the order in one copy only and run the suites; nothing fails.
- Impact: a new document type, a reorder or a title correction made in one place leaves the customer app and the console or public page disagreeing.
- Confidence: confirmed.
- Suggested fix: one shared module, or a test that imports both copies and compares them; correct the header.
- Live step implied: none (a mobile change ships with the next EAS build).

### F-WLB-04-008 `map.ts` calls Mapbox both "the default" and "the fallback", and an unset provider resolves to the one that is not configured

- Severity: info
- Aspect: Truth of comments; Correctness (wrong default)
- Where: `src/lib/map.ts:5`, `:13-14`, `:30`, `:39-40`
- Effective: unknown (depends on whether Production's Vercel variables set `VITE_MAP_PROVIDER`; dashboard state not read)
- Fixed since the pinned commit: no (byte-identical today)
- What is wrong: line 5 says "Mapbox is the default". Line 39 says "Mapbox fallback provider only". `.env.example:28` and `:33` document Google as the current provider with no Mapbox token. Code (`:14`) defaults to `mapbox`, so a build without `VITE_MAP_PROVIDER` comes up with `isConfigured` false and every map shows its setup hint. CFG-01 recorded the default as documented; this records the contradiction inside the file.
- Evidence: the lines quoted above.
- How to reproduce or confirm: build without `VITE_MAP_PROVIDER` and open any map surface.
- Impact: misleading comments; a missing variable disables maps instead of selecting the documented provider.
- Confidence: confirmed for the text; the runtime effect depends on the environment.
- Suggested fix: make the comments agree with the documented setup, or make the default follow it.
- Live step implied: none.

### F-WLB-04-009 The rules summary treats a campaign as over at `ends_at`; the server still applies it at that instant

- Severity: info
- Aspect: Correctness (boundary); Dead and duplicate code (two copies of one rule)
- Where: `src/lib/loyaltyRulesSummary.ts:43-48`; server `supabase/migrations/20260910120000_loyalty_multipliers.sql:162-163`
- Effective: yes
- Fixed since the pinned commit: no (byte-identical today)
- What is wrong: the client excludes `ends_at <= now` and the resolver includes `m.ends_at >= p_at`. This is a second copy of the window rule, and it differs at the boundary.
- Evidence: `if (c.ends_at && new Date(c.ends_at) <= now) return false;` against `and (m.ends_at is null or m.ends_at >= p_at)`.
- How to reproduce or confirm: `loyaltyRulesSummary(base, [campaign({ ends_at: NOW.toISOString() })], NOW)` reports none running; `loyalty_multiplier_for(…, ends_at)` returns the multiplier.
- Impact: none in practice (one instant).
- Confidence: confirmed.
- Suggested fix: align on one convention (half-open is usual) in both places.
- Live step implied: a migration if the server side changes.

### F-WLB-04-010 The integration card never shows the stored provider name, and any Save rewrites it

- Severity: info
- Aspect: Truth of names; Staff console (settings that go live at once)
- Where: `src/lib/integrationProvider.ts:13-21`; `src/components/admin/IntegrationCard.tsx:43`, `:160`, `:220`
- Effective: yes
- Fixed since the pinned commit: no (`integrationProvider.ts` byte-identical; current `IntegrationCard.tsx:43` still `providerOptions: ['moyasar']`)
- What is wrong: when the stored `provider_name` is not among the card's options, the card starts from the first option and the `<select>` lists only the options. The admin cannot see what the row actually holds. The next Save, for any reason (a toggle, a field edit), persists the coerced name. For the payment row that writes `moyasar` over `tap`. This is deliberate (the header gives the reason, and `IntegrationCard.tsx:42` records "Moyasar is the only payment provider (owner decision, 2026-11-11)"). Note that CLAUDE.md §6 still states that `provider_name` is not `moyasar` and that selecting the provider is an owner action. The card makes that write a side effect of an unrelated Save.
- Evidence: `if (opts.length > 0 && !opts.includes(stored)) return opts[0];`.
- How to reproduce or confirm: render the payment card with a row whose `provider_name` is `tap`; the select shows `moyasar`.
- Impact: inert while the payment row is disabled and has no key. Noted for the payment freeze record.
- Confidence: confirmed by reading.
- Suggested fix: show the stored value ("stored: tap — will be saved as moyasar") before Save.
- Live step implied: none.
