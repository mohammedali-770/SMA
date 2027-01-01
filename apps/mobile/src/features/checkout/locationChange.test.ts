import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { closedOptions, decideLocationChange } from './locationChange';
import type { Branch, CartItem, DeliveryZone } from '../../types/models';

const branch = (id: string, lat: number, over: Partial<Branch> = {}) =>
  ({
    id,
    nameEn: id,
    nameAr: id,
    latitude: lat,
    longitude: 50,
    isActive: true,
    deliveryEnabled: true,
    ...over,
  }) as Branch;
const zone = (branchId: string, south: number) =>
  ({
    id: `z-${branchId}`,
    branchId,
    isActive: true,
    geojson: {
      type: 'Polygon',
      coordinates: [
        [
          [49, south],
          [51, south],
          [51, south + 1],
          [49, south + 1],
          [49, south],
        ],
      ],
    },
  }) as unknown as DeliveryZone;
const line = (id: string, over: Partial<CartItem> = {}) =>
  ({
    cartItemId: `c-${id}`,
    product: { id, isActive: true },
    selectedModifiers: {},
    quantity: 1,
    ...over,
  }) as unknown as CartItem;

const yes = () => true;
const base = {
  point: { lat: 27.5, lng: 50 },
  branches: [branch('a', 26.5), branch('b', 27.5)],
  zones: [zone('a', 26), zone('b', 27)],
  currentBranchId: 'a',
  items: [line('p1'), line('p2')],
  isAvailable: yes,
  isModifierAvailable: yes,
  isVariantAvailable: yes,
};

describe('changing the delivery location at checkout', () => {
  it('moves the order to the branch that serves the new location', () => {
    expect(decideLocationChange(base)).toMatchObject({
      kind: 'served',
      branch: { id: 'b' },
      branchChanged: true,
      unavailable: [],
    });
  });

  it('keeps the branch when it serves the new location too', () => {
    const r = decideLocationChange({ ...base, point: { lat: 26.2, lng: 50 }, isAvailable: () => false });
    // Nothing is reported for the same branch: Place Order names those itself.
    expect(r).toMatchObject({ kind: 'served', branch: { id: 'a' }, branchChanged: false, unavailable: [] });
  });

  it('is refused when no branch serves the point, or the one that does cannot deliver now', () => {
    expect(decideLocationChange({ ...base, point: { lat: 10, lng: 50 } }).kind).toBe('unserved');
    for (const over of [
      { isActive: false },
      { deliveryEnabled: false },
      { deliveryTemporarilyClosed: true },
    ]) {
      expect(
        decideLocationChange({ ...base, branches: [branch('a', 26.5), branch('b', 27.5, over)] }).kind,
      ).toBe('unserved');
    }
  });

  it('lists lines whose product, option or size the new branch has closed', () => {
    const items = [
      line('p1'),
      line('p2'),
      line('p3', { selectedModifiers: { g: [{ id: 'm1' }, { id: 'm2' }] } } as unknown as Partial<CartItem>),
      line('p4', { variant: { id: 'v1' } } as unknown as Partial<CartItem>),
    ];
    const r = decideLocationChange({
      ...base,
      items,
      isAvailable: (id, b) => !(id === 'p2' && b === 'b'),
      isModifierAvailable: (id, b) => !(id === 'm1' && b === 'b'),
      isVariantAvailable: (id, b) => !(id === 'v1' && b === 'b'),
    });
    expect(r.kind === 'served' && r.unavailable.map((i) => i.product.id)).toEqual(['p2', 'p3', 'p4']);
    expect(closedOptions(items[2], 'b', (id) => id !== 'm1').map((m) => m.id)).toEqual(['m1']);
  });
});

describe('the checkout screen around it', () => {
  const screen = readFileSync(resolve(__dirname, './CheckoutScreen.tsx'), 'utf8');

  it('moves the branch with the address, in the shared order context', () => {
    const apply = screen.slice(
      screen.indexOf('const applyLocation'),
      screen.indexOf('const confirmLocationChange'),
    );
    expect(apply).toContain('setAddressId(next.id)');
    expect(apply).toContain('orderCtx.setDelivery({ branch, addressId: next.id');
  });

  it('removes cart lines only after the customer agrees, and blocks Place Order while checking', () => {
    const confirm = screen.slice(
      screen.indexOf('const confirmLocationChange'),
      screen.indexOf('const removeUnavailableAndChange'),
    );
    expect(confirm).not.toContain('removeLine');
    expect(screen).toContain('onConfirm={removeUnavailableAndChange}');
    expect(screen).toContain('recovering || checkingLocation');
  });
});
