import { corsHeaders, json } from '../_shared/cors.ts';
import { decideAdminAuthorization } from '../_shared/adminAuth.ts';
import { adminClient, userClient } from '../_shared/supabaseClient.ts';
import { getProviderConfig } from '../_shared/secrets.ts';
import { parseSmtpTarget } from '../_shared/smtpTarget.ts';
import { SMTPClient } from 'https://deno.land/x/denomailer@1.6.0/mod.ts';
import { isServiceCall } from '../_shared/apiKeys.ts';
import {
  encodeSubject,
  mimeParts,
  renderDailyEmail,
  type DailyEmailData,
} from '../_shared/dailyEmail.ts';

/**
 * operations-alert-dispatch — the thing that finally tells a human.
 *
 * WHAT THIS EXISTS FOR
 * The alert engine has worked since 2026-07-23 and had never reached a person.
 * Every row it produced was ('in_app','recorded') and stopped in the database;
 * measured live 2026-09-03, the one critical incident on record (2026-08-10,
 * stranded orders + platform health) was seen by nobody until somebody opened
 * the console. This drains the outbox's `email` rows over the SMTP credential
 * that was already configured, and marks each one terminal.
 *
 * WHO CALLS IT. `pg_cron` every five minutes, through
 * `invoke_operations_alert_dispatch()` (migration 20260903130000), which posts
 * here with a dedicated trigger secret. Until that migration is applied and its
 * two Vault secrets exist, NOTHING calls this function -- which was true of the
 * first version of it, and is why the header used to say so.
 *
 * THE SECRET NEVER REACHES THIS PROCESS. The driver sends nonce + timestamp +
 * HMAC-SHA256 over them; Postgres recomputes the signature against the
 * Vault-held secret and answers yes or no
 * (`verify_operations_alert_dispatch_signature`). So the value cannot appear in
 * an Edge Function log, in request instrumentation, or in a dump of this
 * process -- and it cannot be read out of Vault from here either.
 *
 * The first version DID receive it, in an `x-alert-dispatch-secret` header,
 * while this header claimed the opposite. Review caught it on #329. The claim
 * was made true rather than softened.
 *
 * IT IS INERT UNTIL TWO SEPARATE THINGS ARE TRUE.
 *   1. migration 20260903120000 is applied — without it no `email` row can
 *      exist, so there is nothing to claim;
 *   2. `operations_alert_settings.external_dispatch_enabled` is true — both the
 *      producers AND this handler check it, so flipping it back off stops new
 *      rows being created and stops this function sending.
 * Deploying it changes nothing on its own. That is deliberate.
 *
 * DELIVERY SEMANTICS: exactly once in the normal case, AT LEAST ONCE across a
 * crash. Each row is claimed with a per-invocation fencing token
 * (`claim_operations_alert_emails`) and every completion write is guarded by it,
 * so concurrent dispatchers are safe and a stale owner cannot overwrite a newer
 * outcome. What the token cannot do is unsend an email: if this process dies
 * between SMTP accepting a message and `sent` being persisted, the expired-lease
 * path re-sends it.
 *
 * This header claimed "at most once, not at least once" until review corrected
 * it (#328). The behaviour is a deliberate trade -- for alerting, a duplicate is
 * noise while a loss is an outage nobody hears about -- but it had to be
 * described as it is. Making it truly at-most-once needs provider-level
 * idempotency, which SMTP does not offer.
 *
 * CALLERS: the service role (a future scheduler) or an authenticated ADMIN
 * (role AND AAL2, through the same pure predicate every other admin function
 * uses). `verify_jwt = false`, so that check is the only gate on the path —
 * exactly the shape that made push-dispatch's AAL1 hole worth fixing.
 *
 * NO RECIPIENT ADDRESS IS STORED. `operations_alerts_dispatch_recipients()`
 * derives the list from admin profiles at send time, so removing somebody's
 * admin role stops their alert mail in the same act.
 */

/** Bounded work per invocation: alert mail should arrive promptly or not at all. */
const CLAIM_LIMIT = 20;

/**
 * The claim RPC's result shape.
 *
 * THESE NAMES COME FROM `RETURNS TABLE (id, language, subject_safe, body_safe,
 * attempt_count)` IN MIGRATION 20260903120000 -- not from the `c_*` aliases in
 * that function's final SELECT. Those aliases exist only to keep the plpgsql
 * body unambiguous; PostgREST serialises the declared OUT parameter names.
 *
 * This interface named the aliases until review caught it on #328. Every field
 * was therefore `undefined`: SMTP received no subject and no body, and every
 * finalize/release call passed `p_id: undefined`, matching zero rows and
 * stranding the claim until its lease expired -- at which point it was re-sent.
 * `alertDispatchWiring.test.ts` now parses the migration's RETURNS TABLE and
 * fails if these names drift from it again.
 */
interface ClaimedRow {
  id: string;
  language: string;
  subject_safe: string;
  body_safe: string;
  attempt_count: number;
}

/**
 * Pin for the SMTP relay, comma-separated, matched by suffix. Setting it only
 * ever narrows the guard in `smtpTarget.ts`. Unset means "any public hostname
 * on a mail port", and that is NOT enough to turn dispatch on: the host rules
 * are lexical, so a public name that resolves into private space passes them.
 * Set it before `external_dispatch_enabled` — docs/OPERATIONS_ALERTS_DIGEST.md,
 * "What the SMTP guard cannot see".
 */
const SMTP_ALLOWED_HOSTS = Deno.env.get('SMTP_ALLOWED_HOSTS') ?? null;

// A secret key on `apikey`, matched against every key in SUPABASE_SECRET_KEYS —
// see _shared/apiKeys.ts. Constant-time. The legacy `Bearer <service_role>`
// form is no longer accepted.
const isServiceRoleCall = isServiceCall;

/** Strip anything that could carry configuration detail into a stored string. */
function safeError(e: unknown): string {
  const raw = e instanceof Error ? e.message : String(e);
  return raw
    .replace(/[\r\n]+/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, 200);
}

/**
 * The message for one claimed row. The daily digest is sent as the Arabic email
 * in `_shared/dailyEmail.ts`; every other row is sent as stored. Anything that
 * goes wrong here falls back to the stored text: a plain email beats none.
 */
async function messageFor(admin: ReturnType<typeof adminClient>, row: ClaimedRow) {
  const stored = { subject: row.subject_safe, content: row.body_safe };
  try {
    const { data, error } = await admin.rpc('operations_daily_email_data', { p_outbox_id: row.id });
    if (error) throw new Error(error.message);
    if (!data) return stored;
    const mail = renderDailyEmail(data as DailyEmailData);
    return { subject: encodeSubject(mail.subject), mimeContent: mimeParts(mail) };
  } catch (e) {
    console.error('daily email fell back to plain text', { reason: safeError(e) });
    return stored;
  }
}

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Method not allowed' }, 405);

  const admin = adminClient();

  // Caller gate, in order of how often each is used:
  //   1. the pg_cron driver, carrying a SIGNATURE over the Vault-held secret;
  //   2. the service role, for any other automation;
  //   3. an authenticated admin (role AND AAL2), for a manual drain.
  //
  // Nothing here ever holds the trigger secret. An earlier version took it
  // verbatim from an `x-alert-dispatch-secret` header while the docs claimed
  // this function could not read or leak it; review caught that on #329. What
  // arrives now is nonce + timestamp + HMAC, and Postgres recomputes it.
  const nonce = req.headers.get('x-alert-dispatch-nonce');
  const stamp = req.headers.get('x-alert-dispatch-timestamp');
  const signature = req.headers.get('x-alert-dispatch-signature');
  let schedulerCall = false;
  if (nonce !== null || stamp !== null || signature !== null) {
    // Any ONE of the three present means a scheduler call was attempted. A
    // partial set is a denial, never a fall-through to another gate.
    const { data: ok, error } = await admin.rpc('verify_operations_alert_dispatch_signature', {
      p_nonce: nonce,
      p_timestamp: stamp,
      p_signature: signature,
    });
    if (error) return json({ status: 'error', reason: 'signature check failed' }, 500);
    // Strict `=== true`: the RPC is fail-closed, but a truthy non-boolean must
    // never be read as authentication.
    if (ok !== true) return json({ error: 'unauthorized', code: 'unauthorized' }, 401);
    schedulerCall = true;
  }

  if (!schedulerCall && !isServiceRoleCall(req)) {
    const authHeader = req.headers.get('Authorization');
    if (!authHeader) return json({ error: 'unauthorized', code: 'unauthorized' }, 401);
    const caller = userClient(authHeader);
    const {
      data: { user },
    } = await caller.auth.getUser();
    if (!user) return json({ error: 'unauthorized', code: 'unauthorized' }, 401);
    const [profileRes, rpcRes] = await Promise.all([
      admin.from('profiles').select('role').eq('id', user.id).maybeSingle(),
      caller.rpc('is_admin'),
    ]);
    const decision = decideAdminAuthorization(
      { data: rpcRes.data, error: rpcRes.error },
      profileRes.data?.role,
    );
    if (!decision.allowed) {
      return json({ error: decision.error, code: decision.code }, decision.status);
    }
  }

  // MASTER FLAG. Checked here as well as in the producers, so turning it off
  // stops delivery of rows that were already queued rather than only stopping
  // new ones being written.
  const { data: settings, error: settingsError } = await admin
    .from('operations_alert_settings')
    .select('external_dispatch_enabled')
    .maybeSingle();
  if (settingsError) return json({ status: 'error', reason: 'settings read failed' }, 500);
  if (!settings?.external_dispatch_enabled) {
    return json({ status: 'disabled', reason: 'external dispatch disabled' }, 200);
  }

  const cfg = await getProviderConfig(admin, 'email');
  if (!cfg || !cfg.enabled) {
    return json({ status: 'disabled', reason: 'email provider disabled' }, 200);
  }
  // The endpoint is VALIDATED, not merely read. `public_config` is written by
  // `upsert_integration_settings`, which requires `is_admin()` — so this is
  // containment for a compromised admin session or a leaked service key, not an
  // anonymous SSRF: without it, a single row edit turns this function into a
  // connector to any address it can reach, the cloud metadata endpoint
  // included. Reason codes and rationale: `_shared/smtpTarget.ts`.
  const target = parseSmtpTarget(cfg.publicConfig as Record<string, unknown>, SMTP_ALLOWED_HOSTS);
  if (target.reason !== null) {
    // Refusing reads as `disabled` rather than `error` on purpose: a bad
    // endpoint is a configuration state, and an error would have the scheduler
    // retrying a row that can never be delivered until somebody edits it.
    console.error('smtp endpoint refused', { reason: target.reason });
    return json({ status: 'disabled', reason: `email provider ${target.reason}` }, 200);
  }
  const { host, port, tls, username, fromEmail, fromName } = target;
  const password = String((cfg.secretConfig as Record<string, unknown>).password ?? '');

  const { data: recipientRows, error: recipientsError } = await admin.rpc(
    'operations_alerts_dispatch_recipients',
  );
  if (recipientsError) return json({ status: 'error', reason: 'recipient lookup failed' }, 500);
  const recipients = (recipientRows as string[] | null) ?? [];
  // No recipients is NOT an error, and deliberately does NOT claim anything:
  // claiming would burn attempts against rows nobody could ever have received.
  if (recipients.length === 0) {
    return json({ status: 'no_recipients', claimed: 0, sent: 0, failed: 0 }, 200);
  }

  const claimToken = crypto.randomUUID();
  const { data: claimedRows, error: claimError } = await admin.rpc('claim_operations_alert_emails', {
    p_claim_token: claimToken,
    p_limit: CLAIM_LIMIT,
  });
  if (claimError) return json({ status: 'error', reason: 'claim failed (transient)' }, 500);
  const claimed = (claimedRows as ClaimedRow[] | null) ?? [];
  if (claimed.length === 0) return json({ status: 'ok', claimed: 0, sent: 0, failed: 0 }, 200);

  let sent = 0;
  let failed = 0;

  // One SMTP connection per invocation, not per message: alert bursts are
  // correlated by construction (one incident opens several conditions).
  let client: SMTPClient | null = null;
  try {
    client = new SMTPClient({
      connection: {
        hostname: host,
        port,
        tls,
        auth: username ? { username, password } : undefined,
      },
    });
  } catch (e) {
    // Could not even connect: release every claim. Nothing left for SMTP, so a
    // later attempt cannot double-deliver.
    for (const row of claimed) {
      await admin.rpc('release_operations_alert_email', {
        p_id: row.id,
        p_claim_token: claimToken,
      });
    }
    return json({ status: 'error', reason: `smtp connect failed — ${safeError(e)}` }, 500);
  }

  for (const row of claimed) {
    const message = await messageFor(admin, row);
    try {
      await client.send({
        from: `${fromName} <${fromEmail}>`,
        to: recipients,
        ...message,
      });
      // The message has LEFT. Finalize immediately, because the window between
      // SMTP accepting and this write landing is the ONLY window in which a
      // crash can cause a duplicate (see the at-least-once note in the header).
      await admin.rpc('finalize_operations_alert_email', {
        p_id: row.id,
        p_claim_token: claimToken,
        p_status: 'sent',
        p_error_safe: null,
      });
      sent += 1;
    } catch (e) {
      // A per-message failure is retryable: this one did not leave. The row goes
      // back to 'failed' with its attempt consumed, and the bounded attempt
      // budget in the claim RPC is what stops it retrying for ever.
      await admin.rpc('finalize_operations_alert_email', {
        p_id: row.id,
        p_claim_token: claimToken,
        p_status: 'failed',
        p_error_safe: safeError(e),
      });
      failed += 1;
    }
  }
  try {
    await client.close();
  } catch {
    /* ignore */
  }

  return json(
    {
      status: 'ok',
      claimed: claimed.length,
      sent,
      failed,
      recipients: recipients.length,
    },
    200,
  );
});
