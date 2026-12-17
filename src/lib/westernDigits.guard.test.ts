/**
 * Western digits everywhere — the guard for the owner decision of 2026-12-16
 * (audit F-X14-011).
 *
 * Both apps show Latin digits 0-9 in both languages: prices, order numbers,
 * counts, distances, limits in copy. A static Arabic string written with
 * Arabic-Indic digits put two digit shapes on one screen, sometimes in one
 * sentence. This test fails when one of those code points appears in console,
 * app or Edge Function source, or in a JSON file beside it:
 *
 *   U+0660-0669  Arabic-Indic digits
 *   U+06F0-06F9  Extended Arabic-Indic digits (Persian / Urdu forms)
 *   U+066B       Arabic decimal separator
 *   U+066C       Arabic thousands separator
 *
 * The code points are written as escapes here, so this file does not trip
 * itself. Write them the same way in a test that asserts their absence.
 *
 * The allowlist is for code that must ACCEPT such digits from a person or a
 * device and fold them to ASCII (a code typed or pasted on an Arabic keyboard,
 * a phone number, free text), and for the tests that feed it that input. It is
 * not for copy. An entry that no longer contains one of the code points fails
 * too, so the list cannot go stale.
 */
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

const REPO = fileURLToPath(new URL('../../', import.meta.url));

const ROOTS = ['src', 'apps/mobile/src', 'supabase/functions'];
const EXTRA_FILES = ['apps/mobile/app.json'];
const SCANNED = /\.(ts|tsx|js|jsx|mjs|cjs|json)$/;
const SKIPPED_DIRS = new Set(['node_modules', 'dist', '.expo']);

const NON_WESTERN_DIGIT = /[\u0660-\u0669\u06F0-\u06F9\u066B\u066C]/;

/** Path (repository-relative, forward slashes) → why it may hold these code points. */
const ALLOWLIST: Readonly<Record<string, string>> = {
  'src/lib/otpDigits.ts': 'folds Arabic-Indic digits in a typed or pasted code to ASCII',
  'src/lib/otpDigits.test.ts': 'feeds Arabic-Indic input to the folding code',
  'src/lib/lazywaitMatch.ts': 'folds Arabic-Indic digits before matching POS names',
  'src/components/StaffMfaGate.test.tsx': 'types an Arabic-Indic TOTP code into the MFA field',
  'src/utils/calculations.test.ts': 'checks the menu CSV calories parser refuses Arabic-Indic input',
  'apps/mobile/src/features/otp/otpInput.ts': 'documents the digit folding of the code input',
  'apps/mobile/src/features/otp/otpInput.test.ts': 'feeds Arabic-Indic input to sanitizeOtpDigits',
  'apps/mobile/src/features/otp/otpAutofill.test.ts': 'feeds an Arabic-Indic autofill payload',
  'apps/mobile/src/lib/phone.test.ts': 'feeds Arabic-Indic phone numbers to the folding code',
  'apps/mobile/src/features/order/locationDescription.test.ts':
    'a customer may type a flat number in Arabic-Indic digits',
  'supabase/functions/_shared/whatsapp.test.ts': 'feeds Arabic-Indic phone numbers to the folding code',
  'supabase/functions/_shared/lazywait.test.ts': 'a customer-typed Arabic address passed through verbatim',
};

function walk(dir: string, out: string[]): string[] {
  for (const name of readdirSync(dir)) {
    if (SKIPPED_DIRS.has(name)) continue;
    const path = join(dir, name);
    if (statSync(path).isDirectory()) walk(path, out);
    else if (SCANNED.test(name)) out.push(path);
  }
  return out;
}

function scannedFiles(): string[] {
  const absolute = [
    ...ROOTS.flatMap((root) => walk(join(REPO, root), [])),
    ...EXTRA_FILES.map((f) => join(REPO, f)),
  ];
  return absolute.map((path) => relative(REPO, path).split(sep).join('/'));
}

function offendingLines(file: string): string[] {
  return readFileSync(join(REPO, file), 'utf8')
    .split('\n')
    .flatMap((line, i) => (NON_WESTERN_DIGIT.test(line) ? [`${file}:${i + 1}: ${line.trim()}`] : []));
}

describe('Western digits in source (F-X14-011)', () => {
  const files = scannedFiles();

  it('scans the console, the app and the Edge Functions', () => {
    expect(files.some((f) => f.startsWith('src/'))).toBe(true);
    expect(files.some((f) => f.startsWith('apps/mobile/src/'))).toBe(true);
    expect(files.some((f) => f.startsWith('supabase/functions/'))).toBe(true);
  });

  it('finds no Arabic-Indic digit or separator outside the allowlist', () => {
    const offenders = files.filter((f) => !(f in ALLOWLIST)).flatMap(offendingLines);
    expect(offenders).toEqual([]);
  });

  it('keeps every allowlist entry necessary', () => {
    const stale = Object.keys(ALLOWLIST).filter((f) => !files.includes(f) || offendingLines(f).length === 0);
    expect(stale).toEqual([]);
  });

  it('detects each code point it claims to', () => {
    for (const cp of [0x0660, 0x0669, 0x06f0, 0x06f9, 0x066b, 0x066c]) {
      expect(NON_WESTERN_DIGIT.test(String.fromCodePoint(cp))).toBe(true);
    }
    expect(NON_WESTERN_DIGIT.test('0123456789.,')).toBe(false);
    // U+066A (Arabic percent sign) is punctuation, not a digit, and is allowed.
    expect(NON_WESTERN_DIGIT.test('\u066A')).toBe(false);
  });
});

/**
 * One number formatter (2026-12-16, audit F-X14-011 and F-X14-015).
 *
 * Amounts go through `formatAmount` and counts through `formatCount`, both in
 * the design-system money module, so every number shows Latin digits and the
 * same thousands separator in the console and the app. `toLocaleString()` and
 * a hand-built `Intl.NumberFormat` take their digits and grouping from the
 * device or a locale picked at the call site, which is how two shapes of the
 * same number ended up on one screen. This fails when either appears in
 * console or app source outside that module. Dates and times
 * (`toLocaleDateString`, `toLocaleTimeString`) are not numbers and are not
 * matched. Comment lines are skipped, so a comment may name the old call.
 */
const NUMBER_FORMATTER_HOMES = new Set([
  'src/design-system/generated/money.ts',
  'apps/mobile/src/design-system/generated/money.ts',
]);
const AD_HOC_NUMBER_FORMAT = /\.toLocaleString\(|\bIntl\.NumberFormat\(/;
const COMMENT_LINE = /^\s*(\/\/|\*|\/\*)/;

function adHocFormatLines(file: string): string[] {
  return readFileSync(join(REPO, file), 'utf8')
    .split('\n')
    .flatMap((line, i) =>
      !COMMENT_LINE.test(line) && AD_HOC_NUMBER_FORMAT.test(line) ? [`${file}:${i + 1}: ${line.trim()}`] : [],
    );
}

describe('one number formatter in console and app source', () => {
  const files = scannedFiles().filter(
    (f) => (f.startsWith('src/') || f.startsWith('apps/mobile/src/')) && !/\.test\.[jt]sx?$/.test(f),
  );

  it('formats numbers only in the design-system money module', () => {
    const offenders = files.filter((f) => !NUMBER_FORMATTER_HOMES.has(f)).flatMap(adHocFormatLines);
    expect(offenders).toEqual([]);
  });

  it('still finds the formatter in its home, so the pattern is live', () => {
    for (const home of NUMBER_FORMATTER_HOMES) {
      expect(files).toContain(home);
      expect(adHocFormatLines(home).length).toBeGreaterThan(0);
    }
  });

  it('matches the calls it claims to and not date or time formatting', () => {
    expect(AD_HOC_NUMBER_FORMAT.test('n.toLocaleString()')).toBe(true);
    expect(AD_HOC_NUMBER_FORMAT.test("n.toLocaleString('en-US')")).toBe(true);
    expect(AD_HOC_NUMBER_FORMAT.test("new Intl.NumberFormat('ar-SA')")).toBe(true);
    expect(AD_HOC_NUMBER_FORMAT.test("d.toLocaleDateString('en-CA')")).toBe(false);
    expect(AD_HOC_NUMBER_FORMAT.test("d.toLocaleTimeString('en-GB')")).toBe(false);
  });
});
