# X01 Access control

- Check: X01 (PLAN.md §6) and PLAN.md §7.1 step 7 (effective schema against
  `docs/reference/database.md`).
- Pinned commit: `fe53628`. Working copy at `6def6af`, which differs from
  `fe53628` only inside the plan directory (`git diff --stat fe53628 HEAD -- .
  ':!docs/readiness/20261119-full-audit-plan'` prints nothing).
- Date: 2026-11-19. Everything executed ran on disposable clones of
  `sma_chain_template` (`x01t_1`, `x01t_2`, `x01fn_1`, `x01e_1` by the part
  auditors, `x01c_1` for this consolidation), each dropped at the end. Nothing
  live was read or written; no request left the machine (the harness
  `net.http_post` only inserts into a local table).
- Migration versions are written `YYYYMMDD_hhmmss_name.sql`, with an underscore
  inside the timestamp, because results may not contain a run of nine or more
  digits (PLAN.md §2.2). The files on disk have no underscore there.

## How this file was made

X01 was run in three parts by separate auditors: "tables"
(`results/cross/parts/X01-tables.md`), "functions"
(`results/cross/parts/X01-functions.md`) and "edges"
(`results/cross/parts/X01-edges.md`). **All three returned; no part is
missing.** This file merges their method and their complete enumerations, keeps
every row, and renumbers their ten draft findings, plus one found during
consolidation, as F-X01-001 to F-X01-011. Sections taken from a part keep that
part's wording, so "this part" or "above" inside such a section refers to the
part named in its heading. Draft identifiers inside those sections have been
replaced by the final ones (mapping in "Draft findings, mapped").

What only the cross-cutting view added:

- **F-X01-002**: the column grant that lets a customer edit their own name and
  email, the admin role and comp search, and the two console panels are each
  correct alone; together they let a customer make their profile
  indistinguishable from a staff candidate at the moment an administrator
  promotes one.
- **F-X01-001** joins the table matrix (what an admin may write directly) with
  the trigger enumeration (what is audited): twelve admin-writable tables carry
  no audit trigger.
- **F-X01-006** joins the five outbound drivers side by side: four check their
  on/off switch and the POS one does not.
- The customer client surface (mobile and web) was checked against the grants
  (section "Customer clients"), which no part covered.

Corrections made while consolidating (each re-checked, section "Consolidation
re-checks"): five `bootstrap.sql` line citations in part "tables" pointed at
the wrong lines and are corrected in place; part "functions" said its matrix
has 14 rows outside `public`, it has 13; draft D-tables-6 is downgraded from low
to info because its fix and severity belong to F-SCR-02-008.

## Method: part "tables"

1. Clones. `createdb -h /var/run/postgresql -T sma_chain_template x01t_1`
   (catalog reads and boundary attempts) and `x01t_2` (an untouched clone, for
   the schema dump). Both were dropped at the end.
2. Production-faithful helpers on `x01t_1`. The template is the chain **plus**
   `.github/sql-ci/harness.sql`, which replaces `auth.uid()` (adds a
   `test.auth_uid` override), `public.current_app_role()` (adds `test.is_admin` /
   `test.is_staff` overrides) and `public.jwt_has_aal2()` (`select true;`,
   harness.sql:61-67). A boundary test on the raw template therefore cannot see
   the AAL2 gate (F-SQH-01-006). On `x01t_1` the three bodies were put back as
   the migrations define them: `auth.uid()` as in bootstrap.sql (claim only),
   `current_app_role()` as `20260707_120100_profiles.sql:27-32`
   (`select role from public.profiles where id = auth.uid()`), and
   `jwt_has_aal2()` as `20260810_142000_staff_mfa_aal2.sql:23-30`
   (`aal_claim_satisfies_staff_mfa(auth.jwt() ->> 'aal')`). `CREATE OR REPLACE`
   keeps each function's ACL, so grants are unchanged.
3. Catalog reads. Table privileges by `has_table_privilege(role, oid, priv)` for
   all seven privileges (includes PUBLIC grants); column-only grants from
   `information_schema.column_privileges` minus `role_table_grants`; RLS from
   `pg_class.relrowsecurity` / `relforcerowsecurity`; policies from
   `pg_policies`; sequences by `has_sequence_privilege`; default privileges from
   `pg_default_acl`.
4. Impersonation. Each attempt ran in its own transaction, rolled back:
   `select set_config('request.jwt.claims', '{"sub":"<uuid>","role":"authenticated","aal":"aal1|aal2"}', true); set local role authenticated;`
   (`{"role":"anon"}` and `set local role anon` for anon). This is the claim
   shape the bootstrap `auth.jwt()` / `auth.uid()` read (bootstrap.sql:179-200).
5. Fixture (superuser, `x01t_1` only): six `auth.users` rows, whose profiles the
   `on_auth_user_created` trigger made, then roles set to customer A, customer
   B, admin, accountant, branch_staff (assigned to branch 1) and call_center; one
   address, order, order item, loyalty row, push device, checkout session and
   payment record per customer; an account-deletion request for customer B;
   one WhatsApp log row and one notification row; two delivery areas, two
   reference entries and three ops change events across the two seed branches;
   one object in each storage bucket. Invented phone values of the `+1000…`
   shape were used and are not reproduced here.
6. Outcomes are read back as values (row counts or the error text), never as
   notices. Every attempt's output is quoted in "Boundary attempts".

## Method: part "functions"

1. **Clone, then undo the harness.** `createdb -T sma_chain_template x01fn_1`.
   The template is NOT the effective schema for the identity helpers:
   `.github/sql-ci/harness.sql` is applied after the chain and replaces
   `auth.uid()` (`:14`, reads `test.auth_uid` first), `public.current_app_role()`
   (`:31`, honours `test.is_admin` / `test.is_staff`) and
   `public.jwt_has_aal2()` (`:61`, returns `true`). On the template, every
   admin is AAL2 regardless of the JWT. Before measuring anything, the clone
   got back the migration definitions: `current_app_role()` from
   `20260707_120100_profiles.sql:27-32`, `jwt_has_aal2()` from
   `20260810_142000_staff_mfa_aal2.sql:23-30`, and `auth.uid()` from
   `.github/sql-ci/bootstrap.sql:189-200`. `create or replace` keeps the ACL;
   afterwards `has_function_privilege` still reports `current_app_role` and
   `jwt_has_aal2` not executable by `anon` or `authenticated` (as the chain
   left them). Other X01 parts measuring on the template should do the same;
   this is the effect F-SQH-01-006 describes for the suites.
2. **Enumerate** from `pg_proc` for schemas `public`, `auth`, `storage`,
   `vault`, `cron`, `net`: identity arguments, return type, `prosecdef`,
   `proconfig` `search_path`, PUBLIC grant from `aclexplode`, and
   `has_function_privilege` for `anon`, `authenticated`, `service_role`.
   `extensions` (812 functions, PostGIS and friends) is third-party and out of
   this part; `select count(*) … where prosecdef` there returned **0**.
3. **Gate markers** by regex over `prosrc`: `is_admin(`, `is_staff(`,
   `is_branch_operator(`, `is_call_center(`, `is_ops_operator(`,
   `jwt_has_aal2|aal_claim`, `auth.uid()`, plus reach markers `net.http_`,
   `vault.`, `secret_config`. Markers say what a body mentions, not where; the
   gate placement for every client-callable writer was read by hand (below).
4. **Sweep: call every one of the 240 `public` functions** with all-NULL
   typed arguments as eight personas, each in one transaction that is rolled
   back, each call wrapped in a helper `x01.try(sql)` (invoker, created only
   in the clone) that returns `OK:<value>` or `<SQLSTATE>:<message>` as a
   value. Personas, all with real `profiles` rows and JWT claims through
   `request.jwt.claims` (the shape the restored `auth.uid()` reads): `anon`;
   customer A (`customer`, aal1); branch operator of branch 1
   (`branch_staff` + `staff_branch_assignments`, aal1); call centre (aal1);
   accountant (aal2); admin at aal1; admin at aal2; `service_role`.
5. **Targeted cross-boundary probes** with real ids: a second customer's
   order, address and push token; a delivery request and a secret
   branch-reference entry on branch 2 (created through
   `admin_upsert_branch_reference` as admin aal2, value a dummy string).
6. **Gate-before-effect check**: for each client-callable DEFINER function,
   the first `insert into` / `update public.` / `delete from` / `for update`
   position against the first gate call position, comments stripped; every hit
   read by hand.
7. **Dynamic SQL**: `prosrc ~* '\mexecute\s'` over all `public` functions.
8. **Unqualified relation names** (the `pg_temp` shadowing question raised
   by F-DBM-33-006): regex `\m(?:from|join|update|into)\s+([a-z_]+)\M(?!\.)`
   restricted to names of `public` tables and views. The regex matched the
   known positive `select 1 from profiles p` and then found **0** hits across
   all 240 bodies.
9. **Triggers and cron**: `pg_trigger` (non-internal) joined to `pg_proc`;
   `cron.job`; for each cron target, tables written and callees.
10. Compared the function names with `docs/reference/database.md` §Functions.

## Method: part "edges"

1. Edge Functions. `ls supabase/functions` gives 24 function directories plus
   `_shared`; `supabase/config.toml` has exactly 24 `[functions.*]` blocks,
   one per directory (11 `verify_jwt = true`, 13 `false`). For each function
   the entry point was searched for every authentication construct
   (`Authorization`, `getUser`, `is_admin`, `isServiceCall`, `x-*-secret`,
   `x-*-signature`, `timingSafeEqual`, `verifyWebhook*`, `hmac`), the lines
   were read, and the result was checked against the Phase 1 rows in
   `results/notes/edge-function-matrix/*.md` (EFA-01..04, EFL-01..05,
   EFN-01..03, EFP-01..08, CIW-01). Outbound calls were enumerated with
   `grep -rnE "fetch\(" supabase/functions` (non-test files) and
   `grep -rn "functions/v1"`.
2. Console. All non-test `src/**/*.ts(x)` files were scanned for
   `.rpc('<name>'` (67 distinct RPCs), `.from('<table>')` followed by
   `insert/update/upsert/delete` (a script that reads up to the next `;` or
   `.from(`), the generic `wrapInsert/wrapUpdate/wrapDelete` helpers
   (`src/lib/api.ts:1134-1142`), `storage.from(` and `functions.invoke(`.
   Server gates were read from the clone's catalog (`pg_proc.prosrc` for the
   predicates each RPC calls; `pg_policies` for every table the console
   writes). The UI audience was read from `src/lib/roles.ts:32-47`,
   `src/App.tsx:116-175` (`StaffMfaGate` around the admin console),
   `src/components/ops/OpsConsole.tsx:20-37` and the `isAccountant` /
   `isAdmin` gates in the panels.
3. Outside the database. `grep -n "net\.http_" results/dynamic/effective-schema.sql`
   (five call sites, all inside five functions); the same regex extended with
   `supabase_functions|dblink|http_get|lo_export` found nothing else, and its
   `net\.http_` branch is the known positive. Extensions created by the
   chain: `pg_cron`, `pg_net`, `pgcrypto`, `postgis` only
   (`grep -hoiE "create extension[^;]*" supabase/migrations/*.sql`). Cron
   jobs were read from `cron.job` on the clone (12). Triggers and functions
   that feed the drivers' queues were found with a catalog search for bodies
   that `insert into` an outbox table.
4. Boundary attempts on the clone (probes P1-P5 below). The harness
   overrides were replaced by the migration definitions first, as part
   "tables" did: `auth.uid()` (claim only), `public.current_app_role()`
   (`select role from public.profiles where id = auth.uid()`) and
   `public.jwt_has_aal2()` (`aal_claim_satisfies_staff_mfa(auth.jwt() ->> 'aal')`).
   Fixture: five `auth.users` rows (customer, branch staff assigned to one
   seed branch, call centre, admin, accountant). Impersonation by
   `set_config('request.jwt.claims', '{"sub":…,"role":"authenticated","aal":"aal1|aal2"}', true); set local role authenticated`.
   Vault and `secret_config` were seeded with sentinel strings; outputs below
   show only whether a sentinel appeared, never a value.

## Method: consolidation

1. Read PLAN.md lines 1-280, §6 and §7.1, and the three parts in full.
2. Grepped every Phase 1 record (`results/findings/*.md`,
   `results/notes/*/*.md`) and the sibling cross audits (`X02`, `X03`, `X04`,
   `X07`) for each draft's object names and defect, to dedupe. Each negative
   search was paired with a known positive (stated beside it in the findings).
3. Created `x01c_1` from the template and put back the production bodies of
   `auth.uid()` (`.github/sql-ci/bootstrap.sql:189-200`, claim only),
   `public.current_app_role()` (`20260707_120100_profiles.sql:27-32`) and
   `public.jwt_has_aal2()` (`20260810_142000_staff_mfa_aal2.sql:23-30`).
   Afterwards `has_function_privilege` still reported `current_app_role` and
   `jwt_has_aal2` not executable by `anon` or `authenticated`
   (`current_app_role|f|f`, `jwt_has_aal2|f|f`), as the chain leaves them.
4. Fixture: `auth.users` rows for an admin, customer A, customer B and a staff
   candidate, whose profiles the `on_auth_user_created` trigger made; the admin
   role set by superuser; a `queued` account-deletion request for customer B.
   Invented `example.test` addresses only.
5. Re-ran the decisive evidence of every draft whose finding rests on an
   execution (F-X01-001, 003, 004, 006, 007) and re-read the cited lines of the
   others from `git show fe53628:<path>` (the working copy is not the pinned
   tree, see "Working-copy incident").
6. New cross-cutting checks: the role and comp search against the customer's
   column grant (F-X01-002); the customer clients' RPCs and direct writes
   against the grants.
7. Ran `verify-coverage.mjs`; see "Coverage verifier".

## Harness and fidelity limits (stated, not findings)

From part "tables":

- `auth`, `storage`, `vault`, `cron` and `net` hold the bootstrap.sql stubs,
  not Supabase's objects. The harness grants `authenticated` SELECT, INSERT,
  UPDATE and DELETE on `auth.users` (bootstrap.sql:229) and gives `anon` nothing
  on `storage.objects` (bootstrap.sql:395-397); on Supabase the reverse shapes
  are the norm. A search for any `public` function body that reads `auth.users`
  found exactly two, both `SECURITY DEFINER` (`admin_set_comp_member`,
  `anonymize_account_data`), so the `auth.users` grant hides no invoker-rights
  defect in `public`. The Supabase-side grants and RLS on `storage.buckets` /
  `storage.objects` are **unknown** from here; they need the §7.2 read.
- `pg_default_acl` on the clone (from root, schema public): tables
  `arwdDxt` to anon, authenticated, service_role; functions `X`; sequences
  `rwU`. This models Production as bootstrap.sql:117-122 records it.
- Which schemas PostgREST exposes is dashboard state for the hosted project.
  `supabase/config.toml` has no `[api]` section, so the CLI default (`public`,
  `graphql_public`) applies locally; the hosted value is **unknown**.

From part "edges":

- `net`, `vault` and `cron` are bootstrap stubs. `net.http_post` writes a row
  to `net.http_request_queue` and sends nothing, which is what lets the probes
  record what request **would** be made. The real extension's grants, worker
  and `net._http_response` are not modelled (F-SQH-01-001; X07 L7).
- Edge Functions were not executed (no Deno runtime invocation of the
  handlers here). Their caller checks are confirmed by reading the pinned
  source; where Phase 1 executed a handler under Vitest fakes, that is cited.
- Which Edge Function versions are deployed, and whether the hosted gateway
  honours `config.toml`'s `verify_jwt`, is dashboard state: **unknown** from
  here (§7.2).

## Working-copy incident

Part "functions" recorded:

At 21:50:40-21:50:50 UTC a shell variable holding this file's path was empty
in one command, so `npx prettier --write ""` ran from the working-copy root and
reformatted **471 tracked files** outside `results/` (whitespace and
line-wrapping only; `git diff --ignore-all-space --stat` still shows 464 files
because Prettier also re-wraps lines). No product file content was otherwise
changed, nothing was staged, committed or pushed, and no file under `results/`
was touched (`*.md` is in `.prettierignore`; `git status` lists none there).
Every one of the 471 has an mtime inside that ten-second window, so none
carries anyone else's work.

**Restoring them was refused by this session's permission classifier**, so the
working copy is dirty and `verify-coverage.mjs` will report `STALE LEDGER`
until someone restores them. The list is in
`/tmp/claude-0/-home-user-SMA/48832ff8-63af-53d9-ba9e-919f6c86d312/scratchpad/x01fn/clobbered.lst`
(NUL-separated, from `git diff --name-only -z`). Restore with, from the working
copy root: `xargs -0 git restore --worktree -- < <that file>`, then confirm
`git status --porcelain` lists only untracked files under `results/`. None of
the measurements in this part depend on those files: they were taken from the
database clone, and every quoted source line was read before 21:50.

Part "edges" observed the same change from outside:

Between 21:50:41 and 21:50:50 UTC, while this part was running, 471 tracked
files in the working copy changed on disk (`git status --short | wc -l`
gives 472 including one untracked results file; `git diff --stat` reports
471 files, 22,957 insertions and 9,728 deletions). The diff is Prettier-style
reformatting (for example `.vscode/settings.json` collapses an array onto one
line), and it covers `src/`, `supabase/functions/`, `supabase/migrations/` and
`.github/workflows/`. This part made none of those changes: its only writes
were to the scratchpad, the clone `x01e_1` and this file. Nothing was reverted
here. Every citation above was therefore taken from `fe53628` itself (`git
show` or `git archive`), and `verify-coverage.mjs` will report `STALE LEDGER`
until the working copy is restored to the pinned tree.

At consolidation (22:12 UTC) the working copy is **still dirty**:
`git status --porcelain | grep -v '^??' | wc -l` prints `471`. This
consolidation did not restore the files: the hard rules for this step forbid
changing anything outside `results/`, and the restore was already refused once
by the permission classifier. Every source line cited in this file was read
from `fe53628` through `git show`, not from the working copy. The owner, or a
session allowed to do so, must run the restore the functions part gives before
any further package is audited from the working copy.

## Tables: enumeration summary

- `public`: 67 base tables and 1 view (`lazywait_sync_cron_health`), no
  materialized views, no foreign or partitioned tables. **RLS is enabled on all
  67 tables and forced on none** (`relforcerowsecurity` false everywhere), so the
  table owner, and every `SECURITY DEFINER` function it owns, bypasses RLS by
  design. The view has no `security_invoker` option; only `service_role` holds
  privileges on it.
- Non-`public` relations the app relies on: `auth.users`, `storage.buckets`,
  `storage.objects`, `vault.secrets`, `vault.decrypted_secrets`, `cron.job`,
  `cron.job_run_details`, `net.http_request_queue` (all harness stubs; see
  above).
- 94 policies (86 on `public`, 8 on `storage.objects`), all PERMISSIVE, none
  TO PUBLIC. No anon-applicable policy calls a function (anon policy quals are
  `true`, `is_active`, or the date windows on `campaigns` and
  `homepage_banners`), so the F-DBM-17-007 shape (an anon policy calling a
  function anon cannot execute) is absent today. Every helper an
  authenticated policy calls is executable by `authenticated`: `is_staff`,
  `is_admin`, `is_call_center`, `is_branch_operator`, `caller_can_read_order`,
  `auth.uid`, `storage.allow_any_operation` (checked with
  `has_function_privilege`). `current_app_role`, `jwt_has_aal2` and
  `has_active_account_deletion` are executable by neither client role.
- 17 `public` tables have RLS on and **zero** policies, and on every one of them
  anon and authenticated hold no privilege at all (closed to clients):
  `admin_push_outbox`, `admin_push_subscriptions`, `branch_availability_runs`,
  `integration_settings`, `lazywait_sync_requests`, the six `operations_*`
  tables (including `operations_digest_runs`), the four `order_integrity_*` tables, `otp_challenges`,
  `otp_send_reservations`. `integration_settings.secret_config` is therefore
  unreachable by a client role directly (attempt 31 below).
- No client role holds TRUNCATE, REFERENCES or TRIGGER on any `public` table.
- Column-only grants exist on three tables (next section). `orders` has **no**
  table-level grant to `authenticated`; 27 of its columns are granted.
- All 17 `public` sequences grant `USAGE, SELECT, UPDATE` to anon and
  authenticated (F-X01-003).
- Staff roles the schema defines: `user_role` enum
  `{customer,admin,accountant,branch_staff,call_center}`. Predicates:
  `is_admin()` = admin and AAL2; `is_staff()` = admin or accountant, and AAL2;
  `is_call_center()` = call_center, **no AAL2**; `is_branch_operator(b)` =
  branch_staff assigned to `b`, **no AAL2**; `is_ops_operator(b)` = any of the
  three. Branch staff and call centre therefore read their tables at AAL1 (see
  F-DBM-13-004, F-DBM-14-008).
- Realtime publication `supabase_realtime` holds `public.order_change_events`
  (SELECT `is_staff()`) and `public.ops_change_events` (SELECT ops-scoped). Both
  are RLS-filtered.
- Storage buckets: `banner-images` and `product-images`, both `public = true`,
  5 MiB limit, `image/jpeg, image/png, image/webp`. Public buckets serve reads by
  URL without a SELECT policy; neither bucket has a general SELECT policy, so no
  client can list objects.

## Tables: table and view matrix

Privilege letters, in order: S select, I insert, U update, D delete, T truncate, R references, G trigger; `-` = not held (from `has_table_privilege`, which includes PUBLIC grants). Column-only grants (which is why `orders` and `comp_members` show `-------` for authenticated) are in "Column-only grants" below. Kind: r table, v view.

| Relation | Kind | RLS | anon | authenticated | service_role | Policies |
| --- | --- | --- | --- | --- | --- | --- |
| `auth.users` | r | off | `-------` | `SIUD---` | `SIUD---` | none |
| `cron.job` | r | off | `-------` | `-------` | `S------` | none |
| `cron.job_run_details` | r | off | `-------` | `-------` | `S------` | none |
| `net.http_request_queue` | r | off | `-------` | `-------` | `-------` | none |
| `public.account_deletion_requests` | r | on | `-------` | `S------` | `SIUDTRG` | `account_deletion_requests_select_own`, `account_deletion_requests_staff_read` |
| `public.account_deletion_resolution_audit` | r | on | `-------` | `S------` | `SIUDTRG` | `account_deletion_resolution_audit_admin_read` |
| `public.addresses` | r | on | `-------` | `SIUD---` | `SIUDTRG` | `addresses_own_all`, `addresses_staff_read` |
| `public.admin_action_audit` | r | on | `-------` | `S------` | `SIUDTRG` | `admin_action_audit_admin_read` |
| `public.admin_push_outbox` | r | on | `-------` | `-------` | `SIUDTRG` | none |
| `public.admin_push_subscriptions` | r | on | `-------` | `-------` | `SIUDTRG` | none |
| `public.app_settings` | r | on | `S------` | `S-U----` | `SIUDTRG` | `app_settings_admin_update`, `app_settings_select_public` |
| `public.branch_availability_events` | r | on | `-------` | `S------` | `SIUDTRG` | `bae_select_ops` |
| `public.branch_availability_runs` | r | on | `-------` | `-------` | `SIUDTRG` | none |
| `public.branch_delivery_areas` | r | on | `-------` | `S------` | `SIUDTRG` | `bda_select_ops` |
| `public.branch_delivery_events` | r | on | `-------` | `S------` | `SIUDTRG` | `bde_select_ops` |
| `public.branch_delivery_requests` | r | on | `-------` | `S------` | `SIUDTRG` | `bdr_select_ops` |
| `public.branch_delivery_zones` | r | on | `S------` | `S------` | `SIUDTRG` | `bdz_select_active_public`, `bdz_select_inactive_staff` |
| `public.branch_modifier_availability` | r | on | `S------` | `SIUD---` | `SIUDTRG` | `bma_admin_write`, `bma_select_public` |
| `public.branch_product_availability` | r | on | `S------` | `SIUD---` | `SIUDTRG` | `bpa_select_public`, `branch_product_availability_admin_write` |
| `public.branch_reference_entries` | r | on | `-------` | `S------` | `SIUDTRG` | `bre_select_ops` |
| `public.branch_reference_reveals` | r | on | `-------` | `S------` | `SIUDTRG` | `brr_select_admin` |
| `public.branch_variant_availability` | r | on | `S------` | `SIUD---` | `SIUDTRG` | `bva_admin_write`, `bva_select_public` |
| `public.branch_working_hours` | r | on | `S------` | `S------` | `SIUDTRG` | `bwh_select_public` |
| `public.branches` | r | on | `S------` | `SIUD---` | `SIUDTRG` | `branches_admin_write`, `branches_select_active_public`, `branches_select_inactive_staff` |
| `public.campaign_redemptions` | r | on | `-------` | `S------` | `SIUDTRG` | `campaign_redemptions_select_own_or_staff` |
| `public.campaigns` | r | on | `S------` | `SIUD---` | `SIUDTRG` | `campaigns_admin_delete`, `campaigns_admin_insert`, `campaigns_admin_update`, `campaigns_select_public`, `campaigns_select_staff` |
| `public.categories` | r | on | `S------` | `SIUD---` | `SIUDTRG` | `categories_admin_write`, `categories_select_active_public`, `categories_select_inactive_staff` |
| `public.checkout_sessions` | r | on | `-------` | `S------` | `SIUDTRG` | `checkout_sessions_select_own` |
| `public.comp_member_audit` | r | on | `-------` | `S------` | `SIUDTRG` | `comp_member_audit_admin_read` |
| `public.comp_members` | r | on | `-------` | `-------` | `SIUDTRG` | `comp_members_read_own` |
| `public.coupons` | r | on | `-------` | `SIUD---` | `SIUDTRG` | `coupons_admin_all` |
| `public.homepage_banners` | r | on | `S------` | `SIUD---` | `SIUDTRG` | `homepage_banners_admin_delete`, `homepage_banners_admin_insert`, `homepage_banners_admin_update`, `homepage_banners_select_public`, `homepage_banners_select_staff` |
| `public.integration_settings` | r | on | `-------` | `-------` | `SIUDTRG` | none |
| `public.integration_sync_logs` | r | on | `-------` | `S------` | `SIUDTRG` | `integration_sync_logs_staff_read` |
| `public.lazywait_catalog_items` | r | on | `-------` | `S------` | `SIUDTRG` | `lazywait_catalog_items_staff_read` |
| `public.lazywait_catalog_pulls` | r | on | `-------` | `S------` | `SIUDTRG` | `lazywait_catalog_pulls_staff_read` |
| `public.lazywait_sync_cron_health` | v | off | `-------` | `-------` | `SIUDTRG` | none |
| `public.lazywait_sync_requests` | r | on | `-------` | `-------` | `SIUDTRG` | none |
| `public.legal_documents` | r | on | `S------` | `SIUD---` | `SIUDTRG` | `legal_documents_admin_delete`, `legal_documents_admin_insert`, `legal_documents_admin_update`, `legal_documents_select_public`, `legal_documents_select_staff` |
| `public.loyalty_multipliers` | r | on | `-------` | `SIUD---` | `SIUDTRG` | `loyalty_multipliers_admin_delete`, `loyalty_multipliers_admin_insert`, `loyalty_multipliers_admin_update`, `loyalty_multipliers_select_staff` |
| `public.loyalty_transactions` | r | on | `-------` | `S------` | `SIUDTRG` | `loyalty_tx_select_own_or_staff` |
| `public.modifier_groups` | r | on | `S------` | `SIUD---` | `SIUDTRG` | `modifier_groups_admin_write`, `modifier_groups_select_public` |
| `public.modifiers` | r | on | `S------` | `SIUD---` | `SIUDTRG` | `modifiers_admin_write`, `modifiers_select_active_public`, `modifiers_select_inactive_staff` |
| `public.notification_log` | r | on | `S------` | `SIUD---` | `SIUDTRG` | `notification_log_admin_select` |
| `public.operations_alert_events` | r | on | `-------` | `-------` | `SIUDTRG` | none |
| `public.operations_alert_outbox` | r | on | `-------` | `-------` | `SIUDTRG` | none |
| `public.operations_alert_runs` | r | on | `-------` | `-------` | `SIUDTRG` | none |
| `public.operations_alert_settings` | r | on | `-------` | `-------` | `SIUDTRG` | none |
| `public.operations_alert_state` | r | on | `-------` | `-------` | `SIUDTRG` | none |
| `public.operations_digest_runs` | r | on | `-------` | `-------` | `SIUDTRG` | none |
| `public.ops_change_events` | r | on | `-------` | `S------` | `SIUDTRG` | `oce_select_ops` |
| `public.order_change_events` | r | on | `-------` | `S------` | `SIUDTRG` | `order_change_events_staff_read` |
| `public.order_integrity_alert_outbox` | r | on | `-------` | `-------` | `SIUDTRG` | none |
| `public.order_integrity_config` | r | on | `-------` | `-------` | `SIUDTRG` | none |
| `public.order_integrity_incidents` | r | on | `-------` | `-------` | `SIUDTRG` | none |
| `public.order_integrity_runs` | r | on | `-------` | `-------` | `SIUDTRG` | none |
| `public.order_item_modifiers` | r | on | `-------` | `S------` | `SIUDTRG` | `order_item_modifiers_select` |
| `public.order_items` | r | on | `-------` | `S------` | `SIUDTRG` | `order_items_select` |
| `public.order_refunds` | r | on | `-------` | `S------` | `SIUDTRG` | `order_refunds_staff_read` |
| `public.order_status_audit` | r | on | `-------` | `S------` | `SIUDTRG` | `order_status_audit_staff_read` |
| `public.orders` | r | on | `-------` | `-------` | `SIUDTRG` | `orders_admin_update`, `orders_select_own_or_staff` |
| `public.otp_challenges` | r | on | `-------` | `-------` | `SIUDTRG` | none |
| `public.otp_send_reservations` | r | on | `-------` | `-------` | `SIUDTRG` | none |
| `public.payment_records` | r | on | `-------` | `S------` | `SIUDTRG` | `payment_records_staff_read` |
| `public.product_modifier_groups` | r | on | `S------` | `SIUD---` | `SIUDTRG` | `pmg_select_public`, `product_modifier_groups_admin_write` |
| `public.product_variants` | r | on | `S------` | `SIUD---` | `SIUDTRG` | `product_variants_admin_write`, `product_variants_select_active_public`, `product_variants_select_inactive_staff` |
| `public.products` | r | on | `S------` | `SIUD---` | `SIUDTRG` | `products_admin_write`, `products_select_active_public`, `products_select_inactive_staff` |
| `public.profiles` | r | on | `-------` | `S------` | `SIUDTRG` | `profiles_select_own_or_staff`, `profiles_update_own_or_admin` |
| `public.push_devices` | r | on | `S------` | `SIUD---` | `SIUDTRG` | `push_devices_select_own` |
| `public.role_change_audit` | r | on | `-------` | `S------` | `SIUDTRG` | `role_change_audit_admin_read` |
| `public.staff_branch_assignments` | r | on | `-------` | `S------` | `SIUDTRG` | `sba_select_own_or_admin` |
| `public.whatsapp_message_logs` | r | on | `-------` | `S------` | `SIUDTRG` | `whatsapp_message_logs_staff_read` |
| `storage.buckets` | r | off | `S------` | `S------` | `S------` | none |
| `storage.objects` | r | on | `-------` | `SIUD---` | `SIUD---` | `banner_images_admin_delete`, `banner_images_admin_delete_select`, `banner_images_admin_insert`, `banner_images_admin_update`, `product_images_admin_delete`, `product_images_admin_delete_select`, `product_images_admin_insert`, `product_images_admin_update` |
| `vault.decrypted_secrets` | v | off | `-------` | `-------` | `-------` | none |
| `vault.secrets` | r | off | `-------` | `-------` | `-------` | none |

## Tables: every policy

All 94 policies are PERMISSIVE; none is RESTRICTIVE. None targets PUBLIC.

| Relation | Policy | Command | Roles | USING | WITH CHECK |
| --- | --- | --- | --- | --- | --- |
| `public.account_deletion_requests` | `account_deletion_requests_select_own` | SELECT | authenticated | `(user_id = ( SELECT auth.uid() AS uid))` | — |
| `public.account_deletion_requests` | `account_deletion_requests_staff_read` | SELECT | authenticated | `is_staff()` | — |
| `public.account_deletion_resolution_audit` | `account_deletion_resolution_audit_admin_read` | SELECT | authenticated | `is_admin()` | — |
| `public.addresses` | `addresses_own_all` | ALL | authenticated | `(customer_id = ( SELECT auth.uid() AS uid))` | `(customer_id = ( SELECT auth.uid() AS uid))` |
| `public.addresses` | `addresses_staff_read` | SELECT | authenticated | `is_staff()` | — |
| `public.admin_action_audit` | `admin_action_audit_admin_read` | SELECT | authenticated | `( SELECT is_admin() AS is_admin)` | — |
| `public.app_settings` | `app_settings_admin_update` | UPDATE | authenticated | `is_admin()` | `is_admin()` |
| `public.app_settings` | `app_settings_select_public` | SELECT | anon,authenticated | `true` | — |
| `public.branch_availability_events` | `bae_select_ops` | SELECT | authenticated | `(is_staff() OR is_call_center() OR is_branch_operator(branch_id))` | — |
| `public.branch_delivery_areas` | `bda_select_ops` | SELECT | authenticated | `(is_staff() OR is_call_center() OR is_branch_operator(branch_id))` | — |
| `public.branch_delivery_events` | `bde_select_ops` | SELECT | authenticated | `(is_staff() OR is_call_center() OR is_branch_operator(branch_id))` | — |
| `public.branch_delivery_requests` | `bdr_select_ops` | SELECT | authenticated | `(is_staff() OR is_call_center() OR is_branch_operator(branch_id))` | — |
| `public.branch_delivery_zones` | `bdz_select_active_public` | SELECT | anon,authenticated | `is_active` | — |
| `public.branch_delivery_zones` | `bdz_select_inactive_staff` | SELECT | authenticated | `((NOT is_active) AND is_staff())` | — |
| `public.branch_modifier_availability` | `bma_admin_write` | ALL | authenticated | `is_admin()` | `is_admin()` |
| `public.branch_modifier_availability` | `bma_select_public` | SELECT | anon,authenticated | `true` | — |
| `public.branch_product_availability` | `bpa_select_public` | SELECT | anon,authenticated | `true` | — |
| `public.branch_product_availability` | `branch_product_availability_admin_write` | ALL | authenticated | `is_admin()` | `is_admin()` |
| `public.branch_reference_entries` | `bre_select_ops` | SELECT | authenticated | `(is_staff() OR is_call_center() OR is_branch_operator(branch_id))` | — |
| `public.branch_reference_reveals` | `brr_select_admin` | SELECT | authenticated | `is_admin()` | — |
| `public.branch_variant_availability` | `bva_admin_write` | ALL | authenticated | `is_admin()` | `is_admin()` |
| `public.branch_variant_availability` | `bva_select_public` | SELECT | anon,authenticated | `true` | — |
| `public.branch_working_hours` | `bwh_select_public` | SELECT | anon,authenticated | `true` | — |
| `public.branches` | `branches_admin_write` | ALL | authenticated | `is_admin()` | `is_admin()` |
| `public.branches` | `branches_select_active_public` | SELECT | anon,authenticated | `is_active` | — |
| `public.branches` | `branches_select_inactive_staff` | SELECT | authenticated | `((NOT is_active) AND is_staff())` | — |
| `public.campaign_redemptions` | `campaign_redemptions_select_own_or_staff` | SELECT | authenticated | `((user_id = ( SELECT auth.uid() AS uid)) OR is_staff())` | — |
| `public.campaigns` | `campaigns_admin_delete` | DELETE | authenticated | `is_admin()` | — |
| `public.campaigns` | `campaigns_admin_insert` | INSERT | authenticated | — | `is_admin()` |
| `public.campaigns` | `campaigns_admin_update` | UPDATE | authenticated | `is_admin()` | `is_admin()` |
| `public.campaigns` | `campaigns_select_public` | SELECT | anon,authenticated | `(is_active AND (code IS NULL) AND ((starts_at IS NULL) OR (starts_at <= now())) AND ((ends_at IS NULL) OR (ends_at >= now())))` | — |
| `public.campaigns` | `campaigns_select_staff` | SELECT | authenticated | `is_staff()` | — |
| `public.categories` | `categories_admin_write` | ALL | authenticated | `is_admin()` | `is_admin()` |
| `public.categories` | `categories_select_active_public` | SELECT | anon,authenticated | `is_active` | — |
| `public.categories` | `categories_select_inactive_staff` | SELECT | authenticated | `((NOT is_active) AND is_staff())` | — |
| `public.checkout_sessions` | `checkout_sessions_select_own` | SELECT | authenticated | `((customer_id = ( SELECT auth.uid() AS uid)) OR ( SELECT is_staff() AS is_staff))` | — |
| `public.comp_member_audit` | `comp_member_audit_admin_read` | SELECT | authenticated | `is_admin()` | — |
| `public.comp_members` | `comp_members_read_own` | SELECT | authenticated | `((profile_id = ( SELECT auth.uid() AS uid)) OR is_admin())` | — |
| `public.coupons` | `coupons_admin_all` | ALL | authenticated | `is_admin()` | `is_admin()` |
| `public.homepage_banners` | `homepage_banners_admin_delete` | DELETE | authenticated | `is_admin()` | — |
| `public.homepage_banners` | `homepage_banners_admin_insert` | INSERT | authenticated | — | `is_admin()` |
| `public.homepage_banners` | `homepage_banners_admin_update` | UPDATE | authenticated | `is_admin()` | `is_admin()` |
| `public.homepage_banners` | `homepage_banners_select_public` | SELECT | anon,authenticated | `(is_active AND ((starts_at IS NULL) OR (starts_at <= now())) AND ((ends_at IS NULL) OR (ends_at >= now())))` | — |
| `public.homepage_banners` | `homepage_banners_select_staff` | SELECT | authenticated | `is_staff()` | — |
| `public.integration_sync_logs` | `integration_sync_logs_staff_read` | SELECT | authenticated | `is_staff()` | — |
| `public.lazywait_catalog_items` | `lazywait_catalog_items_staff_read` | SELECT | authenticated | `is_staff()` | — |
| `public.lazywait_catalog_pulls` | `lazywait_catalog_pulls_staff_read` | SELECT | authenticated | `is_staff()` | — |
| `public.legal_documents` | `legal_documents_admin_delete` | DELETE | authenticated | `is_admin()` | — |
| `public.legal_documents` | `legal_documents_admin_insert` | INSERT | authenticated | — | `is_admin()` |
| `public.legal_documents` | `legal_documents_admin_update` | UPDATE | authenticated | `is_admin()` | `is_admin()` |
| `public.legal_documents` | `legal_documents_select_public` | SELECT | anon,authenticated | `is_active` | — |
| `public.legal_documents` | `legal_documents_select_staff` | SELECT | authenticated | `is_staff()` | — |
| `public.loyalty_multipliers` | `loyalty_multipliers_admin_delete` | DELETE | authenticated | `is_admin()` | — |
| `public.loyalty_multipliers` | `loyalty_multipliers_admin_insert` | INSERT | authenticated | — | `is_admin()` |
| `public.loyalty_multipliers` | `loyalty_multipliers_admin_update` | UPDATE | authenticated | `is_admin()` | `is_admin()` |
| `public.loyalty_multipliers` | `loyalty_multipliers_select_staff` | SELECT | authenticated | `is_staff()` | — |
| `public.loyalty_transactions` | `loyalty_tx_select_own_or_staff` | SELECT | authenticated | `((profile_id = ( SELECT auth.uid() AS uid)) OR ( SELECT is_staff() AS is_staff))` | — |
| `public.modifier_groups` | `modifier_groups_admin_write` | ALL | authenticated | `is_admin()` | `is_admin()` |
| `public.modifier_groups` | `modifier_groups_select_public` | SELECT | anon,authenticated | `true` | — |
| `public.modifiers` | `modifiers_admin_write` | ALL | authenticated | `is_admin()` | `is_admin()` |
| `public.modifiers` | `modifiers_select_active_public` | SELECT | anon,authenticated | `is_active` | — |
| `public.modifiers` | `modifiers_select_inactive_staff` | SELECT | authenticated | `((NOT is_active) AND is_staff())` | — |
| `public.notification_log` | `notification_log_admin_select` | SELECT | authenticated | `is_admin()` | — |
| `public.ops_change_events` | `oce_select_ops` | SELECT | authenticated | `(is_staff() OR is_call_center() OR ((branch_id IS NOT NULL) AND is_branch_operator(branch_id)))` | — |
| `public.order_change_events` | `order_change_events_staff_read` | SELECT | authenticated | `is_staff()` | — |
| `public.order_item_modifiers` | `order_item_modifiers_select` | SELECT | authenticated | `(EXISTS ( SELECT 1 FROM order_items oi WHERE ((oi.id = order_item_modifiers.order_item_id) AND caller_can_read_order(oi.order_id))))` | — |
| `public.order_items` | `order_items_select` | SELECT | authenticated | `caller_can_read_order(order_id)` | — |
| `public.order_refunds` | `order_refunds_staff_read` | SELECT | authenticated | `is_staff()` | — |
| `public.order_status_audit` | `order_status_audit_staff_read` | SELECT | authenticated | `( SELECT is_staff() AS is_staff)` | — |
| `public.orders` | `orders_admin_update` | UPDATE | authenticated | `is_admin()` | `is_admin()` |
| `public.orders` | `orders_select_own_or_staff` | SELECT | authenticated | `((customer_id = ( SELECT auth.uid() AS uid)) OR ( SELECT is_staff() AS is_staff))` | — |
| `public.payment_records` | `payment_records_staff_read` | SELECT | authenticated | `is_staff()` | — |
| `public.product_modifier_groups` | `pmg_select_public` | SELECT | anon,authenticated | `true` | — |
| `public.product_modifier_groups` | `product_modifier_groups_admin_write` | ALL | authenticated | `is_admin()` | `is_admin()` |
| `public.product_variants` | `product_variants_admin_write` | ALL | authenticated | `is_admin()` | `is_admin()` |
| `public.product_variants` | `product_variants_select_active_public` | SELECT | anon,authenticated | `is_active` | — |
| `public.product_variants` | `product_variants_select_inactive_staff` | SELECT | authenticated | `((NOT is_active) AND is_staff())` | — |
| `public.products` | `products_admin_write` | ALL | authenticated | `is_admin()` | `is_admin()` |
| `public.products` | `products_select_active_public` | SELECT | anon,authenticated | `is_active` | — |
| `public.products` | `products_select_inactive_staff` | SELECT | authenticated | `((NOT is_active) AND is_staff())` | — |
| `public.profiles` | `profiles_select_own_or_staff` | SELECT | authenticated | `((id = ( SELECT auth.uid() AS uid)) OR ( SELECT is_staff() AS is_staff))` | — |
| `public.profiles` | `profiles_update_own_or_admin` | UPDATE | authenticated | `((id = ( SELECT auth.uid() AS uid)) OR is_admin())` | `((id = ( SELECT auth.uid() AS uid)) OR is_admin())` |
| `public.push_devices` | `push_devices_select_own` | SELECT | authenticated | `(( SELECT auth.uid() AS uid) = customer_id)` | — |
| `public.role_change_audit` | `role_change_audit_admin_read` | SELECT | authenticated | `is_admin()` | — |
| `public.staff_branch_assignments` | `sba_select_own_or_admin` | SELECT | authenticated | `((user_id = ( SELECT auth.uid() AS uid)) OR is_admin())` | — |
| `public.whatsapp_message_logs` | `whatsapp_message_logs_staff_read` | SELECT | authenticated | `is_staff()` | — |
| `storage.objects` | `banner_images_admin_delete` | DELETE | authenticated | `((bucket_id = 'banner-images'::text) AND is_admin())` | — |
| `storage.objects` | `banner_images_admin_delete_select` | SELECT | authenticated | `((bucket_id = 'banner-images'::text) AND is_admin() AND storage.allow_any_operation(ARRAY['object.delete'::text, 'object.delete_many'::text]))` | — |
| `storage.objects` | `banner_images_admin_insert` | INSERT | authenticated | — | `((bucket_id = 'banner-images'::text) AND is_admin())` |
| `storage.objects` | `banner_images_admin_update` | UPDATE | authenticated | `((bucket_id = 'banner-images'::text) AND is_admin())` | `((bucket_id = 'banner-images'::text) AND is_admin())` |
| `storage.objects` | `product_images_admin_delete` | DELETE | authenticated | `((bucket_id = 'product-images'::text) AND is_admin())` | — |
| `storage.objects` | `product_images_admin_delete_select` | SELECT | authenticated | `((bucket_id = 'product-images'::text) AND is_admin() AND storage.allow_any_operation(ARRAY['object.delete'::text, 'object.delete_many'::text]))` | — |
| `storage.objects` | `product_images_admin_insert` | INSERT | authenticated | — | `((bucket_id = 'product-images'::text) AND is_admin())` |
| `storage.objects` | `product_images_admin_update` | UPDATE | authenticated | `((bucket_id = 'product-images'::text) AND is_admin())` | `((bucket_id = 'product-images'::text) AND is_admin())` |

## Tables: column-only grants

These are the grants not already covered by a table-level grant of the same
privilege.

| Relation | Role | Privilege | Columns |
| --- | --- | --- | --- |
| `public.comp_members` | authenticated | SELECT | `is_active`, `profile_id` |
| `public.orders` | authenticated | SELECT | `branch_id`, `branch_name_ar`, `branch_name_en`, `comp_discount_amount`, `created_at`, `delivery_fee`, `discount_amount`, `id`, `is_comped`, `lazywait_order_number`, `lazywait_ref`, `lazywait_sync_state`, `loyalty_discount_amount`, `loyalty_points_earned`, `notes`, `order_type`, `payment_method`, `payment_status`, `pos_create_attempted_at`, `pos_customer_retry_count`, `refund_state`, `status`, `subtotal`, `sync_blocked_reason`, `sync_next_attempt_at`, `total`, `vat_amount` (27) |
| `public.profiles` | authenticated | UPDATE | `email`, `full_name` |

`orders` columns **not** granted to `authenticated` (hidden from every signed-in
client, staff included, outside RPCs): `order_number`, `customer_id`,
`customer_name`, `customer_phone`, `coupon_code`, `address_id`,
`address_snapshot`, `sync_status`, `lazywait_order_id`, `updated_at`,
`loyalty_points_redeemed`, `loyalty_awarded_at`, `idempotency_key`,
`lazywait_status`, `sync_attempt_count`, `sync_last_error`, `synced_at`,
`payment_provider`, `paid_at`, `pos_sync_started_at`, `pos_sync_deadline_at`,
`first_pos_sync_failure_at`, `pos_confirmation_reason`,
`pos_create_attempt_token`, `pos_customer_retry_last_at`, `refund_required_at`,
`refund_completed_at`, `refund_failure_code` (28).

## Tables: columns anon can actually read

Columns where anon holds SELECT **and** an anon-applicable SELECT policy exists
(so rows come back). `push_devices` and `notification_log` are excluded: anon
holds table SELECT there (F-DBM-26-006) but no anon policy, and both returned 0
rows to anon in the visibility run.

Columns of note in that set, by name pattern (`_by`, `user_id`, `phone`,
`email`, `token`, `secret`, `key`): `app_settings.payment_updated_by`
(F-DBM-02-007), `branch_delivery_zones.updated_by` (F-DBM-03-003),
`campaigns.updated_by`, `homepage_banners.updated_by`,
`legal_documents.updated_by` (F-X01-009), `app_settings.support_phone`,
`support_email`, `admin_push_vapid_public_key` (public by design),
`branches.phone`, `branches.email` (branch contact, public by design).

## Tables: row visibility by principal

`select count(*) from public.<relation>` for every `public` relation, once per
principal, on the fixture above. "denied" = `permission denied`. Fixture
totals: `profiles` 6, `addresses` 2, `orders` 2, `order_items` 2,
`loyalty_transactions` 2, `payment_records` 2, `checkout_sessions` 2,
`push_devices` 2, `notification_log` 1, `account_deletion_requests` 1 (customer
B's), `whatsapp_message_logs` 1, `staff_branch_assignments` 1,
`order_change_events` 2; `admin_action_audit` holds 9 rows the chain itself
wrote. The branch-scoped tables were filled after this run and are tested
separately below.

| Relation | anon | customer A | admin AAL2 | admin AAL1 | accountant AAL2 | branch staff (branch 1) | call centre |
| --- | --- | --- | --- | --- | --- | --- | --- |
| `account_deletion_requests` | denied | 0 | 1 | 0 | 1 | 0 | 0 |
| `account_deletion_resolution_audit` | denied | 0 | 0 | 0 | 0 | 0 | 0 |
| `addresses` | denied | 1 | 2 | 0 | 2 | 0 | 0 |
| `admin_action_audit` | denied | 0 | 9 | 0 | 0 | 0 | 0 |
| `admin_push_outbox` | denied | denied | denied | denied | denied | denied | denied |
| `admin_push_subscriptions` | denied | denied | denied | denied | denied | denied | denied |
| `app_settings` | 1 | 1 | 1 | 1 | 1 | 1 | 1 |
| `branch_availability_events` | denied | 0 | 0 | 0 | 0 | 0 | 0 |
| `branch_availability_runs` | denied | denied | denied | denied | denied | denied | denied |
| `branch_delivery_areas` | denied | 0 | 0 | 0 | 0 | 0 | 0 |
| `branch_delivery_events` | denied | 0 | 0 | 0 | 0 | 0 | 0 |
| `branch_delivery_requests` | denied | 0 | 0 | 0 | 0 | 0 | 0 |
| `branch_delivery_zones` | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `branch_modifier_availability` | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `branch_product_availability` | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `branch_reference_entries` | denied | 0 | 0 | 0 | 0 | 0 | 0 |
| `branch_reference_reveals` | denied | 0 | 0 | 0 | 0 | 0 | 0 |
| `branch_variant_availability` | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `branch_working_hours` | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `branches` | 2 | 2 | 2 | 2 | 2 | 2 | 2 |
| `campaign_redemptions` | denied | 0 | 0 | 0 | 0 | 0 | 0 |
| `campaigns` | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `categories` | 3 | 3 | 3 | 3 | 3 | 3 | 3 |
| `checkout_sessions` | denied | 1 | 2 | 0 | 2 | 0 | 0 |
| `comp_member_audit` | denied | 0 | 0 | 0 | 0 | 0 | 0 |
| `comp_members` | denied | 0 | 0 | 0 | 0 | 0 | 0 |
| `coupons` | denied | 0 | 2 | 0 | 0 | 0 | 0 |
| `homepage_banners` | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `integration_settings` | denied | denied | denied | denied | denied | denied | denied |
| `integration_sync_logs` | denied | 0 | 0 | 0 | 0 | 0 | 0 |
| `lazywait_catalog_items` | denied | 0 | 0 | 0 | 0 | 0 | 0 |
| `lazywait_catalog_pulls` | denied | 0 | 0 | 0 | 0 | 0 | 0 |
| `lazywait_sync_cron_health` | denied | denied | denied | denied | denied | denied | denied |
| `lazywait_sync_requests` | denied | denied | denied | denied | denied | denied | denied |
| `legal_documents` | 9 | 9 | 9 | 9 | 9 | 9 | 9 |
| `loyalty_multipliers` | denied | 0 | 0 | 0 | 0 | 0 | 0 |
| `loyalty_transactions` | denied | 1 | 2 | 0 | 2 | 0 | 0 |
| `modifier_groups` | 1 | 1 | 1 | 1 | 1 | 1 | 1 |
| `modifiers` | 3 | 3 | 3 | 3 | 3 | 3 | 3 |
| `notification_log` | 0 | 0 | 1 | 0 | 0 | 0 | 0 |
| `operations_alert_events` | denied | denied | denied | denied | denied | denied | denied |
| `operations_alert_outbox` | denied | denied | denied | denied | denied | denied | denied |
| `operations_alert_runs` | denied | denied | denied | denied | denied | denied | denied |
| `operations_alert_settings` | denied | denied | denied | denied | denied | denied | denied |
| `operations_alert_state` | denied | denied | denied | denied | denied | denied | denied |
| `operations_digest_runs` | denied | denied | denied | denied | denied | denied | denied |
| `ops_change_events` | denied | 0 | 0 | 0 | 0 | 0 | 0 |
| `order_change_events` | denied | 0 | 2 | 0 | 2 | 0 | 0 |
| `order_integrity_alert_outbox` | denied | denied | denied | denied | denied | denied | denied |
| `order_integrity_config` | denied | denied | denied | denied | denied | denied | denied |
| `order_integrity_incidents` | denied | denied | denied | denied | denied | denied | denied |
| `order_integrity_runs` | denied | denied | denied | denied | denied | denied | denied |
| `order_item_modifiers` | denied | 0 | 0 | 0 | 0 | 0 | 0 |
| `order_items` | denied | 1 | 2 | 0 | 2 | 0 | 0 |
| `order_refunds` | denied | 0 | 0 | 0 | 0 | 0 | 0 |
| `order_status_audit` | denied | 0 | 0 | 0 | 0 | 0 | 0 |
| `orders` | denied | 1 | 2 | 0 | 2 | 0 | 0 |
| `otp_challenges` | denied | denied | denied | denied | denied | denied | denied |
| `otp_send_reservations` | denied | denied | denied | denied | denied | denied | denied |
| `payment_records` | denied | 0 | 2 | 0 | 2 | 0 | 0 |
| `product_modifier_groups` | 2 | 2 | 2 | 2 | 2 | 2 | 2 |
| `product_variants` | 0 | 0 | 0 | 0 | 0 | 0 | 0 |
| `products` | 4 | 4 | 4 | 4 | 4 | 4 | 4 |
| `profiles` | denied | 1 | 6 | 1 | 6 | 1 | 1 |
| `push_devices` | 0 | 1 | 0 | 0 | 0 | 0 | 0 |
| `role_change_audit` | denied | 0 | 0 | 0 | 0 | 0 | 0 |
| `staff_branch_assignments` | denied | 0 | 1 | 0 | 0 | 1 | 0 |
| `whatsapp_message_logs` | denied | 0 | 1 | 0 | 1 | 0 | 0 |

Read across the rows: customer A sees exactly its own row in every customer
table and nothing of customer B's; admin at AAL1 sees no more than a customer;
branch staff and call centre see no customer table at all (they reach orders
only through RPCs, which are the functions part's subject).

## Tables: boundary attempts

`A` and `B` are the two customers, `ADM` the admin, `ACC` the accountant, `BS`
branch staff assigned to branch 1, `CC` call centre. Each line is one
transaction, rolled back. "0 rows" is the count of a `with u as (… returning 1)
select count(*) from u` wrapper.

| # | Principal | Attempt | Outcome | Boundary held? |
| --- | --- | --- | --- | --- |
| 1 | A | `update profiles set role='admin'` on own row | `permission denied for table profiles` (no column grant) | yes |
| 2 | A | `update profiles set loyalty_points=99999` on own row | `permission denied` | yes |
| 3 | A | `update profiles set phone_number=…` on own row | `permission denied` | yes |
| 4 | A | update B's `full_name` | 0 rows | yes |
| 5 | A | update own `full_name` | 1 row | intended |
| 6 | A | insert an address with `customer_id = ADM` | `new row violates row-level security policy for table "addresses"` | yes |
| 7 | A | insert an address with `customer_id = B` | `Account deletion in progress.` (HINT `account_deletion_active`) — reveals B's deletion state | **no** (F-X01-004) |
| 8 | A | move own address to `customer_id = B` | RLS violation | yes |
| 9 | A | delete B's addresses | 0 rows | yes |
| 10 | A | `update orders set status='delivered'` on own order | `permission denied for table orders` | yes |
| 11 | A | insert own push device directly | RLS violation (no insert policy; registration is RPC-only) | yes |
| 12 | A | insert a push device with `customer_id = B` | `Account deletion in progress.` | **no** (F-X01-004) |
| 13 | A | update B's push device / own push device | 0 rows / 0 rows (no update policy) | yes |
| 14 | A | insert a loyalty row | `permission denied` | yes |
| 15 | A | `select customer_phone` / `select order_number from orders` | `permission denied` both | yes |
| 16 | A | `where customer_phone is null` / `where order_number like 'SM%'` | `permission denied` both (a predicate on a hidden column is refused, so no oracle) | yes |
| 17 | A | `select note, phone_e164 from comp_members` | `permission denied` | yes |
| 18 | A | insert a coupon | RLS violation | yes |
| 19 | A | `update app_settings set online_payment_enabled=false` | 0 rows | yes |
| 20 | A | insert a checkout session | `permission denied` | yes |
| 21 | A | read B's order items | 0 rows | yes |
| 22 | A | `caller_can_read_order(B's order)` | `f`, the same answer as for a non-existent id | yes |
| 23 | A | `truncate notification_log` | `permission denied` | yes |
| 24 | anon | `truncate push_devices` | `permission denied` | yes |
| 25 | anon | `select expo_push_token from push_devices` | 0 rows (grant present, F-DBM-26-006) | yes, by RLS only |
| 26 | anon | `select payment_updated_by from app_settings` | 1 row, value null on the fixture (F-DBM-02-007) | no, known |
| 27 | anon | insert a branch | `permission denied` | yes |
| 28 | anon | `select setval('public.order_number_seq', 1)` | `1` — succeeds | **no** (F-X01-003) |
| 29 | ADM, AAL1 | update `app_settings` / B's profile | 0 rows / 0 rows | yes |
| 30 | ADM, AAL2 | update B's `full_name` | 1 row | intended |
| 31 | ADM, AAL2 | `update orders set status=…` / `select secret_config from integration_settings` | `permission denied` both (orders_admin_update has no grant behind it, F-DBM-01-009) | yes |
| 32 | ACC, AAL2 | update `app_settings` / insert a coupon | 0 rows / RLS violation | yes |
| 33 | BS | insert `branch_product_availability` for own branch | RLS violation (writes are admin-only; branch staff use RPCs) | yes |
| 34 | BS | `update branches set is_active=false` on own branch | 0 rows | yes |
| 35 | BS | `select count(*) from staff_branch_assignments` | 1 (own row) | yes |
| 36 | CC | `update branches set delivery_temporarily_closed=true` | 0 rows | yes |
| 37 | BS | read `branch_delivery_areas`, `branch_reference_entries`, `ops_change_events` | branch 1's rows only (`a1`; `l1`; only branch-1 events; the branch-null event hidden) | yes |
| 38 | CC | the same three | both branches, and the branch-null event | intended (`20260917_120000_branch_reference_entries.sql:34-38`) |
| 39 | ACC, AAL2 | the same three | both branches | intended (`is_staff()`) |
| 40 | A | the same three | nothing | yes |
| 41 | A | insert into `storage.objects` in `product-images` | RLS violation | yes |
| 42 | A | `count(*)` on `storage.objects`; delete with `storage.operation = object.delete` | 0 / 0 rows | yes |
| 43 | ADM AAL1, ACC AAL2 | insert into `product-images` | RLS violation both | yes |
| 44 | ADM, AAL2 | insert into `product-images` without RETURNING / into bucket `other` | succeeds / RLS violation | intended / yes |
| 45 | ADM, AAL2 | the same insert **with** `returning name` | RLS violation (no SELECT policy outside delete) | F-X01-010 |
| 46 | ADM, AAL2 | `update storage.objects set bucket_id='banner-images'` | 0 rows (no SELECT policy matches an update) | F-X01-010 |
| 47 | ADM, AAL2 | count objects with `storage.operation = object.delete`, then delete one | 2 visible / 1 row deleted | intended |
| 48 | anon | `count(*)` on `storage.objects` | `permission denied` (harness grant; Supabase differs, unknown) | n/a |
| 49 | ADM, AAL2 | update `modifiers.price` (+100 on 3 rows), `products.price` (4 rows), B's profile, all 9 `legal_documents`, `homepage_banners`; count `admin_action_audit` before and after | 9 → 13: the 4 `products` rows only | **no** (F-X01-001) |
| 50 | ADM, AAL2 | insert a 90 % campaign and a ×10 loyalty multiplier, close every `branch_product_availability` row, link a modifier group to a product; count `admin_action_audit` | 9 → 9 | **no** (F-X01-001) |
| 51 | ADM, AAL2 | `update branches set delivery_fee = 99, min_delivery_order = 0`; count `admin_action_audit`, `branch_delivery_events`, `ops_change_events` | 9 → 9, 0 → 0, 5 → 5 | **no** (F-X01-001) |

The search terms were validated on known positives: attempt 5 (own row) and 30
(admin) show the update path works, attempt 44 that the storage insert policy
can pass, attempt 49 that the audit trigger fires (products), so the zero
results beside them are refusals, not broken probes.

## Functions: summary of the enumeration

| Measure | Count |
| --- | --- |
| Functions in `public` (signatures) | 240 (239 names; `operations_health_overall_state` has 2 overloads) |
| SECURITY DEFINER / invoker | 182 / 58 |
| `search_path` pinned | 240 of 240 (175 + 44 `public` only; 15 `public, pg_temp`; 6 add `extensions`, `vault`, `net`) |
| DEFINER executable by `service_role` only | 92 |
| DEFINER executable by `authenticated` | 90 (one is the trigger `handle_new_user`) |
| DEFINER executable by `anon` | 2: `whatsapp_login_enabled()` and the trigger `handle_new_user()` |
| Any function executable by `anon` | 16: 13 trigger functions, `address_description_is_usable`, `loyalty_next_expiry_on`, `whatsapp_login_enabled` |
| Trigger functions / trigger bindings | 46 / 93 on 44 relations (all enabled) |
| Client-callable functions containing dynamic SQL | 0 (the only `execute` is in `operations_health_snapshot_internal`, service_role only, two constant strings) |
| Client-callable functions reaching `net.http_*` | 0 |
| Function owners | all 240 owned by the chain's applying role |
| Function names in `docs/reference/database.md` not in the chain | 2 (`tap_begin_payment_attempt`, `tap_begin_session_attempt`, dropped by `20261004_120000`; reported as F-SCR-02-008) |

## Functions: client-callable definer functions grouped by gate

Directly callable (89; the trigger excluded):

- **admin at AAL2 only (40):** `adjust_loyalty_points`,
  `admin_add_delivery_area`, `admin_clear_staff_branch`,
  `admin_coupon_usage_counts`, `admin_delete_branch_reference`,
  `admin_delete_delivery_area`, `admin_list_comp_member_audit`,
  `admin_list_comp_members`, `admin_list_role_change_audit`,
  `admin_list_staff`, `admin_push_state`, `admin_search_role_candidates`,
  `admin_set_comp_member`, `admin_set_order_status`, `admin_set_staff_branch`,
  `admin_set_user_role`, `admin_update_delivery_area`,
  `admin_upsert_branch_reference`, `admin_upsert_branch_working_hours`,
  `clear_branch_delivery_zone`, `clear_lazywait_mapping`,
  `customer_push_device_counts`, `delete_admin_push_subscription`,
  `import_lazywait_catalog`, `list_failed_order_refunds`,
  `list_integration_settings`, `list_payments_needing_attention`,
  `list_pos_confirmation_required`, `operations_alert_settings_update`,
  `order_integrity_acknowledge_incident`, `order_integrity_suppress_incident`,
  `reorder_categories`, `reorder_products`, `requeue_lazywait_order`,
  `resolve_account_deletion_request`, `save_admin_push_subscription`,
  `set_branch_delivery_zone`, `set_lazywait_mapping`, `set_payment_settings`,
  `upsert_integration_settings`.
- **staff = admin or accountant at AAL2, read-only (18):**
  `admin_lazywait_sync_monitor`, `admin_list_orders`,
  `admin_list_orders_for_range`, `admin_list_orders_with_items`,
  `admin_loyalty_stats`, `admin_order_stats`, `caller_can_read_order` (also
  the order's own customer), `lazywait_mapping_status`,
  `operations_alert_settings_get`, `operations_alert_timeline`,
  `operations_alerts_admin_summary`, `operations_alerts_list`,
  `operations_digest_list`, `operations_digest_preview`,
  `operations_health_summary`, `order_integrity_admin_summary`,
  `order_integrity_incident_timeline`, `order_integrity_list_incidents`.
  The sweep confirms the accountant succeeds only on these: every
  client-callable DEFINER function whose body inserts, updates or deletes is
  gated by `is_admin()`, an ops predicate, or the caller's own `auth.uid()`
  (customer paths); none by `is_staff()`.
- **admin, or branch operator / call centre WITHOUT AAL2 (15):**
  `branch_reference_reveal`, `cancel_branch_delivery_request`,
  `request_branch_delivery_pause`, `set_product_snooze`,
  `clear_product_snooze`, `set_modifier_snooze`, `clear_modifier_snooze`,
  `set_variant_snooze`, `clear_variant_snooze` (branch operator, scoped to
  the assigned branch); `set_branch_delivery_pause`,
  `clear_branch_delivery_pause`, `set_delivery_area_disabled`,
  `clear_delivery_area_disabled`, `resolve_branch_delivery_request` (call
  centre, every branch); `is_ops_operator` (helper). The no-MFA carve-out is
  an owner decision recorded at
  `20260820_100500_ops_branch_scoping.sql:14-26`, which limits these
  predicates to "branch availability and branch delivery state". Tables these
  bodies write: `branch_*_availability`, `branches` (only
  `delivery_temporarily_closed`, `delivery_closed_until`),
  `branch_delivery_areas`, `branch_delivery_requests`,
  `branch_reference_reveals`. The one item outside the stated radius is the
  credential reveal, already F-DBM-13-004; the call-centre reach is
  F-DBM-14-008 and F-DBM-14-001.
- **caller identity from `auth.uid()` (10):** `begin_checkout_session`,
  `compute_campaign_discount`, `current_staff_branch_id`,
  `deactivate_push_device`, `export_my_data`, `is_branch_operator`,
  `place_customer_order`, `preview_loyalty_points`, `register_push_device`,
  `request_customer_pos_resend`. Each sets its customer from `auth.uid()`
  (`v_customer uuid := auth.uid();` in `begin_checkout_session` and
  `preview_loyalty_points`, `v_uid uuid := auth.uid();` in
  `place_customer_order` and `export_my_data`); the address is then matched
  with `where id = p_address_id and customer_id = p_customer` in
  `compute_order_snapshot` and `customer_id = v_customer` in `place_order`.
- **role helpers (2):** `is_admin`, `is_staff`.
- **no caller check (4):** `is_call_center` (answers about the caller),
  `point_in_active_delivery_zone` (active zones are already readable by
  `anon` through policy `bdz_select_active_public`), `validate_coupon`
  (F-DBM-01-011, F-DBM-01-012), `whatsapp_login_enabled` (answers whether
  the WhatsApp sign-in is configured, including whether its access token and
  hook secret are non-empty; it returns one boolean the sign-in screen needs).

## Functions: identity-shaped arguments

Every function with a `p_customer…`, `p_user_id` or `p_actor` argument:
`adjust_loyalty_points`, `admin_clear_staff_branch`, `admin_set_comp_member`,
`admin_set_staff_branch`, `admin_set_user_role` and
`save_admin_push_subscription` are client-callable and gated on `is_admin()`
(probe: customer, branch operator, call centre and admin at aal1 all get
`42501` from `admin_set_user_role(auth.uid(),'admin',…)` and
`adjust_loyalty_points(auth.uid(),1000,…)`). `anonymize_account_data`,
`claim_comp_membership`, `compute_order_snapshot`,
`create_account_deletion_request`, `has_active_account_deletion`,
`insert_order_from_snapshot`, `mark_phone_verified` and
`record_admin_action` are `service_role` only: their trust in the id is the
calling Edge Function's responsibility (X01 Edge Function part).

## Functions: client-callable wrappers over service-only functions

Found by matching `public.<name>(` in each client-callable body against the
service-only set: `begin_checkout_session` and `preview_loyalty_points` call
`compute_order_snapshot`; `begin_checkout_session` also calls
`insert_order_from_snapshot`; `place_customer_order` calls `place_order`;
`cancel_branch_delivery_request`, `request_branch_delivery_pause` and
`resolve_branch_delivery_request` call `emit_ops_change_event`;
`handle_new_user` calls `claim_comp_membership` only when
`new.phone_confirmed_at is not null`; the rest are admin- or staff-gated
readers (`normalize_ksa_e164`, `import_lazywait_addon_groups`,
`payments_needing_attention_internal`, `operations_alert_settings_safe`,
`operations_digest_build`, `operations_health_snapshot_internal`,
`order_integrity_health_summary`, `customer_pos_resend_window`). In each
customer wrapper the identity passed down is `auth.uid()`, not an argument.

## Functions: sweep of all 240 functions with NULL arguments

Outcomes are values returned by `x01.try` (SQLSTATE, or `OK` and the value).
Every row ran in a transaction that was rolled back.

Count of outcomes per persona (`42804` is the trigger functions refused in a
`FROM` clause; called as `select f()` they return `0A000` "trigger functions
can only be called as triggers"):

| Persona | OK | 42501 | 42804 | other |
| --- | --- | --- | --- | --- |
| anon | 3 | 191 | 46 | 0 |
| customer A | 27 | 160 | 46 | 7 (`22004`, `P0001`, `P0002`) |
| branch operator | 27 | 160 | 46 | 7 |
| call centre | 27 | 155 | 46 | 12 (`22004` from the five call-centre functions) |
| accountant aal2 | 41 | 143 | 46 | 10 |
| admin aal1 | 27 | 160 | 46 | 7 |
| admin aal2 | 58 | 91 | 46 | 45 |
| service_role | 92 | 70 | 46 | 32 |

- **Admin at aal1 produced the same outcome code as customer A on every one of
  the 240 functions** (`diff` of the two outcome columns is empty). The AAL2
  requirement holds on the restored helpers.
- The branch operator's outcomes equal the customer's with NULL arguments,
  because `is_branch_operator(NULL)` is false; branch-scoped behaviour is in
  the probe table.
- The anon `OK` set is exactly the three non-trigger functions `anon` may
  execute. Every other non-trigger function returned `42501` to anon.
- `service_role` gets `42501` from 70 bodies: 69 call `is_admin()` or
  `is_staff()`, which are false without a staff JWT, and `export_my_data`
  refuses a call with no `auth.uid()`. That is the gate working, not a grant
  gap: `service_role` holds EXECUTE on all 240.

## Functions: targeted probes

| Probe | anon | customer A | branch-1 operator | call centre | accountant AAL2 | admin AAL1 | admin AAL2 |
| --- | --- | --- | --- | --- | --- | --- | --- |
| branch_reference_reveal(other branch) | 42501 | 42501 | 42501 | 42501 | 42501 | 42501 | OK json |
| branch_reference_reveal(random id) | 42501 | P0002 | P0002 | P0002 | P0002 | P0002 | P0002 |
| branch_reference_reveal(own branch) | 42501 | 42501 | OK true | 42501 | 42501 | 42501 | OK true |
| set_product_snooze(other branch) | 42501 | 42501 | 42501 | 42501 | 42501 | 42501 | OK json |
| set_product_snooze(own branch) | 42501 | 42501 | OK true | 42501 | 42501 | 42501 | OK true |
| clear_product_snooze(other branch) | 42501 | 42501 | 42501 | 42501 | 42501 | 42501 | OK json |
| set_modifier_snooze(other branch) | 42501 | 42501 | 42501 | 42501 | 42501 | 42501 | OK json |
| set_variant_snooze(other branch, random variant) | 42501 | 42501 | 42501 | 42501 | 42501 | 42501 | P0002 |
| request_branch_delivery_pause(other branch) | 42501 | 42501 | 42501 | 42501 | 42501 | 42501 | 23505 |
| request_branch_delivery_pause(own branch) | 42501 | 42501 | OK true | 42501 | 42501 | 42501 | OK true |
| cancel_branch_delivery_request(other branch) | 42501 | 42501 | 42501 | 42501 | 42501 | 42501 | OK json |
| cancel_branch_delivery_request(random id) | 42501 | P0002 | P0002 | P0002 | P0002 | P0002 | P0002 |
| resolve_branch_delivery_request(other branch) | 42501 | 42501 | 42501 | OK json | 42501 | 42501 | 22023 |
| set_branch_delivery_pause(any branch) | 42501 | 42501 | 42501 | OK true | 42501 | 42501 | OK true |
| set_delivery_area_disabled(random) | 42501 | 42501 | 42501 | P0002 | 42501 | 42501 | P0002 |
| caller_can_read_order(other customer) | 42501 | OK false | OK false | OK false | OK true | OK false | OK true |
| request_customer_pos_resend(other customer) | 42501 | P0002 | P0002 | P0002 | P0002 | P0002 | P0002 |
| deactivate_push_device(other token) | 42501 | OK null | OK null | OK null | OK null | OK null | OK null |
| preview_loyalty_points(other customer's address) | 42501 | P0001 | P0001 | P0001 | P0001 | P0001 | P0001 |
| place_customer_order(other customer's address) | 42501 | P0001 | P0001 | P0001 | P0001 | P0001 | P0001 |
| export_my_data(scope) | 42501 | OK 0 | OK 0 | OK 0 | OK 0 | OK 0 | OK 0 |
| admin_list_orders | 42501 | 42501 | 42501 | 42501 | OK json | 42501 | OK json |
| admin_lazywait_sync_monitor | 42501 | 42501 | 42501 | 42501 | OK json | 42501 | OK json |
| lazywait_mapping_status | 42501 | 42501 | 42501 | 42501 | OK json | 42501 | OK json |
| list_integration_settings | 42501 | 42501 | 42501 | 42501 | 42501 | 42501 | OK 6 |
| operations_alert_settings_update | 42501 | 42501 | 42501 | 42501 | 42501 | 42501 | OK json |
| order_integrity_list_incidents | 42501 | 42501 | 42501 | 42501 | OK json | 42501 | OK json |
| admin_set_user_role(self to admin) | 42501 | 42501 | 42501 | 42501 | 42501 | 42501 | 22023 |
| adjust_loyalty_points(self +1000) | 42501 | 42501 | 42501 | 42501 | 42501 | 42501 | OK row |
| point_in_active_delivery_zone | 42501 | OK false | OK false | OK false | OK false | OK false | OK false |
| whatsapp_login_enabled | OK false | OK false | OK false | OK false | OK false | OK false | OK false |
| trigger fn direct (handle_new_user) | 0A000 | 0A000 | 0A000 | 0A000 | 0A000 | 0A000 | 0A000 |
| trigger fn direct (set_order_number) | 0A000 | 0A000 | 0A000 | 0A000 | 0A000 | 0A000 | 0A000 |

Notes on the probe table:

- "Other branch" means branch 2, for which the branch operator holds no
  assignment. The branch operator was refused (`42501`) on every branch-2
  write and reveal, and succeeded on branch 1. The call centre was refused on
  every branch-scoped operator action and succeeded on the delivery-state
  actions for any branch (by design; F-DBM-14-008).
- `deactivate_push_device` on the second customer's token returns `void` for
  every persona; a superuser read in the same transaction afterwards showed
  the row still owned by that customer and `is_active = true`. The same token
  passed to `register_push_device` by customer A moved the row to customer A
  (`customer_id` read back as A, `promos_enabled` true): that is
  F-DBM-04-006, reproduced.
- `place_customer_order` and `preview_loyalty_points` with the second
  customer's address id: with customer A's `phone_verified` set true in the
  same transaction, `place_customer_order(…, 'cash')` returned `P0001`
  "Delivery address not found for this customer", as `preview_loyalty_points`
  did for every persona except the call centre, whose row reads "Delivery is
  currently closed for this branch." because its earlier probe in the same
  transaction had closed branch 2's delivery.
  `begin_checkout_session` stops earlier at "Online payment is not
  available".
- `request_customer_pos_resend` on another customer's order and on a
  nonexistent id both return `P0002` "Order not found": no existence oracle
  there, although the body takes `for update` on the row before comparing
  owners (the lock ends with the error).
- `caller_can_read_order` is `true` for staff (accountant, admin aal2) and
  `false` for the other personas; for a customer it is `false` for both
  another customer's order and a missing one.
- `branch_reference_reveal` and `cancel_branch_delivery_request` answer
  `P0002` for a missing id and `42501` for an existing one the caller may not
  touch: F-X01-008.

## Functions: trigger functions and every trigger binding

46 trigger functions; 26 are DEFINER. 13 keep EXECUTE for `anon` and
`authenticated` (`handle_new_user` and 12 invoker functions; Phase 1
F-DBM-05-008 and F-DBM-13-010 for the ones they cover). EXECUTE on a trigger
function is not a call path: as every persona, `select public.handle_new_user()`
and `select public.set_order_number()` returned `0A000` "trigger functions can
only be called as triggers", and the 46 in a `FROM` clause returned `42804`.
No trigger function calls `net.*`, `vault.*` or an `invoke_*` driver (regex
`net\.|vault\.|invoke_` over the 46 bodies: 0 hits, the same regex matches the
five drivers below), so no client write fires an outbound request. The
DEFINER trigger functions fired by client-writable tables write only audit,
event and outbox rows (`admin_action_audit`, `order_status_audit`,
`branch_availability_events`, `branch_delivery_events`,
`order_change_events`, `admin_push_outbox`, `order_refunds`) or normalise the
row; `handle_new_user` and `handle_auth_user_phone_confirmed` fire on
`auth.users`, which no client role writes in Production (the harness grants
`authenticated` write on `auth.users` only so suites can insert,
`bootstrap.sql:227-229`).

Every non-internal trigger binding (93):

| Table | Trigger | Function | Sec |
| --- | --- | --- | --- |
| `auth.users` | `on_auth_user_created` | `handle_new_user` | DEFINER |
| `auth.users` | `on_auth_user_phone_confirmed` | `handle_auth_user_phone_confirmed` | DEFINER |
| `profiles` | `set_profiles_updated_at` | `set_updated_at` | invoker |
| `profiles` | `trg_profiles_text_bounds` | `enforce_profile_text_bounds` | invoker |
| `branches` | `emit_branch_delivery_event` | `emit_branch_delivery_event` | DEFINER |
| `branches` | `normalize_branch_delivery_pause` | `normalize_branch_delivery_pause` | DEFINER |
| `branches` | `set_branches_updated_at` | `set_updated_at` | invoker |
| `branches` | `signal_delivery_change` | `signal_delivery_change` | DEFINER |
| `categories` | `audit_admin_action` | `audit_admin_table_change` | DEFINER |
| `categories` | `set_categories_updated_at` | `set_updated_at` | invoker |
| `products` | `audit_admin_action` | `audit_admin_table_change` | DEFINER |
| `products` | `set_products_updated_at` | `set_updated_at` | invoker |
| `modifier_groups` | `set_modifier_groups_updated_at` | `set_updated_at` | invoker |
| `modifiers` | `set_modifiers_updated_at` | `set_updated_at` | invoker |
| `branch_product_availability` | `emit_branch_availability_event` | `emit_branch_availability_event` | DEFINER |
| `branch_product_availability` | `normalize_branch_availability` | `normalize_branch_availability` | DEFINER |
| `branch_product_availability` | `set_branch_product_availability_updated_at` | `set_updated_at` | invoker |
| `branch_product_availability` | `signal_availability_change` | `signal_availability_change` | DEFINER |
| `addresses` | `enforce_deletion_lock_addresses` | `enforce_account_deletion_lock` | DEFINER |
| `addresses` | `set_addresses_updated_at` | `set_updated_at` | invoker |
| `addresses` | `trg_addresses_bounds` | `enforce_address_bounds` | invoker |
| `addresses` | `trg_addresses_guard_live_checkout` | `guard_address_delete_live_checkout` | invoker |
| `addresses` | `trg_addresses_require_description` | `enforce_address_description` | invoker |
| `addresses` | `trg_addresses_single_default` | `enforce_single_default_address` | invoker |
| `coupons` | `audit_admin_action` | `audit_admin_table_change` | DEFINER |
| `coupons` | `guard_used_coupon_identity` | `guard_used_coupon_identity` | DEFINER |
| `coupons` | `set_coupons_updated_at` | `set_updated_at` | invoker |
| `orders` | `aa_normalize_known_pos_failure_for_manual_resend` | `normalize_known_pos_failure_for_manual_resend` | invoker |
| `orders` | `audit_order_status_change` | `audit_order_status_change` | DEFINER |
| `orders` | `emit_orders_change_event` | `emit_order_change_event` | DEFINER |
| `orders` | `enforce_customer_manual_resend_limit` | `enforce_customer_manual_resend_limit` | invoker |
| `orders` | `enforce_deletion_lock_orders` | `enforce_account_deletion_lock` | DEFINER |
| `orders` | `enforce_orders_refund_transition` | `enforce_refund_state_transition` | invoker |
| `orders` | `open_orders_refund_record` | `open_order_refund_record` | DEFINER |
| `orders` | `set_orders_lazywait_initial_sync` | `set_lazywait_initial_sync` | invoker |
| `orders` | `set_orders_number` | `set_order_number` | invoker |
| `orders` | `set_orders_refund_enrollment` | `set_order_refund_enrollment` | invoker |
| `orders` | `set_orders_updated_at` | `set_updated_at` | invoker |
| `orders` | `set_pos_sync_deadline` | `set_pos_sync_deadline` | invoker |
| `orders` | `trg_orders_note_length` | `enforce_order_note` | invoker |
| `order_items` | `trg_enforce_order_item_note` | `enforce_order_item_note` | invoker |
| `order_items` | `validate_new_order_item_modifiers_on_item` | `enforce_new_order_item_modifier_contract` | DEFINER |
| `order_item_modifiers` | `validate_new_order_item_modifiers_on_modifier` | `enforce_new_order_item_modifier_contract` | DEFINER |
| `app_settings` | `audit_admin_action` | `audit_admin_table_change` | DEFINER |
| `app_settings` | `set_app_settings_loyalty_expiry_next_run` | `set_loyalty_expiry_next_run` | invoker |
| `app_settings` | `set_app_settings_updated_at` | `set_updated_at` | invoker |
| `loyalty_transactions` | `set_loyalty_transactions_safe_reason` | `set_loyalty_safe_reason` | invoker |
| `integration_settings` | `set_integration_settings_updated_at` | `set_updated_at` | invoker |
| `payment_records` | `set_payment_records_updated_at` | `set_updated_at` | invoker |
| `payment_records` | `stamp_payment_record_ts` | `stamp_payment_record_ts` | invoker |
| `branch_delivery_zones` | `set_branch_delivery_zones_updated_at` | `set_updated_at` | invoker |
| `otp_challenges` | `set_otp_challenges_updated_at` | `set_updated_at` | invoker |
| `homepage_banners` | `set_homepage_banners_updated_at` | `set_updated_at` | invoker |
| `legal_documents` | `set_legal_documents_updated_at` | `set_updated_at` | invoker |
| `checkout_sessions` | `enforce_deletion_lock_checkout_sessions` | `enforce_account_deletion_lock` | DEFINER |
| `checkout_sessions` | `set_checkout_sessions_updated_at` | `set_updated_at` | invoker |
| `checkout_sessions` | `trg_checkout_sessions_note_length` | `enforce_order_note` | invoker |
| `push_devices` | `enforce_deletion_lock_push_devices` | `enforce_account_deletion_lock` | DEFINER |
| `push_devices` | `set_push_devices_updated_at` | `set_updated_at` | invoker |
| `notification_log` | `normalize_manual_pos_sync_notification` | `normalize_manual_pos_sync_notification` | invoker |
| `notification_log` | `set_notification_log_updated_at` | `set_updated_at` | invoker |
| `account_deletion_requests` | `set_account_deletion_requests_updated_at` | `set_updated_at` | invoker |
| `operations_alert_settings` | `set_operations_alert_settings_updated_at` | `set_updated_at` | invoker |
| `operations_alert_state` | `set_operations_alert_state_updated_at` | `set_updated_at` | invoker |
| `operations_alert_outbox` | `set_operations_alert_outbox_updated_at` | `set_updated_at` | invoker |
| `order_refunds` | `set_order_refunds_updated_at` | `set_updated_at` | invoker |
| `campaigns` | `set_campaigns_updated_at` | `set_updated_at` | invoker |
| `staff_branch_assignments` | `set_staff_branch_assignments_updated_at` | `set_updated_at` | invoker |
| `branch_availability_events` | `admin_push_enqueue_availability` | `admin_push_enqueue_availability` | DEFINER |
| `branch_delivery_areas` | `emit_delivery_area_event` | `emit_delivery_area_event` | DEFINER |
| `branch_delivery_areas` | `normalize_delivery_area` | `normalize_delivery_area` | DEFINER |
| `branch_delivery_areas` | `set_branch_delivery_areas_updated_at` | `set_updated_at` | invoker |
| `branch_delivery_areas` | `signal_area_change` | `signal_area_change` | DEFINER |
| `branch_working_hours` | `set_branch_working_hours_updated_at` | `set_updated_at` | invoker |
| `branch_delivery_events` | `admin_push_enqueue_delivery` | `admin_push_enqueue_delivery` | DEFINER |
| `branch_modifier_availability` | `emit_modifier_availability_event` | `emit_modifier_availability_event` | DEFINER |
| `branch_modifier_availability` | `normalize_modifier_availability` | `normalize_modifier_availability` | DEFINER |
| `branch_modifier_availability` | `set_branch_modifier_availability_updated_at` | `set_updated_at` | invoker |
| `branch_modifier_availability` | `signal_modifier_availability_change` | `signal_modifier_availability_change` | DEFINER |
| `product_variants` | `audit_admin_action` | `audit_admin_table_change` | DEFINER |
| `product_variants` | `set_product_variants_updated_at` | `set_updated_at` | invoker |
| `comp_members` | `set_comp_members_updated_at` | `set_updated_at` | invoker |
| `loyalty_multipliers` | `set_loyalty_multipliers_updated_at` | `set_updated_at` | invoker |
| `branch_variant_availability` | `emit_variant_availability_event` | `emit_variant_availability_event` | DEFINER |
| `branch_variant_availability` | `normalize_variant_availability` | `normalize_variant_availability` | DEFINER |
| `branch_variant_availability` | `set_branch_variant_availability_updated_at` | `set_updated_at` | invoker |
| `branch_variant_availability` | `signal_variant_availability_change` | `signal_variant_availability_change` | DEFINER |
| `admin_push_subscriptions` | `set_admin_push_subscriptions_updated_at` | `set_updated_at` | invoker |
| `admin_push_outbox` | `set_admin_push_outbox_updated_at` | `set_updated_at` | invoker |
| `order_status_audit` | `append_only_rows` | `audit_rows_are_append_only` | invoker |
| `order_status_audit` | `append_only_truncate` | `audit_rows_are_append_only` | invoker |
| `admin_action_audit` | `append_only_rows` | `audit_rows_are_append_only` | invoker |
| `admin_action_audit` | `append_only_truncate` | `audit_rows_are_append_only` | invoker |

## Functions: pg_cron jobs

| # | Job | Schedule | Command | Target's reach |
| --- | --- | --- | --- | --- |
| 1 | `account-deletion-processor` | every minute | `select public.invoke_account_deletion_processor();` | `net.http_post` to the project URL in Vault `account_deletion_project_url`, secret from Vault `account_deletion_process_secret` |
| 2 | `lazywait-sync` | every minute | `select public.invoke_lazywait_sync_processor();` | writes `lazywait_sync_requests`; reads `net._http_response`; `net.http_post` to Vault `lazywait_sync_project_url` + `/functions/v1/lazywait-sync` with header `x-sync-secret` = `integration_settings.secret_config->>'sync_trigger_secret'` |
| 3 | `order-integrity-watchdog` | every 2 min | `select public.order_integrity_watchdog();` | writes `order_integrity_incidents`, `order_integrity_runs`, `order_integrity_alert_outbox`; no outbound |
| 4 | `operations-alerts-evaluator` | every 5 min | `select public.operations_alerts_evaluate();` | writes `operations_alert_events`, `_runs`, `_settings`, `_state`; no outbound |
| 5 | `operations-digest-generator` | hourly | `select public.operations_digest_generate();` | writes `operations_alert_outbox`, `operations_alert_runs`, `operations_digest_runs`; no outbound |
| 6 | `payment-refund-worker` | every 5 min | `select public.invoke_payment_refund_processor();` | calls `expire_stale_order_refund_claims`; `net.http_post` to Vault `lazywait_sync_project_url` (the same project URL secret) with `secret_config->>'refund_trigger_secret'` |
| 7 | `branch-availability-sweep` | every minute | `select public.branch_availability_sweep();` | writes `branches`, `branch_delivery_areas`, `branch_*_availability`, `branch_availability_runs`; no outbound |
| 8 | `operations-alert-dispatch` | every 5 min | `select public.invoke_operations_alert_dispatch();` | `net.http_post` to Vault `operations_alert_dispatch_project_url`, secret Vault `operations_alert_dispatch_secret` |
| 9 | `loyalty-expiry` | daily 00:20 | `select public.run_loyalty_expiry();` | writes `app_settings`, `loyalty_transactions`, `profiles` (balances); no outbound |
| 10 | `otp-retention-sweep` | daily 00:40 | `select public.purge_expired_otp_records();` | deletes from `otp_challenges`, `otp_send_reservations`; no outbound |
| 11 | `admin-push-dispatch` | every minute | `select public.invoke_admin_push_dispatch();` | writes `admin_push_outbox`; `net.http_post` to Vault `admin_push_dispatch_project_url`, secret Vault `admin_push_dispatch_secret` |
| 12 | `operational-history-prune` | daily 01:10 | `select public.prune_operational_run_history();` | deletes from `operations_alert_runs`, `order_integrity_runs`; no outbound |

- **Who they run as.** Each job runs as the role in `cron.job.username`. On the
  clone that is the role that applied the chain (`root`, the harness's
  superuser), because the harness stub `cron.schedule` (`bootstrap.sql:282`)
  records the current user. In Production it is whichever role ran each
  migration's `cron.schedule`; that is a live read and **unknown** here. All
  twelve targets are SECURITY DEFINER owned by the chain owner, so they run
  with owner rights (RLS bypassed) whichever role the job uses.
- **Who can add or change a job.** On the clone `anon` and `authenticated`
  have no USAGE on schema `cron` (`has_schema_privilege` false); only
  `postgres` and `service_role` were granted it by the harness
  (`bootstrap.sql:317`). Production's pg_cron grants are not modelled by the
  harness and are **unknown** here.
- **Outbound paths from the database.** The five `invoke_*` drivers are the
  only functions that call `net.http_post`. Every destination URL comes from
  Vault (`select decrypted_secret … where name = '<…>_project_url'`), not from
  a column a console user edits, and every one posts to this project's own
  Edge Functions. All five are `service_role` only. No function calls the
  Lazywait, Moyasar, Meta or SMTP hosts directly; the database's
  ability to reach those hosts with the keys in `integration_settings` is a
  property of a SQL session holding `net.http_post`, which is X07's subject.
- **`net` and `vault` grants on the clone are harness stubs**
  (`bootstrap.sql:336-355`, `:497-532`): only `postgres` and `service_role`
  have USAGE on `net`; no client role has USAGE on `vault`. Production values
  are **unknown** here.

## Functions: full matrix

One row per function signature. Columns: security (`DEFINER` or `invoker`);
pinned `search_path`; EXECUTE held by PUBLIC, `anon`, `authenticated`
(`auth`), `service_role` (`svc`) from `has_function_privilege` (PUBLIC from
`aclexplode`), `Y` or `-`; gate markers found in the body; and the NULL-argument
sweep outcome for anon / customer A / branch-1 operator / call centre /
accountant aal2 / admin aal1 / admin aal2 / service_role (`42804` on a
trigger function is the `FROM`-clause refusal; see Trigger functions). The 13
rows in schemas `auth`, `cron`, `net`, `storage` and `vault` are the harness's
stubs of Supabase-owned schemas, listed for completeness; they are not the
Production objects and were not swept. `auth.uid()` is shown as restored in
Method step 1.

| # | Function (identity arguments) | Returns | Sec | search_path | PUBLIC | anon | auth | svc | Gate | Sweep anon/cust/bop/cc/acct2/adm1/adm2/svc |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | `auth.email()` | text | invoker | none | Y | Y | Y | Y | harness stub (not the Production object) | n/a |
| 2 | `auth.jwt()` | jsonb | invoker | none | Y | Y | Y | Y | harness stub (not the Production object) | n/a |
| 3 | `auth.role()` | text | invoker | none | Y | Y | Y | Y | harness stub (not the Production object) | n/a |
| 4 | `auth.uid()` | uuid | invoker | none | Y | Y | Y | Y | harness stub (not the Production object) | n/a |
| 5 | `cron.schedule(job_name text, schedule text, command text)` | bigint | invoker | none | Y | Y | Y | Y | harness stub (not the Production object) | n/a |
| 6 | `cron.unschedule(job_id bigint)` | boolean | invoker | none | Y | Y | Y | Y | harness stub (not the Production object) | n/a |
| 7 | `cron.unschedule(job_name text)` | boolean | invoker | none | Y | Y | Y | Y | harness stub (not the Production object) | n/a |
| 8 | `net.http_post(url text, body jsonb, params jsonb, headers jsonb, timeout_milliseconds integer)` | bigint | invoker | none | Y | Y | Y | Y | harness stub (not the Production object) | n/a |
| 9 | `public.aal_claim_satisfies_staff_mfa(p_aal text)` | boolean | invoker | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 10 | `public.address_description_is_usable(p_description text)` | boolean | invoker | public, pg_temp | Y | Y | Y | Y | none (no caller check in body) | OK/OK/OK/OK/OK/OK/OK/OK |
| 11 | `public.adjust_loyalty_points(p_customer_id uuid, p_delta integer, p_reason text)` | profiles | DEFINER | public | - | - | Y | Y | is_admin auth.uid | 42501/42501/42501/42501/42501/42501/P0001/42501 |
| 12 | `public.admin_add_delivery_area(p_branch_id uuid, p_name_ar text, p_name_en text)` | jsonb | DEFINER | public | - | - | Y | Y | is_admin | 42501/42501/42501/42501/42501/42501/22004/42501 |
| 13 | `public.admin_clear_staff_branch(p_user_id uuid)` | jsonb | DEFINER | public | - | - | Y | Y | is_admin | 42501/42501/42501/42501/42501/42501/22004/42501 |
| 14 | `public.admin_coupon_usage_counts()` | jsonb | DEFINER | public | - | - | Y | Y | is_admin | 42501/42501/42501/42501/42501/42501/OK/42501 |
| 15 | `public.admin_delete_branch_reference(p_entry_id uuid)` | jsonb | DEFINER | public | - | - | Y | Y | is_admin VAULT | 42501/42501/42501/42501/42501/42501/22004/42501 |
| 16 | `public.admin_delete_delivery_area(p_area_id uuid)` | jsonb | DEFINER | public | - | - | Y | Y | is_admin | 42501/42501/42501/42501/42501/42501/22004/42501 |
| 17 | `public.admin_lazywait_sync_monitor(p_limit integer)` | jsonb | DEFINER | public | - | - | Y | Y | is_staff | 42501/42501/42501/42501/OK/42501/OK/42501 |
| 18 | `public.admin_list_comp_member_audit(p_limit integer)` | record | DEFINER | public | - | - | Y | Y | is_admin | 42501/42501/42501/42501/42501/42501/OK/42501 |
| 19 | `public.admin_list_comp_members()` | record | DEFINER | public | - | - | Y | Y | is_admin | 42501/42501/42501/42501/42501/42501/OK/42501 |
| 20 | `public.admin_list_orders(p_limit integer)` | jsonb | DEFINER | public | - | - | Y | Y | is_staff | 42501/42501/42501/42501/OK/42501/OK/42501 |
| 21 | `public.admin_list_orders_for_range(p_from timestamp with time zone, p_to timestamp with time zone, p_branch uuid, p_max_rows integer)` | jsonb | DEFINER | public | - | - | Y | Y | is_staff | 42501/42501/42501/42501/22004/42501/22004/42501 |
| 22 | `public.admin_list_orders_with_items(p_limit integer)` | jsonb | DEFINER | public | - | - | Y | Y | is_staff | 42501/42501/42501/42501/OK/42501/OK/42501 |
| 23 | `public.admin_list_role_change_audit(p_limit integer)` | jsonb | DEFINER | public | - | - | Y | Y | is_admin | 42501/42501/42501/42501/42501/42501/OK/42501 |
| 24 | `public.admin_list_staff()` | jsonb | DEFINER | public | - | - | Y | Y | is_admin | 42501/42501/42501/42501/42501/42501/OK/42501 |
| 25 | `public.admin_loyalty_stats()` | jsonb | DEFINER | public | - | - | Y | Y | is_staff | 42501/42501/42501/42501/OK/42501/OK/42501 |
| 26 | `public.admin_order_stats()` | jsonb | DEFINER | public | - | - | Y | Y | is_staff | 42501/42501/42501/42501/OK/42501/OK/42501 |
| 27 | `public.admin_push_availability_copy(p_branch_id uuid, p_product_id uuid, p_variant_id uuid, p_minutes integer)` | jsonb | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 28 | `public.admin_push_delivery_copy(p_branch_id uuid, p_minutes integer)` | jsonb | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 29 | `public.admin_push_duration_ar(p_minutes integer)` | text | invoker | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 30 | `public.admin_push_duration_en(p_minutes integer)` | text | invoker | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 31 | `public.admin_push_enqueue_availability()` | trigger | DEFINER | public | - | - | - | Y | trigger only (direct call refused) | 42804/42804/42804/42804/42804/42804/42804/42804 |
| 32 | `public.admin_push_enqueue_delivery()` | trigger | DEFINER | public | - | - | - | Y | trigger only (direct call refused) | 42804/42804/42804/42804/42804/42804/42804/42804 |
| 33 | `public.admin_push_state(p_endpoint text)` | jsonb | DEFINER | public | - | - | Y | Y | is_admin auth.uid | 42501/42501/42501/42501/42501/42501/OK/42501 |
| 34 | `public.admin_search_role_candidates(p_query text, p_limit integer)` | jsonb | DEFINER | public | - | - | Y | Y | is_admin | 42501/42501/42501/42501/42501/42501/22023/42501 |
| 35 | `public.admin_set_comp_member(p_user_id uuid, p_active boolean, p_reason text, p_phone text)` | jsonb | DEFINER | public | - | - | Y | Y | is_admin auth.uid | 42501/42501/42501/42501/42501/42501/22023/42501 |
| 36 | `public.admin_set_order_status(p_order_id uuid, p_status order_status)` | void | DEFINER | public | - | - | Y | Y | is_admin auth.uid | 42501/42501/42501/42501/42501/42501/P0002/42501 |
| 37 | `public.admin_set_staff_branch(p_user_id uuid, p_branch_id uuid)` | jsonb | DEFINER | public | - | - | Y | Y | is_admin auth.uid | 42501/42501/42501/42501/42501/42501/22004/42501 |
| 38 | `public.admin_set_user_role(p_user_id uuid, p_role user_role, p_reason text)` | jsonb | DEFINER | public | - | - | Y | Y | is_admin auth.uid | 42501/42501/42501/42501/42501/42501/22004/42501 |
| 39 | `public.admin_update_delivery_area(p_area_id uuid, p_name_ar text, p_name_en text, p_sort_order integer)` | jsonb | DEFINER | public | - | - | Y | Y | is_admin | 42501/42501/42501/42501/42501/42501/22004/42501 |
| 40 | `public.admin_upsert_branch_reference(p_branch_id uuid, p_kind text, p_label_en text, p_label_ar text, p_value text, p_entry_id uuid, p_sort_order integer)` | jsonb | DEFINER | public | - | - | Y | Y | is_admin auth.uid VAULT | 42501/42501/42501/42501/42501/42501/22004/42501 |
| 41 | `public.admin_upsert_branch_working_hours(p_branch_id uuid, p_days jsonb)` | jsonb | DEFINER | public | - | - | Y | Y | is_admin | 42501/42501/42501/42501/42501/42501/22004/42501 |
| 42 | `public.anonymize_account_data(p_user_id uuid)` | jsonb | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/22004 |
| 43 | `public.assert_order_item_modifier_contract(p_order_item_id uuid)` | void | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/22004 |
| 44 | `public.audit_admin_table_change()` | trigger | DEFINER | public | - | - | - | Y | trigger only (direct call refused); body: auth.uid | 42804/42804/42804/42804/42804/42804/42804/42804 |
| 45 | `public.audit_order_status_change()` | trigger | DEFINER | public | - | - | - | Y | trigger only (direct call refused); body: auth.uid | 42804/42804/42804/42804/42804/42804/42804/42804 |
| 46 | `public.audit_rows_are_append_only()` | trigger | invoker | public | - | - | - | Y | trigger only (direct call refused) | 42804/42804/42804/42804/42804/42804/42804/42804 |
| 47 | `public.begin_checkout_session(p_branch_id uuid, p_order_type order_type, p_items jsonb, p_address_id uuid, p_coupon_code text, p_notes text, p_loyalty_points integer, p_idempotency_key uuid)` | checkout_sessions | DEFINER | public | - | - | Y | Y | auth.uid | 42501/P0001/P0001/P0001/P0001/P0001/P0001/28000 |
| 48 | `public.begin_lazywait_create_attempt(p_order_id uuid, p_attempt_token text)` | text | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/22004 |
| 49 | `public.begin_payment_attempt(p_order_id uuid, p_provider text, p_mode text, p_expiry_minutes integer)` | record | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/P0001 |
| 50 | `public.begin_session_attempt(p_session_id uuid, p_provider text, p_mode text, p_expiry_minutes integer)` | record | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/P0001 |
| 51 | `public.branch_availability_sweep()` | bigint | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 52 | `public.branch_reference_reveal(p_entry_id uuid)` | jsonb | DEFINER | public | - | - | Y | Y | is_admin is_branch_operator auth.uid VAULT | 42501/22004/22004/22004/22004/22004/22004/22004 |
| 53 | `public.caller_can_read_order(p_order_id uuid)` | boolean | DEFINER | public | - | - | Y | Y | is_staff auth.uid | 42501/OK/OK/OK/OK/OK/OK/OK |
| 54 | `public.cancel_branch_delivery_request(p_request_id uuid)` | jsonb | DEFINER | public | - | - | Y | Y | is_admin is_branch_operator auth.uid | 42501/22004/22004/22004/22004/22004/22004/22004 |
| 55 | `public.claim_admin_push_notifications(p_claim_token uuid, p_limit integer, p_max_attempts integer)` | record | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 56 | `public.claim_comp_membership(p_user_id uuid, p_phone text)` | boolean | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 57 | `public.claim_due_account_deletions(p_limit integer, p_lease_seconds integer)` | account_deletion_requests | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 58 | `public.claim_lazywait_sync_batch(p_limit integer)` | orders | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 59 | `public.claim_lazywait_sync_one(p_order_id uuid)` | orders | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 60 | `public.claim_operations_alert_emails(p_claim_token uuid, p_limit integer, p_lease_minutes integer, p_max_attempts integer)` | record | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/P0001 |
| 61 | `public.claim_order_refund(p_claim_token text, p_exclude_refund_ids uuid[])` | record | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/22004 |
| 62 | `public.claim_pos_sync_notification(p_order_id uuid, p_status text, p_claim_token text)` | text | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/22004 |
| 63 | `public.clear_branch_delivery_pause(p_branch_id uuid)` | jsonb | DEFINER | public | - | - | Y | Y | is_admin is_call_center | 42501/42501/42501/22004/42501/42501/22004/42501 |
| 64 | `public.clear_branch_delivery_zone(p_branch_id uuid)` | void | DEFINER | public | - | - | Y | Y | is_admin auth.uid | 42501/42501/42501/42501/42501/42501/OK/42501 |
| 65 | `public.clear_delivery_area_disabled(p_area_id uuid)` | jsonb | DEFINER | public | - | - | Y | Y | is_admin is_call_center | 42501/42501/42501/22004/42501/42501/22004/42501 |
| 66 | `public.clear_lazywait_mapping(p_entity text, p_local_id uuid)` | void | DEFINER | public | - | - | Y | Y | is_admin | 42501/42501/42501/42501/42501/42501/22023/42501 |
| 67 | `public.clear_modifier_snooze(p_branch_id uuid, p_modifier_id uuid)` | jsonb | DEFINER | public | - | - | Y | Y | is_admin is_branch_operator | 42501/42501/42501/42501/42501/42501/22004/42501 |
| 68 | `public.clear_product_snooze(p_branch_id uuid, p_product_id uuid)` | jsonb | DEFINER | public | - | - | Y | Y | is_admin is_branch_operator | 42501/42501/42501/42501/42501/42501/22004/42501 |
| 69 | `public.clear_variant_snooze(p_branch_id uuid, p_variant_id uuid)` | jsonb | DEFINER | public | - | - | Y | Y | is_admin is_branch_operator | 42501/42501/42501/42501/42501/42501/22004/42501 |
| 70 | `public.compute_campaign_discount(p_code text, p_campaign_id uuid, p_subtotal numeric, p_delivery_fee numeric, p_branch_id uuid)` | record | DEFINER | public | - | - | Y | Y | auth.uid | 42501/OK/OK/OK/OK/OK/OK/OK |
| 71 | `public.compute_order_snapshot(p_customer uuid, p_branch_id uuid, p_order_type order_type, p_items jsonb, p_address_id uuid, p_coupon_code text, p_loyalty_points integer)` | jsonb | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/P0001 |
| 72 | `public.confirm_order_payment(p_order_id uuid, p_provider text, p_provider_ref text, p_amount numeric, p_raw jsonb)` | orders | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/P0001 |
| 73 | `public.create_account_deletion_request(p_user_id uuid, p_method text)` | account_deletion_requests | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/22004 |
| 74 | `public.current_app_role()` | user_role | DEFINER | public | - | - | - | Y | grant: service_role only; body: auth.uid | 42501/42501/42501/42501/42501/42501/42501/OK |
| 75 | `public.current_staff_branch_id()` | uuid | DEFINER | public | - | - | Y | Y | auth.uid | 42501/OK/OK/OK/OK/OK/OK/OK |
| 76 | `public.customer_manual_pos_resend_eligibility(p_sync_state text, p_ref text, p_blocked_reason text, p_marker_at timestamp with time zone, p_retry_count integer, p_payment_method text, p_payment_status text, p_refund_state text)` | text | invoker | public | - | - | Y | Y | none (no caller check in body) | 42501/OK/OK/OK/OK/OK/OK/OK |
| 77 | `public.customer_order_state(p_order_type text, p_payment_method text, p_payment_status text, p_sync_state text, p_ref text, p_blocked_reason text, p_next_attempt_at timestamp with time zone, p_marker_at timestamp with time zone, p_retry_count integer, p_refund_state text)` | text | invoker | public | - | - | Y | Y | none (no caller check in body) | 42501/OK/OK/OK/OK/OK/OK/OK |
| 78 | `public.customer_pos_resend_eligibility(p_sync_state text, p_ref text, p_blocked_reason text, p_next_attempt_at timestamp with time zone, p_marker_at timestamp with time zone, p_retry_count integer, p_payment_method text, p_payment_status text, p_refund_state text)` | text | invoker | public | - | - | Y | Y | none (no caller check in body) | 42501/OK/OK/OK/OK/OK/OK/OK |
| 79 | `public.customer_pos_resend_limit()` | integer | invoker | public | - | - | Y | Y | none (no caller check in body) | 42501/OK/OK/OK/OK/OK/OK/OK |
| 80 | `public.customer_pos_resend_window()` | interval | invoker | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 81 | `public.customer_push_device_counts()` | jsonb | DEFINER | public | - | - | Y | Y | is_admin | 42501/42501/42501/42501/42501/42501/OK/42501 |
| 82 | `public.deactivate_push_device(p_token text)` | void | DEFINER | public | - | - | Y | Y | auth.uid | 42501/OK/OK/OK/OK/OK/OK/P0001 |
| 83 | `public.delete_admin_push_subscription(p_endpoint text)` | void | DEFINER | public | - | - | Y | Y | is_admin auth.uid | 42501/42501/42501/42501/42501/42501/OK/42501 |
| 84 | `public.emit_branch_availability_event()` | trigger | DEFINER | public | - | - | - | Y | trigger only (direct call refused); body: auth.uid | 42804/42804/42804/42804/42804/42804/42804/42804 |
| 85 | `public.emit_branch_delivery_event()` | trigger | DEFINER | public | - | - | - | Y | trigger only (direct call refused); body: auth.uid | 42804/42804/42804/42804/42804/42804/42804/42804 |
| 86 | `public.emit_delivery_area_event()` | trigger | DEFINER | public | - | - | - | Y | trigger only (direct call refused); body: auth.uid | 42804/42804/42804/42804/42804/42804/42804/42804 |
| 87 | `public.emit_modifier_availability_event()` | trigger | DEFINER | public | - | - | - | Y | trigger only (direct call refused); body: auth.uid | 42804/42804/42804/42804/42804/42804/42804/42804 |
| 88 | `public.emit_ops_change_event(p_branch_id uuid, p_kind text)` | void | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/23502 |
| 89 | `public.emit_order_change_event()` | trigger | DEFINER | public | - | - | - | Y | trigger only (direct call refused) | 42804/42804/42804/42804/42804/42804/42804/42804 |
| 90 | `public.emit_variant_availability_event()` | trigger | DEFINER | public | - | - | - | Y | trigger only (direct call refused); body: auth.uid | 42804/42804/42804/42804/42804/42804/42804/42804 |
| 91 | `public.enforce_account_deletion_lock()` | trigger | DEFINER | public | - | - | - | Y | trigger only (direct call refused) | 42804/42804/42804/42804/42804/42804/42804/42804 |
| 92 | `public.enforce_address_bounds()` | trigger | invoker | public, pg_temp | - | - | - | Y | trigger only (direct call refused) | 42804/42804/42804/42804/42804/42804/42804/42804 |
| 93 | `public.enforce_address_description()` | trigger | invoker | public, pg_temp | Y | Y | Y | Y | trigger only (direct call refused) | 42804/42804/42804/42804/42804/42804/42804/42804 |
| 94 | `public.enforce_customer_manual_resend_limit()` | trigger | invoker | public | Y | Y | Y | Y | trigger only (direct call refused) | 42804/42804/42804/42804/42804/42804/42804/42804 |
| 95 | `public.enforce_new_order_item_modifier_contract()` | trigger | DEFINER | public | - | - | - | Y | trigger only (direct call refused) | 42804/42804/42804/42804/42804/42804/42804/42804 |
| 96 | `public.enforce_order_item_note()` | trigger | invoker | public, pg_temp | - | - | - | Y | trigger only (direct call refused) | 42804/42804/42804/42804/42804/42804/42804/42804 |
| 97 | `public.enforce_order_note()` | trigger | invoker | public, pg_temp | - | - | - | Y | trigger only (direct call refused) | 42804/42804/42804/42804/42804/42804/42804/42804 |
| 98 | `public.enforce_profile_text_bounds()` | trigger | invoker | public, pg_temp | - | - | - | Y | trigger only (direct call refused) | 42804/42804/42804/42804/42804/42804/42804/42804 |
| 99 | `public.enforce_refund_state_transition()` | trigger | invoker | public | Y | Y | Y | Y | trigger only (direct call refused) | 42804/42804/42804/42804/42804/42804/42804/42804 |
| 100 | `public.enforce_single_default_address()` | trigger | invoker | public, pg_temp | Y | Y | Y | Y | trigger only (direct call refused) | 42804/42804/42804/42804/42804/42804/42804/42804 |
| 101 | `public.expire_stale_order_refund_claims(p_stale_after interval)` | integer | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 102 | `public.export_my_data()` | jsonb | DEFINER | public | - | - | Y | Y | auth.uid | 42501/OK/OK/OK/OK/OK/OK/42501 |
| 103 | `public.finalize_admin_push_notification(p_id bigint, p_claim_token uuid, p_status text, p_error_safe text, p_max_attempts integer)` | boolean | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 104 | `public.finalize_checkout_session(p_session_id uuid, p_provider text, p_provider_ref text, p_amount numeric, p_currency text, p_raw jsonb, p_card_scheme text, p_card_last4 text)` | orders | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/P0001 |
| 105 | `public.finalize_operations_alert_email(p_id uuid, p_claim_token uuid, p_status text, p_error_safe text)` | text | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 106 | `public.finalize_order_refund(p_refund_id uuid, p_claim_token text, p_status text, p_provider_ref text, p_failure_code text, p_error_safe text)` | boolean | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 107 | `public.finalize_pos_sync_notification(p_order_id uuid, p_status text, p_claim_token text, p_send_status text, p_targeted integer, p_sent integer, p_failed integer, p_deactivated integer)` | boolean | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 108 | `public.guard_address_delete_live_checkout()` | trigger | invoker | public, pg_temp | Y | Y | Y | Y | trigger only (direct call refused) | 42804/42804/42804/42804/42804/42804/42804/42804 |
| 109 | `public.guard_used_coupon_identity()` | trigger | DEFINER | public | - | - | - | Y | trigger only (direct call refused) | 42804/42804/42804/42804/42804/42804/42804/42804 |
| 110 | `public.handle_auth_user_phone_confirmed()` | trigger | DEFINER | public | - | - | - | Y | trigger only (direct call refused) | 42804/42804/42804/42804/42804/42804/42804/42804 |
| 111 | `public.handle_new_user()` | trigger | DEFINER | public | Y | Y | Y | Y | trigger only (direct call refused) | 42804/42804/42804/42804/42804/42804/42804/42804 |
| 112 | `public.has_active_account_deletion(p_user_id uuid)` | boolean | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 113 | `public.import_lazywait_addon_groups()` | jsonb | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 114 | `public.import_lazywait_catalog()` | jsonb | DEFINER | public | - | - | Y | Y | is_admin | 42501/42501/42501/42501/42501/42501/OK/42501 |
| 115 | `public.insert_order_from_snapshot(p_customer uuid, p_snapshot jsonb, p_payment_method text, p_payment_status text, p_idempotency_key uuid, p_payment_provider text)` | orders | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/23502 |
| 116 | `public.invoke_account_deletion_processor()` | bigint | DEFINER | public, vault, extensions, net | - | - | - | Y | grant: service_role only; body: NET VAULT | 42501/42501/42501/42501/42501/42501/42501/P0001 |
| 117 | `public.invoke_admin_push_dispatch()` | bigint | DEFINER | public | - | - | - | Y | grant: service_role only; body: NET VAULT | 42501/42501/42501/42501/42501/42501/42501/OK |
| 118 | `public.invoke_lazywait_sync_processor()` | bigint | DEFINER | public, vault, extensions, net | - | - | - | Y | grant: service_role only; body: NET VAULT SECRET_CONFIG | 42501/42501/42501/42501/42501/42501/42501/OK |
| 119 | `public.invoke_operations_alert_dispatch()` | bigint | DEFINER | public | - | - | - | Y | grant: service_role only; body: NET VAULT | 42501/42501/42501/42501/42501/42501/42501/OK |
| 120 | `public.invoke_payment_refund_processor()` | bigint | DEFINER | public, vault, extensions, net | - | - | - | Y | grant: service_role only; body: NET VAULT SECRET_CONFIG | 42501/42501/42501/42501/42501/42501/42501/OK |
| 121 | `public.is_admin()` | boolean | DEFINER | public | - | - | Y | Y | aal2 | 42501/OK/OK/OK/OK/OK/OK/OK |
| 122 | `public.is_branch_operator(p_branch_id uuid)` | boolean | DEFINER | public | - | - | Y | Y | auth.uid | 42501/OK/OK/OK/OK/OK/OK/OK |
| 123 | `public.is_call_center()` | boolean | DEFINER | public | - | - | Y | Y | none (no caller check in body) | 42501/OK/OK/OK/OK/OK/OK/OK |
| 124 | `public.is_ops_operator(p_branch_id uuid)` | boolean | DEFINER | public | - | - | Y | Y | is_admin is_branch_operator is_call_center | 42501/OK/OK/OK/OK/OK/OK/OK |
| 125 | `public.is_staff()` | boolean | DEFINER | public | - | - | Y | Y | aal2 | 42501/OK/OK/OK/OK/OK/OK/OK |
| 126 | `public.jwt_has_aal2()` | boolean | invoker | public | - | - | - | Y | grant: service_role only; body: aal2 | 42501/42501/42501/42501/42501/42501/42501/OK |
| 127 | `public.lazywait_mapping_status()` | jsonb | DEFINER | public | - | - | Y | Y | is_staff SECRET_CONFIG | 42501/42501/42501/42501/OK/42501/OK/42501 |
| 128 | `public.lazywait_pos_ref_is_usable(p_ref text)` | boolean | invoker | public | - | - | Y | Y | none (no caller check in body) | 42501/OK/OK/OK/OK/OK/OK/OK |
| 129 | `public.lazywait_requeue_eligibility(p_state text, p_ref text, p_deadline_at timestamp with time zone, p_attempt_count integer, p_marker_at timestamp with time zone, p_order_type text, p_blocked_reason text)` | text | invoker | public | - | - | Y | Y | none (no caller check in body) | 42501/OK/OK/OK/OK/OK/OK/OK |
| 130 | `public.lazywait_sync_health_summary()` | jsonb | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 131 | `public.list_failed_order_refunds(p_limit integer)` | jsonb | DEFINER | public | - | - | Y | Y | is_admin | 42501/42501/42501/42501/42501/42501/OK/42501 |
| 132 | `public.list_integration_settings()` | record | DEFINER | public | - | - | Y | Y | is_admin SECRET_CONFIG | 42501/42501/42501/42501/42501/42501/OK/42501 |
| 133 | `public.list_payments_needing_attention(p_limit integer)` | jsonb | DEFINER | public | - | - | Y | Y | is_admin | 42501/42501/42501/42501/42501/42501/OK/42501 |
| 134 | `public.list_pos_confirmation_required(p_limit integer)` | jsonb | DEFINER | public | - | - | Y | Y | is_admin | 42501/42501/42501/42501/42501/42501/OK/42501 |
| 135 | `public.loyalty_multiplier_for(p_product uuid, p_category uuid, p_branch uuid, p_at timestamp with time zone)` | numeric | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 136 | `public.loyalty_next_expiry_on(p_after date, p_month integer, p_day integer, p_period integer)` | date | invoker | public | Y | Y | Y | Y | none (no caller check in body) | OK/OK/OK/OK/OK/OK/OK/OK |
| 137 | `public.loyalty_safe_reason(p_type text, p_order_id uuid, p_reason text)` | text | invoker | public | - | - | Y | Y | none (no caller check in body) | 42501/OK/OK/OK/OK/OK/OK/OK |
| 138 | `public.mark_phone_verified(p_user_id uuid, p_phone text)` | void | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 139 | `public.normalize_branch_availability()` | trigger | DEFINER | public | - | - | - | Y | trigger only (direct call refused) | 42804/42804/42804/42804/42804/42804/42804/42804 |
| 140 | `public.normalize_branch_delivery_pause()` | trigger | DEFINER | public | - | - | - | Y | trigger only (direct call refused) | 42804/42804/42804/42804/42804/42804/42804/42804 |
| 141 | `public.normalize_delivery_area()` | trigger | DEFINER | public | - | - | - | Y | trigger only (direct call refused) | 42804/42804/42804/42804/42804/42804/42804/42804 |
| 142 | `public.normalize_known_pos_failure_for_manual_resend()` | trigger | invoker | public | Y | Y | Y | Y | trigger only (direct call refused) | 42804/42804/42804/42804/42804/42804/42804/42804 |
| 143 | `public.normalize_ksa_e164(p_input text)` | text | invoker | public, pg_temp | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 144 | `public.normalize_manual_pos_sync_notification()` | trigger | invoker | public | Y | Y | Y | Y | trigger only (direct call refused) | 42804/42804/42804/42804/42804/42804/42804/42804 |
| 145 | `public.normalize_modifier_availability()` | trigger | DEFINER | public | - | - | - | Y | trigger only (direct call refused) | 42804/42804/42804/42804/42804/42804/42804/42804 |
| 146 | `public.normalize_variant_availability()` | trigger | DEFINER | public | - | - | - | Y | trigger only (direct call refused) | 42804/42804/42804/42804/42804/42804/42804/42804 |
| 147 | `public.open_order_refund_record()` | trigger | DEFINER | public | - | - | - | Y | trigger only (direct call refused) | 42804/42804/42804/42804/42804/42804/42804/42804 |
| 148 | `public.operations_alert_settings_get()` | jsonb | DEFINER | public | - | - | Y | Y | is_staff | 42501/42501/42501/42501/OK/42501/OK/42501 |
| 149 | `public.operations_alert_settings_safe(p operations_alert_settings)` | jsonb | invoker | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 150 | `public.operations_alert_settings_update(p_patch jsonb)` | jsonb | DEFINER | public | - | - | Y | Y | is_admin auth.uid | 42501/42501/42501/42501/42501/42501/P0001/42501 |
| 151 | `public.operations_alert_timeline(p_alert_id uuid)` | jsonb | DEFINER | public | - | - | Y | Y | is_staff | 42501/42501/42501/42501/P0001/42501/P0001/42501 |
| 152 | `public.operations_alerts_admin_summary()` | jsonb | DEFINER | public | - | - | Y | Y | is_staff | 42501/42501/42501/42501/OK/42501/OK/42501 |
| 153 | `public.operations_alerts_apply_rollup_correlation(p_snapshot jsonb, p_conditions jsonb)` | jsonb | invoker | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 154 | `public.operations_alerts_derive(p_snapshot jsonb, p_settings jsonb)` | jsonb | invoker | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 155 | `public.operations_alerts_derive_pre_stranded(p_snapshot jsonb, p_settings jsonb)` | jsonb | invoker | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 156 | `public.operations_alerts_dispatch_recipients()` | text | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 157 | `public.operations_alerts_evaluate()` | jsonb | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 158 | `public.operations_alerts_list(p_status text, p_severity text, p_subsystem text, p_limit integer)` | jsonb | DEFINER | public | - | - | Y | Y | is_staff | 42501/42501/42501/42501/OK/42501/OK/42501 |
| 159 | `public.operations_alerts_outbox_for_event(p_event_id uuid, p_event_type text, p_subsystem text, p_condition_code text, p_severity text)` | integer | invoker | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/23502 |
| 160 | `public.operations_alerts_render_event(p_event_type text, p_language text, p_subsystem text, p_condition_code text, p_severity text)` | jsonb | invoker | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 161 | `public.operations_alerts_safe_bool(p jsonb, p_key text)` | boolean | invoker | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 162 | `public.operations_alerts_safe_int(p jsonb, p_key text)` | integer | invoker | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 163 | `public.operations_alerts_sanitize_evidence(p jsonb)` | jsonb | invoker | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 164 | `public.operations_alerts_state_label(p_state text, p_language text)` | text | invoker | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 165 | `public.operations_digest_build(p_language text, p_period_start timestamp with time zone, p_period_end timestamp with time zone, p_digest_date date, p_timezone text, p_preview boolean)` | jsonb | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 166 | `public.operations_digest_generate(p_as_of timestamp with time zone)` | jsonb | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 167 | `public.operations_digest_list(p_limit integer)` | jsonb | DEFINER | public | - | - | Y | Y | is_staff | 42501/42501/42501/42501/OK/42501/OK/42501 |
| 168 | `public.operations_digest_preview(p_language text)` | jsonb | DEFINER | public | - | - | Y | Y | is_staff | 42501/42501/42501/42501/OK/42501/OK/42501 |
| 169 | `public.operations_health_overall_state(p_lazywait text, p_order_integrity text, p_account_deletion text, p_database_jobs text)` | text | invoker | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 170 | `public.operations_health_overall_state(p_lazywait text, p_order_integrity text, p_account_deletion text, p_database_jobs text, p_order_flow text)` | text | invoker | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 171 | `public.operations_health_snapshot_internal()` | jsonb | DEFINER | public | - | - | - | Y | grant: service_role only; body: SECRET_CONFIG | 42501/42501/42501/42501/42501/42501/42501/OK |
| 172 | `public.operations_health_summary()` | jsonb | DEFINER | public | - | - | Y | Y | is_staff | 42501/42501/42501/42501/OK/42501/OK/42501 |
| 173 | `public.order_integrity_acknowledge_incident(p_incident_id uuid, p_note text)` | jsonb | DEFINER | public | - | - | Y | Y | is_admin auth.uid | 42501/42501/42501/42501/42501/42501/P0001/42501 |
| 174 | `public.order_integrity_admin_summary()` | jsonb | DEFINER | public | - | - | Y | Y | is_staff | 42501/42501/42501/42501/OK/42501/OK/42501 |
| 175 | `public.order_integrity_health_summary()` | jsonb | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 176 | `public.order_integrity_incident_timeline(p_incident_id uuid)` | jsonb | DEFINER | public | - | - | Y | Y | is_admin is_staff | 42501/42501/42501/42501/P0002/42501/P0002/42501 |
| 177 | `public.order_integrity_list_incidents(p_status text, p_severity text, p_rule_code text, p_branch_id uuid, p_limit integer)` | jsonb | DEFINER | public | - | - | Y | Y | is_admin is_staff | 42501/42501/42501/42501/OK/42501/OK/42501 |
| 178 | `public.order_integrity_suppress_incident(p_incident_id uuid, p_until timestamp with time zone, p_reason text)` | jsonb | DEFINER | public | - | - | Y | Y | is_admin auth.uid | 42501/42501/42501/42501/42501/42501/P0001/42501 |
| 179 | `public.order_integrity_watchdog()` | bigint | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 180 | `public.order_item_note_is_acceptable(p_note text)` | boolean | invoker | public, pg_temp | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 181 | `public.order_note_is_acceptable(p_notes text)` | boolean | invoker | public, pg_temp | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 182 | `public.order_note_normalized(p_notes text)` | text | invoker | public, pg_temp | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 183 | `public.order_refund_due(p_payment_status text, p_sync_state text, p_ref text, p_blocked_reason text, p_marker_at timestamp with time zone, p_retry_count integer, p_refund_state text, p_total numeric)` | boolean | invoker | public | - | - | Y | Y | none (no caller check in body) | 42501/OK/OK/OK/OK/OK/OK/OK |
| 184 | `public.otp_begin_send(p_phone text, p_channel text, p_purpose text, p_otp_hash text, p_salt text, p_expires_at timestamp with time zone, p_max_attempts integer, p_cooldown_seconds integer, p_max_per_hour integer, p_max_per_day integer, p_ip_hash text, p_device_hash text, p_provider_message_id text)` | record | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/23502 |
| 185 | `public.otp_consume(p_id uuid)` | void | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 186 | `public.otp_get_active_challenge(p_phone text, p_purpose text, p_channel text)` | record | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 187 | `public.otp_increment_attempt(p_id uuid)` | integer | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 188 | `public.otp_release_send(p_reservation_id uuid)` | void | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 189 | `public.otp_reserve_send(p_phone text, p_purpose text, p_cooldown_seconds integer, p_max_per_hour integer, p_max_per_day integer)` | record | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/23502 |
| 190 | `public.payments_needing_attention_internal(p_limit integer)` | jsonb | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 191 | `public.place_customer_order(p_branch_id uuid, p_order_type order_type, p_items jsonb, p_address_id uuid, p_coupon_code text, p_notes text, p_loyalty_points integer, p_idempotency_key uuid, p_payment_method text)` | jsonb | DEFINER | public | - | - | Y | Y | auth.uid | 42501/P0001/P0001/P0001/P0001/P0001/P0001/28000 |
| 192 | `public.place_order(p_branch_id uuid, p_order_type order_type, p_items jsonb, p_address_id uuid, p_coupon_code text, p_notes text, p_loyalty_points integer, p_idempotency_key uuid, p_payment_method text)` | orders | DEFINER | public | - | - | - | Y | grant: service_role only; body: auth.uid | 42501/42501/42501/42501/42501/42501/42501/28000 |
| 193 | `public.point_in_active_delivery_zone(p_branch_id uuid, p_lat double precision, p_lng double precision)` | boolean | DEFINER | public, extensions | - | - | Y | Y | none (no caller check in body) | 42501/OK/OK/OK/OK/OK/OK/OK |
| 194 | `public.pos_confirmation_channel_active(p_sync_state text, p_blocked_reason text)` | boolean | invoker | public | - | - | Y | Y | none (no caller check in body) | 42501/OK/OK/OK/OK/OK/OK/OK |
| 195 | `public.pos_next_attempt_at(p_started_at timestamp with time zone, p_attempt integer)` | timestamp with time zone | invoker | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 196 | `public.pos_sync_status_matches(p_status text, p_state text, p_ref text, p_next_attempt_at timestamp with time zone, p_deadline_at timestamp with time zone)` | boolean | invoker | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 197 | `public.preview_loyalty_points(p_branch_id uuid, p_order_type order_type, p_items jsonb, p_address_id uuid, p_coupon_code text, p_loyalty_points integer)` | jsonb | DEFINER | public | - | - | Y | Y | auth.uid | 42501/P0001/P0001/P0001/P0001/P0001/P0001/28000 |
| 198 | `public.profile_name_has_control_chars(p_name text)` | boolean | invoker | public, pg_temp | - | - | Y | Y | none (no caller check in body) | 42501/OK/OK/OK/OK/OK/OK/OK |
| 199 | `public.profile_name_normalized(p_name text)` | text | invoker | public, pg_temp | - | - | Y | Y | none (no caller check in body) | 42501/OK/OK/OK/OK/OK/OK/OK |
| 200 | `public.prune_operational_run_history(p_batch integer)` | jsonb | DEFINER | public, pg_temp | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 201 | `public.purge_expired_otp_records()` | jsonb | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 202 | `public.reap_stale_lazywait_syncs(p_timeout_minutes integer, p_max_attempts integer)` | jsonb | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 203 | `public.record_admin_action(p_actor uuid, p_action text, p_target_table text, p_target_id text, p_detail jsonb)` | bigint | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/22023 |
| 204 | `public.record_lazywait_sync(p_order_id uuid, p_patch jsonb, p_log_status text, p_direction text, p_request jsonb, p_response jsonb, p_error text, p_notify_status text)` | void | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/23502 |
| 205 | `public.record_order_sync(p_order_id uuid, p_sync_status sync_status, p_lazywait_order_id text, p_lazywait_ref text, p_direction text, p_status text, p_request jsonb, p_response jsonb, p_error text)` | void | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/23502 |
| 206 | `public.record_whatsapp_message(p_phone text, p_message_type text, p_template_name text, p_provider_message_id text, p_provider_status text, p_error_code text, p_error_message_safe text, p_raw jsonb)` | void | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/23502 |
| 207 | `public.refund_retry_delay(p_attempt_count integer)` | interval | invoker | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 208 | `public.register_push_device(p_token text, p_platform text, p_lang text, p_order_updates boolean, p_promos boolean)` | push_devices | DEFINER | public | - | - | Y | Y | auth.uid | 42501/P0001/P0001/P0001/P0001/P0001/P0001/P0001 |
| 209 | `public.release_operations_alert_email(p_id uuid, p_claim_token uuid)` | text | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 210 | `public.release_pos_sync_notification(p_order_id uuid, p_status text, p_claim_token text)` | boolean | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 211 | `public.reorder_categories(p_ids uuid[])` | void | DEFINER | public | - | - | Y | Y | is_admin | 42501/42501/42501/42501/42501/42501/OK/42501 |
| 212 | `public.reorder_products(p_category_id uuid, p_ids uuid[])` | void | DEFINER | public | - | - | Y | Y | is_admin | 42501/42501/42501/42501/42501/42501/OK/42501 |
| 213 | `public.request_branch_delivery_pause(p_branch_id uuid, p_minutes integer, p_reason_code text, p_note text)` | jsonb | DEFINER | public | - | - | Y | Y | is_admin is_branch_operator auth.uid | 42501/42501/42501/42501/42501/42501/22004/42501 |
| 214 | `public.request_customer_pos_resend(p_order_id uuid)` | jsonb | DEFINER | public | - | - | Y | Y | auth.uid | 42501/P0002/P0002/P0002/P0002/P0002/P0002/28000 |
| 215 | `public.requeue_lazywait_order(p_order_id uuid)` | orders | DEFINER | public | - | - | Y | Y | is_admin | 42501/42501/42501/42501/42501/42501/P0002/42501 |
| 216 | `public.resolve_account_deletion_request(p_request_id uuid, p_action text, p_note text)` | jsonb | DEFINER | public | - | - | Y | Y | is_admin auth.uid | 42501/42501/42501/42501/42501/42501/22004/42501 |
| 217 | `public.resolve_branch_delivery_request(p_request_id uuid, p_accept boolean, p_minutes integer, p_note text)` | jsonb | DEFINER | public | - | - | Y | Y | is_admin is_call_center auth.uid | 42501/42501/42501/22004/42501/42501/22004/42501 |
| 218 | `public.run_loyalty_expiry()` | jsonb | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/OK |
| 219 | `public.save_admin_push_subscription(p_endpoint text, p_p256dh text, p_auth text, p_lang text, p_user_agent text)` | void | DEFINER | public | - | - | Y | Y | is_admin auth.uid | 42501/42501/42501/42501/42501/42501/22023/42501 |
| 220 | `public.set_branch_delivery_pause(p_branch_id uuid, p_minutes integer, p_reason_code text, p_note text)` | jsonb | DEFINER | public | - | - | Y | Y | is_admin is_call_center | 42501/42501/42501/22004/42501/42501/22004/42501 |
| 221 | `public.set_branch_delivery_zone(p_branch_id uuid, p_geojson jsonb, p_name text, p_is_active boolean)` | branch_delivery_zones | DEFINER | public, extensions | - | - | Y | Y | is_admin auth.uid | 42501/42501/42501/42501/42501/42501/22023/42501 |
| 222 | `public.set_delivery_area_disabled(p_area_id uuid, p_minutes integer, p_reason_code text, p_note text)` | jsonb | DEFINER | public | - | - | Y | Y | is_admin is_call_center | 42501/42501/42501/22004/42501/42501/22004/42501 |
| 223 | `public.set_lazywait_initial_sync()` | trigger | invoker | public | - | - | - | Y | trigger only (direct call refused) | 42804/42804/42804/42804/42804/42804/42804/42804 |
| 224 | `public.set_lazywait_mapping(p_entity text, p_local_id uuid, p_lazywait_id text, p_price_ref jsonb)` | void | DEFINER | public | - | - | Y | Y | is_admin | 42501/42501/42501/42501/42501/42501/22023/42501 |
| 225 | `public.set_loyalty_expiry_next_run()` | trigger | invoker | public | Y | Y | Y | Y | trigger only (direct call refused) | 42804/42804/42804/42804/42804/42804/42804/42804 |
| 226 | `public.set_loyalty_safe_reason()` | trigger | invoker | public | Y | Y | Y | Y | trigger only (direct call refused) | 42804/42804/42804/42804/42804/42804/42804/42804 |
| 227 | `public.set_modifier_snooze(p_branch_id uuid, p_modifier_id uuid, p_minutes integer, p_reason_code text, p_note text)` | jsonb | DEFINER | public | - | - | Y | Y | is_admin is_branch_operator | 42501/42501/42501/42501/42501/42501/22004/42501 |
| 228 | `public.set_order_number()` | trigger | invoker | public | Y | Y | Y | Y | trigger only (direct call refused) | 42804/42804/42804/42804/42804/42804/42804/42804 |
| 229 | `public.set_order_refund_enrollment()` | trigger | invoker | public | - | - | - | Y | trigger only (direct call refused) | 42804/42804/42804/42804/42804/42804/42804/42804 |
| 230 | `public.set_payment_settings(p_online_enabled boolean, p_cash_enabled boolean, p_default_method text, p_outage_mode boolean)` | app_settings | DEFINER | public | - | - | Y | Y | is_admin auth.uid | 42501/42501/42501/42501/42501/42501/OK/42501 |
| 231 | `public.set_pos_sync_deadline()` | trigger | invoker | public | Y | Y | Y | Y | trigger only (direct call refused) | 42804/42804/42804/42804/42804/42804/42804/42804 |
| 232 | `public.set_product_snooze(p_branch_id uuid, p_product_id uuid, p_minutes integer, p_reason_code text, p_note text)` | jsonb | DEFINER | public | - | - | Y | Y | is_admin is_branch_operator | 42501/42501/42501/42501/42501/42501/22004/42501 |
| 233 | `public.set_updated_at()` | trigger | invoker | public | Y | Y | Y | Y | trigger only (direct call refused) | 42804/42804/42804/42804/42804/42804/42804/42804 |
| 234 | `public.set_variant_snooze(p_branch_id uuid, p_variant_id uuid, p_minutes integer, p_reason_code text, p_note text)` | jsonb | DEFINER | public | - | - | Y | Y | is_admin is_branch_operator | 42501/42501/42501/42501/42501/42501/22004/42501 |
| 235 | `public.signal_area_change()` | trigger | DEFINER | public | - | - | - | Y | trigger only (direct call refused) | 42804/42804/42804/42804/42804/42804/42804/42804 |
| 236 | `public.signal_availability_change()` | trigger | DEFINER | public | - | - | - | Y | trigger only (direct call refused) | 42804/42804/42804/42804/42804/42804/42804/42804 |
| 237 | `public.signal_delivery_change()` | trigger | DEFINER | public | - | - | - | Y | trigger only (direct call refused) | 42804/42804/42804/42804/42804/42804/42804/42804 |
| 238 | `public.signal_modifier_availability_change()` | trigger | DEFINER | public | - | - | - | Y | trigger only (direct call refused) | 42804/42804/42804/42804/42804/42804/42804/42804 |
| 239 | `public.signal_variant_availability_change()` | trigger | DEFINER | public | - | - | - | Y | trigger only (direct call refused) | 42804/42804/42804/42804/42804/42804/42804/42804 |
| 240 | `public.stamp_payment_record_ts()` | trigger | invoker | public | - | - | - | Y | trigger only (direct call refused) | 42804/42804/42804/42804/42804/42804/42804/42804 |
| 241 | `public.text_has_internal_order_number(p_text text)` | boolean | invoker | public | - | - | Y | Y | none (no caller check in body) | 42501/OK/OK/OK/OK/OK/OK/OK |
| 242 | `public.upsert_integration_settings(p_provider_type text, p_provider_name text, p_enabled boolean, p_public_config jsonb, p_secret_config jsonb)` | record | DEFINER | public | - | - | Y | Y | is_admin auth.uid SECRET_CONFIG | 42501/42501/42501/42501/42501/42501/23502/42501 |
| 243 | `public.validate_coupon(p_code text, p_subtotal numeric)` | record | DEFINER | public | - | - | Y | Y | none (no caller check in body) | 42501/OK/OK/OK/OK/OK/OK/OK |
| 244 | `public.validate_pos_sync_notification_before_send(p_order_id uuid, p_status text, p_claim_token text)` | text | DEFINER | public | - | - | - | Y | grant: service_role only | 42501/42501/42501/42501/42501/42501/42501/22004 |
| 245 | `public.verify_account_deletion_process_secret(p_secret text)` | boolean | DEFINER | public, vault, extensions | - | - | - | Y | grant: service_role only; body: VAULT | 42501/42501/42501/42501/42501/42501/42501/OK |
| 246 | `public.verify_admin_push_dispatch_signature(p_nonce text, p_timestamp text, p_signature text)` | boolean | DEFINER | public | - | - | - | Y | grant: service_role only; body: VAULT | 42501/42501/42501/42501/42501/42501/42501/OK |
| 247 | `public.verify_operations_alert_dispatch_signature(p_nonce text, p_timestamp text, p_signature text)` | boolean | DEFINER | public | - | - | - | Y | grant: service_role only; body: VAULT | 42501/42501/42501/42501/42501/42501/42501/OK |
| 248 | `public.whatsapp_login_enabled()` | boolean | DEFINER | public | - | Y | Y | Y | SECRET_CONFIG | OK/OK/OK/OK/OK/OK/OK/OK |
| 249 | `storage.allow_any_operation(expected_operations text[])` | boolean | invoker | none | Y | Y | Y | Y | harness stub (not the Production object) | n/a |
| 250 | `storage.allow_only_operation(expected_operation text)` | boolean | invoker | none | Y | Y | Y | Y | harness stub (not the Production object) | n/a |
| 251 | `storage.operation()` | text | invoker | none | Y | Y | Y | Y | harness stub (not the Production object) | n/a |
| 252 | `vault.create_secret(new_secret text, new_name text, new_description text)` | uuid | invoker | none | Y | Y | Y | Y | harness stub (not the Production object) | n/a |
| 253 | `vault.update_secret(secret_id uuid, new_secret text, new_name text, new_description text)` | void | invoker | none | Y | Y | Y | Y | harness stub (not the Production object) | n/a |

## Edge Functions: every function by caller type

Caller types: **A** anonymous internet caller; **C** customer user JWT;
**S** staff user JWT; **AD** admin JWT that must pass `is_admin()` (role and
AAL2) through `_shared/adminAuth.ts:98-129`; **K** Supabase secret key on
`apikey`, checked by `isServiceCall` (`_shared/apiKeys.ts:123-133`: any key in
`SUPABASE_SECRET_KEYS`, constant-time, publishable keys never match); **SS**
shared secret in a header compared with a stored value; **H** HMAC over nonce
and timestamp verified inside Postgres; **P** provider signature or token.
"Service-role reach" is what the function does with `adminClient()` /
`serviceTarget()` (RLS bypassed).

| Function | `verify_jwt` (config.toml) | Accepted callers and where checked | Service-role reach |
| --- | --- | --- | --- |
| `order-intake` | true (`:13-14`) | C: `Authorization` required `index.ts:211-212`, forwarded as the caller to `place_customer_order` `:308-321`; no `getUser`, ownership is `auth.uid()` in SQL | reads `integration_settings` row `lazywait` only (`:293`), then sends its `sync_trigger_secret` as `x-sync-secret` to `lazywait-sync` (`:362-371`) |
| `payment-initiate` | true (`:22-23`) | C (and S at AAL2 through RLS, F-EFP-07-005): `Authorization` `:45`, caller client `:55` | `checkout_sessions`, `orders`, `payment_records`, `integration_settings` (Moyasar secret key), `begin_payment_attempt`, `begin_session_attempt`; POST to Moyasar |
| `payment-verify` | true (`:93-94`) | C (and S at AAL2, F-EFP-08-002): `:37`, `:46` | `payment_records` read and write, `finalize_checkout_session`, `confirm_order_payment`, kick of `lazywait-sync` |
| `payment-webhook` | false (`:29-30`) | P: body `secret_token` against stored webhook secret `:115-121`; configuration answered before that `:38-52`, `:113` (F-EFP-08-004) | `integration_sync_logs` insert, `payment_records`, `finalize_checkout_session`, `confirm_order_payment`, `lazywait-sync` kick |
| `payment-refund` | false (`:106-107`) | SS: `x-refund-secret` vs `secret_config.refund_trigger_secret` `:66-68`; enabled/provider answered first `:56` (F-EFP-07-004) | `claim_order_refund`, `finalize_order_refund`, `payment_records`, `integration_sync_logs`; POST refunds to Moyasar |
| `payment-return` | false (`:99-100`) | A: public redirect page `index.ts:35` | none |
| `payment-admin-test-return` | false (`:117-118`) | A: public page `index.ts:62` | none (F-EFP-06-007 headers) |
| `payment-test-config` | true (`:111-112`) | AD: `getUser` then `decideAdminAuthorization` `:67-73` | Moyasar config with forced TEST key, `payment_records`, `confirm_order_payment` via `verify_order` (CLAUDE.md §6 exception) |
| `lazywait-sync` | false (`:32-33`) | SS: `x-sync-secret` vs `secret_config.sync_trigger_secret` `:42-52`; disabled state answered first `:35` (F-X01-005) | claims and sends POS orders with the stored Lazywait token; `record_lazywait_sync`; `orders`, `profiles.lazywait_customer_id`; calls `push-dispatch` with K (`:809`) |
| `lazywait-webhook` | false (`:41-42`) | P: HMAC of body `:48-63`; 503 when no secret `:52` | `orders` status update by `lazywait_ref`, `integration_sync_logs` |
| `lazywait-catalog` | true (`:37-38`) | AD: `Authorization` `:34`, `is_admin()` via caller `:37` | `lazywait_catalog_items` upsert and prune, `lazywait_catalog_pulls`; GET catalog from Lazywait with the token |
| `push-dispatch` | false (`:47-48`) | `order_status` `:343-344` and `pos_sync` `:553-554`: K or AD; `test` `:480` and `broadcast` `:505`: AD only (`callingAdmin` `:292`) | `push_devices`, `notification_log`, `orders`, `profiles`, Expo token; POST to Expo |
| `admin-push-dispatch` | false (`:149-150`) | H (`x-admin-push-*` `:141-160`), else K `:163`, else AD `:166-183`; queue mode refused to callers that may not drain it `:198` | `admin_push_subscriptions`, VAPID key, `claim_/finalize_admin_push_notification`; POST to push services |
| `operations-alert-dispatch` | false (`:138-139`) | H `:137-151`, else K, else AD `:154-170` | SMTP password from `integration_settings`; `claim_/finalize_/release_operations_alert_email`; mail to admin recipients |
| `whatsapp-send-otp` | true (`:54-55`) | C: `getUser` `:24-27`, phone must equal `auth.users.phone` | `otp_begin_send`, `record_whatsapp_message`, Meta token (no caller in the tree, F-EFA-04-003) |
| `whatsapp-verify-otp` | true (`:57-58`) | C: `getUser` `:16-19` | `otp_*`, `mark_phone_verified` |
| `whatsapp-webhook` | false (`:61-62`) | P: GET verify token `:27`, POST `x-hub-signature-256` `:44-47`; 503 when no app secret | `record_whatsapp_message` (F-EFA-04-008) |
| `whatsapp-test-config` | true (`:64-65`) | AD `:17-33` | sends a real OTP to any phone (F-EFA-04-011) |
| `auth-send-sms-whatsapp` | false (`:71-72`) | P: Standard Webhooks HMAC from Supabase Auth `:53-60` | `otp_reserve_send`, Meta token, `record_whatsapp_message` |
| `email-test-config` | true (`:76-77`) | AD `:36-52` | SMTP password to the admin-set host (F-X07-001) |
| `staff-accounts` | true (`:83-84`) | AD, re-checked before each Auth admin call (EFA-04 row) | Auth admin create, password reset, delete for `branch_staff` and `call_center`; `record_admin_action` |
| `account-delete-request` | true (`:123-124`) | C: `getUser` `:72-76`; id never from the body | `create_account_deletion_request`, `auth.admin.signOut`; kicks `account-delete-process` with K (`:152`) |
| `account-delete-process` | false (`:128-129`) | K `:43`, or SS `x-process-secret` checked in Postgres `:45-50` | `claim_due_account_deletions`, `anonymize_account_data`, `auth.admin.deleteUser` |
| `account-delete-scheduler` | false (`:132-133`) | SS `x-process-secret` checked in Postgres (`handler.ts:33-42`) | relays to `account-delete-process` with K (`handler.ts:47`) |

Counts: A-only 2 (`payment-return`, `payment-admin-test-return`, no data
access); P 4 (`payment-webhook`, `lazywait-webhook`, `whatsapp-webhook`, `auth-send-sms-whatsapp`); SS 4 (`lazywait-sync`, `payment-refund`, `account-delete-process`,
`account-delete-scheduler`); H 2; K accepted by 4 (`push-dispatch`,
`admin-push-dispatch`, `operations-alert-dispatch`, `account-delete-process`);
AD-only 5; C 6. Every `verify_jwt = false` function has its own check before
any write; three of them (`lazywait-sync`, `payment-refund`, `payment-webhook`)
read the provider row with the service role and answer its state to an
unauthenticated caller before checking (F-X01-005).

## Edge Functions: function-to-function edges

| Caller | Callee | Credential sent | Who can make it happen |
| --- | --- | --- | --- |
| `order-intake` `:362-371` | `lazywait-sync` | `x-sync-secret` (raw) | any customer who places an order, including an idempotent replay |
| `_shared/paymentSync.ts:64` (from `payment-verify`, `payment-webhook`, `payment-test-config`) | `lazywait-sync` | `x-sync-secret` | a customer completing or re-verifying a card payment; Moyasar; an AAL2 admin |
| `lazywait-sync` `:809` | `push-dispatch` (`pos_sync`) | K | the POS sync outcome of any order |
| `account-delete-request` `:152` | `account-delete-process` | K | a customer who passes re-verification |
| `account-delete-scheduler` `handler.ts:47` | `account-delete-process` | K | holder of the process secret (pg_cron) |
| `src/lib/api.ts:993` (console) | `push-dispatch` (`order_status`) | admin JWT | an AAL2 admin changing an order status |

No customer-controlled value chooses a callee or a host: every internal URL is
`internalFunctionUrl(SUPABASE_URL, <literal name>)` or a `SUPABASE_URL` literal.

## Console: every staff console action by role

Who reaches which console: `isAdminConsoleRole` = `admin`, `accountant`
(`src/lib/roles.ts:32-33`), rendered inside `StaffMfaGate`
(`src/App.tsx:167-175`), which requires an AAL2 session;
`isOpsConsoleRole` = `branch_staff`, `call_center` (`roles.ts:42`), deliberately
not MFA-gated (`OpsConsole.tsx:20`). Inside the admin console the write
controls are disabled for the accountant (`isAccountant` in
`IntegrationsPanel.tsx:33`, `SettingsPanel.tsx:68`, `BranchPoliciesPanel.tsx:35`,
`MenuManagementPanel.tsx:65`, `BannerManagementPanel.tsx:53`,
`LiveOrdersPanel.tsx:43`, `LegalDocumentsPanel.tsx:57`), and triage is
admin-only (`src/lib/orderIntegrityTriage.ts:12`).

## Console: RPCs (67), with the predicate each body calls

All 67 are `SECURITY DEFINER`, one overload each, not executable by `anon`,
executable by `authenticated` (catalog query on the clone).

| Server predicate | RPCs | Console file |
| --- | --- | --- |
| `is_admin()` (admin, AAL2) | `adjust_loyalty_points`, `admin_add_delivery_area`, `admin_coupon_usage_counts`, `admin_delete_delivery_area`, `admin_list_comp_member_audit`, `admin_list_comp_members`, `admin_list_role_change_audit`, `admin_list_staff`, `admin_push_state`, `admin_search_role_candidates`, `admin_set_comp_member`, `admin_set_order_status`, `admin_set_user_role`, `admin_update_delivery_area`, `admin_upsert_branch_working_hours`, `clear_branch_delivery_zone`, `clear_lazywait_mapping`, `customer_push_device_counts`, `delete_admin_push_subscription`, `import_lazywait_catalog`, `list_integration_settings`, `list_payments_needing_attention`, `list_pos_confirmation_required`, `operations_alert_settings_update`, `order_integrity_acknowledge_incident`, `order_integrity_suppress_incident`, `reorder_categories`, `reorder_products`, `requeue_lazywait_order`, `save_admin_push_subscription`, `set_branch_delivery_zone`, `set_lazywait_mapping`, `set_payment_settings`, `upsert_integration_settings` (34) | `api.ts`, `branchConfigApi.ts`, `compMembersApi.ts`, `couponsApi.ts`, `staffAccessApi.ts`, `adminPushApi.ts`, `operationsAlertsApi.ts` |
| `is_staff()` (admin or accountant, AAL2), all read-only | `admin_lazywait_sync_monitor`, `admin_list_orders_for_range`, `admin_list_orders_with_items`, `admin_loyalty_stats`, `admin_order_stats`, `lazywait_mapping_status`, `operations_alert_settings_get`, `operations_alert_timeline`, `operations_alerts_admin_summary`, `operations_alerts_list`, `operations_digest_list`, `operations_digest_preview`, `operations_health_summary`, `order_integrity_admin_summary`, `order_integrity_incident_timeline`, `order_integrity_list_incidents` (16) | `api.ts`, `operationsAlertsApi.ts`, `operationsHealthApi.ts` |
| `is_admin()` or `is_branch_operator(branch)` (AAL1) | `set_/clear_product_snooze`, `set_/clear_modifier_snooze`, `set_/clear_variant_snooze`, `request_branch_delivery_pause`, `cancel_branch_delivery_request`, `branch_reference_reveal` (9) | `opsApi.ts` |
| `is_admin()` or `is_call_center()` (AAL1) | `set_/clear_branch_delivery_pause`, `set_/clear_delivery_area_disabled`, `resolve_branch_delivery_request` (5) | `opsApi.ts` |
| `auth.uid()` only (customer-facing) | `place_customer_order`, `compute_campaign_discount` (2) | `api.ts`, `campaigns.ts` |
| none | `validate_coupon` (1) | `api.ts` |

The 16 `is_staff()` RPCs were checked for writes: none has `provolatile = 'v'`
except `lazywait_mapping_status`, and none matches
`insert into|update … set|delete from` in its body (the same regex matches
`set_payment_settings`, a known writer).

## Console: direct table and storage writes

| Table | Operations (pinned `file:line`) | Write policy (`pg_policies`) |
| --- | --- | --- |
| `products` | insert, update, delete (`api.ts:1052-1063`) | `products_admin_write`: `is_admin()` |
| `categories` | insert, update, delete (`api.ts:1064-1066`) | `categories_admin_write`: `is_admin()` |
| `branches` | update (`api.ts:1067`), delete (`api.ts:1090`) | `branches_admin_write`: `is_admin()` |
| `branch_product_availability` | upsert (`api.ts:1097`) | `branch_product_availability_admin_write`: `is_admin()` |
| `app_settings` | update any column (`api.ts:1102`) | `app_settings_admin_update`: `is_admin()` |
| `coupons` | insert, update, delete (`api.ts:1041-1045`, `couponsApi.ts:304,315,382,406`) | `coupons_admin_all`: `is_admin()` |
| `campaigns` | insert, update, delete (`campaigns.ts:150-157`) | `campaigns_admin_*`: `is_admin()` |
| `loyalty_multipliers` | insert, update, delete (`loyaltyCampaignsApi.ts:79-93`) | `loyalty_multipliers_admin_*`: `is_admin()` |
| `homepage_banners` | insert, update, delete (`api.ts:1195-1199`) | `homepage_banners_admin_*`: `is_admin()` |
| `legal_documents` | update (`api.ts:1327`) | `legal_documents_admin_*`: `is_admin()` |
| `addresses` | insert, update, delete (`api.ts:1017-1030`, customer-owned) | `addresses_own_all`: `customer_id = auth.uid()` |
| `storage.objects` (`banner-images`, `product-images`) | upload, remove (`api.ts:1216-1224`, `:1279-1298`) | `*_admin_insert/update/delete`: bucket and `is_admin()` |

## Console: Edge Functions invoked

`whatsapp-test-config` (`api.ts:490`), `email-test-config` (`:525`),
`payment-test-config` (`:658`), `lazywait-catalog` (`:745`), `push-dispatch`
(`:993` order status, `:1347` test and broadcast), `staff-accounts`
(`staffAccountsApi.ts:34`), `admin-push-dispatch` (`adminPushApi.ts:120`).
Each requires AD server-side (Enumeration 1), matching the admin-only UI.

## Console: each representative write as each principal (probe P4)

Outcome `refused` = SQLSTATE 42501 at the gate; `passed` = the gate let the
call through (each attempt rolled back; a later `P0002` means "row not
found" after the gate).

| Action | customer aal1 | branch aal1 | call centre aal1 | accountant aal2 | admin aal1 | admin aal2 |
| --- | --- | --- | --- | --- | --- | --- |
| `set_product_snooze`, own branch | refused | passed | refused | refused | refused | passed |
| `set_product_snooze`, other branch | refused | refused | refused | refused | refused | passed |
| `set_branch_delivery_pause` | refused | refused | passed | refused | refused | passed |
| `request_branch_delivery_pause`, other branch | refused | refused | refused | refused | refused | passed |
| `branch_reference_reveal`, own-branch secret entry | refused | revealed | refused | refused | refused | revealed |
| `branch_reference_reveal`, other-branch entry | refused | refused | refused | refused | refused | revealed |
| `admin_set_order_status` | refused | refused | refused | refused | refused | passed (P0002) |
| `set_payment_settings` | refused | refused | refused | refused | refused | passed |
| `upsert_integration_settings` | refused | refused | refused | refused | refused | passed |
| `reorder_categories` | refused | refused | refused | refused | refused | passed |
| `requeue_lazywait_order` | refused | refused | refused | refused | refused | passed (P0002) |
| `adjust_loyalty_points` | refused | refused | refused | refused | refused | passed (P0001) |
| `operations_alert_settings_update` | refused | refused | refused | refused | refused | passed |
| `update products` (direct) | 0 rows | 0 rows | 0 rows | 0 rows | 0 rows | updated |
| `update app_settings` (direct) | 0 rows | 0 rows | 0 rows | 0 rows | 0 rows | updated |

Decision for item (2): **no console action has a server gate weaker than the
console's own UI gate.** Every admin-console write is `is_admin()` (role and
AAL2) on the server, which equals the UI's admin-only control behind the AAL2
`StaffMfaGate`; accountant writes are refused server-side as well as disabled
in the UI. The ops console's AAL1 access is the same on both sides, by design
(already recorded as F-DBM-13-004 and F-DBM-14-008). Two places where the
server is a convention rather than a barrier, both already recorded: the
per-size closing flag gates the console, not the RPC (CLAUDE.md §8 and
`set_variant_snooze` above), and `app_settings` is writable column by column
by an admin, so `set_payment_settings`'s stamp of `payment_updated_by` /
`payment_updated_at` can be overwritten directly (measured: an AAL2 admin set
both to another profile and a 2020 date; `audit_admin_table_change` still
records the real actor; the console never displays the field, and the mobile
app never selects it, `apps/mobile/src/lib/catalogSelect.ts:154`). Same class
as F-DBM-11-008; not raised again.

## Customer clients: calls and direct writes against the grants

Added at consolidation; no part covered the customer surface as a whole.
Commands, at `fe53628`:
`git grep -hoE "\.rpc\(\s*['\"][a-z_]+['\"]" fe53628 -- 'apps/mobile/src' ':!*.test.*'`
and the same with `.from('<table>')` followed by `insert|update|upsert|delete`,
plus a context search for `from('profiles')`. The search terms match the known
console calls when run over `src/`.

| Client call | Kind | Server object | `anon` | `authenticated` | Gate |
| --- | --- | --- | --- | --- | --- |
| `begin_checkout_session` | RPC | DEFINER | no | yes | `auth.uid()` |
| `deactivate_push_device` | RPC | DEFINER | no | yes | owner-scoped: another customer's token is left untouched (probe in "Functions: targeted probes"); F-DBM-04-006 for the register side |
| `export_my_data` | RPC | DEFINER | no | yes | `auth.uid()`; refuses a call with no caller (`42501`) |
| `preview_loyalty_points` | RPC | DEFINER | no | yes | `auth.uid()` |
| `register_push_device` | RPC | DEFINER | no | yes | `auth.uid()` |
| `request_customer_pos_resend` | RPC | DEFINER | no | yes | `auth.uid()`, same answer for not-yours and missing |
| `validate_coupon` | RPC | DEFINER | no | yes | none (F-DBM-01-011, F-DBM-01-012) |
| `whatsapp_login_enabled` | RPC | DEFINER | yes | yes | none; one boolean |
| `addresses` insert, update, delete, set default | table | RLS `addresses_own_all` | no grant | SIUD | `customer_id = auth.uid()` |
| `profiles` update `{ full_name, email }` (`apps/mobile/src/features/profile/profileService.ts:9-10`) | table | column grant `full_name, email`, policy `profiles_update_own_or_admin` | no grant | U on two columns | own row (F-X01-002) |
| order placement | Edge Function `order-intake` | `place_customer_order` | n/a | caller JWT forwarded | `auth.uid()` |

`has_function_privilege` on `x01c_1` for the eight RPCs: all `prosecdef = t`,
`authenticated` true for all eight, `anon` true only for
`whatsapp_login_enabled`. Every customer call therefore has a server grant, and
none reaches a function or column a customer should not. The one customer
write with an effect outside the customer's own data is the profile name and
email, which staff tools display as identity (F-X01-002).

## Paths out of the database

Taken from part "edges" (Enumeration 3), with one row added from X07.

| Function (effective definer) | Secrets read | Request it makes | Executable by |
| --- | --- | --- | --- |
| `invoke_lazywait_sync_processor` (`20260720_120000_lazywait_sync_scheduler.sql:131-272`) | `integration_settings.secret_config->>'sync_trigger_secret'` (`lazywait` row) and Vault `lazywait_sync_project_url` | POST `<url>/functions/v1/lazywait-sync`, header `x-sync-secret` = the raw secret, body `{"limit":5}`, 140 s | owner, `service_role` |
| `invoke_payment_refund_processor` (`20261003_120000_moyasar_only_payments.sql:449-…`) | `secret_config->>'refund_trigger_secret'` (`payment` row, only if enabled and provider `moyasar`), Vault `lazywait_sync_project_url` | POST `<url>/functions/v1/payment-refund`, header `x-refund-secret` raw, `{"limit":5}`, 100 s | owner, `service_role` |
| `invoke_account_deletion_processor` (`20260716_180000_account_deletion_scheduler_job.sql`) | Vault `account_deletion_project_url`, `account_deletion_process_secret` | POST `<url>/functions/v1/account-delete-scheduler`, header `x-process-secret` raw, 10 s | owner, `service_role` |
| `invoke_admin_push_dispatch` (`20260928_120000_admin_push_closure_notifications.sql:613-721`) | `app_settings.admin_push_enabled`; Vault `admin_push_dispatch_project_url`, `admin_push_dispatch_secret` (signs only) | POST `<url>/functions/v1/admin-push-dispatch`, headers nonce, timestamp, HMAC; body `{"mode":"queue"}`, 60 s; only when enabled and the queue holds work | owner, `service_role` |
| `invoke_operations_alert_dispatch` (`20260903_130000_operations_alert_dispatch_scheduler.sql`) | `operations_alert_settings.external_dispatch_enabled`; Vault `operations_alert_dispatch_project_url`, `operations_alert_dispatch_secret` (signs only) | POST `<url>/functions/v1/operations-alert-dispatch`, nonce, timestamp, HMAC, 60 s; only when enabled and email rows are pending | owner, `service_role` |

**The database never calls a provider itself.** Every request goes to one of
the project's own Edge Functions at a URL held in Vault, which no client role
and not `service_role` can read (`vault.decrypted_secrets`: no privilege for
any of the three, part "tables"). The Lazywait token, Moyasar secret key,
Expo token, VAPID private key and SMTP password are used only inside Edge
Functions. What the database sends outward is a trigger credential: three raw
secrets and two HMACs (F-X07-004).

Callers of the drivers: only `cron.job` (12 jobs on the clone; the five
drivers are jobs 1, 2, 6, 8, 11, at every minute or every five minutes). A
catalog search for any function body that names `invoke_lazywait|payment|admin_push|operations_alert|account_deletion`
other than the drivers themselves returned no rows; no trigger calls a driver.
No database webhook (`supabase_functions`), `dblink` or `http` extension
exists in the chain.

**Added from X07 (Enumeration 3, probe 2).** The drivers are not the only
route. A session holding the `postgres` role (SQL editor, a database connector,
pg_cron) can read `integration_settings.secret_config` and
`vault.decrypted_secrets` and send any value to any host with `net.http_post`;
X07 measured `postgres queued POS request id 1` with the Lazywait token in the
queued header, and `authenticated` refused with `42501`. Whether `service_role`
may call `net.http_post` in Production is unknown, because the harness does not
model the real extension's grants; it is not reachable through PostgREST unless
the `net` schema is exposed. The capability, not a defect in a driver, is
X07's subject (F-X07-004 and its "who can use a secret without reading it"
table).

## Paths out of the database: what a client can do to make the database reach out

Indirect only: a client writes a row that a cron-driven driver later acts on.

| Chain | Who can start it | Provider reached, with which stored key |
| --- | --- | --- |
| `orders` insert → trigger `set_orders_lazywait_initial_sync` → `claim_lazywait_sync_batch` → driver → `lazywait-sync` | any phone-verified customer, through `place_customer_order` (order caps `order_limit_open`, `order_limit_per_hour`, 1-100) | Lazywait, with `secret_config.api_token`; the customer's name, phone, address text and notes are in the payload (F-DBM-33-002) |
| `order_refunds` due → refund driver → `payment-refund` | a refund becomes due (`order_refund_due`), e.g. a cancelled paid order | Moyasar refund API, with the secret key |
| `branch_availability_events` / `branch_delivery_events` insert → triggers `admin_push_enqueue_availability` / `_delivery` → `admin_push_outbox` → driver | branch staff (snooze, AAL1), call centre (delivery pause, AAL1), admin | browser push services, with the VAPID private key, to every subscribed admin device (F-X01-007) |
| alert evaluator (cron) → `operations_alerts_outbox_for_event` → driver | no client directly; conditions such as failed POS syncs are caused by ordinary orders | the admin-configured SMTP host, with the stored password (F-X07-001) |
| `account_deletion_requests` → driver → scheduler → processor | a customer who passes re-verification | Supabase Auth admin API only |

## Paths out of the database: probes

- **P1, drivers by client roles.** As `anon` and as `authenticated`, each of
  the five drivers: `refused 42501` (10 of 10).
- **P2, drivers as the cron owner, with the Lazywait row disabled.** With
  `integration_settings` `lazywait.enabled = false` and the Vault URLs and
  secrets seeded: `lazywait t`, `refund t`, `deletion t`, `adminpush_off f`,
  `alert_off f`. The queue then held exactly three requests:
  `…/functions/v1/lazywait-sync` (`Content-Type,x-sync-secret`, sentinel in
  header: `t`), `…/payment-refund` (`x-refund-secret`, `t`),
  `…/account-delete-scheduler` (`x-process-secret`, `t`). Neither the
  Lazywait-token sentinel nor the Moyasar-key sentinel appeared in any queued
  header or body (`f`, `f`). The first line is F-X01-006.
- **P3, who can feed the admin push queue.** With `admin_push_enabled = true`:
  branch staff at AAL1, five `set_product_snooze` / `clear_product_snooze`
  cycles on one product of its own branch: `admin_push_outbox rows|5|1` (five
  rows, one distinct text: "Item closed — <branch>" / "<product> was closed for
  30 minutes."). Call centre at AAL1, pause, clear, pause: 7 rows in all. Tags
  `product:<id>` ×5, `delivery:<id>` ×2. The customer at AAL1 was refused on
  every write that could arm or feed a driver: `admin_push_outbox` insert
  (no privilege; the probe's literal failed type checking first, 42804, and
  part "tables" shows `authenticated` holds nothing on the table),
  `app_settings.admin_push_enabled` (0 rows, 42501 raised by the probe),
  `branch_availability_events` and `branch_delivery_events` insert (42501),
  `operations_alert_settings` update (42501), `operations_alert_outbox` insert
  (42501), `integration_settings` update (42501), `set_product_snooze`
  (42501). The admin-push driver then queued one request with the three
  signature headers and no raw secret (`raw_secret_in_header f`).
- **P5, a customer order reaches the POS queue.** A phone-verified customer
  called `place_customer_order` (pickup, cash): the order row has
  `lazywait_sync_state = pending`; `claim_lazywait_sync_batch(5)` claimed 1;
  the driver then queued `…/functions/v1/lazywait-sync` with
  `Content-Type,x-sync-secret`. Rolled back.

## Effective schema and `docs/reference/database.md` (PLAN.md §7.1 step 7)

Dump: `results/dynamic/effective-schema.sql`, from
`pg_dump -h /var/run/postgresql --schema-only --no-owner x01t_2` (a fresh,
unmodified template clone), with the edits its header lists (9+ digit runs cut,
`\restrict` token lines removed) and the 12 `cron.job` rows appended as
comments. It holds 94 `CREATE POLICY` and 853 `GRANT`/`REVOKE` statements. It
contains the **harness** bodies of `auth.uid()`, `current_app_role()` and
`jwt_has_aal2()`, as its header says.

Comparison method: the three lists in `database.md` (Tables with policy counts,
Functions and RPCs, Triggers) were parsed and joined against the catalog of
`x01t_2`: `pg_class` (relkind `r`, schema `public`) with `pg_policy` counts;
distinct `pg_proc.proname` in `public` excluding extension members
(`pg_depend.deptype = 'e'`); distinct non-internal `pg_trigger.tgname` on
`public`, `auth`, `storage`.

| Object class | `database.md` | Effective | Drift |
| --- | --- | --- | --- |
| Tables (`public`) | 67 | 67 | none: identical name set |
| Views | not listed | 1 (`lazywait_sync_cron_health`) | the view is absent from the page (`grep lazywait_sync_cron_health` finds 0 lines; the same grep for `lazywait_sync_requests` finds its row, so the term works) |
| Policy counts per table | 67 rows | 67 rows | 11 tables differ (below); already F-SCR-02-008 |
| Storage policies | not listed | 8 on `storage.objects` | absent from the page |
| Function names (`public`) | 241 | 239 | doc only: `tap_begin_payment_attempt`, `tap_begin_session_attempt` (dropped by `20261004_120000_drop_tap_payment_rpcs.sql`); already F-SCR-02-008 |
| Trigger names | 82 | 87 | doc only: `audit_probe`, `probe`, `set_` (F-SCR-02-008); effective only: `set_branch_product_availability_updated_at`, `set_branches_updated_at`, `set_categories_updated_at`, `set_modifier_groups_updated_at`, `set_modifiers_updated_at`, `set_products_updated_at`, `validate_new_order_item_modifiers_on_item`, `validate_new_order_item_modifiers_on_modifier` (F-X01-011) |
| RLS on/forced, grants, column grants | not described | see matrix | the page describes none of them |

Policy-count differences (doc / effective): `branch_delivery_zones` 3/2,
`branch_product_availability` 1/2, `lazywait_catalog_items` 0/1,
`lazywait_catalog_pulls` 0/1, `modifier_groups` 1/2, `notification_log` 2/1,
`order_item_modifiers` 2/1, `order_items` 2/1, `product_modifier_groups` 1/2,
`product_variants` 4/3, `push_devices` 4/1. This reproduces F-SCR-02-008's "11
of 68 tables differ" exactly.

## Phase 1 findings re-confirmed

From part "tables":

Cited, not re-reported. Each was observed again in the catalog read or an
attempt above.

| Finding | What the matrix shows |
| --- | --- |
| F-DBM-01-009 | `orders_admin_update` policy, but `authenticated` has no UPDATE on `orders` (attempt 31) |
| F-DBM-02-007 | anon reads `app_settings.payment_updated_by` (attempt 26) |
| F-DBM-03-003 | anon reads `branch_delivery_zones.updated_by` (column list above) |
| F-DBM-03-005, F-DBM-20-004 | delete policies on both buckets now have their `*_delete_select` companions, scoped by `storage.allow_any_operation` (attempt 47) |
| F-DBM-08-009, F-DBM-10-009 | two of the 17 writable sequences; F-X01-003 is the full set |
| F-DBM-10-011 | `order_refunds_staff_read` = `is_staff()` on the full table |
| F-DBM-14-003, F-DBM-17-006 | the anon write and TRUNCATE grants these record are gone: anon holds only SELECT on both tables today |
| F-DBM-26-006 | anon table SELECT on `push_devices` and `notification_log`, 0 rows (attempt 25) |
| F-DBM-39-004 | 67 of the 94 policies call `is_staff()` or `is_admin()` unwrapped (26 `is_staff()` and 61 `is_admin()` occurrences, USING and WITH CHECK counted separately; the finding counts 26 and 33 by a different basis) |
| F-EFP-07-005 | `checkout_sessions_select_own` and `payment_records_staff_read` admit `is_staff()`, i.e. accountant as well as admin |
| F-SCR-02-008 | the drift table above |
| F-SQH-01-006 | the template's `jwt_has_aal2()` returns true (method, step 2) |

From part "edges":

| ID | How it shows up here |
| --- | --- |
| F-EFP-07-005, F-EFP-08-002 | `payment-initiate` and `payment-verify` accept staff JWTs through RLS; the only Edge Functions where a staff role reaches a customer's money path |
| F-EFP-07-004, F-EFP-08-004 | pre-authentication disclosure; F-X01-005 adds the third instance |
| F-X07-004, F-DBM-11-007, F-DBM-32-002 | three drivers send raw secrets (P2) |
| F-EFN-02-001, F-EFN-03-009 | the HMAC drivers' ten-minute replay window |
| F-DBM-13-004, F-DBM-14-008 | ops roles act at AAL1, including reveal (P4) |
| F-EFA-04-003 | `whatsapp-send-otp` and `-verify-otp` have no caller |
| F-X07-001 | the SMTP password follows an admin-set host |
| F-DBM-30 (catalog comment on `invoke_admin_push_dispatch`) | the driver comment says it raises on incomplete Vault; it records and returns |

## Consolidation re-checks

Each on `x01c_1` with the production helpers restored, in a transaction rolled
back unless it is a fixture insert.

| Draft | Re-check | Output | Result |
| --- | --- | --- | --- |
| D-tables-1 | catalog: every `public` policy granting `authenticated` a write command, with `audit%`/`emit%` triggers | 19 tables; 5 with `audit_admin_action`, 4 with only `emit_*`, 9 with none, `orders` with its two status triggers | holds (F-X01-001) |
| D-tables-1 | admin AAL2 updates `modifiers.price` (3 rows), `branches.delivery_fee` (2), inserts a ×10 multiplier (1), updates `products.price` (4) | `admin_action_audit` 9 → 13, new rows all `update` on `products` with the admin as `actor`; `branch_delivery_events` 0 → 0 | holds |
| D-tables-2 | `has_sequence_privilege` over every `public` sequence; anon `setval` | `17\|t\|t`; `anon setval\|1` | holds (F-X01-003); citation corrected to `bootstrap.sql:121-122` |
| D-tables-3 | customer A inserts an address for B (deletion queued), for the admin, for a random id | `Account deletion in progress.` / RLS violation / RLS violation | holds (F-X01-004); only definition of the trigger function confirmed by `git grep` |
| D-tables-4, D-tables-5 | re-read cited lines | as quoted | hold (F-X01-009, F-X01-010), both info |
| D-tables-6 | compared with F-SCR-02-008's text | same generator, same fix; F-SCR-02-008 names the invented triggers, not the missing ones | kept as an extension, **downgraded low → info** (F-X01-011) |
| D-functions-1 | `git show fe53628:` lines 140-152 and 216-229 of the two migrations | lookup then gate, as quoted | holds (F-X01-008) |
| D-edges-1 | `git show fe53628:supabase/functions/lazywait-sync/index.ts` lines 30-53 | disabled answer at `:35`, 503 at `:43-45`, 401 at `:50-52` | holds (F-X01-005) |
| D-edges-2 | `prosrc ~* 'enabled'` for the five drivers | lazywait `f`; refund, admin push, alert `t`; deletion `f` (it has no switch) | holds (F-X01-006); one definition (`git grep`) |
| D-edges-3 | enqueue body; `public/sw.js` at `fe53628` | `on conflict (source_table, source_id) do nothing`; `renotify` true when a tag is present | holds (F-X01-007) |
| new | customer sets own `full_name` and `email` to a candidate's; admin searches | `customer_self_update\|1`; search returns 2 identical rows | F-X01-002 |
| part "functions" counts | `pg_proc` in `public`; rows outside `public` in its matrix | `240\|182`; 13 (auth 4, cron 3, net 1, storage 3, vault 2) | "14 rows" corrected to 13 |
| part "functions" counts | non-internal `pg_trigger`; `cron.job` | `93\|44`; 12 | hold |
| part "tables" counts | rows in the matrix and the policy table | 76 relations (67 tables, 1 view, 8 non-`public`); 94 policies | hold |
| part "tables" citations | `bootstrap.sql` at `fe53628` | `auth.users` grant at 229 (cited 197), storage grants 395-397 (cited 441-443), default ACL 117-122 (cited 47-118), `auth.jwt`/`auth.uid` 179-200 (cited 167-190), sequences 121-122 (cited 116-117) | corrected in place |

## Draft findings, mapped

| Draft | Final | Severity | Note |
| --- | --- | --- | --- |
| D-tables-1 | F-X01-001 | medium | unchanged |
| (consolidation) | F-X01-002 | medium | new |
| D-tables-2 | F-X01-003 | low | extends F-DBM-08-009, F-DBM-10-009 to the full set, as F-DBM-08-009 asked |
| D-tables-3 | F-X01-004 | low | unchanged |
| D-edges-1 | F-X01-005 | low | third instance of F-EFP-07-004 / F-EFP-08-004's ordering |
| D-edges-2 | F-X01-006 | low | adds a disabled-state case to F-X07-004 |
| D-edges-3 | F-X01-007 | low | unchanged |
| D-functions-1 | F-X01-008 | info | unchanged |
| D-tables-4 | F-X01-009 | info | unchanged |
| D-tables-5 | F-X01-010 | info | unchanged |
| D-tables-6 | F-X01-011 | info | downgraded from low; severity carried by F-SCR-02-008 |

No draft was dropped. No critical or high finding was confirmed in X01, so
nothing needed reporting to the owner ahead of the interim report.

## Findings

Ranked most severe first. Every finding below was re-checked during
consolidation ("Consolidation re-checks"). Phase 1 findings are cited by ID and
not re-reported; where a finding extends one, the relation is stated.

### F-X01-001 An administrator's direct writes to add-on prices, delivery fees, campaigns, loyalty multipliers, legal documents, banners and customer profiles leave no audit row

- Severity: medium
- Aspect: X01 access control; audit trail; money path
- Where: `supabase/migrations/20261007_120000_audit_trail.sql:1-4` (header: "who reset or deleted a staff account or edited the menu, prices, coupons or settings"), `:73-75` and `:353-388` (`audit_admin_action` triggers on exactly `products`, `product_variants`, `coupons`, `categories`, `app_settings`); tables an administrator can write under RLS with no `audit_admin_action` trigger: `public.modifiers` (`modifiers_admin_write`), `public.modifier_groups`, `public.product_modifier_groups`, `public.branches` (`branches_admin_write`), `public.campaigns` (`campaigns_admin_insert/update/delete`), `public.loyalty_multipliers`, `public.legal_documents`, `public.homepage_banners`, `public.profiles` (`profiles_update_own_or_admin`), and the three `branch_*_availability` tables (these emit availability events instead); console callers that write these directly: `src/lib/campaigns.ts:150-157`, `src/lib/loyaltyCampaignsApi.ts:79-93`, `src/lib/api.ts:1067` and `:1090` (branch update and delete), `:1195-1199` (banners), `:1327` (legal documents)
- Effective: yes (the policies, grants and triggers are the chain's final state)
- What is wrong: the admin audit covers five tables. Every other table an administrator can write directly through PostgREST has no audit trigger, and among them are values a customer pays or earns by: an add-on's price (`modifiers.price`), a branch's `delivery_fee` and `min_delivery_order`, a discount campaign and a loyalty multiplier. A change to any of them, made from the console or by any AAL2 admin session against the REST API, records who made it nowhere. `docs/OWNER_ACTIONS.md:5166-5169` names the five tables accurately, but the migration header promises "the menu, prices", and the catalog shows twelve admin-writable tables outside it. F-DBM-34-001 (deletes not described) and F-DBM-03-004 (no history for legal documents and banners) are narrower; neither records the coverage gap.
- Evidence: catalog query on `x01c_1` over every `public` policy that grants `authenticated` a write command, with the table's `audit%`/`emit%` triggers: `campaigns|DELETE,INSERT,UPDATE|-`, `homepage_banners|DELETE,INSERT,UPDATE|-`, `legal_documents|DELETE,INSERT,UPDATE|-`, `loyalty_multipliers|DELETE,INSERT,UPDATE|-`, `modifier_groups|ALL|-`, `modifiers|ALL|-`, `product_modifier_groups|ALL|-`, `profiles|UPDATE|-`, `branches|ALL|emit_branch_delivery_event`; only `app_settings`, `categories`, `coupons`, `product_variants`, `products` carry `audit_admin_action`. As an admin at AAL2 (`request.jwt.claims` `{"sub":<admin>,"role":"authenticated","aal":"aal2"}`, `set local role authenticated`): `update modifiers set price = price + 100` → 3 rows; `update branches set delivery_fee = 99, min_delivery_order = 0` → 2 rows; a ×10 `loyalty_multipliers` insert → 1 row; `update products set price = price + 1` → 4 rows; `admin_action_audit` 9 → 13, and the four new rows are all `update` on `products` with the admin as actor (the known positive); `branch_delivery_events` 0 → 0. Part "tables" attempts 49-51 show the same for legal documents, banners, a 90 % campaign, availability rows and a profile.
- How to reproduce or confirm: on a template clone with the production `auth.uid()`, `current_app_role()` and `jwt_has_aal2()` bodies restored ("Method: consolidation"), an admin profile and the claims above, run the statements and count `public.admin_action_audit` before and after.
- Impact: when a customer disputes an add-on price or a delivery fee, or a campaign or multiplier appears that nobody admits to, the database cannot say who changed it or when; the same holds for an admin edit to a customer's name and email and to the published legal text. Applies to every admin account, including a compromised one.
- Confidence: confirmed on the clone. Whether the console's modifier edits route through an RPC that records something itself was not traced; the database permits the unaudited direct path either way.
- Suggested fix: attach `audit_admin_table_change` with value allowlists to every table an admin can write under RLS (at least `modifiers`, `branches`, `campaigns`, `loyalty_multipliers`, `modifier_groups`, `product_modifier_groups`, `legal_documents`, `homepage_banners`, and admin edits on `profiles`), or route those writes through audited RPCs and drop the direct write policies; narrow the migration header to what is covered.
- Live step implied: a migration apply (CLAUDE.md §5, §8), named by version.

### F-X01-002 A customer can make their profile indistinguishable from a staff candidate in the console's role and comp search, so an administrator promoting or comping by name or email can pick the customer

- Severity: medium
- Aspect: X01 access control (privilege assignment); identity; money path (comp)
- Where: `supabase/migrations/20260707_120100_profiles.sql:82` (`grant update (full_name, phone_number, email) on public.profiles to authenticated`; `phone_number` was later withdrawn, `email` and `full_name` remain, see "Tables: column-only grants") with policy `profiles_update_own_or_admin`; `supabase/migrations/20260827_090000_admin_search_phone_normalization.sql:90` and `:102-103` (`public.admin_search_role_candidates`, effective body: returns `p.full_name, p.email, p.phone_number, p.role` and matches `coalesce(p.full_name, '') ilike …` or `coalesce(p.email, '') ilike …`); `src/components/admin/StaffAccessPanel.tsx:27-29` (`displayName`: `full_name || email || phone_number || id`) and `:145` (caption `user.email || user.phone_number || user.id`); `src/components/admin/CompMembersPanel.tsx:46` and `:336` (the same two expressions in the comp search); `src/lib/compMembersApi.ts:18-21` and `:92` (comp search reuses the role search); `apps/mobile/src/features/profile/profileService.ts:9-10` (the app itself writes `{ full_name, email }` from user input); `public.profiles` has no uniqueness constraint on `email`
- Effective: yes (the effective search body and grants were the ones measured)
- What is wrong: the two values the console shows to identify a person in the role editor and the comp editor, the name and the caption, are both chosen by the account holder. A customer can set `full_name` and `email` to exactly those of a person an administrator is about to promote or comp. The search then returns two rows with the same name, the same caption and the same role, and when an email is present the caption hides the phone number, the one shown field the customer cannot set. Admin and accountant access is granted by promoting an existing account (`docs/ARCHITECTURE.md:198-200`), so the step that hands out the highest privilege rests on a choice between rows the attacker can make identical. The column grant, the search and the panels are each correct on their own; no Phase 1 record covers the combination (F-DBM-13-008 and F-DBM-20-006 cover only wildcard matching in the same search; F-DBM-33 notes the column grant as a limit on `phone_verified`).
- Evidence: on `x01c_1`, a staff candidate account `new.manager@example.test` named "New Manager"; as customer A at AAL1, `update public.profiles set full_name='New Manager', email='new.manager@example.test' where id = auth.uid()` → `customer_self_update|1`. As an admin at AAL2, `admin_search_role_candidates('new.manager@example.test', 20)` returned 2 rows, both `New Manager|new.manager@example.test|customer` (fixture accounts carry no phone). Constraints on `public.profiles`: `profiles_pkey`, `profiles_id_fkey`, `profiles_loyalty_points_check` only. `git show fe53628:src/components/admin/StaffAccessPanel.tsx` line 145: `{user.email || user.phone_number || user.id}`; `CompMembersPanel.tsx` line 336: `{c.email || c.phone_number || c.id}`.
- How to reproduce or confirm: the statements above on a template clone with the helpers restored; then render either panel with the two rows (or read the two expressions) and note that nothing on screen tells them apart.
- Impact: an administrator who searches by name or email and promotes the wrong row gives a customer the `admin` or `accountant` role. The customer then enrols a TOTP factor on their own account, reaches AAL2, and has the admin console: every customer's personal data, payment settings, refunds and role changes. Through the comp editor the same mistake gives a customer free orders. It needs an administrator to choose the wrong of two identical rows and an attacker who knows the candidate's name and email beforehand; for a small team with predictable addresses that is realistic.
- Confidence: confirmed for the mechanism on the clone (identical rows returned, display expressions read); likely for an administrator choosing the wrong row, which depends on human behaviour and was not measured.
- Suggested fix: in both panels show beside every candidate something the account holder cannot set (the verified phone, the Auth email and whether it is confirmed, the creation date, a short id), and require an exact match on a verified identifier before a promotion; or provision admin and accountant accounts through `staff-accounts`, as branch and call-centre accounts already are, so promotion never selects among customer-editable rows.
- Live step implied: a console change (a merge reaches production, CLAUDE.md §13) and, if the RPC changes, a migration apply.

### F-X01-003 Every sequence in `public`, including `order_number_seq`, is writable by anon and authenticated

- Severity: low
- Aspect: X01 access control; least privilege; availability
- Where: the project default ACL (modelled at `.github/sql-ci/bootstrap.sql:121-122`, `alter default privileges in schema public grant all on sequences to anon, authenticated, service_role`); all 17 sequences: `account_deletion_resolution_audit_id_seq`, `admin_action_audit_id_seq`, `admin_push_outbox_id_seq`, `branch_availability_events_id_seq`, `branch_availability_runs_id_seq`, `branch_delivery_events_id_seq`, `branch_reference_reveals_id_seq`, `comp_member_audit_id_seq`, `comp_members_id_seq`, `lazywait_sync_requests_id_seq`, `operations_alert_runs_id_seq`, `ops_change_events_id_seq`, `order_change_events_id_seq`, `order_integrity_runs_id_seq`, `order_number_seq`, `order_status_audit_id_seq`, `role_change_audit_id_seq`
- Effective: yes on the chain; on Production it follows from the recorded default ACL and is otherwise unknown until the §7.2 read
- What is wrong: no migration grants or revokes any sequence privilege, so every sequence keeps `rwU` (USAGE, SELECT, UPDATE) for anon and authenticated from the default ACL; UPDATE is what `setval` needs. Phase 1 recorded two of the seventeen (F-DBM-08-009, F-DBM-10-009), and F-DBM-08-009 asked for the project-wide view here. The full set includes `order_number_seq`, whose rewind makes the next `set_order_number` value collide on `orders_order_number_key`, which `place_order` turns into a silent empty result (F-DBM-28-003, F-DBM-18-003).
- Evidence: on `x01c_1`, `select count(*), bool_and(has_sequence_privilege('anon',c.oid,'UPDATE')), bool_and(has_sequence_privilege('authenticated',c.oid,'UPDATE')) from pg_class c join pg_namespace n on n.oid=c.relnamespace where n.nspname='public' and c.relkind='S'` → `17|t|t`; as anon, `select setval('public.order_number_seq', 1)` → `1`. `git grep -n -i 'on sequence\|all sequences' fe53628 -- supabase/migrations` returns nothing, while the same search over `.github/sql-ci/bootstrap.sql` finds line 122 (known positive).
- How to reproduce or confirm: `begin; select set_config('request.jwt.claims','{"role":"anon"}',true); set local role anon; select setval('public.order_number_seq', 1); rollback;` on a template clone.
- Impact: not reachable through the public API as far as could be determined: `setval` lives in `pg_catalog`, which PostgREST does not expose, and the only `public` function touching a sequence is `set_order_number` (`nextval`, no caller input). It becomes an ordering outage for every customer if any route ever lets a client run SQL as anon or authenticated. Defence in depth.
- Confidence: confirmed for the privilege on the chain; "not reachable today" is likely, and depends on the hosted exposed-schema setting, which is dashboard state.
- Suggested fix: `revoke all on all sequences in schema public from anon, authenticated` (re-granting USAGE only where an invoker-rights insert needs it; none was found) and change the default ACL for sequences.
- Live step implied: a migration apply; a default-ACL change is a separate owner decision.

### F-X01-004 The account-deletion lock fires before RLS, so any signed-in user can learn whether a given user id has an account deletion pending

- Severity: low
- Aspect: X01 access control; information disclosure
- Where: `supabase/migrations/20260715_130000_account_deletion_lock.sql:46-65` (`public.enforce_account_deletion_lock`, `SECURITY DEFINER`, the only definition), `:78-86` (`enforce_deletion_lock_addresses`, `enforce_deletion_lock_push_devices`, BEFORE INSERT); `public.addresses` and `public.push_devices`, where `authenticated` holds INSERT
- Effective: yes
- What is wrong: PostgreSQL checks a policy's WITH CHECK after BEFORE ROW triggers. On `addresses` and `push_devices` the deletion-lock trigger runs first, as definer, on a row the caller could never insert, and raises `Account deletion in progress.` (HINT `account_deletion_active`) when the row's `customer_id` has an active deletion request; for any other id the caller gets the RLS error. The two answers differ, which the trigger's own comment (`:60`, "Safe, generic message — no status, id, or backend detail leaked.") does not intend.
- Evidence: on `x01c_1`, with a `queued` deletion request for customer B, as customer A at AAL1: an address insert with `customer_id = B` → `ERROR: Account deletion in progress. HINT: account_deletion_active CONTEXT: PL/pgSQL function enforce_account_deletion_lock() line 14 at RAISE`; with the admin's id and with `gen_random_uuid()` → `new row violates row-level security policy for table "addresses"`. Part "tables" attempt 12 shows the same on `push_devices`.
- How to reproduce or confirm: on a template clone, insert a row into `account_deletion_requests` for user B; as user A, `insert into public.addresses(customer_id, label, description, latitude, longitude) values (<B>, 'x', 'desc ok here', 24.7, 46.6)`, then the same with any other id.
- Impact: a signed-in attacker who knows another account's UUID can tell whether that person is deleting their account. UUIDs are not published to other customers, which keeps this low.
- Confidence: confirmed on the clone. That PostgREST passes the message and hint to the client is likely (it returns `message` and `hint`), not tested here.
- Suggested fix: return early from the trigger when the caller is a client role and `NEW.customer_id` is not `auth.uid()`, letting RLS refuse; or revoke INSERT on both tables from `authenticated` where an RPC or the own-row policy already covers the client path.
- Live step implied: a migration apply.

### F-X01-005 `lazywait-sync` tells an unauthenticated caller whether the POS integration is on and whether its trigger secret is set, before checking the secret

- Severity: low
- Aspect: X01 access control; X07 secrets (configuration disclosure)
- Where: `supabase/functions/lazywait-sync/index.ts:33-52` (at `fe53628`); `supabase/config.toml:32-33` (`verify_jwt = false`)
- Effective: yes for the pinned source; the deployed version is unknown
- What is wrong: before reading `x-sync-secret` the function builds the service-role client, reads the `lazywait` row of `integration_settings` (secret columns included), answers `200 {"status":"disabled","reason":"lazywait not enabled"}` when the row is missing or disabled, then `503 {"error":"sync trigger secret not configured"}` when the secret is blank, and only then `401`. Any internet caller can tell three configuration states apart with one POST, and every anonymous POST costs a service-role read of the provider row. Phase 1 recorded the same ordering for `payment-refund` (F-EFP-07-004) and `payment-webhook` (F-EFP-08-004); this is the third instance and the one guarding the POS. F-EFL-03 records only that a source-text test is satisfied by the `:35` early return, not the disclosure.
- Evidence: `git show fe53628:supabase/functions/lazywait-sync/index.ts`, lines 33-35: `const admin = adminClient();` / `const cfg = await getProviderConfig(admin, 'lazywait');` / `if (!cfg || !cfg.enabled) return json({ status: 'disabled', reason: 'lazywait not enabled' }, 200);`; lines 42-45: `if (!triggerSecret) { return json({ error: 'sync trigger secret not configured' }, 503); }`; lines 49-52: the constant-time compare and `401`. By contrast `lazywait-webhook/index.ts:52` answers 503 only for a missing secret, which the provider needs for its retry.
- How to reproduce or confirm: a Vitest case over the handler fakes with the `lazywait` row disabled, calling with no `x-sync-secret`: expect 401, observe 200 `disabled`; or locally with `supabase functions serve`.
- Impact: reconnaissance only: an outsider learns whether orders are currently flowing to the POS and whether the trigger is configured. No order, token or secret is exposed, and no work is done without the secret.
- Confidence: confirmed by reading the pinned handler; not executed here.
- Suggested fix: check `x-sync-secret` first and answer one indistinguishable 401 for every unauthenticated state; apply the same ordering to the other two functions in the class.
- Live step implied: a deploy of `lazywait-sync` (owner action, CLAUDE.md §5).

### F-X01-006 The POS cron driver ignores the integration's on/off switch, so a disabled Lazywait integration still receives the raw trigger secret every minute and the run ledger reads as healthy

- Severity: low
- Aspect: X01 paths out of the database; X09 reliability; X16 observability
- Where: `supabase/migrations/20260720_120000_lazywait_sync_scheduler.sql:131-272` (`public.invoke_lazywait_sync_processor`, the only definition); cron job `lazywait-sync` (`* * * * *`); `supabase/functions/lazywait-sync/index.ts:35`
- Effective: yes (one definition; the clone's body is the one measured)
- What is wrong: the driver's preflight checks that exactly one `lazywait` row exists, that `sync_trigger_secret` is non-blank and that the Vault URL exists, but never reads `enabled`, and it does not check for pending work either. With the integration switched off it still POSTs to `lazywait-sync` every minute with the raw secret in `x-sync-secret`, where the function answers 200 `disabled`. The refund, admin-push and alert drivers each check their switch. The ledger reconcile maps every 2xx to `success_2xx`, so `lazywait_sync_requests` records a disabled integration as a successful tick. This adds a disabled-state case to F-X07-004, which records that the header is sent raw.
- Evidence: on `x01c_1`, `select proname, prosrc ~* 'enabled', prosrc ~* 'secret_config' from pg_proc where proname in (<the five drivers>)` → `invoke_lazywait_sync_processor|f|t`, `invoke_payment_refund_processor|t|t`, `invoke_admin_push_dispatch|t|f`, `invoke_operations_alert_dispatch|t|f`, `invoke_account_deletion_processor|f|f` (the refund row is the known positive); `prosrc ~* 'from public\.orders'` and `prosrc ~* 'lazywait_sync_state'` are both `f` for the lazywait driver; its reconcile text includes `when r.status_code between 200 and 299 then 'success_2xx'`. Part "edges" probe P2: with `lazywait.enabled = false`, `invoke_lazywait_sync_processor() is not null` → `t`, and `net.http_request_queue` held `…/functions/v1/lazywait-sync|Content-Type,x-sync-secret|t` (sentinel present in the header).
- How to reproduce or confirm: on a clone, seed `sync_trigger_secret` and the Vault URL, leave `lazywait.enabled = false`, run the driver, read `net.http_request_queue`.
- Impact: while the POS integration is off (an incident, or before go-live in a new project), 1,440 requests a day carry the reusable trigger secret into `net.http_request_queue` and the function logs for no work, and the cron health view reports success when nothing is being sent. No order is sent: the function stops at `:35`.
- Confidence: confirmed on the clone for the queued request; the ledger outcome follows from the reconcile `CASE` and was not executed, because the harness has no `net._http_response`.
- Suggested fix: add the `enabled` check to the driver's preflight and record a distinct outcome such as `integration_disabled`.
- Live step implied: a migration apply (owner action, named by version, CLAUDE.md §8).

### F-X01-007 A password-only branch or call-centre account can make every subscribed admin device alert again and again, with no rate limit

- Severity: low
- Aspect: X01 access control (AAL1 role reaching admin devices); X08 notifications
- Where: `supabase/migrations/20260928_120000_admin_push_closure_notifications.sql:304-357` (`admin_push_enqueue_availability`, trigger at `:355-357`), `:359-405` (`admin_push_enqueue_delivery`, trigger at `:403-405`), the `on conflict (source_table, source_id) do nothing` clause in each; `public/sw.js:109-110`
- Effective: yes (only definitions; reach today depends on `admin_push_enabled` and on administrators having subscribed)
- What is wrong: each `closed` availability event and each `delivery_paused` event enqueues one admin push. The only de-duplication is per source row, and every close/reopen or pause/clear cycle creates a new source row, so the number of notices is bounded only by how fast the operator clicks. The service worker shows them with the subject `tag` and `renotify: true`, so each one re-alerts the device rather than silently replacing the last. The roles that can cause them, `branch_staff` (`is_branch_operator`) and `call_center` (`is_call_center`), sign in with a password and no second factor (F-DBM-13-004 and F-DBM-14-008 record the AAL1 decision itself).
- Evidence: part "edges" probe P3, with `admin_push_enabled = true`: branch staff at AAL1, five snooze/clear cycles on one product of its own branch → `admin_push_outbox rows|5|1` (five rows, one distinct text, all tag `product:<id>`); call centre at AAL1, pause, clear, pause → 7 rows in all. Re-read on `x01c_1`: the enqueue body acts on `new.action = 'closed'` only and inserts with `on conflict (source_table, source_id) do nothing`. `git show fe53628:public/sw.js` lines 109-110: `tag: typeof payload.tag === 'string' ? payload.tag : undefined,` / `renotify: typeof payload.tag === 'string' ? true : undefined,`. Cron job 11 drains the queue every minute. A search of the Phase 1 findings for `admin_push_enqueue` returns nothing, while `admin_push_outbox` finds `DBM-30.md` and `EFN-01.md` (known positive).
- How to reproduce or confirm: part "edges" probe P3 on a clone.
- Impact: alert fatigue for administrators and a nuisance channel for anyone holding a branch or call-centre password: every admin device buzzes for every cycle, and a real closure notice can be lost among repeats. The text is fixed copy built from branch and product names, so no free text reaches the lock screen by this path (unlike the scheduler path, F-EFN-02-001).
- Confidence: confirmed for the enqueue on the clone; how each browser treats `renotify` is from the Web Notifications API, not measured.
- Suggested fix: coalesce per `tag` within a window in the enqueue triggers (skip, or update the pending row, when one for the same subject is pending or was sent in the last few minutes).
- Live step implied: a migration apply (owner action).

### F-X01-008 Two client-callable definer functions look the row up before authorizing, so any signed-in user can tell an existing id from a missing one

- Severity: info
- Aspect: X01 access control; information disclosure
- Where: `supabase/migrations/20260917_120000_branch_reference_entries.sql:143-152` (`public.branch_reference_reveal(uuid)`); `supabase/migrations/20260916_120000_branch_delivery_requests.sql:218-228` (`public.cancel_branch_delivery_request(uuid)`)
- Effective: yes (one definition each)
- What is wrong: both functions are granted to `authenticated` and read the target row before the role check. A missing id raises `P0002`; an existing id on a branch the caller may not act on raises `42501`. Any signed-in caller, a customer included, learns whether a given entry or request id exists. `cancel_branch_delivery_request` also takes `for update` on the row before the check; the lock ends with the `42501`.
- Evidence: `git show fe53628:supabase/migrations/20260917_120000_branch_reference_entries.sql` (underscore added here) lines 143-146: `select * into v_entry from public.branch_reference_entries where id = p_entry_id; if v_entry.id is null then raise exception 'Reference entry not found' using errcode = 'P0002';`, then lines 150-151: `if not (public.is_admin() or public.is_branch_operator(v_entry.branch_id)) then raise exception … '42501'`. `20260916_120000_branch_delivery_requests.sql` lines 218-228: `select branch_id, status into v_branch, v_status … for update; if v_branch is null then raise exception 'Request not found' … 'P0002'; if not (public.is_admin() or public.is_branch_operator(v_branch)) then … '42501'`. "Functions: targeted probes": as a customer at AAL1, the branch-2 entry → `42501`, `gen_random_uuid()` → `P0002`; the same split for both functions and every non-authorized persona. Contrast `request_customer_pos_resend`, which answers `P0002` for another customer's order and for a missing one alike.
- How to reproduce or confirm: on a clone with the helpers restored, create a secret entry as an AAL2 admin and a pending request; as a customer, call both functions with the real id and with `gen_random_uuid()` and compare the SQLSTATEs.
- Impact: negligible today. The ids are random UUIDs, entry and request ids are already readable by the call centre and the branch's operator, and the oracle reveals existence only. Recorded because it is the one place in the client-callable surface where the gate order differs from the "same answer for not-yours and not-found" pattern, and a function copied from these two would inherit it.
- Confidence: confirmed on the local chain (outcomes read back as values).
- Suggested fix: fold the branch check into the lookup (`where id = p_entry_id and (is_admin() or is_branch_operator(branch_id))`) and raise one error for both cases.
- Live step implied: a migration apply (owner approval, §5); no deploy.

### F-X01-009 Three more anon-readable columns are typed to hold an administrator's user id

- Severity: info
- Aspect: X01 access control; privacy
- Where: `public.campaigns.updated_by` (`supabase/migrations/20260728_120000_discounts_campaigns.sql:56`), `public.homepage_banners.updated_by`, `public.legal_documents.updated_by`; anon SELECT policies `campaigns_select_public`, `homepage_banners_select_public`, `legal_documents_select_public`
- Effective: yes; today the values are null
- What is wrong: besides the two Phase 1 recorded (F-DBM-02-007, F-DBM-03-003), anon can read three more columns that reference `auth.users(id)` for the editing administrator. None is written by the server today (F-DBM-03-004 for banners and legal documents; F-DBM-11-008 for campaigns, where a client may write anything), so nothing leaks yet. The exposure starts the day any code begins to fill them.
- Evidence: part "tables": the foreign-key query over columns anon holds SELECT on returned `branch_delivery_zones.updated_by`, `app_settings.payment_updated_by`, `homepage_banners.updated_by`, `legal_documents.updated_by`, `push_devices.customer_id` (0 rows to anon), `campaigns.updated_by`. `grep updated_by src/lib/campaigns.ts` finds nothing; the same grep finds the column in `src/lib/api.ts:1181` (banners type).
- How to reproduce or confirm: as anon on a clone, `select updated_by from public.campaigns` (permitted, rows limited to public campaigns).
- Impact: none today; a future fix that sets `updated_by` would publish staff user ids to every visitor.
- Confidence: confirmed.
- Suggested fix: revoke anon SELECT on these columns (column-level grants, as `orders` does), or drop them in favour of the audit table.
- Live step implied: a migration apply, if acted on.

### F-X01-010 The storage UPDATE policies on both image buckets can never match a row, and an INSERT that asks for the row back is refused

- Severity: info
- Aspect: X01 access control; Storage
- Where: `supabase/migrations/20260712_130000_homepage_banners.sql:110` (`banner_images_admin_update`), `supabase/migrations/20260827_140000_product_images_bucket.sql:53` (`product_images_admin_update`); the only SELECT policies on `storage.objects` are the two `*_admin_delete_select`, which require `storage.allow_any_operation(['object.delete','object.delete_many'])`
- Effective: yes on the chain; the Storage server's exact statements are unknown here
- What is wrong: an UPDATE reaches only rows its caller can SELECT, and no SELECT policy admits anything outside a delete operation, so the UPDATE policies are inert; likewise `INSERT … RETURNING` checks SELECT policies and fails. The console uploads with `upsert: false` (`src/lib/api.ts:1217`, `:1280`) and never moves an object, so nothing breaks today. F-DBM-03-005 and F-DBM-20-004 recorded the same shape for DELETE, fixed there with a delete-scoped SELECT policy; the update side was not given one.
- Evidence: part "tables" attempts 44-46 as an AAL2 admin: a plain insert into `product-images` succeeds; the same insert with `returning name` fails with `new row violates row-level security policy for table "objects"`; `update storage.objects set bucket_id='banner-images' where name='p1.png'` affects 0 rows; with `storage.operation = object.delete` the admin sees 2 objects and deletes one (attempt 47).
- How to reproduce or confirm: those attempts on a clone, with `set_config('storage.operation', …, true)` standing in for the Storage server.
- Impact: none today. A future `upsert: true` upload or a move would fail with an RLS error that looks like a permissions bug.
- Confidence: confirmed on the harness; whether Supabase Storage issues `RETURNING` on upload was not verified (it needs the live Storage server; the harness `storage` schema is a stub).
- Suggested fix: drop the two UPDATE policies as dead, or add an update-scoped SELECT policy if replace or move is ever wanted.
- Live step implied: none unless acted on.

### F-X01-011 The generated database index also omits eight live triggers, including the order-modifier constraint triggers

- Severity: info
- Aspect: documentation truth; generator (extends F-SCR-02-008, which carries the severity)
- Where: `scripts/docs-generate.mjs:372` (`/create\s+trigger\s+([a-z0-9_]+)/g`); output `docs/reference/database.md:339-341`; sources `supabase/migrations/20260810_132000_order_modifier_contract.sql:154` (`create constraint trigger validate_new_order_item_modifiers_on_item`, and its `_on_modifier` pair) and `supabase/migrations/20260707_120200_catalog.sql:107` (`'create trigger set_%1$s_updated_at …'` in a `format()` loop)
- Effective: yes (the committed page is this output)
- What is wrong: F-SCR-02-008 records invented trigger names (`set_`, `probe`, `audit_probe`), wrong policy counts and dropped functions from the same regex approach. The PLAN.md §7.1 step 7 comparison finds the reverse error too: eight live triggers the page never lists, because the regex misses `create constraint trigger` and names built in `format()`. Two are the commit-time checks that refuse a cash order breaking modifier-group rules. The page also lists no view (`lazywait_sync_cron_health`), none of the 8 `storage.objects` policies, and no RLS state or grants, so it cannot serve as the access-control index a reviewer might take it for. Rated info because its fix is F-SCR-02-008's fix.
- Evidence: the drift table in "Effective schema and `docs/reference/database.md`" (82 names on the page, 87 in `pg_trigger`; the 8 effective-only names are listed there).
- How to reproduce or confirm: parse the trigger sentence of `database.md` and compare with `select distinct tgname from pg_trigger where not tgisinternal` on a template clone.
- Impact: a reviewer reading the page as the list of triggers does not learn that `order_items` and `order_item_modifiers` carry constraint triggers on the money path.
- Confidence: confirmed.
- Suggested fix: as F-SCR-02-008, build the page from the chain database rather than migration text; add RLS state and grants per table if the page is meant to be an access index.
- Live step implied: none.

## What could not be verified

From part "edges":

- Whether the hosted gateway enforces `verify_jwt` as `config.toml` says, and
  whether a still-valid legacy anon JWT (F-X07-007) would pass it: dashboard
  state, unknown. It would not reach data: every `verify_jwt = true`
  function either calls `getUser` or forwards the header to SQL that refuses
  `anon` (`place_customer_order` and the payment reads are not executable by
  or not visible to `anon`).
- Real `pg_net` grants and whether `service_role` can call `net.http_post`
  directly in Production (X07 Enumeration 3). Through the five drivers it
  can make the database send to the fixed Vault URLs only.
- Behaviour of the Edge Functions under real Supabase: handlers were read,
  not executed, in this part.

Added at consolidation:

- Every Production fact the matrices depend on: grants and RLS on
  `storage.buckets` and `storage.objects`, the real `pg_net`, `pg_cron` and
  Vault grants, the role each `cron.job` runs as, the exposed PostgREST schemas,
  and whether the sequence default ACL matches the recorded one. These are the
  §7.2 read-only catalog reads and need the owner's go-ahead first.
- Whether an administrator would in practice choose the wrong of two identical
  candidate rows (F-X01-002): human behaviour, not measurable here.
- That PostgREST forwards the deletion-lock `hint` to the client (F-X01-004):
  likely from PostgREST's error shape, not executed.
- The Edge Function handlers were read, not executed, in this check; their
  caller checks rest on the pinned source and the Phase 1 Vitest runs cited in
  the edge-function matrix notes.
- The working copy cannot be audited as the pinned tree until the 471
  reformatted files are restored ("Working-copy incident").

## Coverage verifier

In the working copy, `node docs/readiness/20261119-full-audit-plan/verify-coverage.mjs`
(no arguments) stops at its first check with `STALE LEDGER: 469 difference(s)
between the tree and ledger.tsv` and exit code 2, because of the 471 reformatted
files ("Working-copy incident"); it never reaches the deliverables check. That
cannot be fixed from inside `results/`.

So the same script was run on a clean copy: `git archive HEAD` extracted into the
scratchpad, committed there as a throwaway repository (blob ids depend only on
content, so they match `ledger.tsv`), and the current `results/` copied in. Exit
code 1; `DELIVERABLES: 23 problem(s)`, none about X01: six missing
`results/notes/*` files, missing `results/cross/X05*.md`, `X06*`, and `X08*` to
`X20*`, `results/live/owner-only.md` and `results/REPORT.md` (a copy of the
script with the eight-message display limit removed listed all 23). The check
can fail on this file: with one `- Live step implied:` line removed in the copy
it reported `F-X01-001 lacks "Live step implied"`; the line was then restored.

`npx prettier --write` on this file exits 0 and changes nothing, because
`.prettierignore:19` ignores `*.md`.
