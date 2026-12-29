/**
 * The options a product opens with. PURE, so it is unit-tested under Node.
 *
 * An administrator chooses them for each product in the console (Menu > Options). Lettuce and cheese are normally in the sandwich, so the customer
 * unticks what they do not want rather than ticking what was always there.
 *
 * Two chosen options are still left unticked:
 *   - a PRICED one: ticking it would charge the customer for something they did
 *     not choose. The console refuses to choose one, but a price can be added in
 *     Lazywait afterwards;
 *   - one the branch has closed, which `place_order` would refuse.
 */
import type { Modifier, ModifierGroup } from '../../types/models';

export function defaultOptions(
  defaultIds: string[],
  groups: ModifierGroup[],
  isModifierAvailable: (modifierId: string) => boolean,
): { [groupId: string]: Modifier[] } {
  const out: { [groupId: string]: Modifier[] } = {};
  for (const g of groups) {
    const picks = g.modifiers
      .filter((m) => defaultIds.includes(m.id) && m.price === 0 && isModifierAvailable(m.id))
      .slice(0, g.maxSelection);
    if (picks.length > 0) out[g.id] = picks;
  }
  return out;
}
