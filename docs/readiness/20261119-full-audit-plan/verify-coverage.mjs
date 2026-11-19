#!/usr/bin/env node
// Checks the audit records against the ledger.
//
//   node docs/readiness/20261119-full-audit-plan/verify-coverage.mjs            whole audit
//   node docs/readiness/20261119-full-audit-plan/verify-coverage.mjs GOV-01 ... named packages only
//
// Prints COMPLETE and exits 0 only when every check passes. Exits 1 when
// anything is outstanding, 2 when the tree no longer matches the ledger.
//
// It checks that records EXIST and are WELL-FORMED: every file has a row whose
// ranges cover line 1 to the last line, every code unit has a verdict, every
// cited finding exists with all its fields. It cannot check that the reading
// was done well. That is what the second read (PLAN.md Phase 2) is for.

import { execFileSync } from 'node:child_process';
import { existsSync, readFileSync, readdirSync, lstatSync, readlinkSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = execFileSync('git', ['rev-parse', '--show-toplevel'], { cwd: HERE }).toString().trim();
const SELF_DIR = relative(ROOT, HERE).split('\\').join('/') + '/';
const RES = join(HERE, 'results');

const CRITICAL_FAMILIES = new Set(['GOV', 'CIW', 'SQH', 'DBM', 'EFA', 'EFP', 'EFL', 'EFN', 'MCO', 'MLB']);
const FINDING_FIELDS = ['Severity', 'Aspect', 'Where', 'Effective', 'What is wrong', 'Evidence',
  'How to reproduce or confirm', 'Impact', 'Confidence', 'Suggested fix', 'Live step implied'];
const SEVERITIES = new Set(['critical', 'high', 'medium', 'low', 'info']);
const COVERAGE_HEADER = 'path\tblob\tranges\tverdict\tfindings\tnote';
const UNITS_HEADER = 'path\tline\tverdict\tfindings';
const EMPTY_NOTES = /^(read|ok|fine|clean|n\/a|na|none|checked|reviewed|looks good|lgtm)[,.!\s]*(fine|ok|good|clean)?[.!]?$/i;
const NOTES = ['schema-state.md', 'state-machines.md', 'edge-function-matrix.md', 'sql-test-map.md', 'claims.tsv', 'cross-references.md'];

const problems = new Map(); // package -> [messages]
const note = (pkg, msg) => { if (!problems.has(pkg)) problems.set(pkg, []); problems.get(pkg).push(msg); };

function readTsv(file) {
  return readFileSync(file, 'utf8').split('\n').filter((l) => l.length > 0);
}

/**
 * The git blob id of a path AS IT IS ON DISK (a symlink hashes its target
 * string, as git does). git ls-files reports the index, which misses an
 * uncommitted edit; the ledger must describe the files actually read.
 */
function diskBlob(abs) {
  const st = lstatSync(abs);
  const data = st.isSymbolicLink() ? Buffer.from(readlinkSync(abs)) : readFileSync(abs);
  return createHash('sha1').update(`blob ${data.length}\0`).update(data).digest('hex');
}

// ---- 1. The tree must still be the one the ledger describes -----------------
const ledger = readTsv(join(HERE, 'ledger.tsv')).slice(1).map((l) => {
  const [pkg, family, kind, lines, bytes, blob, path] = l.split('\t');
  return { pkg, family, kind, lines: Number(lines), bytes: Number(bytes), blob, path };
});
const tracked = new Map(execFileSync('git', ['ls-files', '-s', '-z'], { cwd: ROOT, maxBuffer: 1 << 28 }).toString()
  .split('\0').filter(Boolean).map((l) => { const [meta, path] = l.split('\t'); return [path, meta.split(' ')[1]]; })
  .filter(([p]) => !p.startsWith(SELF_DIR)));
const stale = [];
for (const r of ledger) {
  if (tracked.get(r.path) !== r.blob) { stale.push(`changed or removed in git: ${r.path}`); continue; }
  if (diskBlob(join(ROOT, r.path)) !== r.blob) stale.push(`edited on disk (uncommitted): ${r.path}`);
}
const inLedger = new Set(ledger.map((r) => r.path));
for (const p of tracked.keys()) if (!inLedger.has(p)) stale.push(`not in ledger: ${p}`);
if (stale.length) {
  console.log(`STALE LEDGER: ${stale.length} difference(s) between the tree and ledger.tsv.`);
  for (const s of stale.slice(0, 50)) console.log('  ' + s);
  console.log('Rerun build-ledger.mjs on the new head and re-audit every file whose blob changed (PLAN.md §1 rule 7).');
  process.exit(2);
}

const units = readTsv(join(HERE, 'units.tsv')).slice(1).map((l) => {
  const [pkg, path, line] = l.split('\t');
  return { pkg, path, line: Number(line) };
});
const allPkgs = [...new Set(ledger.map((r) => r.pkg))];
const args = process.argv.slice(2);
const unknown = args.filter((a) => !allPkgs.includes(a));
if (unknown.length) { console.log(`Unknown package(s): ${unknown.join(', ')}`); process.exit(1); }
const pkgs = args.length ? args : allPkgs;

// ---- helpers ---------------------------------------------------------------
/** Parse "1-400,401-812" into intervals; null when malformed. */
function parseRanges(s) {
  const out = [];
  for (const part of s.split(',')) {
    const m = part.trim().match(/^(\d+)-(\d+)$/);
    if (!m) return null;
    const a = Number(m[1]), b = Number(m[2]);
    if (a < 1 || b < a) return null;
    out.push([a, b]);
  }
  return out;
}
/** Lines from 1..n not covered by the intervals, as a short description, or ''. */
function gaps(intervals, n) {
  const sorted = intervals.slice().sort((x, y) => x[0] - y[0]);
  const missing = [];
  let next = 1;
  for (const [a, b] of sorted) {
    if (a > next) missing.push(`${next}-${a - 1}`);
    next = Math.max(next, b + 1);
  }
  if (next <= n) missing.push(`${next}-${n}`);
  const over = sorted.length && sorted[sorted.length - 1][1] > n ? ` (range past last line ${n})` : '';
  return missing.join(',') + over;
}

/** Finding IDs defined in a findings file, with field checks. */
function findingsIn(pkg, file, prefix) {
  if (!existsSync(file)) { note(pkg, `missing ${relative(HERE, file)}`); return null; }
  const text = readFileSync(file, 'utf8');
  const blocks = text.split(/^### /m).slice(1);
  if (blocks.length === 0 && !/No findings\./.test(text)) note(pkg, `${relative(HERE, file)} has no findings and does not say "No findings."`);
  const ids = new Set();
  for (const b of blocks) {
    const id = b.split(/\s/)[0];
    if (!id.startsWith(prefix)) { note(pkg, `finding heading "${id}" in ${relative(HERE, file)} does not start with ${prefix}`); continue; }
    if (ids.has(id)) note(pkg, `duplicate finding ${id}`);
    ids.add(id);
    const body = b.split(/^#{1,3} /m)[0];
    for (const f of FINDING_FIELDS) {
      const m = body.match(new RegExp(`^- ${f}:\\s*(.+)$`, 'm'));
      if (!m) { note(pkg, `${id} lacks "${f}"`); continue; }
      if (f === 'Severity' && !SEVERITIES.has(m[1].trim().split(/\s/)[0].toLowerCase())) note(pkg, `${id} has an invalid severity "${m[1].trim()}"`);
      if (f === 'Effective' && !/^(yes|no|unknown)\b/i.test(m[1].trim())) note(pkg, `${id} Effective must be yes, no or unknown`);
      if (f === 'Confidence' && !/^(confirmed|likely|suspected)\b/i.test(m[1].trim())) note(pkg, `${id} Confidence must start confirmed, likely or suspected`);
    }
  }
  return ids;
}

/** Check one coverage file against the package's ledger rows. */
function checkCoverage(pkg, file, findingIds) {
  if (!existsSync(file)) { note(pkg, `missing ${relative(HERE, file)}`); return; }
  const lines = readTsv(file);
  if (lines[0] !== COVERAGE_HEADER) note(pkg, `${relative(HERE, file)}: header must be "${COVERAGE_HEADER.replace(/\t/g, '\\t')}"`);
  const rows = new Map();
  for (const l of lines.slice(1)) {
    const c = l.split('\t');
    if (c.length !== 6) { note(pkg, `${relative(HERE, file)}: row needs 6 tab-separated columns: ${l.slice(0, 80)}`); continue; }
    if (rows.has(c[0])) note(pkg, `${relative(HERE, file)}: duplicate row for ${c[0]}`);
    rows.set(c[0], c);
  }
  const files = ledger.filter((r) => r.pkg === pkg);
  for (const r of files) {
    const c = rows.get(r.path);
    if (!c) { note(pkg, `no coverage row: ${r.path}`); continue; }
    const [, blob, ranges, verdict, fids, text] = c;
    if (blob !== r.blob) note(pkg, `${r.path}: blob ${blob} is not the ledger's ${r.blob}`);
    if (r.lines === 0) {
      if (ranges !== 'inspected') note(pkg, `${r.path}: ranges must be "inspected" for a ${r.kind} file`);
    } else {
      const iv = parseRanges(ranges);
      if (!iv) note(pkg, `${r.path}: malformed ranges "${ranges}"`);
      else { const g = gaps(iv, r.lines); if (g) note(pkg, `${r.path}: lines not covered: ${g}`); }
    }
    if (verdict !== 'clean' && verdict !== 'findings') note(pkg, `${r.path}: verdict must be clean or findings`);
    const ids = fids ? fids.split(',').map((s) => s.trim()).filter(Boolean) : [];
    if (verdict === 'findings' && ids.length === 0) note(pkg, `${r.path}: verdict findings but no finding IDs`);
    if (verdict === 'clean' && ids.length) note(pkg, `${r.path}: verdict clean but finding IDs given`);
    for (const id of ids) if (findingIds && !findingIds.has(id)) note(pkg, `${r.path}: cites ${id}, which no findings file defines`);
    if (!text || text.trim().length < 40 || EMPTY_NOTES.test(text.trim())) note(pkg, `${r.path}: note must say what the file does and what it was checked against (40+ characters)`);
  }
  for (const p of rows.keys()) if (!files.some((r) => r.path === p)) note(pkg, `${relative(HERE, file)}: row for a file not in this package: ${p}`);
}

// ---- 2. Per package ---------------------------------------------------------
for (const pkg of pkgs) {
  const family = pkg.split('-')[0];
  const ids = findingsIn(pkg, join(RES, 'findings', `${pkg}.md`), `F-${pkg}-`) ?? new Set();
  checkCoverage(pkg, join(RES, 'coverage', `${pkg}.tsv`), ids);

  const want = units.filter((u) => u.pkg === pkg);
  const uFile = join(RES, 'units', `${pkg}.tsv`);
  if (want.length || existsSync(uFile)) {
    if (!existsSync(uFile)) note(pkg, `missing results/units/${pkg}.tsv (${want.length} units)`);
    else {
      const lines = readTsv(uFile);
      if (lines[0] !== UNITS_HEADER) note(pkg, `results/units/${pkg}.tsv: header must be "${UNITS_HEADER.replace(/\t/g, '\\t')}"`);
      const got = new Map(lines.slice(1).map((l) => { const c = l.split('\t'); return [`${c[0]}:${c[1]}`, c]; }));
      for (const u of want) {
        const c = got.get(`${u.path}:${u.line}`);
        if (!c) { note(pkg, `no unit verdict: ${u.path}:${u.line}`); continue; }
        if (c[2] !== 'clean' && c[2] !== 'findings') note(pkg, `unit ${u.path}:${u.line}: verdict must be clean or findings`);
        const fids = (c[3] ?? '').split(',').map((s) => s.trim()).filter(Boolean);
        if (c[2] === 'findings' && !fids.length) note(pkg, `unit ${u.path}:${u.line}: verdict findings but no IDs`);
        for (const id of fids) if (!ids.has(id)) note(pkg, `unit ${u.path}:${u.line}: cites unknown ${id}`);
      }
    }
  }

  if (CRITICAL_FAMILIES.has(family)) {
    const secondIds = findingsIn(pkg, join(RES, 'findings', `${pkg}.second.md`), `F-${pkg}-S`) ?? new Set();
    checkCoverage(pkg, join(RES, 'coverage', `${pkg}.second.tsv`), secondIds);
    const main = join(RES, 'findings', `${pkg}.md`);
    if (existsSync(main) && !/^## Reconciliation\b/m.test(readFileSync(main, 'utf8'))) note(pkg, `results/findings/${pkg}.md has no "## Reconciliation" section for the second read`);
  }
}

// ---- 3. Whole-audit deliverables (only when no package was named) -----------
if (!args.length) {
  const G = 'DELIVERABLES';
  for (const n of NOTES) if (!existsSync(join(RES, 'notes', n))) note(G, `missing results/notes/${n}`);
  for (let i = 1; i <= 20; i++) {
    const x = `X${String(i).padStart(2, '0')}`;
    const f = existsSync(join(RES, 'cross')) ? readdirSync(join(RES, 'cross')).find((n) => n.startsWith(x)) : null;
    if (!f) note(G, `missing results/cross/${x}*.md`);
    else findingsIn(G, join(RES, 'cross', f), `F-${x}-`);
  }
  if (!existsSync(join(RES, 'dynamic')) || readdirSync(join(RES, 'dynamic')).length === 0) note(G, 'results/dynamic/ is empty');
  if (!existsSync(join(RES, 'live', 'owner-only.md'))) note(G, 'missing results/live/owner-only.md');
  if (!existsSync(join(RES, 'REPORT.md'))) note(G, 'missing results/REPORT.md');
}

// ---- report ----------------------------------------------------------------
const done = pkgs.filter((p) => !problems.has(p));
const head = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT }).toString().trim();
console.log(`commit ${head}`);
console.log(`packages complete: ${done.length} / ${pkgs.length}`);
for (const [pkg, msgs] of problems) {
  console.log(`${pkg}: ${msgs.length} problem(s)`);
  for (const m of msgs.slice(0, 8)) console.log('  - ' + m);
  if (msgs.length > 8) console.log(`  - ... and ${msgs.length - 8} more`);
}
if (problems.size === 0) { console.log('COMPLETE'); process.exit(0); }
console.log(`OUTSTANDING: ${problems.size} package(s) or deliverable group(s)`);
process.exit(1);
