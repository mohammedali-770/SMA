# gates: findings

### F-DYN-gates-001 Mobile `npm run lint` is not a working gate: no ESLint config or dependency, and the command rewrites package.json

- Severity: low
- Aspect: CI and tooling; test coverage
- Where: `apps/mobile/package.json:12` (`"lint": "expo lint"`); no `apps/mobile/eslint.config.js` and no `eslint` in `apps/mobile/package.json`; `.github/workflows/design-system.yml:149` runs only `typecheck` for mobile
- Effective: yes (the script exists and is documented in the plan as a gate; it is not run in CI)
- What is wrong: The script depends on a config that is not in the tree. On first run `expo lint` prints "No ESLint config found. Configuring automatically.", installs `eslint@^9.0.0` and `eslint-config-expo@~58.0.4`, adds both to `devDependencies` and the lockfile, and writes `eslint.config.js`. With that generated default config it reports 174 problems (58 errors, 116 warnings); the errors are React Compiler rules (about 56 "Cannot access refs during render" or reassignment-during-render, one `import/namespace`).
- Evidence: `npm run lint` in `apps/mobile`, exit 1, 40 s, first lines quoted above; `git status` afterwards showed `M apps/mobile/package.json`, `M apps/mobile/package-lock.json`, `?? apps/mobile/eslint.config.js`. Full output in `gates.log`, section `mobile-lint`.
- How to reproduce or confirm: `git worktree add --detach <dir> 6220ee3`, `npm ci --ignore-scripts` in `apps/mobile`, `npm run lint`, then `git status`.
- Impact: Mobile source has no linting in practice; the one command that looks like a lint gate either fails or silently edits the dependency manifest, and the 58 errors are unreviewed (some may be real render-time side effects). Anyone running it before a commit risks committing an unreviewed dependency change.
- Confidence: confirmed that the gate is absent and self-modifying; the validity of the 58 errors is not assessed
- Suggested fix: decide whether mobile lint is wanted; if yes, commit a config and the pinned devDependencies and add it to CI, otherwise remove the script.
- Live step implied: none

### F-DYN-gates-002 `npm run format:check -- --all` fails on six machine-compressed mobile files

- Severity: low
- Aspect: maintainability; review integrity (CLAUDE.md section 15 depends on readable diffs)
- Where: `apps/mobile/src/features/profile/EditableName.tsx` (8 lines, 580 chars/line), `.../profile/NotificationPreferencesScreen.tsx` (1 line, 524), `apps/mobile/src/app/profile/notifications.tsx` (1 line, 287), `apps/mobile/src/app/profile/account.tsx` (1 line, 255), `apps/mobile/src/features/legal/LegalListScreen.tsx` (141), `apps/mobile/src/features/orders/OrdersScreen.tsx` (130); all last touched by commit `0abfcdd`, none changed in `fe53628..6220ee3`
- Effective: yes
- What is wrong: The whole-tree mode of `scripts/format-check.mjs` exits 1 with those six files above the 100 chars/line limit. The CI run checks only a pull request's own diff, so these pass until someone edits one, and then the edit diffs as a whole-file rewrite. The 2026-09-02 audit recorded 14 to 15 such files; six remain.
- Evidence: `npm run format:check -- --all`, exit 1, 0 s; output lists the six files with their chars/line.
- How to reproduce or confirm: from the repository root, `npm run format:check -- --all`.
- Impact: Low. Review quality of future edits to those files; no runtime effect.
- Confidence: confirmed
- Suggested fix: format the six files in one dedicated change, or add them to the allowlist with a reason.
- Live step implied: none

### F-DYN-gates-003 Hook test scripts are committed without the execute bit

- Severity: info
- Aspect: CI and tooling
- Where: `.claude/hooks/protect-default-branch.test.sh` and `.claude/hooks/test-protect-default-branch.sh` (git mode 100644); `.claude/hooks/protect-default-branch.sh` is 100755
- Effective: yes, but harmless in CI
- What is wrong: Running the test directly, as the plan words it, fails with exit 126 "Permission denied". `.github/workflows/change-control.yml:99,110` invokes them as `bash <file>`, which works. Run with `bash`, both suites exit 0 (6 s and 2 s).
- Evidence: `git ls-files -s .claude/hooks`; first attempt exit 126, second exit 0.
- How to reproduce or confirm: `.claude/hooks/protect-default-branch.test.sh` in a fresh checkout.
- Impact: An environment or usage trap, not a defect in the guard.
- Confidence: confirmed
- Suggested fix: none required; optionally document `bash <file>` in the hook's header.
- Live step implied: none

### F-DYN-gates-004 Handlers that carry access gates and money-adjacent writes have 0% line coverage in the unit suite

- Severity: medium
- Aspect: test coverage; access control; payment
- Where: `supabase/functions/admin-push-dispatch/index.ts` (0 of 142), `payment-test-config/index.ts` (0 of 105), `staff-accounts/index.ts` (0 of 82), `account-delete-process/index.ts` (0 of 69), `account-delete-request/index.ts` (0 of 66), `order-intake/index.ts` (0 of 41), `auth-send-sms-whatsapp/index.ts` (0 of 35), `lazywait-webhook/index.ts` (0 of 34), `whatsapp-verify-otp/index.ts` (0 of 32); `apps/mobile/src/features/checkout/CheckoutScreen.tsx` (0 of 357), `apps/mobile/src/store/AuthProvider.tsx` (0 of 76), `apps/mobile/src/features/auth/PhoneOtpLogin.tsx` (0 of 54), `apps/mobile/src/store/CartProvider.tsx` (0 of 52)
- Effective: yes
- What is wrong: Under `vitest run` with v8 coverage these entry points execute no line. CLAUDE.md section 6 says `adminAuthWiring.test.ts` pins `payment-test-config`'s gate, and similar wiring tests exist for push; those read the source as text, so they confirm that a string is present, not that the gate refuses an AAL1 caller. Overall line coverage is 57.8%; mobile is 35.7%.
- Evidence: `npx vitest run --coverage.enabled ...`, exit 0; table in `gates.md`. Limits: Deno tests and SQL suites are not counted here, so some of these may be exercised elsewhere.
- How to reproduce or confirm: see the coverage command in `gates.md`. Settle it by checking the Deno suite for a handler-level test per file and the mutation checks of item 8 (a removed or inverted gate that survives is the real proof).
- Impact: A regression in a gate or in the checkout flow would not be caught by the unit suite alone.
- Confidence: likely (depends on what the Deno tests and mutation run show)
- Suggested fix: handler-level tests with fakes for the gate paths (the payment handlers already have this pattern at 68 to 85%), and a coverage report in CI for the money and access paths.
- Live step implied: none
