import { describe, expect, it } from 'vitest';

import type { Product } from '../../types/models';
import { SIDE_DISHES_CATEGORY_ID, suggestibleProducts } from './suggestionFocus';
import { eligibleCandidates, pickSuggestions } from './suggestionScoring';
import { EMPTY_STATE } from './suggestionState';

function item(id: string, categoryId: string, price: number): Product {
  return {
    id,
    categoryId,
    price,
    nameEn: id,
    nameAr: id,
    descriptionEn: '',
    descriptionAr: '',
    imageUrl: '',
    calories: 0,
    isActive: true,
    modifierGroupIds: [],
    variants: [],
  };
}

// The others fit the cart's price far better, so score alone would pick them.
const others = ['o1', 'o2', 'o3'].map((id, i) => item(id, `c${i}`, 12));
const sides = ['s1', 's2', 's3', 's4'].map((id) => item(id, SIDE_DISHES_CATEGORY_ID, 60));

describe('side dishes only', () => {
  it('the strip is three cards, all of them side dishes', () => {
    const products = suggestibleProducts([...others, ...sides]);
    const candidates = eligibleCandidates({
      products,
      branchId: 'b1',
      cartProductIds: new Set(['s1']),
      excludedProductIds: new Set(),
      isOrderable: () => true,
      groupsFor: () => [],
    });
    const picked = pickSuggestions(candidates, {
      state: EMPTY_STATE,
      cartCategoryIds: ['c0'],
      cartSubtotal: 48,
      catalogSize: products.length,
    });
    expect(picked.map((s) => s.product.id).sort()).toEqual(['s2', 's3', 's4']);
  });

  it('falls back to the whole menu when the section is gone', () => {
    expect(suggestibleProducts(others)).toEqual(others);
  });
});
