#!/usr/bin/env node
/**
 * Third-party code that runs in Production is pinned and hashed.
 *
 * WHY THIS EXISTS (2026-12-09, audit item 20: F-X13-001, F-X13-003).
 *
 * The web and mobile trees are held by lockfiles and an audit gate. Two other
 * paths were held by nothing:
 *
 *   - THE EDGE FUNCTIONS. Twenty-one of them imported
 *     `npm:@supabase/supabase-js@2`, a major range with no lock, next to the
 *     service-role key, so whatever 2.x was current when a function was bundled
 *     is what ran. Two imported `denomailer` by URL with no content hash, next
 *     to the SMTP password. CI ran `deno check --no-lock`, so it proved nothing
 *     about the code a deploy would bundle.
 *   - `public/vendor/`, a 133 KB minified script with embedded WebAssembly,
 *     served from the console's own origin, with no recorded hash.
 *
 * Rules:
 *   1. Every `npm:` and `jsr:` import in `supabase/functions` names an exact
 *      version, `x.y.z`. Deno's `*_test.ts` files are included (CI runs them
 *      with the lock). Vitest's `*.test.ts` files are not: they run under Node,
 *      are never deployed, and quote import lines inside strings and regexes.
 *   2. Every `https:` import names an exact version in its path (`@x.y.z`).
 *   3. Every one of those specifiers is in `supabase/functions/deno.lock`,
 *      which records an integrity hash for it and for everything it pulls in.
 *      CI runs `deno check` and `deno test` with that lock and `--frozen`, so a
 *      changed package, a changed URL body or a new import that is not in the
 *      lock fails there. Regenerate the lock deliberately (see
 *      docs/DEPENDENCY_ADVISORIES.md §9), in the same change as the bump.
 *   4. Every file in `public/vendor/` is listed in VENDORED below, and its
 *      sha256 equals the recorded one. The record names where the bytes came
 *      from, so the check can be repeated against upstream.
 *
 * WHAT THE LOCK DOES NOT DO. It holds CI. Whether the Supabase bundler reads it
 * when a function is deployed is not known from this repository, so the exact
 * specifier in the source is what pins the deployed top-level package. Inside
 * `supabase-js` 2.120.0 every dependency is exact except `iceberg-js`
 * (`^0.8.1`, under `storage-js`, which no function calls).
 *
 * Node builtins only, so the Change-control guard job installs nothing.
 */
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { dirname, join, relative } from 'node:path';
import { fileURLToPath } from 'node:url';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const FUNCTIONS = join(ROOT, 'supabase', 'functions');
const LOCK = join(FUNCTIONS, 'deno.lock');
const VENDOR = join(ROOT, 'public', 'vendor');

/**
 * Vendored third-party files. Compared byte for byte with the upstream file on
 * 2026-12-09: the npm tarball `@mapbox/mapbox-gl-rtl-text@0.4.0` (integrity
 * sha512-WNSgEFxX…), member `package/dist/mapbox-gl-rtl-text.js`.
 */
export const VENDORED = {
  'public/vendor/mapbox-gl-rtl-text-v0.4.0.js': {
    sha256: 'ca7b9d54a01e7280c3d6babd6f68e46a49af4d853ec7d4d2d74de4bd762694ff',
    source: 'npm @mapbox/mapbox-gl-rtl-text@0.4.0, package/dist/mapbox-gl-rtl-text.js',
  },
};

const EXACT = /^\d+\.\d+\.\d+$/;

/** Every module specifier in a TypeScript source: static, re-export, side-effect and dynamic. */
export function specifiers(text) {
  const out = [];
  const patterns = [
    /\b(?:import|export)\b[^'"`;]*?\bfrom\s*['"]([^'"]+)['"]/g,
    /\bimport\s*['"]([^'"]+)['"]/g,
    /\bimport\s*\(\s*['"]([^'"]+)['"]\s*\)/g,
  ];
  // Comments may quote a specifier (`rest.ts` does); they are not imports.
  const code = text.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"])\/\/.*$/gm, '$1');
  for (const re of patterns) for (const m of code.matchAll(re)) out.push(m[1]);
  return out;
}

/** `npm:@scope/name@1.2.3/sub` -> { name: '@scope/name', version: '1.2.3' }. */
export function parseRegistry(spec) {
  const body = spec.replace(/^(npm|jsr):/, '');
  const m = body.match(/^(@[^/]+\/[^@/]+|[^@/]+)(?:@([^/]+))?/);
  return m ? { name: m[1], version: m[2] ?? '' } : null;
}

/** The violations for one file's specifiers, given the lock's contents. */
export function importViolations(file, specs, lock) {
  const out = [];
  const locked = new Set(Object.keys(lock?.specifiers ?? {}));
  const remote = lock?.remote ?? {};
  for (const spec of specs) {
    if (spec.startsWith('.') || spec.startsWith('node:')) continue;
    if (spec.startsWith('npm:') || spec.startsWith('jsr:')) {
      const p = parseRegistry(spec);
      if (!p || !EXACT.test(p.version)) {
        out.push(`${file}: \`${spec}\` is not an exact version — pin x.y.z`);
        continue;
      }
      const key = spec.replace(/^((?:npm|jsr):(?:@[^/]+\/[^@/]+|[^@/]+)@[^/]+).*$/, '$1');
      if (!locked.has(key)) out.push(`${file}: \`${key}\` is not in supabase/functions/deno.lock`);
      continue;
    }
    if (spec.startsWith('https:')) {
      if (!/@\d+\.\d+\.\d+\//.test(spec)) {
        out.push(`${file}: \`${spec}\` names no exact version in its path`);
      } else if (!remote[spec]) {
        out.push(`${file}: \`${spec}\` has no hash in supabase/functions/deno.lock`);
      }
      continue;
    }
    out.push(`${file}: \`${spec}\` is a kind of import this check does not know — teach it deliberately`);
  }
  return out;
}

/** The violations for `public/vendor/`, given its files and their bytes. */
export function vendorViolations(files, read, record = VENDORED) {
  const out = [];
  for (const f of files) {
    const want = record[f];
    if (!want) {
      out.push(`${f}: not listed in VENDORED (scripts/check-code-pins.mjs) — record its source and sha256`);
      continue;
    }
    const got = createHash('sha256').update(read(f)).digest('hex');
    if (got !== want.sha256)
      out.push(`${f}: sha256 ${got} is not the recorded ${want.sha256} (${want.source})`);
  }
  for (const f of Object.keys(record))
    if (!files.includes(f)) out.push(`${f}: listed in VENDORED but missing`);
  return out;
}

function walk(dir) {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

function main() {
  const lock = JSON.parse(readFileSync(LOCK, 'utf8'));
  const sources = walk(FUNCTIONS).filter((p) => p.endsWith('.ts') && !p.endsWith('.test.ts'));
  const violations = sources.flatMap((p) =>
    importViolations(relative(ROOT, p), specifiers(readFileSync(p, 'utf8')), lock),
  );
  const vendored = walk(VENDOR).map((p) => relative(ROOT, p));
  violations.push(...vendorViolations(vendored, (f) => readFileSync(join(ROOT, f))));
  if (violations.length) {
    for (const v of violations) console.error(`::error::${v}`);
    console.error(`\ncode pins: ${violations.length} problem(s)`);
    process.exit(1);
  }
  console.log(
    `code pins: ${sources.length} Edge Function source file(s), every npm/jsr/https import exact and in deno.lock; ` +
      `${vendored.length} vendored file(s) match their recorded sha256`,
  );
}

if (process.argv[1] && fileURLToPath(import.meta.url) === process.argv[1]) main();
