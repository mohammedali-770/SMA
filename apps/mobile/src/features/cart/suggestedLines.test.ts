import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { describe, expect, it } from 'vitest';

import type { CartItem, Product } from '../../types/models';
import { cartOrderItems, cartOrderSignature, suggestedLines } from './cartOrderBody';
import { repriceCart } from './repriceCart';

const product = {
  id: 'p1',
  price: 7,
  isActive: true,
  variants: [],
  modifierGroupIds: [],
} as unknown as Product;
const line = (over: Partial<CartItem> = {}): CartItem => ({
  cartItemId: 'p1',
  product,
  selectedModifiers: {},
  quantity: 2,
  unitPrice: 7,
  ...over,
});

describe('lines added from the "You might also like" strip', () => {
  it('lists only the marked lines, with their size and quantity', () => {
    const tier = { id: 'v1' } as CartItem['variant'];
    expect(
      suggestedLines([line(), line({ suggested: true }), line({ suggested: true, variant: tier })]),
    ).toEqual([
      { product_id: 'p1', variant_id: null, quantity: 2 },
      { product_id: 'p1', variant_id: 'v1', quantity: 2 },
    ]);
  });

  it('never changes the order body or the key it is placed under', () => {
    expect(cartOrderItems([line({ suggested: true })])).toEqual(cartOrderItems([line()]));
    expect(cartOrderSignature([line({ suggested: true })])).toBe(cartOrderSignature([line()]));
  });

  it('survives a reprice', () => {
    const r = repriceCart([line({ suggested: true })], [{ ...product, price: 9 }], {});
    expect(r.items[0]).toMatchObject({ unitPrice: 9, suggested: true });
  });
});

describe('wiring', () => {
  const read = (p: string) => readFileSync(join(__dirname, '..', '..', p), 'utf8');

  it('marks both ways of adding from the strip, and nothing else', () => {
    const cart = read('features/cart/CartScreen.tsx');
    expect(cart).toContain("suggested: '1' }");
    expect(cart).toContain('cart.addItem(s.product, {}, 1, null, null, true)');
    expect(read('features/menu/HomeMenuScreen.tsx')).not.toContain('suggested');
  });

  it('is sent under the key the order is placed with, and is never awaited', () => {
    const src = read('features/checkout/CheckoutScreen.tsx');
    expect(src).toContain('recordOrderSuggestions(orderInput.idempotencyKey, suggestedLines(cart.items));');
    expect(src).not.toMatch(/await\s+recordOrderSuggestions/);
  });
});
