import { beforeEach, describe, expect, it, vi } from 'vitest';

import { LIVE_PUBLIC, SECRETS, type FakeMoyasar, type FakePaymentDb } from './__fixtures__/paymentFakes.ts';
import { currentDb, freshRuntime, refundRun } from './__fixtures__/paymentRuntime.ts';

vi.mock('./supabaseClient.ts', () => ({
  adminClient: () => currentDb().client(),
  userClient: () => currentDb().client(),
}));

/**
 * H02 (audit 2026-11-19): when an earlier attempt's outcome is unknown, the
 * worker asks Moyasar before it POSTs again. A lookup that answered 2xx with a
 * body that is not the payment (empty, not JSON, an error object, another
 * payment) used to be read as "nothing refunded" and the refund was POSTed a
 * second time. It must release the row untouched instead.
 *
 * Driven through the REAL payment-refund handler over paymentFakes.ts.
 */

const TRIGGER = 'refund-trigger-fixture';
let db: FakePaymentDb;
let moyasar: FakeMoyasar;

beforeEach(() => {
  ({ db, moyasar } = freshRuntime());
  db.paymentRow(LIVE_PUBLIC, { ...SECRETS, refund_trigger_secret: TRIGGER });
});

function owed(amount = 64): { refundId: string; paymentId: string } {
  const refund = db.refund({ order: { total: amount } });
  const paymentId = String(refund.charge_ref);
  moyasar.payments.set(paymentId, {
    id: paymentId,
    status: 'paid',
    amount: amount * 100,
    currency: 'SAR',
    invoice_id: `inv_${paymentId}`,
    created_at: new Date().toISOString(),
  });
  return { refundId: String(refund.id), paymentId };
}

const refundRow = (id: string) => db.rows('order_refunds').find((r) => r.id === id)!;
const posts = () => moyasar.requests.filter((r) => r.startsWith('POST'));

/** Answer the reconciliation GET with `reply`; everything else behaves normally. */
function lookupReplies(paymentId: string, reply: () => Response) {
  const real = moyasar.fetch;
  moyasar.fetch = async (input, init) => {
    const url = String(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);
    const method = String(init?.method ?? 'GET');
    if (method === 'GET' && url.endsWith(`/v1/payments/${paymentId}`)) {
      moyasar.requests.push(`GET ${new URL(url).pathname}`);
      return reply();
    }
    return real(input, init);
  };
  (globalThis as Record<string, unknown>).fetch = moyasar.fetch;
}

/** First run: the POST goes nowhere, so attempt 1 leaves the row pending and unknown. */
async function firstAttemptWithNoAnswer(refundId: string) {
  moyasar.unreachable = true;
  await refundRun(TRIGGER);
  moyasar.unreachable = false;
  moyasar.requests.length = 0;
  expect(refundRow(refundId)).toMatchObject({ status: 'pending', attempt_count: 1 });
}

const UNREADABLE: Array<[string, () => Response]> = [
  ['an empty body', () => new Response('', { status: 200 })],
  ['a body that is not JSON', () => new Response('<html>ok</html>', { status: 200 })],
  ['JSON null', () => new Response('null', { status: 200 })],
  ['an empty object', () => new Response('{}', { status: 200 })],
  [
    'an error-shaped object',
    () =>
      new Response(JSON.stringify({ type: 'authentication_error', message: 'Invalid credentials' }), {
        status: 200,
      }),
  ],
  ['an array', () => new Response('[]', { status: 200 })],
];

describe('an unreadable reconciliation lookup never permits a second refund', () => {
  for (const [name, reply] of UNREADABLE) {
    it(`releases the row untouched on ${name}`, async () => {
      const r = owed();
      await firstAttemptWithNoAnswer(r.refundId);
      lookupReplies(r.paymentId, reply);

      await refundRun(TRIGGER);

      expect(posts()).toHaveLength(0);
      expect(refundRow(r.refundId)).toMatchObject({
        status: 'pending',
        attempt_count: 2,
        failure_code: 'reconcile_unavailable',
      });
    });
  }

  it('releases the row when the lookup answers for a different payment', async () => {
    const r = owed();
    await firstAttemptWithNoAnswer(r.refundId);
    lookupReplies(
      r.paymentId,
      () =>
        new Response(
          JSON.stringify({ id: 'pay_someone_else', status: 'paid', refunded: 0, refunded_at: null }),
          { status: 200 },
        ),
    );

    await refundRun(TRIGGER);

    expect(posts()).toHaveLength(0);
    expect(refundRow(r.refundId)).toMatchObject({ status: 'pending', failure_code: 'reconcile_unavailable' });
  });

  it('still posts when Moyasar positively reports nothing refunded', async () => {
    const r = owed();
    await firstAttemptWithNoAnswer(r.refundId);

    await refundRun(TRIGGER);

    expect(moyasar.requests[0]).toBe(`GET /v1/payments/${r.paymentId}`);
    expect(posts()).toEqual([`POST /v1/payments/${r.paymentId}/refund`]);
    expect(refundRow(r.refundId)).toMatchObject({ status: 'succeeded', attempt_count: 2 });
  });

  it('settles without posting when Moyasar says the money already moved', async () => {
    const r = owed();
    await firstAttemptWithNoAnswer(r.refundId);
    lookupReplies(
      r.paymentId,
      () =>
        new Response(
          JSON.stringify({
            id: r.paymentId,
            status: 'refunded',
            refunded: 6400,
            refunded_at: '2026-11-29T10:00:00Z',
          }),
          { status: 200 },
        ),
    );

    await refundRun(TRIGGER);

    expect(posts()).toHaveLength(0);
    expect(refundRow(r.refundId)).toMatchObject({ status: 'succeeded' });
  });
});
