import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { LIVE_PUBLIC, SECRETS, type FakeMoyasar, type FakePaymentDb } from './__fixtures__/paymentFakes.ts';
import { call, currentDb, freshRuntime, webhook } from './__fixtures__/paymentRuntime.ts';
import { siblingInvoiceReadFailure } from './moyasarVerify.ts';

vi.mock('./supabaseClient.ts', () => ({
  adminClient: () => currentDb().client(),
  userClient: () => currentDb().client(),
}));

/**
 * Audit F-DELTA-07-001 and F-DELTA-07-003.
 *
 * A payment on a sibling invoice (one no attempt stores, but created for an
 * attempt, carrying its reference_transaction) is adopted by reading the
 * invoice with our secret key. A read that FAILED was sorted into only two
 * answers: no answer or a 5xx asked Moyasar to deliver again, and everything
 * else, a 401 (which is how the Allowed IPs list refuses a call), 403, 408 or
 * 429 included, was read as "no such invoice". The webhook then acknowledged
 * the delivery as an unknown payment and Moyasar stopped redelivering, so a
 * customer who had paid was charged and got no order.
 *
 * Only a 404 says the invoice does not exist. Every other failure is "could not
 * find out" and must answer 503.
 *
 * Driven through the REAL payment-initiate and payment-webhook handlers over
 * paymentFakes.ts, with the invoice GET replaced where a case needs it.
 */

let db: FakePaymentDb;
let moyasar: FakeMoyasar;

beforeEach(() => {
  ({ db, moyasar } = freshRuntime());
  db.paymentRow(LIVE_PUBLIC, SECRETS);
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

/** An invoice carrying an attempt's reference_transaction that the attempt does not store. */
async function siblingInvoice(): Promise<{ session: Record<string, unknown>; sibling: string }> {
  const session = db.session();
  const init = await call('payment-initiate', { checkoutSessionId: session.id, language: 'en' });
  expect(init.status).toBe(200);
  const created = await moyasar.fetch('https://api.moyasar.com/v1/invoices', {
    method: 'POST',
    body: JSON.stringify(moyasar.posts[0]),
  });
  return { session, sibling: String(((await created.json()) as { id: string }).id) };
}

/** Replace what `GET /v1/invoices/{id}` answers; everything else reaches the fake Moyasar. */
function invoiceReadAnswers(invoiceId: string, answer: () => Response | Promise<Response>) {
  const inner = moyasar.fetch;
  (globalThis as Record<string, unknown>).fetch = async (
    input: string | URL | Request,
    init: RequestInit = {},
  ) => {
    const url = new URL(typeof input === 'string' ? input : input instanceof URL ? input.href : input.url);
    if (
      url.pathname === `/v1/invoices/${invoiceId}` &&
      String(init.method ?? 'GET').toUpperCase() === 'GET'
    ) {
      return answer();
    }
    return inner(input, init);
  };
}

const json = (status: number, body: unknown) =>
  new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });

const unknownPaymentLogs = () =>
  db.rows('integration_sync_logs').filter((l) => l.error === 'unknown payment');

describe('siblingInvoiceReadFailure', () => {
  it('says "no such invoice" only for a 404', () => {
    expect(siblingInvoiceReadFailure(404)).toBe('none');
  });

  it('asks for a retry for every other failure', () => {
    for (const status of [0, 400, 401, 403, 408, 409, 410, 422, 429, 500, 502, 503, 504]) {
      expect(siblingInvoiceReadFailure(status)).toBe('retry');
    }
  });
});

describe('a failed read of the sibling invoice asks Moyasar to deliver again', () => {
  const FAILURES: Array<[string, () => Response | Promise<Response>]> = [
    [
      '401 from the Allowed IPs list',
      () =>
        json(401, {
          type: 'authentication_error',
          message: 'This IP Address is not whitelisted to do this operation',
        }),
    ],
    ['401 for a rejected key', () => json(401, { type: 'authentication_error', message: 'Invalid key' })],
    ['403', () => json(403, { type: 'forbidden', message: 'Forbidden' })],
    ['408', () => json(408, { type: 'timeout', message: 'Request timeout' })],
    ['429', () => json(429, { type: 'rate_limit_error', message: 'Too many requests' })],
    ['500', () => json(500, { type: 'api_error', message: 'Something went wrong' })],
    ['502', () => new Response('<html>bad gateway</html>', { status: 502 })],
    ['503', () => json(503, {})],
    [
      'no answer at all',
      () => {
        throw new TypeError('connection reset');
      },
    ],
  ];

  for (const [name, answer] of FAILURES) {
    it(`on ${name}: 503, no order, nothing written, no "unknown payment"`, async () => {
      const { session, sibling } = await siblingInvoice();
      const before = JSON.stringify(db.attempts({ checkout_session_id: session.id })[0]);
      const payment = moyasar.pay(sibling, 'pay_sibling_refused', 'paid');
      invoiceReadAnswers(sibling, answer);

      const res = await webhook(payment);

      expect(res.status).toBe(503);
      expect(res.body).toMatchObject({ status: 'retry', reason: 'could not read invoice' });
      expect(db.rows('orders')).toHaveLength(0);
      expect(unknownPaymentLogs()).toHaveLength(0);
      expect(JSON.stringify(db.attempts({ checkout_session_id: session.id })[0])).toBe(before);
    });
  }

  it('and the redelivery, once the read works again, confirms the payment', async () => {
    const { session, sibling } = await siblingInvoice();
    const payment = moyasar.pay(sibling, 'pay_sibling_later', 'paid');
    const working = globalThis.fetch;
    invoiceReadAnswers(sibling, () => json(429, { type: 'rate_limit_error', message: 'Too many requests' }));
    expect((await webhook(payment)).status).toBe(503);
    expect(db.rows('orders')).toHaveLength(0);

    (globalThis as Record<string, unknown>).fetch = working;
    const again = await webhook(payment);

    expect(again.body).toMatchObject({ status: 'paid' });
    expect(db.rows('checkout_sessions').find((r) => r.id === session.id)!.order_id).not.toBeNull();
    expect(db.rows('orders')).toHaveLength(1);
  });

  it('a 404, which says there is no such invoice, is still acknowledged as an unknown payment', async () => {
    const { sibling } = await siblingInvoice();
    const payment = moyasar.pay(sibling, 'pay_sibling_gone', 'paid');
    moyasar.invoices.delete(sibling);

    const res = await webhook(payment);

    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'acknowledged', reason: 'unknown payment' });
    expect(db.rows('orders')).toHaveLength(0);
    expect(unknownPaymentLogs()).toHaveLength(1);
  });
});

/**
 * F-DELTA-07-003: every refusal in the lookup guards money, and five of them
 * could be deleted with every test staying green. Each case below changes ONE
 * thing about an otherwise adoptable sibling and asserts the payment is NOT
 * adopted: acknowledged as an unknown payment, no order, the attempt untouched.
 */
describe('a sibling invoice is adopted only when every check holds', () => {
  async function refused(prepare: (ctx: { session: Record<string, unknown>; sibling: string }) => void) {
    const ctx = await siblingInvoice();
    prepare(ctx);
    const before = JSON.stringify(db.attempts({ checkout_session_id: ctx.session.id })[0]);
    const res = await webhook(moyasar.pay(ctx.sibling, 'pay_sibling_guard', 'paid'));
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ status: 'acknowledged', reason: 'unknown payment' });
    expect(db.rows('orders')).toHaveLength(0);
    expect(JSON.stringify(db.attempts({ checkout_session_id: ctx.session.id })[0])).toBe(before);
  }

  it('refuses an invoice whose body names a different id', async () => {
    await refused(({ sibling }) => {
      const body = { ...moyasar.invoices.get(sibling)!, id: 'inv_someone_else' };
      invoiceReadAnswers(sibling, () => json(200, body));
    });
  });

  it('refuses an invoice with no reference_transaction', async () => {
    await refused(({ session, sibling }) => {
      moyasar.invoices.get(sibling)!.metadata = {};
      // A row with an EMPTY reference must not be matched by it.
      const [attempt] = db.attempts({ checkout_session_id: session.id });
      db.insertRow('payment_records', {
        provider: 'moyasar',
        reference_transaction: '',
        amount: attempt.amount,
        currency: attempt.currency,
        mode: attempt.mode,
        checkout_session_id: session.id,
      });
    });
  });

  it('refuses an invoice whose reference matches no attempt', async () => {
    await refused(({ sibling }) => {
      moyasar.invoices.get(sibling)!.metadata = { reference_transaction: 'sm_nobody' };
    });
  });

  it('refuses a reference shared by two attempts', async () => {
    await refused(({ session }) => {
      const [attempt] = db.attempts({ checkout_session_id: session.id });
      db.insertRow('payment_records', {
        provider: 'moyasar',
        reference_transaction: attempt.reference_transaction,
        amount: attempt.amount,
        currency: attempt.currency,
        mode: attempt.mode,
        checkout_session_id: session.id,
      });
    });
  });

  it('refuses an invoice in a different currency than the attempt', async () => {
    await refused(({ sibling }) => {
      moyasar.invoices.get(sibling)!.currency = 'USD';
    });
  });

  it('refuses an invoice for a different amount than the attempt', async () => {
    await refused(({ sibling }) => {
      moyasar.invoices.get(sibling)!.amount = 100;
    });
  });

  it('refuses an attempt opened in the other mode', async () => {
    await refused(({ session }) => {
      db.attempts({ checkout_session_id: session.id })[0].mode = 'test';
    });
  });

  it('is not made ambiguous by a recorded duplicate that carries the same reference', async () => {
    const { session, sibling } = await siblingInvoice();
    const [attempt] = db.attempts({ checkout_session_id: session.id });
    db.insertRow('payment_records', {
      provider: 'moyasar',
      reference_transaction: attempt.reference_transaction,
      amount: attempt.amount,
      currency: attempt.currency,
      mode: attempt.mode,
      status: 'failed',
      failure_code: 'duplicate_payment',
    });

    // A payment that did not settle: answered "not settled" only once the
    // attempt has been FOUND, so this shows the duplicate row did not hide it.
    const res = await webhook(moyasar.pay(sibling, 'pay_sibling_dup', 'failed'), 'payment_failed');

    expect(res.body).toMatchObject({ status: 'acknowledged', reason: 'sibling invoice payment not settled' });
    expect(unknownPaymentLogs()).toHaveLength(0);
  });
});
