/**
 * "There is a newer version" — the pure rules, tested in updatePolicy.test.ts.
 *
 * The newest version each store carries is published in `public/app-version.json`
 * on our own site, one entry per platform, because the two stores approve a
 * release at different times. It is raised only after that store shows the
 * release (docs/RELEASE_CHECKLIST.md), so nobody is sent to a store that still
 * has the old one.
 */

export const APP_VERSION_URL = 'https://app.spicymeal.com.sa/app-version.json';

export type StorePlatform = 'ios' | 'android';

export const STORE_URL: Readonly<Record<StorePlatform, string>> = {
  ios: 'https://apps.apple.com/app/id6836319823',
  android: 'https://play.google.com/store/apps/details?id=sa.com.spicymeal.app',
};

/** "Later" is quiet for a day, then the next launch asks again. */
export const POSTPONE_MS = 24 * 60 * 60 * 1000;

const VERSION_RE = /^\d{1,4}\.\d{1,4}\.\d{1,4}$/;

/** The version published for this platform, or null for anything malformed. */
export function publishedVersion(body: unknown, platform: string): string | null {
  if (!body || typeof body !== 'object') return null;
  if (platform !== 'ios' && platform !== 'android') return null;
  const value = (body as Record<string, unknown>)[platform];
  return typeof value === 'string' && VERSION_RE.test(value) ? value : null;
}

/** True only when both are well formed and `latest` is higher, part by part. */
export function isNewer(latest: string, current: string): boolean {
  if (!VERSION_RE.test(latest) || !VERSION_RE.test(current)) return false;
  const a = latest.split('.').map(Number);
  const b = current.split('.').map(Number);
  for (let i = 0; i < 3; i += 1) {
    if (a[i] !== b[i]) return a[i] > b[i];
  }
  return false;
}

export interface Postponed {
  version: string;
  at: number;
}

/**
 * Whether to offer the update. "Later" covers the version it was said about
 * only: a newer release asks at once. A postponement dated in the future (the
 * phone's clock was moved back) is ignored rather than trusted for ever.
 */
export function shouldOfferUpdate(input: {
  latest: string | null;
  current: string | null | undefined;
  postponed: Postponed | null;
  now: number;
}): boolean {
  const { latest, current, postponed, now } = input;
  if (!latest || !current || !isNewer(latest, current)) return false;
  if (!postponed || postponed.version !== latest) return true;
  const age = now - postponed.at;
  return age < 0 || age >= POSTPONE_MS;
}
