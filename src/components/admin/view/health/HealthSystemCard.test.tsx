// @vitest-environment jsdom
/**
 * The `branch_availability` card's METRIC SET.
 *
 * WHY THIS FILE EXISTS. `20260925120000_health_card_variant_coverage.sql` added
 * `closed_sizes` to the snapshot payload, and the card was not updated to render
 * it. Nothing failed: `numberValue` returns 0 for a key it cannot find, so the
 * card did not show a gap — it showed a confident **zero**. A branch with a size
 * closed read "Closed items 0 / Closed options 0", which is the card stating
 * that nothing is closed while something is. Caught in review on #394.
 *
 * That is the same defect the migration itself exists to fix, one layer up. The
 * snapshot enumerated availability TABLES by name and went blind to a new one;
 * this card enumerates METRICS by name and went blind to a new one. So the guard
 * belongs here rather than in the migration: assert the whole set, so the next
 * counter added to the payload and forgotten here fails a test instead of
 * quietly reading 0.
 *
 * Deliberately asserts VALUES, not merely labels. A test that only checked the
 * label would pass against a card wired to the wrong key — which is precisely
 * the failure mode being guarded.
 */
import { afterEach, describe, expect, it } from 'vitest';
import { cleanup, render, screen } from '@testing-library/react';
import React from 'react';

import { HealthSystemCard } from './HealthSystemCard';
import type { OperationsHealthSystem } from '../../../../lib/operationsHealthApi';

const system = (details: Record<string, unknown>): OperationsHealthSystem => ({
  id: 'branch_availability',
  critical: false,
  state: 'degraded',
  source: 'branch_availability_runs',
  details,
});

/** The shape `operations_health_snapshot_internal` returns after 20260925120000. */
const FULL = {
  closed_products: 3,
  closed_sizes: 7,
  closed_options: 5,
  overdue_restores: 2,
  worst_overdue_minutes: 11,
  untimed_closures: 4,
  paused_branches: 0,
  disabled_areas: 0,
};

describe('branch_availability health card', () => {
  afterEach(() => cleanup());

  it('renders all four closure counters, each bound to its own key', () => {
    render(<HealthSystemCard system={system(FULL)} lang="en" />);
    for (const [label, value] of [
      ['Closed items', '3'],
      ['Closed sizes', '7'],
      ['Closed options', '5'],
      ['Overdue restores', '2'],
    ] as const) {
      const node = screen.getByText(label);
      expect(node, `${label} is missing from the card`).toBeTruthy();
      // The metric's value sits beside its label; assert the pair, so a metric
      // wired to the wrong payload key fails here rather than reading plausibly.
      expect(node.parentElement?.textContent, `${label} is bound to the wrong key`).toContain(value);
    }
  });

  it('a closed SIZE is visible — the exact case that read as "nothing closed"', () => {
    render(
      <HealthSystemCard
        system={system({ ...FULL, closed_products: 0, closed_options: 0, closed_sizes: 6 })}
        lang="en"
      />,
    );
    expect(screen.getByText('Closed sizes').parentElement?.textContent).toContain('6');
  });

  it('reads 0 rather than breaking before the migration is applied', () => {
    // `closed_sizes` is absent from the payload until 20260925120000 lands. That
    // must render a truthful zero, not blank and not NaN: no size can be closed
    // until the table exists and the operator controls ship.
    const { closed_sizes: _omitted, ...preMigration } = FULL;
    render(<HealthSystemCard system={system(preMigration)} lang="en" />);
    expect(screen.getByText('Closed sizes').parentElement?.textContent).toContain('0');
  });

  it('names sizes in the card description, in both languages', () => {
    render(<HealthSystemCard system={system(FULL)} lang="en" />);
    expect(screen.getByText(/timed item, size, option and delivery closures/)).toBeTruthy();
    cleanup();
    render(<HealthSystemCard system={system(FULL)} lang="ar" />);
    expect(screen.getByText(/الأحجام/)).toBeTruthy();
  });
});

/**
 * The payment card names the provider it actually grades. Moyasar is the only
 * payment provider; the card said "Payment / Tap" until 2026-11-11, and the
 * database renders the same label in alert emails (20261003120000).
 */
describe('payment health card', () => {
  afterEach(() => cleanup());

  const payment: OperationsHealthSystem = {
    id: 'payment',
    critical: true,
    state: 'not_configured',
    source: 'integration_settings',
    details: {},
  };

  it('is titled for Moyasar, in both languages', () => {
    render(<HealthSystemCard system={payment} lang="en" />);
    expect(screen.getByText('Payment / Moyasar')).toBeTruthy();
    cleanup();
    render(<HealthSystemCard system={payment} lang="ar" />);
    expect(screen.getByText('الدفع / Moyasar')).toBeTruthy();
  });

  /*
   * PG-25 (20261013120000). The stale count now reads only attempts a payment
   * was verified on, so an abandoned checkout no longer reads "degraded". The
   * open attempts it no longer counts are still shown, because a payment whose
   * webhook never arrived and whose customer never came back looks exactly like
   * one of them. Values, not only labels, so a card wired to the wrong key fails.
   */
  it('shows the stale count and the unverified open attempts, each from its own key', () => {
    const counts: OperationsHealthSystem = {
      ...payment,
      state: 'not_monitored',
      details: { stale_initiated_24h: 2, open_unverified_24h: 9 },
    };
    render(<HealthSystemCard system={counts} lang="en" />);
    expect(screen.getByText('Stale 24h').parentElement?.textContent).toContain('2');
    expect(screen.getByText('Open unverified 24h').parentElement?.textContent).toContain('9');
    cleanup();
    render(<HealthSystemCard system={counts} lang="ar" />);
    expect(screen.getByText('عمليات مفتوحة دون تحقق 24س').parentElement?.textContent).toContain('9');
  });
});

/*
 * 20261211120000 (audit item 12). The sign-in code and alert mail cards read
 * delivery, not only configuration. Values, not only labels, so a figure wired to
 * the wrong payload key fails here; and the figures appear only where the card
 * reads them, so a configuration-only card shows no invented zero.
 */
describe('sign-in code and alert mail health cards', () => {
  afterEach(() => cleanup());

  const otp = (details: Record<string, unknown>): OperationsHealthSystem => ({
    id: 'otp', critical: false, state: 'failing', source: 'configuration_and_send_log', details,
  });
  const email = (details: Record<string, unknown>): OperationsHealthSystem => ({
    id: 'email', critical: false, state: 'degraded', source: 'configuration_and_alert_outbox', details,
  });

  it('shows the codes sent and failed in the window, each from its own key', () => {
    render(<HealthSystemCard system={otp({ enabled: true, configured: true, sends: 11, failed: 6, window_minutes: 30 })} lang="en" />);
    expect(screen.getByText('Codes sent (30 min)').parentElement?.textContent).toContain('11');
    expect(screen.getByText('Codes failed (30 min)').parentElement?.textContent).toContain('6');
    cleanup();
    render(<HealthSystemCard system={otp({ enabled: true, configured: true, sends: 11, failed: 6 })} lang="ar" />);
    expect(screen.getByText('رموز فاشلة (30 د)').parentElement?.textContent).toContain('6');
  });

  it('shows no code figures before the card reads sends', () => {
    render(<HealthSystemCard system={{ ...otp({ enabled: false, configured: true }), state: 'disabled' }} lang="en" />);
    expect(screen.queryByText('Codes sent (30 min)')).toBeNull();
  });

  it('shows recipients, waiting and failed mail while alert mail is on, each from its own key', () => {
    render(<HealthSystemCard system={email({ alert_dispatch_enabled: true, recipient_count: 2, pending_count: 3, failed_24h: 4 })} lang="en" />);
    expect(screen.getByText('Recipients').parentElement?.textContent).toContain('2');
    expect(screen.getByText('Mail waiting').parentElement?.textContent).toContain('3');
    expect(screen.getByText('Mail failed 24h').parentElement?.textContent).toContain('4');
  });

  it('shows no mail figures while alert mail is off', () => {
    render(<HealthSystemCard system={{ ...email({ alert_dispatch_enabled: false }), state: 'not_monitored' }} lang="en" />);
    expect(screen.queryByText('Mail waiting')).toBeNull();
  });

  it('no longer says "configuration status only"', () => {
    render(<HealthSystemCard system={otp({ sends: 0, failed: 0 })} lang="en" />);
    expect(screen.queryByText(/Configuration status only/)).toBeNull();
  });
});
