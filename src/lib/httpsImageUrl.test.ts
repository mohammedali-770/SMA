import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';

import { isHttpsImageUrl } from './httpsImageUrl';

const chr = (cp: number) => String.fromCodePoint(cp);

// Copied from section 4 of 20261215120000_image_url_check_strict.sql (v_good,
// v_bad, v_cps). The SQL is the rule; these lists keep this mirror honest.
const GOOD = [
  'https://example.test/a.jpg',
  'https://abc.supabase.co/storage/v1/object/public/product-images/products/1-2.webp',
  'HTTPS://EXAMPLE.TEST/A.JPG',
  'https://example.test',
  'https://a',
  'https://example.test:443/a.png',
  'https://example.test:8443/a?x=1#y',
  'https://example.test?w=600&h=400',
  'https://cdn.example.test/a%20b.png',
  'https://images.unsplash.com/photo-1627662236973-4f8259149f71?auto=format&fit=crop&w=600&h=400&q=80',
  'https://example.test/' + chr(1605) + chr(1606) + chr(1610) + chr(1608) + '.png', // Arabic letters
  'https://example.test/' + 'a'.repeat(2027), // 2048
];

const BAD = [
  'http://example.test/a.jpg',
  'javascript:alert(1)',
  'data:image/png;base64,AAAA',
  '//example.test/a.jpg',
  'https://',
  'https:///a.jpg',
  'https://user@example.test/a.jpg',
  'https://example.test\\evil.test/a.jpg',
  'https://exa mple.test/a.jpg',
  'https://example.test/a b.jpg',
  ' https://example.test/a.jpg',
  'https://example.test/a.jpg ',
  '',
  'x',
  'https://example.test/' + 'a'.repeat(2028), // 2049
  // F-DELTA-04-002
  'https://:443/x.png',
  'https://./x',
  'https://.example.test/a.png',
  'https://example.test:/a.png',
  'https://example.test:abc/a.png',
  'https://example.test:123456/a.png',
  'https://[::1]/a.png',
];

// Every code point the pattern names, both ends of each range and one inside.
const CPS = [
  128, 133, 159, 160, 1564, 5760, 8192, 8202, 8203, 8205, 8206, 8207, 8232, 8233, 8234, 8238, 8239, 8287,
  8288, 8292, 8294, 8297, 12288, 65279,
];

describe('isHttpsImageUrl mirrors public.is_https_image_url', () => {
  it.each(GOOD)('accepts %s', (url) => {
    expect(isHttpsImageUrl(url)).toBe(true);
  });

  it.each(BAD)('refuses %s', (url) => {
    expect(isHttpsImageUrl(url)).toBe(false);
  });

  it('refuses null and undefined, as SQL refuses NULL', () => {
    expect(isHttpsImageUrl(null)).toBe(false);
    expect(isHttpsImageUrl(undefined)).toBe(false);
  });

  it.each(CPS)('refuses U+%s in the host, the path and the query', (cp) => {
    expect(isHttpsImageUrl('https://exa' + chr(cp) + 'mple.test/a.png')).toBe(false);
    expect(isHttpsImageUrl('https://example.test/a' + chr(cp) + 'b.png')).toBe(false);
    expect(isHttpsImageUrl('https://example.test/a.png?x=' + chr(cp))).toBe(false);
  });

  it('refuses control characters and tabs anywhere', () => {
    for (const cp of [0, 9, 10, 13, 31, 127]) {
      expect(isHttpsImageUrl('https://example.test/a' + chr(cp) + 'b.png')).toBe(false);
    }
  });

  it('counts characters, not UTF-16 units, like SQL length()', () => {
    // 2048 code points, 2049+ UTF-16 units: one astral character in the path.
    const astral = 'https://example.test/' + chr(0x1f600) + 'a'.repeat(2026);
    expect(Array.from(astral)).toHaveLength(2048);
    expect(astral.length).toBe(2049);
    expect(isHttpsImageUrl(astral)).toBe(true);
  });

  it('still describes the migration it mirrors', () => {
    // If the SQL rule is redefined again, this fails until the mirror (and the
    // lists above) are reviewed against the new file.
    const sql = readFileSync(
      resolve(__dirname, '../../supabase/migrations/20261215120000_image_url_check_strict.sql'),
      'utf8',
    );
    for (const url of ['https://:443/x.png', 'https://[::1]/a.png', 'https://example.test:8443/a?x=1#y']) {
      expect(sql).toContain(`'${url}'`);
    }
  });
});
