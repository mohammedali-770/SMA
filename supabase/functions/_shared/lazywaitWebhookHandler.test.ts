import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { currentDb, freshDb, loadHandler, type FakeDb } from './__fixtures__/handlerFakes.ts';
import { hmacSha256Hex } from './whatsapp.ts';

/**
 * lazywait-webhook, driven through its REAL handler (audit F-DYN-deno-001).
 *
 * `verify_jwt = false` (supabase/config.toml), so the HMAC check in the handler
 * is the only gate between the internet and `orders.lazywait_status`.
 * webhookReliabilityWiring.test.ts pins the source text; this runs it:
 *   - a method other than POST is refused 405;
 *   - no configured secret answers 503 (never 200, which would tell the POS
 *     the event was delivered) and writes nothing;
 *   - a missing or wrong signature answers 401 and writes nothing;
 *   - a signed callback updates ONLY `lazywait_status` on the matched order
 *     and records a sanitized log row;
 *   - a signed callback for an unknown ref is accepted and changes no order.
 *
 * Every fetch is a stub that throws: this function never calls out, and a
 * request that tried would fail the test.
 */

vi.mock('./supabaseClient.ts', () => ({
  adminClient: () => currentDb().client(),
  userClient: () => currentDb().client(),
}));

const SECRET = 'lw_webhook_secret_fixture0000';
const ORDER_ID = '22222222-2222-4222-8222-222222222222';

let db: FakeDb;
let fetchSpy: ReturnType<typeof vi.fn>;

beforeEach(() => {
  db = freshDb({
    SUPABASE_URL: 'https://project.example',
    SUPABASE_SECRET_KEYS: JSON.stringify({ default: 'sb_secret_fixture0000' }),
  });
  db.rows('integration_settings').push({
    provider_type: 'lazywait',
    enabled: true,
    provider_name: 'lazywait',
    public_config: {},
    secret_config: { webhook_secret: SECRET },
  });
  db.rows('orders').push({
    id: ORDER_ID,
    lazywait_ref: 'LW-1001',
    lazywait_status: '1',
    status: 'preparing',
  });
  fetchSpy = vi.fn(async (url: unknown) => {
    throw new Error(`unexpected fetch ${String(url)}`);
  });
  vi.stubGlobal('fetch', fetchSpy);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const handler = () => loadHandler('lazywait-webhook', () => import('../lazywait-webhook/index.ts'));

async function post(body: string, headers: Record<string, string> = {}): Promise<Response> {
  return (await handler())(
    new Request('https://project.example/functions/v1/lazywait-webhook', {
      method: 'POST',
      headers: { 'content-type': 'application/json', ...headers },
      body,
    }),
  );
}

async function signed(
  body: string,
  secret = SECRET,
  event = 'order.status_changed',
): Promise<Response> {
  return post(body, {
    'x-lazywait-signature': await hmacSha256Hex(body, secret),
    'x-lazywait-event': event,
  });
}

/** Nothing reached the database's write side and nothing went out. */
function expectUntouched() {
  expect(db.writes).toEqual([]);
  expect(db.inserts).toEqual([]);
  expect(db.rows('orders')[0].lazywait_status).toBe('1');
  expect(fetchSpy).not.toHaveBeenCalled();
}

const BODY = JSON.stringify({ order: { order_ref: 'LW-1001', order_status_id: 4 } });

describe('lazywait-webhook gate', () => {
  it('refuses a GET with 405', async () => {
    const res = await (await handler())(new Request('https://project.example/x', { method: 'GET' }));
    expect(res.status).toBe(405);
    expectUntouched();
  });

  it('answers 503, not 200, when no webhook secret is configured, and writes nothing', async () => {
    db.rows('integration_settings')[0].secret_config = {};
    const res = await signed(BODY, 'whatever-the-caller-used');
    expect(res.status).toBe(503);
    expectUntouched();
  });

  it('answers 503 when the integration row is missing altogether', async () => {
    db.tables.integration_settings = [];
    const res = await signed(BODY);
    expect(res.status).toBe(503);
    expectUntouched();
  });

  it('refuses an unsigned callback with 401', async () => {
    const res = await post(BODY);
    expect(res.status).toBe(401);
    expectUntouched();
  });

  it('refuses a callback signed with another secret with 401', async () => {
    const res = await signed(BODY, 'not-the-configured-secret');
    expect(res.status).toBe(401);
    expectUntouched();
  });

  it('refuses a signature over a different body with 401 (no replay onto another order)', async () => {
    const other = JSON.stringify({ order: { order_ref: 'LW-1001', order_status_id: 9 } });
    const res = await post(BODY, { 'x-lazywait-signature': await hmacSha256Hex(other, SECRET) });
    expect(res.status).toBe(401);
    expectUntouched();
  });
});

describe('lazywait-webhook after a valid signature', () => {
  it('records the POS status on the matched order and nothing else', async () => {
    const res = await signed(BODY);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: 'accepted', event: 'order.status_changed', matched: true });

    expect(db.writes).toHaveLength(1);
    expect(db.writes[0].table).toBe('orders');
    expect(Object.keys(db.writes[0].patch).sort()).toEqual(['lazywait_status', 'updated_at']);
    const order = db.rows('orders')[0];
    expect(order.lazywait_status).toBe('4');
    // The customer-facing status is never flipped by the POS.
    expect(order.status).toBe('preparing');

    expect(db.inserts).toHaveLength(1);
    expect(db.inserts[0]).toMatchObject({
      table: 'integration_sync_logs',
      row: {
        provider: 'lazywait',
        order_id: ORDER_ID,
        direction: 'webhook',
        status: 'success',
        request: {
          event: 'order.status_changed',
          order_ref: 'LW-1001',
          pos_status: '4',
          matched_local: true,
        },
      },
    });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('accepts a signature over the re-serialised JSON (proxy whitespace)', async () => {
    const spaced = '{ "order": { "order_ref": "LW-1001", "order_status_id": 5 } }';
    const compact = JSON.stringify(JSON.parse(spaced));
    const res = await post(spaced, { 'x-lazywait-signature': await hmacSha256Hex(compact, SECRET) });
    expect(res.status).toBe(200);
    expect(db.rows('orders')[0].lazywait_status).toBe('5');
  });

  it('accepts an unknown ref with 200 and changes no order', async () => {
    const res = await signed(JSON.stringify({ order_ref: 'LW-UNKNOWN', order_status_id: 4 }));
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ status: 'accepted', matched: false });
    expect(db.writes).toEqual([]);
    expect(db.rows('orders')[0].lazywait_status).toBe('1');
    expect(db.inserts[0].row).toMatchObject({ order_id: null, status: 'success' });
  });

  it('logs a failed orders write as failed, never as success', async () => {
    // The lookup reads `orders` too, so fail only the update by seeding the
    // error after the lookup: a getter that answers on the second access.
    const orig = db.client.bind(db);
    let ordersQueries = 0;
    db.client = () => {
      const c = orig();
      return {
        ...c,
        from: (table: string) => {
          if (table === 'orders' && ++ordersQueries === 2)
            db.failTables.orders = { message: 'boom', code: '57014' };
          else delete db.failTables.orders;
          return c.from(table);
        },
      } as ReturnType<FakeDb['client']>;
    };
    const res = await signed(BODY);
    expect(res.status).toBe(200);
    expect(db.inserts[0].row).toMatchObject({ status: 'failed' });
    expect(db.rows('orders')[0].lazywait_status).toBe('1');
  });
});

describe('lazywait-webhook on a snooze event', () => {
  // An order ref in the payload must not turn a snooze event into an order write.
  const PAYLOAD = JSON.stringify({ order_ref: 'LW-1001', order_status_id: 9, branch_id: 'b1' });
  const EVENTS = ['product.snoozed', 'product.unsnoozed', 'category.snoozed', 'category.unsnoozed'];

  it.each(EVENTS)('%s asks for one check and uses nothing from the payload', async (event) => {
    db.rpcs.request_lazywait_snooze_sync = () => true;
    const res = await signed(PAYLOAD, SECRET, event);
    expect(res.status).toBe(200);
    expect(db.rpcLog.map((c) => c.name)).toEqual(['request_lazywait_snooze_sync']);
    expect(db.writes).toEqual([]);
    expect(db.inserts).toHaveLength(1);
    expect(db.inserts[0].row).toMatchObject({
      status: 'success',
      request: { event, check_started: true },
    });
    expect(JSON.stringify(db.inserts[0].row)).not.toContain('LW-1001');
  });

  it('answers 500 so Lazywait can retry when the check could not be requested', async () => {
    db.rpcErrors.request_lazywait_snooze_sync = { message: 'boom', code: '57014' };
    const res = await signed(PAYLOAD, SECRET, 'product.snoozed');
    expect(res.status).toBe(500);
    expect(db.inserts[0].row).toMatchObject({ status: 'failed' });
  });

  it('asks for nothing when the signature is wrong', async () => {
    const res = await signed(PAYLOAD, 'another-secret', 'product.snoozed');
    expect(res.status).toBe(401);
    expect(db.rpcLog).toEqual([]);
    expectUntouched();
  });

  it('asks for nothing on an order event or a branch pause', async () => {
    await signed(BODY);
    await signed(PAYLOAD, SECRET, 'branch.paused');
    expect(db.rpcLog).toEqual([]);
  });
});

describe('lazywait-webhook on an order event', () => {
  const REF = 'LW-1001';
  const ask = () => db.rpcLog.filter((c) => c.name === 'request_pos_payment_check');
  beforeEach(() => {
    db.rpcs.request_pos_payment_check = (_db, args) => args.p_ref === REF;
  });

  it.each([
    ['on top', { order_ref: REF }],
    ['under order', { order: { order_ref: REF } }],
    ['under data', { event: 'order.paid', data: { order_ref: REF } }],
    ['under data.order', { data: { order: { order_ref: REF } } }],
  ])('asks for one check with the reference %s, and writes nothing itself', async (_n, payload) => {
    const res = await signed(JSON.stringify({ ...payload, is_paid: true }), SECRET, 'order.paid');
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: 'accepted', event: 'order.paid', matched: true });
    expect(db.rpcLog).toEqual([{ name: 'request_pos_payment_check', args: { p_ref: REF } }]);
    expectUntouched();
  });

  it.each(['order.paid', 'order.updated', 'order.completed', 'driver.order.accepted', 'driver.order.delivered'])(
    '%s only asks, and never writes the status the payload claims',
    async (event) => {
      const res = await signed(JSON.stringify({ order_ref: REF, order_status_id: 'delivered' }), SECRET, event);
      expect(await res.json()).toEqual({ status: 'accepted', event, matched: true });
      expect(ask()).toHaveLength(1);
      expectUntouched();
    },
  );

  it('accepts an order that is not ours and leaves no log row', async () => {
    const res = await signed(JSON.stringify({ order_ref: 'TILL-7' }), SECRET, 'order.paid');
    expect(await res.json()).toMatchObject({ matched: false });
    expectUntouched();
  });

  it('accepts a payload with no reference and prints key names, never values', async () => {
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const res = await signed(JSON.stringify({ customer: 'private text', data: { driver_name: 'private text' } }), SECRET, 'order.paid');
    expect(res.status).toBe(200);
    expect(ask()).toEqual([]);
    expect(warn.mock.calls.flat().join(' ')).toContain('customer,data{driver_name}');
    expect(warn.mock.calls.flat().join(' ')).not.toContain('private text');
    warn.mockRestore();
  });

  it('answers 500 so Lazywait can retry when the check could not be requested', async () => {
    db.rpcErrors.request_pos_payment_check = { message: 'boom', code: '57014' };
    expect((await signed(JSON.stringify({ order_ref: REF }), SECRET, 'order.paid')).status).toBe(500);
  });

  it('asks for nothing when the signature is wrong', async () => {
    const res = await signed(JSON.stringify({ order_ref: REF }), 'another-secret', 'order.paid');
    expect(res.status).toBe(401);
    expect(db.rpcLog).toEqual([]);
  });
});

describe('lazywait-webhook with a secret per Lazywait webhook', () => {
  const ORDERS_SECRET = 'lw_orders_secret_fixture0000';

  it('accepts either secret and still refuses a third', async () => {
    db.rows('integration_settings')[0].secret_config = {
      webhook_secret: SECRET,
      webhook_secret_orders: ORDERS_SECRET,
    };
    expect((await signed(BODY, SECRET)).status).toBe(200);
    expect((await signed(BODY, ORDERS_SECRET)).status).toBe(200);
    expect((await signed(BODY, 'a-third-secret')).status).toBe(401);
  });

  it("accepts the Driver App webhook's secret", async () => {
    db.rows('integration_settings')[0].secret_config = {
      webhook_secret: SECRET,
      webhook_secret_orders: ORDERS_SECRET,
      webhook_secret_driver: 'lw_driver_secret_fixture0000',
    };
    expect((await signed(BODY, 'lw_driver_secret_fixture0000')).status).toBe(200);
    expect((await signed(BODY, ORDERS_SECRET)).status).toBe(200);
    expect((await signed(BODY, 'a-fourth-secret')).status).toBe(401);
  });

  it('works with only the Orders secret saved', async () => {
    db.rows('integration_settings')[0].secret_config = { webhook_secret_orders: ORDERS_SECRET };
    expect((await signed(BODY, ORDERS_SECRET)).status).toBe(200);
    expect((await signed(BODY, SECRET)).status).toBe(401);
  });
});
