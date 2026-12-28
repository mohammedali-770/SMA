/**
 * The first-order gift: what it is worth on this cart, and what to say about it.
 * Framework-free. The server decides who may use it (`first_order_refusal`) and
 * prices it (`validate_coupon`, 20261227120000); this only shows the same
 * figure before the order is placed.
 */
import { technicalText } from '../../lib/errors/userMessage';

export interface FirstOrderOffer {
  code: string;
  type: 'percentage' | 'fixed';
  value: number;
  minOrder: number;
  maxDiscount: number | null;
}

export interface GiftOnOrder {
  /**
   * applied: in this order's total. below: the cart is under the minimum.
   * replaced: a promo code is using the order's one code slot.
   */
  state: 'none' | 'applied' | 'below' | 'replaced';
  discount: number;
  /** How much more reaches the minimum; 0 unless `below`. */
  missing: number;
  /** The code to send, or null when the gift is not in this order. */
  code: string | null;
}

/** first_order_offer()'s answer, or null when there is no gift for the caller. */
export function mapFirstOrderOffer(raw: unknown): FirstOrderOffer | null {
  const o = raw as Record<string, unknown> | null;
  if (!o || typeof o !== 'object' || o.available !== true || typeof o.code !== 'string') return null;
  const value = Number(o.value);
  if (!Number.isFinite(value) || value <= 0) return null;
  return {
    code: o.code,
    type: o.type === 'percentage' ? 'percentage' : 'fixed',
    value,
    minOrder: Number(o.min_order) || 0,
    maxDiscount: o.max_discount == null ? null : Number(o.max_discount),
  };
}

/** Whole halalas, as numeric(10,2) holds them. */
const halalas = (n: number) => Math.round(n * 100);

const NONE: GiftOnOrder = { state: 'none', discount: 0, missing: 0, code: null };

export function giftForOrder(
  offer: FirstOrderOffer | null | undefined,
  subtotal: number,
  { promoApplied, comped }: { promoApplied: boolean; comped: boolean },
): GiftOnOrder {
  if (!offer || comped || subtotal <= 0) return NONE;
  if (promoApplied) return { ...NONE, state: 'replaced' };
  if (subtotal < offer.minOrder)
    return { ...NONE, state: 'below', missing: (halalas(offer.minOrder) - halalas(subtotal)) / 100 };
  // validate_coupon, step for step.
  let discount =
    offer.type === 'percentage' ? Math.round((halalas(subtotal) * offer.value) / 100) / 100 : offer.value;
  if (offer.maxDiscount !== null) discount = Math.min(discount, offer.maxDiscount);
  discount = Math.min(discount, subtotal);
  return { state: 'applied', discount, missing: 0, code: offer.code };
}

/**
 * Does the gift, read again at submission, change the total on screen? An
 * unknown answer (undefined) and an ended gift (null) do not stop the order:
 * the server refuses a code that cannot be used.
 */
export function shouldStopForGift(
  shownDiscount: number,
  fresh: FirstOrderOffer | null | undefined,
  subtotal: number,
  order: { promoApplied: boolean; comped: boolean },
): boolean {
  if (!fresh || order.promoApplied || order.comped) return false;
  return giftForOrder(fresh, subtotal, order).discount !== shownDiscount;
}

/** The server refused the order's code ("Coupon rejected: ..."). */
export function giftRefused(err: unknown): boolean {
  return /coupon rejected:|coupon usage limit reached/i.test(technicalText(err));
}
