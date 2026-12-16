/**
 * REGRESSION LOCK for the mobile side of the Price migration.
 *
 * `formatSAR` derives its digits from the shared design-system money module
 * instead of a local `toFixed(2)`. Two decimals as before; thousands grouped
 * with a Latin comma since the owner decision of 2026-12-16 (F-X14-015), so a
 * report-sized number like 48200 shows as 48,200.00. Expectations are written
 * out so a change to the rule fails here.
 *
 * Framework-free on purpose — vitest.config.ts runs mobile tests under Node and
 * forbids React Native / Expo imports here.
 */
import { describe, expect, it } from 'vitest';

import { formatAmount, priceAccessibilityLabel } from '../design-system/generated/money';
import { formatSAR } from './format';

const REAL_WORLD: readonly (readonly [number, string])[] = [
  [0, '0.00'],
  [6, '6.00'],
  [24.5, '24.50'],
  [99.99, '99.99'],
  [999.99, '999.99'],
  [1000, '1,000.00'],
  [1234.5, '1,234.50'],
  [48200, '48,200.00'],
  [123456.78, '123,456.78'],
  [1234567.89, '1,234,567.89'],
];

describe('formatSAR after migration', () => {
  it.each(REAL_WORLD)('formats %d as %s', (value, shown) => {
    expect(formatSAR(value, 'en')).toBe(`${shown} SAR`);
    expect(formatSAR(value, 'ar')).toBe(`${shown} ر.س`);
  });

  it('groups thousands — 48200 shows as 48,200.00', () => {
    expect(formatSAR(48200, 'en')).toBe('48,200.00 SAR');
  });

  it('shares its digits with the Price component', () => {
    for (const [v] of REAL_WORLD) {
      expect(formatSAR(v, 'en')).toBe(`${formatAmount(v)} SAR`);
    }
  });

  it('defaults to English when no language is given', () => {
    expect(formatSAR(24.5)).toBe('24.50 SAR');
  });
});

describe('order-list accessibility label', () => {
  /**
   * OrdersScreen's card announces the total via priceAccessibilityLabel rather
   * than formatSAR: the visible total is the Price component, whose riyal SVG
   * has no text equivalent, so assistive tech should hear the currency spoken
   * rather than the code "SAR".
   */
  it('speaks the currency instead of the code', () => {
    expect(priceAccessibilityLabel(48200, 'en')).toBe('48200.00 Saudi Riyal');
    expect(priceAccessibilityLabel(48200, 'ar')).toBe('48200.00 ريال سعودي');
  });

  it('stays ungrouped although the visible total is grouped', () => {
    // A speech engine reads 48200.00 as one number; see money.ts.
    expect(priceAccessibilityLabel(48200, 'ar')).not.toContain('48,200');
  });
});
