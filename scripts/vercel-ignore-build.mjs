/**
 * Vercel's Ignored Build Step (`ignoreCommand` in vercel.json).
 *
 * Exit 0 skips the build, exit 1 builds. Vercel's free plan allows 100
 * deployments a day, and most merges here change only documents, the database or
 * Edge Functions, none of which are in the web build.
 *
 * Everything uncertain BUILDS: an unlisted path, a missing or unknown previous
 * deployment, a git error, a crash (Node exits 1). A needless build costs a few
 * minutes; a wrongly skipped one leaves production on old code.
 *
 * The comparison starts at the last SUCCESSFUL deployment, not at HEAD^, so a
 * web change whose build failed or was cancelled is still built by the next
 * push. Runs before `npm ci`: Node built-ins only. docs/DEPLOY.md §9.
 */
import { execFileSync } from 'node:child_process';
import { resolve } from 'node:path';
import { fileURLToPath } from 'node:url';

/** Paths that are not inputs of `npm run build`. Anything else builds. */
export const NOT_IN_THE_WEB_BUILD = [
  /^docs\//,
  /^supabase\//,
  /^e2e\//,
  /(^|\/)\.env\.example$/,
  /^\.(github|claude|agents|vscode)\//,
  /^assets\/store\//,
  /^[^/]+\.md$/,
  /^apps\/mobile\/(README\.md|eas\.json|google-services\.json|eslint\.config\.js)$/,
  /^(src|apps\/mobile\/(src|plugins))\/.*\.test\.tsx?$/,
  /^(skills-lock\.json|vitest\.config\.ts|\.git-blame-ignore-revs|\.prettierignore|\.prettierrc\.json)$/,
];

/** A line in a commit message that asks for a build whatever the files are. */
export const FORCE_LINE = /^Vercel-Build: force\s*$/m;

export const isInWebBuild = (path) => !NOT_IN_THE_WEB_BUILD.some((pattern) => pattern.test(path));

/** @returns {{ build: boolean, reason: string }} */
export function decide({ previousSha, headSha, changedFiles, messages }) {
  if (!previousSha) return { build: true, reason: 'no previous successful deployment is known' };
  // The same commit again is a deliberate redeploy, e.g. after an env change.
  if (previousSha === headSha) return { build: true, reason: 'redeploy of the deployed commit' };
  if (FORCE_LINE.test(messages)) return { build: true, reason: 'a commit message asks for a build' };
  const hit = changedFiles.find(isInWebBuild);
  if (hit) return { build: true, reason: `${hit} can change the web build` };
  return { build: false, reason: `none of ${changedFiles.length} changed file(s) is in the web build` };
}

function main() {
  const git = (...args) => execFileSync('git', args, { encoding: 'utf8', maxBuffer: 64 * 1024 * 1024 });
  const previousSha = process.env.VERCEL_GIT_PREVIOUS_SHA ?? '';
  let result;
  try {
    const range = `${previousSha}..HEAD`;
    result = decide({
      previousSha,
      headSha: git('rev-parse', 'HEAD').trim(),
      // Vercel clones 10 commits deep. An older previous commit makes git fail
      // here, which builds. --no-renames lists both sides of a move.
      changedFiles: previousSha
        ? git('diff', '--name-only', '--no-renames', '-z', previousSha, 'HEAD').split('\0').filter(Boolean)
        : [],
      messages: previousSha ? git('log', '--format=%B', range) : '',
    });
  } catch (error) {
    result = { build: true, reason: `could not compare commits (${error.message.split('\n')[0]})` };
  }
  console.log(`[vercel-ignore-build] ${result.build ? 'BUILD' : 'SKIP'}: ${result.reason}`);
  process.exit(result.build ? 1 : 0);
}

if (process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) main();
