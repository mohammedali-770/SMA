# CFG-01 findings: root config, entry pages and top-level readmes

Package files, all read in full from disk at the pinned tree (blobs recomputed
with `git hash-object` and equal to `ledger.tsv`): `.env.example` (1-97),
`.gitattributes` (1-13), `.gitignore` (1-23), `.nvmrc` (1-1),
`.prettierignore` (1-24), `.prettierrc.json` (1-7), `.vscode/extensions.json`
(1-20), `.vscode/settings.json` (1-27), `PROJECT_STATUS.md` (1-140, 141-285),
`README.md` (1-212), `README_MOBILE.md` (1-190), `babel.config.js` (1-6),
`index.html` (1-34), `legal.html` (1-184), `metadata.json` (1-6),
`metro.config.js` (1-5), `package.json` (1-73), `tsconfig.json` (1-23),
`vercel.json` (1-99), `vite.config.ts` (1-161), `vitest.config.ts` (1-21).

Method. Lenses §5.1 on every line and §5.7. Executed locally only: `tsc
--noEmit` with the repository config and again with `--strict`; `tsc --strict`
on `vite.config.ts` and `vitest.config.ts` (clean); `node` on the root
`babel.config.js` and `metro.config.js`; `prettier --check` against scratch
files in the session scratchpad with this repository's `.prettierignore` and
`.prettierrc.json`; Vite's `loadEnv` on a scratch `.env.local`; `git
check-ignore -v` on local tool-state paths; sha256 of the `index.html` inline
script against the CSP; an existence check of every path the three readmes
cite; every quality-gate command against the workflow that runs it. Nothing was
built into the worktree, nothing live was touched, and no database was needed.

No critical or high findings.

### F-CFG-01-001 The console's TypeScript gate runs non-strict, and strict mode finds a real defect it lets through

- Severity: low
- Aspect: CI gate, correctness
- Where: `tsconfig.json:2-20` (no `strict`, no `strictNullChecks`); `package.json:14` (`"lint": "tsc --noEmit"`); run by `.github/workflows/design-system.yml:146`; defect surfaced at `src/components/admin/ReportsPanel.tsx:147-149`
- Effective: yes (this is the config `npm run lint` and CI use)
- What is wrong: the admin console is type-checked without `strict`, so null and implicit-any errors are not reported. The mobile tree is strict (`apps/mobile/tsconfig.json:4` `"strict": true`), so the two clients are held to different standards and README.md:119 lists the console check without saying it is the weaker one. Under `--strict` the console has only 7 errors, so the gap is cheap to close, and one of them is a real behaviour defect rather than a typing nit.
- Evidence: `npx tsc --noEmit -p tsconfig.json` exit 0, no output. `npx tsc --noEmit -p tsconfig.json --strict` exit 2 with 7 errors: 4 x TS2538 at `ReportsPanel.tsx(147,18)`, `(147,28)`, `(148,13)`, `(149,13)` "Type 'null' cannot be used as an index type"; TS2352 in `MenuManagementPanel.test.tsx(37,17)` (fixture missing `earnsLoyaltyPoints`); TS2531 in `operationsHealthCapability.test.ts(67,12)`; TS2345 in `picomatchReachability.test.ts(172,48)`. The code at `ReportsPanel.tsx:142-149`: `const pId = item.productId; … if (!map[pId]) map[pId] = { name, category: catName, qty: 0, rev: 0 }; map[pId].qty += item.quantity;`. With `productId` null (a line whose product no longer exists), every such line lands under the one key `"null"` and takes the name of whichever line came first.
- How to reproduce or confirm: run both `tsc` commands above from the repository root with root dependencies installed.
- Impact: the product-sales table in Reports merges all lines of deleted products into a single row labelled with one arbitrary product's name, so per-product quantities and revenue are wrong for those lines (totals are unaffected). More generally, null-handling defects in the console reach review with no compiler signal.
- Confidence: confirmed for the gate and the errors; the ReportsPanel effect is likely (read from code; WAD-07 owns that file and should confirm with a test).
- Suggested fix: enable `strict` in `tsconfig.json` and fix the seven sites; key the product map on a non-null fallback (for example the line's own name) rather than on `productId`.
- Live step implied: none (source change through a PR; Vercel ships the console on merge, CLAUDE.md §13).

### F-CFG-01-002 `.prettierignore` excludes all Markdown, so every "run Prettier on this .md" instruction is a silent no-op

- Severity: low
- Aspect: tooling, truth of documents
- Where: `.prettierignore:16-19` (`*.md`); `package.json:15` (`"format": "prettier --write"`); contradicted by `docs/CONTRIBUTING.md:202` and by the audit plan `docs/readiness/20261119-full-audit-plan/PLAN.md:45` and `:166`; README.md:118 describes `format:check` as "new files Prettier-clean"
- Effective: yes
- What is wrong: Prettier honours `.prettierignore` even for paths named explicitly, so `npm run format -- x.md`, `npx prettier --write x.md` and `scripts/format-check.mjs` (which calls `prettier --check --ignore-unknown <new files>`, `scripts/format-check.mjs:146`) all skip Markdown without a message. `docs/CONTRIBUTING.md:202` says "`npm run format -- <path>` runs Prettier for real on whatever you point it at", and PLAN.md §0 row 11 says Markdown results are "checked by the repository's own gates (Prettier on new `.md` files…)". Neither is true for Markdown. The exclusion itself is deliberate and justified in its comment (`:16-18`); the defect is the instructions that assume otherwise.
- Evidence: in the scratchpad, with copies of this `.prettierignore` and `.prettierrc.json`, a file `bad.md` containing `#  Bad   heading` and an unpadded table, and `bad.ts` containing `const  x = "a"`: `prettier --check --ignore-unknown bad.md bad.ts` reported only `[warn] bad.ts` (exit 1); `prettier --check bad.md` printed "All matched files use Prettier code style!" (exit 0).
- How to reproduce or confirm: the two commands above in any scratch directory holding copies of the two config files.
- Impact: contributors and audit sessions believe a Markdown file was formatted or checked when nothing ran; the audit's own §2.2 format rule cannot be met by the command it prescribes. Cosmetic, but it is a check that cannot fail being counted as a check (§3.2).
- Confidence: confirmed.
- Suggested fix: either correct the two documents to say Markdown is excluded, or use `--ignore-path` with a Markdown-permitting file where Markdown formatting is actually wanted.
- Live step implied: none.

### F-CFG-01-003 `.gitignore` does not cover local tool state that can hold credentials

- Severity: low
- Aspect: data, secrets
- Where: `.gitignore:1-23`; `apps/mobile/.gitignore:1-43`
- Effective: yes
- What is wrong: the ignore lists cover `.env*`, keystores (`*.jks`, `*.p12`, `*.p8`, `*.key`, `*.pem` in `apps/mobile/.gitignore`) and maps, but not the files several tools this repository uses write next to them: `apps/mobile/credentials.json` (written by `eas credentials` when credentials are downloaded for local builds; per EAS's documented format it carries the keystore, key and certificate passwords that unlock the ignored keystore files), `.claude/settings.local.json` (local agent settings, which can carry an `env` block; the session's own git rules name it as a file not to commit), `.vercel/` (`vercel link` and `vercel build` state), and `supabase/.temp/` and `supabase/.branches/` (Supabase CLI link state; there is no `supabase/.gitignore`).
- Evidence: `git check-ignore -v` printed nothing (not ignored) for `apps/mobile/credentials.json`, `.claude/settings.local.json`, `.vercel/project.json`, `supabase/.temp/project-ref` and `supabase/.branches/_current_branch`, while for comparison it matched `.env.local` (`.gitignore:10`), `apps/mobile/.env.local` (`apps/mobile/.gitignore:34`) and `dist/app/x.js.map` (`.gitignore:3`).
- How to reproduce or confirm: run `git check-ignore -v <path>` for each path above in a checkout of the pinned commit.
- Impact: a `git add -A` after downloading EAS credentials or saving a local agent setting stages a file that may hold signing passwords or tokens, and nothing in the ignore list stops it. No such file is tracked today (`git ls-files` shows none). Exposure needs a developer action first, so it is not reachable on its own.
- Confidence: confirmed for the ignore state; likely for the credentials.json content (EAS's documented format, not observed here because no such file exists).
- Suggested fix: add `credentials.json`, `credentials/`, `.claude/settings.local.json`, `.vercel/`, `supabase/.temp/` and `supabase/.branches/` to the relevant ignore files.
- Live step implied: none.

### F-CFG-01-004 Dead AI Studio and Expo template leftovers at the root, two of which cannot even load

- Severity: low
- Aspect: dead code, truth of comments
- Where: `babel.config.js:1-6`; `metro.config.js:1-5`; `metadata.json:1-6`; `vite.config.ts:153-158`; `tsconfig.json:4-5`; `package.json:10`
- Effective: no (none of these is read on a real path, except `dev` and the HMR switch, which are dev-only)
- What is wrong: the root package is `"type": "module"` (`package.json:5`) and has no Expo dependency, yet `babel.config.js` uses `module.exports` with `babel-preset-expo` and `metro.config.js` uses `require('expo/metro-config')`; the real configs are `apps/mobile/babel.config.js` and `apps/mobile/metro.config.js`. `metadata.json` is Google AI Studio applet metadata (`requestFramePermissions`, `majorCapabilities`) that nothing reads. `vite.config.ts:154-157` carries AI Studio comments, one with a mojibake character ("Do not modifyâfile watching is disabled…"). `tsconfig.json:4-5` sets `experimentalDecorators` and `useDefineForClassFields: false` though `src` has no decorator. `package.json:10` binds the dev server to `0.0.0.0`, which exposes it to the local network by default.
- Evidence: `node babel.config.js` fails "ReferenceError: module is not defined in ES module scope"; `node metro.config.js` fails "ReferenceError: require is not defined in ES module scope"; `node_modules/babel-preset-expo` and `node_modules/expo` do not exist at the root; `@vitejs/plugin-react` 5.2.0 sets `babelrc: false, configFile: false` (`node_modules/@vitejs/plugin-react/dist/index.js:375-376`), so Vite never reads the root Babel file; `git grep` for `metadata.json`/`requestFramePermissions` outside the plan finds only an unrelated skill README; `grep '^\s*@[A-Za-z]\+(' src` finds no decorator.
- How to reproduce or confirm: the commands above.
- Impact: misleading files for a reader (README_MOBILE.md:176 lists `metro.config.js` under `apps/mobile/`, but a reader at the root finds a second, broken one); a dev server reachable from the LAN is a small exposure on shared networks, mitigated by Vite's default `fs.deny` of `.env*`.
- Confidence: confirmed.
- Suggested fix: delete the three root files and the AI Studio lines, drop the two decorator options, and default `dev` to localhost.
- Live step implied: none.

### F-CFG-01-005 The three entry documents state stack versions one major behind the tree

- Severity: low
- Aspect: truth of documents (CLAUDE.md §14)
- Where: `README.md:13`, `:69-71`; `README_MOBILE.md:13-15`; `PROJECT_STATUS.md:13`, `:81-89`
- Effective: yes (these are the entry documents a reader is sent to first)
- What is wrong: all three say Expo SDK 57, React Native 0.86.2 and React 19.2.3, and PROJECT_STATUS adds reanimated 4.5.1, worklets 0.10.1 and Sentry React Native 7.11.x. The tree is on the next line of each.
- Evidence: `apps/mobile/package.json:23` `"expo": "~58.0.23"`, `:41` `"react-native": "0.88.1"`, `:39` `"react": "19.3.0"`, `:43` `"react-native-reanimated": "4.7.1"`, `:50` `"react-native-worklets": "0.13.0"`, `:21` `"@sentry/react-native": "~8.28.0"`.
- How to reproduce or confirm: `grep -n '"expo"\|"react-native"\|"react":' apps/mobile/package.json`.
- Impact: a developer following the readmes looks up the wrong SDK's documentation and upgrade notes; App Store/Play reviewers' build notes drawn from them would be wrong.
- Confidence: confirmed.
- Suggested fix: update the three tables, or point them at `apps/mobile/package.json` instead of restating versions.
- Live step implied: none.

### F-CFG-01-006 Status documents present superseded migration, release and payment states as current

- Severity: low
- Aspect: truth of documents (CLAUDE.md §14: "dated dashboard counts/settings as current")
- Where: `README.md:157`, `:184`, `:196`; `PROJECT_STATUS.md:3-5`, `:21-29`, `:104`, `:199-213`, `:270`; `README_MOBILE.md:184-188`
- Effective: yes (these are the entry documents a reader is sent to first)
- What is wrong: README.md:196 calls `docs/MIGRATION_RECONCILIATION_20260812.md` the "latest read-only Production migration snapshot" and PROJECT_STATUS.md:201-213 and `:270` call it the "Current verified snapshot" and "Latest migration status" (79 repository files, 85 live rows). The tree holds 162 migration files, and the pinned `CLAUDE.md` §8 records far later reads. PROJECT_STATUS.md:104 says the Tap and Geidea removal is on "the branch `feat/moyasar-only-20261111`" and that "every deployed payment function was still a July Tap-era bundle"; it merged as #446 (`c15928c`) and `CLAUDE.md:87-90` records all seven payment functions deployed from `b17ee00` on 2026-11-13. README.md:184, README_MOBILE.md:184-188 and PROJECT_STATUS.md:21-29 still describe the August 12 release and "Build 5" as the current release state. PROJECT_STATUS.md:3 heads the page "Source state updated: 2026-08-12" while later sections carry 2026-11-12 and 2026-11-18 edits.
- Evidence: `git ls-files 'supabase/migrations/*.sql' | wc -l` = 162; `git log --oneline fe53628 | grep -i moyasar` shows `c15928c … remove Tap and Geidea … (#446)` and `e8059cb Record the Moyasar go-live applies, payment deploy and Tap cleanup … (#466)`.
- How to reproduce or confirm: the two commands above; read `CLAUDE.md` §6 and §8 at the pinned commit.
- Impact: an operator or agent who takes the documentation-ownership table at PROJECT_STATUS.md:270 at its word starts from a three-month-old migration picture and a pre-deploy payment picture. CLAUDE.md §8's "name the target by version" rule limits the harm, which is why this is low rather than medium.
- Confidence: confirmed.
- Suggested fix: replace the counts with a pointer to `CLAUDE.md` §8 and `docs/MIGRATIONS.md`, and update or date-label the release and payment paragraphs.
- Live step implied: none.

### F-CFG-01-007 `legal.html`'s CSP comment is out of date, and no test checks that page against the CSP

- Severity: low
- Aspect: truth of comments, tests
- Where: `legal.html:131-137`; `vercel.json:74`; `src/lib/vercelConfig.test.ts:195-225`
- Effective: yes (the page and the header ship together)
- What is wrong: the comment says `vercel.json` serves `script-src 'self' https://maps.googleapis.com` "with no nonce, hash or 'unsafe-inline'". `vercel.json:74` now lists `'sha256-xsnFLkXSUMJK…'` (the `index.html` theme script). The comment's conclusion still holds for legal.html (its hash is not listed), but the stated reason is no longer true. The test that keeps the hash honest reads only `index.html` (`vercelConfig.test.ts:206` `readFileSync(join(ROOT, 'index.html'), 'utf8')`), so an inline script added to `legal.html` would be blocked on every legal route with no failing test, which is the exact defect the comment says review once caught (#381). It also reads the source page, not the built `dist/index.html`.
- Evidence: the sha256 of the `index.html` inline script body recomputed with Node is `xsnFLkXSUMJK…`, equal to the token in `vercel.json:74`; `legal.html` has no inline `<script>` today (only `:182`, a module with `src`).
- How to reproduce or confirm: read the three locations; compute the hash with `crypto.createHash('sha256')` over the text between `<script>` and `</script>` in `index.html`.
- Impact: none today; a future edit to the store-review policy page could silently lose its script behaviour in production.
- Confidence: confirmed.
- Suggested fix: correct the comment, and extend the CSP test to every HTML entry (`index.html`, `legal.html`) and, where cheap, to the built output.
- Live step implied: none.

### F-CFG-01-008 The legal prerender reads `process.env` while the build guard reads `.env` files, and its success path runs only on Vercel

- Severity: low
- Aspect: correctness, tests
- Where: `vite.config.ts:50-53` (prerender), `vite.config.ts:96` (guard), `vite.config.ts:33-89`
- Effective: yes on local builds; no on Vercel (Vercel sets real environment variables)
- What is wrong: `supabaseBuildGuard` is fed `loadEnv(mode, process.cwd(), 'VITE_')`, which reads `.env.local`, but `prerenderLegal` reads `process.env.VITE_SUPABASE_URL` and `process.env.VITE_SUPABASE_PUBLISHABLE_KEY`, which Vite does not populate from `.env` files. A local `npm run build` with a correct `.env.local` therefore passes the guard and then skips the prerender with "not set", so a developer cannot reproduce the shipped legal page locally. CI's production build passes no Supabase settings (`grep VITE_SUPABASE .github/workflows/production-gates.yml` finds none), so the prerender's render-and-inject path is exercised only by a Vercel deploy; `src/legal/prerender.test.ts` covers the render and inject helpers, and `src/lib/supabaseKey.test.ts:143-145` checks only that the guard is wired, not the plugin.
- Evidence: scratch script calling Vite's `loadEnv('production', <dir with .env.local>, 'VITE_')` returned both keys while `process.env.VITE_SUPABASE_URL` stayed `undefined`.
- How to reproduce or confirm: the scratch script above, or a local `vite build` with only `.env.local` set and watching for `[prerender-legal] skipped`.
- Impact: small: the fail-open design (`:27-31`) means the worst case is the JS-only page that shipped before. The cost is that a regression in the plugin's success path is found only in production.
- Confidence: confirmed.
- Suggested fix: read both values from the same `loadEnv` result the guard uses, and add a plugin-level test with a stubbed `fetch`.
- Live step implied: none.

### F-CFG-01-009 CSP observations: wildcard Supabase connect target, any-HTTPS images, inline styles

- Severity: info
- Aspect: security hardening
- Where: `vercel.json:74`
- Effective: yes
- What is wrong: nothing is broken; recorded so the cross audits see it. `connect-src https://*.supabase.co wss://*.supabase.co` admits any Supabase project, not only this one, so an injected script could send data to an attacker's project; `img-src … https:` admits any HTTPS image host (a beacon channel); `style-src 'unsafe-inline'` is needed by `legal.html` and the noscript style. `script-src` itself is tight ('self', one hash, the Google Maps host) and `frame-ancestors 'none'`, `object-src 'none'` and HSTS with preload are set. The Sentry ingest host is pinned exactly.
- Evidence: the header value at `vercel.json:74`.
- How to reproduce or confirm: read the header.
- Impact: defence in depth only; exploitation needs a script-injection bug first.
- Confidence: confirmed.
- Suggested fix: pin `connect-src` to this project's host; narrow `img-src` to the hosts the console and `/app` use.
- Live step implied: a Vercel Production change on merge (CLAUDE.md §5, §13).

### F-CFG-01-010 Two rules exist in two copies with no parity test

- Severity: info
- Aspect: duplicate code
- Where: `vite.config.ts:120-122` and `apps/mobile/src/lib/observability/webConfig.ts:117-121` (Sentry release name); `index.html:22-25` and `src/lib/theme.ts:5-12` (theme storage key and system/light/dark rule)
- Effective: yes
- What is wrong: the source-map upload names the release `spicy-meal-web@${sha.slice(0, 12)}` with no validation, while the runtime's `buildWebRelease` lowercases and requires `^[0-9a-f]{7,40}$`; they agree for Vercel's lowercase 40-character sha, so maps resolve today, but nothing pins the two together (`webConfig.test.ts:108-111` tests only the runtime copy). The pre-paint theme script hardcodes `'sm-admin-theme'` and the preference rule that `src/lib/theme.ts` exports; renaming `THEME_STORAGE_KEY` would bring back the theme flash with no failing test (the CSP test would fail only if the inline script itself changed).
- Evidence: the cited lines.
- How to reproduce or confirm: read the cited lines; `grep -rn sm-admin-theme src` finds only `src/lib/theme.ts:5`.
- Impact: none today.
- Confidence: confirmed.
- Suggested fix: derive the upload release name from `buildWebRelease`, and add a test asserting the inline script's key equals `THEME_STORAGE_KEY`.
- Live step implied: none.

## Could not verify

- Whether the Expo web export's built `dist/app/index.html` contains an inline script the CSP would block: the export was not built (it would write into the worktree). The `e2e` guest journey in `production-gates.yml:95` serves `dist/`; whether it applies the real headers belongs to SCR/E2E packages.
- Whether the console's Sentry DSN belongs to the `react-native` project that `vite.config.ts:118` uploads maps to: the DSN is a Vercel value, not in the tree.
- Whether Vercel's Git integration honours `vercel.json` rewrites with filesystem precedence on this project: dashboard state, not read (nothing live).
