import { describe, expect, it } from 'vitest';

import { sanitizeObject } from '../../lib/observability/sanitize';
import { createCheckoutTimeline, SLOW_STEP_MS, worthReporting, type CheckoutStep } from './checkoutTimeline';

function clock(start = 1_000) {
  let now = start;
  return {
    now: () => now,
    advance: (ms: number) => {
      now += ms;
    },
  };
}

describe('checkout timeline', () => {
  it('records milliseconds from the tap to each step', () => {
    const c = clock();
    const tl = createCheckoutTimeline(c.now);
    c.advance(400);
    tl.mark('checkout_begun');
    c.advance(2_000);
    tl.mark('page_requested');
    c.advance(30_000);
    tl.mark('page_left');
    c.advance(900);
    tl.mark('verified');
    expect(tl.marks()).toEqual({
      checkout_begun: 400,
      page_requested: 2_400,
      page_left: 32_400,
      verified: 33_300,
    });
  });

  it('accepts a step recorded elsewhere at an absolute time', () => {
    const c = clock(10_000);
    const tl = createCheckoutTimeline(c.now);
    c.advance(5_000);
    tl.mark('page_ready', 12_500);
    expect(tl.marks()).toEqual({ page_ready: 2_500 });
  });

  it('keeps the first time of a repeated step', () => {
    const c = clock();
    const tl = createCheckoutTimeline(c.now);
    c.advance(100);
    tl.mark('verified');
    c.advance(100);
    tl.mark('verified');
    expect(tl.marks().verified).toBe(100);
  });

  it('never reports a negative duration', () => {
    const tl = createCheckoutTimeline(() => 5_000);
    tl.mark('page_ready', 4_000);
    expect(tl.marks().page_ready).toBe(0);
  });

  it('allows exactly one report per checkout', () => {
    const tl = createCheckoutTimeline(() => 0);
    expect(tl.claimReport()).toBe(true);
    expect(tl.claimReport()).toBe(false);
  });

  it('hands back a copy, so a caller cannot rewrite the record', () => {
    const tl = createCheckoutTimeline(() => 0);
    tl.mark('checkout_begun');
    const m = tl.marks();
    m.checkout_begun = 999;
    expect(tl.marks().checkout_begun).toBe(0);
  });
});

describe('worthReporting', () => {
  // Real launch-day shape: page after 3 s, painted 5 s later, 12 s on the page.
  const ordinary = { page_requested: 2_987, page_ready: 8_315, page_left: 20_311, verified: 20_894 };

  it('leaves out an ordinary paid checkout and a customer who simply left', () => {
    expect(worthReporting('paid', ordinary)).toBe(false);
    expect(worthReporting('pending', ordinary)).toBe(false);
    expect(worthReporting('paid', {})).toBe(false);
  });

  it.each(['processing', 'failed', 'cancelled', 'expired', 'error', 'refused'] as const)(
    'always sends %s, however fast',
    (outcome) => {
      expect(worthReporting(outcome, ordinary)).toBe(true);
      expect(worthReporting(outcome, {})).toBe(true);
    },
  );

  it('sends a paid checkout that waited too long for the page to be ready to open', () => {
    expect(worthReporting('paid', { page_requested: SLOW_STEP_MS })).toBe(true);
    expect(worthReporting('paid', { page_requested: SLOW_STEP_MS - 1 })).toBe(false);
  });

  it('sends one whose page painted slowly', () => {
    expect(worthReporting('paid', { ...ordinary, page_ready: 2_987 + SLOW_STEP_MS, page_left: 30_000, verified: 30_500 })).toBe(true);
  });

  it('sends one whose page never painted before the customer gave up', () => {
    expect(worthReporting('pending', { page_requested: 2_000, page_left: 2_000 + SLOW_STEP_MS })).toBe(true);
    expect(worthReporting('pending', { page_requested: 2_000, page_left: 4_000 })).toBe(false);
  });

  it('sends one whose check after the page was slow', () => {
    expect(worthReporting('paid', { ...ordinary, verified: 20_311 + SLOW_STEP_MS })).toBe(true);
  });

  it('never counts the time the customer spent on the page', () => {
    expect(worthReporting('paid', { ...ordinary, page_left: 308_315, verified: 309_000 })).toBe(false);
  });
});

it('names no step the Sentry sanitizer redacts', () => {
  const steps: Record<CheckoutStep, number> = { checkout_begun: 1, page_requested: 2, page_ready: 3, page_left: 4, verified: 5 };
  expect(sanitizeObject(steps)).toEqual(steps);
});
