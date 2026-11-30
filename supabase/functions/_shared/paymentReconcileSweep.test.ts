import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { LIVE_PUBLIC, SECRETS, type FakeMoyasar, type FakePaymentDb } from './__fixtures__/paymentFakes.ts';
import { call, currentDb, freshRuntime, reconcileRun } from './__fixtures__/paymentRuntime.ts';

vi.mock('./supabaseClient.ts', () => ({
  adminClient: () => currentDb().client(),
  userClient: () => currentDb().client(),
}));

/**
 * Audit H03 (F-X09-001): a captured payment nobody confirmed.
 *
 * Driven through the REAL payment-initiate and payment-reconcile handlers over
 * paymentFakes.ts. The fake claim models claim_payment_reconcile_batch
 * (20261202120000); the SQL itself is proven by
 * supabase/tests/payment_reconcile_sweep_test.sql.
 *
 * "Captured nobody confirmed" is built the way production builds it: the
 * customer opens a checkout (payment-initiate creates the attempt and the
 * invoice), pays at Moyasar, and no webhook is delivered and the app never calls
 * payment-verify. The attempt is then aged by moving its created_at back.
 */

const TRIGGER = 'reconcile-trigger-fixture';
const MIN = 60_000;
let db: FakePaymentDb;
let moyasar: FakeMoyasar;

beforeEach(() => {
  ({ db, moyasar } = freshRuntime());
  db.paymentRow(LIVE_PUBLIC, { ...SECRETS, reconcile_trigger_secret: TRIGGER });
  vi.spyOn(console, 'warn').mockImplementation(() => {});
  vi.spyOn(console, 'error').mockImplementation(() => {});
  vi.spyOn(console, 'log').mockImplementation(() => {});
});
afterEach(() => vi.restoreAllMocks());

interface Captured {
  session: Record<string, unknown>;
  attempt: Record<string, unknown>;
  invoiceId: string;
  paymentId: string;
}

/** A checkout the customer paid at Moyasar, `ageMin` minutes ago, with no webhook and no verify. */
async function paidAtMoyasar(ageMin: number, paymentId = 'pay_cap_1'): Promise<Captured> {
  const session = db.session();
  const init = await call('payment-initiate', { checkoutSessionId: session.id, language: 'en' });
  expect(init.status).toBe(200);
  const attempt = db.attempts({ checkout_session_id: session.id, provider: 'moyasar' })[0];
  const invoiceId = String(attempt.provider_checkout_ref);
  moyasar.pay(invoiceId, paymentId, 'paid');
  age(attempt, ageMin);
  return { session, attempt, invoiceId, paymentId };
}

/**
 * Move an attempt back in time. payment-initiate stamps last_verified_at when it
 * creates the invoice, so that moves with the creation time: the attempt was
 * last looked at when it was opened.
 */
function age(attempt: Record<string, unknown>, ageMin: number) {
  const at = new Date(Date.now() - ageMin * MIN).toISOString();
  attempt.created_at = at;
  if (attempt.last_verified_at != null) attempt.last_verified_at = at;
}

const orders = () => db.rows('orders').length;
const syncLogs = () => db.rows('integration_sync_logs');
/** Writes to Moyasar made after `from` requests (the setup's own invoice create is before it). */
const writesSince = (from: number) =>
  moyasar.requests.slice(from).filter((r) => r.startsWith('POST') || r.startsWith('PUT'));

describe('the sweep confirms a captured payment the webhook never delivered', () => {
  it('creates the paid order exactly as the webhook would, and the checkout key is released with it', async () => {
    const c = await paidAtMoyasar(20);
    const before = orders();

    const run = await reconcileRun(TRIGGER);

    expect(run.status).toBe(200);
    expect(run.body.dry_run).toBe(false);
    expect(run.body.counts).toMatchObject({ claimed: 1, confirm: 1 });
    expect(orders()).toBe(before + 1);
    const session = db.rows('checkout_sessions').find((s) => s.id === c.session.id)!;
    expect(session.status).toBe('consumed');
    expect(session.order_id).not.toBeNull();
    const attempt = db.rows('payment_records').find((r) => r.id === c.attempt.id)!;
    expect(attempt.status).toBe('paid');
    expect(attempt.provider_ref).toBe(c.paymentId);
  });

  it('is idempotent: a second run, and a webhook after it, make no second order', async () => {
    await paidAtMoyasar(20);
    await reconcileRun(TRIGGER);
    const after = orders();
    const again = await reconcileRun(TRIGGER);
    expect(again.body.counts.claimed).toBe(0);
    expect(orders()).toBe(after);
  });

  it('confirms a stamped attempt whose finalize failed once (the captured, unfinalised shape)', async () => {
    const c = await paidAtMoyasar(20);
    c.attempt.provider_ref = c.paymentId; // stamped by the webhook that then failed to finalize
    const run = await reconcileRun(TRIGGER);
    expect(run.body.counts).toMatchObject({ claimed: 1, confirm: 1 });
    expect(db.rows('payment_records').find((r) => r.id === c.attempt.id)!.status).toBe('paid');
  });
});

describe('a dry run reads and reports and writes nothing', () => {
  it.each([
    ['no body', undefined],
    ['an empty body', {}],
    ['dry_run:true', { dry_run: true }],
    ['a string "false"', { dry_run: 'false' }],
  ])('%s', async (_label, body) => {
    const c = await paidAtMoyasar(20);
    const before = JSON.stringify(db.tables);

    const run = await reconcileRun(TRIGGER, body);

    expect(run.status).toBe(200);
    expect(run.body.dry_run).toBe(true);
    expect(run.body.items).toEqual([expect.objectContaining({ action: 'confirm', stamped: false })]);
    // not even the claim's throttle touch: the whole database is unchanged
    expect(JSON.stringify(db.tables)).toBe(before);
    expect(orders()).toBe(0);
    expect(db.rows('payment_records').find((r) => r.id === c.attempt.id)!.status).toBe('initiated');
  });

  it('reports what a live run would do, so the same attempt confirms on the next live run', async () => {
    await paidAtMoyasar(20);
    await reconcileRun(TRIGGER, {});
    expect(orders()).toBe(0);
    await reconcileRun(TRIGGER, { dry_run: false });
    expect(orders()).toBe(1);
  });
});

describe('it never confirms a payment found after the window', () => {
  it('flags it instead: the R17 log row, the payment id stamped on the attempt, no order, no refund', async () => {
    const c = await paidAtMoyasar(5 * 60);
    const requestsBefore = moyasar.requests.length;

    const run = await reconcileRun(TRIGGER);

    expect(run.body.counts).toMatchObject({ claimed: 1, flag_late: 1, confirm: 0 });
    expect(orders()).toBe(0);
    const attempt = db.rows('payment_records').find((r) => r.id === c.attempt.id)!;
    expect(attempt.status).toBe('initiated');
    expect(attempt.provider_ref).toBe(c.paymentId);
    const logs = syncLogs();
    expect(logs).toHaveLength(1);
    expect(logs[0]).toMatchObject({
      provider: 'moyasar',
      status: 'failed',
      error: 'finalize_failed',
      direction: 'webhook',
      order_id: null,
    });
    expect((logs[0].request as Record<string, unknown>).payment_id).toBe(c.paymentId);
    // it asked Moyasar to read and nothing else: no refund, no cancel, no invoice
    expect(writesSince(requestsBefore)).toEqual([]);
    expect(moyasar.requests.slice(requestsBefore).length).toBeGreaterThan(0);
  });

  it('keeps the cart blocked and the money visible until a person decides', async () => {
    await paidAtMoyasar(5 * 60);
    await reconcileRun(TRIGGER);
    // an administrator's Re-verify is the path that confirms it, and it still works
    expect(orders()).toBe(0);
    const attempt = db.rows('payment_records')[0];
    expect(attempt.status).toBe('initiated');
    expect(attempt.provider_ref).not.toBeNull();
  });

  it('a log failure does not stamp: visibility first, so a stamp is never invisible', async () => {
    const c = await paidAtMoyasar(5 * 60);
    db.failNext('integration_sync_logs.insert');
    const run = await reconcileRun(TRIGGER);
    expect(run.body.items[0].note).toBe('log_failed');
    expect(db.rows('payment_records').find((r) => r.id === c.attempt.id)!.provider_ref).toBeNull();
  });
});

describe('what is left alone', () => {
  it('an attempt Moyasar closed with nothing settled is closed, never confirmed', async () => {
    const c = await paidAtMoyasar(20, 'pay_unused');
    // undo the payment: the invoice simply expired
    const inv = moyasar.invoices.get(c.invoiceId)!;
    inv.payments = [];
    inv.status = 'expired';

    const run = await reconcileRun(TRIGGER);

    expect(run.body.counts).toMatchObject({ claimed: 1, close: 1, confirm: 0 });
    expect(orders()).toBe(0);
    const attempt = db.rows('payment_records').find((r) => r.id === c.attempt.id)!;
    expect(attempt.status).toBe('failed');
    expect(attempt.failure_code).toBe('invoice_expired');
  });

  it('an open invoice with nothing paid is left as it is', async () => {
    const session = db.session();
    await call('payment-initiate', { checkoutSessionId: session.id, language: 'en' });
    const attempt = db.attempts({ checkout_session_id: session.id, provider: 'moyasar' })[0];
    age(attempt, 20);

    const run = await reconcileRun(TRIGGER);

    expect(run.body.counts).toMatchObject({ claimed: 1, wait: 1 });
    expect(attempt.status).toBe('initiated');
    expect(orders()).toBe(0);
  });

  it('an invoice that cannot be read is neither closed nor confirmed nor flagged', async () => {
    const c = await paidAtMoyasar(20);
    moyasar.unreachable = true;

    const run = await reconcileRun(TRIGGER);

    expect(run.body.counts).toMatchObject({ claimed: 1, unreadable: 1 });
    expect(orders()).toBe(0);
    expect(db.rows('payment_records').find((r) => r.id === c.attempt.id)!.status).toBe('initiated');
    expect(syncLogs()).toHaveLength(0);
  });

  it('an attempt younger than five minutes is a payment in flight: not examined', async () => {
    await paidAtMoyasar(2);
    const run = await reconcileRun(TRIGGER);
    expect(run.body.counts.claimed).toBe(0);
    expect(orders()).toBe(0);
  });

  it('an unstamped attempt older than a day is not examined; a stamped one still is', async () => {
    const old = await paidAtMoyasar(30 * 60);
    const run = await reconcileRun(TRIGGER);
    expect(run.body.counts.claimed).toBe(0);
    old.attempt.provider_ref = old.paymentId;
    const run2 = await reconcileRun(TRIGGER);
    expect(run2.body.counts).toMatchObject({ claimed: 1, flag_late: 1 });
  });

  it('a recorded duplicate is a refund record, not an attempt', async () => {
    const c = await paidAtMoyasar(20);
    c.attempt.failure_code = 'duplicate_payment';
    const run = await reconcileRun(TRIGGER);
    expect(run.body.counts.claimed).toBe(0);
    expect(orders()).toBe(0);
  });

  it("an attempt opened in the other mode is not this sweep's business", async () => {
    const c = await paidAtMoyasar(20);
    c.attempt.mode = 'test';
    const run = await reconcileRun(TRIGGER);
    expect(run.body.counts.claimed).toBe(0);
    expect(orders()).toBe(0);
  });

  it('an attempt whose mode has no key is skipped and counted, not guessed at', async () => {
    const c = await paidAtMoyasar(20);
    db.paymentRow(LIVE_PUBLIC, {
      reconcile_trigger_secret: TRIGGER,
      moyasar_test_secret_key: 'sk_test_fixture',
    });
    const run = await reconcileRun(TRIGGER);
    expect(run.body.counts).toMatchObject({ claimed: 1, skipped: 1 });
    expect(run.body.items[0].note).toBe('key_unavailable');
    expect(db.rows('payment_records').find((r) => r.id === c.attempt.id)!.status).toBe('initiated');
  });

  it('is throttled: the attempts it just examined are not claimed again within five minutes', async () => {
    const session = db.session();
    await call('payment-initiate', { checkoutSessionId: session.id, language: 'en' });
    age(db.attempts({ checkout_session_id: session.id, provider: 'moyasar' })[0], 20);
    expect((await reconcileRun(TRIGGER)).body.counts.claimed).toBe(1);
    expect((await reconcileRun(TRIGGER)).body.counts.claimed).toBe(0);
  });

  it('never calls Moyasar with anything but a read, whatever it finds', async () => {
    await paidAtMoyasar(20);
    const requestsBefore = moyasar.requests.length;
    await reconcileRun(TRIGGER);
    const made = moyasar.requests.slice(requestsBefore);
    expect(made.length).toBeGreaterThan(0);
    expect(made.every((r) => r.startsWith('GET'))).toBe(true);
  });
});

describe('who may run it', () => {
  it('refuses a wrong secret and a missing one, before touching anything', async () => {
    await paidAtMoyasar(20);
    const before = JSON.stringify(db.tables);
    expect((await reconcileRun('wrong')).status).toBe(401);
    expect((await reconcileRun('')).status).toBe(401);
    expect(JSON.stringify(db.tables)).toBe(before);
    expect(orders()).toBe(0);
  });

  it('refuses to run at all when no trigger secret is configured: fail closed', async () => {
    db.paymentRow(LIVE_PUBLIC, { ...SECRETS });
    const run = await reconcileRun('anything');
    expect(run.status).toBe(503);
  });

  it('refuses a blank configured secret even when the caller sends a blank one', async () => {
    db.paymentRow(LIVE_PUBLIC, { ...SECRETS, reconcile_trigger_secret: '' });
    expect((await reconcileRun('')).status).toBe(503);
  });

  it('answers disabled for a disabled or missing payment row, and ignores another provider', async () => {
    db.paymentRow(LIVE_PUBLIC, { ...SECRETS, reconcile_trigger_secret: TRIGGER }, { enabled: false });
    expect((await reconcileRun(TRIGGER)).body.status).toBe('disabled');
    db.paymentRow(LIVE_PUBLIC, { ...SECRETS, reconcile_trigger_secret: TRIGGER }, { provider: 'tap' });
    expect((await reconcileRun(TRIGGER)).body.status).toBe('ignored');
  });

  it("the refund worker's secret does not open it, with or without its own secret configured", async () => {
    db.paymentRow(LIVE_PUBLIC, {
      ...SECRETS,
      reconcile_trigger_secret: TRIGGER,
      refund_trigger_secret: 'refund-secret',
    });
    expect((await reconcileRun('refund-secret')).status).toBe(401);
    // a row that has ONLY the refund secret is not configured for the sweep at all
    db.paymentRow(LIVE_PUBLIC, { ...SECRETS, refund_trigger_secret: 'refund-secret' });
    expect((await reconcileRun('refund-secret')).status).toBe(503);
  });

  it('answers 503 when the claim fails, and writes nothing', async () => {
    await paidAtMoyasar(20);
    db.failNext('rpc.claim_payment_reconcile_batch');
    const run = await reconcileRun(TRIGGER);
    expect(run.status).toBe(503);
    expect(run.body.reason).toBe('claim_failed');
    expect(orders()).toBe(0);
  });
});
