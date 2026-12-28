// @vitest-environment jsdom
//
// The screen that decides what a customer can take off a bill.
//
// Only `couponsApi` (the network calls) is mocked — `validateDraft`,
// `couponRisks` and `couponState` run for real, so these tests exercise the
// same rules the panel ships rather than a stand-in for them. The behaviours
// pinned here are the ones that answer the defect this screen was built for:
// two codes sat live in Production with no expiry, no usage limit and no cap,
// and nothing on any screen said so because there was no screen.
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { toIso, type Coupon } from '../../lib/couponsApi';

const api = vi.hoisted(() => ({
  list: vi.fn(),
  listReferencedCodes: vi.fn(),
  create: vi.fn(),
  updateBounds: vi.fn(),
  setActive: vi.fn(),
  remove: vi.fn(),
}));

// Keep the real pure helpers; replace only the calls that touch the network.
vi.mock('../../lib/couponsApi', async (importOriginal) => ({
  ...(await importOriginal<typeof import('../../lib/couponsApi')>()),
  couponsApi: api,
}));

import { CouponsPanel } from './CouponsPanel';

const coupon = (over: Partial<Coupon> = {}): Coupon => ({
  id: 'c1',
  code: 'WELCOME10',
  type: 'percentage',
  value: 10,
  is_active: true,
  min_order_amount: 0,
  max_discount_amount: null,
  starts_at: null,
  ends_at: null,
  usage_limit: null,
  usage_count: 0,
  created_at: '2026-09-10T00:00:00Z',
  ...over,
});

beforeEach(() => {
  vi.clearAllMocks();
  api.list.mockResolvedValue([]);
  api.listReferencedCodes.mockResolvedValue(new Set<string>());
  api.create.mockResolvedValue(undefined);
  api.updateBounds.mockResolvedValue(undefined);
  api.setActive.mockResolvedValue(undefined);
  api.remove.mockResolvedValue(undefined);
});

afterEach(cleanup);

const renderPanel = () => render(<CouponsPanel lang="en" />);

describe('the standing answer to "what can be redeemed right now"', () => {
  it('says plainly when nothing is live', async () => {
    renderPanel();
    // The reassurance that was missing when two codes WERE live: an explicit
    // "none", not an empty table the reader has to interpret.
    expect(await screen.findByText(/No promo code is live/i)).toBeTruthy();
  });

  it('counts the codes a customer could actually use', async () => {
    api.list.mockResolvedValue([
      coupon({ id: 'a' }),
      coupon({ id: 'b', is_active: false }),
      coupon({ id: 'c', ends_at: '2020-01-01T00:00:00Z' }),
    ]);
    renderPanel();
    // Three rows, one redeemable. A count of rows would have said three.
    expect(await screen.findByText(/1 code can be redeemed right now/i)).toBeTruthy();
  });
});

describe('unboundedness is rendered, not left as an empty cell', () => {
  it('badges every way an existing code is open-ended', async () => {
    api.list.mockResolvedValue([coupon()]);
    renderPanel();
    await screen.findByText('WELCOME10');
    expect(screen.getAllByText('Never expires').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Unlimited uses').length).toBeGreaterThan(0);
    expect(screen.getAllByText('Uncapped %').length).toBeGreaterThan(0);
  });

  it('calls a fully bounded code bounded', async () => {
    api.list.mockResolvedValue([
      coupon({ ends_at: '2026-12-31T00:00:00Z', usage_limit: 100, max_discount_amount: 50 }),
    ]);
    renderPanel();
    await screen.findByText('WELCOME10');
    expect(screen.getByText('Bounded')).toBeTruthy();
    expect(screen.queryByText('Never expires')).toBeNull();
  });
});

describe('the draft is priced before it is saved', () => {
  it('warns while the code is still a draft, not after it is live', async () => {
    renderPanel();
    await screen.findByText(/No promo code is live/i);
    fireEvent.change(screen.getByLabelText('Code'), { target: { value: 'SUMMER' } });
    fireEvent.change(screen.getByLabelText('Percent (1-100)'), { target: { value: '15' } });
    expect(await screen.findByText(/This code is unbounded/i)).toBeTruthy();
  });

  it('stops warning once the operator bounds it', async () => {
    renderPanel();
    await screen.findByText(/No promo code is live/i);
    fireEvent.change(screen.getByLabelText('Code'), { target: { value: 'SUMMER' } });
    fireEvent.change(screen.getByLabelText('Percent (1-100)'), { target: { value: '15' } });
    await screen.findByText(/This code is unbounded/i);

    fireEvent.change(screen.getByLabelText('Expires'), { target: { value: '2026-12-31T00:00' } });
    fireEvent.change(screen.getByLabelText('Usage limit'), { target: { value: '50' } });
    fireEvent.change(screen.getByLabelText('Discount cap'), { target: { value: '25' } });
    await waitFor(() => expect(screen.queryByText(/This code is unbounded/i)).toBeNull());
  });
});

describe('the guards that the database does not provide', () => {
  it('refuses to create a percentage above 100', async () => {
    renderPanel();
    await screen.findByText(/No promo code is live/i);
    fireEvent.change(screen.getByLabelText('Code'), { target: { value: 'FREE' } });
    fireEvent.change(screen.getByLabelText('Percent (1-100)'), { target: { value: '500' } });

    expect(await screen.findByText(/database does NOT enforce this/i)).toBeTruthy();
    fireEvent.click(screen.getByRole('button', { name: /Create code/i }));
    // The assertion that matters: nothing was written.
    expect(api.create).not.toHaveBeenCalled();
  });

  it('upper-cases the code as it is typed, because lowercase is unredeemable', async () => {
    renderPanel();
    await screen.findByText(/No promo code is live/i);
    const input = screen.getByLabelText('Code') as HTMLInputElement;
    fireEvent.change(input, { target: { value: 'welcome10' } });
    expect(input.value).toBe('WELCOME10');
  });

  it('clears a stale percentage cap when the type switches to fixed', async () => {
    // validate_coupon applies max_discount_amount to a fixed coupon too, so a
    // leftover cap of 10 would silently turn a fixed 50 into a 10.
    renderPanel();
    await screen.findByText(/No promo code is live/i);
    fireEvent.change(screen.getByLabelText('Code'), { target: { value: 'FIXED50' } });
    fireEvent.change(screen.getByLabelText('Discount cap'), { target: { value: '10' } });
    fireEvent.change(screen.getByLabelText('Type'), { target: { value: 'fixed' } });
    expect((screen.getByLabelText('Discount cap') as HTMLInputElement).value).toBe('');
  });

  it('creates a valid bounded code', async () => {
    renderPanel();
    await screen.findByText(/No promo code is live/i);
    fireEvent.change(screen.getByLabelText('Code'), { target: { value: 'SUMMER25' } });
    fireEvent.change(screen.getByLabelText('Percent (1-100)'), { target: { value: '25' } });
    fireEvent.change(screen.getByLabelText('Expires'), { target: { value: '2026-12-31T00:00' } });
    fireEvent.change(screen.getByLabelText('Usage limit'), { target: { value: '50' } });
    fireEvent.change(screen.getByLabelText('Discount cap'), { target: { value: '30' } });

    fireEvent.click(screen.getByRole('button', { name: /Create code/i }));
    await waitFor(() => expect(api.create).toHaveBeenCalledTimes(1));
    expect(api.create.mock.calls[0][0]).toMatchObject({ code: 'SUMMER25', type: 'percentage', value: '25' });
  });
});

describe('stopping is primary; deleting a referenced code is not offered', () => {
  it('offers Delete only when no order refers to the code', async () => {
    api.list.mockResolvedValue([coupon({ usage_count: 0 })]);
    renderPanel();
    await screen.findByText('WELCOME10');
    expect(screen.getByRole('button', { name: /Delete/i })).toBeTruthy();
  });

  it('withholds Delete when an ORDER refers to it, even at zero uses', async () => {
    // The case the first version got wrong. `guard_used_coupon_identity` keys
    // on orders.coupon_code, and a cancelled order keeps its code while
    // admin_set_order_status decrements usage_count — so 0 uses did not mean
    // deletable, and Delete produced a "never redeemed" confirmation followed
    // by a 23503.
    api.list.mockResolvedValue([coupon({ usage_count: 0 })]);
    api.listReferencedCodes.mockResolvedValue(new Set(['WELCOME10']));
    renderPanel();
    await screen.findByText('WELCOME10');
    expect(screen.queryByRole('button', { name: /Delete/i })).toBeNull();
    expect(screen.getByText('On an order')).toBeTruthy();
  });

  it('withholds Delete on a positive usage count too', async () => {
    api.list.mockResolvedValue([coupon({ usage_count: 3, usage_limit: 10 })]);
    renderPanel();
    await screen.findByText('WELCOME10');
    expect(screen.queryByRole('button', { name: /Delete/i })).toBeNull();
  });

  it('stopping a live code calls setActive(false)', async () => {
    api.list.mockResolvedValue([coupon()]);
    renderPanel();
    await screen.findByText('WELCOME10');
    fireEvent.click(screen.getByRole('button', { name: /^Stop$/i }));
    await waitFor(() => expect(api.setActive).toHaveBeenCalledWith('c1', false));
  });

  it('offers Start for a stopped code', async () => {
    api.list.mockResolvedValue([coupon({ is_active: false })]);
    renderPanel();
    await screen.findByText('WELCOME10');
    fireEvent.click(screen.getByRole('button', { name: /^Start$/i }));
    await waitFor(() => expect(api.setActive).toHaveBeenCalledWith('c1', true));
  });
});

describe('the accountant case is handled by NOT mounting this panel', () => {
  it('is asserted where the decision lives — the nav gate, not a prop here', () => {
    // The panel used to take `readOnly` so an accountant could see the screen
    // without editing it. That was impossible: `coupons_admin_all` is gated on
    // is_admin(), which excludes `accountant`, so RLS would hand them an empty
    // list and this panel would report "No promo code is live" — the exact
    // false all-clear it exists to prevent. The tab is now hidden for them
    // instead (`GatedVisibility.coupons`, pinned in adminNav.test.ts), and the
    // dead prop was removed rather than left with a story attached.
    expect(CouponsPanel.length).toBe(1);
  });
});

describe('an existing code can be re-bounded — the thing the screen is for', () => {
  it('writes only the bounds, never the code or its value', async () => {
    // Without this an unbounded code that had been redeemed could be neither
    // deleted (the trigger refuses) nor bounded, so the operator was still
    // left with the database write this panel replaces.
    api.list.mockResolvedValue([coupon({ usage_count: 4 })]);
    renderPanel();
    await screen.findByText('WELCOME10');

    fireEvent.click(screen.getByRole('button', { name: /^Bounds$/i }));
    // Scoped by the editor's own input ids: the create form above carries the
    // same visible labels, so a bare getByLabelText matches both and would
    // silently drive the wrong form.
    fireEvent.change(await screen.findByLabelText('Expires', { selector: '#cb-end-c1' }), {
      target: { value: '2026-12-31T00:00' },
    });
    fireEvent.change(screen.getByLabelText('Usage limit', { selector: '#cb-limit-c1' }), {
      target: { value: '25' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Save bounds/i }));

    await waitFor(() => expect(api.updateBounds).toHaveBeenCalledTimes(1));
    expect(api.updateBounds.mock.calls[0][0]).toBe('c1');
    expect(api.updateBounds.mock.calls[0][1]).toMatchObject({ usageLimit: '25' });
  });
});

describe('the Bounds editor and a FIXED code (F-WLB-03-001)', () => {
  const cap = () => screen.getByLabelText('Discount cap', { selector: '#cb-cap-c1' }) as HTMLInputElement;

  it('disables the discount cap for a fixed code, as the create form does', async () => {
    api.list.mockResolvedValue([coupon({ type: 'fixed', value: 50 })]);
    renderPanel();
    await screen.findByText('WELCOME10');
    fireEvent.click(screen.getByRole('button', { name: /^Bounds$/i }));
    await screen.findByLabelText('Expires', { selector: '#cb-end-c1' });
    expect(cap().disabled).toBe(true);
  });

  it('leaves it editable for a percentage code', async () => {
    api.list.mockResolvedValue([coupon()]);
    renderPanel();
    await screen.findByText('WELCOME10');
    fireEvent.click(screen.getByRole('button', { name: /^Bounds$/i }));
    await screen.findByLabelText('Expires', { selector: '#cb-end-c1' });
    expect(cap().disabled).toBe(false);
  });

  it('tells the API the type, so the cap is dropped on save', async () => {
    api.list.mockResolvedValue([coupon({ type: 'fixed', value: 50, usage_count: 1 })]);
    renderPanel();
    await screen.findByText('WELCOME10');
    fireEvent.click(screen.getByRole('button', { name: /^Bounds$/i }));
    await screen.findByLabelText('Expires', { selector: '#cb-end-c1' });
    fireEvent.click(screen.getByRole('button', { name: /Save bounds/i }));
    await waitFor(() => expect(api.updateBounds).toHaveBeenCalledTimes(1));
    expect(api.updateBounds.mock.calls[0][3]).toBe('fixed');
  });
});

describe('dates are Riyadh dates, and an untouched expiry stays where it is', () => {
  // PostgREST returns timestamptz in the database session zone — UTC in
  // Production — so this is what the panel receives for an expiry set to the
  // start of 1 December in Riyadh.
  const STORED = '2026-11-30T21:00:00+00:00';
  let zoneBefore: string | undefined;

  beforeEach(() => {
    // Node re-reads TZ when it is assigned. Riyadh is the zone every operator's
    // browser is expected to be in; CI runs in UTC, the one zone that hid this.
    zoneBefore = process.env.TZ;
    process.env.TZ = 'Asia/Riyadh';
    api.list.mockResolvedValue([
      coupon({
        starts_at: '2026-11-14T21:00:00+00:00',
        ends_at: STORED,
        usage_limit: 100,
        max_discount_amount: 20,
      }),
    ]);
  });

  afterEach(() => {
    if (zoneBefore === undefined) delete process.env.TZ;
    else process.env.TZ = zoneBefore;
  });

  const openBounds = async () => {
    renderPanel();
    await screen.findByText('WELCOME10');
    fireEvent.click(screen.getByRole('button', { name: /^Bounds$/i }));
    return (await screen.findByLabelText('Expires', { selector: '#cb-end-c1' })) as HTMLInputElement;
  };

  it('shows the Riyadh calendar date in the list, not the UTC one', async () => {
    // Slicing the UTC string read these as 2026-11-14 and 2026-11-30.
    renderPanel();
    await screen.findByText('WELCOME10');
    expect(screen.getByText('2026-11-15 → 2026-12-01')).toBeTruthy();
  });

  it("opens Bounds with the stored expiry on the operator's own clock", async () => {
    // It showed 2026-11-30T21:00 — the UTC wall clock — which the save then
    // read as Riyadh time.
    expect((await openBounds()).value).toBe('2026-12-01T00:00');
  });

  it('a save that changes only the usage limit keeps the expiry instant', async () => {
    await openBounds();
    fireEvent.change(screen.getByLabelText('Usage limit', { selector: '#cb-limit-c1' }), {
      target: { value: '150' },
    });
    fireEvent.click(screen.getByRole('button', { name: /Save bounds/i }));

    await waitFor(() => expect(api.updateBounds).toHaveBeenCalledTimes(1));
    const [id, bounds, storedEndsAt] = api.updateBounds.mock.calls[0];
    expect(id).toBe('c1');
    expect(bounds.usageLimit).toBe('150');
    // 18:00Z before the fix: three hours earlier on every save, compounding.
    expect(toIso(bounds.endsAt)).toBe('2026-11-30T21:00:00.000Z');
    // The instant it was opened with travels with it, so couponsApi can write
    // an untouched expiry back exactly (see boundsEndsAt).
    expect(storedEndsAt).toBe(STORED);
  });

  it("reads an edited expiry in the operator's zone, as the create form does", async () => {
    fireEvent.change(await openBounds(), { target: { value: '2026-12-02T00:00' } });
    fireEvent.click(screen.getByRole('button', { name: /Save bounds/i }));
    await waitFor(() => expect(api.updateBounds).toHaveBeenCalledTimes(1));
    expect(toIso(api.updateBounds.mock.calls[0][1].endsAt)).toBe('2026-12-01T21:00:00.000Z');
  });
});

describe('a failed load never produces a false all-clear', () => {
  it('surfaces the error', async () => {
    api.list.mockRejectedValue(new Error('permission denied for table coupons'));
    renderPanel();
    expect(await screen.findByText(/permission denied for table coupons/i)).toBeTruthy();
  });

  it('does NOT claim that no code is live when the load failed', async () => {
    // The whole point of this screen is reassurance about discount exposure. A
    // connectivity blip printing "No promo code is live" beside an error is the
    // exact false all-clear it exists to prevent.
    api.list.mockRejectedValue(new Error('network'));
    renderPanel();
    await screen.findByText(/network/i);
    expect(screen.queryByText(/No promo code is live/i)).toBeNull();
  });

  it('a failing reference lookup also suppresses the count', async () => {
    // Deletability depends on it, so a partial load must not be presented as a
    // complete picture either.
    api.list.mockResolvedValue([coupon()]);
    api.listReferencedCodes.mockRejectedValue(new Error('network'));
    renderPanel();
    await screen.findByText(/network/i);
    expect(screen.queryByText(/can be redeemed right now/i)).toBeNull();
  });
});

describe('the first-order gift', () => {
  it('is created only when the box is ticked, and marked on its row', async () => {
    api.list.mockResolvedValue([coupon({ first_order_only: true })]);
    renderPanel();
    await waitFor(() => expect(screen.getAllByText('First-order gift')).toHaveLength(2));
    fireEvent.change(screen.getByLabelText('Code'), { target: { value: 'gift' } });
    fireEvent.change(screen.getByLabelText('Type'), { target: { value: 'fixed' } });
    fireEvent.change(screen.getByLabelText('Amount'), { target: { value: '7' } });
    fireEvent.change(screen.getByLabelText('Minimum spend'), { target: { value: '30' } });
    fireEvent.click(screen.getByRole('checkbox'));
    fireEvent.click(screen.getByRole('button', { name: 'Create code' }));
    await waitFor(() => expect(api.create).toHaveBeenCalledWith(
      expect.objectContaining({ code: 'GIFT', value: '7', minOrderAmount: '30', firstOrderOnly: true })));
  });

  it('explains a second active gift instead of naming a database index', async () => {
    api.list.mockResolvedValue([coupon({ is_active: false, first_order_only: true })]);
    api.setActive.mockRejectedValue(new Error('duplicate key value violates unique constraint "coupons_one_active_first_order_idx"'));
    renderPanel();
    fireEvent.click(await screen.findByRole('button', { name: 'Start' }));
    expect(await screen.findByText(/Another first-order gift is active/)).toBeTruthy();
  });
});
