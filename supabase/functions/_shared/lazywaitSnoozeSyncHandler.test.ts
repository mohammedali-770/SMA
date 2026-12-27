import { beforeEach, describe, expect, it, vi } from 'vitest';

import { fetchLog, jsonResponse, resetCaller, send, stubFetch } from './__fixtures__/callerFakes.ts';
import { freshDb, loadHandler, type FakeDb } from './__fixtures__/handlerFakes.ts';

/**
 * lazywait-snooze-sync, driven through the REAL handler. What matters: only the
 * scheduler may call it, it only READS from Lazywait, and any answer it cannot
 * trust stops the run BEFORE the database is touched.
 */
vi.mock('./supabaseClient.ts', async () =>
  (await import('./__fixtures__/callerFakes.ts')).supabaseClientMock(),
);

const BASE = 'https://apiv2-dev.lazywait.com/v1';
const SECRET = 'trigger-fixture';
const UNTIL = new Date(Date.now() + 3_600_000).toISOString();

let db: FakeDb;
let answers: Record<string, () => Response>;

beforeEach(() => {
  db = freshDb({ SUPABASE_URL: 'https://project.example' });
  resetCaller({});
  db.rows('integration_settings').push({
    provider_type: 'lazywait',
    enabled: true,
    provider_name: 'lazywait',
    public_config: { base_url: BASE, client_id: 'client-fixture' },
    secret_config: { api_token: 'lw_token_fixture0000', sync_trigger_secret: SECRET },
  });
  db.rpcs.apply_lazywait_snoozes = () => ({ closed: 1, reopened: 0, in_effect: 1 });
  answers = {
    '/menu/products/items': () =>
      jsonResponse({
        data: [
          {
            menu_category_id: 'c1',
            prices: [{ price_id: 'p1', stock_snoozed: { b1: true }, stock_snoozed_until: { b1: UNTIL } }],
          },
        ],
      }),
    '/menu/products/categories': () => jsonResponse({ data: [{ menu_category_id: 'c1' }] }),
  };
  stubFetch((c) => answers[new URL(c.url).pathname.slice('/v1'.length)]?.());
});

async function call(secret: string | null = SECRET) {
  const handler = await loadHandler('lazywait-snooze-sync', () => import('../lazywait-snooze-sync/index.ts'));
  return send(handler, 'lazywait-snooze-sync', {
    body: {},
    headers: secret === null ? {} : { 'x-sync-secret': secret },
  });
}

describe('lazywait-snooze-sync', () => {
  it('hands the snoozed sizes, and every size it saw, to the one RPC', async () => {
    const res = await call();
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'ok', closed: 1, untimed: 0 });
    expect(db.rpcLog).toEqual([
      {
        name: 'apply_lazywait_snoozes',
        args: { p_closures: [{ branch: 'b1', price: 'p1', until: UNTIL }], p_seen_prices: ['p1'] },
      },
    ]);
  });

  it('only ever reads from Lazywait', async () => {
    await call();
    expect(fetchLog.map((c) => c.method)).toEqual(['GET', 'GET']);
  });

  it('refuses a caller without the secret before it contacts Lazywait', async () => {
    expect((await call(null)).status).toBe(401);
    expect((await call('wrong')).status).toBe(401);
    expect(fetchLog).toHaveLength(0);
    expect(db.rpcLog).toHaveLength(0);
  });

  it('refuses everyone when no secret is configured', async () => {
    db.rows('integration_settings')[0].secret_config = { api_token: 'x' };
    expect((await call('')).status).toBe(503);
    expect(fetchLog).toHaveLength(0);
  });

  it('does nothing while the integration is switched off', async () => {
    db.rows('integration_settings')[0].enabled = false;
    expect((await call()).body).toEqual({ status: 'disabled' });
    expect(fetchLog).toHaveLength(0);
  });

  it.each([
    [
      'items fail',
      '/menu/products/items',
      () => jsonResponse({ message: 'private text' }, 500),
      'items_http_500',
    ],
    ['categories fail', '/menu/products/categories', () => jsonResponse({}, 403), 'categories_http_403'],
    ['items are empty', '/menu/products/items', () => jsonResponse({ data: [] }), 'no_items'],
  ])('changes nothing when %s', async (_name, path, answer, reason) => {
    answers[path] = answer;
    const res = await call();
    expect(res.status).toBe(502);
    expect(res.body).toEqual({ status: 'stopped', reason });
    expect(db.rpcLog).toHaveLength(0);
  });

  it('reports a failed write', async () => {
    db.rpcErrors.apply_lazywait_snoozes = { message: 'boom', code: '22023' };
    expect((await call()).body).toEqual({ status: 'stopped', reason: 'apply_failed_22023' });
  });
});
