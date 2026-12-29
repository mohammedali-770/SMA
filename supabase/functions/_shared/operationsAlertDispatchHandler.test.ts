import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { currentDb, freshDb, loadHandler, type FakeDb } from './__fixtures__/handlerFakes.ts';

/**
 * operations-alert-dispatch, driven through its REAL handler (audit
 * F-DYN-deno-001). `verify_jwt = false`, so the caller check here is the only
 * gate in front of alert mail to every administrator.
 *
 * alertDispatchWiring.test.ts pins the source (claim shape, fencing, header
 * names); this runs the handler:
 *   - scheduler path: ANY of the three signature headers means a scheduler
 *     call; the Postgres verifier must answer exactly `true`, a false or
 *     truthy-non-boolean answer is 401, an erroring verifier is 500, and a
 *     partial header set never falls through to another gate;
 *   - no credentials, a rejected session, a customer, and an admin without
 *     AAL2 are refused (401/403/403);
 *   - with `external_dispatch_enabled` false, or the email provider disabled,
 *     or an SMTP endpoint the guard refuses, nothing is claimed or sent;
 *   - no recipients claims nothing;
 *   - enabled and configured: rows are claimed, each one sent once over SMTP
 *     and finalized `sent` under the claim token; a per-message failure is
 *     finalized `failed`.
 *
 * SMTP is denomailer, replaced here by a recording fake; nothing connects.
 * fetch is a stub that throws.
 */

const smtp = vi.hoisted(() => ({
  sends: [] as Array<Record<string, unknown>>,
  connections: [] as Array<Record<string, unknown>>,
  failSubject: null as string | null,
  failConnect: false,
}));

vi.mock('https://deno.land/x/denomailer@1.6.0/mod.ts', () => ({
  SMTPClient: class {
    constructor(opts: Record<string, unknown>) {
      if (smtp.failConnect) throw new Error('connect refused');
      smtp.connections.push(opts);
    }
    async send(msg: Record<string, unknown>) {
      if (smtp.failSubject !== null && msg.subject === smtp.failSubject)
        throw new Error('550 mailbox\r\nunavailable');
      smtp.sends.push(msg);
    }
    async close() {}
  },
}));

let caller: { user: { id: string } | null; isAdmin: boolean };

vi.mock('./supabaseClient.ts', () => ({
  adminClient: () => currentDb().client(),
  userClient: () => ({
    auth: { getUser: async () => ({ data: { user: caller.user } }) },
    rpc: async (name: string) =>
      name === 'is_admin'
        ? { data: caller.isAdmin, error: null }
        : { data: null, error: { message: 'unexpected' } },
  }),
}));

const SECRET_KEY = 'sb_secret_fixture0000';
const SIG = {
  'x-alert-dispatch-nonce': 'nonce-fixture',
  'x-alert-dispatch-timestamp': '1765700000',
  'x-alert-dispatch-signature': 'signature-fixture',
};

let db: FakeDb;
let fetchSpy: ReturnType<typeof vi.fn>;

beforeEach(() => {
  smtp.sends = [];
  smtp.connections = [];
  smtp.failSubject = null;
  smtp.failConnect = false;
  caller = { user: null, isAdmin: false };
  db = freshDb({
    SUPABASE_URL: 'https://project.example',
    SUPABASE_SECRET_KEYS: JSON.stringify({ default: SECRET_KEY }),
  });
  db.rows('operations_alert_settings').push({ id: 1, external_dispatch_enabled: true });
  db.rows('integration_settings').push({
    provider_type: 'email',
    enabled: true,
    provider_name: 'smtp',
    public_config: {
      host: 'smtp.mail.example.com',
      port: 587,
      from_email: 'alerts@example.com',
      from_name: 'Spicy Meal Alerts',
      username: 'alerts@example.com',
    },
    secret_config: { password: 'smtp_password_fixture0000' },
  });
  db.rows('profiles').push({ id: 'admin-1', role: 'admin' }, { id: 'cust-1', role: 'customer' });
  db.rpcs.verify_operations_alert_dispatch_signature = (_db, args) =>
    args.p_nonce === SIG['x-alert-dispatch-nonce'] &&
    args.p_timestamp === SIG['x-alert-dispatch-timestamp'] &&
    args.p_signature === SIG['x-alert-dispatch-signature'];
  db.rpcs.operations_alerts_dispatch_recipients = () => ['ops-admin@example.com'];
  db.rpcs.claim_operations_alert_emails = () => [
    { id: 'alert-1', language: 'en', subject_safe: 'Orders stranded', body_safe: 'Body 1', attempt_count: 1 },
    { id: 'alert-2', language: 'en', subject_safe: 'POS failing', body_safe: 'Body 2', attempt_count: 1 },
  ];
  db.rpcs.operations_daily_email_data = () => null;
  db.rpcs.finalize_operations_alert_email = () => true;
  db.rpcs.release_operations_alert_email = () => true;
  fetchSpy = vi.fn(async (url: unknown) => {
    throw new Error(`unexpected fetch ${String(url)}`);
  });
  vi.stubGlobal('fetch', fetchSpy);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const handler = () =>
  loadHandler('operations-alert-dispatch', () => import('../operations-alert-dispatch/index.ts'));

async function call(headers: Record<string, string> = {}, method = 'POST'): Promise<Response> {
  return (await handler())(
    new Request('https://project.example/functions/v1/operations-alert-dispatch', {
      method,
      headers,
      body: method === 'POST' ? '{}' : undefined,
    }),
  );
}

const rpcNames = () => db.rpcLog.map((c) => c.name);
const finalized = () => db.rpcLog.filter((c) => c.name === 'finalize_operations_alert_email');

/** No row was claimed and no mail left. */
function expectNothingSent() {
  expect(rpcNames()).not.toContain('claim_operations_alert_emails');
  expect(smtp.connections).toEqual([]);
  expect(smtp.sends).toEqual([]);
  expect(fetchSpy).not.toHaveBeenCalled();
}

describe('operations-alert-dispatch caller gate', () => {
  it('answers a CORS preflight and refuses GET with 405', async () => {
    expect((await call({}, 'OPTIONS')).status).toBe(200);
    expect((await call({ apikey: SECRET_KEY }, 'GET')).status).toBe(405);
    expectNothingSent();
  });

  it('refuses a call with no credentials with 401', async () => {
    expect((await call()).status).toBe(401);
    expectNothingSent();
  });

  it('refuses a session auth.getUser() rejects with 401', async () => {
    expect((await call({ Authorization: 'Bearer user.jwt.fixture' })).status).toBe(401);
    expectNothingSent();
  });

  it('refuses a signed-in customer with 403', async () => {
    caller = { user: { id: 'cust-1' }, isAdmin: false };
    const res = await call({ Authorization: 'Bearer user.jwt.fixture' });
    expect(res.status).toBe(403);
    expectNothingSent();
  });

  it('refuses an administrator without AAL2 with 403 mfa_required', async () => {
    caller = { user: { id: 'admin-1' }, isAdmin: false };
    const res = await call({ Authorization: 'Bearer user.jwt.fixture' });
    expect(res.status).toBe(403);
    expect(await res.json()).toMatchObject({ code: 'mfa_required' });
    expectNothingSent();
  });

  it('refuses the legacy Bearer <secret key> form', async () => {
    expect((await call({ Authorization: `Bearer ${SECRET_KEY}` })).status).toBe(401);
    expectNothingSent();
  });

  it('refuses a wrong scheduler signature with 401', async () => {
    const res = await call({ ...SIG, 'x-alert-dispatch-signature': 'forged' });
    expect(res.status).toBe(401);
    expectNothingSent();
  });

  it('treats a partial header set as a scheduler call, even beside a valid secret key', async () => {
    const res = await call({ 'x-alert-dispatch-nonce': 'nonce-fixture', apikey: SECRET_KEY });
    expect(res.status).toBe(401);
    expect(rpcNames()).toEqual(['verify_operations_alert_dispatch_signature']);
    expectNothingSent();
  });

  it('refuses a truthy verifier answer that is not exactly true', async () => {
    db.rpcs.verify_operations_alert_dispatch_signature = () => 'true';
    expect((await call(SIG)).status).toBe(401);
    expectNothingSent();
  });

  it('answers 500 and sends nothing when the verifier errors', async () => {
    db.rpcErrors.verify_operations_alert_dispatch_signature = { message: 'missing' };
    expect((await call(SIG)).status).toBe(500);
    expectNothingSent();
  });
});

describe('operations-alert-dispatch is inert until enabled and configured', () => {
  it('sends nothing while external dispatch is disabled', async () => {
    db.rows('operations_alert_settings')[0].external_dispatch_enabled = false;
    const res = await call(SIG);
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ status: 'disabled', reason: 'external dispatch disabled' });
    expect(rpcNames()).toEqual(['verify_operations_alert_dispatch_signature']);
    expectNothingSent();
  });

  it('sends nothing when the settings row cannot be read', async () => {
    db.failTables.operations_alert_settings = { message: 'down' };
    expect((await call(SIG)).status).toBe(500);
    expectNothingSent();
  });

  it('sends nothing while the email provider is disabled', async () => {
    db.rows('integration_settings')[0].enabled = false;
    expect(await (await call(SIG)).json()).toMatchObject({
      status: 'disabled',
      reason: 'email provider disabled',
    });
    expectNothingSent();
  });

  it('refuses an SMTP endpoint the guard rejects (internal address), without connecting', async () => {
    (db.rows('integration_settings')[0].public_config as Record<string, unknown>).host = '169.254.169.254';
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(await (await call(SIG)).json()).toMatchObject({ status: 'disabled' });
    err.mockRestore();
    expectNothingSent();
  });

  it('claims nothing when there is nobody to send to', async () => {
    db.rpcs.operations_alerts_dispatch_recipients = () => [];
    expect(await (await call(SIG)).json()).toMatchObject({ status: 'no_recipients', claimed: 0 });
    expectNothingSent();
  });
});

describe('operations-alert-dispatch sends', () => {
  it('sends each claimed row once and finalizes it sent under the claim token', async () => {
    const res = await call(SIG);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ status: 'ok', claimed: 2, sent: 2, failed: 0, recipients: 1 });

    expect(smtp.connections).toHaveLength(1);
    expect(smtp.connections[0]).toMatchObject({
      connection: { hostname: 'smtp.mail.example.com', port: 587, tls: false },
    });
    expect(smtp.sends).toEqual([
      {
        from: 'Spicy Meal Alerts <alerts@example.com>',
        to: ['ops-admin@example.com'],
        subject: 'Orders stranded',
        content: 'Body 1',
      },
      {
        from: 'Spicy Meal Alerts <alerts@example.com>',
        to: ['ops-admin@example.com'],
        subject: 'POS failing',
        content: 'Body 2',
      },
    ]);
    const claim = db.rpcLog.find((c) => c.name === 'claim_operations_alert_emails')!;
    const token = claim.args.p_claim_token;
    expect(typeof token).toBe('string');
    expect(finalized().map((c) => c.args)).toEqual([
      { p_id: 'alert-1', p_claim_token: token, p_status: 'sent', p_error_safe: null },
      { p_id: 'alert-2', p_claim_token: token, p_status: 'sent', p_error_safe: null },
    ]);
  });

  it('lets the service role drain too', async () => {
    expect(await (await call({ apikey: SECRET_KEY })).json()).toMatchObject({ sent: 2 });
  });

  it('lets an administrator at AAL2 drain too', async () => {
    caller = { user: { id: 'admin-1' }, isAdmin: true };
    expect(await (await call({ Authorization: 'Bearer user.jwt.fixture' })).json()).toMatchObject({
      sent: 2,
    });
  });

  it('finalizes a per-message failure as failed with a single-line error', async () => {
    smtp.failSubject = 'POS failing';
    expect(await (await call(SIG)).json()).toMatchObject({ sent: 1, failed: 1 });
    const failedRow = finalized().find((c) => c.args.p_id === 'alert-2')!;
    expect(failedRow.args).toMatchObject({ p_status: 'failed', p_error_safe: '550 mailbox unavailable' });
  });

  it('releases every claim when the SMTP client cannot be built', async () => {
    smtp.failConnect = true;
    expect((await call(SIG)).status).toBe(500);
    expect(db.rpcLog.filter((c) => c.name === 'release_operations_alert_email')).toHaveLength(2);
    expect(finalized()).toEqual([]);
  });

  it('sends the daily digest as the Arabic email and leaves other alerts as stored', async () => {
    db.rpcs.operations_daily_email_data = (_db, args) =>
      args.p_outbox_id === 'alert-1'
        ? {
            digest_date: '2026-12-28',
            opened: 0,
            recovered: 0,
            sales: { completed: 1, sales: 10, cancelled: 0, refunded: 0 },
            systems: [],
            incidents: [],
            alerts: [],
            silenced: false,
          }
        : null;
    expect(await (await call(SIG)).json()).toMatchObject({ sent: 2, failed: 0 });
    expect(smtp.sends[0].subject).toMatch(/^ =\?UTF-8\?B\?/);
    expect(smtp.sends[0].content).toBeUndefined();
    expect(smtp.sends[0].mimeContent).toHaveLength(2);
    expect(smtp.sends[1]).toMatchObject({ subject: 'POS failing', content: 'Body 2' });
  });

  it('falls back to the stored text when the email data fails or cannot be drawn', async () => {
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    db.rpcs.operations_daily_email_data = () => ({ unexpected: true });
    expect(await (await call(SIG)).json()).toMatchObject({ sent: 2, failed: 0 });
    db.rpcErrors.operations_daily_email_data = { message: 'missing' };
    expect(await (await call(SIG)).json()).toMatchObject({ sent: 2, failed: 0 });
    err.mockRestore();
    expect(smtp.sends.map((m) => m.content)).toEqual(['Body 1', 'Body 2', 'Body 1', 'Body 2']);
  });
});
