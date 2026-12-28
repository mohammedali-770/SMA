import { readFileSync } from 'node:fs';
import { join } from 'node:path';

import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { describeFailure } from '../../lib/errors/userMessage';
import { PAYMENT_CALL_TIMEOUT_MS, withPaymentTimeout } from './paymentCallTimeout';

beforeEach(() => {
  vi.useFakeTimers();
});
afterEach(() => {
  vi.useRealTimers();
});

describe('withPaymentTimeout', () => {
  it('passes the answer, or the failure, through', async () => {
    await expect(withPaymentTimeout(Promise.resolve('paid'))).resolves.toBe('paid');
    await expect(withPaymentTimeout(Promise.reject(new Error('declined')))).rejects.toThrow('declined');
    expect(vi.getTimerCount()).toBe(0);
  });

  it('gives up on a call that never answers, and the customer reads it as a timeout', async () => {
    const outcome = withPaymentTimeout(new Promise<string>(() => {})).catch((e: unknown) => e);
    await vi.advanceTimersByTimeAsync(PAYMENT_CALL_TIMEOUT_MS);
    expect(describeFailure(await outcome).kind).toBe('timeout');
  });

  it('drops an answer that arrives after it gave up', async () => {
    let answer: (v: string) => void = () => {};
    const seen = vi.fn();
    const outcome = withPaymentTimeout(
      new Promise<string>((r) => {
        answer = r;
      }),
    ).then(seen, () => 'gave up');
    await vi.advanceTimersByTimeAsync(PAYMENT_CALL_TIMEOUT_MS);
    answer('late');
    expect(await outcome).toBe('gave up');
    expect(seen).not.toHaveBeenCalled();
  });
});

describe('the checkout uses it', () => {
  // The dialog has no way out while these two run, so an unlimited call would trap the customer.
  const src = readFileSync(join(__dirname, 'CheckoutScreen.tsx'), 'utf8');
  it('wraps the call behind each spinner', () => {
    expect(src).toMatch(/withPaymentTimeout\(\s*payments\.initiateSession\(/);
    const verify = src.slice(
      src.indexOf('const verifyPaymentSession ='),
      src.indexOf('const showProcessing ='),
    );
    expect(verify).toContain('await withPaymentTimeout(payments.verifySession(sessionId))');
  });
});
