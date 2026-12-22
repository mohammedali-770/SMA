import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { LIVE_PUBLIC, SECRETS, type FakeMoyasar, type FakePaymentDb } from './__fixtures__/paymentFakes.ts';
import { call, currentDb, freshRuntime } from './__fixtures__/paymentRuntime.ts';
import { invoicePaymentProcessing, PAYMENT_PROCESSING_WINDOW_MS } from './moyasar.ts';

vi.mock('./supabaseClient.ts', () => ({
  adminClient: () => currentDb().client(),
  userClient: () => currentDb().client(),
}));

/**
 * `processing: true` beside 'pending' (owner, 2026-12-22): the customer closed
 * the app while the payment was going through. The app must wait for it, and
 * must not offer the payment page again. Driven through the real handlers.
 */
const NOW = Date.parse('2026-12-22T06:00:00Z');
const ago = (ms: number) => new Date(NOW - ms).toISOString();

describe('invoicePaymentProcessing', () => {
  const holds = (...payments: Record<string, unknown>[]) => invoicePaymentProcessing({ payments }, NOW);

  it.each(['paid', 'captured', 'authorized', 'PAID'])('%s: yes, however old', (status) => {
    expect(holds({ status, created_at: ago(24 * 60 * 60_000) })).toBe(true);
  });
  it.each(['failed', 'voided', 'refunded'])('%s: no, however new', (status) => {
    expect(holds({ status, created_at: ago(0) })).toBe(false);
  });
  it.each(['initiated', 'a_new_status'])('%s: only inside the window', (status) => {
    expect(holds({ status, created_at: ago(PAYMENT_PROCESSING_WINDOW_MS - 1) })).toBe(true);
    expect(holds({ status, created_at: ago(PAYMENT_PROCESSING_WINDOW_MS) })).toBe(false);
  });
  it('an unreadable age counts as processing: never risk a second charge', () => {
    expect(holds({ status: 'initiated' })).toBe(true);
  });
  it('a declined card followed by a payment under way: yes', () => {
    expect(
      holds({ status: 'failed', created_at: ago(60_000) }, { status: 'initiated', created_at: ago(1_000) }),
    ).toBe(true);
  });
  it('no payments: no', () => {
    expect(holds()).toBe(false);
    expect(invoicePaymentProcessing({}, NOW)).toBe(false);
  });
});

describe('payment-verify says when a payment is being processed', () => {
  let db: FakePaymentDb;
  let moyasar: FakeMoyasar;
  beforeEach(() => {
    ({ db, moyasar } = freshRuntime());
    db.paymentRow(LIVE_PUBLIC, SECRETS);
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    vi.spyOn(console, 'error').mockImplementation(() => {});
  });
  afterEach(() => vi.restoreAllMocks());

  const open = async () => {
    const s = db.session();
    const init = await call('payment-initiate', { checkoutSessionId: s.id, language: 'en' });
    return { id: s.id, invoiceId: String(init.body.invoiceId) };
  };
  const verify = async (id: unknown) => (await call('payment-verify', { checkoutSessionId: id })).body;

  it('nobody has paid: a plain pending, without the field', async () => {
    const s = await open();
    const body = await verify(s.id);
    expect(body.status).toBe('pending');
    expect(body).not.toHaveProperty('processing');
  });

  it('the bank step under way: processing; long abandoned: a plain pending again', async () => {
    const s = await open();
    const p = moyasar.pay(s.invoiceId, 'pay_1', 'initiated');
    p.created_at = new Date().toISOString();
    expect(await verify(s.id)).toMatchObject({ status: 'pending', processing: true });
    p.created_at = new Date(Date.now() - PAYMENT_PROCESSING_WINDOW_MS - 1_000).toISOString();
    const later = await verify(s.id);
    expect(later.status).toBe('pending');
    expect(later).not.toHaveProperty('processing');
  });

  it('captured, but our confirmation failed: processing, then paid on the next check, one order', async () => {
    const s = await open();
    moyasar.pay(s.invoiceId, 'pay_1', 'paid');
    db.failNext('rpc.finalize_checkout_session', { message: 'connection reset', code: '08006' });
    expect(await verify(s.id)).toMatchObject({ status: 'pending', processing: true });
    expect(db.rows('orders')).toHaveLength(0);
    const paid = await verify(s.id);
    expect(paid).toMatchObject({ status: 'paid', orderId: db.rows('orders')[0].id });
    expect(paid).not.toHaveProperty('processing');
    expect(db.rows('orders')).toHaveLength(1);
  });

  it('a payment that went through while the app was closed: paid with its order', async () => {
    const s = await open();
    moyasar.pay(s.invoiceId, 'pay_1', 'initiated').created_at = new Date().toISOString();
    expect((await verify(s.id)).processing).toBe(true);
    moyasar.settle('pay_1');
    expect(await verify(s.id)).toMatchObject({ status: 'paid', orderId: db.rows('orders')[0].id });
  });

  it('a declined card is not processing', async () => {
    const s = await open();
    moyasar.pay(s.invoiceId, 'pay_1', 'failed').created_at = new Date().toISOString();
    expect(await verify(s.id)).not.toHaveProperty('processing');
  });
});
