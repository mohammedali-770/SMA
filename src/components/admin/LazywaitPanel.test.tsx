// @vitest-environment jsdom
/**
 * Settings → Integrations → Lazywait sync monitor, against a mocked data layer.
 *
 * Two things matter. The monitor asks the server for its 50 rows and renders
 * what comes back, with no client-side window to filter. And because the feed
 * now carries `pos_sync_deadline_at`, a failed order past its POS deadline gets
 * the "window has expired" reason instead of a Retry button the server would
 * refuse. Before 20261009120000 the deadline never reached the browser, so that
 * order showed Retry.
 */
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import React from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

const lazywaitMonitor = vi.fn();
const requeueLazywait = vi.fn();
const markPosHandledManually = vi.fn();

vi.mock('../../lib/api', async (importOriginal) => {
  const real = await importOriginal<typeof import('../../lib/api')>();
  return {
    ...real,
    orders: {
      lazywaitMonitor: (...a: unknown[]) => lazywaitMonitor(...a),
      requeueLazywait: (...a: unknown[]) => requeueLazywait(...a),
      markPosHandledManually: (...a: unknown[]) => markPosHandledManually(...a),
    },
  };
});
// The mapping screen has its own test; here it only reports the language it was given.
vi.mock('./LazywaitCatalogMapping', () => ({
  LazywaitCatalogMapping: ({ lang }: { lang?: string }) => <span>{`mapping-lang:${lang}`}</span>,
}));

import { HANDLED_PROMPT, LazywaitPanel } from './LazywaitPanel';

const HOUR = 3_600_000;
const row = (over: Record<string, unknown>) => ({
  id: 'o1',
  order_number: 'SM-2026-000100',
  order_type: 'pickup',
  created_at: new Date().toISOString(),
  lazywait_sync_state: 'failed',
  lazywait_ref: null,
  lazywait_order_number: null,
  sync_attempt_count: 1,
  sync_last_error: 'timeout',
  sync_blocked_reason: null,
  pos_sync_deadline_at: new Date(Date.now() + HOUR).toISOString(),
  pos_create_attempted_at: null,
  ...over,
});

beforeEach(() => {
  lazywaitMonitor.mockReset();
  requeueLazywait.mockReset();
  markPosHandledManually.mockReset();
});
afterEach(() => {
  cleanup();
  vi.restoreAllMocks();
});

describe('LazywaitPanel', () => {
  it('asks the server for its 50 rows and renders them as returned', async () => {
    lazywaitMonitor.mockResolvedValue([
      row({ id: 'a', order_number: 'SM-2026-000101' }),
      row({
        id: 'b',
        order_number: 'SM-2026-000102',
        lazywait_sync_state: 'synced',
        lazywait_ref: 'ref-1',
        sync_last_error: null,
      }),
    ]);
    render(<LazywaitPanel disabled={false} />);
    expect(await screen.findByText('SM-2026-000101')).toBeTruthy();
    expect(screen.getByText('SM-2026-000102')).toBeTruthy();
    expect(lazywaitMonitor).toHaveBeenCalledTimes(1);
    expect(lazywaitMonitor).toHaveBeenCalledWith(50);
  });

  it('offers Retry for a failed order inside its POS deadline', async () => {
    lazywaitMonitor.mockResolvedValue([
      row({ pos_sync_deadline_at: new Date(Date.now() + HOUR).toISOString() }),
    ]);
    render(<LazywaitPanel disabled={false} />);
    expect(await screen.findByText('Retry')).toBeTruthy();
  });

  it('shows the expired reason, not Retry, for a failed order past its deadline', async () => {
    lazywaitMonitor.mockResolvedValue([
      row({ pos_sync_deadline_at: new Date(Date.now() - HOUR).toISOString() }),
    ]);
    render(<LazywaitPanel disabled={false} />);
    expect(await screen.findByText(/retry window has expired/i)).toBeTruthy();
    expect(screen.queryByText('Retry')).toBeNull();
  });

  it('never offers Retry to an accountant, whose panel is read-only', async () => {
    lazywaitMonitor.mockResolvedValue([row({})]);
    render(<LazywaitPanel disabled />);
    expect(await screen.findByText('SM-2026-000100')).toBeTruthy();
    expect(screen.queryByText('Retry')).toBeNull();
  });

  it('shows the server refusal of a cancelled order as it is, and reports no re-queue', async () => {
    // A cancelled order the worker parked reads as blocked / order_cancelled,
    // which the client mirror still calls retryable: the mirror does not see
    // orders.status. requeue_lazywait_order refuses it (20261015120000), and
    // the panel must show that sentence rather than a success.
    const refusal =
      'order_cancelled: This order was cancelled. A cancelled order is never sent to the branch.';
    lazywaitMonitor.mockResolvedValue([
      row({
        lazywait_sync_state: 'blocked',
        sync_blocked_reason: 'order_cancelled',
        sync_last_error: 'order_cancelled_before_send',
      }),
    ]);
    requeueLazywait.mockRejectedValue(new Error(refusal));
    render(<LazywaitPanel disabled={false} />);
    fireEvent.click(await screen.findByText('Retry'));
    expect(await screen.findByText(refusal)).toBeTruthy();
    expect(requeueLazywait).toHaveBeenCalledWith('o1');
    expect(screen.queryByText('Order re-queued for Lazywait sync')).toBeNull();
    expect(lazywaitMonitor).toHaveBeenCalledTimes(1);
  });

  it.each([
    "refund_in_progress: This order's payment is being refunded to the customer (refund pending). An order whose money is going back is never sent to the branch.",
    'refund_failed: This order\'s automatic refund failed (lease_expired), so it is not confirmed whether the customer\'s money went back. Check the payment in Moyasar and the "Refunds and payments needing attention" card first. The order is not sent to the branch; if the branch makes it anyway, mark it Handled by hand.',
    'order_in_progress: This order is already ready. The branch is handling it, so it is not sent to the POS again.',
  ])('shows a refused Retry of a refunded or progressed order as it is: %s', async (refusal) => {
    // Neither the feed nor the client mirror sees refund_state or
    // orders.status, so the panel still offers Retry; requeue_lazywait_order
    // refuses it (20261022120000) and the panel must show why, not a success.
    lazywaitMonitor.mockResolvedValue([
      row({ lazywait_sync_state: 'dead_letter', sync_last_error: 'http_429', sync_attempt_count: 4 }),
    ]);
    requeueLazywait.mockRejectedValue(new Error(refusal));
    render(<LazywaitPanel disabled={false} />);
    fireEvent.click(await screen.findByText('Retry'));
    expect(await screen.findByText(refusal)).toBeTruthy();
    expect(screen.queryByText('Order re-queued for Lazywait sync')).toBeNull();
  });

  describe('Handled by hand (20261210120000)', () => {
    it.each([
      ['blocked', 'missing_branch_mapping'],
      ['dead_letter', null],
      ['confirmation_required', null],
    ])('is offered for a %s order (%s)', async (state, reason) => {
      lazywaitMonitor.mockResolvedValue([row({ lazywait_sync_state: state, sync_blocked_reason: reason })]);
      render(<LazywaitPanel disabled={false} />);
      expect(await screen.findByText('Handled by hand')).toBeTruthy();
    });

    it.each([
      ['failed', null],
      ['pending', null],
      ['synced', null],
      ['blocked', 'handled_manually'],
      ['blocked', 'order_progressed'],
      ['blocked', 'delivery_schema_unconfirmed'],
    ])('is not offered for a %s order (%s)', async (state, reason) => {
      lazywaitMonitor.mockResolvedValue([
        row({
          lazywait_sync_state: state,
          sync_blocked_reason: reason,
          lazywait_ref: state === 'synced' ? 'ref-1' : null,
        }),
      ]);
      render(<LazywaitPanel disabled={false} />);
      expect(await screen.findByText('SM-2026-000100')).toBeTruthy();
      expect(screen.queryByText('Handled by hand')).toBeNull();
    });

    it('is never offered on the read-only panel', async () => {
      lazywaitMonitor.mockResolvedValue([row({ lazywait_sync_state: 'dead_letter' })]);
      render(<LazywaitPanel disabled />);
      expect(await screen.findByText('SM-2026-000100')).toBeTruthy();
      expect(screen.queryByText('Handled by hand')).toBeNull();
    });

    it('sends the note, reports success and reloads', async () => {
      lazywaitMonitor.mockResolvedValue([row({ lazywait_sync_state: 'dead_letter' })]);
      markPosHandledManually.mockResolvedValue({ outcome: 'handled', order_id: 'o1' });
      const prompt = vi.spyOn(window, 'prompt').mockReturnValue('Entered by hand in the POS');
      render(<LazywaitPanel disabled={false} />);
      fireEvent.click(await screen.findByText('Handled by hand'));
      expect(await screen.findByText(/Marked handled by hand/)).toBeTruthy();
      expect(prompt).toHaveBeenCalledWith(HANDLED_PROMPT);
      expect(markPosHandledManually).toHaveBeenCalledWith('o1', 'Entered by hand in the POS');
      expect(lazywaitMonitor).toHaveBeenCalledTimes(2);
    });

    it('does nothing when the prompt is cancelled', async () => {
      lazywaitMonitor.mockResolvedValue([row({ lazywait_sync_state: 'dead_letter' })]);
      vi.spyOn(window, 'prompt').mockReturnValue(null);
      render(<LazywaitPanel disabled={false} />);
      fireEvent.click(await screen.findByText('Handled by hand'));
      expect(markPosHandledManually).not.toHaveBeenCalled();
    });

    it('shows the server refusal as it is', async () => {
      const refusal =
        'still_resendable: The customer can still resend this order. Move it to Preparing or later first, so it cannot reach the kitchen twice.';
      lazywaitMonitor.mockResolvedValue([row({ lazywait_sync_state: 'dead_letter' })]);
      markPosHandledManually.mockRejectedValue(new Error(refusal));
      vi.spyOn(window, 'prompt').mockReturnValue('Entered by hand');
      render(<LazywaitPanel disabled={false} />);
      fireEvent.click(await screen.findByText('Handled by hand'));
      expect(await screen.findByText(refusal)).toBeTruthy();
      expect(screen.queryByText(/Marked handled by hand/)).toBeNull();
    });
  });

  it('shows the server error when the feed is refused', async () => {
    lazywaitMonitor.mockRejectedValue(new Error('Only staff may read the Lazywait sync monitor'));
    render(<LazywaitPanel disabled={false} />);
    await waitFor(() => expect(screen.getByText(/Only staff may read/)).toBeTruthy());
  });
});

describe('LazywaitPanel in Arabic (F-X14-005)', () => {
  it('renders its headings, columns, actions and reasons in Arabic', async () => {
    lazywaitMonitor.mockResolvedValue([
      row({ id: 'a', order_number: 'SM-2026-000101' }),
      row({
        id: 'b',
        order_number: 'SM-2026-000102',
        pos_sync_deadline_at: new Date(Date.now() - HOUR).toISOString(),
      }),
    ]);
    render(<LazywaitPanel disabled={false} isRTL />);
    expect(await screen.findByText('SM-2026-000101')).toBeTruthy();
    expect(screen.getByText('كاشير Lazywait — مراقبة المزامنة')).toBeTruthy();
    expect(screen.getByText('آخر مزامنات الطلبات')).toBeTruthy();
    expect(screen.getByText('مرجع الكاشير / الرقم')).toBeTruthy();
    expect(screen.getByText('إعادة المحاولة')).toBeTruthy();
    expect(screen.getByText(/انتهت مهلة إعادة المحاولة التلقائية/)).toBeTruthy();
    for (const en of ['Lazywait POS — Sync Monitor', 'Recent Order Sync', 'Retry', 'Refresh']) {
      expect(screen.queryByText(en)).toBeNull();
    }
    expect(screen.queryByText(/retry window has expired/i)).toBeNull();
  });

  it('asks for the handled-by-hand note in Arabic', async () => {
    lazywaitMonitor.mockResolvedValue([
      row({ lazywait_sync_state: 'blocked', sync_blocked_reason: 'missing_branch_mapping' }),
    ]);
    const prompt = vi.spyOn(window, 'prompt').mockReturnValue(null);
    render(<LazywaitPanel disabled={false} isRTL />);
    fireEvent.click(await screen.findByText('عولج يدوياً'));
    expect(prompt).toHaveBeenCalledTimes(1);
    expect(prompt.mock.calls[0][0]).toMatch(/^عولج يدوياً \/ تم التحقق منه في الكاشير/);
    expect(prompt.mock.calls[0][0]).not.toBe(HANDLED_PROMPT);
  });
});

describe('LazywaitPanel → catalog mapping language', () => {
  it('passes the console language down to the catalog mapping', async () => {
    lazywaitMonitor.mockResolvedValue([]);
    render(<LazywaitPanel disabled={false} isRTL />);
    expect(await screen.findByText('mapping-lang:ar')).toBeTruthy();
    cleanup();
    render(<LazywaitPanel disabled={false} />);
    expect(await screen.findByText('mapping-lang:en')).toBeTruthy();
  });
});
