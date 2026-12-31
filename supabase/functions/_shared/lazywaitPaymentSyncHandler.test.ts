import { beforeEach, describe, expect, it, vi } from 'vitest';

import { fetchLog, jsonResponse, resetCaller, send, stubFetch } from './__fixtures__/callerFakes.ts';
import { freshDb, loadHandler, type FakeDb } from './__fixtures__/handlerFakes.ts';

/**
 * lazywait-payment-sync, driven through the REAL handler. What matters: only the
 * scheduler may call it, it only READS from Lazywait, only an answer for the very
 * order asked about is recorded, and "paid" is passed on only when it is clear.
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
  db.rpcs.claim_pos_link_checks = () => [];
  db.rpcs.record_pos_order_state = () => ({ paid: true, status: null, notify: 'payment_received' });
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
const recorded = () => db.rpcLog.filter((c) => c.name === 'record_pos_order_state');

describe('lazywait-payment-sync', () => {
  it('records a paid order and tells the customer once', async () => {
    const res = await call();
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok', checked: 1, paid: 1, moved: 0, notified: 1, failed: 0, linked: 0 });
    expect(recorded()).toEqual([
      { name: 'record_pos_order_state', args: { p_order_id: ORDER_ID, p_pos_status: 'confirmed', p_paid: true } },
    ]);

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
    ['not paid', { is_paid: false, order_status_id: 'ready' }, 'ready'],
    ['the flag is missing', { received_amount: 26, order_status_id: 'ready' }, 'ready'],
    ['the flag is text', { is_paid: 'true', order_status_id: 'ready' }, 'ready'],
    ['cancelled', { is_paid: true, order_status_id: 'canceled' }, 'canceled'],
    ['refunded', { is_paid: true, order_status_id: 'refunded' }, 'refunded'],
    ['voided', { is_paid: true, order_status_id: 'void' }, 'void'],
    ['without a status', { is_paid: false }, null],
  ])('passes the status on, and never "paid", when the answer is %s', async (_name, body, word) => {
    order = () => jsonResponse({ order_ref: REF, ...body });
    await call();
    expect(recorded().map((c) => c.args)).toEqual([
      { p_order_id: ORDER_ID, p_pos_status: word, p_paid: false },
    ]);
  });

  it.each([
    ['another order', { order_ref: 'OTHER', is_paid: true, order_status_id: 'ready' }],
    ['empty', null],
  ])('records nothing when the answer is %s', async (_name, body) => {
    order = () => jsonResponse(body);
    expect((await call()).body).toMatchObject({ status: 'ok', paid: 0, moved: 0, notified: 0 });
    expect(recorded()).toEqual([]);
    expect(fetchLog).toHaveLength(1);
  });

  it.each(['preparing', 'ready', 'out_for_delivery', 'delivered', 'cancelled'])(
    'sends the one message the database names: %s',
    async (step) => {
      db.rpcs.record_pos_order_state = () => ({ paid: false, status: step, notify: step });
      expect((await call()).body).toMatchObject({ paid: 0, moved: 1, notified: 1 });
      const sent = fetchLog.filter((c) => c.method === 'POST').map((c) => JSON.parse(c.body!));
      expect(sent).toEqual([{ action: 'order_status', orderId: ORDER_ID, status: step }]);
    },
  );

  it('counts a failed lookup and records nothing', async () => {
    order = () => jsonResponse({ is_paid: true, order_ref: REF }, 500);
    expect((await call()).body).toMatchObject({ paid: 0, failed: 1, linked: 0 });
    expect(recorded()).toEqual([]);
  });

  it('sends no message when nothing changed, or the news is old', async () => {
    db.rpcs.record_pos_order_state = () => ({ paid: false, status: null, notify: null });
    expect((await call()).body).toMatchObject({ paid: 0, moved: 0, notified: 0 });
    db.rpcs.record_pos_order_state = () => ({ paid: true, status: 'delivered', notify: null });
    expect((await call()).body).toMatchObject({ paid: 1, moved: 1, notified: 0 });
    expect(fetchLog.filter((c) => c.method === 'POST')).toEqual([]);
  });

  it('keeps the payment when the message fails', async () => {
    push = () => jsonResponse({ error: 'boom' }, 500);
    expect((await call()).body).toMatchObject({ status: 'ok', paid: 1, notified: 0, failed: 0, linked: 0 });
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

describe('an order whose Create Order answer was lost', () => {
  const unread = { order_id: ORDER_ID, ref: 'LOST0001', lazywait_branch_id: 'b1' };
  const checks = () => db.rpcLog.filter((c) => c.name === 'record_pos_link_check');
  beforeEach(() => {
    db.rpcs.claim_pos_payment_checks = () => [];
    db.rpcs.claim_pos_link_checks = () => [unread];
    db.rpcs.record_pos_link_check = () => 'linked';
    order = () => jsonResponse({ order_ref: 'LOST0001', order_number: '#146', total: 26 });
  });

  it('reads the noted reference once, lets the database decide, and sends nothing', async () => {
    const res = await call();
    expect(res.body).toMatchObject({ status: 'ok', linked: 1 });
    expect(fetchLog.map((c) => c.method)).toEqual(['GET']);
    expect(checks()).toHaveLength(1);
    expect(checks()[0].args).toMatchObject({ p_order_id: ORDER_ID, p_ref: 'LOST0001', p_facts: { number: '#146' } });
  });
  it('records nothing when the lookup fails or answers with another order', async () => {
    order = () => jsonResponse({ errorKey: 'NOT_FOUND' }, 404);
    expect((await call()).body).toMatchObject({ linked: 0 });
    order = () => jsonResponse({ order_ref: 'SOMEONE-ELSE' });
    expect((await call()).body).toMatchObject({ linked: 0 });
    expect(checks()).toHaveLength(0);
  });
});
