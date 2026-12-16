// @vitest-environment jsdom
import { cleanup, render } from '@testing-library/react';
import React from 'react';
import { afterEach, describe, expect, it } from 'vitest';

import { Price } from './Price';
import { formatSAR } from '../utils/calculations';

afterEach(cleanup);

/**
 * REGRESSION LOCK for the Price migration.
 *
 * Report tables, the loyalty ledger and the database inspector previously
 * rendered `amount.toFixed(2)` directly. Routing them through <Price> kept
 * every digit; the one deliberate change since is thousands grouping, the
 * separately-reviewed decision issue #119 item 3 deferred and the owner took
 * on 2026-12-16 (audit F-X14-015): 48200 displays as "48,200.00", with a
 * Latin comma in both languages. Each expected string below is written out,
 * so a change to the grouping rule fails here rather than passing silently.
 */

/** Values that actually occur in admin reports and receipts, and how they display. */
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

describe('Price migration — two decimals, grouped thousands', () => {
  it.each(REAL_WORLD)('renders %d as %s', (value, shown) => {
    const { container } = render(<Price amount={value} />);
    expect(container.textContent).toContain(shown);
  });

  it('groups thousands — 48200 shows as 48,200.00', () => {
    const { container } = render(<Price amount={48200} />);
    expect(container.textContent).toContain('48,200.00');
    expect(container.textContent).not.toContain('48200.00');
  });

  it('keeps the exact minus glyph the migrated call site used', () => {
    // Report tables rendered `-{x.toFixed(2)}` with an ASCII hyphen; receipts
    // use U+2212. Migration must preserve each site's own glyph, not unify it.
    const hyphen = render(<Price amount={10} prefix="-" />).container.textContent;
    expect(hyphen).toContain('-');
    cleanup();
    const minus = render(<Price amount={10} prefix="−" />).container.textContent;
    expect(minus).toContain('−');
  });

  it('renders the SAMA symbol, never a text currency code', () => {
    const { container } = render(<Price amount={48200} />);
    expect(container.querySelector('svg')).toBeTruthy();
    expect(container.textContent).not.toMatch(/SAR|ر\.س/);
  });
});

describe('Arabic and English rendering', () => {
  it('shows identical digits in both languages', () => {
    const en = render(<Price amount={48200} lang="en" />).container.textContent;
    cleanup();
    const ar = render(<Price amount={48200} lang="ar" />).container.textContent;
    expect(en).toBe(ar);
  });

  it('announces the currency in the active language', () => {
    const { container } = render(<Price amount={48200} lang="ar" />);
    const el = container.querySelector('span[aria-label]') as HTMLElement;
    expect(el.getAttribute('aria-label')).toBe('48200.00 ريال سعودي');
  });

  it('keeps RTL/LTR isolation on every migrated price', () => {
    const { container } = render(<Price amount={48200} lang="ar" />);
    const el = container.querySelector('span') as HTMLElement;
    expect(el.getAttribute('dir')).toBe('ltr');
    expect(el.style.unicodeBidi).toBe('isolate');
  });
});

describe('formatSAR — the string-context fallback', () => {
  /**
   * Sentences and alert bodies cannot host a React element, so they keep a text
   * label. The NUMBER must still come from the shared money module so the two
   * paths can never disagree.
   */
  it('matches Price digit-for-digit', () => {
    for (const [v] of REAL_WORLD) {
      const { container } = render(<Price amount={v} />);
      const priceDigits = (container.textContent ?? '').trim();
      expect(formatSAR(v, 'en')).toBe(`${priceDigits} SAR`);
      cleanup();
    }
  });

  it('groups the same way', () => {
    expect(formatSAR(48200, 'en')).toBe('48,200.00 SAR');
    expect(formatSAR(48200, 'ar')).toBe('48,200.00 ر.س');
  });
});
