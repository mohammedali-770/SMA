/**
 * The shared delivery map's model: every branch's delivery areas on ONE map.
 *
 * Pure (no React, no google.*), so everything that decides what gets saved is
 * unit-tested. The database keeps one active row per branch whose polygon may
 * hold several parts; on the map each part is its own AREA, and saving gathers
 * a branch's areas back into that one row.
 *
 * Which branch takes an order when areas overlap is NOT decided here. The app
 * already picks the nearest open branch that covers the address
 * (`deliveryEligibleBranches` in geo.ts), and the "try a customer" answer on
 * this map calls that same function rather than restating the rule.
 */
import polygonClipping, { type MultiPolygon } from 'polygon-clipping';

import residential from './data/residentialStreets.json';
import {
  deliveryEligibleBranches,
  distanceKm,
  pointInPolygon,
  type BranchLike,
  type GeoJSONGeometry,
  type GeoPoint,
} from './geo';
import { closeRing, geometryToPolygons, openRing, polygonsToGeometry, type LngLat } from './googleMaps';

export interface DeliveryArea {
  id: string;
  /** Null only between closing a new area and choosing its branch. */
  branchId: string | null;
  /** OPEN rings, [lng, lat]: ring 0 is the border, any others are holes. */
  rings: LngLat[][];
}

/**
 * One colour per branch, assigned by position. Literals because the map SDK
 * paints to its own canvas and cannot read a CSS custom property.
 */
const BRANCH_COLORS = [
  '#0F8B8D',
  '#2F5FD0',
  '#7A3FC4',
  '#C77700',
  '#4F7D1F',
  '#B0308A',
  '#1D86C9',
  '#8A5A2B',
  '#3C4AA8',
  '#0B8F5A',
  '#A3456B',
  '#6B7A00',
];
/** A branch whose delivery is switched off, and any area it still holds. */
export const NOT_DELIVERING_COLOR = '#8A8192';
export const branchColor = (index: number): string => BRANCH_COLORS[index % BRANCH_COLORS.length];

let nextId = 0;
export const newAreaId = (): string => `area-${++nextId}`;

/** New pins carry 6 decimals (about 10 cm); stored pins are never rounded. */
export const toPin = (p: GeoPoint): LngLat => [Number(p.lng.toFixed(6)), Number(p.lat.toFixed(6))];

export const hasLocation = (b: { latitude: number; longitude: number }): boolean =>
  Number.isFinite(b.latitude) && Number.isFinite(b.longitude) && !(b.latitude === 0 && b.longitude === 0);

export function areasFromZones(
  zones: { branchId: string; isActive: boolean; geojson: GeoJSONGeometry }[],
): DeliveryArea[] {
  return zones
    .filter((z) => z.isActive && z.geojson)
    .flatMap((z) =>
      geometryToPolygons(z.geojson).map((rings) => ({ id: newAreaId(), branchId: z.branchId, rings })),
    );
}

/** The one geometry a branch's areas are saved as, or null when it has none. */
export function branchGeometry(areas: DeliveryArea[], branchId: string): GeoJSONGeometry | null {
  return polygonsToGeometry(
    areas.filter((a) => a.branchId === branchId).map((a) => a.rings),
  ) as GeoJSONGeometry | null;
}

const shapeKey = (areas: DeliveryArea[], branchId: string): string =>
  areas
    .filter((a) => a.branchId === branchId)
    .map((a) => JSON.stringify(a.rings))
    .sort()
    .join('|');

/** Branches whose areas differ from the saved ones. Only these are written. */
export function changedBranchIds(saved: DeliveryArea[], current: DeliveryArea[]): string[] {
  const ids = new Set(
    [...saved, ...current].map((a) => a.branchId).filter((id): id is string => id !== null),
  );
  return [...ids].filter((id) => shapeKey(saved, id) !== shapeKey(current, id));
}

// --- geometry -------------------------------------------------------------

const turn = (a: LngLat, b: LngLat, c: LngLat): number =>
  (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);

const segmentsCross = (a: LngLat, b: LngLat, c: LngLat, d: LngLat): boolean =>
  turn(a, b, c) * turn(a, b, d) < 0 && turn(c, d, a) * turn(c, d, b) < 0;

/** Would the line from the last pin to `next` cut a line already drawn? */
export function nextPinCrosses(pins: LngLat[], next: LngLat): boolean {
  const last = pins[pins.length - 1];
  for (let i = 0; i < pins.length - 2; i++) {
    if (segmentsCross(pins[i], pins[i + 1], last, next)) return true;
  }
  return false;
}

/** Does the closed border cut itself? */
export function ringCrossesItself(ring: LngLat[]): boolean {
  const n = ring.length;
  for (let i = 0; i < n; i++) {
    for (let j = i + 2; j < n; j++) {
      if (i === 0 && j === n - 1) continue; // neighbours through the closing line
      if (segmentsCross(ring[i], ring[i + 1], ring[j], ring[(j + 1) % n])) return true;
    }
  }
  return false;
}

const KM_PER_DEGREE = 111.195;

/** Square km of the border, holes taken off. Flat-earth is exact enough here. */
export function areaKm2(rings: LngLat[][]): number {
  const one = (ring: LngLat[]): number => {
    if (ring.length < 3) return 0;
    const [ox, oy] = ring[0];
    const sum = ring.reduce((s, p, i) => {
      const q = ring[(i + 1) % ring.length];
      return s + (p[0] - ox) * (q[1] - oy) - (q[0] - ox) * (p[1] - oy);
    }, 0);
    return Math.abs(sum / 2) * KM_PER_DEGREE ** 2 * Math.cos((oy * Math.PI) / 180);
  };
  return rings.reduce((total, ring, i) => (i === 0 ? one(ring) : total - one(ring)), 0);
}

export function areaCenter(area: DeliveryArea): GeoPoint {
  const ring = area.rings[0];
  return {
    lng: ring.reduce((s, p) => s + p[0], 0) / ring.length,
    lat: ring.reduce((s, p) => s + p[1], 0) / ring.length,
  };
}

const areaContains = (area: DeliveryArea, point: GeoPoint): boolean =>
  pointInPolygon(point, { type: 'Polygon', coordinates: area.rings });

type Box = [number, number, number, number];
const boxOf = (area: DeliveryArea): Box =>
  area.rings[0].reduce<Box>(
    (b, [x, y]) => [Math.min(b[0], x), Math.min(b[1], y), Math.max(b[2], x), Math.max(b[3], y)],
    [Infinity, Infinity, -Infinity, -Infinity],
  );

/**
 * Join a branch's areas where they overlap.
 *
 * NOT cosmetic. The server repairs what it is sent with ST_MakeValid, which
 * reads two overlapping parts of one MultiPolygon as even-odd: the shared piece
 * would silently become a HOLE and customers in it would be refused. Joining
 * them first is what keeps "inside either area" covered. Areas that touch
 * nothing are returned exactly as they are.
 */
export function joinOverlaps(areas: DeliveryArea[], branchId: string): DeliveryArea[] {
  const own = areas.filter((a) => a.branchId === branchId);
  const boxes = own.map(boxOf);
  const touches = (i: number) =>
    boxes.some(
      (b, j) =>
        j !== i && b[0] <= boxes[i][2] && b[2] >= boxes[i][0] && b[1] <= boxes[i][3] && b[3] >= boxes[i][1],
    );
  const near = own.filter((_, i) => touches(i));
  if (near.length < 2) return areas;

  const [first, ...rest] = near.map((a): MultiPolygon => [a.rings.map((r) => closeRing(r))]);
  const joined = polygonClipping.union(first, ...rest);
  // Same number of parts: they were close but separate, so keep the originals.
  if (joined.length === near.length) return areas;
  return [
    ...areas.filter((a) => !near.includes(a)),
    ...joined.map((rings) => ({
      id: newAreaId(),
      branchId,
      rings: rings.map((r) => openRing(r as LngLat[])),
    })),
  ];
}

/** Areas under a tap, so tapping again on an overlap can move to the next. */
export function nextAreaAt(
  areas: DeliveryArea[],
  point: GeoPoint,
  selectedId: string | null,
): DeliveryArea | null {
  const hits = areas.filter((a) => areaContains(a, point));
  if (hits.length === 0) return null;
  return hits[(hits.findIndex((a) => a.id === selectedId) + 1) % hits.length];
}

// --- who gets this customer -----------------------------------------------

export type CoverReason = 'serves' | 'farther' | 'closed' | 'delivery_off' | 'paused';
export interface CoveringBranch {
  branchId: string;
  km: number;
  reason: CoverReason;
}

/** Every branch whose area holds the point, nearest first, and why it does or does not get the order. */
export function whoServes(point: GeoPoint, branches: BranchLike[], areas: DeliveryArea[]): CoveringBranch[] {
  const zones = areas.flatMap((a) =>
    a.branchId
      ? [
          {
            branchId: a.branchId,
            isActive: true,
            geojson: { type: 'Polygon' as const, coordinates: a.rings },
          },
        ]
      : [],
  );
  const winner = deliveryEligibleBranches(point, branches, zones)[0]?.id;
  return branches
    .filter((b) => areas.some((a) => a.branchId === b.id && areaContains(a, point)))
    .map((b): CoveringBranch => ({
      branchId: b.id,
      km: distanceKm(point, { lat: b.latitude, lng: b.longitude }),
      reason:
        b.id === winner
          ? 'serves'
          : !(b.deliveryEnabled ?? true)
            ? 'delivery_off'
            : !b.isActive
              ? 'closed'
              : b.deliveryTemporarilyClosed
                ? 'paused'
                : 'farther',
    }))
    .sort((a, b) => a.km - b.km);
}

// --- coverage -------------------------------------------------------------

/**
 * Where people live, as ~110 m squares that hold residential streets, from
 * OpenStreetMap. An ESTIMATE for spotting gaps, never a rule: nothing that
 * accepts or refuses an order reads it.
 */
export interface StreetCell {
  lng: number;
  lat: number;
  hood: number;
}
export const STREET_CELL = residential.cell;
const HOODS = residential.neighbourhoods as unknown as [string, number, number, number[]][];

export const streetCells: readonly StreetCell[] = HOODS.flatMap(([, , , runs], hood) => {
  const cells: StreetCell[] = [];
  for (let k = 0; k < runs.length; k += 3) {
    for (let i = 0; i < runs[k + 2]; i++) {
      cells.push({
        lng: residential.origin[0] + (runs[k + 1] + i + 0.5) * STREET_CELL,
        lat: residential.origin[1] + (runs[k] + 0.5) * STREET_CELL,
        hood,
      });
    }
  }
  return cells;
});

export interface UncoveredHood {
  name: string;
  lng: number;
  lat: number;
  share: number;
}
export interface Coverage {
  percent: number;
  uncovered: UncoveredHood[];
}

/**
 * Areas that really deliver: a branch with delivery switched off covers nobody,
 * however large its area. A branch that is merely closed right now still counts,
 * or the map would turn red every night.
 */
export const deliveringAreas = (
  areas: DeliveryArea[],
  branches: { id: string; deliveryEnabled?: boolean }[],
): DeliveryArea[] => {
  const on = new Set(branches.filter((b) => b.deliveryEnabled ?? true).map((b) => b.id));
  return areas.filter((a) => a.branchId !== null && on.has(a.branchId));
};

/** Fewer squares than this is the edge of a neighbourhood, not a gap in it. */
const MIN_GAP_CELLS = 15;
const MIN_GAP_SHARE = 0.25;

export function coverage(areas: DeliveryArea[]): Coverage {
  const boxed = areas.map((area) => ({ area, box: boxOf(area) }));
  const missing = new Array<number>(HOODS.length).fill(0);
  const total = new Array<number>(HOODS.length).fill(0);
  let covered = 0;
  for (const cell of streetCells) {
    total[cell.hood]++;
    const hit = boxed.some(
      ({ area, box }) =>
        cell.lng >= box[0] &&
        cell.lng <= box[2] &&
        cell.lat >= box[1] &&
        cell.lat <= box[3] &&
        areaContains(area, cell),
    );
    if (hit) covered++;
    else missing[cell.hood]++;
  }
  return {
    percent: Math.round((covered / streetCells.length) * 100),
    uncovered: HOODS.map(([name, lng, lat], i) => ({
      name,
      lng,
      lat,
      share: missing[i] / total[i],
      missing: missing[i],
    }))
      .filter((h) => h.missing >= MIN_GAP_CELLS && h.share > MIN_GAP_SHARE)
      .sort((a, b) => b.missing - a.missing)
      .map(({ name, lng, lat, share }) => ({ name, lng, lat, share })),
  };
}
