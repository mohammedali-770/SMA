/**
 * Watchdog health summary — PRESENTATION ONLY.
 *
 * Four figures an operator scans before reading any row. Counts render mono,
 * because they are structured numbers and a column of proportional digits is
 * harder to compare at a glance.
 *
 * Open Critical is danger-toned and Open Warning is warning-toned even at zero.
 * That is deliberate: the tone belongs to the CATEGORY, not the value, so the
 * eye learns where "critical" lives on the card and does not have to re-read
 * the labels every time the numbers change.
 */
import React from 'react';
import { Clock } from 'lucide-react';

import { Card } from '../../../../design-system/ui/Card';
import { StatusPill } from '../../../../design-system/ui/StatusPill';
import { Text } from '../../../../design-system/ui/Text';
import type { AdminLocale } from '../../adminLocales';
import { ageLabel, stateTone } from './integrityView';

export interface IntegrityHealthLike {
  overall_state?: string | null;
  watchdog_cron_active?: boolean | null;
  open_critical_count?: number | null;
  oldest_open_critical_at?: string | null;
  open_warning_count?: number | null;
  acknowledged_count?: number | null;
  suppressed_count?: number | null;
  latest_successful_run_at?: string | null;
  incidents_opened_last_24h?: number | null;
  incidents_resolved_last_24h?: number | null;
  stranded_order_count?: number | null;
  stranded_dead_letter_count?: number | null;
  stranded_missing_mapping_count?: number | null;
  oldest_stranded_order_at?: string | null;
}

function Tile({ label, children }: { label: React.ReactNode; children: React.ReactNode }) {
  return (
    <Card className="flex flex-col gap-1">
      <Text variant="caption" tone="tertiary" as="p">{label}</Text>
      {children}
    </Card>
  );
}

export function IntegritySummary({ health, t }: { health: IntegrityHealthLike | null; t: AdminLocale }) {
  const state = health?.overall_state ?? 'healthy';
  // Stranded orders alone turn the state to 'failing' with no incident row
  // beside them, so the cause has to be on the card (F-X11-004).
  // A payload without the field (a database older than 20260810113000) shows
  // no line at all rather than a reassuring zero.
  const strandedKnown = health?.stranded_order_count != null;
  const stranded = health?.stranded_order_count ?? 0;

  return (
    <div className="grid grid-cols-2 gap-2 md:grid-cols-4">
      <Tile label={t.integ_overall}>
        <span><StatusPill label={state} tone={stateTone(state)} /></span>
        <Text variant="caption" tone="tertiary" as="p">
          {health?.watchdog_cron_active ? t.integ_cron_active : t.integ_cron_inactive}
        </Text>
        {strandedKnown && (
          <Text variant="caption" tone={stranded > 0 ? 'danger' : 'tertiary'} as="p">
            {stranded > 0
              ? `${t.integ_stranded} ${stranded} (${t.integ_dead_letter} ${health?.stranded_dead_letter_count ?? 0}`
                + `${t.integ_list_sep}${t.integ_missing_mapping} ${health?.stranded_missing_mapping_count ?? 0}) · `
                + `${t.integ_oldest} ${ageLabel(health?.oldest_stranded_order_at ?? null)}`
              : `${t.integ_stranded} 0`}
          </Text>
        )}
      </Tile>

      <Tile label={t.integ_open_critical}>
        <Text variant="display" tone="danger" numeric as="p">{health?.open_critical_count ?? 0}</Text>
        <Text variant="caption" tone="tertiary" as="p">
          {t.integ_oldest} {ageLabel(health?.oldest_open_critical_at ?? null)}
        </Text>
      </Tile>

      <Tile label={t.integ_open_warning}>
        <Text variant="display" tone="warning" numeric as="p">{health?.open_warning_count ?? 0}</Text>
        <Text variant="caption" tone="tertiary" as="p">
          {t.integ_ack_short} {health?.acknowledged_count ?? 0} · {t.integ_suppressed_short} {health?.suppressed_count ?? 0}
        </Text>
      </Tile>

      <Tile
        label={
          <span className="inline-flex items-center gap-1">
            <Clock className="size-3" aria-hidden="true" /> {t.integ_last_scan}
          </span>
        }
      >
        <Text variant="heading" as="p">
          {health?.latest_successful_run_at
            ? t.integ_ago.replace('{age}', ageLabel(health.latest_successful_run_at))
            : '—'}
        </Text>
        <Text variant="caption" tone="tertiary" as="p">
          {t.integ_24h}: +{health?.incidents_opened_last_24h ?? 0} / −{health?.incidents_resolved_last_24h ?? 0}
        </Text>
      </Tile>
    </div>
  );
}
