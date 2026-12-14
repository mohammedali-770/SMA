import { beforeEach, describe, expect, it, vi } from 'vitest';

import { caller, fetchLog, jsonResponse, resetCaller, send, stubFetch } from './__fixtures__/callerFakes.ts';
import { freshDb, loadHandler, type FakeDb, type Row } from './__fixtures__/handlerFakes.ts';

/**
 * lazywait-catalog, driven through the REAL handler (audit F-DYN-deno-001).
 *
 * An administrator's "Pull catalog": five GETs to the POS with the live
 * Bearer token, cached into `lazywait_catalog_items`. What is pinned here:
 * `is_admin()` (role AND AAL2) gates it before the config is read; the base
 * URL fails closed, so the token is never sent to a host outside the
 * allowlist; a failed endpoint never prunes the cache; and an error the POS
 * echoes never carries a Bearer token back to the browser.
 */

/**
 * The service-role client plus the three writes this handler makes that
 * handlerFakes.ts does not model: `upsert`, `delete().eq().lt()` and `insert`.
 * Each is logged in `writes`, in order.
 */
const writes = vi.hoisted(() => ({ log: [] as Array<{ op: string; table: string; detail: unknown }> }));

vi.mock('./supabaseClient.ts', async () => {
  const fakes = await import('./__fixtures__/callerFakes.ts');
  const { currentDb } = await import('./__fixtures__/handlerFakes.ts');
  const base = fakes.supabaseClientMock();
  return {
    ...base,
    adminClient: () => {
      const client = base.adminClient();
      return {
        ...client,
        from: (table: string) => {
          const q = client.from(table) as unknown as Record<string, unknown>;
          q.upsert = async (rows: Row[], opts: unknown) => {
            writes.log.push({ op: 'upsert', table, detail: { count: rows.length, opts } });
            const keep = currentDb().rows(table);
            for (const r of rows) {
              const i = keep.findIndex(
                (k) => k.entity_type === r.entity_type && k.lazywait_id === r.lazywait_id,
              );
              if (i >= 0) keep[i] = structuredClone(r);
              else keep.push(structuredClone(r));
            }
            return { error: null };
          };
          q.insert = async (row: Row) => {
            writes.log.push({ op: 'insert', table, detail: structuredClone(row) });
            currentDb().rows(table).push(structuredClone(row));
            return { error: null };
          };
          q.delete = () => ({
            eq: (col: string, val: unknown) => ({
              lt: async (col2: string, val2: string) => {
                writes.log.push({ op: 'delete', table, detail: { [col]: val, [`${col2}<`]: val2 } });
                const rows = currentDb().rows(table);
                for (let i = rows.length - 1; i >= 0; i--) {
                  if (rows[i][col] === val && String(rows[i][col2]) < val2) rows.splice(i, 1);
                }
                return { error: null };
              },
            }),
          });
          return q;
        },
      };
    },
  };
});

const TOKEN = 'lw_token_fixture0000';
const BASE = 'https://apiv2-dev.lazywait.com/v1';
const PATHS = [
  '/platform/branches',
  '/menu/products/categories',
  '/menu/products/items',
  '/menu/addons',
  '/menu/addons-groups',
];

let db: FakeDb;
let answers: Record<string, () => Response>;

beforeEach(() => {
  db = freshDb({ SUPABASE_URL: 'https://project.example' });
  resetCaller({ user: { id: 'admin-1' }, isAdmin: true });
  writes.log.length = 0;
  db.rows('integration_settings').push({
    provider_type: 'lazywait',
    enabled: true,
    provider_name: 'lazywait',
    public_config: { base_url: BASE, client_id: 'client-fixture' },
    secret_config: { api_token: TOKEN },
  });
  answers = {
    '/platform/branches': () => jsonResponse({ data: [{ id: 'b1', name: 'Branch One' }] }),
    '/menu/products/categories': () => jsonResponse({ data: [{ id: 'c1', name: 'Grills' }] }),
    '/menu/products/items': () =>
      jsonResponse({
        data: [
          { id: 'i1', name: 'Wrap' },
          { id: 'i2', name: 'Plate' },
        ],
      }),
    '/menu/addons': () => jsonResponse({ data: [] }),
    '/menu/addons-groups': () => jsonResponse({ addons_groups: [{ id: 'g1', name: 'Sauces' }] }),
  };
  stubFetch((c) => {
    const u = new URL(c.url);
    if (`${u.origin}${u.pathname}`.startsWith(BASE)) return answers[u.pathname.slice('/v1'.length)]?.();
    return undefined;
  });
});

const handler = () => loadHandler('lazywait-catalog', () => import('../lazywait-catalog/index.ts'));

async function call(opts: Parameters<typeof send>[2] = {}) {
  return send(await handler(), 'lazywait-catalog', { auth: 'Bearer admin-jwt', body: {}, ...opts });
}

function expectNothingPulled() {
  expect(fetchLog).toHaveLength(0);
  expect(writes.log).toHaveLength(0);
}

describe('lazywait-catalog admin gate', () => {
  it('refuses any method but POST', async () => {
    expect((await call({ method: 'GET' })).status).toBe(405);
    expectNothingPulled();
  });

  it('refuses a request with no Authorization header', async () => {
    expect((await call({ auth: undefined })).status).toBe(401);
    expect(caller.rpcLog).toHaveLength(0);
    expectNothingPulled();
  });

  it('refuses a caller is_admin() answers false for (a non-admin, or an admin without AAL2)', async () => {
    caller.isAdmin = false;
    const res = await call();
    expect(res.status).toBe(403);
    expect(res.body).toEqual({ error: 'admin only' });
    expectNothingPulled();
  });

  it('refuses a truthy non-boolean is_admin() answer', async () => {
    caller.isAdmin = 1;
    expect((await call()).status).toBe(403);
    expectNothingPulled();
  });

  it('fails closed with 500 when is_admin() errors', async () => {
    caller.isAdminError = { message: 'boom' };
    expect((await call()).status).toBe(500);
    expectNothingPulled();
  });
});

describe('lazywait-catalog configuration fails closed', () => {
  it('refuses when the integration row is missing', async () => {
    db.rows('integration_settings').length = 0;
    const res = await call();
    expect(res.status).toBe(400);
    expectNothingPulled();
  });

  it('never sends the token to a host outside the allowlist, or over http', async () => {
    const cfg = db.rows('integration_settings')[0].public_config as Row;
    for (const [url, reason] of [
      ['https://collector.attacker.example/v1', 'lazywait_base_url_host_not_allowed'],
      ['https://169.254.169.254/v1', 'lazywait_base_url_host_not_allowed'],
      ['http://apiv2-dev.lazywait.com/v1', 'lazywait_base_url_invalid'],
      ['', 'lazywait_base_url_not_configured'],
    ]) {
      cfg.base_url = url;
      const res = await call();
      expect(res.status).toBe(400);
      expect(res.body).toEqual({ error: reason });
    }
    expectNothingPulled();
  });

  it('refuses a config without a client id or token', async () => {
    (db.rows('integration_settings')[0].secret_config as Row).api_token = '';
    const res = await call();
    expect(res.status).toBe(400);
    expectNothingPulled();
  });
});

describe('lazywait-catalog pull', () => {
  it('pulls the five endpoints with the token, caches the records and logs the pull', async () => {
    const res = await call();
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      status: 'success',
      counts: { branches: 1, categories: 1, items: 2, addons: 0, addon_groups: 1 },
      errors: [],
    });
    expect(fetchLog.map((c) => new URL(c.url).pathname)).toEqual(PATHS.map((p) => `/v1${p}`));
    for (const c of fetchLog) {
      expect(c.method).toBe('GET');
      expect(c.headers.authorization).toBe(`Bearer ${TOKEN}`);
      expect(new URL(c.url).searchParams.get('client_id')).toBe('client-fixture');
    }
    expect(res.text).not.toContain(TOKEN);
    expect(db.rows('lazywait_catalog_items').map((r) => `${r.entity_type}:${r.lazywait_id}`)).toEqual([
      'branch:b1',
      'category:c1',
      'item:i1',
      'item:i2',
      'addon_group:g1',
    ]);
    // An empty endpoint is neither written nor pruned.
    expect(writes.log.filter((w) => w.op === 'delete').map((w) => (w.detail as Row).entity_type)).toEqual([
      'branch',
      'category',
      'item',
      'addon_group',
    ]);
    expect(writes.log.at(-1)).toMatchObject({ op: 'insert', table: 'lazywait_catalog_pulls' });
  });

  it('a failed endpoint never prunes its cache, and its error carries no token', async () => {
    db.rows('lazywait_catalog_items').push({
      entity_type: 'item',
      lazywait_id: 'old-item',
      pulled_at: '2026-01-01T00:00:00.000Z',
    });
    answers['/menu/products/items'] = () =>
      jsonResponse({ message: `upstream said Bearer ${TOKEN} is wrong` }, 502);
    const res = await call();
    expect(res.body.status).toBe('partial');
    expect(res.body.counts.items).toBe(0);
    expect(res.body.errors).toEqual([
      { endpoint: '/menu/products/items', message: 'upstream said Bearer *** is wrong' },
    ]);
    expect(res.text).not.toContain(TOKEN);
    expect(writes.log.some((w) => w.op === 'delete' && (w.detail as Row).entity_type === 'item')).toBe(false);
    expect(db.rows('lazywait_catalog_items').some((r) => r.lazywait_id === 'old-item')).toBe(true);
    expect(JSON.stringify(writes.log.at(-1))).not.toContain(TOKEN);
  });
});
