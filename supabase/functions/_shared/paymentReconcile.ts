/**
 * The decisions behind payment-reconcile, kept pure so they are unit-tested
 * without a database or a gateway (audit F-X09-001 and H03; the design is
 * docs/PAYMENTS.md section 12).
 *
 * WHY A SWEEP EXISTS. Confirming a captured Moyasar payment needs an outside
 * trigger: Moyasar's webhook, the customer's app calling payment-verify, or an
 * administrator's Re-verify. When none of them lands, a payment Moyasar holds
 * sits on an attempt that reads exactly like an abandoned checkout. Since
 * 20261201120000 that attempt also holds its cart's checkout key, so the
 * customer who paid cannot even retry. The sweep asks Moyasar about such
 * attempts and lets the EXISTING confirmation path (verifyMoyasarAttempt) do
 * whatever the webhook would have done. There is no second confirmation rule.
 *
 * THE ONE THING THE SWEEP DOES NOT DO IS CONFIRM FOR EVER. Confirming a
 * payment creates a PAID ORDER, and a paid order is sent to the kitchen. A
 * payment found hours after the customer paid and gave up would put food on a
 * ticket nobody is waiting for. So an attempt older than
 * RECONCILE_CONFIRM_WINDOW_MS is only FLAGGED for an administrator, who then
 * chooses Re-verify (an order) or a refund. The window matches the webhook's
 * own redelivery ladder (about 3.7 hours, docs/PAYMENTS.md section 2): inside
 * it the sweep stands in for a webhook that did not arrive, beyond it a human
 * decides.
 */
import { closedInvoiceOutcome, mapMoyasarPaymentStatus, selectInvoicePayment } from './moyasar.ts';

/** An attempt this much older than its creation is flagged, never auto-confirmed. */
export const RECONCILE_CONFIRM_WINDOW_MS = 3 * 60 * 60 * 1000;
/** Attempts examined per run. The SQL claim enforces the same ceiling. */
export const RECONCILE_MAX_PER_RUN = 20;
/** No new attempt is started once a run has used this long; the driver gives it 100 s. */
export const RECONCILE_RUN_BUDGET_MS = 75_000;

export type ReconcileAction =
  /** Moyasar holds a settled payment and the attempt is inside the window: confirm it. */
  | 'confirm'
  /** Moyasar closed the invoice (expired or cancelled) with nothing settled: close the attempt. */
  | 'close'
  /** A settled payment on an attempt past the window, or with an unreadable age: tell an administrator. */
  | 'flag_late'
  /** Nothing settled and the invoice is still open: leave it. */
  | 'wait'
  /** The invoice could not be read. Unknown is not "nothing": leave it for the next run. */
  | 'unreadable';

export interface ReconcileDecision {
  action: ReconcileAction;
  /** The settled payment's id, for the actions that concern one. */
  paymentId: string | null;
}

/** Age of an attempt in ms, or null when its created_at is not a date. */
export function attemptAgeMs(createdAt: unknown, nowMs: number): number | null {
  if (createdAt == null || createdAt === '') return null;
  const t = Date.parse(String(createdAt));
  if (!Number.isFinite(t)) return null;
  return Math.max(0, nowMs - t);
}

/**
 * What to do with one attempt, given what Moyasar says about its invoice.
 *
 * `invoice` is null when the read failed: that is 'unreadable', never "nothing
 * settled" and never permission to close or flag. A settled payment always wins
 * over a closed invoice, exactly as closedInvoiceOutcome decides. An age that is
 * not a number fails CLOSED to flagging: a payment is never auto-confirmed on an
 * attempt whose age is unknown.
 */
export function decideReconcile(input: {
  invoice: Record<string, unknown> | null;
  attemptProviderRef: string | null;
  ageMs: number | null;
  windowMs?: number;
}): ReconcileDecision {
  if (!input.invoice) return { action: 'unreadable', paymentId: null };

  const payment = selectInvoicePayment(input.invoice, input.attemptProviderRef);
  const settled = payment != null && mapMoyasarPaymentStatus(payment.status).outcome === 'paid';
  if (settled) {
    const paymentId = String(payment?.id ?? '') || null;
    const window = input.windowMs ?? RECONCILE_CONFIRM_WINDOW_MS;
    const inside = input.ageMs != null && input.ageMs <= window;
    return { action: inside ? 'confirm' : 'flag_late', paymentId };
  }
  if (closedInvoiceOutcome(input.invoice)) return { action: 'close', paymentId: null };
  return { action: 'wait', paymentId: null };
}

/**
 * The request body a run was asked to follow.
 *
 * DRY RUN IS THE DEFAULT. A call that does not say `dry_run: false` reads and
 * reports and writes nothing, so a first manual call with only the secret cannot
 * confirm a real payment. The pg_cron driver sends `dry_run: false` explicitly.
 */
export function parseReconcileBody(raw: unknown): { dryRun: boolean; limit: number } {
  const b = (raw && typeof raw === 'object' ? raw : {}) as Record<string, unknown>;
  const dryRun = b.dry_run !== false;
  const asked =
    typeof b.limit === 'number' && Number.isFinite(b.limit) ? Math.floor(b.limit) : RECONCILE_MAX_PER_RUN;
  return { dryRun, limit: Math.max(1, Math.min(RECONCILE_MAX_PER_RUN, asked)) };
}

export interface ReconcileCounts {
  claimed: number;
  confirm: number;
  close: number;
  flag_late: number;
  wait: number;
  unreadable: number;
  skipped: number;
}

export function emptyCounts(): ReconcileCounts {
  return { claimed: 0, confirm: 0, close: 0, flag_late: 0, wait: 0, unreadable: 0, skipped: 0 };
}

/** The one structured line a run writes: counts only, never an id. */
export function runSummaryLine(dryRun: boolean, counts: ReconcileCounts): string {
  return JSON.stringify({ event: 'payment_reconcile_run', dry_run: dryRun, ...counts });
}
