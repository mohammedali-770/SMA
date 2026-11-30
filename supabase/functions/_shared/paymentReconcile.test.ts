import { describe, expect, it } from 'vitest';

import {
  RECONCILE_CONFIRM_WINDOW_MS,
  RECONCILE_MAX_PER_RUN,
  RECONCILE_RUN_BUDGET_MS,
  attemptAgeMs,
  decideReconcile,
  emptyCounts,
  parseReconcileBody,
  runSummaryLine,
} from './paymentReconcile.ts';

/**
 * The decisions behind payment-reconcile (audit H03). Pure: what to do with one
 * attempt given what Moyasar says about its invoice, how a request body is read,
 * and how an age is taken. The handler is driven end to end in
 * paymentReconcileSweep.test.ts.
 */

const MIN = 60_000;
const payment = (id: string, status: string) => ({ id, status, amount: 6400, currency: 'SAR' });
const invoice = (status: string, payments: Record<string, unknown>[] = []) => ({
  id: 'inv_1',
  status,
  payments,
});
const decide = (inv: Record<string, unknown> | null, ageMs: number | null, ref: string | null = null) =>
  decideReconcile({ invoice: inv, attemptProviderRef: ref, ageMs });

describe('decideReconcile', () => {
  it('confirms a settled payment on an attempt inside the window', () => {
    const d = decide(invoice('paid', [payment('pay_1', 'paid')]), 20 * MIN);
    expect(d).toEqual({ action: 'confirm', paymentId: 'pay_1' });
  });

  it('treats captured as settled', () => {
    expect(decide(invoice('paid', [payment('pay_1', 'captured')]), 20 * MIN).action).toBe('confirm');
  });

  it('puts the window edge INSIDE: exactly three hours still confirms, one millisecond more flags', () => {
    const inv = invoice('paid', [payment('pay_1', 'paid')]);
    expect(decide(inv, RECONCILE_CONFIRM_WINDOW_MS).action).toBe('confirm');
    expect(decide(inv, RECONCILE_CONFIRM_WINDOW_MS + 1).action).toBe('flag_late');
  });

  it('never confirms a payment found after the window: it is flagged, with the payment id', () => {
    expect(decide(invoice('paid', [payment('pay_9', 'paid')]), 5 * 60 * MIN)).toEqual({
      action: 'flag_late',
      paymentId: 'pay_9',
    });
  });

  it('fails CLOSED on an age that is not a number: a settled payment is flagged, not confirmed', () => {
    expect(decide(invoice('paid', [payment('pay_1', 'paid')]), null).action).toBe('flag_late');
  });

  it('a settled payment wins over an expired invoice: money Moyasar holds is never written off', () => {
    const inv = invoice('expired', [payment('pay_1', 'paid')]);
    expect(decide(inv, 20 * MIN).action).toBe('confirm');
    expect(decide(inv, 9 * 60 * MIN).action).toBe('flag_late');
  });

  it('closes an attempt whose invoice Moyasar expired or cancelled with nothing settled', () => {
    expect(decide(invoice('expired'), 20 * MIN)).toEqual({ action: 'close', paymentId: null });
    expect(decide(invoice('canceled'), 20 * MIN).action).toBe('close');
    expect(decide(invoice('expired', [payment('pay_f', 'failed')]), 20 * MIN).action).toBe('close');
    // age does not matter for closing: a dead invoice is dead
    expect(decide(invoice('expired'), 20 * 60 * MIN).action).toBe('close');
  });

  it('leaves an open invoice alone, with or without a declined or in-flight payment', () => {
    expect(decide(invoice('initiated'), 20 * MIN).action).toBe('wait');
    expect(decide(invoice('initiated', [payment('pay_f', 'failed')]), 20 * MIN).action).toBe('wait');
    expect(decide(invoice('initiated', [payment('pay_i', 'initiated')]), 20 * MIN).action).toBe('wait');
    // authorized is not charged yet: hold, never confirm
    expect(decide(invoice('initiated', [payment('pay_a', 'authorized')]), 20 * MIN).action).toBe('wait');
    // a refunded payment has nothing left to confirm
    expect(decide(invoice('initiated', [payment('pay_r', 'refunded')]), 20 * MIN).action).toBe('wait');
  });

  it('on_hold is still open: not closed', () => {
    expect(decide(invoice('on_hold'), 20 * MIN).action).toBe('wait');
  });

  it('an unreadable invoice is unreadable: never close, never flag, never confirm', () => {
    expect(decide(null, 20 * MIN)).toEqual({ action: 'unreadable', paymentId: null });
    expect(decide(null, 9 * 60 * MIN).action).toBe('unreadable');
    expect(decide(null, null).action).toBe('unreadable');
  });

  it('prefers the payment the attempt already carries over a second settled one', () => {
    const inv = invoice('paid', [payment('pay_first', 'paid'), payment('pay_second', 'paid')]);
    expect(decide(inv, 20 * MIN, 'pay_second').paymentId).toBe('pay_second');
    expect(decide(inv, 20 * MIN, null).paymentId).toBe('pay_first');
  });

  it('an invoice with no payments array is open, not an error', () => {
    expect(decide({ id: 'inv_1', status: 'initiated' }, 20 * MIN).action).toBe('wait');
  });
});

describe('parseReconcileBody: a dry run is the default', () => {
  it('reads and reports unless the body says dry_run:false', () => {
    expect(parseReconcileBody(undefined).dryRun).toBe(true);
    expect(parseReconcileBody(null).dryRun).toBe(true);
    expect(parseReconcileBody({}).dryRun).toBe(true);
    expect(parseReconcileBody({ limit: 5 }).dryRun).toBe(true);
    expect(parseReconcileBody({ dry_run: true }).dryRun).toBe(true);
  });

  it('only the boolean false turns the sweep live: the string "false", 0 and null do not', () => {
    expect(parseReconcileBody({ dry_run: false }).dryRun).toBe(false);
    expect(parseReconcileBody({ dry_run: 'false' }).dryRun).toBe(true);
    expect(parseReconcileBody({ dry_run: 0 }).dryRun).toBe(true);
    expect(parseReconcileBody({ dry_run: null }).dryRun).toBe(true);
  });

  it('clamps the batch to 1..20 and ignores anything that is not a finite number', () => {
    expect(parseReconcileBody({}).limit).toBe(RECONCILE_MAX_PER_RUN);
    expect(parseReconcileBody({ limit: 5 }).limit).toBe(5);
    expect(parseReconcileBody({ limit: 5.9 }).limit).toBe(5);
    expect(parseReconcileBody({ limit: 1000 }).limit).toBe(RECONCILE_MAX_PER_RUN);
    expect(parseReconcileBody({ limit: 0 }).limit).toBe(1);
    expect(parseReconcileBody({ limit: -3 }).limit).toBe(1);
    expect(parseReconcileBody({ limit: '7' }).limit).toBe(RECONCILE_MAX_PER_RUN);
    expect(parseReconcileBody({ limit: Number.NaN }).limit).toBe(RECONCILE_MAX_PER_RUN);
    expect(parseReconcileBody('nonsense').limit).toBe(RECONCILE_MAX_PER_RUN);
  });
});

describe('attemptAgeMs', () => {
  const now = Date.parse('2026-11-30T12:00:00Z');
  it('is the time since creation', () => {
    expect(attemptAgeMs('2026-11-30T11:40:00Z', now)).toBe(20 * MIN);
  });
  it('is null for anything that is not a date', () => {
    expect(attemptAgeMs(null, now)).toBeNull();
    expect(attemptAgeMs('', now)).toBeNull();
    expect(attemptAgeMs('not a date', now)).toBeNull();
  });
  it('is never negative: a clock skew reads as a brand-new attempt', () => {
    expect(attemptAgeMs('2026-11-30T12:05:00Z', now)).toBe(0);
  });
});

describe('the run summary line carries counts and nothing else', () => {
  it('has no id, payment reference or customer field', () => {
    const counts = { ...emptyCounts(), claimed: 3, confirm: 1, wait: 2 };
    const line = JSON.parse(runSummaryLine(false, counts));
    expect(Object.keys(line).sort()).toEqual(
      [
        'claimed',
        'close',
        'confirm',
        'dry_run',
        'event',
        'flag_late',
        'skipped',
        'unreadable',
        'wait',
      ].sort(),
    );
    expect(line.event).toBe('payment_reconcile_run');
    expect(line.dry_run).toBe(false);
  });
});

describe('the window matches the webhook ladder', () => {
  it('is three hours: inside the roughly 3.7 hours Moyasar keeps redelivering', () => {
    expect(RECONCILE_CONFIRM_WINDOW_MS).toBe(3 * 60 * 60 * 1000);
  });
});

describe('the batch and the run budget agree with the database and the driver', () => {
  it('asks for at most 20 attempts, the ceiling claim_payment_reconcile_batch enforces', () => {
    expect(RECONCILE_MAX_PER_RUN).toBe(20);
  });
  it("stops starting attempts well inside the driver's 100 second timeout", () => {
    expect(RECONCILE_RUN_BUDGET_MS).toBe(75_000);
    expect(RECONCILE_RUN_BUDGET_MS).toBeLessThan(100_000);
  });
});
