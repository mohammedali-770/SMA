import { describe, expect, it } from 'vitest';

import { FOCUS_CATEGORY_ID, FOCUS_PRODUCT_IDS, FOCUS_SLOTS, focusTier } from './suggestionFocus';
import { pickSuggestions, type ScoreContext, type SuggestionCandidate } from './suggestionScoring';
import { EMPTY_STATE } from './suggestionState';

const NAMED = [...FOCUS_PRODUCT_IDS];
const ctx: ScoreContext = {
  state: EMPTY_STATE,
  cartCategoryIds: ['meals'],
  cartSubtotal: 48,
  catalogSize: 40,
  curation: () => 0.5,
};

function item(id: string, categoryId: string, price: number): SuggestionCandidate {
  return {
    addability: 'one-tap',
    rank: 0,
    product: {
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
    },
  };
}
const named = NAMED.map((id) => item(id, FOCUS_CATEGORY_ID, 40)); // a poor price fit on purpose
const sides = ['s1', 's2', 's3', 's4'].map((id) => item(id, FOCUS_CATEGORY_ID, 40));
const others = ['o1', 'o2', 'o3', 'o4'].map((id, i) => item(id, `c${i}`, 12)); // a perfect price fit
const pick = (pool: SuggestionCandidate[], random = () => 0) =>
  pickSuggestions(pool, ctx, { focus: focusTier, focusSlots: FOCUS_SLOTS, random }).map((s) => s.product.id);

describe('side dishes focus', () => {
  it('the six named dishes come first, then two more side dishes, and nothing else', () => {
    const ids = pick([...others, ...sides, ...named]);
    expect(ids).toHaveLength(FOCUS_SLOTS);
    expect(new Set(ids.slice(0, 6))).toEqual(new Set(NAMED));
    expect(ids.slice(6).every((id) => id.startsWith('s'))).toBe(true);
  });

  it('a better score never lifts another item above a side dish', () => {
    expect(
      pick([...others, ...sides], () => 1)
        .slice(0, 4)
        .sort(),
    ).toEqual(['s1', 's2', 's3', 's4']);
  });

  it('with fewer than three side dishes left, other items fill up to the ordinary three', () => {
    const ids = pick([...others, sides[0]]);
    expect(ids).toHaveLength(3);
    expect(ids[0]).toBe('s1');
  });

  it('with no side dish at all the strip is the ordinary one', () => {
    expect(pick(others)).toEqual(pickSuggestions(others, ctx, { random: () => 0 }).map((s) => s.product.id));
  });

  it('a named id outside the section is not promoted', () => {
    expect(focusTier({ id: NAMED[0], categoryId: 'c1' })).toBe(0);
  });
});
