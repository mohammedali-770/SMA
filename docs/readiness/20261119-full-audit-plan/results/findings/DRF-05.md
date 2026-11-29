# DRF-05 findings

Package: the four generated references `docs/reference/database.md`, `edge-functions.md`, `environment.md` and `testing.md`. Each was read in full, line 1 to the last. Each was also regenerated with `node scripts/docs-generate.mjs` from a `git archive` of the pinned commit fe53628 in a scratch directory and compared: all four are byte-identical to the tree, and `--check` passes at the pinned commit and at the current tip 50a2241. The content was then checked against the code. Database facts were checked on a clone of `sma_chain_template` (`audit_drf_05_1`, dropped afterwards). That template was built from the current-tip chain, so where it differs from the pinned tree the pinned migration text was used instead.

No critical or high finding. Two medium (F-DRF-05-001, F-DRF-05-003). Every finding below is still present at the current tip.

### F-DRF-05-001 environment.md omits two Edge Function secrets, including the switch that lets test-mode card payments through

- Severity: medium
- Aspect: documents, secrets inventory, payments (CLAUDE.md §6, §9)
- Where: docs/reference/environment.md:45-55; scripts/docs-generate.mjs:567 (the pattern); supabase/functions/\_shared/paymentTestCheckout.ts:21,25; supabase/functions/\_shared/moyasarHttp.ts:47,84,166
- Effective: yes
- What is wrong: the generator finds a server variable only when its name is a string literal at the call site: `/\b(?:Deno\.env\.get|env|keyMap|pick)\(\s*['"]([A-Z0-9_]+)['"]/g`. Two deployed functions read their variable through a named constant, so the name is never a literal after `get(`. `PAYMENT_ALLOW_TEST_CHECKOUT` and `MOYASAR_PROXY_URL` are therefore missing from the list headed "Every environment variable the code reads". The first decides whether a test-mode payment may proceed. `docs/PAYMENTS.md:1162` has a release item "PAYMENT_ALLOW_TEST_CHECKOUT is unset".
- Evidence: `paymentTestCheckout.ts:21` `export const PAYMENT_ALLOW_TEST_CHECKOUT_ENV = 'PAYMENT_ALLOW_TEST_CHECKOUT';` and `:25` `return Deno.env.get(PAYMENT_ALLOW_TEST_CHECKOUT_ENV) === 'true';`. `moyasarHttp.ts:47` `export const MOYASAR_PROXY_ENV = 'MOYASAR_PROXY_URL';` and `:166` `const raw = Deno.env.get(MOYASAR_PROXY_ENV) ?? '';`. Known positive for the generator pattern: `Deno.env.get('SEND_SMS_HOOK_SECRET')` is matched and listed at environment.md:50. `grep -c "PAYMENT_ALLOW\|MOYASAR_PROXY" docs/reference/environment.md` prints 0.
- How to reproduce or confirm: `grep -rn "Deno.env.get(" supabase/functions --include=*.ts | grep -v test`, then look for calls whose argument is not a quoted name; compare with the list at environment.md:45-55.
- Impact: a reviewer or a later agent who uses this file as the index of production secrets and switches will not see the one switch that relaxes the payment test-mode guard, nor the proxy used for Moyasar egress. `docs:check` stays green, so nothing prompts anyone to notice (see F-DRF-05-008).
- Confidence: confirmed
- Suggested fix: resolve constants in the generator (collect `export const X_ENV = '...'` names and match `Deno.env.get(X_ENV)`), or list them by hand in the generator with a test that fails when a `Deno.env.get(` argument is not a literal. Fixed since the pinned commit: no. Current tree: scripts/docs-generate.mjs:567 unchanged, environment.md has neither name, reads now at supabase/functions/\_shared/paymentTestCheckout.ts:53 and moyasarHttp.ts:84,166.
- Live step implied: none

### F-DRF-05-002 database.md lists two functions the chain drops, with "Definitions 2" and a "last defined in" file

- Severity: low
- Aspect: documents, generator accuracy, payments (frozen Tap code)
- Where: docs/reference/database.md:328-329 (`tap_begin_payment_attempt`, `tap_begin_session_attempt`); supabase/migrations/20261004120000_drop_tap_payment_rpcs.sql:92-93; scripts/docs-generate.mjs:343-372
- Effective: yes
- What is wrong: the generator records every `create function` and never reads `drop function`. The page text says "the last definition wins", which a reader takes to mean the function exists.
- Evidence: `20261004120000_drop_tap_payment_rpcs.sql:92` `drop function if exists public.tap_begin_payment_attempt(uuid, text, integer);` and `:93` for `tap_begin_session_attempt`. On the clone, both names are absent from `pg_proc` (the only functions in the doc and not in the database). Known positive: the same comparison finds the 9 functions the database has and the pinned doc lacks, so the method can fail.
- How to reproduce or confirm: `psql -c "select proname from pg_proc where proname like 'tap_begin%'"` on a chain clone returns no rows; the doc rows are at 328-329.
- Impact: low. A reader may think the retired Tap RPCs can still be called. Their existence matters under the §6 freeze.
- Confidence: confirmed
- Suggested fix: subtract names that a later migration drops, or add a "dropped in" column.
- Fixed since the pinned commit: no. Current tree: docs/reference/database.md:340-341 still list both.
- Live step implied: none

### F-DRF-05-003 The "RLS policies" column counts create statements, so it is wrong for 11 tables and gives a false "none declared" for two reachable ones

- Severity: medium
- Aspect: documents, access control inventory (X01 relies on indexes like this)
- Where: docs/reference/database.md:19 (method text), :53-54 (`lazywait_catalog_items`, `lazywait_catalog_pulls`), :86 (`push_devices`); scripts/docs-generate.mjs:365-367; supabase/migrations/20260708150000_lazywait_catalog_mapping.sql:70-75
- Effective: yes
- What is wrong: two defects in one column. (a) The generator counts `create policy <name> on <table>` statements across all files, so a policy that is dropped, replaced or altered is counted every time it was created. (b) A policy created inside `execute format(...)` is invisible, so the table shows **none declared**, which the page says means "not client-reachable or a genuine gap".
- Evidence: (a) `push_devices` shows 4. The pinned migrations drop and recreate `push_devices_admin_select` (`20260714090000_push_notifications.sql:59-60`, `20260810143000_remove_anon_role_helper_rpcs.sql:81-82`) and finally drop it (`20261011120000_drop_push_devices_admin_select.sql:43`). The clone holds one policy, `push_devices_select_own`. (b) `20260708150000_lazywait_catalog_mapping.sql:70-75` runs `execute format('alter table public.%I enable row level security', t)`, `grant select on public.%I to authenticated` and `create policy %I ... using (public.is_staff())`. The clone shows `lazywait_catalog_items_staff_read` and `lazywait_catalog_pulls_staff_read`, both `select` for `authenticated`, while the doc says none declared. Comparison across all 67 tables: 11 differ (`branch_delivery_zones` 3 vs 2, `branch_product_availability` 1 vs 2, `modifier_groups` 1 vs 2, `product_modifier_groups` 1 vs 2, `product_variants` 4 vs 3, `notification_log` 2 vs 1, `order_items` 2 vs 1, `order_item_modifiers` 2 vs 1, plus the three above). The eight tables other than push_devices and the two lazywait tables were not traced one by one to pinned or later migrations, because the clone is a later chain; push_devices and the two lazywait tables were.
- How to reproduce or confirm: on a chain clone, `select polrelid::regclass, count(*) from pg_policy group by 1`, compared with the table at database.md:21-89.
- Impact: an access review that starts from this column would over-count the policies on `push_devices` (customer push tokens) and treat the two POS catalog tables as closed when staff can read them. The numbers are not wrong about intent, but they are wrong as an inventory.
- Confidence: confirmed (for the three tables named); likely for the other eight
- Suggested fix: derive the count from the net effect (create minus drop, with dynamic SQL either run or flagged), or rename the column "create policy statements" and drop the "none declared" advice.
- Fixed since the pinned commit: no. Current tree: docs/reference/database.md:19, :53-54 and :88 are unchanged in meaning.
- Live step implied: none

### F-DRF-05-004 The trigger list contains three names that are not triggers and omits the constraint triggers and the generated updated_at triggers

- Severity: low
- Aspect: documents, generator accuracy, data integrity (order modifier contract)
- Where: docs/reference/database.md:341; scripts/docs-generate.mjs:372; supabase/migrations/20260810132000_order_modifier_contract.sql:154,160; supabase/migrations/20260707120200_catalog.sql:107
- Effective: yes
- What is wrong: the pattern `create\s+trigger\s+([a-z0-9_]+)` (a) captures probe triggers made inside verification blocks (`probe`, `audit_probe`, from `20261006120000_rls_initplan_live_board_order_year.sql:542` and `20261007120000_audit_trail.sql:667,693`), and the first word of a dynamic name `set_%1$s_updated_at` (`20260707120200_catalog.sql:107`), which prints as `set_`. (b) It misses `create constraint trigger`, so `validate_new_order_item_modifiers_on_item` and `..._on_modifier` (`20260810132000_order_modifier_contract.sql:154,160`) are absent, and the five dynamic `set_<table>_updated_at` triggers on the catalog tables.
- Evidence: comparing the 82 listed names with `pg_trigger` on the clone gives three in the doc and not in the database (`audit_probe`, `probe`, `set_`) and, among the 11 in the database but not in the doc, the two constraint triggers and `set_branches_updated_at`, `set_categories_updated_at`, `set_products_updated_at`, `set_modifiers_updated_at`, `set_modifier_groups_updated_at`, `set_branch_product_availability_updated_at` (the remaining names are from later migrations). Known positive: the doc does list `on_auth_user_created`, which the pattern matches.
- How to reproduce or confirm: `select distinct tgname from pg_trigger where not tgisinternal` on a chain clone compared with the sentence at database.md:341.
- Impact: the count "82 trigger names" is not a count of triggers, and the trigger that enforces the order-line modifier contract is not in the index.
- Confidence: confirmed
- Suggested fix: match `create (or replace )?(constraint )?trigger`, strip probe blocks, and say that dynamic names are not listed.
- Fixed since the pinned commit: no. Current tree: docs/reference/database.md:353 and scripts/docs-generate.mjs:372 unchanged; the three bad names are still listed.
- Live step implied: none

### F-DRF-05-005 testing.md presents quarantined SQL suites as coverage and leaves out the shell suite that CI runs

- Severity: low
- Aspect: documents, tests (what is actually gated)
- Where: docs/reference/testing.md:37-135 (SQL list, including lines 78 and 83); .github/sql-ci/known-failing.txt; .github/workflows/change-control.yml:99
- Effective: yes
- What is wrong: the page says it is for finding "whether a behaviour you are about to change already has coverage". Two of the 99 suites, `lazywait_mapping_test.sql` and `lazywait_sync_scheduler_test.sql`, are quarantined as failing (`known-failing.txt`), and run.sh does not fail the build when they fail (`run.sh:166-174` only fails if a quarantined suite starts passing). Neither is marked. The hook test `.claude/hooks/protect-default-branch.test.sh`, run by change-control.yml:99, is not in the inventory.
- Evidence: after removing comments, `known-failing.txt` contains exactly `lazywait_mapping_test.sql` and `lazywait_sync_scheduler_test.sql`; testing.md lines 78 and 83 list them without a note. Known positive: the same filter on the file's comment block prints the explanatory lines, so the filter works.
- How to reproduce or confirm: `grep -v '^\s*#' .github/sql-ci/known-failing.txt`.
- Impact: low. The POS mapping and sync-scheduler paths look covered by SQL suites that do not gate anything (the TypeScript wiring tests and other suites still exist).
- Confidence: confirmed
- Suggested fix: read `known-failing.txt` in the generator and mark those rows; list non-Vitest test scripts.
- Fixed since the pinned commit: no. Current tree: known-failing.txt still lists both; docs/reference/testing.md has no mention of quarantine.
- Live step implied: none

### F-DRF-05-006 edge-functions.md: the Purpose cells are cut-off comment fragments, the page omits verify_jwt, and "caller JWT" is used for functions that check no caller

- Severity: low
- Aspect: documents, generator accuracy, security index
- Where: docs/reference/edge-functions.md:19-42 and 15; scripts/docs-generate.mjs:146-151 (summary), :300-306 (privilege)
- Effective: yes
- What is wrong: (a) `headerSummary` stops at the first line ending in `.` or `:` or at 150 characters, so several Purpose cells are not purposes: `account-delete-request` "... Two actions:", `account-delete-scheduler` "Vault-authenticated scheduler gateway", `operations-alert-dispatch` "the thing that finally tells a human", `email-test-config` and `whatsapp-test-config` "ADMIN-only (verify_jwt=true + is_admin check)", and four cells cut at "…". (b) The page calls the privilege column the place "to read first in a security review" but has no `verify_jwt` column; `supabase/config.toml` sets `verify_jwt = false` for 13 of the 24 functions and the page only repeats it where the comment happens to say so. (c) `payment-return` (`index.ts` imports only `cors.ts` and `returnLink.ts`) and `payment-admin-test-return` check no JWT and have verify_jwt false, yet the column reads "caller JWT".
- Evidence: edge-functions.md:20 and :28 as quoted; `grep -n "^verify_jwt = false" supabase/config.toml` returns 13 lines; `grep -n "import" supabase/functions/payment-return/index.ts` returns two lines (cors, returnLink).
- How to reproduce or confirm: compare the table with `supabase/config.toml` and the two files named.
- Impact: low. It is an index, not a control, but it is described as the starting point for a security review and gives the weakest rows the same appearance as authenticated ones.
- Confidence: confirmed
- Suggested fix: add a verify_jwt column read from config.toml, and print "none (public redirect)" for functions with no client and no secret.
- Fixed since the pinned commit: no. Current tree: docs/reference/edge-functions.md:20 and :28 unchanged.
- Live step implied: none

### F-DRF-05-007 environment.md says it lists every variable the code reads but covers only three source trees

- Severity: low
- Aspect: documents, secrets inventory (CLAUDE.md §9)
- Where: docs/reference/environment.md:11 (claim), :6 (derived from `src/`, `apps/mobile/src/`, `supabase/functions/`); apps/mobile/app.config.js:53; apps/mobile/scripts/export-web.js:16-34; scripts/ (several)
- Effective: yes
- What is wrong: variables read by the build and config code are outside the scanned trees: `SENTRY_AUTH_TOKEN` (named in CLAUDE.md §9 as never to be committed; `app.config.js:53` `if (process.env.SENTRY_AUTH_TOKEN) return config;`), `VERCEL_ENV` and `VERCEL_GIT_COMMIT_SHA` (`export-web.js:32-34`). The intro still says "Every environment variable the code reads". Also, `src/` matches only `import.meta.env.VITE_*`, so a `VITE_` name read by another route would be missed.
- Evidence: the `grep -rhoE "process\.env\.[A-Z0-9_]+" scripts apps/mobile/app.config.js` counts show `SENTRY_AUTH_TOKEN` x5, `VERCEL_GIT_COMMIT_SHA` x3, `VERCEL_ENV` x2, none of them in environment.md.
- How to reproduce or confirm: same grep; compare to the file.
- Impact: low. The omission is partly explained by the "Derived from" banner line.
- Confidence: confirmed
- Suggested fix: change the sentence to "inside src/, apps/mobile/src/ and supabase/functions/", or scan the config and scripts too.
- Fixed since the pinned commit: no. Current tree: docs/reference/environment.md:11 unchanged.
- Live step implied: none

### F-DRF-05-008 `docs:check` proves the files equal the generator output, not that the output is true, so F-DRF-05-001 to 006 pass CI

- Severity: info
- Aspect: tests, documents ("a check that cannot fail", PLAN.md §3.2)
- Where: scripts/docs-generate.mjs:720-735 (`--check`), `.github/workflows/docs.yml:71`, docs/reference/database.md:4, edge-functions.md:4, environment.md:4, testing.md:4 ("CI fails if this file drifts from its source")
- Effective: yes
- What is wrong: `--check` regenerates and compares. Every inaccuracy above is produced by the generator itself, so none can ever trip the check. The banner's reassurance is true only for drift, not for completeness or correctness.
- Evidence: at the pinned commit `node scripts/docs-generate.mjs --check` prints "Generated documentation is up to date." with exit 0, while F-DRF-05-001 to 006 all hold.
- How to reproduce or confirm: run the command in a `git archive` of the pinned commit.
- Impact: none on its own; it explains why the defects have survived.
- Confidence: confirmed
- Suggested fix: add generator tests with fixtures that contain the cases above (constant-named env read, dropped function, dynamic policy, constraint trigger).
- Fixed since the pinned commit: no. Current tree: `--check` passes at 50a2241 with the same defects.
- Live step implied: none
