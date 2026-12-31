/**
 * What the cart strip promotes right now: the side dishes (owner request
 * 2026-12-31). PURE data plus one lookup, kept apart from the scoring so a
 * change of focus is a change to this file only.
 *
 * Production ids, not names: a product or category can be renamed in the
 * console. An id that no longer exists matches nothing, and the strip falls
 * back to its ordinary ranking, so a stale id can never empty it.
 */
import type { Product } from '../../types/models';

/** "Side dishes" / «أطباق جانبية». */
export const FOCUS_CATEGORY_ID = 'ad2971b8-af58-403f-bc96-fb272793258b';

/** The dishes the owner named. They come before the rest of the section. */
export const FOCUS_PRODUCT_IDS: ReadonlySet<string> = new Set([
  '98e10d9b-7451-426b-9ba1-f2db62cf627e', // Macaroni Béchamel
  'a0452c64-bd47-4e6a-9ccc-02f8ee48fc55', // Mutabbal
  'f71b7a53-df15-4b75-bfee-6199db7927a1', // Hummus
  'cd5f89bf-03a0-4ef7-a2ce-7ca3fdf56291', // Cookie
  '976087e5-1ce1-4a89-be71-07dcd9d6832a', // Mozzarella sticks
  '04a8c2e9-1a52-40f5-a897-69f2cbae999b', // Jalapeño
]);

/** The six named dishes, plus two that rotate through the rest of the section. */
export const FOCUS_SLOTS = 8;

/** 2 = a named dish, 1 = another side dish, 0 = everything else. */
export function focusTier(product: Pick<Product, 'id' | 'categoryId'>): number {
  if (product.categoryId !== FOCUS_CATEGORY_ID) return 0;
  return FOCUS_PRODUCT_IDS.has(product.id) ? 2 : 1;
}
