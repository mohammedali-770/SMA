import { beforeEach, describe, expect, it, vi } from 'vitest';

import { currentDb, freshDb, loadHandler, type FakeDb, type Row } from './__fixtures__/handlerFakes.ts';

/**
 * The customer's "Order updates" preference (`push_devices.order_updates_enabled`)
 * is honoured by BOTH automatic order-push paths of push-dispatch (audit
 * F-X12-004). Push is a live customer channel (CLAUDE.md section 7).
 *
 * Each case gives ONE customer TWO active devices, one with order updates
 * switched off, and expects exactly one message, to the device that kept them
 * on. Dropping `.eq('order_updates_enabled', true)` from either path
 * (push-dispatch/index.ts, the `order_status` and the `pos_sync` device
 * queries) sends two and fails here.
 *
 * Driven through the REAL handler over handlerFakes.ts, as the service-role
 * caller. The claim and pre-send RPCs of `pos_sync` are modelled as token
 * fences only and always find the event current, as in
 * pushPosSyncCancelled.test.ts.
 */

vi.mock('./supabaseClient.ts', () => {
  /** The fake client plus the one write it does not model: `insert`. */
  const withInsert = () => {
    const base = currentDb().client();
    return {
      ...base,
      from: (table: string) => {
        const q = base.from(table) as unknown as Record<string, unknown>;
        q.insert = async (row: Row) => {
          const rows = currentDb().rows(table);
          const dup = rows.some(
            (r) =>
              r.kind === row.kind &&
              r.order_id === row.order_id &&
              r.status === row.status &&
              row.order_id != null,
          );
          if (dup) return { error: { message: 'duplicate key' } };
          rows.push({ id: crypto.randomUUID(), attempt_count: 1, ...structuredClone(row) });
          return { error: null };
        };
        return q;
      },
    };
  };
  return { adminClient: () => withInsert(), userClient: () => withInsert() };
});

const SERVICE_KEY = 'sb_secret_fixture0000';

let db: FakeDb;
let expo: Array<{ to: string; title: string; body: string }>;

beforeEach(() => {
  db = freshDb({
    SUPABASE_URL: 'https://project.example',
    SUPABASE_SECRET_KEYS: JSON.stringify({ default: SERVICE_KEY }),
  });
  db.rows('integration_settings').push({
    provider_type: 'push',
    enabled: true,
    provider_name: 'expo',
    public_config: { provider: 'expo' },
    secret_config: {},
  });

  const fenced = (args: Row) =>
    db
      .rows('notification_log')
      .find((r) => r.kind === 'pos_sync' && r.order_id === args.p_order_id && r.status === args.p_status);
  db.rpcs.claim_pos_sync_notification = (_db, args) => {
    const row = fenced(args);
    if (!row) return 'no_event';
    if (row.send_status !== 'pending') return 'duplicate';
    row.send_status = 'processing';
    row.claim_token = args.p_claim_token;
    return 'claimed';
  };
  db.rpcs.validate_pos_sync_notification_before_send = (_db, args) => {
    const row = fenced(args);
    return row && row.send_status === 'processing' && row.claim_token === args.p_claim_token
      ? 'ready_to_send'
      : 'lost_claim';
  };
  db.rpcs.finalize_pos_sync_notification = (_db, args) => {
    const row = fenced(args);
    if (!row || row.send_status !== 'processing' || row.claim_token !== args.p_claim_token) return false;
    row.send_status = args.p_send_status;
    return true;
  };
  db.rpcs.release_pos_sync_notification = () => true;

  expo = [];
  vi.stubGlobal(
    'fetch',
    vi.fn(async (url: string, init: RequestInit) => {
      if (String(url) !== 'https://exp.host/--/api/v2/push/send') throw new Error(`unexpected fetch ${url}`);
      const messages = JSON.parse(String(init.body)) as { to: string; title: string; body: string }[];
      expo.push(...messages);
      return new Response(JSON.stringify({ data: messages.map(() => ({ status: 'ok' })) }), { status: 200 });
    }),
  );
});

/** One order, one customer, two active devices: `on` wants order updates, `off` does not. */
function seed(orderStatus: string): string {
  const orderId = crypto.randomUUID();
  const customerId = crypto.randomUUID();
  db.rows('orders').push({ id: orderId, customer_id: customerId, status: orderStatus, order_type: 'pickup' });
  for (const [tag, wants] of [
    ['on', true],
    ['off', false],
  ] as const) {
    db.rows('push_devices').push({
      id: crypto.randomUUID(),
      customer_id: customerId,
      expo_push_token: `ExponentPushToken[${tag}]`,
      lang: 'en',
      is_active: true,
      order_updates_enabled: wants,
      promos_enabled: true,
    });
  }
  return orderId;
}

async function call(body: Record<string, unknown>) {
  const h = await loadHandler('push-dispatch', () => import('../push-dispatch/index.ts'));
  const res = await h(
    new Request('https://project.example/functions/v1/push-dispatch', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', apikey: SERVICE_KEY },
      body: JSON.stringify(body),
    }),
  );
  return { status: res.status, body: await res.json() };
}

describe('push-dispatch honours order_updates_enabled = false', () => {
  it('order_status: the device with order updates off is not messaged', async () => {
    const orderId = seed('preparing');
    const res = await call({ action: 'order_status', orderId, status: 'preparing' });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'ok', targeted: 1, sent: 1 });
    expect(expo.map((m) => m.to)).toEqual(['ExponentPushToken[on]']);
  });

  it('pos_sync: the device with order updates off is not messaged', async () => {
    const orderId = seed('received');
    db.rows('notification_log').push({
      id: crypto.randomUUID(),
      kind: 'pos_sync',
      order_id: orderId,
      status: 'pos_confirmed',
      send_status: 'pending',
      claim_token: null,
      created_at: new Date().toISOString(),
    });
    const res = await call({ action: 'pos_sync', orderId, status: 'pos_confirmed' });

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'ok', send_status: 'sent', targeted: 1, sent: 1 });
    expect(expo.map((m) => m.to)).toEqual(['ExponentPushToken[on]']);
  });

  it('both paths: a customer whose only device has order updates off is sent nothing', async () => {
    const orderId = seed('preparing');
    for (const d of db.rows('push_devices')) d.order_updates_enabled = false;
    db.rows('notification_log').push({
      id: crypto.randomUUID(),
      kind: 'pos_sync',
      order_id: orderId,
      status: 'pos_retrying',
      send_status: 'pending',
      claim_token: null,
      created_at: new Date().toISOString(),
    });
    const r1 = await call({ action: 'order_status', orderId, status: 'preparing' });
    const r2 = await call({ action: 'pos_sync', orderId, status: 'pos_retrying' });
    expect(r1.body).toMatchObject({ targeted: 0 });
    expect(r2.body).toMatchObject({ targeted: 0 });
    expect(expo).toHaveLength(0);
  });
});
