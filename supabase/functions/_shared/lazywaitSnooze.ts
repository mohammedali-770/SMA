/**
 * Which sizes Lazywait has snoozed right now, per branch. PURE: reads the two
 * menu payloads the app already pulls and decides nothing about the database.
 *
 * WHERE LAZYWAIT KEEPS IT (read from the production account, 2026-12-27, and
 * matching the vendor's Snooze & Availability API reference). Each price row of `/menu/products/items`, and
 * each category of `/menu/products/categories`, carries three maps keyed by the
 * Lazywait branch id:
 *   stock_snoozed           { branch: true | false }
 *   stock_snoozed_until     { branch: ISO time }
 *   stock_snoozed_channels  { branch: ['pos', 'lazywait_app', …] }
 * Any of them may be null, and a branch may be missing from any of them.
 *
 * TWO THINGS THAT ARE EASY TO GET WRONG:
 *   - `stock_snoozed` STAYS true after the end time has passed, so the flag
 *     alone would keep yesterday's sold-out item closed for ever. The end time
 *     decides.
 *   - about 27 entries say true with NO end time. Lazywait's own list of
 *     snoozed items names none of them, and its API refuses a snooze without a
 *     duration, so they are leftovers and are NOT followed; they are counted in
 *     `untimed` so a real one can be noticed.
 *
 * No Deno/Node-only APIs, so this runs under Vitest and in the Edge Function.
 */
import { extractCatalogList } from './lazywaitCatalog.ts';

/**
 * The channel our app counts as (the owner's choice; docs/LAZYWAIT.md). A snooze
 * with no channel list covers every channel. Set to null to follow a snooze on
 * ANY channel.
 *
 * `qr` and `lazywait_app` cover each other in Lazywait (its API reference), so a
 * snooze listing only `qr` also closes the size here.
 */
export const APP_SNOOZE_CHANNEL: string | null = 'lazywait_app';

export interface LazywaitClosure {
  branch: string;
  price: string;
  until: string;
}

export type SnoozeReading =
  | {
      ok: true;
      closures: LazywaitClosure[];
      /** Every price id in the answer. Only these may be reopened. */
      prices: string[];
      /** Entries marked snoozed with no end time, not followed. */
      untimed: number;
    }
  | { ok: false; reason: 'no_items' | 'no_categories' | 'no_snooze_fields' };

type Obj = Record<string, unknown>;

function isObj(v: unknown): v is Obj {
  return typeof v === 'object' && v !== null && !Array.isArray(v);
}

function id(v: unknown): string | null {
  if (typeof v === 'string' && v.trim() !== '') return v.trim();
  return typeof v === 'number' && Number.isFinite(v) ? String(v) : null;
}

function coversChannel(channels: unknown, channel: string | null): boolean {
  if (channel === null || !Array.isArray(channels) || channels.length === 0) return true;
  if (channels.includes(channel)) return true;
  return channel === 'lazywait_app' && channels.includes('qr');
}

/** branch id -> end time (ms), for the snoozes on this row in effect at `now`. */
function activeSnoozes(row: Obj, now: number, channel: string | null) {
  const active = new Map<string, number>();
  let untimed = 0;
  const flags = isObj(row.stock_snoozed) ? row.stock_snoozed : {};
  const untils = isObj(row.stock_snoozed_until) ? row.stock_snoozed_until : {};
  const channels = isObj(row.stock_snoozed_channels) ? row.stock_snoozed_channels : {};
  for (const [branch, flag] of Object.entries(flags)) {
    if (flag !== true || !coversChannel(channels[branch], channel)) continue;
    const raw = untils[branch];
    const until = typeof raw === 'string' ? Date.parse(raw) : NaN;
    if (Number.isNaN(until)) untimed += 1;
    else if (until > now) active.set(branch, until);
  }
  return { active, untimed };
}

/**
 * Read both payloads. `ok: false` means the answer is not one to act on, and the
 * caller must change nothing: an empty or unrecognised answer means UNKNOWN, not
 * "nothing is snoozed".
 */
export function readLazywaitSnoozes(
  itemsPayload: unknown,
  categoriesPayload: unknown,
  now: number,
  channel: string | null = APP_SNOOZE_CHANNEL,
): SnoozeReading {
  const items = extractCatalogList(itemsPayload, 'item');
  if (items.length === 0) return { ok: false, reason: 'no_items' };
  const categories = extractCatalogList(categoriesPayload, 'category');
  if (categories.length === 0) return { ok: false, reason: 'no_categories' };

  let untimed = 0;
  const byCategory = new Map<string, Map<string, number>>();
  for (const c of categories) {
    const key = id(c.menu_category_id) ?? id(c.id);
    if (!key) continue;
    const read = activeSnoozes(c, now, channel);
    untimed += read.untimed;
    byCategory.set(key, read.active);
  }

  const prices = new Set<string>();
  const closures: LazywaitClosure[] = [];
  let sawSnoozeField = false;
  for (const item of items) {
    const rows = Array.isArray(item.prices) ? item.prices.filter(isObj) : [];
    const category = id(item.menu_category_id);
    for (const row of rows) {
      const price = id(row.price_id);
      if (!price || prices.has(price)) continue;
      prices.add(price);
      if ('stock_snoozed' in row) sawSnoozeField = true;
      const own = activeSnoozes(row, now, channel);
      untimed += own.untimed;
      // A size is closed while EITHER it or its category is, so the later end wins.
      const ends = new Map(own.active);
      for (const [branch, until] of (category && byCategory.get(category)) || []) {
        ends.set(branch, Math.max(until, ends.get(branch) ?? 0));
      }
      for (const [branch, until] of ends) {
        closures.push({ branch, price, until: new Date(until).toISOString() });
      }
    }
  }
  if (!sawSnoozeField) return { ok: false, reason: 'no_snooze_fields' };
  return { ok: true, closures, prices: [...prices], untimed };
}
