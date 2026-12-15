import { describe, expect, it } from 'vitest';

import { foldArabicDigits, sanitizeCodeDigits } from './otpDigits';

describe('foldArabicDigits', () => {
  it('folds Arabic-Indic digits to ASCII', () => {
    expect(foldArabicDigits('٠١٢٣٤٥٦٧٨٩')).toBe('0123456789');
  });

  it('folds Extended Arabic-Indic digits to ASCII', () => {
    expect(foldArabicDigits('۰۱۲۳۴۵۶۷۸۹')).toBe('0123456789');
  });

  it('leaves everything else alone', () => {
    expect(foldArabicDigits('12 ab-٣')).toBe('12 ab-3');
  });
});

describe('sanitizeCodeDigits (F-X14-010)', () => {
  it('keeps an Arabic-Indic code instead of dropping it', () => {
    expect(sanitizeCodeDigits('١٢٣٤٥٦', 6)).toBe('123456');
  });

  it('keeps an Extended Arabic-Indic code', () => {
    expect(sanitizeCodeDigits('۱۲۳۴۵۶', 6)).toBe('123456');
  });

  it('accepts a mixed paste with spaces and caps the length', () => {
    expect(sanitizeCodeDigits(' 12٣ ۴56 7', 6)).toBe('123456');
  });

  it('still drops letters and other numerals it does not know', () => {
    expect(sanitizeCodeDigits('abc१२', 6)).toBe('');
  });
});
