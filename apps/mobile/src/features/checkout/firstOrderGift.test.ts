import { readFileSync } from 'node:fs';
import { describe, expect, it } from 'vitest';

import { describeFailure } from '../../lib/errors/userMessage';
import {
  giftForOrder,
  giftRefused,
  mapFirstOrderOffer,
  shouldStopForGift,
  type FirstOrderOffer,
} from './firstOrderGift';

const raw = { available: true, code: 'GIFT', type: 'fixed', value: 7, min_order: 30, max_discount: null };
const offer = mapFirstOrderOffer(raw) as FirstOrderOffer;
const plain = { promoApplied: false, comped: false };

describe('mapFirstOrderOffer', () => {
  it('reads the server answer', () => {
    expect(offer).toEqual({ code: 'GIFT', type: 'fixed', value: 7, minOrder: 30, maxDiscount: null });
  });
  it('is null for no offer, a refusal, or a value that is not a discount', () => {
    for (const r of [
      null,
      undefined,
      'x',
      { available: false, reason: 'used' },
      { ...raw, value: 0 },
      { ...raw, value: 'x' },
    ]) {
      expect(mapFirstOrderOffer(r)).toBeNull();
    }
  });
});

describe('giftForOrder', () => {
  it('applies at the minimum and says what is missing under it', () => {
    expect(giftForOrder(offer, 30, plain)).toEqual({
      state: 'applied',
      discount: 7,
      missing: 0,
      code: 'GIFT',
    });
    expect(giftForOrder(offer, 29.95, plain)).toEqual({
      state: 'below',
      discount: 0,
      missing: 0.05,
      code: null,
    });
  });
  it('is replaced by a promo code, and absent for a comped customer, an empty cart or no offer', () => {
    expect(giftForOrder(offer, 60, { ...plain, promoApplied: true })).toMatchObject({
      state: 'replaced',
      discount: 0,
      code: null,
    });
    expect(giftForOrder(offer, 60, { ...plain, comped: true }).state).toBe('none');
    expect(giftForOrder(offer, 0, plain).state).toBe('none');
    expect(giftForOrder(null, 60, plain).state).toBe('none');
  });
  it('prices a percentage as validate_coupon does: rounded to the halala, then capped', () => {
    const pct = { ...offer, type: 'percentage' as const, value: 15 };
    expect(giftForOrder(pct, 40.5, plain).discount).toBe(6.08);
    expect(giftForOrder({ ...pct, maxDiscount: 5 }, 40.5, plain).discount).toBe(5);
  });
});

describe('shouldStopForGift', () => {
  it('stops when the gift is worth something else now, or was not on screen yet', () => {
    expect(shouldStopForGift(7, { ...offer, value: 5 }, 60, plain)).toBe(true);
    expect(shouldStopForGift(0, offer, 60, plain)).toBe(true);
  });
  it('does not stop for the same gift, an unknown answer, an ended gift, a promo code or a comp', () => {
    expect(shouldStopForGift(7, offer, 60, plain)).toBe(false);
    expect(shouldStopForGift(0, offer, 20, plain)).toBe(false);
    expect(shouldStopForGift(7, undefined, 60, plain)).toBe(false);
    expect(shouldStopForGift(7, null, 60, plain)).toBe(false);
    expect(shouldStopForGift(0, offer, 60, { ...plain, promoApplied: true })).toBe(false);
    expect(shouldStopForGift(0, offer, 60, { ...plain, comped: true })).toBe(false);
  });
});

describe('a refused gift', () => {
  const sql = readFileSync(
    new URL('../../../../../supabase/migrations/20261227120000_first_order_discount.sql', import.meta.url),
    'utf8',
  );
  it('is recognised from the sentences the server writes', () => {
    for (const s of [
      'This offer is held by a card payment that is still open',
      'This offer is for your first order only',
    ]) {
      expect(sql).toContain(`'${s}'`);
      expect(giftRefused(new Error(`Coupon rejected: ${s}`))).toBe(true);
      expect(describeFailure(new Error(`Coupon rejected: ${s}`)).messageKey).toBe('giftEnded');
    }
    expect(giftRefused(new Error('Network request failed'))).toBe(false);
  });
});

describe('CheckoutScreen', () => {
  const screen = readFileSync(new URL('./CheckoutScreen.tsx', import.meta.url), 'utf8');
  it('shows, previews and sends one and the same code', () => {
    expect(screen).toContain('const orderCode = promoApplied ? couponCode.trim() : gift.code;');
    expect(screen.match(/couponCode: orderCode,/g)).toHaveLength(3);
    expect(screen).toContain('const couponDiscount = promoApplied ? couponResult.discount : gift.discount;');
  });
  it('reads the gift again before anything is sent', () => {
    const at = screen.indexOf('const freshGift = await refreshGift();');
    expect(at).toBeGreaterThan(screen.indexOf('const placeOrder = async () => {'));
    expect(at).toBeLessThan(screen.indexOf('const checkoutKey = checkoutSessionKey('));
  });
});
