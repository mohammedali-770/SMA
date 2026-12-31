import { describe, expect, it } from 'vitest';

import { canSubmitOrder, computePreviewTotals, lineTotal } from './previewTotals';
import type { CartItem, Modifier, Product } from '../../types/models';

/** Minimal cart line. Only unitPrice/quantity affect the math. */
function line(unitPrice: number, quantity: number, id = 'p1', modifiers: Modifier[] = []): CartItem {
  return {
    cartItemId: modifiers.length ? `${id}::${modifiers.map((m) => m.id).sort().join(',')}` : id,
    product: { id, price: unitPrice } as unknown as Product,
    selectedModifiers: modifiers.length ? { g1: modifiers } : {},
    quantity,
    unitPrice,
  };
}

// `minPointsToRedeem: 0` keeps the cases below about what each one names (the
// cap, the channel, the comp) rather than about the redemption floor, which has
// its own section further down, with the live minimum of 100.
const base = {
  orderType: 'delivery' as const,
  deliveryFee: 10,
  minDeliveryOrder: 25,
  couponDiscount: 0,
  loyaltyPoints: 0,
  discountPerPoint: 0,
  minPointsToRedeem: 0,
};

describe('lineTotal', () => {
  it('multiplies unit price by quantity', () => {
    expect(lineTotal({ unitPrice: 20, quantity: 4 })).toBe(80);
  });

  it('rounds to 2 decimals so the row and the summary agree', () => {
    expect(lineTotal({ unitPrice: 3.33, quantity: 3 })).toBe(9.99);
    expect(lineTotal({ unitPrice: 0.1, quantity: 3 })).toBe(0.3);
  });
});

describe('computePreviewTotals — quantity changes move every dependent number', () => {
  it('recomputes subtotal, total and item count when quantity increases', () => {
    const at1 = computePreviewTotals({ ...base, items: [line(20, 1)] });
    expect(at1.subtotal).toBe(20);
    expect(at1.itemCount).toBe(1);
    expect(at1.total).toBe(30); // 20 + 10 fee

    const at4 = computePreviewTotals({ ...base, items: [line(20, 4)] });
    expect(at4.subtotal).toBe(80);
    expect(at4.itemCount).toBe(4);
    expect(at4.total).toBe(90);
  });

  it('crosses the delivery minimum in both directions as quantity changes', () => {
    // The screenshot case: 1 x 20.00 SAR is under a 25.00 minimum.
    const below = computePreviewTotals({ ...base, items: [line(20, 1)] });
    expect(below.belowMinimum).toBe(true);
    expect(below.missingForMinimum).toBe(5);

    const above = computePreviewTotals({ ...base, items: [line(20, 2)] });
    expect(above.belowMinimum).toBe(false);
    expect(above.missingForMinimum).toBe(0);

    // ...and decrementing puts it back below.
    const backBelow = computePreviewTotals({ ...base, items: [line(20, 1)] });
    expect(backBelow.belowMinimum).toBe(true);
  });

  it('judges the minimum on goods only, never on the delivery fee', () => {
    // 20 goods + 10 fee = 30 > 25, but the customer has not met the minimum.
    const r = computePreviewTotals({ ...base, items: [line(20, 1)], deliveryFee: 10, minDeliveryOrder: 25 });
    expect(r.belowMinimum).toBe(true);
  });

  it('judges the minimum after the discount (owner decision 2026-12-30)', () => {
    // 28.00 less a 15% gift is 23.80, under 25.00. Adding 1.20 would not be
    // enough, because it is discounted too: the goods must reach 29.42.
    const gift = { ...base, minDeliveryOrder: 25, couponPercent: 15 };
    const under = computePreviewTotals({ ...gift, items: [line(28, 1)], couponDiscount: 4.2 });
    expect(under).toMatchObject({ belowMinimum: true, belowMinimumByDiscount: true, missingForMinimum: 1.42 });

    // 29.42 less 4.41 is 25.01; 29.41 less 4.41 is exactly 25.00, and passes.
    for (const price of [29.41, 29.42]) {
      const ok = computePreviewTotals({ ...gift, items: [line(price, 1)], couponDiscount: 4.41 });
      expect(ok).toMatchObject({ belowMinimum: false, belowMinimumByDiscount: false, missingForMinimum: 0 });
    }

    // Under the minimum before any discount: not the discount's doing.
    const small = computePreviewTotals({ ...gift, items: [line(20, 1)], couponDiscount: 3 });
    expect(small).toMatchObject({ belowMinimum: true, belowMinimumByDiscount: false, missingForMinimum: 9.42 });
  });

  it('says how much is missing for a capped, a fixed and an unknown discount', () => {
    const at = (extra: object) =>
      computePreviewTotals({ ...base, minDeliveryOrder: 25, items: [line(26, 1)], couponDiscount: 3, ...extra });
    // Capped at 3.00: 28.00 is enough, not 29.42.
    expect(at({ couponPercent: 15, couponMaxDiscount: 3 }).missingForMinimum).toBe(2);
    expect(at({}).missingForMinimum).toBe(2);
  });

  it('ignores the discount for pickup and for a comped customer', () => {
    const cart = { ...base, minDeliveryOrder: 25, items: [line(28, 1)], couponDiscount: 4.2 };
    expect(computePreviewTotals({ ...cart, orderType: 'pickup' }).belowMinimum).toBe(false);
    expect(computePreviewTotals({ ...cart, comped: true }).belowMinimum).toBe(false);
  });

  it('charges no delivery fee and applies no minimum for pickup', () => {
    const r = computePreviewTotals({ ...base, items: [line(20, 1)], orderType: 'pickup' });
    expect(r.deliveryFee).toBe(0);
    expect(r.belowMinimum).toBe(false);
    expect(r.total).toBe(20);
  });

  it('is empty and blocked when the last line is removed at zero', () => {
    // An EMPTY delivery cart carries NO fee. This used to read subtotal 0,
    // delivery 10, total 10 — a payable amount for nothing. Submission was
    // already blocked by itemCount, so nobody was ever charged; the preview was
    // simply telling the customer they owed something.
    const r = computePreviewTotals({ ...base, items: [] });
    expect(r.subtotal).toBe(0);
    expect(r.itemCount).toBe(0);
    expect(r.deliveryFee).toBe(0);
    expect(r.total).toBe(0);
    expect(r.belowMinimum).toBe(true);
  });

  it('applies the delivery fee again as soon as one item is added back', () => {
    // The fee is suppressed by an EMPTY cart, not removed. Without this,
    // "no fee when empty" could be implemented as "no fee" and still pass.
    const r = computePreviewTotals({ ...base, items: [line(20, 1)] });
    expect(r.itemCount).toBe(1);
    expect(r.deliveryFee).toBe(10);
    expect(r.total).toBe(30);
  });

  it('charges no fee for an empty PICKUP cart either', () => {
    const r = computePreviewTotals({ ...base, items: [], orderType: 'pickup' });
    expect(r.deliveryFee).toBe(0);
    expect(r.total).toBe(0);
  });

  it('sums multiple lines with different modifier sets independently', () => {
    const cheese = { id: 'm-cheese', price: 3 } as unknown as Modifier;
    const items = [line(20, 2, 'p1'), line(23, 1, 'p1', [cheese])];
    const r = computePreviewTotals({ ...base, items });
    expect(r.subtotal).toBe(63); // 40 + 23
    expect(r.itemCount).toBe(3);
    // Distinct cartItemIds: the modifier line is not merged into the plain line.
    expect(items[0].cartItemId).not.toBe(items[1].cartItemId);
  });

  it('keeps modifier-inclusive unit prices in the line total', () => {
    const cheese = { id: 'm-cheese', price: 3 } as unknown as Modifier;
    const withMods = line(23, 3, 'p1', [cheese]);
    expect(lineTotal(withMods)).toBe(69);
    expect(computePreviewTotals({ ...base, items: [withMods] }).subtotal).toBe(69);
  });
});

describe('computePreviewTotals — discounts', () => {
  it('applies a coupon and recomputes the total', () => {
    const r = computePreviewTotals({ ...base, items: [line(20, 4)], couponDiscount: 15 });
    expect(r.couponDiscount).toBe(15);
    expect(r.total).toBe(75); // 80 + 10 - 15
  });

  it('never lets a coupon exceed the goods value', () => {
    const r = computePreviewTotals({ ...base, items: [line(20, 1)], couponDiscount: 999 });
    expect(r.couponDiscount).toBe(20);
    expect(r.total).toBe(10); // the delivery fee still stands
  });

  it('caps loyalty at what remains after the coupon', () => {
    // Pickup, so the cap is the goods after the coupon and nothing else.
    const r = computePreviewTotals({
      ...base, orderType: 'pickup', items: [line(20, 1)], couponDiscount: 15, loyaltyPoints: 100,
      discountPerPoint: 1,
    });
    expect(r.couponDiscount).toBe(15);
    expect(r.loyaltyDiscount).toBe(5); // not 100
    expect(r.loyaltyPointsRedeemed).toBe(5); // whole points that fit, not the balance
    expect(r.total).toBe(0);
  });

  it('lets points cover the delivery fee too, as the server does', () => {
    // The server caps points at `v_pre_loyalty` = subtotal + delivery fee -
    // coupon. This preview used to cap them at the goods alone and so showed
    // 10.00 still to pay here, where the server charges 0.00. Reachable only
    // with `loyalty_pickup_only` off, since a delivery order redeems nothing
    // while it is on; parity case 16 measures it against the real function.
    //
    // `loyaltyPickupOnly: false` because `base` is a DELIVERY cart and this case
    // is about the CAP, not the channel. Without it the assertion would pass on
    // a loyaltyDiscount of 0 for the wrong reason and stop guarding the cap.
    const r = computePreviewTotals({
      ...base, items: [line(20, 1)], couponDiscount: 15, loyaltyPoints: 100,
      discountPerPoint: 1, loyaltyPickupOnly: false,
    });
    expect(r.couponDiscount).toBe(15);
    expect(r.loyaltyDiscount).toBe(15); // 20 goods + 10 delivery - 15 coupon
    expect(r.loyaltyPointsRedeemed).toBe(15);
    expect(r.total).toBe(0);
  });

  it('never produces a negative total', () => {
    const r = computePreviewTotals({
      ...base, items: [line(5, 1)], deliveryFee: 0, couponDiscount: 999, loyaltyPoints: 999, discountPerPoint: 1,
    });
    expect(r.total).toBe(0);
  });

  it('ignores loyalty entirely when no points are being redeemed', () => {
    const r = computePreviewTotals({
      ...base, items: [line(20, 2)], loyaltyPoints: 0, discountPerPoint: 5,
      loyaltyPickupOnly: false,   // zero points, not the channel, is the reason
    });
    expect(r.loyaltyDiscount).toBe(0);
  });
});

describe('computePreviewTotals — loyalty is pickup only', () => {
  // The client half of 20260907120000_loyalty_pickup_only. `place_order` and
  // `compute_order_snapshot` refuse to redeem on a delivery order; if this
  // preview did not, the checkout would show a reduction the customer never
  // receives -- the mirror-drift failure the SQL suite's section 4 also guards.
  const redeeming = {
    ...base, items: [line(20, 2)], loyaltyPoints: 100, discountPerPoint: 0.1,
  };

  it('withholds the discount on a delivery order', () => {
    const t = computePreviewTotals({ ...redeeming, orderType: 'delivery' });
    expect(t.loyaltyDiscount).toBe(0);
    expect(t.total).toBe(50);            // 40 goods + 10 delivery, nothing off
    expect(t.loyaltyBlockedByChannel).toBe(true);
  });

  it('applies it on a pickup order', () => {
    const t = computePreviewTotals({ ...redeeming, orderType: 'pickup' });
    expect(t.loyaltyDiscount).toBe(10);
    expect(t.total).toBe(30);            // no delivery fee on pickup
    expect(t.loyaltyBlockedByChannel).toBe(false);
  });

  it('defaults to the rule when the setting is absent', () => {
    // An unmigrated project, or a settings row that failed to load, must
    // UNDER-promise. Offering a discount the server refuses is the expensive
    // direction to fail.
    const t = computePreviewTotals({ ...redeeming, loyaltyPickupOnly: undefined });
    expect(t.loyaltyDiscount).toBe(0);
    expect(t.loyaltyBlockedByChannel).toBe(true);
  });

  it('applies it on delivery once the owner turns the rule off', () => {
    const t = computePreviewTotals({ ...redeeming, loyaltyPickupOnly: false });
    expect(t.loyaltyDiscount).toBe(10);
    expect(t.total).toBe(40);
    expect(t.loyaltyBlockedByChannel).toBe(false);
  });

  it('has nothing to explain when the customer is redeeming nothing', () => {
    // A delivery customer who never touched the toggle is not being refused
    // anything, so the screen must not tell them points were withheld.
    const t = computePreviewTotals({ ...redeeming, loyaltyPoints: 0 });
    expect(t.loyaltyDiscount).toBe(0);
    expect(t.loyaltyBlockedByChannel).toBe(false);
  });

  it('has nothing to explain when the customer is comped', () => {
    // A comped order already costs 0.00 and says why. Two explanations for one
    // absent discount is worse than one.
    const t = computePreviewTotals({ ...redeeming, comped: true });
    expect(t.loyaltyDiscount).toBe(0);
    expect(t.loyaltyBlockedByChannel).toBe(false);
  });

  it('leaves the coupon alone — the rule is about points, not discounts', () => {
    const t = computePreviewTotals({ ...redeeming, couponDiscount: 10 });
    expect(t.couponDiscount).toBe(10);
    expect(t.loyaltyDiscount).toBe(0);
    expect(t.total).toBe(40);            // 40 goods + 10 delivery - 10 coupon
  });
});

describe('computePreviewTotals — whole points and the redemption minimum (PG-31)', () => {
  // The live settings, read 2026-11-14: 0.10 a point, a minimum of 100 points.
  // The server uses least(requested, balance, floor(before points / 0.10))
  // points, and none at all below 100. previewParity.test.ts checks the same
  // rules against compute_order_snapshot itself; these name them one by one.
  const live = {
    ...base, orderType: 'pickup' as const, discountPerPoint: 0.1, minPointsToRedeem: 100,
  };

  it('uses no points on an order under SAR 10.00, however large the balance', () => {
    // The gap's own case: this read 0.00 and the card page asked for 8.00.
    const t = computePreviewTotals({ ...live, items: [line(8, 1)], loyaltyPoints: 150 });
    expect(t.loyaltyPointsRedeemed).toBe(0);
    expect(t.loyaltyDiscount).toBe(0);
    expect(t.total).toBe(8);
    expect(t.loyaltyOrderTooSmall).toBe(true);
    expect(t.loyaltyMinimumOrder).toBe(10);
  });

  it('uses exactly the minimum when the order is worth exactly its value', () => {
    const t = computePreviewTotals({ ...live, items: [line(10, 1)], loyaltyPoints: 150 });
    expect(t.loyaltyPointsRedeemed).toBe(100);
    expect(t.total).toBe(0);
    expect(t.loyaltyOrderTooSmall).toBe(false);
  });

  it('uses whole points only, so a remainder under 0.10 is left to pay', () => {
    // 10.05 fits 100.5 points; the server takes 100 and leaves 0.05, which is
    // what then meets the card minimum (PG-05).
    const t = computePreviewTotals({ ...live, items: [line(10.05, 1)], loyaltyPoints: 150 });
    expect(t.loyaltyPointsRedeemed).toBe(100);
    expect(t.loyaltyDiscount).toBe(10);
    expect(t.total).toBe(0.05);
  });

  it('judges the minimum after a coupon, not before', () => {
    // 11.00 less 15% is 9.35, which fits 93 points: none are used.
    const t = computePreviewTotals({ ...live, items: [line(11, 1)], couponDiscount: 1.65, loyaltyPoints: 150 });
    expect(t.loyaltyPointsRedeemed).toBe(0);
    expect(t.total).toBe(9.35);
    expect(t.loyaltyOrderTooSmall).toBe(true);
  });

  it('takes no more points than the customer holds', () => {
    const t = computePreviewTotals({ ...live, items: [line(32, 2)], loyaltyPoints: 500 });
    expect(t.loyaltyPointsRedeemed).toBe(500);
    expect(t.loyaltyDiscount).toBe(50);
    expect(t.total).toBe(14);
  });

  it('does not blame the order when the balance itself is under the minimum', () => {
    // The app hides the switch then, so this never reaches the screen; the
    // flag stays false so a note can never name the wrong reason.
    const t = computePreviewTotals({ ...live, items: [line(10.5, 1)], loyaltyPoints: 99 });
    expect(t.loyaltyPointsRedeemed).toBe(0);
    expect(t.total).toBe(10.5);
    expect(t.loyaltyOrderTooSmall).toBe(false);
  });

  it('has nothing to explain with points off, on delivery, or for a comped customer', () => {
    const small = { ...live, items: [line(8, 1)] };
    expect(computePreviewTotals({ ...small, loyaltyPoints: 0 }).loyaltyOrderTooSmall).toBe(false);
    expect(computePreviewTotals({ ...small, loyaltyPoints: 150, comped: true }).loyaltyOrderTooSmall).toBe(false);
    const delivery = computePreviewTotals({ ...small, orderType: 'delivery', loyaltyPoints: 150 });
    expect(delivery.loyaltyOrderTooSmall).toBe(false);
    expect(delivery.loyaltyBlockedByChannel).toBe(true);
  });

  it('withholds points when the minimum is not known', () => {
    // A settings row that has not loaded must under-promise, never over-promise.
    for (const minPointsToRedeem of [Number.NaN, Infinity, undefined as unknown as number]) {
      const t = computePreviewTotals({ ...live, items: [line(64, 1)], loyaltyPoints: 500, minPointsToRedeem });
      expect(t.loyaltyDiscount).toBe(0);
      expect(t.total).toBe(64);
      expect(t.loyaltyOrderTooSmall).toBe(false);
    }
  });

  it('floors exactly where binary floating point would not', () => {
    // 0.30 / 0.10 is 2.9999999999999996 in a float, which floors to 2. The
    // server's numeric division gives 3, and so must this.
    const t = computePreviewTotals({ ...live, minPointsToRedeem: 0, items: [line(0.3, 1)], loyaltyPoints: 150 });
    expect(t.loyaltyPointsRedeemed).toBe(3);
    expect(t.total).toBe(0);
  });

  it('rounds a four-decimal point value the way Postgres round(…, 2) does', () => {
    // discount_per_point is numeric(10,4). 15 x 0.0333 = 0.4995 -> 0.50.
    const t = computePreviewTotals({
      ...live, minPointsToRedeem: 0, discountPerPoint: 0.0333, items: [line(10, 1)], loyaltyPoints: 15,
    });
    expect(t.loyaltyDiscount).toBe(0.5);
    expect(t.total).toBe(9.5);
  });

  it('rounds the quoted minimum order UP to the halala', () => {
    // 15 points at 0.0333 are worth 0.4995, so 0.50 is the first order value
    // they fit: 0.49 fits only 14.
    const t = computePreviewTotals({
      ...live, minPointsToRedeem: 15, discountPerPoint: 0.0333, items: [line(0.49, 1)], loyaltyPoints: 20,
    });
    expect(t.loyaltyMinimumOrder).toBe(0.5);
    expect(t.loyaltyOrderTooSmall).toBe(true);
    expect(computePreviewTotals({ ...live, minPointsToRedeem: 0, items: [] }).loyaltyMinimumOrder).toBe(0);
  });
});

describe('computePreviewTotals — comped customers', () => {
  // The owner's decision, 2026-08-26: automatic, zeroes EVERYTHING including
  // the delivery fee, no cap. These mirror the SQL suite's cases 4 and 8.
  it('zeroes the total and reports what the comp was worth', () => {
    const t = computePreviewTotals({ ...base, items: [line(20, 2)], comped: true });
    expect(t.total).toBe(0);
    expect(t.compDiscount).toBe(50);   // 40 goods + 10 delivery
    expect(t.subtotal).toBe(40);       // the real value of the goods is kept
    expect(t.deliveryFee).toBe(10);    // still shown, still comped
  });

  it('leaves a non-comped cart exactly as before', () => {
    const t = computePreviewTotals({ ...base, items: [line(20, 2)] });
    expect(t.total).toBe(50);
    expect(t.compDiscount).toBe(0);
  });

  it('treats an absent flag as not comped', () => {
    const t = computePreviewTotals({ ...base, items: [line(20, 2)], comped: undefined });
    expect(t.total).toBe(50);
    expect(t.compDiscount).toBe(0);
  });

  it('does not comp a pickup delivery fee that was never charged', () => {
    const t = computePreviewTotals({
      ...base, items: [line(20, 2)], orderType: 'pickup', comped: true,
    });
    expect(t.total).toBe(0);
    expect(t.compDiscount).toBe(40);   // no fee to comp on pickup
  });

  it('still reports belowMinimum — a comp does not buy past the branch minimum', () => {
    // The server refuses this too: place_order judges the minimum on subtotal,
    // which a comp does not change.
    const t = computePreviewTotals({ ...base, items: [line(20, 1)], comped: true });
    expect(t.belowMinimum).toBe(true);
    expect(t.missingForMinimum).toBe(5);
    expect(t.total).toBe(0);
  });

  it('ignores a coupon and loyalty entirely, exactly as the server does', () => {
    // `place_order` and `compute_order_snapshot` skip the coupon block and the
    // loyalty redemption for a comped customer, so neither is consumed and the
    // order records the FULL amount as comp_discount_amount. Subtracting them
    // here would show two reductions that never happen and under-report the
    // comp by their combined value.
    const t = computePreviewTotals({
      ...base, items: [line(20, 2)], couponDiscount: 10,
      loyaltyPoints: 100, discountPerPoint: 0.1, comped: true,
      loyaltyPickupOnly: false,   // the COMP is the reason, not the channel
    });
    expect(t.couponDiscount).toBe(0);
    expect(t.loyaltyDiscount).toBe(0);
    expect(t.compDiscount).toBe(50);   // 40 goods + 10 delivery, nothing removed
    expect(t.total).toBe(0);
  });

  it('still applies both for a customer who is not comped', () => {
    const t = computePreviewTotals({
      ...base, items: [line(20, 2)], couponDiscount: 10,
      loyaltyPoints: 100, discountPerPoint: 0.1, loyaltyPickupOnly: false,
    });
    expect(t.couponDiscount).toBe(10);
    expect(t.loyaltyDiscount).toBe(10);
    expect(t.total).toBe(30);
  });

  it('never reports a negative comp on an empty cart', () => {
    const t = computePreviewTotals({ ...base, items: [], comped: true });
    expect(t.total).toBe(0);
    expect(t.compDiscount).toBe(0);
  });
});

describe('canSubmitOrder', () => {
  const totals = computePreviewTotals({ ...base, items: [line(20, 2)] }); // 40, above minimum

  const okInput = {
    totals,
    blocked: false,
    placing: false,
    pendingRecalc: false,
    descriptionValid: true,
    requiresDescription: true,
  };

  it('allows submission when everything is settled and valid', () => {
    expect(canSubmitOrder(okInput)).toBe(true);
  });

  it('refuses while a quantity change is still recalculating', () => {
    // Section 3: the server must never be handed a cart the customer has not
    // seen priced.
    expect(canSubmitOrder({ ...okInput, pendingRecalc: true })).toBe(false);
  });

  it('refuses while an order is already being placed', () => {
    expect(canSubmitOrder({ ...okInput, placing: true })).toBe(false);
  });

  it('refuses on an empty cart', () => {
    const empty = computePreviewTotals({ ...base, items: [] });
    expect(canSubmitOrder({ ...okInput, totals: empty })).toBe(false);
  });

  it('refuses below the delivery minimum', () => {
    const below = computePreviewTotals({ ...base, items: [line(20, 1)] });
    expect(canSubmitOrder({ ...okInput, totals: below })).toBe(false);
  });

  it('refuses delivery without a valid location description', () => {
    expect(canSubmitOrder({ ...okInput, descriptionValid: false })).toBe(false);
  });

  it('does not require a description for pickup', () => {
    const pickup = computePreviewTotals({ ...base, items: [line(20, 2)], orderType: 'pickup' });
    expect(canSubmitOrder({
      ...okInput, totals: pickup, requiresDescription: false, descriptionValid: false,
    })).toBe(true);
  });

  it('respects an upstream block reason (closed branch, no payment method)', () => {
    expect(canSubmitOrder({ ...okInput, blocked: true })).toBe(false);
  });
});
