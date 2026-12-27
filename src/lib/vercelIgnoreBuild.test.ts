import { spawnSync } from 'node:child_process';
import { readdirSync, readFileSync } from 'node:fs';
import { dirname, join, relative, resolve, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { decide, isInWebBuild } from '../../scripts/vercel-ignore-build.mjs';

const ROOT = fileURLToPath(new URL('../..', import.meta.url));
const vercel = JSON.parse(readFileSync(join(ROOT, 'vercel.json'), 'utf8'));

const run = (changedFiles: string[], messages = '') =>
  decide({ previousSha: 'a', headSha: 'b', changedFiles, messages }).build;

describe('which changes Vercel builds', () => {
  it('skips documents, database, Edge Functions and tests', () => {
    expect(
      run([
        'CLAUDE.md',
        'docs/DEPLOY.md',
        'supabase/migrations/20261219120000_x.sql',
        'supabase/functions/lazywait-sync/index.ts',
        '.github/workflows/docs.yml',
        'src/lib/map.test.ts',
        'apps/mobile/eas.json',
      ]),
    ).toBe(false);
  });

  it.each([
    'src/App.tsx',
    'apps/mobile/src/app/index.tsx',
    'apps/mobile/app.json',
    'apps/mobile/package-lock.json',
    'design-system/tokens.ts',
    'public/sw.js',
    'legal.html',
    'package.json',
    'vercel.json',
    'scripts/web-budget.mjs',
    'a-new-folder/file.ts',
  ])('builds when %s changes among documents', (file) => {
    expect(run(['docs/DEPLOY.md', file])).toBe(true);
  });

  it('builds when it cannot tell, on a redeploy, and when a commit asks', () => {
    expect(decide({ previousSha: '', headSha: 'b', changedFiles: [], messages: '' }).build).toBe(true);
    expect(decide({ previousSha: 'b', headSha: 'b', changedFiles: [], messages: '' }).build).toBe(true);
    expect(run(['docs/x.md'], 'docs: publish\n\nVercel-Build: force\n')).toBe(true);
    expect(run(['docs/x.md'], 'docs: explain the Vercel-Build: force line')).toBe(false);
  });

  it('exits 1 (build) when the previous commit is not in the clone', () => {
    const result = spawnSync(process.execPath, ['scripts/vercel-ignore-build.mjs'], {
      cwd: ROOT,
      env: { ...process.env, VERCEL_GIT_PREVIOUS_SHA: '0123456789012345678901234567890123456789' },
      encoding: 'utf8',
    });
    expect(result.stdout).toContain('BUILD: could not compare commits');
    expect(result.status).toBe(1);
  });

  it('never skips a file the shipped source imports', () => {
    const skipped: string[] = [];
    const walk = (dir: string) => {
      for (const entry of readdirSync(dir, { withFileTypes: true })) {
        const path = join(dir, entry.name);
        if (entry.isDirectory()) walk(path);
        else if (/\.(tsx?|css)$/.test(entry.name) && !/\.test\.tsx?$/.test(entry.name)) {
          for (const [, spec] of readFileSync(path, 'utf8').matchAll(
            /(?:from|import|require\(|import\()\s*['"](\.{1,2}\/[^'"]+)['"]/g,
          )) {
            const target = relative(ROOT, resolve(dirname(path), spec))
              .split(sep)
              .join('/');
            if (!isInWebBuild(target)) skipped.push(`${relative(ROOT, path)} -> ${target}`);
          }
        }
      }
    };
    walk(join(ROOT, 'src'));
    walk(join(ROOT, 'apps/mobile/src'));
    expect(skipped).toEqual([]);
  });
});

describe('vercel.json', () => {
  it('runs the script, and deploys the production branch only', () => {
    expect(vercel.ignoreCommand).toBe('node scripts/vercel-ignore-build.mjs');
    expect(vercel.git.deploymentEnabled).toEqual({ '**': false, 'claude/project-build-ie4b56': true });
  });
});
