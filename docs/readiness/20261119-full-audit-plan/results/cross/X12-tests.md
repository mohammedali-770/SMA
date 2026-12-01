# X12 Tests

Cross-cutting audit of the test suites, run 2026-11-24 against the default-branch tip `73f5392`.

## Scope and method

**What was enumerated, by script and not by hand.** All 14,121 code units in `units.tsv` (the ledger was built at commit `fe53628`; every file it names still exists at the tip, so units were matched by file and name, not by line). `enum.mjs` (scratch, `x12-20/X12/enum.mjs`) read every test file and every unit and wrote one row per unit to `unit-tests.tsv` (same folder): package, path, line, kind, name, role, tier, number of tests, the first four tests, a note. The per-unit file is the enumeration; the tables below are its roll-ups. Test files found: 319 Vitest files, 1 Deno file (`account-delete-scheduler/handler_test.ts`), 106 SQL suites, 1 Playwright spec, 2 shell suites for the guard hook.

**How a unit is matched to a test.**

| Tier | Meaning |
| --- | --- |
| D | A test imports the unit's file **and** uses the unit's name in code (comments and string contents stripped). |
| I | A test imports the file; the unit's name is not used (an unexported helper, or only reached through another export). |
| T | The file is only reached through the import closure of a test (for example a Deno handler loaded by a fixture). |
| X | A test runs the file as a process (the hook suites run the guard; scripts run by `execFileSync`). |
| PN / PF | A test only **reads the file as text** (`readFileSync`, `new URL(..., import.meta.url)`, `join(__dirname, ...)`); PN also names the unit in its text, PF does not. |
| PS | The file is read only as one of more than six files by a sweep test (for example "no handler imports supabase-js"). Evidence about one property, not about the unit. |
| S / SM / ST | A SQL suite names the object outside strings and comments (S); or the suite asserts the exact error text the function raises (SM); or it names a trigger that runs the function (ST). |
| SS | A SQL suite names the object only inside a string (a catalog assertion). |
| SI | A trigger function: a suite runs DML on the table the trigger is on. Weak, and noisy (almost every suite touches `orders`). |
| SQ | Only a quarantined suite names it. |
| N | No test names it. |

Roles that are not scored: test code itself (8,144 units: `it`, `describe`, helpers inside test files), type-only exports (654), SQL-CI harness files (78), and the `do` blocks inside migrations (100: a migration's own self-check, not a test).

**Limits of the matching, stated so the tables are not over-read.**

1. It is **name-level**. `N` means no test names the object, not that nothing exercises it. A trigger function, a policy or a helper can be run by a suite that never names it (for example `claim_comp_membership` is exercised by effect in `comp_members_test.sql`, see F-DBT-06 mutant M1). Where it matters, the weighted areas were checked by hand and by mutant, below.
2. For migration statement kinds (`insert into`, `update`, `grant`, `alter table`) the tier is for the **object the statement names**, not for the statement.
3. A tier of D, I or T says a test loads the code. It does not say the test would fail if the code were wrong. That is what the mutants (section 5) are for.
4. "Superseded" function definitions (a later migration redefines the function) are listed separately and not scored: 145 units.

**Executed (all local, nothing live).** A PostgreSQL 16 cluster was already running on this machine. I created one database from `.github/sql-ci/bootstrap.sql`, the 144 migrations in filename order, `harness.sql` and `seed.sql` (it applied cleanly in 6 seconds), cloned it per test, ran single suites against mutants, and dropped it. For TypeScript I copied the sources into a scratch folder (`x12-20/X12/mutws`, `node_modules` symlinked) and mutated copies there. **No product file in the audit worktrees was edited.** About 45 single-suite runs and 25 Vitest runs on named files; no package-wide run (an attempt to run all of `supabase/functions` was refused by the harness and was not retried; the targeted runs below are what the mutants rest on).

**Not run.** Line coverage (PLAN section 7.1 item 9): no coverage tool is configured, see F-X12-009. Playwright. Deno. The CI SQL job itself. `deno test`. Whether the five concurrency suites run or skip in the CI container: not readable from here (F-X12-008).

## Totals

| Class | Units |
| --- | ---: |
| Test code (not scored) | 8,144 |
| Type-only exports (not scored) | 654 |
| Harness files (not scored) | 78 |
| Migration self-check `do` blocks (not scored) | 100 |
| Superseded or dropped function definitions (not scored) | 145 |
| **Code units scored** | **5,000** |
| behaviour: D, X, S, SM, ST | 2,847 |
| indirect: I, T | 652 |
| source text only: PN, PF, PS | 234 |
| name in a string, or implicit through a trigger: SS, SI | 152 |
| only a quarantined suite: SQ | 19 |
| **none: N** | **1,096** |

Of the 1,096, 758 are migration statements (index and policy definitions, seed inserts, grants and revokes whose object no suite names; the kind table below), 98 are CI workflow steps, 138 are mobile-app units, 97 are scripts, `package.json` entries and design-system files that CI runs as a gate but no test covers, and 5 are console units.

## 1. Roll-ups of the per-unit enumeration

### 1.1 By package (every package that has code units)

Columns are counts of scored units. Packages with no code units (documents, SQL suites, test directories) are omitted.

| Package | Scope | code units | behaviour (D+X+S+SM+ST) | indirect (I+T) | pin (PN+PF+PS) | name-only or implicit (SS+SI) | quarantined (SQ) | none | superseded |
|---|---|---:|---:|---:|---:|---:|---:|---:|---:|
| GOV-01 | Agent rules and guard hook | 18 | 18 | 0 | 0 | 0 | 0 | 0 | 0 |
| CIW-01 | CI workflows | 119 | 0 | 0 | 21 | 0 | 0 | 98 | 0 |
| SCR-01 | Repository scripts | 24 | 7 | 8 | 0 | 0 | 0 | 9 | 0 |
| SCR-02 | Repository scripts | 31 | 2 | 1 | 0 | 0 | 0 | 28 | 0 |
| SCR-03 | Repository scripts | 20 | 5 | 2 | 2 | 0 | 0 | 11 | 0 |
| SQH-01 | SQL CI harness, seed and Supabase config | 8 | 0 | 0 | 0 | 0 | 0 | 8 | 0 |
| CFG-01 | Root config, entry pages and top-level readmes | 24 | 0 | 0 | 1 | 0 | 0 | 23 | 0 |
| DBM-01 | Database migrations, in apply order | 210 | 108 | 0 | 0 | 4 | 0 | 98 | 12 |
| DBM-02 | Database migrations, in apply order | 132 | 111 | 0 | 0 | 1 | 7 | 13 | 15 |
| DBM-03 | Database migrations, in apply order | 170 | 77 | 0 | 0 | 6 | 0 | 87 | 10 |
| DBM-04 | Database migrations, in apply order | 151 | 88 | 0 | 0 | 10 | 1 | 52 | 10 |
| DBM-05 | Database migrations, in apply order | 125 | 98 | 0 | 0 | 8 | 4 | 15 | 6 |
| DBM-06 | Database migrations, in apply order | 70 | 43 | 0 | 0 | 1 | 0 | 26 | 2 |
| DBM-07 | Database migrations, in apply order | 4 | 4 | 0 | 0 | 0 | 0 | 0 | 2 |
| DBM-08 | Database migrations, in apply order | 121 | 92 | 0 | 0 | 0 | 0 | 29 | 7 |
| DBM-09 | Database migrations, in apply order | 10 | 4 | 0 | 0 | 5 | 0 | 1 | 2 |
| DBM-10 | Database migrations, in apply order | 116 | 65 | 0 | 0 | 16 | 0 | 35 | 12 |
| DBM-11 | Database migrations, in apply order | 73 | 46 | 0 | 0 | 2 | 1 | 24 | 5 |
| DBM-12 | Database migrations, in apply order | 24 | 19 | 0 | 0 | 1 | 0 | 4 | 4 |
| DBM-13 | Database migrations, in apply order | 200 | 99 | 0 | 0 | 20 | 0 | 81 | 5 |
| DBM-14 | Database migrations, in apply order | 181 | 102 | 0 | 0 | 11 | 0 | 68 | 4 |
| DBM-15 | Database migrations, in apply order | 2 | 1 | 0 | 0 | 0 | 0 | 1 | 1 |
| DBM-16 | Database migrations, in apply order | 6 | 3 | 0 | 0 | 0 | 0 | 3 | 3 |
| DBM-17 | Database migrations, in apply order | 98 | 78 | 0 | 0 | 3 | 6 | 11 | 8 |
| DBM-18 | Database migrations, in apply order | 31 | 31 | 0 | 0 | 0 | 0 | 0 | 7 |
| DBM-19 | Database migrations, in apply order | 69 | 53 | 0 | 0 | 4 | 0 | 12 | 6 |
| DBM-20 | Database migrations, in apply order | 98 | 64 | 0 | 0 | 9 | 0 | 25 | 5 |
| DBM-21 | Database migrations, in apply order | 46 | 30 | 0 | 0 | 0 | 0 | 16 | 1 |
| DBM-22 | Database migrations, in apply order | 56 | 50 | 0 | 3 | 1 | 0 | 2 | 3 |
| DBM-23 | Database migrations, in apply order | 29 | 29 | 0 | 0 | 0 | 0 | 0 | 2 |
| DBM-24 | Database migrations, in apply order | 40 | 26 | 0 | 0 | 1 | 0 | 13 | 3 |
| DBM-25 | Database migrations, in apply order | 64 | 46 | 0 | 0 | 3 | 0 | 15 | 0 |
| DBM-26 | Database migrations, in apply order | 56 | 49 | 0 | 0 | 0 | 0 | 7 | 1 |
| DBM-27 | Database migrations, in apply order | 62 | 40 | 0 | 0 | 3 | 0 | 19 | 0 |
| DBM-28 | Database migrations, in apply order | 9 | 9 | 0 | 0 | 0 | 0 | 0 | 0 |
| DBM-29 | Database migrations, in apply order | 6 | 2 | 0 | 3 | 1 | 0 | 0 | 1 |
| DBM-30 | Database migrations, in apply order | 80 | 52 | 0 | 9 | 5 | 0 | 14 | 0 |
| DBM-31 | Database migrations, in apply order | 12 | 11 | 0 | 0 | 1 | 0 | 0 | 0 |
| DBM-32 | Database migrations, in apply order | 27 | 24 | 0 | 1 | 2 | 0 | 0 | 3 |
| DBM-33 | Database migrations, in apply order | 40 | 14 | 0 | 18 | 3 | 0 | 5 | 1 |
| DBM-34 | Database migrations, in apply order | 71 | 27 | 0 | 0 | 3 | 0 | 41 | 0 |
| DBM-35 | Database migrations, in apply order | 29 | 28 | 0 | 0 | 1 | 0 | 0 | 1 |
| DBM-36 | Database migrations, in apply order | 52 | 32 | 0 | 0 | 0 | 0 | 20 | 3 |
| DBM-37 | Database migrations, in apply order | 26 | 26 | 0 | 0 | 0 | 0 | 0 | 0 |
| DBM-38 | Database migrations, in apply order | 55 | 36 | 0 | 0 | 0 | 0 | 19 | 0 |
| DBM-39 | Database migrations, in apply order | 38 | 9 | 0 | 0 | 27 | 0 | 2 | 0 |
| EFA-01 | Edge Functions: auth, OTP, WhatsApp, account deletion, staff, shared core | 37 | 28 | 9 | 0 | 0 | 0 | 0 | 0 |
| EFA-02 | Edge Functions: auth, OTP, WhatsApp, account deletion, staff, shared core | 23 | 12 | 11 | 0 | 0 | 0 | 0 | 0 |
| EFA-03 | Edge Functions: auth, OTP, WhatsApp, account deletion, staff, shared core | 49 | 18 | 5 | 26 | 0 | 0 | 0 | 0 |
| EFA-04 | Edge Functions: auth, OTP, WhatsApp, account deletion, staff, shared core | 8 | 0 | 0 | 8 | 0 | 0 | 0 | 0 |
| EFP-01 | Edge Functions: payments | 32 | 14 | 18 | 0 | 0 | 0 | 0 | 0 |
| EFP-03 | Edge Functions: payments | 54 | 49 | 5 | 0 | 0 | 0 | 0 | 0 |
| EFP-04 | Edge Functions: payments | 34 | 19 | 15 | 0 | 0 | 0 | 0 | 0 |
| EFP-05 | Edge Functions: payments | 5 | 4 | 1 | 0 | 0 | 0 | 0 | 0 |
| EFP-06 | Edge Functions: payments | 9 | 6 | 2 | 1 | 0 | 0 | 0 | 0 |
| EFP-07 | Edge Functions: payments | 21 | 4 | 11 | 6 | 0 | 0 | 0 | 0 |
| EFP-08 | Edge Functions: payments | 14 | 0 | 14 | 0 | 0 | 0 | 0 | 0 |
| EFL-02 | Edge Functions: POS (Lazywait) and order intake | 40 | 29 | 11 | 0 | 0 | 0 | 0 | 0 |
| EFL-03 | Edge Functions: POS (Lazywait) and order intake | 51 | 38 | 13 | 0 | 0 | 0 | 0 | 0 |
| EFL-04 | Edge Functions: POS (Lazywait) and order intake | 14 | 5 | 9 | 0 | 0 | 0 | 0 | 0 |
| EFL-05 | Edge Functions: POS (Lazywait) and order intake | 7 | 0 | 3 | 4 | 0 | 0 | 0 | 0 |
| EFN-01 | Edge Functions: push and alert dispatch | 22 | 13 | 9 | 0 | 0 | 0 | 0 | 0 |
| EFN-02 | Edge Functions: push and alert dispatch | 43 | 28 | 8 | 7 | 0 | 0 | 0 | 0 |
| EFN-03 | Edge Functions: push and alert dispatch | 19 | 7 | 9 | 3 | 0 | 0 | 0 | 0 |
| MLB-01 | Mobile: lib, services, store | 77 | 20 | 52 | 0 | 0 | 0 | 5 | 0 |
| MLB-02 | Mobile: lib, services, store | 69 | 36 | 22 | 0 | 0 | 0 | 11 | 0 |
| MLB-03 | Mobile: lib, services, store | 48 | 33 | 12 | 0 | 0 | 0 | 3 | 0 |
| MLB-04 | Mobile: lib, services, store | 19 | 9 | 10 | 0 | 0 | 0 | 0 | 0 |
| MLB-05 | Mobile: lib, services, store | 18 | 2 | 16 | 0 | 0 | 0 | 0 | 0 |
| MLB-06 | Mobile: lib, services, store | 10 | 0 | 10 | 0 | 0 | 0 | 0 | 0 |
| MLB-07 | Mobile: lib, services, store | 24 | 17 | 7 | 0 | 0 | 0 | 0 | 0 |
| MCO-01 | Mobile: checkout | 3 | 0 | 0 | 3 | 0 | 0 | 0 | 0 |
| MCO-02 | Mobile: checkout | 37 | 28 | 5 | 0 | 0 | 0 | 4 | 0 |
| MCO-03 | Mobile: checkout | 13 | 4 | 4 | 0 | 0 | 0 | 5 | 0 |
| MCO-04 | Mobile: checkout | 20 | 4 | 6 | 4 | 0 | 0 | 6 | 0 |
| MCA-01 | Mobile: cart, menu, product | 44 | 20 | 19 | 3 | 0 | 0 | 2 | 0 |
| MCA-02 | Mobile: cart, menu, product | 45 | 15 | 22 | 7 | 0 | 0 | 1 | 0 |
| MCA-03 | Mobile: cart, menu, product | 8 | 7 | 0 | 1 | 0 | 0 | 0 | 0 |
| MOR-01 | Mobile: order and orders | 34 | 27 | 3 | 4 | 0 | 0 | 0 | 0 |
| MOR-02 | Mobile: order and orders | 10 | 8 | 1 | 1 | 0 | 0 | 0 | 0 |
| MOR-03 | Mobile: order and orders | 25 | 12 | 8 | 4 | 0 | 0 | 1 | 0 |
| MAU-01 | Mobile: auth, OTP, onboarding, account, notifications, profile, legal | 31 | 18 | 4 | 6 | 0 | 0 | 3 | 0 |
| MAU-02 | Mobile: auth, OTP, onboarding, account, notifications, profile, legal | 53 | 23 | 9 | 17 | 0 | 0 | 4 | 0 |
| MAU-03 | Mobile: auth, OTP, onboarding, account, notifications, profile, legal | 39 | 15 | 1 | 5 | 0 | 0 | 18 | 0 |
| MAU-04 | Mobile: auth, OTP, onboarding, account, notifications, profile, legal | 35 | 27 | 3 | 3 | 0 | 0 | 2 | 0 |
| MUI-01 | Mobile: routes, components, design system, theme, i18n, types, utils, dev | 56 | 1 | 15 | 19 | 0 | 0 | 21 | 0 |
| MUI-02 | Mobile: routes, components, design system, theme, i18n, types, utils, dev | 50 | 22 | 9 | 8 | 0 | 0 | 11 | 0 |
| MUI-03 | Mobile: routes, components, design system, theme, i18n, types, utils, dev | 52 | 6 | 10 | 13 | 0 | 0 | 23 | 0 |
| MUI-04 | Mobile: routes, components, design system, theme, i18n, types, utils, dev | 33 | 8 | 7 | 0 | 0 | 0 | 18 | 0 |
| MUI-05 | Mobile: routes, components, design system, theme, i18n, types, utils, dev | 13 | 9 | 4 | 0 | 0 | 0 | 0 | 0 |
| MCF-01 | Mobile: project config, plugins, scripts, locales | 25 | 15 | 3 | 7 | 0 | 0 | 0 | 0 |
| WLB-01 | Console: lib | 39 | 20 | 19 | 0 | 0 | 0 | 0 | 0 |
| WLB-02 | Console: lib | 38 | 25 | 13 | 0 | 0 | 0 | 0 | 0 |
| WLB-03 | Console: lib | 25 | 17 | 8 | 0 | 0 | 0 | 0 | 0 |
| WLB-04 | Console: lib | 49 | 33 | 16 | 0 | 0 | 0 | 0 | 0 |
| WLB-05 | Console: lib | 43 | 32 | 11 | 0 | 0 | 0 | 0 | 0 |
| WLB-06 | Console: lib | 32 | 23 | 9 | 0 | 0 | 0 | 0 | 0 |
| WLB-07 | Console: lib | 35 | 27 | 5 | 0 | 0 | 0 | 3 | 0 |
| WLB-08 | Console: lib | 31 | 21 | 10 | 0 | 0 | 0 | 0 | 0 |
| WCO-01 | Console: shell, context, shared components, design system, legal, utils | 14 | 3 | 11 | 0 | 0 | 0 | 0 | 0 |
| WCO-02 | Console: shell, context, shared components, design system, legal, utils | 11 | 2 | 9 | 0 | 0 | 0 | 0 | 0 |
| WCO-03 | Console: shell, context, shared components, design system, legal, utils | 12 | 8 | 4 | 0 | 0 | 0 | 0 | 0 |
| WCO-04 | Console: shell, context, shared components, design system, legal, utils | 16 | 6 | 10 | 0 | 0 | 0 | 0 | 0 |
| WCO-05 | Console: shell, context, shared components, design system, legal, utils | 43 | 29 | 6 | 8 | 0 | 0 | 0 | 0 |
| WCO-06 | Console: shell, context, shared components, design system, legal, utils | 3 | 1 | 0 | 0 | 0 | 0 | 2 | 0 |
| WAD-01 | Console: admin panels | 10 | 3 | 7 | 0 | 0 | 0 | 0 | 0 |
| WAD-02 | Console: admin panels | 7 | 2 | 5 | 0 | 0 | 0 | 0 | 0 |
| WAD-03 | Console: admin panels | 14 | 6 | 8 | 0 | 0 | 0 | 0 | 0 |
| WAD-04 | Console: admin panels | 9 | 6 | 3 | 0 | 0 | 0 | 0 | 0 |
| WAD-05 | Console: admin panels | 1 | 1 | 0 | 0 | 0 | 0 | 0 | 0 |
| WAD-06 | Console: admin panels | 3 | 2 | 1 | 0 | 0 | 0 | 0 | 0 |
| WAD-07 | Console: admin panels | 4 | 3 | 1 | 0 | 0 | 0 | 0 | 0 |
| WAD-08 | Console: admin panels | 1 | 1 | 0 | 0 | 0 | 0 | 0 | 0 |
| WAD-09 | Console: admin panels | 12 | 8 | 4 | 0 | 0 | 0 | 0 | 0 |
| WAD-10 | Console: admin panels | 2 | 0 | 2 | 0 | 0 | 0 | 0 | 0 |
| WAV-01 | Console: admin views | 24 | 15 | 9 | 0 | 0 | 0 | 0 | 0 |
| WAV-02 | Console: admin views | 31 | 26 | 5 | 0 | 0 | 0 | 0 | 0 |
| WAV-03 | Console: admin views | 30 | 23 | 7 | 0 | 0 | 0 | 0 | 0 |
| WAV-04 | Console: admin views | 31 | 24 | 7 | 0 | 0 | 0 | 0 | 0 |
| WAV-05 | Console: admin views | 26 | 13 | 13 | 0 | 0 | 0 | 0 | 0 |
| WOP-01 | Console: branch operations | 3 | 2 | 1 | 0 | 0 | 0 | 0 | 0 |
| WOP-02 | Console: branch operations | 12 | 3 | 9 | 0 | 0 | 0 | 0 | 0 |
| WOP-03 | Console: branch operations | 36 | 30 | 6 | 0 | 0 | 0 | 0 | 0 |
| WOP-04 | Console: branch operations | 15 | 10 | 5 | 0 | 0 | 0 | 0 | 0 |
| WOP-05 | Console: branch operations | 4 | 2 | 2 | 0 | 0 | 0 | 0 | 0 |
| E2E-01 | End-to-end tests, design-system source, public and static assets | 24 | 2 | 0 | 8 | 0 | 0 | 14 | 0 |
| SKL-01 | Vendored agent skills | 4 | 0 | 0 | 0 | 0 | 0 | 4 | 0 |

### 1.2 Migration units by statement kind

Non-superseded units. "Tested by name" is tier S, SM or ST; "weak" is SS, SI or SQ; "pin" is PN, PF or PS.

| kind | units | tested by name (S) | name-only/implicit/quarantined | pin only | none |
|---|---:|---:|---:|---:|---:|
| insert into | 405 | 326 | 0 | 0 | 79 |
| revoke | 393 | 279 | 28 | 8 | 78 |
| update | 374 | 369 | 0 | 0 | 5 |
| grant | 322 | 227 | 24 | 7 | 64 |
| function | 239 | 152 | 47 | 6 | 34 |
| alter table | 211 | 210 | 0 | 0 | 1 |
| index | 151 | 0 | 28 | 3 | 120 |
| drop policy | 105 | 3 | 3 | 2 | 97 |
| policy | 96 | 3 | 3 | 2 | 88 |
| drop trigger | 89 | 8 | 7 | 3 | 71 |
| trigger | 88 | 8 | 5 | 3 | 72 |
| table | 67 | 65 | 0 | 0 | 2 |
| delete from | 51 | 50 | 0 | 0 | 1 |
| unique index | 25 | 1 | 0 | 0 | 24 |
| drop function | 24 | 12 | 5 | 0 | 7 |
| extension | 14 | 0 | 11 | 0 | 3 |
| alter policy | 13 | 6 | 4 | 0 | 3 |
| cron.unschedule | 7 | 2 | 5 | 0 | 0 |
| drop index | 5 | 0 | 0 | 0 | 5 |
| alter function | 5 | 4 | 0 | 0 | 1 |
| drop table | 3 | 0 | 0 | 0 | 3 |
| sequence | 1 | 1 | 0 | 0 | 0 |
| view | 1 | 0 | 1 | 0 | 0 |

`policy`, `trigger` and `index` rows are mostly `none` because suites exercise policies and triggers by behaviour (a role switch, a DML statement), not by name. Section 3.2 measures the policy case separately.

### 1.3 Code outside migrations, by area

| area | code units | D | X | I | T | source text only | none |
| --- | ---: | ---: | ---: | ---: | ---: | ---: | ---: |
| edge functions | 482 | 274 | 0 | 119 | 34 | 55 | 0 |
| mobile app | 891 | 372 | 14 | 170 | 92 | 105 | 138 |
| staff console | 666 | 427 | 0 | 145 | 81 | 8 | 5 |
| scripts, `package.json`, design-system, hook, skills | 142 | 13 | 19 | 11 | 0 | 10 | 89 |
| CI workflows (jobs, steps) | 119 | 0 | 0 | 0 | 0 | 21 | 98 |
| other (seed, `.d.ts`) | 11 | 0 | 2 | 0 | 0 | 1 | 8 |

Console and edge code are almost all loaded by some test. The mobile app is the weak side: React Native screens cannot be rendered under the Vitest `node` environment (the config says mobile tests must import only framework-free modules), so 105 mobile units are source-text pins and 138 are not touched at all. The 89 `none` units among scripts are CI gates themselves (`docs-generate`, `format-check`, `check-workflow-pins`, the logo and Play builders): CI runs them as steps, so they are exercised by CI, but no test pins what they refuse.

## 2. The suites and what runs them

| Suite | Files | Run by | Gate |
| --- | ---: | --- | --- |
| Vitest (`npm test`; `vitest.config.ts` includes `src`, `supabase/functions`, `apps/mobile/src`, `apps/mobile/plugins`) | 319 | `design-system.yml`, step "Unit tests", unfiltered `pull_request`, after both installs | required context `design-system` |
| Deno handler test (`supabase/functions/*/*_test.ts`) | 1 | `production-gates.yml` job "Edge Function typecheck (Deno)" | required |
| SQL suites (`supabase/tests/*.sql`, one cloned database each) | 106 (104 gate, 2 quarantined) | `sql-suites.yml` through `.github/sql-ci/run.sh`; the `gate` job always reports | required context `SQL suites gate` |
| SQL "existing data" stage | 1 script | same job, **report only** (`SQL_CI_EXISTING_DATA_BLOCKING` unset) | not a gate |
| Playwright guest journey | 1 spec (2 tests) | `production-gates.yml` build job | required |
| Guard hook, two shell suites | 2 | `change-control.yml`, the second with `GUARD_TEST_STRICT=1` | not required (CLAUDE.md section 11) |
| Test-phone allowlist check | 1 script | `docs.yml` / `npm run docs:check` | Documentation context, not required (section 12) |

No test file is orphaned: every `*.test.*`, `*_test.*` and `test*.sh` in the tree is picked up by one of these runners. There is no `.skip`, `.todo`, `.only` or `xit` anywhere in the three TypeScript code bases; two `skipIf` calls exist (section 6). No coverage tool is configured.

## 3. Findings of the enumeration, by area

### 3.1 Edge Function handlers (all 24 `Deno.serve` units)

Tier is for the handler itself. "Behaviour" means a Vitest file loads `index.ts` through a fixture (`loadHandler`, `paymentRuntime.ts`) with a fake database and runs requests through it.

| Function | Lines | Evidence | Verdict |
| --- | ---: | --- | --- |
| payment-initiate | 646 | `paymentInitiateGuards`, `paymentInitiateSingleInvoice`, `paymentPosTiming`, `paymentAfterResponse` through `FakePaymentDb` and `FakeMoyasar` | behaviour, against a model of the database |
| payment-verify | 384 | `paymentVerifyTerminal`, `moyasarDuplicatePayment` | behaviour, same model |
| payment-webhook | 332 | `paymentWebhookDeferral`, `moyasarDuplicatePayment` | behaviour, same model |
| payment-refund | 338 | `paymentRefundQueue`, `moyasarRefund` | behaviour, same model |
| lazywait-sync | 923 | `lazywaitCancelledGate`, `lazywaitOrderPayments`, `lazywaitPaidLookupDeferral`, `lazywait.test` | behaviour, fake database |
| push-dispatch | 785 | `pushPosSyncCancelled`, `pushStaleAudienceCopy` (loaded) plus five pin files | behaviour for stale messages, cancelled orders, copy and audience; **not** for the admin gate or the preference filters (F-X12-003, F-X12-004) |
| account-delete-scheduler | 10 | `handler_test.ts` (Deno) runs `handler.ts` | behaviour (the only Deno test) |
| account-delete-process | 227 | helpers unit-tested (`accountDeletion.test`); handler only swept | source text |
| account-delete-request | 178 | sweeps only | source text |
| auth-send-sms-whatsapp | 157 | `whatsappLoginSendWiring` (text); limiter tested in SQL | source text |
| staff-accounts | 245 | `guards.test`, `audit.test` (helpers); handler pinned by `auditTrailWiring` | source text |
| whatsapp-send-otp | 62 | sweeps only | source text |
| whatsapp-verify-otp | 61 | **no test names it**; the RPCs it calls (`otp_get_active_challenge`, `otp_increment_attempt`, `otp_consume`) are named by no suite | **none** |
| whatsapp-webhook | 85 | sweeps only | **none** |
| whatsapp-test-config | 73 | sweeps only | source text |
| payment-return | 84 | `returnLink.test` covers the link helper; handler swept | source text |
| payment-test-config | 344 | `paymentWiring` (text) | source text |
| payment-admin-test-return | 76 | `paymentWiring` (text) | source text |
| order-intake | 485 | `orderRefusalWiring`, `orderIntakeSyncWiring`, `restNoSupabaseJs` (text) | source text, on the order entry point |
| lazywait-webhook | 111 | `syncLog.test` covers a helper | **none** for the handler |
| lazywait-catalog | 129 | sweeps only (F-EFA-01-007) | **none** |
| admin-push-dispatch | 468 | `adminPushWiring` (text), `adminPush.test`, `webPush.test` (helpers) | source text (F-EFN-01-005) |
| operations-alert-dispatch | 303 | `alertDispatchWiring` (text), `smtpTarget.test` | source text |
| email-test-config | 131 | `emailTestConfigWiring` (text), `smtpTarget.test` | source text |

So 7 of 24 handlers have a behavioural test, and 17 have source-text pins or nothing (F-X12-007). The payment handlers' tests run against `__fixtures__/paymentFakes.ts` (944 lines), a hand-written model of the tables and RPCs; its header says each piece is modelled "from the SQL", and nothing ties the model to the migrations (F-X12-010).

### 3.2 SQL: functions, RLS and what is named

**Effective functions** (239, superseded and dropped removed): 148 S, 3 ST, 1 SM, 16 SS, 28 SI (trigger functions), 3 SQ, 6 pin-only, 34 N.

**The 33 non-trigger functions no suite names** (the 34th N is trigger `handle_auth_user_phone_confirmed`). A function named here may still run through another function that is tested; the ones that matter are marked.

- Money and loyalty: `adjust_loyalty_points` (admin adds or removes spendable points, `is_admin()` gate), `list_failed_order_refunds`, `expire_stale_order_refund_claims`, `admin_coupon_usage_counts`, `claim_comp_membership` (exercised by effect: F-DBT-06 mutant M1).
- Settings and secrets: `upsert_integration_settings` (writes provider secrets), `set_payment_settings`, `list_integration_settings`, `operations_alert_settings_safe`.
- Authentication: `otp_get_active_challenge`, `otp_increment_attempt`, `otp_consume`, `record_whatsapp_message`, `whatsapp_login_enabled`, `has_active_account_deletion`, `verify_account_deletion_process_secret`.
- Push: `register_push_device` (decides token ownership and the consent defaults), `deactivate_push_device` (owner-scoped).
- Orders and POS: `record_order_sync`, `pos_next_attempt_at`, `pos_confirmation_channel_active`, `customer_pos_resend_window`, `customer_manual_pos_resend_eligibility`, `caller_can_read_order` (the helper behind the order read policies; exercised through the policies), `order_integrity_admin_summary`.
- Delivery areas and ops: `clear_branch_delivery_zone`, `clear_delivery_area_disabled`, `admin_update_delivery_area`, `admin_delete_delivery_area`, `emit_ops_change_event`, `operations_alerts_safe_bool`, `operations_alerts_state_label`, `operations_alerts_apply_rollup_correlation`.

**RLS.** 69 tables in `public` have RLS on. 61 are named by at least one suite that switches to a client role. Eight are not: `homepage_banners` (5 policies), `legal_documents` (5; no suite names it at all), `lazywait_catalog_items`, `lazywait_catalog_pulls`, `lazywait_sync_requests`, `operations_digest_runs`, `order_integrity_config`, `whatsapp_message_logs`. The first two carry write policies gated on `is_admin()`; F-X12-005.

**SQL assertions that cannot fail.** A scan of all 106 suites for `raise exception 'FAIL...'` (default errcode `P0001`) directly followed by `exception when sqlstate 'P0001' | raise_exception | others`: the handler catches the test's own failure.

| Site | Guard it names | Verdict |
| --- | --- | --- |
| `order_confirmation_state_machine_test.sql:463-464` | refunded to pending refused | **vacuous**; mutant survives all nine refund suites (F-X12-001) |
| `order_confirmation_state_machine_test.sql:468-469` | refunded to none refused | **vacuous** |
| `order_confirmation_state_machine_test.sql:480-481` | pending to refunded refused | **vacuous** |
| `operations_alerts_digest_test.sql:859-860` | unsupported language raises | **vacuous**, F-DBT-15-001; mutant re-confirmed here |
| `comp_members_test.sql:180-181` | duplicate comp add refused | vacuous at the site; the mutant is still caught, by a later audit check (`:201`) |
| `loyalty_points_reservation_test.sql:260` | zero-total session refused | safe: reads `pg_exception_hint` |
| `operations_alert_email_dispatch_test.sql:315` | driver fails closed | safe: re-checks `sqlerrm` |
| `order_item_notes_test.sql:235` | over-long note refused | safe: re-raises its own message |
| `place_order_variants_test.sql:292` | cross-product tier refused | safe: re-raises its own message |

Comparison traps are a separate and larger class: 1,324 `if ... <> ... then raise` lines in the suites have no `is distinct from`, `coalesce` or null test. They were not evaluated site by site; the tier reads found them (F-DBT-01-002, F-DBT-02-002, F-DBT-17-002, F-DBT-18-003) and this audit adds no count to them.

### 3.3 Tests that only read source text (pure pins)

40 Vitest files read product source and import none of it; a further 89 do both. The 40 pure pins, with how many of their `it` blocks match text and call no imported code:

| Test file | it blocks | text-matching blocks that call no imported code |
|---|---:|---:|
| apps/mobile/src/components/headerInset.test.ts | 6 | 2 |
| apps/mobile/src/components/iosPurposeStrings.test.ts | 11 | 2 |
| apps/mobile/src/design-system/ui/statusInkWiring.test.ts | 8 | 8 |
| apps/mobile/src/dev/fixtureSafety.test.ts | 8 | 8 |
| apps/mobile/src/features/auth/guestBrowsingWiring.test.ts | 13 | 13 |
| apps/mobile/src/features/auth/signInA11yWiring.test.ts | 4 | 4 |
| apps/mobile/src/features/checkout/checkoutSessionKeyWiring.test.ts | 8 | 8 |
| apps/mobile/src/features/menu/bannerFetchOwnership.test.ts | 5 | 5 |
| apps/mobile/src/features/onboarding/permissionPromptsWiring.test.ts | 10 | 5 |
| apps/mobile/src/features/order/brandMarkPriority.test.ts | 2 | 2 |
| apps/mobile/src/features/order/stackedTabsWiring.test.ts | 3 | 2 |
| apps/mobile/src/lib/errors/orderRefusalWiring.test.ts | 3 | 2 |
| apps/mobile/src/lib/webExportConfig.test.ts | 1 | 0 |
| apps/mobile/src/lib/webExportSourceMaps.test.ts | 18 | 9 |
| apps/mobile/src/lib/webIndexTemplate.test.ts | 5 | 4 |
| apps/mobile/src/services/rpcContractParity.test.ts | 20 | 0 |
| apps/mobile/src/theme/paletteBinding.test.ts | 2 | 0 |
| apps/mobile/src/types/webviewTypeShim.test.ts | 4 | 2 |
| src/context/signOutWiring.test.ts | 2 | 2 |
| src/design-system/ui/consolePrimitives.test.ts | 6 | 6 |
| src/lib/mirrorParity.test.ts | 4 | 1 |
| src/lib/pwa/serviceWorkerPush.test.ts | 21 | 0 |
| src/lib/sessionPersistence.test.ts | 3 | 3 |
| src/lib/vercelConfig.test.ts | 14 | 6 |
| supabase/functions/_shared/accountDeletionStaffWiring.test.ts | 6 | 4 |
| supabase/functions/_shared/adminAuthWiring.test.ts | 19 | 14 |
| supabase/functions/_shared/alertDispatchWiring.test.ts | 18 | 15 |
| supabase/functions/_shared/auditTrailWiring.test.ts | 10 | 9 |
| supabase/functions/_shared/deployFunctionsWiring.test.ts | 9 | 4 |
| supabase/functions/_shared/emailTestConfigWiring.test.ts | 7 | 6 |
| supabase/functions/_shared/lazywaitBaseUrlWiring.test.ts | 11 | 8 |
| supabase/functions/_shared/lazywaitGateLogWiring.test.ts | 6 | 3 |
| supabase/functions/_shared/lazywaitSweepsWiring.test.ts | 9 | 8 |
| supabase/functions/_shared/legacyKeyGuard.test.ts | 6 | 3 |
| supabase/functions/_shared/paymentSyncDisclosure.test.ts | 8 | 4 |
| supabase/functions/_shared/pushDispatchTimeoutWiring.test.ts | 7 | 7 |
| supabase/functions/_shared/pushReadyCopyWiring.test.ts | 5 | 5 |
| supabase/functions/_shared/restNoSupabaseJs.test.ts | 5 | 2 |
| supabase/functions/_shared/webhookReliabilityWiring.test.ts | 11 | 11 |
| supabase/functions/_shared/whatsappLoginSendWiring.test.ts | 10 | 7 |
| e2e/guest-journey.spec.ts | 2 | 1 |

Several of these are meant as design checks (`mirrorParity`, `vercelConfig`, `rpcContractParity` parse files and compare them, which is the right tool for a config or a copy). The ones that matter are the "Wiring" files that stand in for behaviour: `adminAuthWiring`, `paymentWiring` (a mixed file), `webhookReliabilityWiring`, `orderIntakeSyncWiring`, `pushReadyCopyWiring`, `pushDispatchTimeoutWiring`, `alertDispatchWiring`, `whatsappLoginSendWiring`, `guestBrowsingWiring`, `checkoutSessionKeyWiring`. They assert that a string, or a regular expression, appears in a source file. Section 5 shows what that does and does not hold.

## 4. Quarantined, skipped and silent tests

Each entry says whether the stated reason still holds at the tip.

| What | Where | Stated reason | Still holds? |
| --- | --- | --- | --- |
| Quarantined suite | `lazywait_mapping_test.sql`, `.github/sql-ci/known-failing.txt` | "STATUS products.total — assertion about a products column" | **Yes, it still fails** (exit 3 at `products.total`). The cause is the fixture: the suite expects one product, `seed.sql` (loaded by `run.sh`) leaves four. With that one comparison relaxed to `< 1` **the whole suite passes** (re-run here). While it is quarantined, the three admin RPC gates it tests and the check that the mapping status never leaks the API token do not run in CI. F-SQH-01-002, F-DBT-09-001 |
| Quarantined suite | `lazywait_sync_scheduler_test.sql` | "READONLY FAILED: vault.decrypted_secrets ... must be read-only. The remaining failure is a later case. Needs the full error re-read." | **Yes, and the re-read was done here.** It fails at the read-only check (a harness-shim catalog question). With that check neutralised it fails next at `CASE 6 FAILED: secret altered`, again the Vault stub. So two harness-model failures hide the driver's fail-closed, error-redaction and prune cases (F-SQH-01-001: 14 of 17 never run). |
| `it.skipIf(process.platform === 'win32')` | `apps/mobile/src/lib/webExportSourceMaps.test.ts:279` | "not on Windows" | Holds. CI is Linux; the block runs. |
| `it.skipIf(template === null)` | `apps/mobile/src/lib/webIndexTemplate.test.ts:66` | skip if the installed Expo template cannot be found | Holds as a convenience. CI installs the mobile tree before `npm test`, so it runs there; on a machine without it, it skips without a trace (F-MLB-04-006). |
| Runtime `SKIP` notices (return 0) | five suites: `lazywait_presend_concurrency`, `order_integrity_watchdog`, `order_refund_claim_liveness`, `otp_login_rate_limit`, `operations_alerts_digest` (CONCURRENCY block) | no second session available (`test.dblink_conninfo` unset, or dblink missing) | `run.sh` now sets the setting, so they should run. **Nothing in CI shows whether they did**: see F-X12-008. Run here with a working loopback conninfo, `order_refund_claim_liveness` ran and printed `CLAIM LIVENESS OK`; with no conninfo, the three of the five that I ran (`operations_alerts_digest`, `otp_login_rate_limit`, `order_refund_claim_liveness`) printed `SKIP` and exited 0. |
| Report-only stage | `.github/sql-ci/run.sh`, "Existing data" | not blocking until it proves stable | Still report-only; a failure there does not fail the job. |
| Strict mode | `.claude/hooks/test-protect-default-branch.sh` | a skipped scenario is a failure under `GUARD_TEST_STRICT=1` | CI sets it; sound. |

## 5. Mutants

Each mutant was applied to a scratch copy (a cloned database, or `mutws/`), and only the suites that name the changed object were run. "Survives" means every run was green.

| # | Change | Run | Result |
| --- | --- | --- | --- |
| S1 | `enforce_refund_state_transition` rebuilt without any transition check (the completion stamp kept) | the 9 suites that mention `refund_state` | **survives all 9** |
| S2 | `operations_digest_preview`: unsupported-language check removed | `operations_alerts_digest_test` | **survives** (the CONCURRENCY block skips locally, as it would without a conninfo) |
| S3 | `admin_set_comp_member`: duplicate-add refusal replaced by `null` | `comp_members_test` | killed, but by a later audit-table check (`:201`), not by the check named for it |
| S4 | `legal_documents` insert, update and delete policies widened to `true` | the 11 suites that inspect `pg_policies` | **survives all 11** |
| S5 | `is_admin()` without the AAL2 term | 6 suites that name staff gates | killed by `staff_mfa_aal2_test` (a source-text check) and `ops_roles_test` (behaviour) |
| S6 | `is_admin()` also true for the accountant role | 3 suites | killed by `staff_role_administration_test`; `staff_mfa_aal2_test` and `ops_roles_test` pass |
| V1 | `checkPaymentBinding`: drop the amount term, the currency term, the mode term; round down; allow zero | the 12 payment test files (397 tests) | each killed by exactly one test in `moyasar.test.ts` |
| V2 | `moyasarVerify.ts:338`: `allMatch` forced to `true` by spreading it over the result, the guarded line unchanged | the same 12 files | **survives; 397 of 397 pass** (F-X12-002) |
| V3 | `moyasarVerify.ts:348`: `if (outcome === 'paid' && allMatch)` to `if (outcome === 'paid')` | the same | killed only by `paymentWiring.test.ts` failing to load (its anchor text is gone); no behavioural test fails |
| V4 | `moyasarVerify.ts`: test-mode refusal block disabled | the same | killed by one text test in `paymentWiring.test.ts`; no behavioural test fails |
| P1 | `push-dispatch/index.ts:364`: `if (!decision.allowed) {` to `if (false) {` (the admin gate answers every caller) | the 10 push and admin-auth files (178 tests) | **survives** (F-X12-003) |
| P2 | `push-dispatch`: the `is_admin` RPC replaced by a constant `true` | same | killed by two text tests in `adminAuthWiring` |
| P3 | `push-dispatch` broadcast: `promos_enabled` filter dropped | same | killed (one text test, one behavioural) |
| P4a, P4b | `push-dispatch/index.ts:485` and `:714`: `order_updates_enabled` filter dropped, each in turn | same | **both survive** (F-X12-004) |
| P5a, P5b | `push-dispatch` order pushes: `customer_id` filter dropped, each in turn | same | both killed behaviourally (the fake honours `.eq`) |

The pattern is consistent: where a pure function carries the rule (`checkPaymentBinding`, `decideAdminAuthorization`) the unit tests are tight. Where the handler has to **use** the result, the only protection is a text pin or nothing.

## 6. The weighted areas

| Area | What is solid | What is not |
| --- | --- | --- |
| Money path | 14 suites run `place_order`, 7 run `compute_order_snapshot`; `checkout_preview_parity_test.sql` plus `scripts/checkout-preview-parity.sh` tie the app's totals to the server's; the Moyasar amount, currency, invoice and mode rules are mutation-tight at the unit level; the POS payment line is asserted field by field (`lazywaitOrderPayments.test.ts`) | the handler's use of the binding result (F-X12-002); the refund state guard (F-X12-001); `adjust_loyalty_points`, `list_failed_order_refunds` and `expire_stale_order_refund_claims` are named by no suite; payment handler tests run on a model, not the database (F-X12-010) |
| Order lifecycle and POS | 12 `lazywait_*` suites, `order_confirmation_state_machine_test`, `cancelled_order*`; `lazywait-sync` handler under a fake | `order-intake` (the entry point) is a text pin only; both quarantined suites are Lazywait suites; `lazywait-webhook` and `lazywait-catalog` have no test; 28 trigger functions are exercised only implicitly |
| Authentication | `otp_login_rate_limit_test`, `otp_retention_sweep_test`, `staff_mfa_aal2_test`, `ops_roles_test`, the guard hook's two shell suites (both in CI, strict) | no test of OTP verification: `whatsapp-verify-otp` and the three `otp_*` RPCs are named by nothing; the login hook handler is a text pin; the AAL2 SQL check partly relies on a source-text assertion (F-DBT-16-004, F-DBT-23-001) |
| Push | stale-message, cancelled-order and audience copy tests run the real handler; `push_devices` counts and admin-push closure SQL suites are thorough | the admin gate branch and the order-update preference filter survive their removal (F-X12-003, F-X12-004); `register_push_device` has no SQL test; the sign-in claim hook `usePushDeviceSync` and the consent screens are text pins; `admin-push-dispatch` is a text pin (F-EFN-01-005) |

## Findings

Existing findings that already state part of this are cited and not repeated: F-DBT-15-001 (digest language check), F-DBT-17-001 (refund ledger read policy), F-DBT-17-002, F-DBT-18-003 (null comparison class), F-DBT-23-001 (production `jwt_has_aal2` body not examined), F-SQH-01-001 and F-SQH-01-002 and F-DBT-09-001 (both quarantines), F-EFA-01-007, F-EFN-01-005, F-SQH-01-008 and F-DBT-23-005 (concurrency conninfo). Whether each is fixed was not re-checked, except the two quarantines, which were re-confirmed by running the suites.

### F-X12-001  The refund state-transition guard is covered by tests that cannot fail, and a version of it with no checks passes every refund suite

- Severity: medium
- Aspect: tests, money path
- Where: `supabase/tests/order_confirmation_state_machine_test.sql:462-484`; the guard is `enforce_refund_state_transition()` at `supabase/migrations/20260724_120000_order_confirmation_state_machine.sql:573-595`
- Effective: yes (the suite runs in CI; the trigger is the live guard)
- What is wrong: the three blocks that claim to prove the guard refuse illegal moves (`refunded` to `pending`, `refunded` to `none`, `pending` to `refunded`) each do the move, then `raise exception 'GUARD FAILED: ...'`, inside a block whose handler is `exception when sqlstate 'P0001'`. A bare `raise exception` has SQLSTATE `P0001`, and so does the guard, so the handler swallows the suite's own failure message. If the guard allows the move, the block still ends quietly.
- Evidence: lines 462-465 `update public.orders set refund_state = 'pending' where id = v_claim.order_id; raise exception 'GUARD FAILED: refunded -> pending was allowed'; exception when sqlstate 'P0001' then null;` (the same shape at `:467-470` and `:479-482`). Mutant: replace the function with one that only stamps `refund_completed_at` and always returns `new`. Result: `order_confirmation_state_machine_test`, `cancelled_order_followups_test`, `cancelled_orders_guard_test`, `order_read_contracts_test`, `order_refund_claim_liveness_test`, `payment_refund_visibility_test`, `pos_resend_refund_guards_test`, `refund_cancelled_paid_orders_test` and `refund_retry_backoff_test` all exit 0. A one-statement DO block run against the local cluster shows the mechanism: `raise exception` inside `exception when sqlstate 'P0001' then null` ends with no error.
- How to reproduce or confirm: build the chain on a local database, run `create or replace function public.enforce_refund_state_transition() returns trigger language plpgsql set search_path=public as $$ begin if new.refund_state = 'refunded' then new.refund_completed_at := coalesce(new.refund_completed_at, now()); end if; return new; end $$;`, then run the nine suites above.
- Impact: nothing in CI would notice a migration that weakens the guard that stops a refunded order going back to `pending` (the route to a second refund). A second protection exists (the unique index "at most one live-or-succeeded refund per order", whose own case in the same suite uses `unique_violation` and is sound), so this is a lost layer, not an open hole.
- Confidence: confirmed (executed)
- Suggested fix: raise the suite's own failures with a distinct errcode, or capture `sqlstate` and `sqlerrm` and fail on a message that begins `GUARD FAILED`, as `order_item_notes_test.sql:236` already does.

### F-X12-002  Nothing tests that a paid payment which does not match its invoice, amount or currency is refused by the confirm path

- Severity: high
- Aspect: tests, money path, payments
- Where: `supabase/functions/_shared/moyasarVerify.ts:338-339` (`checkPaymentBinding` result) and `:348` (`if (outcome === 'paid' && allMatch)`); the text anchor is `supabase/functions/_shared/paymentWiring.test.ts:436`
- Effective: yes today as a test gap; payment is off, so no live money path is exercised
- What is wrong: `checkPaymentBinding` is tested hard in isolation (`moyasar.test.ts`), but no test sends a mismatched payment through `validateAndConfirmMoyasarPayment` (via webhook, verify or the admin re-verify) and asserts it is refused. The only thing guarding the use of the result is a text anchor: `paymentWiring.test.ts` searches the source for the exact string `if (outcome === 'paid' && allMatch) {`.
- Evidence: mutant V2 rewrites `const { ... allMatch } = checkPaymentBinding(attempt, payment, opts);` as `{ ...checkPaymentBinding(attempt, payment, opts), allMatch: true }`, so every `paid` payment confirms whatever invoice, amount or currency it carries. The twelve payment test files (397 tests, including both fake-database handler suites) pass, 397 of 397. Mutant V3 (editing the guarded line instead) is caught only because `paymentWiring.test.ts` can no longer find its anchor; its `block()` helper throws at `:87` and the file fails to load. No test in `moyasarDuplicatePayment`, `paymentVerifyTerminal`, `paymentWebhookDeferral` or `paymentInitiateSingleInvoice` posts a payment with a wrong amount, wrong currency or an unrelated invoice.
- How to reproduce or confirm: copy `supabase/functions` to a scratch folder, apply the spread above, and run the twelve files listed in `X12/mut/payment-tests.txt`.
- Impact: the binding is described in the module as the "load-bearing link" between a payment and our invoice. The database does check the paid **amount** against the order or session total (`finalize_checkout_session` raises `Paid amount ... does not match order total`; `confirm_order_payment` raises `Payment amount ... does not match order total`), but nothing in the database checks the **invoice id** or the **currency**. A regression here would let a payment on a different invoice settle an order, and every automated gate would stay green.
- Confidence: confirmed (executed)
- Suggested fix: add handler-level cases with `FakeMoyasar`: right id and amount on the wrong invoice, right invoice and wrong amount, wrong currency, wrong live flag, each expecting `verification_mismatch` and no `confirm_order_payment` call. Keep the unit tests.

### F-X12-003  The `push-dispatch` admin gate can be removed without any test failing

- Severity: high
- Aspect: tests, push, authentication
- Where: `supabase/functions/push-dispatch/index.ts:360-367` (`callingAdmin`); tests `supabase/functions/_shared/adminAuthWiring.test.ts:140-195`
- Effective: yes as a test gap (push is live; `broadcast` cannot be recalled)
- What is wrong: `callingAdmin` asks Postgres for `is_admin()`, passes the answer to `decideAdminAuthorization`, and refuses when `!decision.allowed`. `decideAdminAuthorization` has unit tests (`adminAuth.test.ts`). The branch that acts on the decision in this handler has none: the equivalent text check for the other admin functions (`adminAuthWiring.test.ts:63`, `/if \(!\w+\.allowed\) return json\(/`) is not made for `push-dispatch`, whose branch is written differently, and no behavioural test calls the handler as a non-admin.
- Evidence: mutant P1 changes `if (!decision.allowed) {` at `:364` to `if (false) {`, so the handler returns `ok: true` for any caller who has a user session. The ten push and admin-auth files (178 tests) pass. Mutant P2 (the RPC replaced by a constant) is caught, but only by two text tests.
- How to reproduce or confirm: apply P1 to a scratch copy and run the files named in `X12/mut/push-tests.txt`.
- Impact: a regression of the 2026-08-23 defect class (the broadcast and manual order-status push open to a non-admin or an AAL1 admin) would pass CI. Related: F-EFN-01-005 records that the push-dispatch handler can in fact be loaded (`pushStaleAudienceCopy.test.ts` does it), so a gate test is possible.
- Confidence: confirmed (executed)
- Suggested fix: add behavioural cases using `loadHandler('push-dispatch', ...)`: no header (401), a user whose `is_admin` answers false (403), an admin at AAL1, for `broadcast`, `test` and `order_status`.

### F-X12-004  The "order updates" preference is not tested: dropping its filter from either order-push path passes every test

- Severity: medium
- Aspect: tests, push, consent
- Where: `supabase/functions/push-dispatch/index.ts:485` (`order_status` path) and `:714` (`pos_sync` path)
- Effective: yes as a test gap
- What is wrong: both queries select the customer's active devices with `.eq('order_updates_enabled', true)`. No test sets that column to `false`.
- Evidence: mutants P4a and P4b remove the line at `:485` and at `:714` in turn; the 178 push tests pass both times. Mutants that drop the neighbouring `customer_id` filter (P5a, P5b) are killed, so the fake database does honour `.eq`; only this preference is never exercised. The broadcast's own filter (`promos_enabled`) is tested and the mutant killed (P3).
- How to reproduce or confirm: apply either mutant and run `X12/mut/push-tests.txt`.
- Impact: a customer who switched order updates off would still receive the automatic order pushes if the filter regressed. This is the channel `CLAUDE.md` section 7 calls live.
- Confidence: confirmed (executed)
- Suggested fix: one case per path with two devices for one customer, one with `order_updates_enabled = false`; expect one send.

### F-X12-005  Eight tables with RLS have no role-switched suite, and widening the write policies of `legal_documents` passes every suite

- Severity: medium
- Aspect: tests, access control
- Where: tables `legal_documents`, `homepage_banners`, `lazywait_catalog_items`, `lazywait_catalog_pulls`, `lazywait_sync_requests`, `operations_digest_runs`, `order_integrity_config`, `whatsapp_message_logs`; policies for the first two at `supabase/migrations/20260712_140000_legal_documents.sql` and `supabase/migrations/20260712_130000_homepage_banners.sql`
- Effective: yes as a test gap; the live policies are currently correct (`is_admin()`)
- What is wrong: no suite names `legal_documents` at all, and none names the other seven while switched to a client role. Suites that read `pg_policies` do not cover them.
- Evidence: mutant S4 recreates `legal_documents_admin_insert`, `_update` and `_delete` with `true` for `authenticated`. The eleven suites that inspect `pg_policies` all pass. `grep -rl legal_documents supabase/tests` returns nothing.
- How to reproduce or confirm: on the chain database run the three `drop policy` and `create policy ... to authenticated ... (true)` statements and the eleven suites.
- Impact: any signed-in customer could then rewrite the live privacy policy and terms (CLAUDE.md section 5 treats editing a live legal document as an owner action), or the home-page banners. A migration that did this would merge green.
- Confidence: confirmed (executed) for `legal_documents`; the other seven are the name-level result only
- Suggested fix: a suite per table (or one generic suite over the 69) that, as a customer and as `anon`, tries each write and expects refusal, and reads what only staff may read. Related: F-DBT-17-001, F-DBT-19-001.

### F-X12-006  Thirty-three SQL functions are named by no suite, among them the ones that adjust points, write provider secrets and verify one-time codes

- Severity: medium
- Aspect: tests, money path, authentication, push
- Where: the list is in section 3.2; the highest-weight members are `adjust_loyalty_points` (`supabase/migrations/20260707_120900_loyalty_audit.sql:310`), `upsert_integration_settings` (`20260710_170000_email_integration.sql:16`), `set_payment_settings` (`20260709_140000_payment_methods.sql`), `otp_get_active_challenge`, `otp_increment_attempt` and `otp_consume` (`20260710_140000_whatsapp_otp.sql`), `register_push_device`, `deactivate_push_device`, `list_failed_order_refunds`, `expire_stale_order_refund_claims`, `admin_coupon_usage_counts`
- Effective: yes (all are effective definitions; none is superseded or dropped)
- What is wrong: no SQL suite, Deno test or Vitest file calls these or asserts their gates and results; the Vitest mentions of `register_push_device` and the admin RPCs are mocks or contract-name checks.
- Evidence: `grep -rlw <name> supabase/tests` returns nothing for each; `register_push_device` appears in Vitest only in contract-name checks and mocks (`rpcContractParity.test.ts`, `languageSyncWiring.test.ts`). `adjust_loyalty_points` is `security definer`, executable by `authenticated`, and its only protection is `if not public.is_admin()` at `:320`. `list_failed_order_refunds` appears in Vitest only in comments.
- How to reproduce or confirm: grep as above. Some are exercised through a caller that is tested (for example the OTP RPCs would be called by a verify handler test if one existed; none does).
- Impact: an `is_admin()` gate on a points or secrets writer, the single-use rule of `otp_consume`, the attempt cap of `otp_increment_attempt`, and the token-reassignment rule of `register_push_device` (`on conflict (expo_push_token) do update set customer_id = auth.uid()`) can each change with no test failing.
- Confidence: likely (name-level; some indirect coverage cannot be excluded without mutating each)
- Suggested fix: one gate-and-effect case per function, starting with the five above.

### F-X12-007  Seventeen of 24 Edge Function handlers have no behavioural test; four have no test at all

- Severity: medium
- Aspect: tests
- Where: section 3.1; no test at all for `whatsapp-verify-otp`, `whatsapp-webhook`, `lazywait-webhook`, `lazywait-catalog`, and nothing but a source pin for `order-intake`, `auth-send-sms-whatsapp`, `whatsapp-send-otp`, `staff-accounts`, `account-delete-process`, `account-delete-request`, `admin-push-dispatch`, `operations-alert-dispatch`, `email-test-config`, `whatsapp-test-config`, `payment-test-config`, `payment-admin-test-return`, `payment-return`
- Effective: yes
- What is wrong: seven handlers are run under a fake (the four payment functions, `lazywait-sync`, `push-dispatch` in part, `account-delete-scheduler`'s handler). The loader that makes this possible exists (`__fixtures__/handlerFakes.ts`, `loadHandler`), and F-EFN-01-005 records that its absence was claimed wrongly for two of them. The rest are guarded by "wiring" tests that search the source for strings (section 3.3).
- Evidence: the table in 3.1. `grep` for `whatsapp-verify-otp` in test files returns only sweeps; the handler is a 61-line function that checks the phone matches the signed-in user, calls three OTP RPCs and then `mark_phone_verified`.
- How to reproduce or confirm: `unit-tests.tsv` rows with kind `Deno.serve`.
- Impact: phone-ownership verification (which feeds the comp-member claim), the order entry point and the staff-account manager can change behaviour with only a text edit to the pin as the "test".
- Confidence: confirmed (enumeration)
- Suggested fix: start with `whatsapp-verify-otp`, `order-intake` and `staff-accounts`, using the existing fixture.

### F-X12-008  CI cannot show whether the five concurrency suites ran or skipped

- Severity: low
- Aspect: tests, CI
- Where: `.github/sql-ci/run.sh:176-180`; suites `lazywait_presend_concurrency_test.sql:55-58`, `order_integrity_watchdog_test.sql:106`, `order_refund_claim_liveness_test.sql:38-44`, `otp_login_rate_limit_test.sql:207-212`, `operations_alerts_digest_test.sql:220-226`
- Effective: unknown (depends on the CI container's dblink and the connection string)
- What is wrong: each suite prints `SKIP ...` as a NOTICE and returns when dblink or the setting is missing, which exits 0. `run.sh` sends psql's standard output to `/dev/null` and its error stream to a file that is printed only on failure, so a skip is invisible on a green run.
- Evidence: the `psql_on ... >/dev/null 2>"$ERR"` call and `if ...; then ok` at `:176-190`. Local runs: with no conninfo, the three I ran printed `SKIP` and exited 0; with a loopback conninfo `order_refund_claim_liveness` ran. A conninfo that cannot connect is a loud failure (`could not establish connection`), but a missing extension is silent.
- How to reproduce or confirm: run any of the five without the setting.
- Impact: these suites guard single-claim refunds, the pre-send POS race and the per-phone OTP lock (double refund, double kitchen ticket). If one skips in CI it reports the same green as a pass. Related: F-SQH-01-008, F-DBT-23-005.
- Confidence: confirmed for the mechanism; unknown for what CI does
- Suggested fix: have the suite fail when `test.dblink_conninfo` is set and dblink is missing, and have `run.sh` print any `SKIP` notice it sees.

### F-X12-009  No line-coverage measurement exists, and the "existing data" SQL stage cannot fail the build

- Severity: low
- Aspect: tests, CI
- Where: `vitest.config.ts` (no `coverage` block), `package.json` (no coverage dependency); `.github/sql-ci/run.sh:213-257`
- Effective: yes
- What is wrong: nothing reports which lines the 319 Vitest files execute, so the tier counts in this note are the only picture of coverage, and they are name-level. The stage that applies a change's migrations to a database holding rows is report-only.
- Evidence: grep for `coverage` in both files returns nothing; `SQL_CI_EXISTING_DATA_BLOCKING` is not set in `sql-suites.yml`.
- How to reproduce or confirm: grep.
- Impact: untested code is only found by reading, as here.
- Confidence: confirmed
- Suggested fix: add `@vitest/coverage-v8` and publish a number per directory; decide the owner question on the report-only stage.

### F-X12-010  The payment handler tests run on a hand-written model of the database with nothing tying it to the migrations

- Severity: low
- Aspect: tests, money path
- Where: `supabase/functions/_shared/__fixtures__/paymentFakes.ts:1-33` (header), `:617-691` (modelled RPCs)
- Effective: yes
- What is wrong: `begin_payment_attempt`, `begin_session_attempt`, `finalize_checkout_session`, `confirm_order_payment`, `claim_order_refund` and `finalize_order_refund` are re-implemented in TypeScript ("each piece from the SQL"). If a migration changes one of them, the model keeps passing. No test compares the model with the function. (The same shape is recorded for Moyasar's side in F-EFP-01-004 and for the push claim rules in F-MAU-02-002.)
- Evidence: the header lists the migration versions each model was written from; `grep` finds no parity test that reads those migrations back.
- How to reproduce or confirm: read the header and search `supabase/tests` for a case that drives the same input through the model and the function.
- Impact: handler tests can stay green while the real RPC refuses or accepts differently. Not measured; no divergence was found.
- Confidence: suspected
- Suggested fix: a small replay suite that drives a table of calls through the real function and writes the answers to a fixture the model's test reads, as `checkout_preview_parity` already does for totals.

## Not covered

- Line coverage: not produced (F-X12-009).
- The Playwright spec and `deno test` were not run; the Deno suite is one file.
- The CI SQL job's real behaviour (whether the five concurrency suites run, whether the quarantine list stays accurate) is unknown from here.
- Mutation testing was bounded to about 25 mutants in the weighted areas; the rest of the 5,000 scored units are only at the tier level. Untried: the order-lifecycle SQL functions (`admin_set_order_status`, the sync claim and fence), the loyalty earn and redeem rules, coupon validation, and the console admin panels. Their tiers are S or D, which says the code is exercised and not that the tests would fail on a change.
- The 1,324 `<>` comparison sites were counted, not read.
- Name-level `N` rows were not each checked for indirect coverage; the 33 functions were, by grep, for direct mention only.
- The mobile app's render behaviour (screens, hooks) has no test at all and was not assessed beyond its pins.
