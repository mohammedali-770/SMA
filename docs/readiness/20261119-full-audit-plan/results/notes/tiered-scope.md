# Risk-tiered continuation of the audit (owner decision, 2026-11-24)

The owner chose the cheaper risk-tiered plan over the full line-by-line plan. This
record states what that means, so nobody reads the result as more than it is.

## What was done instead of the full plan

- **Tier A, line-read by an agent:** the 15 console and app files whose content
  reaches the server, handles auth or sessions, exports or imports text, or builds
  URLs (selected by a mechanical score), plus the app's payment and deep-link
  entry points, `vercel.json`, the service worker and the legal page. About 9 000
  lines in five batches (`tierA-A1.md` to `tierA-A5.md`).
- **Tier B, mechanical only:** lockfiles (registry host, integrity, install
  scripts), the vendored RTL plugin (byte-identical to the npm package, same
  sha256), symlinks (all inside the repository), vendored skills (text scanned for
  hostile instructions; none), generated docs (CI's Documentation check passes on
  the current tip), client-code sink sweep (no `innerHTML`, `eval` or
  `document.write`; `window.open` always `noopener`; `localStorage` holds only
  language, theme and sound; no secrets).

## What was NOT done, so the assurance is lower than the plan's definition

- About 32 000 lines of console and app UI code with no server-reaching or
  injection sink were not read line by line.
- The second independent read of the critical tier (82 packages) was not run.
- Documents (`DOC`, `DLG`, `DRF`, `DMG`, `DOW`) were not checked claim by claim.
- Coverage and unit records for these packages were not written, so
  `verify-coverage.mjs` still reports them outstanding. That is expected.
- Phase 7 (live comparison) needs separate owner approval and was not started.
