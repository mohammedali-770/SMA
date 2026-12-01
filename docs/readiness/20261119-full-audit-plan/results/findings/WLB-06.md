# WLB-06 findings: console lib (operations alerts, health, ops API, integrity)

Package files, all read in full from disk at the pinned tree, blobs recomputed
with `git hash-object` and equal to `ledger.tsv`: `src/lib/operationsAlertsApi.ts`
(1-336), `operationsAlertsCapability.ts` (1-37) and its test (1-53),
`operationsHealthApi.ts` (1-237) and its test (1-96),
`operationsHealthCapability.ts` (1-102) and its test (1-96), `opsApi.ts`
(1-330, 330-650), `opsApiResilience.test.ts` (1-148),
`opsVariantClosing.test.ts` (1-121), `orderIntegrityCapability.ts` (1-52) and
its test (1-107), `orderIntegrityTriage.ts` (1-20) and its test (1-58).

Method. Lenses 5.1 on every line, and 5.6. Every RPC, table, column and policy
the package names was checked on a local clone of the chain template
(`audit_wlb_06_1`, dropped afterwards): all 23 RPCs exist with exactly the
argument names the client sends, none is executable by `anon`, all are
executable by `authenticated`; the read RPCs gate on `is_staff()` and
`operations_alert_settings_update` on `is_admin()`. RLS on the six ops tables
was read from `pg_policy`. To resolve callers I also read, without recording
them as coverage, `OpsConsole.tsx` 1-110, `OperationsHealthPanel.tsx` 50-160,
`HealthSystemCard.tsx` 39-41 and 242-265, `OperationsAlertsPanel.tsx` 244 and
563, `docs/OWNER_ACTIONS.md` 2300-2320 and `docs/OPERATIONS_ALERTS_DIGEST.md`
70-95. The test files were not executed (vitest writes a cache outside
`results/`); test claims come from reading the assertions.

Current-tree comparison. `cmp` of all 14 package files, `HealthSystemCard.tsx`
and `OperationsAlertsPanel.tsx` between the pinned tree and `auditcur3`
(50a2241) shows them byte-identical, so every finding below is still present
today at the same line numbers.

Security reading. No HTML injection surface in this package (it renders
nothing). Every write goes through an RPC that re-checks authorization; reads
rely on RLS that was confirmed: `staff_branch_assignments` own-or-admin,
`branch_reference_entries` and `branch_delivery_requests` staff, call centre or
the branch's operator, the three availability tables world-readable. Secret
reference rows really carry no value: `bre_value_shape` CHECKs
`kind = 'secret' AND secret_id IS NOT NULL AND value_plain IS NULL`.
`revealReference` is called only from a click handler (WOP-01). No critical or
high finding.

### F-WLB-06-001 A comment and a test header say `variantClosingEnabled` is the only error-swallowing read, which is false

- Severity: low
- Aspect: truth of comments and names
- Where: src/lib/opsApi.ts:251; src/lib/opsVariantClosing.test.ts:7-8; contradicted by src/lib/opsApi.ts:199, :307, :620
- Effective: yes
- Fixed since the pinned commit: no (src/lib/opsApi.ts:251 and src/lib/opsVariantClosing.test.ts:7 unchanged in auditcur3)
- What is wrong: `opsApi.ts:251` reads "THE ONLY FUNCTION HERE THAT SWALLOWS ITS ERROR" and `opsVariantClosing.test.ts:7` "the one function in opsApi that SWALLOWS its error". Three other functions in the same object swallow errors, one of them more widely.
- Evidence: `opsApi.ts:307` `if (error) return [];` in `branchVariantAvailability` (every error, including 42501); `opsApi.ts:199` `if (isMissingRelation(error)) return [];` in `allVariantAvailability`; `opsApi.ts:620` `if (error && (code === '42P01' || code === 'PGRST205')) return [];` in `branchReference`. The comment at 296-306 even documents the wide swallow at 307.
- How to reproduce or confirm: read the four functions; `grep -n "return \[\];\|return false;" src/lib/opsApi.ts` lists lines 199, 270, 307, 620.
- Impact: a maintainer trusting the comment would assume every other read throws, and could, for example, rely on `branchVariantAvailability` to surface a refused read. It returns "no sizes closed" instead, which the code itself admits at 304-305.
- Confidence: confirmed
- Suggested fix: reword both headers to name the four degrading reads and their differing breadth.
- Live step implied: none

### F-WLB-06-002 Stale state claims in comments: the reference-sheet table is described as unapplied and the settings RPC as dormant

- Severity: low
- Aspect: truth of comments; documentation consistency (CLAUDE.md §14)
- Where: src/lib/opsApi.ts:609-613; src/lib/opsApiResilience.test.ts:9-14; src/lib/operationsAlertsApi.ts:8-9
- Effective: yes
- Fixed since the pinned commit: no (same lines in auditcur3)
- What is wrong: `opsApi.ts:609` says that the branch-reference migration (dated 2026-09-17) "is merged but unapplied, so in Production this table does not exist yet" and the test header repeats "merged but NOT applied, so in Production `branch_reference_entries` does not exist". CLAUDE.md §8 records that file as applied on 2026-09-14 at 07:02:38 UTC, ledger row 91. `operationsAlertsApi.ts:9` still calls `operations_alert_settings_update` "the admin-only dormant-settings RPC", although the same file's lines 205-209 and 324-329 record that external dispatch became settable on 2026-09-07.
- Evidence: the quoted lines; CLAUDE.md §8 table row for the `branch_reference_entries` migration; on the local chain `operations_alert_settings_update` writes `external_dispatch_enabled = v_s.external_dispatch_enabled` (body line 129).
- How to reproduce or confirm: read the lines; `psql ... -c "select prosrc from pg_proc where proname='operations_alert_settings_update'"`.
- Impact: small. The degradation code is still correct as a guard; only the stated reason is wrong. A reader may believe the reference sheet is not live in Production.
- Confidence: confirmed (the Production state is taken from CLAUDE.md, not read live)
- Suggested fix: restate the guards as deploy-window defences and drop "dormant".
- Live step implied: none

### F-WLB-06-003 The settings client drops `dispatch_language` and `dispatch_min_severity`, so the console cannot show or change who gets which alert email

- Severity: low
- Aspect: correctness; operator truth; documentation consistency
- Where: src/lib/operationsAlertsApi.ts:91-103 (`OperationsAlertSettings`), :237-256 (`normalizeOperationsAlertSettings`); console copy src/components/admin/OperationsAlertsPanel.tsx:244 and :563; docs/OWNER_ACTIONS.md:2311
- Effective: yes
- Fixed since the pinned commit: no (`grep -rn "dispatch_min_severity\|dispatch_language" src` in auditcur3 finds nothing; OperationsAlertsPanel.tsx:244 and OWNER_ACTIONS.md:2311 unchanged)
- What is wrong: `operations_alert_settings_get` returns the whole settings row (`operations_alert_settings_safe` is `select to_jsonb(p) - 'updated_by'`), which since the 2026-09-03 email-dispatch migration includes `dispatch_language` (default `en`) and `dispatch_min_severity` (default `critical`), and `operations_alert_settings_update` accepts both keys. The client type and normalizer list neither, so the panel never knows them. The panel instead hard-codes the floor in copy: "external dispatch is ON, and critical alerts are emailed" (`:244`), "Critical alerts queue messages" (`:563`). `OWNER_ACTIONS.md:2311` tells the owner "lower `dispatch_min_severity` to `warning` temporarily", for which no console control exists.
- Evidence: local chain: `select dispatch_language, dispatch_min_severity from operations_alert_settings` returns `en|critical`; the update RPC raises `dispatch_min_severity must be warning or critical` (body line 58), so it handles the key. `grep -rn "dispatch_min_severity\|dispatch_language" src apps` at the pinned tree returns nothing; the same grep over `supabase/migrations` finds `operations_alert_email_dispatch.sql`, so the term is valid.
- How to reproduce or confirm: on a chain clone, set `dispatch_min_severity = 'warning'` and call `operations_alert_settings_get` as an AAL2 admin; the key is present in the JSON and absent from what `settingsGet()` returns.
- Impact: once the floor is changed (as the owner runbook suggests), the console says only critical alerts are emailed while warnings are being mailed too. The language and floor of alert mail can be changed only by a direct RPC call or SQL, which CLAUDE.md §8 (X3 paragraph) says an agent must not do for an `is_admin()`-gated control.
- Confidence: confirmed for the dropped fields and copy; the runbook step is reachable only outside the console
- Suggested fix: add both fields to the type and normalizer, show them in Settings, and derive the panel copy from the read value.
- Live step implied: none for the code; any change of the live floor stays an owner action at AAL2

### F-WLB-06-004 The health summary is used unvalidated, so a card id the client does not know crashes the whole console

- Severity: low
- Aspect: failure; correctness
- Where: src/lib/operationsHealthApi.ts:223-236 (`probeAvailability`, `summary`); consumer src/components/admin/view/health/HealthSystemCard.tsx:252
- Effective: yes (latent: needs a server card the client lacks)
- Fixed since the pinned commit: no (both files byte-identical in auditcur3)
- What is wrong: `summary()` returns `data as OperationsHealthSummary` and `probeAvailability()` the same cast; nothing checks `systems[].id`. `HealthSystemCard.tsx:252` does `const text = SYSTEM_TEXT[system.id];` and then reads `text.ar` / `text.en`, so an id missing from the total Record throws during render. The only error boundary is at the app root (`src/main.tsx:34` `<ObservabilityErrorBoundary>`), so the whole console is replaced, not just the panel. The module's own comment at `operationsHealthApi.ts:115-121` records that this exact crash happened once (`order_flow`), and only the fallback inventory was fixed; the alerts client in the same folder normalizes every field defensively.
- Evidence: the quoted lines; on the local chain `operations_health_snapshot_internal` currently emits exactly the 10 ids the client knows, so it is not triggered today.
- How to reproduce or confirm: in a component test, mock `operationsHealth.summary` to return one extra system `{ id: 'admin_push', ... }` and render `OperationsHealthPanel`; it throws.
- Impact: CLAUDE.md §13 asks for a migration apply ahead of the merge that needs it, so a migration adding a health card runs against the old console first. Every admin who opens the Health tab in that window loses the console until reload, and the monitoring page fails while the platform is fine.
- Confidence: likely (crash path read, not executed)
- Suggested fix: normalize the summary like `operationsAlertsApi.ts` does, dropping or genericising unknown ids, and add a per-panel error boundary.
- Live step implied: none

### F-WLB-06-005 The capability classifier exists in three copies, and the missing-relation rule in two

- Severity: info
- Aspect: dead and duplicate code
- Where: src/lib/operationsAlertsCapability.ts:14-31; src/lib/operationsHealthCapability.ts:13-30; src/lib/orderIntegrityCapability.ts:19-43; src/lib/opsApi.ts:123-126 and :619-620
- Effective: yes
- Fixed since the pinned commit: no
- What is wrong: the three classifiers are the same algorithm differing only in the probed function name. `opsApi.branchReference` re-implements `isMissingRelation` inline (`code === '42P01' || code === 'PGRST205'`) instead of calling it.
- Evidence: the quoted ranges; each test file re-tests the same cases separately.
- How to reproduce or confirm: diff the three function bodies.
- Impact: a fix to one copy (for example a new PostgREST missing-function code) has to be found in all three, and the same applies to the relation rule.
- Confidence: confirmed
- Suggested fix: one parameterized classifier; call `isMissingRelation` from `branchReference`.
- Live step implied: none

### F-WLB-06-006 `deriveHealthBadge` checks membership with `in`, which accepts prototype keys

- Severity: info
- Aspect: inputs; correctness
- Where: src/lib/operationsHealthCapability.ts:85
- Effective: no (the server never returns such a value)
- Fixed since the pinned commit: no
- What is wrong: `if (!(state in BADGE_SEVERITY)) return null;` is true for `toString`, `constructor`, `__proto__` and `hasOwnProperty`, and then `BADGE_SEVERITY[badgeState]` is a function, not a severity.
- Evidence: `node -e` with the same object printed `toString true function`, `constructor true function`, `__proto__ true object`. `operations_health_overall_state` on the local chain returns only `configuration_error`, `failing`, `degraded` or `healthy`.
- How to reproduce or confirm: `deriveHealthBadge({ overall_state: 'toString' }, true)` returns a badge whose severity is a function.
- Impact: none today; only a malformed backend payload would reach it.
- Confidence: confirmed
- Suggested fix: `Object.hasOwn(BADGE_SEVERITY, state)`.
- Live step implied: none

### F-WLB-06-007 `myBranchId` relies on RLS alone to pick the caller's row

- Severity: info
- Aspect: authorization; correctness
- Where: src/lib/opsApi.ts:130-137
- Effective: no (only branch operators reach it)
- Fixed since the pinned commit: no
- What is wrong: the query has no `user_id` filter: `.from('staff_branch_assignments').select('branch_id').maybeSingle()`. Policy `sba_select_own_or_admin` is `user_id = auth.uid() OR is_admin()`, so for an AAL2 admin it returns every assignment. `maybeSingle` then errors with two or more rows, and returns another user's branch with exactly one.
- Evidence: `pg_policy` on the local chain; primary key on `user_id` (one row per operator). The only caller is `OpsConsole.tsx:44`, which serves the branch-operator roles, who are never admins.
- How to reproduce or confirm: on a chain clone, as an AAL2 admin with two assignment rows present, run the same select; PostgREST `maybeSingle` returns an error.
- Impact: none today. A future admin preview of the branch console would show a wrong branch or an error.
- Confidence: confirmed for the query shape
- Suggested fix: filter on the caller's id (`.eq('user_id', uid)`).
- Live step implied: none

### F-WLB-06-008 No test pins the RPC argument mapping of the ops write wrappers or the health client

- Severity: info
- Aspect: tests
- Where: src/lib/opsApi.ts:338-592 (snooze, reopen, delivery pause, area, request, resolve, cancel); src/lib/operationsHealthApi.ts:223-236
- Effective: yes
- Fixed since the pinned commit: no
- What is wrong: the two test files for `opsApi` cover only reads (`branchReference`, the variant reads, `variantClosingEnabled`); every console test mocks `opsApi` whole. No test asserts the `p_*` names or the note trimming sent to the 13 write RPCs, and none calls `operationsHealth.summary()` or `probeAvailability()` directly (`OperationsHealthPanel.test.tsx` spies on them).
- Evidence: `grep -rln "opsApi\b" src --include=*.test.*` lists the console tests and the two lib tests. On the local chain each RPC signature matches the names the client sends, so there is no defect today.
- How to reproduce or confirm: rename `p_minutes` to `p_mins` in `snoozeProduct`; no test fails.
- Impact: an argument rename on either side would reach the console as PGRST202 only in use.
- Confidence: likely (tests not executed)
- Suggested fix: a table-driven test asserting each wrapper's RPC name and argument object.
- Live step implied: none
