# gates: local gate commands (PLAN.md 7.1 items 1, 2, 5, 9)

Worktree: detached at 6220ee3, `scratchpad/wt/dyn-gates`. Node 22.23.4, npm 10.9.9. Full log: `gates.log`.
Environment notes: the root test run resolves the mobile `tsconfig`, so the mobile install was done first, as the plan requires. No environment repair was needed. The mobile app has no test script of its own; its 115 test files are collected by the root `npm test` (`vitest.config.ts` includes `apps/mobile/src/**` and `apps/mobile/plugins/**`). E2E ran with the locally installed Chrome through `E2E_CHROMIUM_PATH` (no Playwright download, no network).

Summary: all commands exit 0 except `npm run format:check -- --all` (1, F-DYN-gates-002) and `apps/mobile npm run lint` (1, F-DYN-gates-001). Running `.claude/hooks/protect-default-branch.test.sh` directly gave exit 126 (file mode 644, F-DYN-gates-003); run through `bash`, as CI does, it exits 0.

## ci-mobile

- Command: `npm ci --ignore-scripts --no-audit --no-fund`
- Working directory: `dyn-gates/apps/mobile`
- Exit code: 0
- Duration: 29s

```text

added 624 packages in 28s
```

## ci-root

- Command: `npm ci --ignore-scripts --no-audit --no-fund`
- Working directory: `dyn-gates`
- Exit code: 0
- Duration: 7s

```text

added 232 packages in 7s
```

## lint

- Command: `npm run lint`
- Working directory: `dyn-gates`
- Exit code: 0
- Duration: 7s

```text

> spicy-meal@0.0.0 lint
> tsc --noEmit

```

## docs-check

- Command: `npm run docs:check`
- Working directory: `dyn-gates`
- Exit code: 0
- Duration: 1s

```text

> spicy-meal@0.0.0 docs:check
> node scripts/docs-generate.mjs --check && node scripts/docs-check-ownership.mjs && node scripts/check-recorded-hashes.mjs && node scripts/check-test-phone-numbers.mjs

Generated documentation is up to date.
Documentation ownership: no changes against origin/claude/project-build-ie4b56.
recorded hashes: 102 sha256 value(s) across 90 document(s) all match a file in the tree
phone allowlist: 1384 tracked file(s) scanned, 67 number(s) allowed, clean
```

## design-system-check

- Command: `npm run design-system:check`
- Working directory: `dyn-gates`
- Exit code: 0
- Duration: 0s

```text

> spicy-meal@0.0.0 design-system:check
> node scripts/sync-design-system.mjs --check && node scripts/check-design-system-hygiene.mjs

design-system: 4 module(s) in sync across 2 app(s).
Design-system hygiene: clean.
```

## format-check

- Command: `npm run format:check -- --all`
- Working directory: `dyn-gates`
- Exit code: 1
- Duration: 0s

```text

> spicy-meal@0.0.0 format:check
> node scripts/format-check.mjs --all

Machine-compressed source (mean line length over 100 chars):

    580 chars/line   apps/mobile/src/features/profile/EditableName.tsx
    524 chars/line   apps/mobile/src/features/profile/NotificationPreferencesScreen.tsx
    287 chars/line   apps/mobile/src/app/profile/notifications.tsx
    255 chars/line   apps/mobile/src/app/profile/account.tsx
    141 chars/line   apps/mobile/src/features/legal/LegalListScreen.tsx
    130 chars/line   apps/mobile/src/features/orders/OrdersScreen.tsx

A compressed file diffs as a whole-file rewrite, which makes it unreviewable.
Fix with:  npx prettier --write <file>

That reformats the whole file, so `git blame` on it will point at your commit.
If that matters for the file, see docs/CONTRIBUTING.md — this repository
SQUASH-merges, so a blame-ignore entry takes two pull requests, not one.
```

## logo-check

- Command: `npm run logo:check`
- Working directory: `dyn-gates`
- Exit code: 0
- Duration: 1s

```text

> spicy-meal@0.0.0 logo:check
> node scripts/build-logo-mark.mjs --check

✔ logo mark assets are up to date
```

## play-icon-check

- Command: `npm run play-icon:check`
- Working directory: `dyn-gates`
- Exit code: 0
- Duration: 0s

```text

> spicy-meal@0.0.0 play-icon:check
> node scripts/build-play-icon.mjs --check

✔ Play store icon is up to date
```

## play-feature-graphic-check

- Command: `npm run play-feature-graphic:check`
- Working directory: `dyn-gates`
- Exit code: 0
- Duration: 0s

```text

> spicy-meal@0.0.0 play-feature-graphic:check
> node scripts/build-play-feature-graphic.mjs --check

✔ Play feature graphic is up to date
```

## play-screenshots-check

- Command: `npm run play-screenshots:check`
- Working directory: `dyn-gates`
- Exit code: 0
- Duration: 0s

```text

> spicy-meal@0.0.0 play-screenshots:check
> node scripts/check-play-screenshots.mjs

✔ 5 Play phone screenshots are 1080x1920 (9:16), 24-bit RGB with no alpha, under 8388608 bytes
```

## test

- Command: `npm test`
- Working directory: `dyn-gates`
- Exit code: 0
- Duration: 59s

```text

> spicy-meal@0.0.0 test
> vitest run


 RUN  v4.1.12 /tmp/claude-0/-home-user-SMA/48832ff8-63af-53d9-ba9e-919f6c86d312/scratchpad/wt/dyn-gates

Not implemented: navigation to another Document
Not implemented: navigation to another Document
Not implemented: navigation to another Document
Not implemented: navigation to another Document
Not implemented: navigation to another Document
Not implemented: navigation to another Document
Not implemented: navigation to another Document
Not implemented: navigation to another Document
Not implemented: navigation to another Document
Not implemented: navigation to another Document
Not implemented: navigation to another Document
Not implemented: navigation to another Document

 Test Files  327 passed (327)
      Tests  5664 passed (5664)
   Start at  11:17:32
   Duration  58.04s (transform 12.21s, setup 0ms, import 42.02s, tests 46.70s, environment 39.43s)

```

## mobile-typecheck

- Command: `npm run typecheck`
- Working directory: `dyn-gates/apps/mobile`
- Exit code: 0
- Duration: 3s

```text

> spicy-meal-mobile@1.0.0 typecheck
> tsc --noEmit

```

## mobile-lint

- Command: `npm run lint`
- Working directory: `dyn-gates/apps/mobile`
- Exit code: 1
- Duration: 40s

```text
* Subscribe for updates from some external system, calling setState in a callback function when external state changes.

Calling setState synchronously within an effect body causes cascading renders that can hurt performance, and is not recommended. (https://react.dev/learn/you-might-not-need-an-effect).

/tmp/claude-0/-home-user-SMA/48832ff8-63af-53d9-ba9e-919f6c86d312/scratchpad/wt/dyn-gates/apps/mobile/src/store/CatalogProvider.tsx:176:5
  174 |     priceSeq.current += 1;
  175 |     const isCurrent = () => mounted.current && seq === loadSeq.current;
> 176 |     setLoading(true);
      |     ^^^^^^^^^^ Avoid calling setState() directly within an effect
  177 |     setErrorKey(null);
  178 |     (async () => {
  179 |       try {  react-hooks/set-state-in-effect

/tmp/claude-0/-home-user-SMA/48832ff8-63af-53d9-ba9e-919f6c86d312/scratchpad/wt/dyn-gates/apps/mobile/src/store/OrderContextProvider.tsx
  46:110  warning  React Hook useMemo has a missing dependency: 'ready'. Either include it or remove the dependency array  react-hooks/exhaustive-deps

/tmp/claude-0/-home-user-SMA/48832ff8-63af-53d9-ba9e-919f6c86d312/scratchpad/wt/dyn-gates/apps/mobile/src/store/catalogLanguage.test.tsx
  61:1  warning  Import in body of module; reorder to top
  84:3  error    Error: Cannot reassign variables declared outside of the component/hook

Variable `reloadMenu` is declared outside of the component/hook. Reassigning this value during render is a form of side effect, which can cause unpredictable behavior depending on when the component happens to re-render. If this variable is

/tmp/claude-0/-home-user-SMA/48832ff8-63af-53d9-ba9e-919f6c86d312/scratchpad/wt/dyn-gates/apps/mobile/src/store/catalogLanguage.test.tsx:84:3
  82 | function Probe() {
  83 |   const { loading, error, reload, categories } = useCatalog();
> 84 |   reloadMenu = reload;
     |   ^^^^^^^^^^ `reloadMenu` cannot be reassigned
  85 |   return React.createElement(
  86 |     'div',
  87 |     null,  react-hooks/globals

/tmp/claude-0/-home-user-SMA/48832ff8-63af-53d9-ba9e-919f6c86d312/scratchpad/wt/dyn-gates/apps/mobile/src/types/react-native-webview.d.ts
  33:27  warning  The `{}` ("empty object") type allows any non-nullish value, including literals like `0` and `""`.
- If that's what you want, disable this lint rule with an inline comment or configure the 'allowObjectTypes' rule option.
- If you want a type meaning "any object", you probably want `object` instead.
- If you want a type meaning "any value", you probably want `unknown` instead  @typescript-eslint/no-empty-object-type

✖ 174 problems (58 errors, 116 warnings)
  0 errors and 39 warnings potentially fixable with the `--fix` option.

```

## workflow-pins

- Command: `node scripts/check-workflow-pins.mjs`
- Working directory: `dyn-gates`
- Exit code: 0
- Duration: 0s

```text
workflow pins: 10 workflow(s), every action SHA-pinned and every downloaded tool exact
```

## build

- Command: `npm run build`
- Working directory: `dyn-gates`
- Exit code: 0
- Duration: 57s

```text
node_modules/@expo-google-fonts/ibm-plex-sans/600SemiBold_Italic/IBMPlexSans_600SemiBold_Italic.c96c9e617e21.ttf (234KB)
node_modules/@expo-google-fonts/ibm-plex-sans/600SemiBold/IBMPlexSans_600SemiBold.fe6e832454c4.ttf (218KB)
node_modules/@expo-google-fonts/ibm-plex-sans/700Bold_Italic/IBMPlexSans_700Bold_Italic.1d2b38f1934c.ttf (234KB)
node_modules/@expo-google-fonts/ibm-plex-sans/700Bold/IBMPlexSans_700Bold.42fb882132e7.ttf (218KB)
node_modules/expo-router/assets/arrow_down.017bc6ba3fc2.png (9.5KB)
node_modules/expo-router/assets/error.d1ea1496f905.png (469B)
node_modules/expo-router/assets/file.19eeb73b9593.png (138B)
node_modules/expo-router/assets/forward.d8b800c443b8.png (188B)
node_modules/expo-router/assets/pkg.ab19f4cbc543.png (364B)
node_modules/expo-router/assets/react-navigation/elements/back-icon-mask.0a328cd9c1af.png (653B)
node_modules/expo-router/assets/react-navigation/elements/back-icon.35ba0eaec5a4.png (207B)
node_modules/expo-router/assets/react-navigation/elements/clear-icon.c94f6478e7ae.png (4 variations | 425B)
node_modules/expo-router/assets/react-navigation/elements/close-icon.808e1b1b9b53.png (4 variations | 235B)
node_modules/expo-router/assets/react-navigation/elements/search-icon.286d67d3f748.png (928B)
node_modules/expo-router/assets/sitemap.412dd9275b6b.png (465B)
node_modules/expo-router/assets/unmatched.20e71bdf79e3.png (4.8KB)

› web bundles (1):
_expo/static/js/web/entry-4738d200991e.js (4.5MB)

› Files (3):
favicon.ico (15KB)
index.html (3.8KB)
metadata.json (49B)

Exported: ../../dist/app
bundle scan: 16 shipped JS file(s), none contain node-forge, micromatch, braces, picomatch
immutable asset names: 55 file(s), all content-hashed
/app entry (br)                                1022491 B  (96% of 1064960)  entry-4738d200991e.js
  start-up fonts x8 (br)                        720895 B
  brand mark (br)                               127592 B  logo-mark.c6246229a19b.png
first load: entry + fonts + mark (br)          1870978 B  (96% of 1945600)
UI image                                        127587 B  (83% of 153600)  logo-mark.c6246229a19b.png
UI image                                          5201 B  (3% of 153600)  favicon.png
UI image                                         25270 B  (16% of 153600)  icon-192.png
UI image                                        122044 B  (79% of 153600)  icon-512.png
UI image                                         52201 B  (34% of 153600)  icon-maskable-512.png
UI image                                        127587 B  (83% of 153600)  logo-mark.png
image (not UI: apple-touch-icon and logo master; never drawn by either UI)    430739 B  logo.png
web budget: within every threshold
```

## hook-test

- Command: `bash .claude/hooks/protect-default-branch.test.sh`
- Working directory: `dyn-gates`
- Exit code: 0
- Duration: 6s

```text
  ok    unrelated commands are denied
  ok    writes are denied
  ok    chaining onto a recovery command is denied
  ok    protected refs are still denied

Detached HEAD, escaping to a new feature branch
  ok    checkout -b a feature branch re-attaches HEAD
  ok    switch -c a feature branch re-attaches HEAD
  ok    dots and digits are a valid branch name
  ok    checkout -b main is denied
  ok    checkout -b the default branch is denied
  ok    switch -c main is denied
  ok    switch -c the default branch is denied
  ok    a protected start point is denied
  ok    any fifth token is denied, protected or not
  ok    an extra flag is denied
  ok    the force-moving -B form is denied
  ok    the force-moving -C form is denied
  ok    switching to an existing ref is denied
  ok    a missing branch name is denied
  ok    a name outside the allowed shape is denied
  ok    an option in the name position is denied
  ok    chaining with a semicolon is denied
  ok    chaining with && is denied
  ok    piping into a writer is denied
  ok    redirection is denied
  ok    command substitution is denied
  ok    variable expansion is denied
  ok    quoting the branch name is denied
  ok    writes are still denied
  ok    file mutators are still denied
  ok    commits are still denied
  ok    inspection is still allowed
  ok    the abort list still works
  ok    protected refs are still denied

Fail-closed basics
  ok    a non-repository project root is denied

80 passed, 0 failed
```

## hook-test2

- Command: `GUARD_TEST_STRICT=1 bash .claude/hooks/test-protect-default-branch.sh`
- Working directory: `dyn-gates`
- Exit code: 0
- Duration: 2s

```text
-- parser: jq
  ok   jq: feature branch, Write allowed
  ok   jq: feature branch, read-only Bash allowed
  ok   jq: push to protected ref denied
  ok   jq: malformed JSON fails closed
  ok   jq: missing tool_name fails closed
  ok   jq: protected branch, Write denied
-- parser: python3
  ok   python3: feature branch, Write allowed
  ok   python3: feature branch, read-only Bash allowed
  ok   python3: push to protected ref denied
  ok   python3: malformed JSON fails closed
  ok   python3: missing tool_name fails closed
  ok   python3: protected branch, Write denied
-- parser: node
  ok   node: feature branch, Write allowed
  ok   node: feature branch, read-only Bash allowed
  ok   node: push to protected ref denied
  ok   node: malformed JSON fails closed
  ok   node: missing tool_name fails closed
  ok   node: protected branch, Write denied
-- fallback and failure modes
  ok   broken python3 stub falls through to node
  ok   broken stub + node still denies on protected
  ok   broken stub + node still fails closed on junk
  ok   empty input fails closed
  ok   no-parser scenario really exposes no parser
  ok   no working parser fails closed
  ok   no working parser: protected-branch Write still denied
  ok   no working parser: push to a protected ref still denied
  ok   broken-stub scenario exposes no jq and no node
  ok   broken python3 alone fails closed
  ok   broken python3 alone: protected-branch Write still denied
----
29 passed, 0 failed, 0 skipped
```

## e2e

- Command: `E2E_CHROMIUM_PATH=/usr/bin/google-chrome npm run test:e2e`
- Working directory: `dyn-gates`
- Exit code: 0
- Duration: 6s

```text

> spicy-meal@0.0.0 test:e2e
> playwright test -c e2e/playwright.config.ts

[WebServer] serving /tmp/claude-0/-home-user-SMA/48832ff8-63af-53d9-ba9e-919f6c86d312/scratchpad/wt/dyn-gates/dist as https://spicymeal-review.test:8840 (127.0.0.1), rules from /tmp/claude-0/-home-user-SMA/48832ff8-63af-53d9-ba9e-919f6c86d3

Running 2 tests using 1 worker

  ✓  1 e2e/guest-journey.spec.ts:150:1 › the fixture holds rows of supabase/seed.sql (29ms)
  ✓  2 e2e/guest-journey.spec.ts:169:1 › a guest browses, fills a cart and reaches sign-in without one write or error (3.9s)

  2 passed (6.0s)
```

## cov-install

- Command: `npm install --no-save --ignore-scripts --no-audit --no-fund @vitest/coverage-v8@4.1.12`
- Working directory: `dyn-gates`
- Exit code: 0
- Duration: 3s

```text

added 13 packages in 3s
```

## coverage

- Command: `npx vitest run --coverage.enabled --coverage.provider=v8 --coverage.reporter=json-summary --coverage.reporter=json --coverage.reportsDirectory=/tmp/claude-0/gates-cov --coverage.include='src/**/*.{ts,tsx}' --coverage.include='supabase/functions/**/*.ts' --coverage.include='apps/mobile/src/**/*.{ts,tsx}' --coverage.include='apps/mobile/plugins/**/*.ts' --coverage.exclude='**/*.test.*' --coverage.exclude='**/*.d.ts'`
- Working directory: `dyn-gates`
- Exit code: 0
- Duration: 62s

```text

 RUN  v4.1.12 /tmp/claude-0/-home-user-SMA/48832ff8-63af-53d9-ba9e-919f6c86d312/scratchpad/wt/dyn-gates
      Coverage enabled with v8

Not implemented: navigation to another Document
Not implemented: navigation to another Document
Not implemented: navigation to another Document
Not implemented: navigation to another Document
Not implemented: navigation to another Document
Not implemented: navigation to another Document
Not implemented: navigation to another Document
Not implemented: navigation to another Document
Not implemented: navigation to another Document
Not implemented: navigation to another Document
Not implemented: navigation to another Document
Not implemented: navigation to another Document

 Test Files  327 passed (327)
      Tests  5664 passed (5664)
   Start at  11:21:15
   Duration  61.49s (transform 8.99s, setup 0ms, import 40.27s, tests 45.83s, environment 36.39s)

```

## hook-test, first attempt (direct execution)

- Command: `.claude/hooks/protect-default-branch.test.sh`
- Working directory: `dyn-gates`
- Exit code: 126
- Duration: 0s
- Output: `bash: line 1: .claude/hooks/protect-default-branch.test.sh: Permission denied` (file mode is 100644 in the tree). Re-run through `bash` above.

## Mobile lint side effect

`npm run lint` in `apps/mobile` is `expo lint`. With no ESLint config in the tree it installed `eslint@^9` and `eslint-config-expo` into `apps/mobile/package.json` and its lockfile and wrote `apps/mobile/eslint.config.js`. I reverted those three files in the worktree (`git checkout`, `rm`) before the coverage run, so the coverage and e2e figures are from a clean tree. Detail: F-DYN-gates-001.

## Line coverage (input to X12)

Tool: `@vitest/coverage-v8@4.1.12` installed with `npm install --no-save --ignore-scripts` (it is not a dependency of the repository, so `package.json` and the lockfile are unchanged). Provider v8, reporter json-summary, `all` files matching the include globs (`src/**`, `supabase/functions/**`, `apps/mobile/src/**`, `apps/mobile/plugins/**`; tests and `.d.ts` excluded). The same 327 files and 5664 tests pass. Raw summary: `/tmp/claude-0/gates-cov/coverage-summary.json` (scratch).

| Code base                                          | Files | Line coverage         | Statement coverage              |
| -------------------------------------------------- | ----- | --------------------- | ------------------------------- |
| Web admin and ops console (`src/`)                 | 188   | 69.1% (4691 of 6788)  | 67.0%                           |
| Edge Functions (`supabase/functions/`, TypeScript) | 60    | 66.7% (2752 of 4127)  | 63.8%                           |
| Mobile (`apps/mobile/src`, `plugins`)              | 227   | 35.7% (1821 of 5107)  | 34.7%                           |
| All three                                          | 475   | 57.8% (9264 of 16022) | branches 55.6%, functions 51.9% |

177 files report 0% line coverage.

Reading limits: this is vitest only. Deno tests (`deno test`, owned by the deno agent) and the SQL suites are not counted, and many `supabase/functions/*/index.ts` files are pinned by wiring tests that read the source as text, which a coverage tool cannot see. `supabase/functions/account-delete-scheduler/handler_test.ts` is a Deno test whose name does not match `*.test.ts`, so the report counts its 119 lines as uncovered source; it should be ignored.

### Ten least-covered money-path or access-gate files (by uncovered lines, all 0% line coverage)

| #   | File                                                   | Lines    | Why it matters                                                          |
| --- | ------------------------------------------------------ | -------- | ----------------------------------------------------------------------- |
| 1   | `apps/mobile/src/features/checkout/CheckoutScreen.tsx` | 0 of 357 | customer checkout, order and payment start                              |
| 2   | `supabase/functions/admin-push-dispatch/index.ts`      | 0 of 142 | admin-gated sender (AAL2 gate)                                          |
| 3   | `supabase/functions/payment-test-config/index.ts`      | 0 of 105 | admin gate that reaches payment confirm (CLAUDE.md section 6 exception) |
| 4   | `supabase/functions/staff-accounts/index.ts`           | 0 of 82  | staff role administration                                               |
| 5   | `apps/mobile/src/store/AuthProvider.tsx`               | 0 of 76  | customer session and sign-in state                                      |
| 6   | `supabase/functions/account-delete-process/index.ts`   | 0 of 69  | erasure of customer data                                                |
| 7   | `supabase/functions/account-delete-request/index.ts`   | 0 of 66  | erasure request, caller identity                                        |
| 8   | `apps/mobile/src/app/payment/checkout.tsx`             | 0 of 63  | payment screen route                                                    |
| 9   | `apps/mobile/src/features/auth/PhoneOtpLogin.tsx`      | 0 of 54  | login flow                                                              |
| 10  | `supabase/functions/order-intake/index.ts`             | 0 of 41  | order creation entry point                                              |

Next in line, same 0%: `apps/mobile/src/store/CartProvider.tsx` (52), `supabase/functions/auth-send-sms-whatsapp/index.ts` (35), `lazywait-webhook/index.ts` (34), `whatsapp-verify-otp/index.ts` (32), `apps/mobile/src/features/orders/ReceiptScreen.tsx` (57), `src/components/AdminDashboard.tsx` (78). Partly covered handlers: `lazywait-sync/index.ts` 58.6%, `payment-verify/index.ts` 67.9%, `push-dispatch/index.ts` 76.3%, `payment-refund/index.ts` 78.1%, `payment-initiate/index.ts` 80.0%, `payment-webhook/index.ts` 84.7%. The shared payment helpers (`_shared/moyasar*.ts`, `lazywait.ts`) are at 94 to 100%.

## Not run or limited

- Edge Function `deno check` and `deno test`, the SQL chain and suites, and the mutation checks belong to other items (7.1 items 3, 4, 8) and were not run here.
- `docs:check` ownership step compared the tip against `origin/claude/project-build-ie4b56`, which is the tip itself in this worktree, so it printed "no changes" and did not exercise the ownership rules (the generated-docs, recorded-hash and phone-allowlist steps did run and pass).
- E2E ran with local Chrome (`E2E_CHROMIUM_PATH`), against the `dist` from the build in this same worktree, offline. 2 of 2 passed.
