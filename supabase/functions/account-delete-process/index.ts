// account-delete-process — service-role processor for the account-deletion queue
// (verify_jwt=false; authenticated by the service-role bearer or a Vault-backed
// shared secret verified server-side through a restricted SECURITY DEFINER RPC).
//
// Claims due requests (FOR UPDATE SKIP LOCKED via claim_due_account_deletions),
// then for each: checks REAL blockers → waits; otherwise anonymizes application
// data, deletes the Supabase Auth user LAST (GoTrue admin), and marks the request
// completed. Every stage is idempotent; transient failures retry with backoff and
// persistent failures escalate to manual_review. No PII / raw error is ever logged
// or returned — only safe internal codes and non-sensitive counts.
import { corsHeaders, json } from '../_shared/cors.ts';
import { adminClient } from '../_shared/supabaseClient.ts';
import {
  activeOrderCutoffIso,
  classifyBlockers,
  decideAfterFailure,
  interpretTransition,
  isCustomerRoleForDeletion,
  safeFailureCode,
  STAFF_DELETION_HOLD_REASON,
  statusForBlocker,
  WAITING_RECHECK_MS,
  type FailureStage,
  type TransitionOutcome,
} from '../_shared/accountDeletion.ts';
import { isServiceCall } from '../_shared/apiKeys.ts';

// A request blocked (waiting) this long since it was requested is escalated to a
// human instead of waiting forever — matches the "up to 30 days" completion SLA.
// Since 2026-12-16 an open order stops blocking 48 hours after it was placed
// (STALE_ORDER_MS), so only a payment still pending can reach this.
const MAX_WAIT_MS = 30 * 24 * 60 * 60_000;
const TERMINAL_ORDER_STATES = ['delivered', 'cancelled'];

type Admin = ReturnType<typeof adminClient>;

/**
 * Only the service role or the dedicated scheduler secret may run the processor.
 *
 * The scheduler secret is never stored in Edge Function environment variables.
 * It is held only in Supabase Vault and compared inside Postgres by a restricted
 * SECURITY DEFINER RPC. This avoids duplicating or exposing the secret while still
 * allowing pg_cron/pg_net to invoke the worker securely.
 */
async function authorized(req: Request, admin: Admin): Promise<boolean> {
  // A secret key on `apikey` (_shared/apiKeys.ts), compared in constant time.
  // The legacy `Bearer <service_role>` form is no longer accepted.
  if (isServiceCall(req)) return true;

  const candidate = req.headers.get('x-process-secret');
  if (!candidate) return false;

  const { data, error } = await admin.rpc('verify_account_deletion_process_secret', {
    p_secret: candidate,
  });
  return !error && data === true;
}

async function countOrThrow(q: PromiseLike<{ count: number | null; error: unknown }>): Promise<number> {
  const { count, error } = await q;
  if (error) throw error;
  return count ?? 0;
}

/**
 * Checkout sessions that block erasure (F-DBM-04-003, migration
 * 20261206120000): every `pending_payment` session, AND any session whose
 * payment can still be captured, an EXPIRED one included. This used to count
 * `pending_payment` alone, so an expired session with an open invoice was
 * erased and a capture that arrived afterwards found no session: money taken,
 * no order, no record. The rule is `checkout_session_may_still_capture`, the
 * one that already guards catalogue deletes. An error throws, so the run stops
 * at the blocker stage and deletes nothing.
 */
async function capturableSessionsOrThrow(
  admin: Admin,
  userId: string,
): Promise<number> {
  const { data, error } = await admin.rpc('account_capturable_checkout_sessions', { p_user_id: userId });
  if (error) throw error;
  return Number(data ?? 0);
}

/**
 * Fenced status transition. Throws on a DB error (handled safely by the caller);
 * returns true ONLY when the `lock_token`-guarded UPDATE matched exactly our row.
 * A false result means the lease was lost/stale — a newer processor owns the
 * request and we must not report the intended transition as successful.
 */
async function transition(
  admin: Admin,
  id: string,
  token: string,
  patch: Record<string, unknown>,
): Promise<boolean> {
  const { data, error } = await admin.from('account_deletion_requests')
    .update({ ...patch, locked_until: null, lock_token: null })
    .eq('id', id)
    .eq('lock_token', token)
    .select('id');
  if (error) throw error;
  return Array.isArray(data) && data.length === 1;
}

/** Delete the GoTrue user; treat an already-deleted user as success (idempotent). */
async function deleteAuthUser(admin: Admin, userId: string): Promise<void> {
  const { error } = await admin.auth.admin.deleteUser(userId);
  if (error) {
    const msg = (error.message ?? '').toLowerCase();
    if (msg.includes('not found') || (error as { status?: number }).status === 404) return; // already gone
    throw error;
  }
}

async function processOne(admin: Admin, row: Record<string, unknown>): Promise<TransitionOutcome> {
  const id = String(row.id);
  const token = String(row.lock_token);
  const userId = row.user_id ? String(row.user_id) : null;
  const attempts = Number(row.attempt_count ?? 0);
  const requestedAt = new Date(String(row.requested_at ?? Date.now())).getTime();
  let stage: FailureStage = 'blockers';

  // The Auth user is already gone (SET NULL) → deletion effectively done. This is
  // also the recovery path for "Auth deleted but the completion transition did
  // not persist": a later run reclaims the row and finalizes it here.
  if (!userId) {
    const ok = await transition(admin, id, token, { status: 'completed', completed_at: new Date().toISOString() });
    return interpretTransition(ok, 'completed');
  }

  try {
    // ---- Stage: staff hold (F-X05-001) ----
    // A staff account is never erased by this queue. The request function
    // refuses them up front; this covers a request queued before that refusal
    // shipped and an account promoted after it was queued. Held for a human
    // (resolve_account_deletion_request) rather than failed, so nothing is
    // dropped silently, and nothing is anonymized or deleted. This is also what
    // keeps the last administrator from being removed: every administrator is
    // held. A failed read throws and retries; it never proceeds.
    const { data: profileRow, error: profileErr } = await admin
      .from('profiles').select('role').eq('id', userId).maybeSingle();
    if (profileErr) throw profileErr;
    if (!isCustomerRoleForDeletion(profileRow?.role)) {
      const ok = await transition(admin, id, token, {
        status: 'manual_review',
        manual_review_reason: STAFF_DELETION_HOLD_REASON,
      });
      return interpretTransition(ok, 'manual_review');
    }

    // ---- Stage: blocker checks (real states only) ----
    // An open order blocks only while it is younger than STALE_ORDER_MS (48 h;
    // owner decision 2026-12-16, audit F-X19-001). The two payment counts are
    // unchanged and block at any age.
    const [activeOrders, pendingOnlineOrders, pendingCheckoutSessions] = await Promise.all([
      countOrThrow(admin.from('orders').select('id', { count: 'exact', head: true })
        .eq('customer_id', userId).not('status', 'in', `(${TERMINAL_ORDER_STATES.join(',')})`)
        .gt('created_at', activeOrderCutoffIso(Date.now()))),
      countOrThrow(admin.from('orders').select('id', { count: 'exact', head: true })
        .eq('customer_id', userId).eq('payment_method', 'online').eq('payment_status', 'pending')),
      capturableSessionsOrThrow(admin, userId),
    ]);

    const blocker = classifyBlockers({ activeOrders, pendingOnlineOrders, pendingCheckoutSessions });
    if (blocker !== 'none') {
      // Waited past the SLA while still blocked → hand to manual review.
      if (Date.now() - requestedAt > MAX_WAIT_MS) {
        const ok = await transition(admin, id, token, { status: 'manual_review', manual_review_reason: `blocked_${blocker}_over_sla` });
        return interpretTransition(ok, 'manual_review');
      }
      const ok = await transition(admin, id, token, {
        status: statusForBlocker(blocker),
        next_attempt_at: new Date(Date.now() + WAITING_RECHECK_MS).toISOString(),
      });
      return interpretTransition(ok, 'waiting');
    }

    // ---- Stage: anonymize application data (idempotent) ----
    stage = 'anonymize';
    const { data: summary, error: anonErr } = await admin.rpc('anonymize_account_data', { p_user_id: userId });
    if (anonErr) throw anonErr;

    // ---- Stage: delete the Auth user LAST (idempotent) ----
    stage = 'auth_delete';
    await deleteAuthUser(admin, userId);

    // ---- Stage: mark completed with a non-sensitive retention summary ----
    // If this transition did NOT persist (lost/stale lease, or a transient DB
    // failure surfaced as 0 matched rows), do NOT report completed. Recovery is
    // safe: the Auth user is now deleted (user_id SET NULL), so a later run's
    // !userId branch finalizes it. The account stays locked until then.
    stage = 'complete';
    const ok = await transition(admin, id, token, {
      status: 'completed',
      completed_at: new Date().toISOString(),
      retention_summary: summary ?? {},
      failure_code: null,
      failure_stage: null,
    });
    return ok ? 'completed' : 'completion_deferred';
  } catch (_e) {
    // Never surface raw errors: decide retry vs. manual review on a safe code.
    const decision = decideAfterFailure(attempts + 1);
    const ok = await transition(admin, id, token, {
      status: decision.status,
      attempt_count: attempts + 1,
      failure_code: safeFailureCode(stage),
      failure_stage: stage,
      next_attempt_at: decision.nextAttemptMs != null ? new Date(Date.now() + decision.nextAttemptMs).toISOString() : null,
      ...(decision.status === 'manual_review' ? { manual_review_reason: safeFailureCode(stage) } : {}),
    });
    // If even the failure transition lost the lease, a newer run owns the row —
    // do not report the intended failure state as ours.
    if (!ok) return 'lost_lease';
    return decision.status === 'manual_review' ? 'manual_review' : 'retry';
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const admin = adminClient();
  if (!(await authorized(req, admin))) return json({ error: 'Forbidden' }, 403);

  // Claim a bounded batch. Concurrent invocations skip each other's rows.
  const { data: claimed, error } = await admin.rpc('claim_due_account_deletions', {
    p_limit: 5, p_lease_seconds: 300,
  });
  if (error) return json({ error: 'claim_failed', code: safeFailureCode('claim') }, 500);

  const rows = Array.isArray(claimed) ? claimed : [];
  const tally: Record<string, number> = {
    processed: 0, completed: 0, waiting: 0, retry: 0, manual_review: 0,
    lost_lease: 0, completion_deferred: 0, errored: 0,
  };
  for (const row of rows) {
    tally.processed += 1;
    try {
      const outcome = await processOne(admin, row as Record<string, unknown>);
      tally[outcome] += 1;
    } catch {
      // A thrown DB error (including one while recording a failure) is contained
      // here and NEVER surfaced raw. The row keeps its lease and is safely
      // re-claimed once it expires — no raw PostgreSQL/Supabase error reaches
      // the caller, and no partial state is reported as a successful transition.
      tally.errored += 1;
    }
  }

  return json({ ok: true, ...tally }, 200);
});