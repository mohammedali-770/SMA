/**
 * @license
 * SPDX-License-Identifier: Apache-2.0
 */

import React from 'react';

import { AdminModal } from '../admin/view/shared/AdminModal';
import { Button } from '../../design-system/ui/Button';
import { Notice } from '../../design-system/ui/Notice';
import { StatusPill } from '../../design-system/ui/StatusPill';
import { Text } from '../../design-system/ui/Text';
import type { DeliveryArea, WorkingHoursDay } from '../../lib/branchConfigApi';
import { WEEKDAYS, formatWindow } from '../admin/view/branches/workingHours';
import { reasonKey } from './branchConsole';
import type { BranchClosureSummary } from './callCentre';
import { nonBlockingOptions, returnLabel } from './callCentre';
import type { OpsLangValue } from './useOpsLang';

/**
 * Everything a call-centre operator needs about one branch while a customer is
 * on the phone: how to reach it, when it trades, what it cannot sell, and the
 * two controls they are authorized to use.
 *
 * Built on AdminModal rather than a bespoke slide-over so it inherits the focus
 * trap, Escape handling and background `inert` that ModalShell already gets
 * right — an operator tabbing into the page behind a panel is a real bug and
 * not one worth re-solving here.
 */
export const BranchDetailPanel: React.FC<{
  summary: BranchClosureSummary;
  hours: WorkingHoursDay[];
  areas: DeliveryArea[];
  now: number;
  busy: boolean;
  error: string | null;
  i18n: OpsLangValue;
  onClose: () => void;
  onResumeDelivery: () => void;
  onPauseDelivery: () => void;
  onToggleArea: (area: DeliveryArea) => void;
}> = ({
  summary, hours, areas, now, busy, error, i18n,
  onClose, onResumeDelivery, onPauseDelivery, onToggleArea,
}) => {
  const { t, isRTL } = i18n;
  const branch = summary.branch;
  // The incident rows above already name every option that caused a block;
  // repeating them here would read as a second, separate problem.
  const otherOptions = nonBlockingOptions(summary);
  /**
   * A predicted return, in words that never borrow a branch timer's.
   *
   * `returnLabel` is null once the time is past, and the sweeper only reopens
   * expired option rows once a minute — so there is a window of up to a minute
   * on every expiry where a non-null prediction has no remaining time. Left to
   * `?? ''` that rendered the bare label "Earliest return" with nothing after it.
   */
  const predicted = (at: string | null): string => {
    if (!at) return t('returnUnknown');
    const remaining = returnLabel(at, now);
    return remaining ? `${t('earliestReturn')} ${remaining}` : t('returnLapsed');
  };
  // The list separator has to follow the language. `، ` is an Arabic comma and
  // rendered "Mild، Hot" to an English-speaking operator.
  const joinNames = (names: string[]) => names.join(isRTL ? '، ' : ', ');
  const name = isRTL ? branch.nameAr : branch.nameEn;
  // Each contact is rendered in its own left-to-right isolate (F-X14-007).
  // Joined into one string, the phone's leading plus and the email could be
  // reordered against each other inside an Arabic panel.
  const contacts = [branch.phone, branch.email].filter((v): v is string => Boolean(v));

  return (
    <AdminModal title={name} isRTL={isRTL} onClose={onClose} size="lg" dismissable={!busy}>
      <div className="space-y-4">
        {error ? <Notice title={t('loadFailed')} action={error} tone="blocking" /> : null}

        {/* contact */}
        <div className="space-y-1">
          <Text variant="label" as="h3">{t('contactLabel')}</Text>
          <Text variant="caption" tone="secondary" as="p" numeric>
            {contacts.length > 0
              ? contacts.map((v, i) => (
                  <React.Fragment key={i}>
                    {i > 0 ? ' · ' : null}
                    <span dir="ltr">{v}</span>
                  </React.Fragment>
                ))
              : '—'}
          </Text>
          <Text variant="caption" tone="tertiary" as="p">
            {isRTL ? branch.addressAr : branch.addressEn}
          </Text>
        </div>

        {/* delivery */}
        <div className="space-y-2 border-t border-con-line pt-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <Text variant="label" as="h3">{t('deliveryPausedLabel')}</Text>
            <StatusPill
              label={summary.deliveryPaused ? t('deliveryPausedLabel') : t('deliveryRunningLabel')}
              tone={summary.deliveryPaused ? 'danger' : 'success'}
            />
          </div>
          {summary.deliveryPaused ? (
            // The panel said delivery was off but never when it comes back, so
            // an operator could not answer "can I call them back in an hour?".
            // This IS a branch-set timer, so it keeps the branch-timer wording.
            <Text variant="caption" tone="tertiary" as="p" numeric>
              {(() => {
                if (!summary.deliveryUntil) return t('deliveryPausedUntimed');
                const remaining = returnLabel(summary.deliveryUntil, now);
                return remaining
                  ? `${t('deliveryResumesIn')} ${remaining}`
                  : t('deliveryResumingNow');
              })()}
            </Text>
          ) : null}
          {summary.deliveryPaused ? (
            <Button label={t('resumeDelivery')} onClick={onResumeDelivery} disabled={busy} variant="secondary" />
          ) : (
            <Button label={t('pauseDelivery')} onClick={onPauseDelivery} disabled={busy} variant="secondary" />
          )}
        </div>

        {/* Items nobody can order because their options ran out.
            Cause first, then effects: one closed sauce can block every burger on
            the menu, and forty product rows describe one incident forty times.
            The cause line is also the sentence the operator says down the phone. */}
        {summary.blockedProducts.length > 0 ? (
          <div className="space-y-2 border-t border-con-line pt-3">
            <div className="flex flex-wrap items-center gap-2">
              <Text variant="label" as="h3">
                {t('blockedItemsLabel')} ({summary.blockedProducts.length})
              </Text>
              <StatusPill label={t('blockedReasonPill')} tone="danger" />
            </div>

            <Text variant="caption" tone="tertiary" as="p">{t('blockedCausesLabel')}</Text>
            <div className="space-y-1">
              {summary.blockingIncidents.map((incident) => (
                <div
                  key={incident.group.id}
                  className="rounded-[var(--radius-ds-md)] border border-danger-line bg-danger-tint p-2"
                >
                  <div className="flex flex-wrap items-baseline justify-between gap-x-2">
                    <Text variant="caption" as="span">
                      {isRTL ? incident.group.nameAr : incident.group.nameEn}
                    </Text>
                    <Text variant="caption" tone="tertiary" as="span" numeric>
                      {incident.closed.length}/{incident.closed.length + incident.remaining}{' '}
                      {t('optionsClosedCount')} · {incident.affected.length} {t('affectedCount')}
                    </Text>
                  </div>
                  <Text variant="caption" tone="tertiary" as="p">
                    {joinNames(incident.closed
                      .map((c) => (isRTL ? c.modifier.nameAr : c.modifier.nameEn)))}
                  </Text>
                  {/* `earliestReturn` is derived arithmetic, not a time anyone
                      set, so it never borrows the wording of a branch timer. An
                      operator repeats these numbers to a customer as promises. */}
                  <Text variant="caption" tone="tertiary" as="p" numeric>
                    {predicted(incident.earliestReturn)}
                  </Text>
                </div>
              ))}
            </div>

            <div className="space-y-1">
              {summary.blockedProducts.map(({ product, earliestReturn }) => (
                <div key={product.id} className="flex items-center justify-between gap-2">
                  <Text variant="caption" as="span">{isRTL ? product.nameAr : product.nameEn}</Text>
                  <Text variant="caption" tone="tertiary" as="span" numeric>
                    {predicted(earliestReturn)}
                  </Text>
                </div>
              ))}
            </div>

            {/* Availability is view-only for the call centre; stating the remedy
                stops an operator hunting for a control that is not here. */}
            <Text variant="caption" tone="tertiary" as="p">{t('viewOnlyOptionsNote')}</Text>
          </div>
        ) : null}

        {/* closed items */}
        <div className="space-y-2 border-t border-con-line pt-3">
          <Text variant="label" as="h3">
            {t('closedItemsLabel')} ({summary.closedProducts.length})
          </Text>
          {summary.closedProducts.length === 0 ? (
            <Text variant="caption" tone="tertiary" as="p">—</Text>
          ) : (
            <div className="space-y-1">
              {summary.closedProducts.map(({ product, snoozedUntil, reasonCode }) => {
                const remaining = returnLabel(snoozedUntil, now);
                // WHY, not just what and when. reason_code was fetched on every
                // read and dropped before rendering, so an operator could see an
                // item was off but never that the branch said "equipment down"
                // — a different phone call from "out of stock".
                const why = reasonKey(reasonCode);
                return (
                  <div key={product.id} className="flex items-center justify-between gap-2">
                    <div className="min-w-0">
                      <Text variant="caption" as="span">{isRTL ? product.nameAr : product.nameEn}</Text>
                      {why ? (
                        <Text variant="caption" tone="tertiary" as="p">{t(why)}</Text>
                      ) : null}
                    </div>
                    <Text variant="caption" tone="tertiary" as="span" numeric>
                      {!snoozedUntil ? t('untimed') : remaining ? `${t('backIn')} ${remaining}` : t('reopeningNow')}
                    </Text>
                  </div>
                );
              })}
            </div>
          )}
        </div>

        {/* Closed SIZES, named rather than counted.
            The board tile shows a number; review caught on #408 that clicking
            it landed an operator on a panel that never read `closedTiers`, so
            the one question they opened it to answer -- WHICH size, and when
            does it come back -- had no answer anywhere. */}
        {summary.closedTiers.length > 0 ? (
          <div className="space-y-2 border-t border-con-line pt-3">
            <Text variant="label" as="h3">
              {t('closedSizesLabel')} ({summary.closedTiers.length})
            </Text>
            <div className="space-y-1">
              {summary.closedTiers.map(({ variant, product, snoozedUntil, reasonCode }) => {
                const remaining = returnLabel(snoozedUntil, now);
                const why = reasonKey(reasonCode);
                return (
                  <div
                    key={variant.id}
                    className="flex items-center justify-between gap-2"
                    data-testid={`detail-closed-size-${variant.id}`}
                  >
                    <div className="min-w-0">
                      <Text variant="caption" as="span">
                        {isRTL ? product.nameAr : product.nameEn}
                        {' \u2014 '}
                        {isRTL ? variant.nameAr : variant.nameEn}
                      </Text>
                      {why ? (
                        <Text variant="caption" tone="tertiary" as="p">{t(why)}</Text>
                      ) : null}
                    </div>
                    <Text variant="caption" tone="tertiary" as="span" numeric>
                      {!snoozedUntil ? t('untimed') : remaining ? `${t('backIn')} ${remaining}` : t('reopeningNow')}
                    </Text>
                  </div>
                );
              })}
            </div>
            {summary.sizeBlockedProducts.length > 0 ? (
              <Text variant="caption" tone="danger" as="p">
                {t('sizeBlockedLabel')}: {summary.sizeBlockedProducts
                  .map((b) => (isRTL ? b.product.nameAr : b.product.nameEn)).join('\u060C ')}
              </Text>
            ) : null}
          </div>
        ) : null}

        {/* Options closed here that still leave every item orderable. One line,
            because it answers a question ("can I still get garlic sauce?")
            rather than reporting a problem. */}
        {otherOptions.length > 0 ? (
          <div className="space-y-1 border-t border-con-line pt-3">
            <Text variant="label" as="h3">
              {t('optionsClosedCount')} ({otherOptions.length})
            </Text>
            <Text variant="caption" tone="tertiary" as="p">
              {joinNames(otherOptions.map((o) => (isRTL ? o.modifier.nameAr : o.modifier.nameEn)))}
            </Text>
          </div>
        ) : null}

        {/* advisory areas */}
        <div className="space-y-2 border-t border-con-line pt-3">
          <Text variant="label" as="h3">{t('areasLabel')}</Text>
          <Text variant="caption" tone="tertiary" as="p">{t('advisoryAreasNote')}</Text>
          {areas.length === 0 ? (
            <Text variant="caption" tone="tertiary" as="p">—</Text>
          ) : (
            <div className="space-y-1">
              {areas.map((a) => (
                <div key={a.id} className="flex items-center justify-between gap-2">
                  <Text variant="caption" as="span">{isRTL ? a.nameAr : (a.nameEn || a.nameAr)}</Text>
                  <Button
                    label={a.isDisabled ? t('enableArea') : t('disableArea')}
                    onClick={() => onToggleArea(a)}
                    disabled={busy}
                    variant="secondary"
                  />
                </div>
              ))}
            </div>
          )}
        </div>

        {/* trading hours */}
        <div className="space-y-1 border-t border-con-line pt-3">
          <Text variant="label" as="h3">{t('workingHoursLabel')}</Text>
          {WEEKDAYS.map(({ index, en, ar }) => {
            const day = hours.find((h) => h.dayOfWeek === index)
              ?? { dayOfWeek: index, isClosed: true, opensAt: null, closesAt: null };
            return (
              <div key={index} className="flex items-center justify-between gap-2">
                <Text variant="caption" tone="secondary" as="span">{isRTL ? ar : en}</Text>
                <Text variant="caption" tone="tertiary" as="span" numeric>
                  {formatWindow(day, isRTL)}
                </Text>
              </div>
            );
          })}
        </div>
      </div>
    </AdminModal>
  );
};
