// The two supply-chain gates in the Change-control guard job (audit item 20:
// F-X13-001, F-X13-002, F-X13-003). Each rule is shown catching the thing it
// exists for, and passing the forms the repository actually uses.
import { describe, expect, it } from 'vitest';
import {
  VENDORED,
  importViolations,
  parseRegistry,
  specifiers,
  vendorViolations,
} from '../../scripts/check-code-pins.mjs';
import { findViolations } from '../../scripts/check-workflow-pins.mjs';

const LOCK = {
  specifiers: { 'npm:@supabase/supabase-js@2.120.0': '2.120.0' },
  remote: { 'https://deno.land/x/denomailer@1.6.0/mod.ts': 'abc' },
};

describe('check-workflow-pins', () => {
  const count = (line: string) => findViolations('t.yml', line).length;

  it('catches a tag in a flow-mapping uses, which the start-of-line rule missed', () => {
    expect(count('      - { uses: actions/checkout@v6 }')).toBe(1);
    expect(count('      - { name: x, uses: actions/checkout@main, with: { a: 1 } }')).toBe(1);
    expect(count('      - { uses: actions/checkout@d23441a48e516b6c34aea4fa41551a30e30af803 }')).toBe(0);
  });

  it('still catches the forms it always caught', () => {
    expect(count('      - uses: actions/checkout@v6')).toBe(1);
    expect(count('      - run: npx vercel@latest deploy')).toBe(1);
    expect(count('          eas-version: latest')).toBe(1);
  });

  it('catches a :latest image tag and leaves the runner label alone', () => {
    expect(count('        image: postgis/postgis:latest')).toBe(1);
    expect(count('    container: node:latest')).toBe(1);
    expect(count('        image: postgis/postgis:16-3.4')).toBe(0);
    expect(count('    runs-on: ubuntu-latest')).toBe(0);
  });
});

describe('check-code-pins: Edge Function imports', () => {
  const v = (src: string) => importViolations('f.ts', specifiers(src), LOCK);

  it('accepts the pinned client, the locked denomailer URL, relative and node: imports', () => {
    expect(
      v(`import { createClient } from 'npm:@supabase/supabase-js@2.120.0';
         import type { SupabaseClient } from 'npm:@supabase/supabase-js@2.120.0';
         import { SMTPClient } from 'https://deno.land/x/denomailer@1.6.0/mod.ts';
         import { a } from './a.ts';
         import { Buffer } from 'node:buffer';`),
    ).toEqual([]);
  });

  it('refuses the floating major the audit found, and other ranges', () => {
    expect(v(`import { createClient } from 'npm:@supabase/supabase-js@2';`)).toHaveLength(1);
    expect(v(`import x from 'npm:@supabase/supabase-js@^2.120.0';`)).toHaveLength(1);
    expect(v(`import x from 'npm:@supabase/supabase-js';`)).toHaveLength(1);
    expect(v(`import x from 'jsr:@std/assert@1';`)).toHaveLength(1);
  });

  it('refuses an exact version the lock does not hold', () => {
    expect(v(`import x from 'npm:@supabase/supabase-js@2.119.2';`)).toEqual([
      'f.ts: `npm:@supabase/supabase-js@2.119.2` is not in supabase/functions/deno.lock',
    ]);
  });

  it('refuses a URL with no exact version, or with no hash in the lock', () => {
    expect(v(`import { SMTPClient } from 'https://deno.land/x/denomailer/mod.ts';`)).toHaveLength(1);
    expect(v(`import x from 'https://deno.land/x/denomailer@1.6.1/mod.ts';`)).toHaveLength(1);
  });

  it('sees re-exports, side-effect and dynamic imports, and refuses an unknown scheme', () => {
    expect(v(`export { a } from 'npm:left-pad@1';`)).toHaveLength(1);
    expect(v(`import 'npm:left-pad@1';`)).toHaveLength(1);
    expect(v(`const m = await import('npm:left-pad@1');`)).toHaveLength(1);
    expect(v(`import x from 'esm.sh/left-pad';`)).toHaveLength(1);
  });

  it('ignores a specifier quoted in a comment', () => {
    expect(v(`/** was \`npm:@supabase/supabase-js@2\` until 2026-12-09 */\n// from 'npm:x@1'`)).toEqual([]);
  });

  it('parses scoped and unscoped names with subpaths', () => {
    expect(parseRegistry('npm:@supabase/supabase-js@2.120.0/dist')).toEqual({
      name: '@supabase/supabase-js',
      version: '2.120.0',
    });
    expect(parseRegistry('npm:tslib@2.8.1')).toEqual({ name: 'tslib', version: '2.8.1' });
  });
});

describe('check-code-pins: vendored files', () => {
  const file = 'public/vendor/mapbox-gl-rtl-text-v0.4.0.js';

  it('records a source and a sha256 for every vendored file', () => {
    for (const [, rec] of Object.entries(VENDORED)) {
      expect(rec.sha256).toMatch(/^[0-9a-f]{64}$/);
      expect(rec.source).toMatch(/@\d+\.\d+\.\d+/);
    }
  });

  it('refuses changed bytes, an unlisted file and a missing one', () => {
    const changed = vendorViolations([file], () => Buffer.from('not the plugin'));
    expect(changed).toHaveLength(1);
    expect(changed[0]).toContain('is not the recorded');
    expect(vendorViolations([file, 'public/vendor/new.js'], () => Buffer.from('x'))).toHaveLength(2);
    expect(vendorViolations([], () => Buffer.from(''))).toEqual([`${file}: listed in VENDORED but missing`]);
  });
});
