/**
 * F-X14-013: the Arabic legal page is right to left, so its back link must
 * point right. `main.ts` runs against the DOM on import, so its copy is read
 * from source rather than imported.
 */
import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

const src = readFileSync(new URL('./main.ts', import.meta.url), 'utf8');

function backLabel(lang: 'en' | 'ar'): string {
  const block = src.slice(src.indexOf(`  ${lang}: {`));
  const m = block.match(/back: '([^']*)'/);
  if (!m) throw new Error(`no back label for ${lang}`);
  return m[1];
}

describe('legal page back link direction', () => {
  it('points right in Arabic, towards the start of a right-to-left line', () => {
    expect(backLabel('ar').startsWith('→')).toBe(true);
  });

  it('still points left in English', () => {
    expect(backLabel('en').startsWith('←')).toBe(true);
  });
});
