import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import type { Modifier, ModifierGroup } from '../../types/models';
import { defaultOptions } from './defaultOptions';

const mod = (id: string, price = 0): Modifier => ({ id, groupId: 'g1', nameEn: id, nameAr: id, price });
const group = (modifiers: Modifier[], maxSelection = 3): ModifierGroup => ({
  id: 'g1',
  nameEn: 'g',
  nameAr: 'g',
  minSelection: 0,
  maxSelection,
  isRequired: false,
  modifiers,
});
const sandwich = group([mod('double', 1), mod('lettuce'), mod('cheese')]);
const open = () => true;
const ids = (r: { [g: string]: Modifier[] }) =>
  Object.values(r)
    .flat()
    .map((m) => m.id);

describe('defaultOptions', () => {
  it('ticks the options chosen for the product and only those', () => {
    expect(ids(defaultOptions(['lettuce', 'cheese'], [sandwich], open))).toEqual(['lettuce', 'cheese']);
    expect(ids(defaultOptions(['cheese'], [sandwich], open))).toEqual(['cheese']);
  });

  it('never ticks a priced option', () => {
    expect(defaultOptions(['double'], [sandwich], open)).toEqual({});
  });

  it('leaves out a closed option and one the menu no longer has', () => {
    expect(ids(defaultOptions(['lettuce', 'cheese', 'gone'], [sandwich], (id) => id !== 'cheese'))).toEqual([
      'lettuce',
    ]);
  });

  it('stays within the number of choices the group allows', () => {
    expect(ids(defaultOptions(['a', 'b'], [group([mod('a'), mod('b')], 1)], open))).toEqual(['a']);
  });

  it('is empty when nothing is chosen, as before', () => {
    expect(defaultOptions([], [sandwich], open)).toEqual({});
  });
});

describe('ProductDetailScreen', () => {
  const screen = readFileSync(
    join(dirname(fileURLToPath(import.meta.url)), 'ProductDetailScreen.tsx'),
    'utf8',
  );
  it('uses the defaults only until the customer or an edited line has chosen', () => {
    expect(screen).toContain('const selected = picked ?? defaults;');
    expect(screen).toContain('if (!editingLine) return null;');
    expect(screen).toContain('const base = prev ?? defaults;');
  });
});
