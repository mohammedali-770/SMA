#!/usr/bin/env node
/**
 * Checks that stand between "publish an app update" and every customer's phone.
 * Run by .github/workflows/eas-update.yml; docs/OTA_UPDATES.md explains the flow.
 *
 * An over-the-air update replaces the JavaScript and images inside installed
 * builds. Two mistakes would reach every customer at once, and nothing in
 * `eas update` stops either:
 *
 *   1. JavaScript that needs native code the installed build does not have
 *      (`native`). The runtime version is the app version, so it does not move
 *      when only a dependency or a plugin changes.
 *   2. A bundle exported without its public settings (`env`, `bundle`).
 *      `eas update` does not read `build.production.env` from eas.json, and a
 *      variable with "secret" visibility cannot be read outside EAS builds, so
 *      an app that cannot reach Supabase would publish without an error.
 *
 * Usage, from apps/mobile:
 *   node scripts/ota-preflight.mjs native <commit the store build was made from>
 *   node scripts/ota-preflight.mjs env <pulled .env file>
 *   node scripts/ota-preflight.mjs bundle <pulled .env file> <export directory>
 *
 * No value is ever printed, only names.
 */
import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

const MOBILE = join(dirname(fileURLToPath(import.meta.url)), '..');

/**
 * Anything here can change the installed binary, so a change since the store
 * build means a store build, not an update. Whole files on purpose: refusing a
 * harmless edit costs a store build, letting a native one through can cost
 * every customer their app.
 */
export const NATIVE_INPUTS = [
  'apps/mobile/package.json',
  'apps/mobile/package-lock.json',
  'apps/mobile/app.json',
  'apps/mobile/app.config.js',
  'apps/mobile/plugins',
  'apps/mobile/locales',
  'apps/mobile/google-services.json',
  'apps/mobile/assets/icon.png',
  'apps/mobile/assets/adaptive-icon.png',
  'apps/mobile/assets/splash-mark.png',
  'apps/mobile/assets/splash-mark-dark.png',
  // The native projects are generated today. If either is ever committed, it counts.
  'apps/mobile/ios',
  'apps/mobile/android',
];

/** Without one of these the update would publish an app that is broken or blind. */
export const REQUIRED_ENV = [
  'EXPO_PUBLIC_SUPABASE_URL',
  'EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY',
  'EXPO_PUBLIC_SENTRY_ENV',
  'EXPO_PUBLIC_SENTRY_DSN',
  'EXPO_PUBLIC_MAP_PROVIDER',
];

const REQUIRED_BY_MAP_PROVIDER = {
  google: ['EXPO_PUBLIC_GOOGLE_MAPS_BROWSER_KEY', 'EXPO_PUBLIC_MAP_WEBVIEW_BASE_URL'],
  mapbox: ['EXPO_PUBLIC_MAPBOX_PUBLIC_TOKEN'],
};

/** Values long and distinctive enough to look for in the exported bundle. */
const IN_BUNDLE = [
  'EXPO_PUBLIC_SUPABASE_URL',
  'EXPO_PUBLIC_SUPABASE_PUBLISHABLE_KEY',
  'EXPO_PUBLIC_SENTRY_DSN',
  'EXPO_PUBLIC_GOOGLE_MAPS_BROWSER_KEY',
  'EXPO_PUBLIC_MAPBOX_PUBLIC_TOKEN',
];

/** `eas env:pull` output: NAME=value, and `# NAME=***** (secret)` for what it may not read. */
export function parsePulledEnv(text) {
  const values = {};
  const unreadable = [];
  for (const line of text.split(/\r?\n/)) {
    const secret = line.match(/^#\s*([A-Za-z_][A-Za-z0-9_]*)=\*+ \(secret\)$/);
    if (secret) {
      unreadable.push(secret[1]);
      continue;
    }
    const pair = line.match(/^([A-Za-z_][A-Za-z0-9_]*)=(.*)$/);
    if (pair) values[pair[1]] = pair[2].trim().replace(/^(['"])(.*)\1$/, '$2');
  }
  return { values, unreadable };
}

/** The environment the store build used: EAS variables, with eas.json's `env` on top. */
export function buildEnv(pulledText, easJson) {
  const { values, unreadable } = parsePulledEnv(pulledText);
  const profile = easJson.build.production.env ?? {};
  return {
    values: { ...values, ...profile },
    unreadable: unreadable.filter((name) => name.startsWith('EXPO_PUBLIC_') && !(name in profile)),
  };
}

export function envProblems({ values, unreadable }) {
  const problems = unreadable.map(
    (name) => `${name} has "secret" visibility, so only a store build can read it`,
  );
  const provider = (values.EXPO_PUBLIC_MAP_PROVIDER ?? '').toLowerCase();
  for (const name of [...REQUIRED_ENV, ...(REQUIRED_BY_MAP_PROVIDER[provider] ?? [])]) {
    if (!values[name] && !unreadable.includes(name)) problems.push(`${name} is missing or empty`);
  }
  if (provider && !(provider in REQUIRED_BY_MAP_PROVIDER))
    problems.push('EXPO_PUBLIC_MAP_PROVIDER is not a provider the app knows');
  return problems;
}

/** `bundles` maps a platform to its exported bundle (a Buffer: Hermes keeps ASCII strings readable). */
export function bundleProblems(values, bundles) {
  const problems = [];
  for (const [platform, bundle] of Object.entries(bundles)) {
    if (!bundle) {
      problems.push(`${platform}: no exported bundle`);
      continue;
    }
    for (const name of IN_BUNDLE) {
      if (values[name] && !bundle.includes(values[name]))
        problems.push(`${platform}: the bundle does not hold ${name}`);
    }
  }
  return problems;
}

/** `appJson` is the store build's own app.json; `changed` the native inputs changed since. */
export function nativeProblems({ isAncestor, appJson, changed }) {
  if (!isAncestor) return ['the store commit is not part of this branch'];
  const problems = [];
  if (!appJson?.expo?.updates?.url || !appJson?.expo?.runtimeVersion) {
    problems.push('that store build was made before app updates were added, so it can never receive one');
  }
  return [...problems, ...changed.map((file) => `${file} changed since the store build`)];
}

function git(...args) {
  const result = spawnSync('git', args, { cwd: join(MOBILE, '..', '..'), encoding: 'utf8' });
  if (result.error) throw result.error;
  return result;
}

function findBundle(dir, platform) {
  const base = join(dir, '_expo', 'static', 'js', platform);
  try {
    const files = readdirSync(base).filter((name) => /\.(hbc|js)$/.test(name));
    return files.length === 1 ? readFileSync(join(base, files[0])) : null;
  } catch {
    return null;
  }
}

function main([command, ...args]) {
  const easJson = JSON.parse(readFileSync(join(MOBILE, 'eas.json'), 'utf8'));
  if (command === 'native') {
    const [commit] = args;
    if (!/^[0-9a-f]{40}$/.test(commit ?? ''))
      return ['give the full 40-character commit the store build was made from'];
    const appJson = git('show', `${commit}:apps/mobile/app.json`);
    if (appJson.status !== 0) return ['the store commit was not found in this checkout'];
    const diff = git('diff', '--name-only', commit, 'HEAD', '--', ...NATIVE_INPUTS);
    if (diff.status !== 0) return ['could not compare with the store commit'];
    return nativeProblems({
      isAncestor: git('merge-base', '--is-ancestor', commit, 'HEAD').status === 0,
      appJson: JSON.parse(appJson.stdout),
      changed: diff.stdout.split('\n').filter(Boolean),
    });
  }
  if (command === 'env') return envProblems(buildEnv(readFileSync(resolve(args[0]), 'utf8'), easJson));
  if (command === 'bundle') {
    const { values } = buildEnv(readFileSync(resolve(args[0]), 'utf8'), easJson);
    const dir = resolve(args[1]);
    return bundleProblems(values, { ios: findBundle(dir, 'ios'), android: findBundle(dir, 'android') });
  }
  return [`unknown check "${command ?? ''}"`];
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  const problems = main(process.argv.slice(2));
  for (const problem of problems) console.error(`::error::${problem}`);
  if (problems.length) process.exit(1);
  console.log(`ota-preflight ${process.argv[2]}: OK`);
}
