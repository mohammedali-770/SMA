import { describe, expect, it } from 'vitest';

import { readLazywaitSnoozes } from './lazywaitSnooze.ts';

/**
 * Which sizes Lazywait has snoozed now. The shapes are the ones read from the
 * production menu on 2026-12-27; ids and names are made up.
 */
const NOW = Date.parse('2026-12-27T10:00:00Z');
const LATER = '2026-12-28T01:59:59.999Z';
const EARLIER = '2026-12-27T01:59:59.999Z';

type Obj = Record<string, unknown>;
const item = (price: Obj, over: Obj = {}): Obj => ({
  menu_item_id: 'i1',
  menu_category_id: 'c1',
  prices: [{ price_id: 'p1', stock_snoozed: null, ...price }],
  ...over,
});
const category = (over: Obj = {}): Obj => ({ menu_category_id: 'c1', stock_snoozed: {}, ...over });
const read = (items: Obj[], categories: Obj[] = [category()], channel?: string | null) =>
  readLazywaitSnoozes({ data: items }, { data: categories }, NOW, channel);
const snoozed = (branch = 'b1', until: string | undefined = LATER, channels?: unknown): Obj => ({
  stock_snoozed: { [branch]: true },
  stock_snoozed_until: until ? { [branch]: until } : {},
  stock_snoozed_channels: channels ? { [branch]: channels } : {},
});

describe('readLazywaitSnoozes', () => {
  it('closes a snoozed size at its own branch only, until its end time', () => {
    const row = {
      stock_snoozed: { b1: true, b2: false },
      stock_snoozed_until: { b1: LATER, b2: LATER },
      stock_snoozed_channels: {},
    };
    expect(read([item(row)])).toEqual({
      ok: true,
      closures: [{ branch: 'b1', price: 'p1', until: LATER }],
      prices: ['p1'],
      untimed: 0,
    });
  });

  it('ignores a snooze whose end time has passed, although Lazywait still says true', () => {
    expect(read([item(snoozed('b1', EARLIER))])).toMatchObject({ closures: [], untimed: 0 });
  });

  it('does not follow a snooze with no usable end time, and counts it', () => {
    expect(read([item(snoozed('b1', ''))])).toMatchObject({ closures: [], untimed: 1 });
    expect(read([item(snoozed('b1', 'soon'))])).toMatchObject({ closures: [], untimed: 1 });
  });

  it('follows a snooze that covers the app or every channel, and no other', () => {
    const closes = (channels: unknown, channel?: string | null) => {
      const r = read([item(snoozed('b1', LATER, channels))], undefined, channel);
      return r.ok && r.closures.length === 1;
    };
    expect(closes(undefined)).toBe(true);
    expect(closes([])).toBe(true);
    expect(closes(['pos', 'lazywait_app'])).toBe(true);
    expect(closes(['pos', 'deliverect'])).toBe(false);
    // In Lazywait `qr` and `lazywait_app` cover each other.
    expect(closes(['qr'])).toBe(true);
    expect(closes(['qr'], 'website')).toBe(false);
    expect(closes(['pos', 'deliverect'], null)).toBe(true);
  });

  it('closes every size of a snoozed category, and the later end time wins', () => {
    const noon = '2026-12-27T12:00:00.000Z';
    const two = item(
      {},
      {
        prices: [
          { price_id: 'p1', stock_snoozed: null },
          { price_id: 'p2', ...snoozed('b1', LATER) },
        ],
      },
    );
    expect(read([two], [category(snoozed('b1', noon))])).toMatchObject({
      closures: [
        { branch: 'b1', price: 'p1', until: noon },
        { branch: 'b1', price: 'p2', until: LATER },
      ],
      prices: ['p1', 'p2'],
    });
    expect(read([two], [category({ menu_category_id: 'other', ...snoozed() })])).toMatchObject({
      closures: [{ price: 'p2' }],
    });
  });

  it('reports a menu with nothing snoozed as a real answer', () => {
    expect(read([item({})])).toEqual({ ok: true, closures: [], prices: ['p1'], untimed: 0 });
  });

  it('refuses an empty or unrecognised answer instead of reading it as "nothing snoozed"', () => {
    expect(read([])).toEqual({ ok: false, reason: 'no_items' });
    expect(readLazywaitSnoozes('oops', { data: [category()] }, NOW)).toMatchObject({ ok: false });
    expect(read([item({})], [])).toEqual({ ok: false, reason: 'no_categories' });
    expect(read([item({}, { prices: [{ price_id: 'p1' }] })])).toEqual({
      ok: false,
      reason: 'no_snooze_fields',
    });
  });
});
