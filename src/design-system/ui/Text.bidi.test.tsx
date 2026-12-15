// @vitest-environment jsdom
/**
 * F-X14-007: a `numeric` Text isolates its content and takes its direction from
 * the content, so a phone's leading plus stays in front of its digits inside an
 * Arabic paragraph, while a number inside an Arabic phrase keeps the phrase
 * right to left.
 */
import { cleanup, render } from '@testing-library/react';
import React from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';

// The real context module pulls in the observability stack; the primitive only
// reads `adminLang` from the context object.
vi.mock('../../context/AppContext', () => ({
  AppContext: React.createContext(undefined),
}));

import { AppContext } from '../../context/AppContext';
import { Text } from './Text';

afterEach(cleanup);

function inArabic(ui: React.ReactNode) {
  return render(
    <div dir="rtl">
      <AppContext.Provider value={{ adminLang: 'ar' } as never}>{ui}</AppContext.Provider>
    </div>,
  );
}

describe('Text numeric isolates its content (F-X14-007)', () => {
  it('wraps a numeric run in a direction-from-content isolate', () => {
    const { container } = inArabic(<Text numeric>+966500000000</Text>);
    const isolate = container.querySelector('p > bdi');
    expect(isolate).not.toBeNull();
    expect(isolate?.getAttribute('dir')).toBe('auto');
    expect(isolate?.textContent).toBe('+966500000000');
  });

  it('does not force left-to-right, so a number inside an Arabic phrase keeps the phrase order', () => {
    // `.num` (direction: ltr) would reverse "3 عناصر"; `dir="auto"` reads the
    // first strong character, which here is Arabic.
    const { container } = inArabic(<Text numeric>3 عناصر غير متاحة</Text>);
    const isolate = container.querySelector('bdi');
    expect(isolate?.getAttribute('dir')).toBe('auto');
    expect(container.querySelector('p')?.className.split(' ')).not.toContain('num');
    expect(container.querySelector('p')?.hasAttribute('dir')).toBe(false);
  });

  it('leaves the element itself alone, so its alignment follows the page', () => {
    const { container } = inArabic(
      <Text numeric as="span" className="text-end">
        42
      </Text>,
    );
    const el = container.querySelector('span');
    expect(el?.hasAttribute('dir')).toBe(false);
    expect(el?.className).toContain('text-end');
    expect(el?.firstElementChild?.tagName).toBe('BDI');
  });

  it('adds nothing to a non-numeric Text', () => {
    const { container } = inArabic(<Text>الطلبات</Text>);
    expect(container.querySelector('bdi')).toBeNull();
  });
});
