#!/usr/bin/env node
// Builds the audit ledger from the checked-out tree.
//
//   node docs/readiness/20261119-full-audit-plan/build-ledger.mjs
//
// Writes, next to this script:
//   ledger.tsv    one row per tracked file: package, family, kind, lines, bytes, blob, path
//   units.tsv     one row per named CODE unit: package, path, line, kind, name
//   PACKAGES.md   the work packages and the files in each
//
// The plan's own directory is excluded from the ledger. ledger.tsv records the
// git blob of every file it covers, so it cannot cover itself: committing it
// would change the hash it records.
//
// Every tracked file must match exactly one family rule. A file that matches
// none stops the build, so a new kind of file forces a decision instead of
// slipping through unassigned.

import { execFileSync } from 'node:child_process';
import { readFileSync, writeFileSync, lstatSync, readlinkSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const HERE = dirname(fileURLToPath(import.meta.url));
const ROOT = execFileSync('git', ['rev-parse', '--show-toplevel'], { cwd: HERE }).toString().trim();
const SELF_DIR = relative(ROOT, HERE).split('\\').join('/') + '/';

// Package size. A session also carries CLAUDE.md (about 50,000 tokens, loaded
// automatically) and the auditor's own reasoning, so a package is kept near
// 90 KB of text (about 25,000 tokens). A single file larger than this is a
// package on its own and is read in consecutive slices (see PACKAGES.md).
const MAX_BYTES = 90_000;
const SLICE_BYTES = 90_000;

// Families in audit order (PLAN.md §4). Each maps to a scope description.
const FAMILIES = [
  ['GOV', 'Agent rules and guard hook'],
  ['CIW', 'CI workflows'],
  ['SCR', 'Repository scripts'],
  ['SQH', 'SQL CI harness, seed and Supabase config'],
  ['CFG', 'Root config, entry pages and top-level readmes'],
  ['DBM', 'Database migrations, in apply order'],
  ['DBT', 'SQL test suites'],
  ['EFA', 'Edge Functions: auth, OTP, WhatsApp, account deletion, staff, shared core'],
  ['EFP', 'Edge Functions: payments'],
  ['EFL', 'Edge Functions: POS (Lazywait) and order intake'],
  ['EFN', 'Edge Functions: push and alert dispatch'],
  ['MLB', 'Mobile: lib, services, store'],
  ['MCO', 'Mobile: checkout'],
  ['MCA', 'Mobile: cart, menu, product'],
  ['MOR', 'Mobile: order and orders'],
  ['MAU', 'Mobile: auth, OTP, onboarding, account, notifications, profile, legal'],
  ['MUI', 'Mobile: routes, components, design system, theme, i18n, types, utils, dev'],
  ['MCF', 'Mobile: project config, plugins, scripts, locales'],
  ['WLB', 'Console: lib'],
  ['WCO', 'Console: shell, context, shared components, design system, legal, utils'],
  ['WAD', 'Console: admin panels'],
  ['WAV', 'Console: admin views'],
  ['WOP', 'Console: branch operations'],
  ['E2E', 'End-to-end tests, design-system source, public and static assets'],
  ['VND', 'Vendored third-party bundle'],
  ['BIN', 'Binary assets'],
  ['LNK', 'Symbolic links'],
  ['DEP', 'Lockfiles'],
  ['SKL', 'Vendored agent skills'],
  ['DRF', 'Docs: generated reference, decisions, readiness records'],
  ['DOC', 'Docs: runbooks, manuals, explanations'],
  ['DLG', 'Docs: legal, store, integrations'],
  ['DMG', 'Docs: migration ledger and records'],
  ['DOW', 'Docs: owner actions'],
];
const SCOPE = Object.fromEntries(FAMILIES);

const SHARED_EFP = /^(moyasar|payment|posPaidFlag)|^__fixtures__\/(paymentFakes|paymentRuntime|handlerFakes)\./;
const SHARED_EFL = /^(lazywait|orderIntake|syncLog)|^__fixtures__\/lazywait\//;
const SHARED_EFN = /^(adminPush|alertDispatch|emailTestConfig|pushDispatch|pushPosSync|pushReadyCopy|smtpTarget|webPush)/;
const FN_EFP = /^payment-/;
const FN_EFL = /^(lazywait-|order-intake$)/;
const FN_EFN = /^(push-dispatch|admin-push-dispatch|email-test-config|operations-alert-dispatch)$/;
const MOBILE_FEATURE = {
  account: 'MAU', auth: 'MAU', legal: 'MAU', notifications: 'MAU', onboarding: 'MAU', otp: 'MAU', profile: 'MAU',
  cart: 'MCA', menu: 'MCA', product: 'MCA',
  checkout: 'MCO',
  order: 'MOR', orders: 'MOR',
};

/** The family of one text file, by path. Returns null when no rule matches. */
function familyOf(p) {
  if (/^(CLAUDE|AGENTS|SECURITY)\.md$/.test(p) || p.startsWith('.claude/hooks/') || p === '.claude/settings.json') return 'GOV';
  if (p === 'package-lock.json' || p === 'skills-lock.json' || p === 'apps/mobile/package-lock.json') return 'DEP';
  if (p.startsWith('.github/workflows/')) return 'CIW';
  if (p.startsWith('.github/sql-ci/') || ['supabase/README.md', 'supabase/config.toml', 'supabase/seed.sql'].includes(p)) return 'SQH';
  if (p.startsWith('.agents/skills/')) return 'SKL';
  if (p.startsWith('scripts/')) return 'SCR';
  if (p.startsWith('supabase/migrations/')) return 'DBM';
  if (p.startsWith('supabase/tests/')) return 'DBT';
  if (p.startsWith('supabase/functions/_shared/')) {
    const f = p.slice('supabase/functions/_shared/'.length);
    if (SHARED_EFP.test(f)) return 'EFP';
    if (SHARED_EFL.test(f)) return 'EFL';
    if (SHARED_EFN.test(f)) return 'EFN';
    return 'EFA';
  }
  if (p.startsWith('supabase/functions/')) {
    const fn = p.split('/')[2];
    if (!p.slice('supabase/functions/'.length).includes('/')) return 'EFA';
    if (FN_EFP.test(fn)) return 'EFP';
    if (FN_EFL.test(fn)) return 'EFL';
    if (FN_EFN.test(fn)) return 'EFN';
    return 'EFA';
  }
  if (p.startsWith('apps/mobile/src/')) {
    const seg = p.split('/');
    if (seg[3] === 'features') return MOBILE_FEATURE[seg[4]] ?? null;
    if (['lib', 'services', 'store'].includes(seg[3])) return 'MLB';
    if (['app', 'components', 'design-system', 'dev', 'i18n', 'theme', 'types', 'utils'].includes(seg[3])) return 'MUI';
    return null;
  }
  if (p.startsWith('apps/mobile/')) return 'MCF';
  if (p.startsWith('src/components/admin/view/')) return 'WAV';
  if (p.startsWith('src/components/admin/')) return 'WAD';
  if (p.startsWith('src/components/ops/')) return 'WOP';
  if (p.startsWith('src/lib/')) return 'WLB';
  if (p.startsWith('src/')) return 'WCO';
  if (p.startsWith('public/vendor/')) return 'VND';
  if (/^(e2e|design-system|public|assets)\//.test(p)) return 'E2E';
  if (p === 'docs/OWNER_ACTIONS.md') return 'DOW';
  if (/^docs\/MIGRATION[^/]*\.md$/.test(p)) return 'DMG';
  if (/^docs\/(legal|integrations|store)\//.test(p)) return 'DLG';
  if (/^docs\/(reference|decisions|readiness)\//.test(p)) return 'DRF';
  if (/^docs\/[^/]+$/.test(p)) return 'DOC';
  if (!p.includes('/') || p.startsWith('.vscode/')) return 'CFG';
  return null;
}

// ---------------------------------------------------------------------------
// Code units. Documents are deliberately NOT unit-listed: a heading is not a
// unit of behaviour, and a verdict per heading invites rubber-stamping.
// Documents are covered by their line ranges and by the claims register.
// ---------------------------------------------------------------------------
const SQL_UNITS = [
  [/^\s*create\s+(?:or\s+replace\s+)?(function|procedure|table|view|materialized\s+view|policy|trigger|(?:unique\s+)?index|type|sequence|extension|schema)\s+(?:if\s+not\s+exists\s+)?("?[\w.]+"?(?:\."?[\w]+"?)?)/i, (m) => [m[1].toLowerCase().replace(/\s+/g, ' '), m[2]]],
  [/^\s*alter\s+(table|function|policy|view|default\s+privileges)\b\s*(?:if\s+exists\s+)?("?[\w.]+"?)?/i, (m) => ['alter ' + m[1].toLowerCase().replace(/\s+/g, ' '), m[2] ?? '']],
  [/^\s*drop\s+(table|function|procedure|policy|trigger|index|view|materialized\s+view|type|sequence|schema|extension)\s+(?:if\s+exists\s+)?("?[\w.]+"?)/i, (m) => ['drop ' + m[1].toLowerCase().replace(/\s+/g, ' '), m[2]]],
  [/^\s*(grant|revoke)\b(.{0,60})/i, (m) => [m[1].toLowerCase(), m[2].trim()]],
  [/cron\.(schedule|unschedule)\s*\(\s*'([^']*)'/i, (m) => ['cron.' + m[1].toLowerCase(), m[2]]],
  [/^\s*(insert\s+into|update|delete\s+from)\s+("?[\w.]+"?)/i, (m) => [m[1].toLowerCase().replace(/\s+/g, ' '), m[2]]],
  [/^\s*do\s+\$/i, () => ['do block', '']],
];
const TS_UNITS = [
  [/^\s*export\s+(?:default\s+)?(?:declare\s+)?(?:async\s+)?(function\*?|class|const|let|var|interface|type|enum)\s+(\w+)/, (m) => ['export ' + m[1], m[2]]],
  [/^(?:async\s+)?function\*?\s+(\w+)/, (m) => ['function', m[1]]],
  [/^(?:const|let)\s+(\w+)\s*=\s*(?:async\s*)?(?:\([^)]*\)|\w+)\s*(?::[^=]+)?=>/, (m) => ['arrow', m[1]]],
  [/^(?:class|interface|type|enum)\s+(\w+)/, (m) => ['decl', m[1]]],
  [/^\s*(describe|it|test)(?:\.(?:each|skip|only|todo|concurrent))?\s*[(\[`]/, (m) => [m[1], '']],
  [/^\s*Deno\.serve\s*\(/, () => ['Deno.serve', '']],
];
const SH_UNITS = [[/^\s*(?:function\s+)?([\w-]+)\s*\(\)\s*\{/, (m) => ['function', m[1]]]];

function unitsOf(path, text) {
  let rules = null;
  if (/\.sql$/.test(path)) rules = SQL_UNITS;
  else if (/\.(m?[jt]sx?|cjs)$/.test(path)) rules = TS_UNITS;
  else if (/\.sh$/.test(path)) rules = SH_UNITS;
  const out = [];
  const lines = text.split('\n');
  if (rules) {
    lines.forEach((line, i) => {
      for (const [re, fn] of rules) {
        const m = line.match(re);
        if (m) {
          const [kind, name] = fn(m);
          out.push([i + 1, kind, (name ?? '').replace(/[\t\n]/g, ' ').slice(0, 80)]);
          break;
        }
      }
    });
  } else if (/^\.github\/workflows\/.+\.ya?ml$/.test(path)) {
    let inJobs = false;
    lines.forEach((line, i) => {
      if (/^jobs:\s*$/.test(line)) inJobs = true;
      else if (/^\S/.test(line)) inJobs = false;
      if (/^(on|permissions|concurrency|env):/.test(line)) out.push([i + 1, 'workflow ' + line.split(':')[0], '']);
      else if (inJobs && /^ {2}[\w-]+:\s*$/.test(line)) out.push([i + 1, 'job', line.trim().slice(0, -1)]);
      else if (/^\s*-\s+name:\s*(.+)$/.test(line)) out.push([i + 1, 'step', line.replace(/^\s*-\s+name:\s*/, '').slice(0, 80)]);
    });
  } else if (/(^|\/)package\.json$/.test(path)) {
    let inScripts = false;
    lines.forEach((line, i) => {
      if (/^\s*"scripts"\s*:\s*\{/.test(line)) { inScripts = true; return; }
      if (inScripts && /^\s*\}/.test(line)) inScripts = false;
      const m = inScripts && line.match(/^\s*"([^"]+)"\s*:/);
      if (m) out.push([i + 1, 'npm script', m[1]]);
    });
  }
  return out;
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

// ---------------------------------------------------------------------------
const lsFiles = execFileSync('git', ['ls-files', '-s', '-z'], { cwd: ROOT, maxBuffer: 1 << 28 }).toString();
const entries = lsFiles.split('\0').filter(Boolean).map((l) => {
  const [meta, path] = l.split('\t');
  const [mode, blob] = meta.split(' ');
  return { mode, blob, path };
}).filter((e) => !e.path.startsWith(SELF_DIR));

// The ledger describes a commit, so the tree must be clean: an uncommitted
// edit would be audited under a hash no commit has.
const drift = entries.filter((e) => diskBlob(join(ROOT, e.path)) !== e.blob).map((e) => e.path);
if (drift.length) {
  console.error(`DIRTY TREE: ${drift.length} tracked file(s) differ from the index. Commit or discard, then rerun.`);
  for (const p of drift.slice(0, 20)) console.error('  ' + p);
  process.exit(1);
}

const unassigned = [];
const rows = [];
for (const e of entries) {
  const abs = join(ROOT, e.path);
  if (e.mode === '120000' || lstatSync(abs).isSymbolicLink()) {
    rows.push({ ...e, family: 'LNK', kind: 'link', lines: 0, bytes: 0, text: null });
    continue;
  }
  const buf = readFileSync(abs);
  const binary = buf.subarray(0, 8000).includes(0);
  if (binary) {
    rows.push({ ...e, family: 'BIN', kind: 'binary', lines: 0, bytes: buf.length, text: null });
    continue;
  }
  const text = buf.toString('utf8');
  const lines = text.length === 0 ? 0 : text.split('\n').length - (text.endsWith('\n') ? 1 : 0);
  const family = familyOf(e.path);
  if (!family) { unassigned.push(e.path); continue; }
  let kind = 'text';
  if (/\/generated\/|^docs\/reference\//.test(e.path)) kind = 'generated';
  else if (family === 'DEP') kind = 'lockfile';
  else if (family === 'VND') kind = 'vendored';
  else if (family === 'SKL') kind = 'skill';
  else if (text.split('\n').some((l) => l.length > 400) && /\.(m?[jt]sx?)$/.test(e.path)) kind = 'compressed';
  if (lines === 0) kind = 'empty';
  rows.push({ ...e, family, kind, lines, bytes: buf.length, text });
}
if (unassigned.length) {
  console.error(`UNASSIGNED: ${unassigned.length} file(s) match no family rule. Add a rule, then rerun.`);
  for (const p of unassigned) console.error('  ' + p);
  process.exit(1);
}

// Pack each family into packages, in path order (migrations sort by name = apply order).
const order = FAMILIES.map(([f]) => f);
rows.sort((a, b) => order.indexOf(a.family) - order.indexOf(b.family) || (a.path < b.path ? -1 : 1));
const packages = [];
for (const fam of order) {
  const famRows = rows.filter((r) => r.family === fam);
  let cur = null;
  const flush = () => { if (cur && cur.files.length) packages.push(cur); cur = null; };
  for (const r of famRows) {
    const cost = r.text === null ? 0 : r.bytes;
    if (cost > MAX_BYTES) { flush(); packages.push({ family: fam, files: [r], bytes: cost }); continue; }
    if (!cur || cur.bytes + cost > MAX_BYTES) { flush(); cur = { family: fam, files: [], bytes: 0 }; }
    cur.files.push(r); cur.bytes += cost;
  }
  flush();
}
const famCount = {};
for (const p of packages) {
  famCount[p.family] = (famCount[p.family] ?? 0) + 1;
  p.id = `${p.family}-${String(famCount[p.family]).padStart(2, '0')}`;
  for (const f of p.files) f.pkg = p.id;
}

/** Consecutive line-range slices of about SLICE_BYTES for a file read over several sessions. */
function slices(r) {
  // Only files that are read line by line are sliced. A lockfile is checked
  // mechanically and the vendored bundle by hash (PLAN.md §2.1).
  if (r.text === null || r.bytes <= SLICE_BYTES || r.kind === 'lockfile' || r.kind === 'vendored') return null;
  const out = [];
  const lines = r.text.split('\n');
  let start = 1, acc = 0;
  lines.forEach((l, i) => {
    acc += Buffer.byteLength(l) + 1;
    if (acc >= SLICE_BYTES && i + 1 < r.lines) { out.push(`${start}-${i + 1}`); start = i + 2; acc = 0; }
  });
  out.push(`${start}-${r.lines}`);
  return out;
}

const head = execFileSync('git', ['rev-parse', 'HEAD'], { cwd: ROOT }).toString().trim();
const totLines = rows.reduce((s, r) => s + r.lines, 0);

writeFileSync(join(HERE, 'ledger.tsv'),
  'package\tfamily\tkind\tlines\tbytes\tblob\tpath\n' +
  rows.map((r) => [r.pkg, r.family, r.kind, r.lines, r.bytes, r.blob, r.path].join('\t')).join('\n') + '\n');

const unitRows = [];
for (const r of rows) if (r.text !== null && !['DOC', 'DRF', 'DLG', 'DMG', 'DOW'].includes(r.family) && r.kind !== 'generated' && r.kind !== 'lockfile' && r.kind !== 'vendored') {
  for (const [line, kind, name] of unitsOf(r.path, r.text)) unitRows.push([r.pkg, r.path, line, kind, name]);
}
writeFileSync(join(HERE, 'units.tsv'),
  'package\tpath\tline\tkind\tname\n' + unitRows.map((u) => u.join('\t')).join('\n') + '\n');

const md = [];
md.push('# Work packages', '');
md.push(`Generated by \`build-ledger.mjs\` from commit \`${head}\`. Do not edit by hand.`, '');
md.push(`${packages.length} packages, ${rows.length} files, ${totLines} lines of text, ${unitRows.length} code units. ` +
  `Packages are capped at ${MAX_BYTES.toLocaleString('en')} bytes of text; a larger file is a package on its own, read in the slices listed under it. ` +
  `The plan's own directory (\`${SELF_DIR}\`) is not in the ledger.`, '');
md.push('| Package | Scope | Files | Lines | Bytes | Units | Sessions |', '| --- | --- | ---: | ---: | ---: | ---: | ---: |');
for (const p of packages) {
  const lines = p.files.reduce((s, f) => s + f.lines, 0);
  const bytes = p.files.reduce((s, f) => s + f.bytes, 0);
  const units = unitRows.filter((u) => u[0] === p.id).length;
  const sessions = p.files.length === 1 && slices(p.files[0]) ? slices(p.files[0]).length : 1;
  md.push(`| ${p.id} | ${SCOPE[p.family]} | ${p.files.length} | ${lines} | ${bytes} | ${units} | ${sessions} |`);
}
for (const p of packages) {
  md.push('', `## ${p.id}: ${SCOPE[p.family]}`, '');
  for (const f of p.files) {
    const what = f.kind === 'link' ? 'link' : f.kind === 'binary' ? 'binary' : `${f.lines} lines${f.kind !== 'text' ? ', ' + f.kind : ''}`;
    md.push(`- \`${f.path}\` (${what})`);
    const s = slices(f);
    if (s) md.push(`  - read in ${s.length} slices: ${s.join(', ')}`);
  }
}
writeFileSync(join(HERE, 'PACKAGES.md'), md.join('\n') + '\n');

console.log(`ledger: ${rows.length} files, ${packages.length} packages, ${unitRows.length} units, commit ${head}`);
