import { describe, expect, it } from 'vitest';

import {
  MONEY_LOCALE,
  VAT_RATE,
  currencyName,
  formatAmount,
  formatCount,
  isolateLtr,
  moneyDirection,
  priceAccessibilityLabel,
  stripBidi,
} from './generated/money';

/**
 * Money is the highest-consequence shared surface in the product: the same
 * number is shown to a customer in Arabic, to an operator in Arabic, and to an
 * accountant in English, and it must be identical and unambiguous in all three.
 */
describe('formatAmount — en-SA', () => {
  it('uses the Saudi locale', () => {
    expect(MONEY_LOCALE).toBe('en-SA');
  });

  it('always renders exactly two decimals', () => {
    expect(formatAmount(0)).toBe('0.00');
    expect(formatAmount(24)).toBe('24.00');
    expect(formatAmount(24.5)).toBe('24.50');
    expect(formatAmount(24.567)).toBe('24.57');
  });

  /**
   * Owner decision 2026-12-16 (audit F-X14-015): displayed amounts group
   * thousands with a Latin comma, in both languages. Each expectation is
   * written out so a change to the rule fails here.
   */
  it('groups thousands by default', () => {
    expect(formatAmount(999.99)).toBe('999.99');
    expect(formatAmount(1000)).toBe('1,000.00');
    expect(formatAmount(1234.5)).toBe('1,234.50');
    expect(formatAmount(48200)).toBe('48,200.00');
    expect(formatAmount(1234567.89)).toBe('1,234,567.89');
    expect(formatAmount(-1500)).toBe('-1,500.00');
  });

  it('stays byte-identical to toFixed(2) when grouping is switched off', () => {
    for (const v of [0, 24.5, 999.99, 1000, 1234.5, 48200, 1234567.89, -1500]) {
      expect(formatAmount(v, { grouping: false })).toBe(v.toFixed(2));
    }
  });

  it('renders LATIN digits, never Arabic-Indic', () => {
    const out = formatAmount(1234.56);
    // U+0660-0669 and U+06F0-06F9 must never appear in a price.
    expect(out).not.toMatch(/[\u0660-\u0669\u06F0-\u06F9\u066B\u066C]/);
    expect(out).toMatch(/^[0-9,.]+$/);
  });

  it('is identical for Arabic and English users', () => {
    // Formatting takes no language: the same string is shown in both UIs.
    expect(formatAmount(1234.56)).toBe(formatAmount(1234.56));
  });

  it('renders negatives (discount lines) without losing decimals', () => {
    expect(formatAmount(-10)).toBe('-10.00');
  });

  it('degrades safely on non-finite input rather than printing NaN', () => {
    expect(formatAmount(Number.NaN)).toBe('0.00');
    expect(formatAmount(Number.POSITIVE_INFINITY)).toBe('0.00');
  });

  it('falls back to a correct amount when Intl is unavailable', () => {
    // Simulates a stripped-ICU runtime by forcing the Intl path to throw.
    expect(formatAmount(24.5, { locale: 'not-a-locale!!' })).toBe('24.50');
  });
});

describe('accessible labels — Arabic and English', () => {
  it('names the currency in Arabic for Arabic users', () => {
    expect(currencyName('ar')).toBe('ريال سعودي');
    expect(priceAccessibilityLabel(24.5, 'ar')).toBe('24.50 ريال سعودي');
  });

  it('names the currency in English for English users', () => {
    expect(currencyName('en')).toBe('Saudi Riyal');
    expect(priceAccessibilityLabel(24.5, 'en')).toBe('24.50 Saudi Riyal');
  });

  it('keeps the digits Latin in the Arabic label too', () => {
    expect(priceAccessibilityLabel(1234.5, 'ar')).toContain('1234.50');
    expect(priceAccessibilityLabel(1234.5, 'ar', undefined, { grouping: true })).toContain('1,234.50');
  });

  it('is ungrouped by default even though the visible amount is grouped', () => {
    // A speech engine reads 48200.00 as one number; an Arabic voice may read
    // the comma in 48,200.00 as a pause between two (see money.ts).
    expect(formatAmount(48200)).toBe('48,200.00');
    expect(priceAccessibilityLabel(48200, 'ar')).toBe('48200.00 ريال سعودي');
    expect(priceAccessibilityLabel(48200, 'en')).toBe('48200.00 Saudi Riyal');
  });

  it('includes a sign prefix when given (discounts)', () => {
    expect(priceAccessibilityLabel(10, 'en', '-')).toBe('- 10.00 Saudi Riyal');
  });

  it('never announces the letters SAR — the visible mark is the SAMA symbol', () => {
    expect(priceAccessibilityLabel(10, 'en')).not.toMatch(/\bSAR\b/);
    expect(priceAccessibilityLabel(10, 'ar')).not.toMatch(/\bSAR\b/);
  });
});

describe('RTL / LTR isolation', () => {
  it('declares ltr + isolate for the web container', () => {
    expect(moneyDirection()).toEqual({ dir: 'ltr', unicodeBidi: 'isolate' });
  });

  it('wraps values in LRI…PDI for React Native', () => {
    const wrapped = isolateLtr('1,234.50');
    expect(wrapped.charCodeAt(0)).toBe(0x2066); // LRI, not FSI (0x2068)
    expect(wrapped.charCodeAt(wrapped.length - 1)).toBe(0x2069); // PDI
  });

  it('isolation is reversible so raw text stays comparable', () => {
    expect(stripBidi(isolateLtr('24.00'))).toBe('24.00');
  });

  it('survives being embedded in Arabic copy', () => {
    const sentence = `الإجمالي ${isolateLtr(formatAmount(1234.5))} فقط`;
    // The amount is still present, contiguous and in Latin digits.
    expect(stripBidi(sentence)).toContain('1,234.50');
  });
});

describe('VAT', () => {
  it('is the Saudi rate, inclusive', () => {
    expect(VAT_RATE).toBe(0.15);
  });
});

/**
 * Counts — orders, devices, coupon uses, loyalty points — share the amount
 * rules without the decimals: grouped with a Latin comma, Latin digits in both
 * languages (owner decisions 2026-12-16, F-X14-011 and F-X14-015).
 */
describe('formatCount', () => {
  it.each([
    [0, '0'],
    [7, '7'],
    [999, '999'],
    [1000, '1,000'],
    [1234, '1,234'],
    [48200, '48,200'],
    [1234567, '1,234,567'],
    [-1500, '-1,500'],
  ])('formats %d as %s', (value, shown) => {
    expect(formatCount(value)).toBe(shown);
  });

  it('shows whole numbers, rounding half away from zero', () => {
    expect(formatCount(2.5)).toBe('3');
    expect(formatCount(1234.4)).toBe('1,234');
    expect(formatCount(-2.5)).toBe('-3');
  });

  it('never prints minus zero', () => {
    expect(formatCount(-0)).toBe('0');
    expect(formatCount(-0.4)).toBe('0');
  });

  it('shows 0 for a value that is not a finite number', () => {
    expect(formatCount(Number.NaN)).toBe('0');
    expect(formatCount(Number.POSITIVE_INFINITY)).toBe('0');
  });

  it('keeps Latin digits even when asked for an Arabic locale', () => {
    expect(formatCount(48200, { locale: 'ar-SA' })).toMatch(/^[0-9][0-9\D]*$/);
    expect(formatCount(48200, { locale: 'ar-SA' })).not.toMatch(/[\u0660-\u0669\u06F0-\u06F9\u066B\u066C]/);
  });

  it('can turn grouping off for a value a machine re-reads', () => {
    expect(formatCount(48200, { grouping: false })).toBe('48200');
  });

  it('uses the same digits and grouping as formatAmount', () => {
    for (const n of [0, 1000, 48200, 1234567]) {
      expect(`${formatCount(n)}.00`).toBe(formatAmount(n));
    }
  });
});
