/**
 * Audit item 24, batch C: headings (F-X14-003), row chevrons (F-X14-009) and
 * two-line button labels (F-X14-012).
 *
 * The helpers are pure and exercised directly. The components need a native
 * runtime to render, so their wiring is pinned at source level, with comments
 * stripped so prose cannot satisfy a check.
 */
import { readdirSync, readFileSync } from 'node:fs';
import { join, relative, resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { decorativeA11y, headingA11y, rowChevronGlyph } from './a11yState';

const strip = (source: string) => source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|\s)\/\/[^\n]*/g, '$1');

const SRC = resolve(__dirname, '../..');

function sourceFiles(dir: string): string[] {
  return readdirSync(dir, { withFileTypes: true }).flatMap((entry) => {
    const path = join(dir, entry.name);
    if (entry.isDirectory()) return sourceFiles(path);
    if (!/\.tsx?$/.test(entry.name) || /\.test\.tsx?$/.test(entry.name)) return [];
    return [path];
  });
}

const FILES = sourceFiles(SRC).map((path) => ({
  rel: relative(SRC, path).split('\\').join('/'),
  code: strip(readFileSync(path, 'utf8')),
}));
const code = (rel: string) => {
  const file = FILES.find((f) => f.rel === rel);
  if (!file) throw new Error(`missing ${rel}`);
  return file.code;
};

describe('headingA11y (F-X14-003)', () => {
  it('is the header role natively and carries the level for the web export', () => {
    expect(headingA11y(1)).toEqual({ accessibilityRole: 'header', 'aria-level': 1 });
    expect(headingA11y(2)).toEqual({ accessibilityRole: 'header', 'aria-level': 2 });
  });

  it('the design-system Text applies it only when asked, never by variant', () => {
    const text = code('design-system/ui/Text.tsx');
    expect(text).toMatch(/heading\?: HeadingLevel;/);
    expect(text).toContain('{...(heading ? headingA11y(heading) : null)}');
    expect(text).not.toMatch(/variant === '(title|heading|display)'[^\n]*header/);
  });

  it('the screen header exposes its title as the level-1 heading, and only when there is one', () => {
    expect(code('components/Header.tsx')).toMatch(
      /<Text numberOfLines=\{1\} style=\{styles\.title\} \{\.\.\.\(title \? headingA11y\(1\) : null\)\}>/,
    );
  });

  it.each([
    ['features/orders/OrdersScreen.tsx', 1, 1],
    ['features/profile/ProfileScreen.tsx', 1, 1],
    ['features/profile/ProfileScreen.tsx', 2, 4],
    ['features/auth/SignInPrompt.tsx', 1, 1],
    ['features/auth/PhoneOtpLogin.tsx', 1, 1],
    ['features/product/ProductDetailScreen.tsx', 1, 1],
    ['features/checkout/view/Section.tsx', 2, 1],
    ['features/checkout/view/Dialog.tsx', 2, 1],
    ['features/orders/view/ReceiptBody.tsx', 2, 1],
    ['features/profile/AccountSettingsScreen.tsx', 2, 3],
    ['features/account/DeleteAccountScreen.tsx', 2, 5],
    ['features/legal/LegalListScreen.tsx', 2, 1],
    ['features/legal/LegalDocScreen.tsx', 2, 1],
    ['features/notifications/NotificationSettings.tsx', 2, 1],
    ['features/order/OrderTypeSelectScreen.tsx', 2, 4],
    ['features/menu/HomeMenuScreen.tsx', 2, 1],
    ['features/cart/SuggestionStrip.tsx', 2, 1],
  ])('%s marks level-%i headings (%i)', (rel, level, count) => {
    const found = code(rel).match(new RegExp(`<Text variant="[a-z]+"[^>]*\\bheading=\\{${level}\\}`, 'g'));
    expect(found?.length ?? 0).toBe(count);
  });
});

describe('row chevrons (F-X14-009)', () => {
  it('point toward the trailing edge in either language', () => {
    expect(rowChevronGlyph(false)).toBe('›');
    expect(rowChevronGlyph(true)).toBe('‹');
  });

  it('are hidden from VoiceOver, TalkBack and the web', () => {
    expect(decorativeA11y).toEqual({
      accessibilityElementsHidden: true,
      importantForAccessibility: 'no-hide-descendants',
      'aria-hidden': true,
    });
    const chevron = code('design-system/ui/RowChevron.tsx');
    expect(chevron).toContain('{...decorativeA11y}');
    expect(chevron).toContain('{rowChevronGlyph(isRTL)}');
  });

  it('Account Settings draws both of its rows with RowChevron', () => {
    const settings = code('features/profile/AccountSettingsScreen.tsx');
    expect(settings.match(/<RowChevron\b/g)?.length).toBe(2);
  });

  it('no screen prints a row chevron glyph of its own', () => {
    const ALLOWED = new Set(['design-system/ui/a11yState.ts', 'components/Header.tsx']);
    const offenders = FILES.filter(
      (f) => !ALLOWED.has(f.rel) && /['"][‹›]['"]|>\s*[‹›]\s*</.test(f.code),
    ).map((f) => f.rel);
    expect(offenders).toEqual([]);
  });
});

describe('Button labels may wrap to two lines (F-X14-012)', () => {
  const button = code('design-system/ui/Button.tsx');

  it('allows two lines instead of cutting to an ellipsis after one', () => {
    expect(button).toContain('numberOfLines={2}');
    expect(button).not.toContain('numberOfLines={1}');
  });

  it('centres the wrapped label and lets it shrink inside the row', () => {
    const label = button.slice(button.indexOf('label: {'));
    expect(label).toMatch(/textAlign: 'center'/);
    expect(label).toMatch(/flexShrink: 1/);
  });

  it('keeps the minimum heights', () => {
    expect(button).toContain('lg: { minHeight: 52 }');
    expect(button).toContain('md: { minHeight: hitTarget }');
  });
});
