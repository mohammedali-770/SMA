/**
 * Framework-free decision helpers for the Checkout screen's two interaction
 * hazards: the quantity stepper (never drop a line without confirming) and the
 * sticky footer's single blocking message (say the right reason the button is
 * dead). Kept pure and unit-tested so these rules can be verified without a
 * renderer — CheckoutScreen is a thin wrapper that maps these decisions onto
 * cart calls and localized copy.
 */
import type { LoyaltyRedemptionSettings, LoyaltySettings } from '../../types/models';
import { computePreviewTotals, type PreviewInput, type PreviewTotals } from './previewTotals';

export type QuantityAction =
  | { kind: 'ignore' } // a change is already settling for this line — drop the tap
  | { kind: 'confirm-remove' } // a decrement that would remove the line
  | { kind: 'apply'; direction: 1 | -1 };

/**
 * Decide what a single quantity-stepper tap should do.
 *
 * `recalcActive` is the caller's SYNCHRONOUS guard (a ref, not React state).
 * A second "−" dispatched in the same frame — before React commits the first —
 * must see the guard already set and be ignored. State cannot do this: both
 * taps would read the same pre-commit value and both would fall through. The
 * old code set and cleared the guard in the same handler, so it never survived a
 * render and was a no-op — two fast "−" at qty 2 both read quantity===2, neither
 * hit the confirm branch, and the functional decrement ran 2→1→0, silently
 * dropping the line past the "Remove this item?" modal.
 *
 * With the guard held across the settle: the first tap applies (2→1) and the
 * second is ignored; a genuine tap at qty 1 always routes to confirm-remove, so
 * no rapid sequence can remove a line without the modal.
 */
export function decideQuantityChange(input: {
  recalcActive: boolean;
  quantity: number;
  direction: 1 | -1;
}): QuantityAction {
  if (input.recalcActive) return { kind: 'ignore' };
  if (input.direction === -1 && input.quantity <= 1) return { kind: 'confirm-remove' };
  return { kind: 'apply', direction: input.direction };
}

export type BlockReason =
  | 'no-branch'
  | 'branch-closed'
  | 'no-order-type'
  | 'empty-cart'
  | 'below-minimum'
  | 'no-payment'
  | 'delivery-unserviceable'
  | 'need-description'
  | 'need-name'
  | 'no-payment-selected';

/**
 * The single blocking reason for the sticky footer, in priority order.
 *
 * `empty-cart` is checked BEFORE `below-minimum`: removing the last delivery
 * line must read "your cart is empty", not "below the delivery minimum". An
 * empty cart is trivially under every minimum, so the minimum check would
 * otherwise win and show a nonsensical "add X more" for a cart with nothing in
 * it. Everything upstream of the cart (no branch / closed / no order type) still
 * outranks both.
 *
 * `paymentBlocked` and `paymentUnselected` ARE TWO DIFFERENT PROBLEMS and used
 * to be one input. Collapsing them was harmless only while checkout preselected
 * a method, because "unselected" could then only mean "nothing is available".
 * Since the customer now chooses explicitly (owner decision, 2026-09-14) the
 * ordinary state of a freshly opened checkout is "available, not yet chosen" —
 * and telling that customer "No payment method is available" would be a plain
 * lie about the shop, sending them away from an order they could have placed.
 *
 * They also sit at opposite ends of this list, which is the second half of the
 * same point. `no-payment` is an OUTAGE: nothing the customer does fixes it, so
 * it belongs up with the other shop-level problems. `no-payment-selected` is an
 * incomplete form, like `need-description`, and it is fixed by one tap on a
 * control already on screen — so it goes LAST, after every problem that needs
 * the customer to go somewhere else. Ranking it earlier would invite them to
 * tap the radio and then meet a second blocker they could have been told about
 * first.
 *
 * `need-name` is an incomplete form too. It ranks just before the payment
 * method because its field sits above the picker on the page.
 */
export function resolveBlockReason(input: {
  hasBranch: boolean;
  branchOpen: boolean;
  hasOrderType: boolean;
  isEmpty: boolean;
  belowMinimum: boolean;
  /** No method is enabled at all — an outage; the customer can do nothing. */
  paymentBlocked: boolean;
  deliveryBlocked: boolean;
  needsDescription: boolean;
  /** The account has no name yet and no usable one is typed on this screen. */
  needsName: boolean;
  /** A method IS available and the customer has not chosen one yet. */
  paymentUnselected: boolean;
}): BlockReason | null {
  if (!input.hasBranch) return 'no-branch';
  if (!input.branchOpen) return 'branch-closed';
  if (!input.hasOrderType) return 'no-order-type';
  if (input.isEmpty) return 'empty-cart';
  if (input.belowMinimum) return 'below-minimum';
  if (input.paymentBlocked) return 'no-payment';
  if (input.deliveryBlocked) return 'delivery-unserviceable';
  if (input.needsDescription) return 'need-description';
  if (input.needsName) return 'need-name';
  if (input.paymentUnselected) return 'no-payment-selected';
  return null;
}

/**
 * Whether an applied coupon still describes the basket in front of the
 * customer.
 *
 * `validate_coupon` is a function of (code, subtotal): minimum-spend rules and
 * percentage discounts both move with the basket. `place_order` re-runs it
 * against the RECOMPUTED subtotal and raises `Coupon rejected: %` when it no
 * longer holds, as does `begin_checkout_session`. So a coupon carried past a
 * cart change is not a cosmetically wrong number on the totals card — it is an
 * order that fails at submit, after the customer has committed to paying.
 *
 * Only an APPLIED coupon (`ok`) is subject to this. A rejection message is
 * about the code the customer typed, not about the basket, and dropping it
 * would erase the explanation they are reading.
 *
 * The comparison is deliberately exact rather than tolerant. Cart subtotals are
 * built from `round2`-ed unit prices, so equal baskets produce equal numbers;
 * an epsilon here would only widen the window in which the client shows a
 * discount the server will refuse.
 */
export function appliedCouponSurvives(
  applied: { ok: boolean; subtotal: number } | null | undefined,
  currentSubtotal: number,
): boolean {
  if (!applied) return false;
  if (!applied.ok) return true; // a rejection message is about the code, not the cart
  return applied.subtotal === currentSubtotal;
}

/**
 * What to do when the comped membership read at submission disagrees with the
 * one this screen was painted from.
 *
 * An administrator can revoke a comp while checkout sits open. The mount-time
 * read never re-runs — the customer has not changed — so the screen would keep
 * showing 0.00 while `place_order` re-reads the now-inactive membership and
 * charges in full. That is the customer being charged MORE than they were
 * shown, which is the one direction that is never acceptable.
 *
 * The three outcomes are deliberately asymmetric:
 *
 *   'block'   the comp was LOST. Correct the screen and refuse this submission,
 *             so the customer sees the real total before committing to it.
 *   'update'  the comp was GAINED. Charging less than was displayed breaks
 *             nothing, so this only corrects the screen and lets the order go.
 *   'none'    nothing changed, or the read could not answer (`null`). An
 *             unknown answer must never block: the server is the authority, and
 *             a flaky network is not a reason to refuse a valid order. This is
 *             the same rule the availability refresh in the same function
 *             already follows.
 */
export function decideCompChange(input: {
  /** What the totals card is currently showing. */
  displayed: boolean;
  /** The fresh read; `null` when it could not be determined. */
  fresh: boolean | null;
}): { action: 'none' | 'update' | 'block'; comped: boolean } {
  if (input.fresh === null || input.fresh === input.displayed) {
    return { action: 'none', comped: input.displayed };
  }
  return { action: input.fresh ? 'update' : 'block', comped: input.fresh };
}

/**
 * The same question for the loyalty CHANNEL rule, and the same answer shape.
 *
 * `app_settings.loyalty_pickup_only` decides whether a delivery order may
 * redeem points (20260907120000). `CatalogProvider` reads the settings row once,
 * on its initial catalog load; its foreground refresh reloads availability,
 * modifier availability and branches, and NOT settings. So an administrator who
 * turns the rule on while a delivery checkout sits open leaves this screen
 * offering a redemption that `place_order` will refuse -- the customer charged
 * MORE than they were shown, which is the same unacceptable direction
 * `decideCompChange` above exists to prevent. Raised in review on PR #334.
 *
 * `redeeming` is what makes this different from the comp case. Losing the
 * ability to redeem matters only to a customer who was actually spending points;
 * for everyone else nothing was promised, so the screen is corrected and the
 * order goes through untouched. Blocking there would refuse a perfectly good
 * order to protect a discount nobody asked for.
 *
 *   'block'   the channel rule closed AND points were being spent. Correct the
 *             screen and refuse this submission.
 *   'update'  it closed while nothing was being spent, or it OPENED. Correct
 *             the screen and continue -- charging less than displayed, or the
 *             same, breaks nothing.
 *   'none'    unchanged, or the read could not answer (`null`). An unknown
 *             answer must never block, for the reason given above.
 */
export function decideLoyaltyChannelChange(input: {
  /** Whether this order is currently spending points. */
  redeeming: boolean;
  /** Whether the screen was painted as able to redeem. */
  displayedChannelOk: boolean;
  /** The fresh answer for THIS order type; `null` when it could not be read. */
  freshChannelOk: boolean | null;
}): { action: 'none' | 'update' | 'block'; channelOk: boolean } {
  if (input.freshChannelOk === null || input.freshChannelOk === input.displayedChannelOk) {
    return { action: 'none', channelOk: input.displayedChannelOk };
  }
  const lost = !input.freshChannelOk;
  return {
    action: lost && input.redeeming ? 'block' : 'update',
    channelOk: input.freshChannelOk,
  };
}

/**
 * The redemption settings checkout computes with: the freshest copy read
 * during this checkout when there is one, the launch-time snapshot otherwise.
 *
 * The fallback is the launch-time value EXACTLY, never something looser. A read
 * that failed must leave the screen as it would have been without it, and the
 * defaults for a settings row that never loaded are the ones that withhold:
 * loyalty off, pickup only, no minimum known (`Infinity`), no point value.
 */
export function effectiveLoyaltyRedemption(
  launch: LoyaltySettings | null | undefined,
  fresh: LoyaltyRedemptionSettings | null,
): LoyaltyRedemptionSettings {
  if (fresh) return fresh;
  return {
    isEnabled: launch?.isEnabled ?? false,
    pickupOnly: launch?.pickupOnly ?? true,
    minPointsToRedeem: launch?.minPointsToRedeem ?? Infinity,
    discountPerPoint: launch?.discountPerPoint ?? 0,
  };
}

/**
 * The summary's input, with these redemption settings in place of whatever it
 * was built with. The points asked for are kept, because that is what is sent;
 * with loyalty switched off the server uses none of them, so neither does this.
 */
export function withLoyaltyRedemption(input: PreviewInput, s: LoyaltyRedemptionSettings): PreviewInput {
  return {
    ...input,
    loyaltyPoints: s.isEnabled ? input.loyaltyPoints : 0,
    discountPerPoint: s.discountPerPoint,
    minPointsToRedeem: s.minPointsToRedeem,
    loyaltyPickupOnly: s.pickupOnly,
  };
}

/**
 * What to do when the redemption settings read at submission would change the
 * points figures the summary is showing.
 *
 * `decideLoyaltyChannelChange` covers one of the four settings; this covers the
 * whole redemption. An administrator can change `min_points_to_redeem`,
 * `discount_per_point` or `loyalty_enabled` while checkout sits open, and the
 * server applies the new values to this order. So the summary is recomputed
 * with the fresh settings, for the same cart and the same points asked for, and
 * compared with what is on screen.
 *
 *   'block'   the points discount or the points used would differ. The screen
 *             takes the fresh settings and this submission is refused, so the
 *             customer sees the real figures before committing to them.
 *             EITHER direction blocks, unlike the comp: a lower minimum would
 *             spend points the screen said would not be spent, and points are
 *             the customer's money too.
 *   'none'    the figures are the same, or the read could not answer (`null`).
 *             An unknown answer never blocks: the server is the authority, and
 *             a flaky network is not a reason to refuse a valid order.
 */
export function decideLoyaltyRedemptionChange(input: {
  /** The input the summary on screen was computed from. */
  displayedInput: PreviewInput;
  /** The summary on screen. */
  displayed: PreviewTotals;
  /** The fresh settings; `null` when they could not be read. */
  fresh: LoyaltyRedemptionSettings | null;
}): { action: 'none' | 'block' } {
  if (input.fresh === null) return { action: 'none' };
  const next = computePreviewTotals(withLoyaltyRedemption(input.displayedInput, input.fresh));
  const same =
    next.loyaltyDiscount === input.displayed.loyaltyDiscount &&
    next.loyaltyPointsRedeemed === input.displayed.loyaltyPointsRedeemed &&
    next.total === input.displayed.total;
  return { action: same ? 'none' : 'block' };
}
