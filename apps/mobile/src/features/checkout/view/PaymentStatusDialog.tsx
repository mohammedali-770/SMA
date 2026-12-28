/**
 * The online-payment overlay — PRESENTATION ONLY.
 *
 * Every decision about what a payment state MEANS stays in CheckoutScreen: what
 * clears the persisted session, what may reuse a session id, what opens a fresh
 * one, and what the server's verify says. This component receives an already-
 * decided state plus already-decided handlers and draws them.
 *
 * That split is what makes the payment states reviewable at all. They are
 * driven by internal screen state, not by context, so before this extraction
 * there was no way to look at "declined", "expired" or "still pending" without
 * actually running a charge. The dev fixture now renders this component
 * directly, one scene per state.
 *
 * The action set per state is deliberately NOT uniform, and mirrors the rule in
 * CheckoutScreen exactly:
 *
 *   opening/verifying  in flight. No action, and Android back does nothing
 *                      (owner, 2026-12-28): leaving here is leaving in the
 *                      middle of a payment. CheckoutScreen limits both calls
 *                      (paymentCallTimeout.ts), so a stalled one becomes
 *                      `error`, which offers a way on.
 *   processing         paid or being paid. Check again only: no way to pay a
 *                      second time is offered, and the screen keeps checking.
 *   pending            the charge may still settle. Continue reopens the SAME
 *                      session (never a new charge); Check again re-verifies.
 *   error              transient; the session may still be alive → resume it.
 *   failed/cancelled/  terminal server-side → a FRESH session, never a reused
 *   expired            one. Also "Pay in cash instead" when cash is offered:
 *                      the session is already dead, so switching method
 *                      abandons nothing.
 *
 * Every settled state (not opening/verifying) offers "Help & support", which
 * opens the screen holding the support contacts the console configures.
 */
import React from 'react';
import { StyleSheet, View } from 'react-native';

import { color, space } from '../../../design-system/generated/tokens';
import { Button } from '../../../design-system/ui/Button';
import { StatusPill } from '../../../design-system/ui/Chip';
import { Text } from '../../../design-system/ui/Text';
import { Dialog } from './Dialog';
import { PaymentMotion } from './PaymentMotion';
import { makeStyles } from '../../../theme/makeStyles';

/** Mirrors the PayState union in CheckoutScreen. */
export type PayState = 'opening' | 'verifying' | 'processing' | 'pending' | 'failed' | 'cancelled' | 'expired' | 'error';

/** `left`: `pending` after leaving the page unpaid. `unavailable`: `error` because card payment is off. */
export type PayReason = 'left' | 'unavailable';

export interface PaymentStatusLabels {
  title: string;
  opening: string;
  verifying: string;
  close: string;
  continuePayment: string;
  verifyAgain: string;
  tryAgain: string;
  /** Short state word for the pill, e.g. "Pending" / "Declined". */
  statusPending: string;
  statusFailed: string;
  statusCancelled: string;
  statusExpired: string;
  /** Card payment is off right now. */
  statusUnavailable: string;
  /** Any other error: the outcome could not be checked. */
  statusUnverified: string;
  /** "Pay in cash instead" — shown only with onUseCash, on terminal states. */
  useCash: string;
  /** "Help & support". */
  getHelp: string;
}

const ignoreClose = () => {};

const IN_FLIGHT: PayState[] = ['opening', 'verifying'];

/** Terminal server-side: the session is dead and must never be reused. */
const TERMINAL: PayState[] = ['failed', 'cancelled', 'expired'];

export function PaymentStatusDialog({
  state,
  message,
  reason,
  busy,
  labels,
  onContinue,
  onVerifyAgain,
  onResume,
  onRetryFresh,
  onClose,
  onUseCash,
  onGetHelp,
}: {
  /** null closes the dialog. */
  state: PayState | null;
  message: string | null;
  /** Why the state was reached, where the pill can say more than the state does. */
  reason?: PayReason;
  busy: boolean;
  labels: PaymentStatusLabels;
  onContinue: () => void;
  onVerifyAgain: () => void;
  onResume: () => void;
  onRetryFresh: () => void;
  onClose: () => void;
  /** Omitted when cash is not offered; then the button is not shown. */
  onUseCash?: () => void;
  onGetHelp: () => void;
}) {
  const styles = useStyles();
  const inFlight = state != null && IN_FLIGHT.includes(state);

  return (
    <Dialog visible={state !== null} onRequestClose={inFlight ? ignoreClose : onClose} title={labels.title}>
      {state == null ? null : inFlight ? (
        <View style={styles.progress} accessibilityLiveRegion="polite">
          <PaymentMotion />
          <Text variant="body" tone="secondary" align="center">
            {state === 'opening' ? labels.opening : labels.verifying}
          </Text>
        </View>
      ) : (
        <>
          <View style={styles.pillRow}>
            <StatusPill label={pillLabel(state, labels, reason)} tone={pillTone(state)} />
          </View>
          <Text variant="body" align="center">{message ?? ''}</Text>
          <View style={styles.actions}>
            {state === 'processing' ? (
              <Button label={labels.verifyAgain} onPress={onVerifyAgain} loading={busy} variant="primary" />
            ) : state === 'pending' ? (
              <>
                <Button label={labels.continuePayment} onPress={onContinue} loading={busy} variant="primary" />
                <Button label={labels.verifyAgain} onPress={onVerifyAgain} loading={busy} variant="secondary" />
              </>
            ) : state === 'error' ? (
              <Button label={labels.tryAgain} onPress={onResume} loading={busy} variant="primary" />
            ) : (
              <>
                <Button label={labels.tryAgain} onPress={onRetryFresh} loading={busy} variant="primary" />
                {onUseCash ? (
                  <Button label={labels.useCash} onPress={onUseCash} disabled={busy} variant="secondary" />
                ) : null}
              </>
            )}
            <Button label={labels.getHelp} onPress={onGetHelp} variant="ghost" />
            {/* Ghost, not secondary: with three outlined buttons stacked, the
                dismissal read as loud as the retry. Close is the way out, not
                a third thing to consider. */}
            <Button label={labels.close} onPress={onClose} variant="ghost" />
          </View>
        </>
      )}
    </Dialog>
  );
}

function pillTone(state: PayState) {
  // 'pending' is a warning, not an error: the charge may still settle, and
  // colouring it red would tell the customer a payment failed when it has not.
  if (state === 'pending' || state === 'processing') return 'warning' as const;
  if (TERMINAL.includes(state)) return 'danger' as const;
  return 'neutral' as const;
}

function pillLabel(state: PayState, l: PaymentStatusLabels, reason?: PayReason): string {
  switch (state) {
    case 'processing': return l.statusPending;
    // Left without paying (owner, 2026-12-28): "Pending" above "was not
    // completed" read as money on its way.
    case 'pending': return reason === 'left' ? l.statusCancelled : l.statusPending;
    case 'cancelled': return l.statusCancelled;
    case 'expired': return l.statusExpired;
    // Never "Failed" (owner, 2026-12-28): no card was refused here. Either card
    // payment is off, or we could not reach the server to find out.
    case 'error': return reason === 'unavailable' ? l.statusUnavailable : l.statusUnverified;
    default: return l.statusFailed;
  }
}

const useStyles = makeStyles((colors) => ({
  progress: { alignItems: 'center', gap: space.s4, paddingVertical: space.s5 },
  pillRow: { alignItems: 'center', marginBottom: space.s1 },
  actions: { gap: space.s2, marginTop: space.s3, alignSelf: 'stretch' },
}));
