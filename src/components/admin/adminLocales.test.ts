import { describe, expect, it } from 'vitest';

import { ADMIN_LOCALES } from './adminLocales';

describe('admin console copy (ADMIN_LOCALES)', () => {
  it('defines every key in both languages', () => {
    // A key added to English only renders `undefined` in the Arabic console:
    // the type of ADMIN_LOCALES.ar is inferred, not checked against English.
    const en = Object.keys(ADMIN_LOCALES.en).sort();
    const ar = Object.keys(ADMIN_LOCALES.ar).sort();
    expect(ar).toEqual(en);
  });

  it('has no blank copy, and Arabic for every Arabic value that is words', () => {
    const arabic = /[؀-ۿ]/;
    for (const lang of ['en', 'ar'] as const) {
      for (const [key, value] of Object.entries(ADMIN_LOCALES[lang])) {
        expect(value.trim(), `${lang}.${key} is blank`).not.toBe('');
      }
    }
    // Separators and the like are not words; everything else must be Arabic.
    const notWords = new Set(['integ_list_sep']);
    const untranslated = Object.entries(ADMIN_LOCALES.ar)
      .filter(([key, value]) => !notWords.has(key) && !arabic.test(value))
      .map(([key]) => key);
    expect(untranslated).toEqual([]);
  });

  it('keeps the {age} placeholder in both languages', () => {
    expect(ADMIN_LOCALES.en.integ_ago).toContain('{age}');
    expect(ADMIN_LOCALES.ar.integ_ago).toContain('{age}');
  });

  // F-WAD-07-017: the Order Integrity caption claimed alerts are never sent
  // "in v1", which turns false the moment external alert email is enabled.
  it('does not claim integrity alerts are never sent', () => {
    expect(ADMIN_LOCALES.en.integ_sub).not.toMatch(/v1|not dispatched/i);
    expect(ADMIN_LOCALES.ar.integ_sub).not.toContain('الإصدار الأول');
    expect(ADMIN_LOCALES.en.integ_sub).toContain('Alerts inbox');
    expect(ADMIN_LOCALES.ar.integ_sub).toContain('صندوق التنبيهات');
  });
});
