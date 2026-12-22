import { describe, expect, it, vi } from 'vitest';

import { nextCheckDelayMs, trackerStandsAside, trackerStep, type TrackerNotice } from './paymentTracking';
import {
  cartWasPaidBy,
  describeVerifyResult,
  isPaymentProcessing,
  parsePendingSession,
  recoverPendingSession,
  serializePendingSession,
  type VerifyOutcome,
} from './pendingSession';

const IDLE: TrackerNotice = { kind: 'idle' };
const PROCESSING: TrackerNotice = { kind: 'processing' };

describe('trackerStep', () => {
  it('a payment being processed is said, and checked again', () => {
    for (const res of [
      { status: 'pending', processing: true },
      { status: 'paid', orderId: null },
    ]) {
      expect(trackerStep(IDLE, res)).toEqual({ notice: PROCESSING, settled: false, again: true });
    }
  });
  it('paid with its order: said even when nothing was shown before, and settled', () => {
    expect(trackerStep(IDLE, { status: 'paid', orderId: 'o1' })).toEqual({
      notice: { kind: 'paid', orderId: 'o1' },
      settled: true,
      again: false,
    });
  });
  it('a checkout nobody paid stays quiet', () => {
    expect(trackerStep(IDLE, { status: 'pending' })).toEqual({ notice: IDLE, settled: false, again: true });
    expect(trackerStep(IDLE, { status: 'expired' })).toEqual({ notice: IDLE, settled: true, again: false });
  });
  it('a payment they were told about gets an ending', () => {
    expect(trackerStep(PROCESSING, { status: 'failed', messageKey: 'payFailed' })).toEqual({
      notice: { kind: 'ended', messageKey: 'payFailed' },
      settled: true,
      again: false,
    });
    expect(trackerStep(PROCESSING, { status: 'pending' }).notice.kind).toBe('ended');
  });
  it('a failed check changes nothing on screen and tries again', () => {
    expect(trackerStep(PROCESSING, null)).toEqual({ notice: PROCESSING, settled: false, again: true });
  });
});

describe('pace and place', () => {
  it('starts quickly and slows to once a minute', () => {
    expect(nextCheckDelayMs(0)).toBe(3_000);
    expect(nextCheckDelayMs(500)).toBe(60_000);
  });
  it('leaves checkout and the payment page to themselves', () => {
    expect(
      ['/checkout', '/payment/return', '/', '/orders', '/checkout-help'].map(trackerStandsAside),
    ).toEqual([true, true, false, false, false]);
  });
});

describe('recovery never reopens the page over a payment being processed', () => {
  const run = async (res: VerifyOutcome, changed: boolean) => {
    const clear = vi.fn(async () => {});
    const abandon = vi.fn(async () => ({ status: 'cancelled' }));
    const result = await recoverPendingSession({
      read: async () => ({ sessionId: 's1', at: 1, cartKey: 'old', checkoutKey: null }),
      verify: async () => res,
      clear,
      cartChanged: () => changed,
      abandon,
    } as Parameters<typeof recoverPendingSession>[0]);
    return { result, clear, abandon };
  };
  it.each([
    [{ status: 'pending', processing: true }, false],
    [{ status: 'pending', processing: true }, true],
    [{ status: 'paid', orderId: null }, true],
  ])('%o, cart changed %s: waits, keeps the record, abandons nothing', async (res, changed) => {
    const { result, clear, abandon } = await run(res, changed);
    expect(result).toEqual({ kind: 'processing', sessionId: 's1' });
    expect(clear).not.toHaveBeenCalled();
    expect(abandon).not.toHaveBeenCalled();
  });
  it('a plain pending is resumed, as before', async () => {
    expect((await run({ status: 'pending' }, false)).result).toEqual({ kind: 'resume', sessionId: 's1' });
  });
});

describe('small rules', () => {
  it('only pending carries the processing mark', () => {
    expect(isPaymentProcessing({ status: 'failed', processing: true })).toBe(false);
    expect(isPaymentProcessing(null)).toBe(false);
  });
  it('the dialog shows processing, not "not completed", after the page is closed', () => {
    expect(describeVerifyResult({ status: 'pending', processing: true }, { dismissed: true })).toEqual({
      state: 'processing',
      terminal: false,
      messageKey: 'payProcessingBody',
    });
  });
  it('the cart mark survives storage and decides which cart was paid', () => {
    const saved = parsePendingSession(serializePendingSession('s', 1, 'k', null, 'print-a'))!;
    expect(saved.cartPrint).toBe('print-a');
    expect(cartWasPaidBy(saved, 'print-a')).toBe(true);
    expect(cartWasPaidBy(saved, 'print-b')).toBe(false);
    // A record from an older build: emptied, as every build did.
    expect(cartWasPaidBy(parsePendingSession('{"sessionId":"s"}')!, 'print-b')).toBe(true);
  });
});
