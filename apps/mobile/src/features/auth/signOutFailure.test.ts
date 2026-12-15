/**
 * F-DELTA-10-001: a failed sign-out says so on the web export too.
 *
 * react-native-web 0.21 implements `Alert.alert` as an empty function, so the
 * two callers show the same message inline there. The helpers are pure; the
 * screens are pinned at source level, with comments stripped.
 */
import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { signOutFailureCopy, signOutFailureSurface } from './signOutFailure';

const strip = (source: string) => source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/^\s*\/\/[^\n]*/gm, '');
const read = (rel: string) => strip(readFileSync(new URL(rel, import.meta.url), 'utf8'));

describe('signOutFailureSurface', () => {
  it('alerts natively, where Alert.alert shows a dialog', () => {
    expect(signOutFailureSurface('ios')).toBe('alert');
    expect(signOutFailureSurface('android')).toBe('alert');
  });

  it('is inline on the web, where Alert.alert does nothing', () => {
    expect(signOutFailureSurface('web')).toBe('inline');
  });
});

describe('signOutFailureCopy', () => {
  const en = (a: string) => a;
  const ar = (_a: string, b: string) => b;

  it('is the existing pair in both languages, unchanged', () => {
    expect(signOutFailureCopy(en)).toEqual({
      title: 'Could not sign out',
      body: 'Check your connection and try again.',
    });
    expect(signOutFailureCopy(ar)).toEqual({
      title: 'تعذّر تسجيل الخروج',
      body: 'تحقق من اتصالك وحاول مرة أخرى.',
    });
  });
});

describe.each([
  ['Profile', '../profile/ProfileScreen.tsx'],
  ['account deletion', '../account/DeleteAccountScreen.tsx'],
])('%s sign-out failure', (_name, rel) => {
  const src = read(rel);

  it('chooses the surface by platform and keeps the alert for native', () => {
    expect(src).toContain(
      "if (signOutFailureSurface(Platform.OS) === 'alert') Alert.alert(copy.title, copy.body);",
    );
    expect(src).toContain('else setSignOutFailed(true);');
  });

  it('no longer reports the failure only through Alert.alert', () => {
    expect(src).not.toMatch(/Alert\.alert\(\s*pick\('Could not sign out'/);
  });

  it('renders the inline notice from the same copy', () => {
    expect(src).toMatch(/<Notice\s+title=\{[^}]*\.title\}\s+action=\{[^}]*\.body\}/);
  });
});
