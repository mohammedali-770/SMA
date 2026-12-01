#!/usr/bin/env node
/**
 * Fail-closed mobile npm audit gate with a tiny, time-bounded exception list.
 *
 * The only accepted HIGH advisories are the reviewed findings below. See
 * docs/DEPENDENCY_ADVISORIES.md §3 for the review behind every entry.
 *
 * THE VERDICT LOGIC LIVES IN scripts/audit-gate.mjs since 2026-11-18, shared with
 * the web gate, and is unchanged by the move. This file holds the mobile tree's
 * tables and nothing else. The four boundaries it enforces are described there.
 *
 * TWO KINDS OF EXCEPTION HAVE EXISTED, and the difference is the whole argument.
 * Until 2026-11-09 the list held BUILD-TOOL exceptions (`braces`, `node-forge`):
 * reached only through Expo/Metro's CLI toolchain, never shipped, so the proof
 * was "nothing in the app reaches it". Both cleared — node-forge 1.4.3 fixed six
 * highs, and npm stopped reporting the braces advisory for 3.0.3 — and were
 * retired. The next was a RUNTIME exception: `decode-uri-component` shipped,
 * inside expo-router 57 -> query-string 7, so "never shipped" was not available
 * as an argument, and what was proven instead was that the vulnerable function
 * was never CALLED. The Expo SDK 58 upgrade (2026-11-10) retired it.
 *
 * THE LAST ENTRY (2026-11-18 to 2026-12-01) WAS A BUILD-TOOL EXCEPTION AGAIN:
 * `picomatch`, GHSA-fc5q-39xc-vjpf, which had no patched release. It was reached
 * through Metro, the Expo CLI, Expo's config plugins and React Native's codegen
 * scripts. npm stopped reporting it, the gate's stale-entry check turned it into
 * a failure, and it was retired on 2026-12-01 together with the web gate's copy
 * (docs/DEPENDENCY_ADVISORIES.md §4.17). The bundle scan still refuses picomatch
 * in any shipped bundle. The list is empty again.
 */
import { readFileSync } from 'node:fs';

import { readFileOrNull, runAuditGate, sourceFiles } from './audit-gate.mjs';

// The expiry applies only while ALLOWED holds an entry. Set it with the entry,
// short on purpose: extending it is a judgement that the evidence still holds,
// NOT a way to make CI green, the distinction docs/DEPENDENCY_ADVISORIES.md §5
// insists on. The last value, 2027-01-31, belonged to the picomatch exception
// retired on 2026-12-01; the one before it, 2026-12-31, to decode-uri-component.
const EXCEPTION_EXPIRES = '2027-01-31';

// Empty since 2026-12-01. An entry is a GHSA id mapped to { package, reason },
// reviewed in docs/DEPENDENCY_ADVISORIES.md §3.
const ALLOWED = new Map([]);

// Boundary 4's evidence: for each excepted advisory, the test that proves the
// reachability argument against the INSTALLED tree. The audit job installs
// nothing, so it cannot run the proof; the unit-test job does, on every PR. This
// gate checks only that the proof still exists and still names the advisory, so
// the exception cannot outlive the evidence it rests on.
const PROOFS = new Map([]);

// Reachability bounds: for each listed package, the ONLY immediate
// reverse-dependency parents it may have. A new parent changes the reachability
// argument and must fail until it is re-reviewed. A BOUND MUST REACH A BUILD
// TOOL, NOT STOP AT A GENERIC LIBRARY (#416, where bounding `braces` only at
// `micromatch` proved nothing).
const REACHABILITY_BOUNDS = new Map([]);

// The top of an approved chain that is a DIRECT dependency by design, exempt from
// the directness and import checks; nothing else is. Empty with the list.
const RUNTIME_ROOTS = new Set([]);

let mobilePackage;
try {
  mobilePackage = JSON.parse(readFileSync('apps/mobile/package.json', 'utf8'));
} catch {
  console.error('::error::could not parse apps/mobile/package.json while validating advisory reachability');
  process.exit(1);
}
runAuditGate(['--prefix', 'apps/mobile', 'audit', '--audit-level=high', '--json'], {
  tree: 'mobile',
  expires: EXCEPTION_EXPIRES,
  allowed: ALLOWED,
  proofs: PROOFS,
  bounds: REACHABILITY_BOUNDS,
  roots: RUNTIME_ROOTS,
  packageJson: mobilePackage,
  // Build configuration (metro.config.js and friends) is outside apps/mobile/src
  // and legitimately loads Metro packages, so it is not scanned.
  sourceLabel: 'apps/mobile/src',
  loadSources: () =>
    sourceFiles('apps/mobile/src').map((file) => ({ file, text: readFileSync(file, 'utf8') })),
  readFile: readFileOrNull,
});
