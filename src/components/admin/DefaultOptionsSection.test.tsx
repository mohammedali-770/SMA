// @vitest-environment jsdom
/** Which options may start ticked for a product, and the one write behind each box. */
import { cleanup, fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const useApp = vi.fn();
vi.mock('../../context/AppContext', () => ({
  AppContext: React.createContext(undefined),
  useApp: () => useApp(),
}));

import { DefaultOptionsSection } from './DefaultOptionsSection';

const setDefaultOptions = vi.fn(async () => {});
const mod = (id: string, nameEn: string, price = 0) => ({ id, groupId: 'g1', nameEn, nameAr: nameEn, price });
const group = (over: Record<string, unknown> = {}) => ({
  id: 'g1',
  nameEn: 'Sandwich',
  nameAr: 'Sandwich',
  minSelection: 0,
  maxSelection: 3,
  isRequired: false,
  modifiers: [mod('m1', 'Double', 1), mod('m2', 'Lettuce'), mod('m3', 'Cheese')],
  ...over,
});
const product = (id: string, nameEn: string, defaultModifierIds: string[] = []) => ({
  id,
  nameEn,
  nameAr: nameEn,
  categoryId: 'c1',
  isActive: true,
  modifierGroupIds: ['g1'],
  defaultModifierIds,
});
const show = (over: Record<string, unknown> = {}) => {
  useApp.mockReturnValue({
    modifierGroups: [group()],
    categories: [{ id: 'c1', sortOrder: 1 }],
    products: [product('p1', 'Coral', ['m3']), product('p2', 'Kids')],
    currentUser: { role: 'admin' },
    adminLang: 'en',
    setDefaultOptions,
    ...over,
  });
  render(<DefaultOptionsSection />);
};
const box = (item: string, option: RegExp) =>
  within(screen.getByText(item).closest('details')!).getByRole('checkbox', {
    name: option,
    hidden: true,
  }) as HTMLInputElement;

beforeEach(() => setDefaultOptions.mockClear());
afterEach(cleanup);

describe('DefaultOptionsSection', () => {
  it('keeps each product separate, though both use the same group', async () => {
    show();
    expect(box('Coral', /Cheese/).checked).toBe(true);
    expect(box('Kids', /Cheese/).checked).toBe(false);
    fireEvent.click(box('Coral', /Lettuce/));
    expect(setDefaultOptions).toHaveBeenLastCalledWith('p1', 'g1', ['m3', 'm2']);
    await waitFor(() => expect(box('Kids', /Lettuce/).disabled).toBe(false));
    fireEvent.click(box('Coral', /Cheese/));
    expect(setDefaultOptions).toHaveBeenLastCalledWith('p1', 'g1', []);
  });

  it('never offers a priced option, even one chosen before it gained its price', () => {
    show({ products: [product('p1', 'Coral', ['m1'])] });
    expect(box('Coral', /Double/).disabled).toBe(true);
    expect(box('Coral', /Double/).checked).toBe(false);
  });

  it('stops at the number of choices the group allows', () => {
    show({
      modifierGroups: [
        group({
          maxSelection: 2,
          modifiers: [mod('m2', 'Lettuce'), mod('m3', 'Cheese'), mod('m4', 'Onion')],
        }),
      ],
      products: [product('p1', 'Coral', ['m2', 'm3'])],
    });
    expect(box('Coral', /Onion/).disabled).toBe(true);
    expect(box('Coral', /Cheese/).disabled).toBe(false);
  });

  it('replaces the choice in a group that allows one', () => {
    show({ modifierGroups: [group({ maxSelection: 1 })] });
    fireEvent.click(box('Coral', /Lettuce/));
    expect(setDefaultOptions).toHaveBeenCalledWith('p1', 'g1', ['m2']);
  });

  it('is read-only for an accountant', () => {
    show({ currentUser: { role: 'accountant' } });
    expect(box('Coral', /Lettuce/).disabled).toBe(true);
  });

  it('says so when no product has free options', () => {
    show({ modifierGroups: [group({ modifiers: [mod('m1', 'Double', 1)] })] });
    expect(screen.getByText('No product has free options.')).toBeTruthy();
  });
});
