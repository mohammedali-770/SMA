// @vitest-environment jsdom
/**
 * The first order load must use the SIGNED-IN role. It runs before React has
 * rendered the new user, and it used to read the role from a ref that still
 * held the guest: staff got the customer projection, which has no order
 * number, and Live Orders crashed on `orderNumber.toLowerCase()`.
 */
import { cleanup, render, screen } from '@testing-library/react';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const m = vi.hoisted(() => ({
  role: 'admin',
  listWithItems: vi.fn(),
  adminListWithItems: vi.fn(),
}));

vi.mock('../lib/observability', () => ({ addSafeWebBreadcrumb: () => {} }));
vi.mock('../lib/supabase', () => {
  const channel = { on: () => channel, subscribe: () => channel };
  return {
    supabase: {
      auth: {
        onAuthStateChange: () => ({ data: { subscription: { unsubscribe: () => {} } } }),
        getSession: async () => ({ data: { session: { user: { id: 'u1' } } } }),
      },
      channel: () => channel,
      removeChannel: () => {},
    },
  };
});
vi.mock('../lib/api', async (importOriginal) => {
  const real = await importOriginal<typeof import('../lib/api')>();
  return {
    ...real,
    auth: {
      ...real.auth,
      myProfile: async () => ({
        id: 'u1',
        role: m.role,
        full_name: 'T',
        email: null,
        phone: null,
        loyalty_points: 0,
      }),
    },
    catalog: {
      ...real.catalog,
      all: async () => {
        throw new Error('catalog not needed here');
      },
    },
    orders: { ...real.orders, listWithItems: m.listWithItems, adminListWithItems: m.adminListWithItems },
  };
});

import { AppProvider, useApp } from './AppContext';

const Numbers = () => (
  <p>
    {useApp()
      .orders.map((o) => o.orderNumber ?? 'MISSING')
      .join(',')}
  </p>
);

describe('first order load', () => {
  beforeEach(() => {
    m.adminListWithItems
      .mockReset()
      .mockResolvedValue([{ id: 'o1', order_number: 'SM-1', created_at: '2026-01-01' }]);
    m.listWithItems.mockReset().mockResolvedValue([{ id: 'o1', created_at: '2026-01-01' }]);
  });
  afterEach(cleanup);

  it.each(['admin', 'accountant'])('reads the staff feed for %s', async (role) => {
    m.role = role;
    render(
      <AppProvider>
        <Numbers />
      </AppProvider>,
    );
    expect(await screen.findByText('SM-1')).toBeTruthy();
    expect(m.adminListWithItems).toHaveBeenCalledTimes(1);
    expect(m.listWithItems).not.toHaveBeenCalled();
  });
});
