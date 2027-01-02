/**
 * What choosing another SAVED location at checkout means for the order.
 *
 * Pure and framework-free, so the vitest suite can exercise it directly.
 *
 * The branch follows the address, by the same rule as the order-type screen
 * (`resolveDeliveryBranch`). Checkout used to keep the old branch, so an address
 * that another branch serves was refused as "Outside delivery area". The server
 * still has the final say (place_order checks branch, area and every line).
 */
import { validateCartForBranch } from '../order/cartValidation';
import { resolveDeliveryBranch } from '../order/orderContext';
import type { GeoPoint } from '../../lib/geo';
import type { Branch, CartItem, DeliveryZone } from '../../types/models';

type Lookup = (id: string, branchId: string) => boolean;

export type LocationChange =
  /** No open branch delivers there: the order keeps the location it had. */
  | { kind: 'unserved' }
  | {
      kind: 'served';
      branch: Branch;
      branchChanged: boolean;
      /** Cart lines the NEW branch cannot make. Empty when the branch is the same:
       *  Place Order already checks those, and names them. */
      unavailable: CartItem[];
    };

export function decideLocationChange(input: {
  point: GeoPoint;
  branches: Branch[];
  zones: DeliveryZone[];
  currentBranchId: string | null;
  items: CartItem[];
  isAvailable: Lookup;
  isModifierAvailable: Lookup;
  isVariantAvailable: Lookup;
}): LocationChange {
  const branch = resolveDeliveryBranch(input.point, input.branches, input.zones);
  if (!branch) return { kind: 'unserved' };
  const branchChanged = branch.id !== input.currentBranchId;
  const unavailable = branchChanged
    ? validateCartForBranch(
        input.items,
        branch.id,
        input.isAvailable,
        input.isModifierAvailable,
        input.isVariantAvailable,
      ).invalid
    : [];
  return { kind: 'served', branch, branchChanged, unavailable };
}

/** The options of a line that the branch has closed, so the message can name them. */
export function closedOptions(item: CartItem, branchId: string, isModifierAvailable: Lookup) {
  return Object.values(item.selectedModifiers)
    .flat()
    .filter((m) => !isModifierAvailable(m.id, branchId));
}
