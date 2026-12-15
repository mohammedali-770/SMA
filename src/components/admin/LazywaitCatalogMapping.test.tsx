// @vitest-environment jsdom
/**
 * Settings → Integrations → Lazywait → Catalog Mapping, in the console's
 * language (F-X14-005).
 *
 * The screen was English in the Arabic console. These tests render it in both
 * languages against a mocked data layer and check that the copy follows the
 * language while names and ids from Lazywait stay as stored.
 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const items = vi.fn();
const status = vi.fn();
const pull = vi.fn();
const importToApp = vi.fn();

vi.mock('../../lib/api', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../lib/api')>();
  return {
    ...real,
    catalog: {
      branches: async () => [{ id: 'b1', name_en: 'Olaya', name_ar: 'العليا', lazywait_branch_id: null }],
      categories: async () => [],
      products: async () => [],
      modifierGroups: async () => [],
      modifiers: async () => [],
    },
    lazywaitCatalog: {
      items: () => items(),
      status: () => status(),
      pull: () => pull(),
      importToApp: () => importToApp(),
      setMapping: vi.fn(),
      clearMapping: vi.fn(),
    },
  };
});

import { LazywaitCatalogMapping } from './LazywaitCatalogMapping';

const count = (mapped: number, total: number) => ({ mapped, total });
const STATUS = {
  branches: count(0, 1),
  categories: count(0, 0),
  products: count(0, 0),
  modifier_groups: count(0, 0),
  modifiers: count(0, 0),
  blocked_orders: 0,
  secrets_configured: true,
  last_pull_at: null,
  readiness: {
    secrets: true,
    branch_mapped: false,
    active_products_mapped: true,
    no_blocked_orders: true,
    ready: false,
  },
};
const ITEM = {
  id: 'i1',
  entity_type: 'branch',
  lazywait_id: 'LW-7',
  name_en: 'Olaya',
  name_ar: 'العليا',
  name_other: null,
  parent_id: null,
  prices: null,
  branches_ids: null,
  min_selection: null,
  max_selection: null,
  multi_max: null,
  pulled_at: '2026-12-01T00:00:00Z',
};

beforeEach(() => {
  items.mockReset().mockResolvedValue([ITEM]);
  status.mockReset().mockResolvedValue(STATUS);
  pull.mockReset();
  importToApp.mockReset();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('LazywaitCatalogMapping in Arabic', () => {
  it('renders the screen in Arabic and keeps Lazywait names and ids as stored', async () => {
    const { container } = render(<LazywaitCatalogMapping disabled={false} lang="ar" />);
    expect(await screen.findByText('المطابقة المقترحة')).toBeTruthy();
    const text = container.textContent ?? '';
    for (const ar of [
      'ربط الكتالوج',
      'لم يُسحب بعد',
      'سحب من Lazywait',
      'استيراد إلى التطبيق',
      'جاهزية مزامنة طلبات الاستلام',
      'غير جاهز',
      'فرع واحد مربوط على الأقل',
      'حالة الربط',
      'مجموعات الإضافات',
      'طلبات محتجزة',
      'المحلي (إنجليزي / عربي)',
      'الربط مع Lazywait',
      'عالية',
      'تأكيد',
      'يجعل Lazywait مصدر المنيو',
    ]) {
      expect(text, ar).toContain(ar);
    }
    for (const en of [
      'Catalog Mapping',
      'Pull from Lazywait',
      'Import to App',
      'Pickup sync readiness',
      'NOT READY',
      'Mapping status',
      'Blocked orders',
      'Suggested match',
      'Confirm',
      'makes Lazywait the menu source',
    ]) {
      expect(text, en).not.toContain(en);
    }
    expect(text).toContain('Olaya — LW-7');
    expect(screen.getByRole('combobox', { name: 'ربط Lazywait لـ Olaya' })).toBeTruthy();
  });

  it('says "nothing pulled" in Arabic', async () => {
    items.mockResolvedValue([]);
    render(<LazywaitCatalogMapping disabled={false} lang="ar" />);
    expect(await screen.findByText('لم تُسحب الفروع من Lazywait بعد — اضغط «سحب من Lazywait».')).toBeTruthy();
  });

  it('asks before importing, and reports the import, in Arabic', async () => {
    const confirm = vi.spyOn(window, 'confirm').mockReturnValue(true);
    importToApp.mockResolvedValue({
      products: { created: 2, updated: 3, deactivated: 1 },
      categories: { created: 1, updated: 0, deactivated: 0 },
      branches: { created: 0, updated: 0 },
    });
    render(<LazywaitCatalogMapping disabled={false} lang="ar" />);
    await screen.findByText('المطابقة المقترحة');
    fireEvent.click(screen.getByRole('button', { name: 'استيراد إلى التطبيق' }));
    expect(confirm.mock.calls[0][0]).toMatch(/^استيراد كتالوج Lazywait إلى منيو التطبيق؟/);
    await waitFor(() =>
      expect(
        screen.getByText(
          'تم الاستيراد من Lazywait — المنتجات: +2 جديد / 3 محدَّث / 1 مخفي؛ التصنيفات: +1 / 0 محدَّث.',
        ),
      ).toBeTruthy(),
    );
  });
});

describe('LazywaitCatalogMapping in English', () => {
  it('keeps the English copy, the pull message included', async () => {
    pull.mockResolvedValue({ status: 'partial', counts: { branch: 1, item: 4 }, errors: [], pulled_at: '' });
    render(<LazywaitCatalogMapping disabled={false} />);
    expect(await screen.findByText('Suggested match')).toBeTruthy();
    expect(screen.getByText('Catalog Mapping')).toBeTruthy();
    expect(screen.getByText('high')).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: 'Pull from Lazywait' }));
    expect(
      await screen.findByText('Pulled Lazywait catalog (5 records, some endpoints failed)'),
    ).toBeTruthy();
  });
});
