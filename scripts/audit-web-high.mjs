#!/usr/bin/env node
/**
 * Fail-closed web/admin npm audit gate with a tiny, time-bounded exception list.
 *
 * Until 2026-11-18 the web tree had NO exception mechanism: any high or
 * critical failed. Then an advisory arrived with no patched release on a package
 * every Vite version depends on — picomatch, GHSA-fc5q-39xc-vjpf — so the web
 * tree took the mobile gate's exception machinery, shared in
 * scripts/audit-gate.mjs, with exactly one entry. npm stopped reporting that
 * advisory, and the entry was retired on 2026-12-01 (docs/DEPENDENCY_ADVISORIES.md
 * §4.17). The list is empty again, so any high or critical fails, as before; the
 * machinery stays so a future exception is bounded the same way in both trees.
 */
import { readFileSync } from 'node:fs';

import { readFileOrNull, runAuditGate, sourceFiles } from './audit-gate.mjs';

// Applies only while ALLOWED holds an entry, and is shared with the mobile gate:
// one review clears or extends both. Extending it is a judgement that the
// evidence still holds, NOT a way to make CI green (docs/DEPENDENCY_ADVISORIES.md
// §5). 2027-01-31 belonged to the picomatch exception retired on 2026-12-01.
const EXCEPTION_EXPIRES = '2027-01-31';

// Empty since 2026-12-01. GHSA id -> { package, reason }, reviewed in
// docs/DEPENDENCY_ADVISORIES.md §3.
const ALLOWED = new Map([]);

// The test that proves an exception's precondition against the installed tree,
// run by the unit-test job. The gate checks that it exists and names the advisory.
const PROOFS = new Map([]);

// The ONLY immediate parents each excepted package may have, and the tools at
// the top of an approved chain. Empty with the list.
const REACHABILITY_BOUNDS = new Map([]);
const TOOL_ROOTS = new Set([]);

let rootPackage;
try {
  rootPackage = JSON.parse(readFileSync('package.json', 'utf8'));
} catch {
  console.error('::error::could not parse package.json while validating advisory reachability');
  process.exit(1);
}

runAuditGate(['audit', '--audit-level=high', '--json'], {
  tree: 'web',
  expires: EXCEPTION_EXPIRES,
  allowed: ALLOWED,
  proofs: PROOFS,
  bounds: REACHABILITY_BOUNDS,
  roots: TOOL_ROOTS,
  packageJson: rootPackage,
  // The console's source. Test files are left out: Vitest runs them and they are
  // never bundled, and the build config (vite.config.ts) is outside src.
  sourceLabel: 'src',
  loadSources: () =>
    sourceFiles('src', /\.test\.[cm]?[jt]sx?$/).map((file) => ({ file, text: readFileSync(file, 'utf8') })),
  readFile: readFileOrNull,
});
