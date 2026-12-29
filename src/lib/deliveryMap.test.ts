import { describe, expect, it } from 'vitest';

import {
  areaKm2,
  areasFromZones,
  branchGeometry,
  changedBranchIds,
  coverage,
  deliveringAreas,
  joinOverlaps,
  nextAreaAt,
  nextPinCrosses,
  ringCrossesItself,
  streetCells,
  whoServes,
  type DeliveryArea,
} from './deliveryMap';
import { pointInPolygon } from './geo';
import type { LngLat } from './googleMaps';

const square = (x: number, y: number, size = 0.02): LngLat[] => [
  [x, y],
  [x + size, y],
  [x + size, y + size],
  [x, y + size],
];
const area = (id: string, branchId: string | null, ...rings: LngLat[][]): DeliveryArea => ({
  id,
  branchId,
  rings,
});

describe('zones and areas', () => {
  const stored = {
    type: 'MultiPolygon' as const,
    coordinates: [
      [
        [
          [50.123456789, 26.1],
          [50.2, 26.1],
          [50.2, 26.2],
          [50.123456789, 26.1],
        ],
      ],
      [
        [
          [51, 26],
          [51.4, 26],
          [51.4, 26.4],
          [51, 26.4],
          [51, 26],
        ],
        [
          [51.1, 26.1],
          [51.2, 26.1],
          [51.2, 26.2],
          [51.1, 26.1],
        ],
      ],
    ],
  };

  it('splits a saved zone into areas and gathers it back exactly, holes included', () => {
    const areas = areasFromZones([{ branchId: 'a', isActive: true, geojson: stored }]);
    expect(areas).toHaveLength(2);
    expect(branchGeometry(areas, 'a')).toEqual(stored);
  });

  it('ignores an inactive zone, and gives null for a branch with no area', () => {
    expect(areasFromZones([{ branchId: 'a', isActive: false, geojson: stored }])).toEqual([]);
    expect(branchGeometry([], 'a')).toBeNull();
  });

  it('reports only the branches that changed; moving an area changes both', () => {
    const saved = [
      area('1', 'a', square(50, 26)),
      area('2', 'b', square(51, 26)),
      area('3', 'c', square(52, 26)),
    ];
    expect(changedBranchIds(saved, [...saved].reverse())).toEqual([]);
    const moved = [area('1', 'b', square(50, 26)), saved[1], saved[2]];
    expect(changedBranchIds(saved, moved).sort()).toEqual(['a', 'b']);
  });
});

describe('drawing', () => {
  it('refuses a pin whose line cuts an earlier one', () => {
    const pins: LngLat[] = [
      [0, 0],
      [2, 0],
      [2, 2],
      [1, 2],
    ];
    expect(nextPinCrosses(pins, [1, -1])).toBe(true);
    expect(nextPinCrosses(pins, [1, 1])).toBe(false);
  });

  it('sees a border that cuts itself', () => {
    expect(
      ringCrossesItself([
        [0, 0],
        [2, 2],
        [2, 0],
        [0, 2],
      ]),
    ).toBe(true);
    expect(ringCrossesItself(square(0, 0))).toBe(false);
  });

  it('measures an area in square km, less its holes', () => {
    const whole = areaKm2([square(50, 26, 0.1)]);
    expect(whole).toBeCloseTo(111.1, 0);
    expect(areaKm2([square(50, 26, 0.1), square(50.02, 26.02, 0.05)])).toBeCloseTo(whole * 0.75, 0);
  });
});

describe('joinOverlaps', () => {
  it('joins two overlapping areas of one branch, so the shared piece cannot become a hole', () => {
    const areas = [
      area('1', 'a', square(50, 26)),
      area('2', 'a', square(50.01, 26.01)),
      area('3', 'b', square(50, 26)),
    ];
    const joined = joinOverlaps(areas, 'a');
    expect(joined.filter((a) => a.branchId === 'a')).toHaveLength(1);
    expect(joined).toContain(areas[2]);
    const geometry = branchGeometry(joined, 'a');
    for (const p of [
      { lng: 50.005, lat: 26.005 },
      { lng: 50.015, lat: 26.015 },
      { lng: 50.025, lat: 26.025 },
    ]) {
      expect(pointInPolygon(p, geometry)).toBe(true);
    }
  });

  it('leaves separate areas untouched, even when their boxes overlap', () => {
    const areas = [
      area('1', 'a', [
        [50, 26],
        [50.02, 26],
        [50, 26.02],
      ]),
      area('2', 'a', [
        [50.02, 26.02],
        [50.02, 26.001],
        [50.001, 26.02],
      ]),
    ];
    expect(joinOverlaps(areas, 'a')).toBe(areas);
  });
});

describe('nextAreaAt', () => {
  it('moves through overlapping areas on repeated taps', () => {
    const areas = [area('1', 'a', square(50, 26)), area('2', 'b', square(50, 26))];
    const at = { lng: 50.01, lat: 26.01 };
    expect(nextAreaAt(areas, at, null)?.id).toBe('1');
    expect(nextAreaAt(areas, at, '1')?.id).toBe('2');
    expect(nextAreaAt(areas, at, '2')?.id).toBe('1');
    expect(nextAreaAt(areas, { lng: 40, lat: 20 }, null)).toBeNull();
  });
});

describe('whoServes', () => {
  const branch = (id: string, longitude: number, over = {}) => ({
    id,
    longitude,
    latitude: 26,
    isActive: true,
    deliveryEnabled: true,
    ...over,
  });
  const point = { lng: 50.01, lat: 26.01 };
  const areas = ['near', 'far', 'off'].map((id) => area(id, id, square(50, 26)));

  it('gives an overlap to the nearest open branch', () => {
    const rows = whoServes(point, [branch('far', 50.2), branch('near', 50.02)], areas);
    expect(rows.map((r) => [r.branchId, r.reason])).toEqual([
      ['near', 'serves'],
      ['far', 'farther'],
    ]);
  });

  it('passes to the next branch when the nearest is closed, paused or not delivering', () => {
    const far = branch('far', 50.2);
    for (const [over, reason] of [
      [{ isActive: false }, 'closed'],
      [{ deliveryTemporarilyClosed: true }, 'paused'],
      [{ deliveryEnabled: false }, 'delivery_off'],
    ] as const) {
      expect(whoServes(point, [far, branch('near', 50.02, over)], areas).map((r) => r.reason)).toEqual([
        reason,
        'serves',
      ]);
    }
  });

  it('is empty where no area reaches', () => {
    expect(whoServes({ lng: 40, lat: 20 }, [branch('near', 50.02)], areas)).toEqual([]);
  });
});

describe('coverage', () => {
  it('is 0% with no areas and 100% with everything inside one', () => {
    expect(streetCells.length).toBeGreaterThan(5000);
    expect(coverage([]).percent).toBe(0);
    expect(coverage([]).uncovered[0].share).toBe(1);
    expect(coverage([area('1', 'a', square(49, 26, 2))])).toEqual({ percent: 100, uncovered: [] });
  });

  it('does not count a branch whose delivery is switched off, nor an unassigned area', () => {
    const areas = [
      area('1', 'on', square(50, 26)),
      area('2', 'off', square(50, 26)),
      area('3', null, square(50, 26)),
    ];
    expect(
      deliveringAreas(areas, [{ id: 'on' }, { id: 'off', deliveryEnabled: false }]).map((a) => a.id),
    ).toEqual(['1']);
  });
});
