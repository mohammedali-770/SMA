# Cross-references from CIW-01 (CI workflows)

## For SCR (`scripts/check-workflow-pins.mjs`)

`change-control.yml:118-119` runs it as "Every action and downloaded tool is
pinned". It flags only `@latest` and `<input>: latest` (`:77`, `:80`). Probed
with `findViolations`: a version-less `npx --yes vercel deploy --prod`, a
service `image: postgis/postgis:16-3.4`, `version: 2.x` and `eas-version: ">=
25"` all return 0 violations; `uses: actions/checkout@v6` and `npx
vercel@latest` return 1 each. Recorded as F-CIW-01-003. SCR should judge the
checker itself.

## For SCR (`scripts/format-check.mjs`, `scripts/docs-check-ownership.mjs`)

`design-system.yml:142` passes `FORMAT_BASE_REF=''` on push and dispatch, and
`docs.yml:101` passes `DOCS_BASE_REF=''` on push. Both workflows rely on each
script treating an empty base as "nothing changed" (`docs.yml:91-94` says so
for ownership). SCR should confirm what each script does with an empty value,
and that neither passes vacuously on a pull request whose base cannot be
resolved.

## For SCR (`scripts/audit-web-high.mjs`, `scripts/audit-mobile-high.mjs`)

Both run in `production-gates.yml:145,154` and `dependency-audit-weekly.yml:63,68`
with no `npm ci` beforehand, so they must work from the lockfiles alone.

## For EF packages (EFA, EFP, EFL, EFN)

- Ten imports in `supabase/functions` name `npm:@supabase/supabase-js@2`, a
  major range, and the tree has no `deno.lock` or `deno.json`. CI typechecks and
  tests with `--no-lock` (`production-gates.yml:113,121`), and a deploy bundles
  whatever 2.x is current at deploy time. Two import
  `https://deno.land/x/denomailer@1.6.0/mod.ts`.
- `jwt_flag` in `deploy-functions.yml:140-155` reads `verify_jwt` from
  `supabase/config.toml` per function; the per-function result is in
  `notes/edge-function-matrix/CIW-01.md`. Each EF package should confirm its
  function's in-handler auth matches its `verify_jwt` setting.
- `function-drift.yml` cannot produce a correct list (F-CIW-01-002), so no
  document should cite it as evidence of what is deployed.

## For DOC / DOW (`docs/OWNER_ACTIONS.md`)

- `:710` says the repository is public; `deploy-functions.yml:81-84` says "free
  private plan". Not read live (F-CIW-01-004).
- `deploy-functions.yml:83` cites "docs/OWNER_ACTIONS.md §3.1"; §3 there is
  "Backup / PITR / restore capability" (`:66`).
- `CLAUDE.md` §6 still describes a payment freeze, while
  `docs/OWNER_ACTIONS.md:32` reads "Final payment-provider decision — DECIDED
  2026-11-11: Moyasar" and `deploy-functions.yml:29-38` describes the payment
  set as deployable after two migrations. GOV-03 and DOW should reconcile which
  is current.

## For GOV-03 (`CLAUDE.md` §12)

The five job names the deploy gate waits for (`production-gates.yml:199-204`)
are the five contexts §12 lists as required, and the sixth intended context
`Documentation (generated + ownership)` is the job name at `docs.yml:44`. The
`design-system` context is the job id, since that job has no `name:`
(`design-system.yml:64`).
