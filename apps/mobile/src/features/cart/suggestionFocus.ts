/**
 * The cart strip suggests side dishes only (owner request 2026-12-31, on trial:
 * he decides after a day whether to keep it). To go back, stop calling
 * `suggestibleProducts` in useCartSuggestions.ts.
 */
import type { Product } from '../../types/models';

/** "Side dishes" / «أطباق جانبية». The production id: a name can be edited in the console. */
export const SIDE_DISHES_CATEGORY_ID = 'ad2971b8-af58-403f-bc96-fb272793258b';

/**
 * The side dishes, or the whole menu when the section does not exist, so a
 * replaced category id brings back the ordinary strip instead of an empty one.
 */
export function suggestibleProducts(products: readonly Product[]): readonly Product[] {
  const sides = products.filter((p) => p.categoryId === SIDE_DISHES_CATEGORY_ID);
  return sides.length > 0 ? sides : products;
}
