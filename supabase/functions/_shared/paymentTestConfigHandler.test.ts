import { beforeEach, describe, expect, it, vi } from 'vitest';

import { caller, fetchLog, jsonResponse, resetCaller, send, stubFetch } from './__fixtures__/callerFakes.ts';
import { freshDb, loadHandler, type FakeDb, type Row } from './__fixtures__/handlerFakes.ts';
import { basicAuthHeader } from './moyasar.ts';

/**
 * payment-test-config, driven through the REAL handler (audit F-DYN-deno-001).
 * adminAuthWiring.test.ts pins the source text of the gate and the Moyasar
 * surface (CLAUDE.md section 6); this runs it.
 *
 * NO PAYMENT PROVIDER IS CALLED. Moyasar is a stub behind `fetch` that answers
 * only the requests a case expects, and any other request throws. Every key is
 * an obvious fixture.
 *
 * What is pinned:
 *  - the admin gate (role AND is_admin(), i.e. AAL2) runs before any action, so
 *    a refused caller reaches no Moyasar request and no payment row;
 *  - the TEST-mode guard on the sandbox invoice: it runs only on an enabled
 *    Moyasar row in TEST mode holding an `sk_test_` key, and in every other
 *    state refuses before any request leaves; the invoice it creates is 1 SAR,
 *    linked to no order, and touches no table;
 *  - `test_checkout_result` reads with the TEST key whatever the mode, and
 *    reports only an admin test invoice;
 *  - `verify_order` cannot force an order paid: an unsettled invoice reads as
 *    pending and nothing is confirmed;
 *  - `status` never returns a secret.
 */

/** The service-role client plus `.or()`, which handlerFakes.ts does not model. */
vi.mock('./supabaseClient.ts', async () => {
  const fakes = await import('./__fixtures__/callerFakes.ts');
  const base = fakes.supabaseClientMock();
  return {
    ...base,
    adminClient: () => {
      const client = base.adminClient();
      return {
        ...client,
        from: (table: string) => {
          const q = client.from(table) as unknown as Record<string, unknown>;
          // Only NOT_A_DUPLICATE_FILTER is ever passed; rows here carry no
          // failure_code, so every row matches it.
          q.or = (expr: string) => {
            if (!expr.startsWith('failure_code.is.null,')) throw new Error(`or(${expr}) not modelled`);
            return q;
          };
          // `.neq()`, used by the verifier's guarded bookkeeping writes. The
          // fake Query keeps its filters in a (TypeScript-private) array.
          q.neq = (col: string, val: unknown) => {
            (q.filters as Array<(r: Row) => boolean>).push(
              (r) => r[col] != null && String(r[col]) !== String(val),
            );
            return q;
          };
          return q;
        },
      };
    },
  };
});

const TEST_KEY = 'sk_test_fixture0000';
const LIVE_KEY = 'sk_live_fixture0000';
const API = 'https://api.moyasar.com/v1';

let db: FakeDb;
let moyasar: Record<string, () => Response>;

function paymentRow(over: { enabled?: boolean; provider?: string; mode?: string; secret?: Row } = {}) {
  const rows = db.rows('integration_settings');
  rows.length = 0;
  rows.push({
    provider_type: 'payment',
    enabled: over.enabled ?? true,
    provider_name: over.provider ?? 'moyasar',
    public_config: { mode: over.mode ?? 'test', currency: 'SAR' },
    secret_config: over.secret ?? {
      moyasar_test_secret_key: TEST_KEY,
      moyasar_live_secret_key: LIVE_KEY,
      moyasar_webhook_secret_token: 'whsec_fixture0000',
    },
  });
}

beforeEach(() => {
  db = freshDb({ SUPABASE_URL: 'https://project.example' });
  resetCaller({ user: { id: 'admin-1' }, isAdmin: true });
  db.rows('profiles').push({ id: 'admin-1', role: 'admin' });
  paymentRow();
  moyasar = {};
  stubFetch((c) => moyasar[`${c.method} ${c.url}`]?.());
});

const handler = () => loadHandler('payment-test-config', () => import('../payment-test-config/index.ts'));

async function call(body: unknown, opts: Parameters<typeof send>[2] = {}) {
  return send(await handler(), 'payment-test-config', { auth: 'Bearer admin-jwt', body, ...opts });
}

/** Nothing reached Moyasar and no payment state was read into a write. */
function expectNoProviderCall() {
  expect(fetchLog).toHaveLength(0);
  expect(db.rpcLog).toHaveLength(0);
  expect(db.writes).toHaveLength(0);
}

describe('payment-test-config admin gate', () => {
  const ACTIONS = ['test_checkout', 'test_connection', 'verify_order', 'test_checkout_result', 'status'];

  it('refuses any method but POST', async () => {
    expect((await call(undefined, { method: 'GET' })).status).toBe(405);
    expectNoProviderCall();
  });

  it('refuses a request with no Authorization header', async () => {
    expect((await call({ action: 'test_checkout' }, { auth: undefined })).status).toBe(401);
    expectNoProviderCall();
  });

  it('refuses a token that resolves to no user', async () => {
    caller.user = null;
    expect((await call({ action: 'test_checkout' })).status).toBe(401);
    expectNoProviderCall();
  });

  it('refuses a non-admin on every action', async () => {
    db.rows('profiles')[0].role = 'accountant';
    caller.isAdmin = false;
    for (const action of ACTIONS) {
      const res = await call({ action, orderId: 'order-1', invoiceId: 'inv_fixture' });
      expect(res.status).toBe(403);
      expect(res.body.code).toBe('forbidden');
    }
    expectNoProviderCall();
  });

  it('refuses an administrator without AAL2 on every action', async () => {
    caller.isAdmin = false;
    for (const action of ACTIONS) {
      const res = await call({ action, orderId: 'order-1', invoiceId: 'inv_fixture' });
      expect(res.status).toBe(403);
      expect(res.body.code).toBe('mfa_required');
    }
    expectNoProviderCall();
  });

  it('fails closed with 500 when is_admin() errors', async () => {
    caller.isAdminError = { message: 'boom' };
    expect((await call({ action: 'test_checkout' })).status).toBe(500);
    expectNoProviderCall();
  });
});

describe('payment-test-config test_checkout: the TEST-mode guard', () => {
  it('refuses in LIVE mode, even with a valid test key in its slot', async () => {
    paymentRow({ mode: 'live' });
    const res = await call({ action: 'test_checkout' });
    expect(res.body).toEqual({ ok: false, message: 'Admin test checkout is only available in TEST mode.' });
    expectNoProviderCall();
  });

  it('refuses on a disabled row, and on a row that is not Moyasar', async () => {
    paymentRow({ enabled: false });
    expect((await call({ action: 'test_checkout' })).body).toEqual({
      ok: false,
      message: 'Enable Moyasar first.',
    });
    paymentRow({ provider: 'tap' });
    expect((await call({ action: 'test_checkout' })).body.ok).toBe(false);
    expectNoProviderCall();
  });

  it('refuses when the test slot holds a LIVE key, which would charge a real card', async () => {
    paymentRow({ secret: { moyasar_test_secret_key: LIVE_KEY } });
    const res = await call({ action: 'test_checkout' });
    expect(res.body).toEqual({
      ok: false,
      message: 'The test slot does not hold an sk_test_ key. Refusing to run.',
    });
    expectNoProviderCall();
  });

  it('refuses when no test key is set', async () => {
    paymentRow({ secret: { moyasar_live_secret_key: LIVE_KEY } });
    expect((await call({ action: 'test_checkout' })).body).toEqual({
      ok: false,
      message: 'Test secret key is not set.',
    });
    expectNoProviderCall();
  });

  it('creates one 1 SAR invoice with the TEST key, linked to no order and touching no table', async () => {
    moyasar[`POST ${API}/invoices`] = () =>
      jsonResponse({ id: 'inv_fixture', url: 'https://checkout.moyasar.com/invoices/inv_fixture' }, 201);
    const res = await call({ action: 'test_checkout' });
    expect(res.body).toEqual({
      ok: true,
      invoiceId: 'inv_fixture',
      chargeId: 'inv_fixture',
      checkoutUrl: 'https://checkout.moyasar.com/invoices/inv_fixture',
      mode: 'test',
    });
    expect(fetchLog).toHaveLength(1);
    expect(fetchLog[0].headers.authorization).toBe(basicAuthHeader(TEST_KEY));
    const invoice = JSON.parse(String(fetchLog[0].body));
    expect(invoice.amount).toBe(100);
    expect(invoice.currency).toBe('SAR');
    expect(invoice.metadata).toMatchObject({ purpose: 'admin_test' });
    expect(invoice.success_url).toBe('https://project.example/functions/v1/payment-admin-test-return');
    expect(res.text).not.toContain(TEST_KEY);
    expect(db.rpcLog).toHaveLength(0);
    expect(db.writes).toHaveLength(0);
  });

  it('reports a refused invoice by Moyasar’s type and message only', async () => {
    moyasar[`POST ${API}/invoices`] = () =>
      jsonResponse({ type: 'invalid_request_error', message: 'Amount is invalid' }, 400);
    const res = await call({ action: 'test_checkout' });
    expect(res.body).toMatchObject({
      ok: false,
      providerErrorCode: 'invalid_request_error',
      httpStatus: 400,
    });
    expect(res.text).not.toContain(TEST_KEY);
  });
});

describe('payment-test-config test_connection', () => {
  it('refuses a key in the wrong slot without calling Moyasar', async () => {
    paymentRow({ mode: 'live', secret: { moyasar_live_secret_key: TEST_KEY } });
    const res = await call({ action: 'test_connection' });
    expect(res.body.ok).toBe(false);
    expect(res.body.message).toContain('not an sk_live_ key');
    expectNoProviderCall();
  });

  it('reads a non-existent payment with the selected key and creates nothing', async () => {
    moyasar[`GET ${API}/payments/00000000-0000-4000-8000-000000000000`] = () =>
      jsonResponse({ type: 'record_not_found' }, 404);
    const res = await call({ action: 'test_connection' });
    expect(res.body).toEqual({ ok: true, message: 'Moyasar accepted the test key. Connection OK.' });
    expect(fetchLog).toHaveLength(1);
    expect(fetchLog[0].headers.authorization).toBe(basicAuthHeader(TEST_KEY));
  });

  it('reports a rejected key', async () => {
    moyasar[`GET ${API}/payments/00000000-0000-4000-8000-000000000000`] = () =>
      jsonResponse({ type: 'authentication_error', message: 'Invalid authorization credentials' }, 401);
    expect((await call({ action: 'test_connection' })).body.ok).toBe(false);
  });
});

describe('payment-test-config test_checkout_result is display only', () => {
  it('reads with the TEST key even in LIVE mode, and reports an admin test invoice', async () => {
    paymentRow({ mode: 'live' });
    moyasar[`GET ${API}/invoices/inv_fixture`] = () =>
      jsonResponse({
        id: 'inv_fixture',
        status: 'paid',
        amount: 100,
        currency: 'SAR',
        metadata: { purpose: 'admin_test' },
      });
    const res = await call({ action: 'test_checkout_result', invoiceId: 'inv_fixture' });
    expect(res.body).toMatchObject({ ok: true, invoiceId: 'inv_fixture', status: 'paid', mode: 'test' });
    expect(fetchLog[0].headers.authorization).toBe(basicAuthHeader(TEST_KEY));
    expect(db.rpcLog).toHaveLength(0);
    expect(db.writes).toHaveLength(0);
  });

  it('refuses to report an invoice that is not an admin test invoice', async () => {
    moyasar[`GET ${API}/invoices/inv_order`] = () =>
      jsonResponse({
        id: 'inv_order',
        status: 'paid',
        amount: 4500,
        currency: 'SAR',
        metadata: { order_id: 'o-1' },
      });
    const res = await call({ action: 'test_checkout_result', invoiceId: 'inv_order' });
    expect(res.body).toEqual({ ok: false, message: 'That invoice is not an admin test invoice.' });
    expect(res.text).not.toContain('4500');
    expect(db.writes).toHaveLength(0);
  });

  it('requires an invoice id', async () => {
    expect((await call({ action: 'test_checkout_result' })).body.ok).toBe(false);
    expectNoProviderCall();
  });
});

describe('payment-test-config verify_order cannot force an order paid', () => {
  it('requires an order id', async () => {
    expect((await call({ action: 'verify_order' })).body).toEqual({
      status: 'error',
      message: 'orderId is required',
    });
    expectNoProviderCall();
  });

  it('an order with no Moyasar attempt is pending; a Tap-era attempt is named as unsupported', async () => {
    expect((await call({ action: 'verify_order', orderId: 'order-1' })).body.status).toBe('pending');
    db.rows('payment_records').push({
      order_id: 'order-1',
      provider: 'tap',
      created_at: '2026-07-01T00:00:00Z',
    });
    const res = await call({ action: 'verify_order', orderId: 'order-1' });
    expect(res.body.status).toBe('unavailable');
    expect(res.body.message).toContain('tap');
    expectNoProviderCall();
  });

  it('an unsettled invoice reads as pending, and nothing is confirmed', async () => {
    db.rows('payment_records').push({
      id: 'attempt-1',
      order_id: 'order-1',
      provider: 'moyasar',
      provider_checkout_ref: 'inv_live_fixture',
      provider_ref: null,
      amount: 45,
      currency: 'SAR',
      mode: 'live',
      status: 'initiated',
      created_at: '2026-12-01T00:00:00Z',
    });
    moyasar[`GET ${API}/invoices/inv_live_fixture`] = () =>
      jsonResponse({
        id: 'inv_live_fixture',
        status: 'initiated',
        amount: 4500,
        currency: 'SAR',
        payments: [],
      });
    const res = await call({ action: 'verify_order', orderId: 'order-1' });
    expect(res.body.status).toBe('pending');
    expect(fetchLog).toHaveLength(1);
    expect(fetchLog[0].headers.authorization).toBe(basicAuthHeader(LIVE_KEY));
    expect(db.rpcLog.map((r) => r.name)).not.toContain('confirm_order_payment');
    expect(db.writes.some((w) => w.patch.status === 'paid')).toBe(false);
  });
});

describe('payment-test-config status', () => {
  it('reports readiness booleans and never a key', async () => {
    const res = await call({ action: 'status' });
    expect(res.body).toMatchObject({
      status: 'ok',
      provider: 'moyasar',
      enabled: true,
      mode: 'test',
      test_key_set: true,
      live_key_set: true,
      key_prefix_ok: true,
      webhook_secret_set: true,
      config_ok: true,
    });
    for (const secret of [TEST_KEY, LIVE_KEY, 'whsec_fixture0000']) expect(res.text).not.toContain(secret);
    expectNoProviderCall();
  });

  it('a malformed body is read as no action, which is status', async () => {
    const res = await call(undefined, { rawBody: '{bad' });
    expect(res.body.status).toBe('ok');
    expectNoProviderCall();
  });
});
