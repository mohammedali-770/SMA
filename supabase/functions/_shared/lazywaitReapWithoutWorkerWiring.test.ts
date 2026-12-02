import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

/**
 * F-DELTA-07-002. When the pg_cron driver cannot reach `lazywait-sync` (no
 * integration row, duplicate rows, a blank trigger secret, or a missing
 * `lazywait_sync_project_url` vault secret) it reaps the POS queue in SQL
 * through `lazywait_reap_without_worker()` (migration 20261204120000). The
 * behaviour is proven by supabase/tests/lazywait_reap_without_worker_test.sql;
 * this file pins the one thing SQL cannot see: that the SQL reap uses the
 * worker's own constants, so the two reaping drivers agree on what is stale
 * and how many attempts an order gets.
 */
const lazywait = readFileSync(new URL('./lazywait.ts', import.meta.url), 'utf8');
const migration = readFileSync(
  new URL('../../migrations/20261204120000_lazywait_reap_when_worker_unreachable.sql', import.meta.url),
  'utf8',
);

function constant(name: string): number {
  const m = lazywait.match(new RegExp(`export const ${name} = (\\d+);`));
  if (!m) throw new Error(`${name} not found in lazywait.ts`);
  return Number(m[1]);
}

describe('the SQL reap matches the worker', () => {
  it('calls the reaper with STALE_SYNC_TIMEOUT_MINUTES and MAX_POS_ATTEMPTS', () => {
    const call = `public.reap_stale_lazywait_syncs(${constant('STALE_SYNC_TIMEOUT_MINUTES')}, ${constant('MAX_POS_ATTEMPTS')})`;
    expect(migration).toContain(`v_result := ${call};`);
  });

  it('reaps on exactly the four preflight paths and never after invoking the worker', () => {
    const body = migration.slice(
      migration.indexOf('create or replace function public.invoke_lazywait_sync_processor()'),
    );
    const driver = body.slice(0, body.indexOf('$$;'));
    expect(driver.split('perform public.lazywait_reap_without_worker();').length - 1).toBe(4);
    expect(driver.slice(driver.indexOf('select net.http_post('))).not.toContain(
      'lazywait_reap_without_worker',
    );
  });
});
