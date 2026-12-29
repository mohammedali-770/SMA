import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import {
  buildEnv,
  bundleProblems,
  envProblems,
  NATIVE_INPUTS,
  nativeProblems,
  parsePulledEnv,
} from '../../scripts/ota-preflight.mjs';

/**
 * App updates without a store build (docs/OTA_UPDATES.md). An update reaches
 * every customer on the matching version, so this pins what keeps it safe: the
 * app only accepts updates for its own version, never waits for one at launch,
 * nothing publishes by itself, and the publish checks refuse what they should.
 */
const read = (path: string) => readFileSync(new URL(path, import.meta.url), 'utf8');
const { expo } = JSON.parse(read('../../app.json'));
const eas = JSON.parse(read('../../eas.json'));
const workflow = read('../../../../.github/workflows/eas-update.yml');

const PULLED = [
  '# Environment: production',
  '',
  'EXPO_PUBLIC_SENTRY_DSN=https://k@o1.ingest.de.sentry.io/7',
  'EXPO_PUBLIC_MAP_PROVIDER=google',
  'EXPO_PUBLIC_GOOGLE_MAPS_BROWSER_KEY=AIzaTEST',
  'EXPO_PUBLIC_MAP_WEBVIEW_BASE_URL=https://example.test/',
  '# SENTRY_AUTH_TOKEN=***** (secret)',
].join('\n');

describe('app update configuration', () => {
  it('updates come from this project, for this app version only', () => {
    expect(expo.updates.url).toBe(`https://u.expo.dev/${expo.extra.eas.projectId}`);
    expect(expo.runtimeVersion).toEqual({ policy: 'appVersion' });
  });

  it('launch never waits for an update, so a slow network cannot delay an order', () => {
    expect(expo.updates.fallbackToCacheTimeout).toBe(0);
    expect(expo.updates.checkAutomatically).toBe('ON_LOAD');
    expect(expo.updates.disableAntiBrickingMeasures).toBeUndefined();
  });

  it('store builds and test builds listen on different channels', () => {
    expect(eas.build.production.channel).toBe('production');
    expect(eas.build.preview.channel).toBe('preview');
  });

  it('only a person can start a publish', () => {
    const triggers = workflow.slice(workflow.indexOf('\non:'), workflow.indexOf('\npermissions:'));
    expect(triggers.match(/^ {2}\S+:/gm)).toEqual(['  workflow_dispatch:']);
    expect(workflow).toContain('github.ref_name != github.event.repository.default_branch');
  });

  it('uses the same eas-cli as the store build', () => {
    const version = (text: string) => text.match(/eas-version: (\S+)/)?.[1];
    expect(version(workflow)).toBeDefined();
    expect(version(workflow)).toBe(version(read('../../../../.github/workflows/eas-build.yml')));
  });
});

describe('native check', () => {
  const ok = { isAncestor: true, appJson: { expo }, changed: [] };

  it('passes when nothing native changed since a build that can receive updates', () => {
    expect(nativeProblems(ok)).toEqual([]);
  });

  it('refuses a native change, a build without the update client, and a foreign commit', () => {
    expect(nativeProblems({ ...ok, changed: ['apps/mobile/package.json'] })).toHaveLength(1);
    expect(nativeProblems({ ...ok, appJson: { expo: { version: '1.1.0' } } })).toHaveLength(1);
    expect(nativeProblems({ ...ok, isAncestor: false })).toHaveLength(1);
  });

  it('covers every local file app.json builds into the binary', () => {
    const local = [...new Set(JSON.stringify(expo).match(/\.\/[\w./-]+/g))]
      .filter((path) => path !== expo.web.favicon)
      .map((path) => `apps/mobile/${path.slice(2)}`);
    expect(local.length).toBeGreaterThan(5);
    const uncovered = local.filter(
      (path) => !NATIVE_INPUTS.some((input) => path === input || path.startsWith(`${input}/`)),
    );
    expect(uncovered).toEqual([]);
  });
});

describe('settings check', () => {
  it('reads what eas env:pull writes, and lets eas.json win as it does in a build', () => {
    expect(parsePulledEnv(PULLED).unreadable).toEqual(['SENTRY_AUTH_TOKEN']);
    const env = buildEnv(`${PULLED}\nEXPO_PUBLIC_SUPABASE_URL=https://other.test`, eas);
    expect(env.values.EXPO_PUBLIC_SUPABASE_URL).toBe(eas.build.production.env.EXPO_PUBLIC_SUPABASE_URL);
    expect(envProblems(env)).toEqual([]);
  });

  it('refuses a missing setting and one only a store build can read', () => {
    expect(envProblems(buildEnv(PULLED.replace(/^EXPO_PUBLIC_SENTRY_DSN.*$/m, ''), eas))).toHaveLength(1);
    const secretKey = PULLED.replace(
      'EXPO_PUBLIC_GOOGLE_MAPS_BROWSER_KEY=AIzaTEST',
      '# EXPO_PUBLIC_GOOGLE_MAPS_BROWSER_KEY=***** (secret)',
    );
    expect(envProblems(buildEnv(secretKey, eas))).toHaveLength(1);
  });

  it('refuses a bundle that lost its settings, without printing a value', () => {
    const { values } = buildEnv(PULLED, eas);
    const good = Buffer.from(Object.values(values).join('\0'));
    expect(bundleProblems(values, { ios: good, android: good })).toEqual([]);
    const bad = bundleProblems(values, { ios: good, android: Buffer.from('empty') });
    expect(bad).toHaveLength(4);
    expect(bad.join()).not.toContain('AIzaTEST');
    expect(bundleProblems(values, { ios: null })).toHaveLength(1);
  });
});
