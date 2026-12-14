import { beforeEach, describe, expect, it, vi } from 'vitest';

import { fetchLog, jsonResponse, send, stubFetch, type FetchCall } from './__fixtures__/callerFakes.ts';
import { freshDb, loadHandler } from './__fixtures__/handlerFakes.ts';

/**
 * order-intake, driven through the REAL handler (audit F-DYN-deno-001).
 * orderIntakeSyncWiring.test.ts and rest.test.ts read the source and test the
 * REST helper; this runs the handler, with PostgREST and the lazywait-sync
 * kick behind a stubbed `fetch`.
 *
 * What is pinned: the order is placed and re-read AS THE CALLER (their
 * Authorization forwarded, the publishable key as apikey), never as the
 * service role; the service identity reads the integration row and nothing
 * else; the kick names the server-derived order id, never one from the body;
 * and nothing about the POS can fail an order that exists.
 */

const PUBLISHABLE = 'sb_publishable_fixture0000';
const SECRET = 'sb_secret_fixture0000';
const SYNC_SECRET = 'sync_secret_fixture0000';
const BASE = 'https://project.example';
const RPC = `${BASE}/rest/v1/rpc/place_customer_order`;
const KICK = `${BASE}/functions/v1/lazywait-sync?forceFunctionRegion=eu-central-1`;
const USER_AUTH = 'Bearer customer-jwt';
const ORDER_ID = '11111111-2222-4333-8444-555555555555';

const BODY = {
  branchId: 'branch-1',
  orderType: 'pickup',
  items: [{ productId: 'p1', quantity: 2 }],
  couponCode: 'SAVE10',
  loyaltyPoints: 50,
  idempotencyKey: 'cart-key-1',
  paymentMethod: 'cash',
  // A client cannot steer which order is synced or read back.
  orderId: '99999999-9999-4999-8999-999999999999',
  id: '99999999-9999-4999-8999-999999999999',
};

let routes: {
  place: (c: FetchCall) => Response;
  config: () => Response;
  kick: () => Response | Promise<Response>;
  reread: () => Response;
};

const isGet = (c: FetchCall, table: string) =>
  c.method === 'GET' && c.url.startsWith(`${BASE}/rest/v1/${table}?`);

beforeEach(() => {
  freshDb({
    SUPABASE_URL: BASE,
    SUPABASE_PUBLISHABLE_KEYS: JSON.stringify({ default: PUBLISHABLE }),
    SUPABASE_SECRET_KEYS: JSON.stringify({ default: SECRET }),
  });
  vi.spyOn(console, 'log').mockImplementation(() => undefined);
  routes = {
    place: () => jsonResponse({ id: ORDER_ID, status: 'pending', total: 42 }),
    config: () =>
      jsonResponse([
        {
          enabled: true,
          provider_name: 'lazywait',
          public_config: {},
          secret_config: { sync_trigger_secret: SYNC_SECRET },
        },
      ]),
    kick: () => jsonResponse({ ok: true }),
    reread: () =>
      jsonResponse([{ id: ORDER_ID, status: 'pending', lazywait_order_number: '5', order_items: [] }]),
  };
  stubFetch((c) => {
    if (c.method === 'POST' && c.url === RPC) return routes.place(c);
    if (isGet(c, 'integration_settings')) return routes.config();
    if (c.method === 'POST' && c.url === KICK) return routes.kick();
    if (isGet(c, 'orders')) return routes.reread();
    return undefined;
  });
});

const handler = () => loadHandler('order-intake', () => import('../order-intake/index.ts'));

async function call(opts: Parameters<typeof send>[2] = {}) {
  return send(await handler(), 'order-intake', { auth: USER_AUTH, body: BODY, ...opts });
}

const callsTo = (pred: (c: FetchCall) => boolean) => fetchLog.filter(pred);
const kicks = () => callsTo((c) => c.url === KICK);

describe('order-intake refuses before placing anything', () => {
  it('answers a preflight and refuses any method but POST', async () => {
    expect((await call({ method: 'OPTIONS' })).status).toBe(200);
    expect((await call({ method: 'GET' })).status).toBe(405);
    expect(fetchLog).toHaveLength(0);
  });

  it('refuses a request with no Authorization header', async () => {
    const res = await call({ auth: undefined });
    expect(res.status).toBe(401);
    expect(fetchLog).toHaveLength(0);
  });

  it('answers a malformed body with 400 before any request', async () => {
    const res = await call({ rawBody: '{"branchId":' });
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'Invalid JSON body' });
    expect(fetchLog).toHaveLength(0);
  });

  it('a refused placement is a 400 with no kick and no re-read', async () => {
    routes.place = () => jsonResponse({ code: '42501', message: 'Verify your phone number first.' }, 403);
    const res = await call();
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'Verify your phone number first.' });
    expect(kicks()).toHaveLength(0);
    expect(callsTo((c) => isGet(c, 'orders'))).toHaveLength(0);
  });

  it('a placement that returns no order id is a 400, not a 200 with nothing', async () => {
    routes.place = () => jsonResponse(null);
    const res = await call();
    expect(res.status).toBe(400);
    expect(res.body).toEqual({ error: 'Order was not created.' });
    expect(kicks()).toHaveLength(0);
  });
});

describe('order-intake places the order as the caller and syncs it', () => {
  it('places and re-reads AS THE CALLER, and kicks the sync for the server-derived id only', async () => {
    const res = await call();
    expect(res.status).toBe(200);
    expect(res.body.order).toMatchObject({ id: ORDER_ID, lazywait_order_number: '5' });

    const [place] = callsTo((c) => c.url === RPC);
    expect(place.headers.authorization).toBe(USER_AUTH);
    expect(place.headers.apikey).toBe(PUBLISHABLE);
    expect(JSON.parse(String(place.body))).toEqual({
      p_branch_id: 'branch-1',
      p_order_type: 'pickup',
      p_items: [{ productId: 'p1', quantity: 2 }],
      p_address_id: null,
      p_coupon_code: 'SAVE10',
      p_notes: null,
      p_loyalty_points: 50,
      p_idempotency_key: 'cart-key-1',
      p_payment_method: 'cash',
    });

    const [reread] = callsTo((c) => isGet(c, 'orders'));
    expect(reread.headers.authorization).toBe(USER_AUTH);
    expect(reread.headers.apikey).toBe(PUBLISHABLE);
    expect(new URL(reread.url).searchParams.get('id')).toBe(`eq.${ORDER_ID}`);

    // The service identity reads the integration row, and nothing else.
    const service = callsTo((c) => c.headers.apikey === SECRET);
    expect(service).toHaveLength(1);
    expect(isGet(service[0], 'integration_settings')).toBe(true);
    expect(service[0].headers.authorization).toBeUndefined();

    expect(kicks()).toHaveLength(1);
    expect(kicks()[0].headers['x-sync-secret']).toBe(SYNC_SECRET);
    expect(kicks()[0].headers.apikey).toBe(PUBLISHABLE);
    expect(JSON.parse(String(kicks()[0].body))).toEqual({ orderId: ORDER_ID });

    expect(res.text).not.toContain(SYNC_SECRET);
    expect(res.text).not.toContain(SECRET);
  });

  it('does not kick the sync while the integration is disabled, and the order still stands', async () => {
    routes.config = () =>
      jsonResponse([
        {
          enabled: false,
          provider_name: 'lazywait',
          public_config: {},
          secret_config: { sync_trigger_secret: SYNC_SECRET },
        },
      ]);
    const res = await call();
    expect(res.status).toBe(200);
    expect(res.body.order.id).toBe(ORDER_ID);
    expect(kicks()).toHaveLength(0);
  });

  it('does not kick without a trigger secret', async () => {
    routes.config = () =>
      jsonResponse([{ enabled: true, provider_name: 'lazywait', public_config: {}, secret_config: {} }]);
    expect((await call()).status).toBe(200);
    expect(kicks()).toHaveLength(0);
  });

  it('a POS that is down never fails the order', async () => {
    routes.kick = () => {
      throw new Error('connection refused');
    };
    const res = await call();
    expect(res.status).toBe(200);
    expect(res.body.order.id).toBe(ORDER_ID);
  });

  it('a missing service-role key skips the kick and still places the order', async () => {
    freshDb({ SUPABASE_URL: BASE, SUPABASE_PUBLISHABLE_KEYS: JSON.stringify({ default: PUBLISHABLE }) });
    const res = await call();
    expect(res.status).toBe(200);
    expect(callsTo((c) => c.url === RPC)).toHaveLength(1);
    expect(kicks()).toHaveLength(0);
  });

  it('a failed re-read falls back to the placed order, never to a null order', async () => {
    routes.reread = () => jsonResponse({ message: 'upstream timeout' }, 500);
    const res = await call();
    expect(res.status).toBe(200);
    expect(res.body.order).toEqual({ id: ORDER_ID, status: 'pending', total: 42 });
  });

  it('a re-read answered with an empty array also falls back, rather than returning it', async () => {
    routes.reread = () => jsonResponse([]);
    const res = await call();
    expect(res.body.order.id).toBe(ORDER_ID);
  });
});
