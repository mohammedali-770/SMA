import { beforeEach, describe, expect, it, vi } from 'vitest';

import { fetchLog, jsonResponse, resetCaller, send, stubFetch } from './__fixtures__/callerFakes.ts';
import { freshDb, loadHandler, type FakeDb } from './__fixtures__/handlerFakes.ts';

/**
 * lazywait-payment-sync, driven through the REAL handler. What matters: only the
 * scheduler may call it, it only READS from Lazywait, and nothing but a clear
 * "paid" for the very order asked about reaches record_pos_payment.
 */
vi.mock('./supabaseClient.ts', async () =>
  (await import('./__fixtures__/callerFakes.ts')).supabaseClientMock(),
);

const SECRET = 'trigger-fixture';
const REF = 'LWREF0001';
const ORDER_ID = '22222222-2222-4222-8222-222222222222';

let db: FakeDb;
let order: () => Response;
let push: () => Response;

beforeEach(() => {
  db = freshDb({
    SUPABASE_URL: 'https://project.example',
    SUPABASE_SECRET_KEYS: JSON.stringify({ default: 'sb_secret_fixture0000' }),
  });
  resetCaller({});
  db.rows('integration_settings').push({
    provider_type: 'lazywait',
    enabled: true,
    provider_name: 'lazywait',
    public_config: { base_url: 'https://apiv2-dev.lazywait.com/v1', client_id: 'client-fixture' },
    secret_config: { api_token: 'lw_token_fixture0000', sync_trigger_secret: SECRET },
  });
  db.rpcs.claim_pos_payment_checks = () => [
    { order_id: ORDER_ID, lazywait_ref: REF, lazywait_branch_id: 'b1' },
  ];
  db.rpcs.record_pos_payment = () => ({ recorded: true, notify: true });
  order = () => jsonResponse({ order_ref: REF, order_status_id: 'confirmed', is_paid: true, total: 26 });
  push = () => jsonResponse({ status: 'ok', send_status: 'sent', sent: 1 });
  stubFetch((c) => {
    const path = new URL(c.url).pathname;
    if (path === '/v1/pos/order') return order();
    if (path.endsWith('/push-dispatch')) return push();
    return undefined;
  });
});

async function call(secret: string | null = SECRET) {
  const handler = await loadHandler(
    'lazywait-payment-sync',
    () => import('../lazywait-payment-sync/index.ts'),
  );
  return send(handler, 'lazywait-payment-sync', {
    body: {},
    headers: secret === null ? {} : { 'x-sync-secret': secret },
  });
}
const recorded = () => db.rpcLog.filter((c) => c.name === 'record_pos_payment');

describe('lazywait-payment-sync', () => {
  it('records a paid order and tells the customer once', async () => {
    const res = await call();
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok', checked: 1, paid: 1, notified: 1, failed: 0 });
    expect(recorded()).toEqual([{ name: 'record_pos_payment', args: { p_order_id: ORDER_ID } }]);

    expect(fetchLog.map((c) => c.method)).toEqual(['GET', 'POST']);
    const asked = new URL(fetchLog[0].url).searchParams;
    expect(Object.fromEntries(asked)).toEqual({
      client_id: 'client-fixture',
      branch_id: 'b1',
      order_ref: REF,
    });
    expect(fetchLog[1].headers.apikey).toBe('sb_secret_fixture0000');
    expect(JSON.parse(fetchLog[1].body!)).toEqual({
      action: 'order_status',
      orderId: ORDER_ID,
      status: 'payment_received',
    });
  });

  it('reads the same order inside a data wrapper', async () => {
    order = () => jsonResponse({ data: { order_ref: REF, is_paid: true } });
    expect((await call()).body).toMatchObject({ paid: 1 });
  });

  it.each([
    ['not paid', { order_ref: REF, is_paid: false }],
    ['the flag is missing', { order_ref: REF, received_amount: 26 }],
    ['the flag is text', { order_ref: REF, is_paid: 'true' }],
    ['another order', { order_ref: 'OTHER', is_paid: true }],
    ['cancelled', { order_ref: REF, is_paid: true, order_status_id: 'cancelled' }],
    ['refunded', { order_ref: REF, is_paid: true, order_status_id: 'refunded' }],
    ['voided', { order_ref: REF, is_paid: true, order_status_id: 'void' }],
    ['empty', null],
  ])('records nothing when the answer is %s', async (_name, body) => {
    order = () => jsonResponse(body);
    const res = await call();
    expect(res.body).toMatchObject({ status: 'ok', paid: 0, notified: 0 });
    expect(recorded()).toEqual([]);
    expect(fetchLog).toHaveLength(1);
  });

  it('counts a failed lookup and records nothing', async () => {
    order = () => jsonResponse({ is_paid: true, order_ref: REF }, 500);
    expect((await call()).body).toMatchObject({ paid: 0, failed: 1 });
    expect(recorded()).toEqual([]);
  });

  it('sends no message when the database did not record it, or says the payment is old', async () => {
    db.rpcs.record_pos_payment = () => ({ recorded: false, notify: false });
    expect((await call()).body).toMatchObject({ paid: 0, notified: 0 });
    db.rpcs.record_pos_payment = () => ({ recorded: true, notify: false });
    expect((await call()).body).toMatchObject({ paid: 1, notified: 0 });
    expect(fetchLog.filter((c) => c.method === 'POST')).toEqual([]);
  });

  it('keeps the payment when the message fails', async () => {
    push = () => jsonResponse({ error: 'boom' }, 500);
    expect((await call()).body).toMatchObject({ status: 'ok', paid: 1, notified: 0, failed: 0 });
  });

  it('contacts nobody when no order is due', async () => {
    db.rpcs.claim_pos_payment_checks = () => [];
    expect((await call()).body).toMatchObject({ checked: 0 });
    expect(fetchLog).toHaveLength(0);
  });

  it('refuses a caller without the secret before it does anything', async () => {
    expect((await call(null)).status).toBe(401);
    expect((await call('wrong')).status).toBe(401);
    db.rows('integration_settings')[0].secret_config = { api_token: 'x' };
    expect((await call('')).status).toBe(503);
    expect(fetchLog).toHaveLength(0);
    expect(db.rpcLog).toHaveLength(0);
  });

  it('does nothing while the integration is switched off', async () => {
    db.rows('integration_settings')[0].enabled = false;
    expect((await call()).body).toEqual({ status: 'disabled' });
    expect(db.rpcLog).toHaveLength(0);
  });
});
