import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';

import { describe, expect, it } from 'vitest';

import { isNewer, POSTPONE_MS, publishedVersion, shouldOfferUpdate, STORE_URL } from './updatePolicy';

const ROOT = resolve(__dirname, '../../../../..');
const json = (path: string) => JSON.parse(readFileSync(resolve(ROOT, path), 'utf8'));

describe('isNewer', () => {
  it('compares numbers, not text', () => {
    expect(isNewer('1.10.0', '1.9.0')).toBe(true);
    expect(isNewer('1.9.0', '1.10.0')).toBe(false);
    expect(isNewer('2.0.0', '1.99.99')).toBe(true);
    expect(isNewer('1.0.1', '1.0.0')).toBe(true);
  });

  it('is false for the same version and for anything malformed', () => {
    expect(isNewer('1.0.0', '1.0.0')).toBe(false);
    expect(isNewer('1.1', '1.0.0')).toBe(false);
    expect(isNewer('v2.0.0', '1.0.0')).toBe(false);
    expect(isNewer('2.0.0', '')).toBe(false);
  });
});

describe('publishedVersion', () => {
  it('reads this platform only', () => {
    const body = { ios: '1.1.0', android: '1.0.0' };
    expect(publishedVersion(body, 'ios')).toBe('1.1.0');
    expect(publishedVersion(body, 'android')).toBe('1.0.0');
    expect(publishedVersion(body, 'web')).toBeNull();
  });

  it('refuses anything that is not a version', () => {
    for (const body of [null, 'x', {}, { ios: 2 }, { ios: '1.1' }, { ios: 'https://x' }]) {
      expect(publishedVersion(body, 'ios')).toBeNull();
    }
  });
});

describe('shouldOfferUpdate', () => {
  const now = 1_800_000_000_000;
  const base = { latest: '1.1.0', current: '1.0.0', postponed: null, now };

  it('offers a newer version, and nothing when up to date or unknown', () => {
    expect(shouldOfferUpdate(base)).toBe(true);
    expect(shouldOfferUpdate({ ...base, current: '1.1.0' })).toBe(false);
    expect(shouldOfferUpdate({ ...base, latest: null })).toBe(false);
    expect(shouldOfferUpdate({ ...base, current: undefined })).toBe(false);
  });

  it('"Later" is quiet for a day', () => {
    const at = (ago: number) =>
      shouldOfferUpdate({ ...base, postponed: { version: '1.1.0', at: now - ago } });
    expect(at(60_000)).toBe(false);
    expect(at(POSTPONE_MS - 1)).toBe(false);
    expect(at(POSTPONE_MS)).toBe(true);
  });

  it('but not for the release after it, nor after the clock moved back', () => {
    expect(shouldOfferUpdate({ ...base, latest: '1.2.0', postponed: { version: '1.1.0', at: now } })).toBe(
      true,
    );
    expect(shouldOfferUpdate({ ...base, postponed: { version: '1.1.0', at: now + 5_000 } })).toBe(true);
  });
});

describe('the published file and the store links', () => {
  it('app-version.json names a valid version per store, never above the app in this tree', () => {
    const body = json('public/app-version.json');
    const { version } = json('apps/mobile/app.json').expo;
    for (const platform of ['ios', 'android']) {
      const latest = publishedVersion(body, platform);
      expect(latest).not.toBeNull();
      expect(isNewer(latest!, version)).toBe(false);
    }
  });

  it('the links open this app', () => {
    const { expo } = json('apps/mobile/app.json');
    expect(STORE_URL.android).toContain(`id=${expo.android.package}`);
    const { ascAppId } = json('apps/mobile/eas.json').submit.production.ios;
    expect(STORE_URL.ios).toContain(`id${ascAppId}`);
  });
});
