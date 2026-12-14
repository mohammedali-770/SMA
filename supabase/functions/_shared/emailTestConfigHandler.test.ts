import { beforeEach, describe, expect, it, vi } from 'vitest';

import { caller, fetchLog, resetCaller, send, stubFetch } from './__fixtures__/callerFakes.ts';
import { freshDb, loadHandler, type FakeDb } from './__fixtures__/handlerFakes.ts';

/**
 * email-test-config, driven through the REAL handler (audit F-DYN-deno-001).
 * emailTestConfigWiring.test.ts reads the source; this runs it.
 *
 * denomailer is replaced by a recorder, so "connected" below means "the
 * handler constructed an SMTP client", which is the thing the endpoint guard
 * exists to prevent for a refused target. No socket is ever opened.
 */

const smtp = vi.hoisted(() => ({
  clients: [] as Array<{ connection: Record<string, unknown> }>,
  sends: [] as Array<Record<string, unknown>>,
  closed: 0,
  fail: null as Error | null,
}));

vi.mock('https://deno.land/x/denomailer@1.6.0/mod.ts', () => ({
  SMTPClient: class {
    constructor(opts: { connection: Record<string, unknown> }) {
      smtp.clients.push(structuredClone(opts));
    }
    async send(msg: Record<string, unknown>) {
      if (smtp.fail) throw smtp.fail;
      smtp.sends.push(structuredClone(msg));
    }
    async close() {
      smtp.closed += 1;
    }
  },
}));

vi.mock('./supabaseClient.ts', async () =>
  (await import('./__fixtures__/callerFakes.ts')).supabaseClientMock(),
);

const PASSWORD = 'smtp_password_fixture0000';

let db: FakeDb;

beforeEach(() => {
  db = freshDb({ SUPABASE_URL: 'https://project.example' });
  resetCaller({ user: { id: 'admin-1' }, isAdmin: true });
  db.rows('profiles').push({ id: 'admin-1', role: 'admin' });
  db.rows('integration_settings').push({
    provider_type: 'email',
    enabled: true,
    provider_name: 'smtp',
    public_config: {
      host: 'smtp.example.com',
      port: '587',
      username: 'mailer@example.com',
      from_email: 'alerts@example.com',
      from_name: 'Spicy Meal',
    },
    secret_config: { password: PASSWORD },
  });
  smtp.clients.length = 0;
  smtp.sends.length = 0;
  smtp.closed = 0;
  smtp.fail = null;
  stubFetch();
});

const handler = () => loadHandler('email-test-config', () => import('../email-test-config/index.ts'));

async function call(opts: Parameters<typeof send>[2] = {}) {
  return send(await handler(), 'email-test-config', { auth: 'Bearer admin-jwt', ...opts });
}

const TEST_SEND = { action: 'test_send', to: 'owner@example.com' };

function expectNoConnection() {
  expect(smtp.clients).toHaveLength(0);
  expect(smtp.sends).toHaveLength(0);
  expect(fetchLog).toHaveLength(0);
}

describe('email-test-config admin gate', () => {
  it('refuses any method but POST', async () => {
    expect((await call({ method: 'PUT', body: TEST_SEND })).status).toBe(405);
    expectNoConnection();
  });

  it('refuses a request with no Authorization header', async () => {
    expect((await call({ auth: undefined, body: TEST_SEND })).status).toBe(401);
    expectNoConnection();
  });

  it('refuses a token that resolves to no user', async () => {
    caller.user = null;
    expect((await call({ body: TEST_SEND })).status).toBe(401);
    expectNoConnection();
  });

  it('refuses a non-admin, and an administrator without AAL2', async () => {
    db.rows('profiles')[0].role = 'branch_staff';
    caller.isAdmin = false;
    expect((await call({ body: TEST_SEND })).body.code).toBe('forbidden');

    db.rows('profiles')[0].role = 'admin';
    const res = await call({ body: TEST_SEND });
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('mfa_required');
    expectNoConnection();
  });

  it('fails closed with 500 when is_admin() errors', async () => {
    caller.isAdminError = { message: 'timeout' };
    expect((await call({ body: TEST_SEND })).status).toBe(500);
    expectNoConnection();
  });
});

describe('email-test-config for an AAL2 administrator', () => {
  it('status reports readiness and never the password', async () => {
    const res = await call({ body: { action: 'status' } });
    expect(res.body).toMatchObject({
      status: 'ok',
      enabled: true,
      host_set: true,
      password_set: true,
      port: '587',
    });
    expect(res.text).not.toContain(PASSWORD);
    expectNoConnection();
  });

  it('refuses an internal SMTP endpoint without constructing a client', async () => {
    for (const host of ['169.254.169.254', 'localhost', 'db.internal']) {
      db.rows('integration_settings')[0].public_config = {
        ...(db.rows('integration_settings')[0].public_config as object),
        host,
      };
      const res = await call({ body: TEST_SEND });
      expect(res.body.ok).toBe(false);
      expect(res.body.reason).toBe('smtp_host_not_routable');
    }
    expectNoConnection();
  });

  it('refuses a port that is not a mail port without constructing a client', async () => {
    (db.rows('integration_settings')[0].public_config as Record<string, unknown>).port = '6379';
    const res = await call({ body: TEST_SEND });
    expect(res.body).toMatchObject({ ok: false, reason: 'smtp_port_not_allowed' });
    expectNoConnection();
  });

  it('refuses an invalid recipient without constructing a client', async () => {
    const res = await call({ body: { action: 'test_send', to: 'not an address' } });
    expect(res.body).toEqual({ ok: false, message: 'Enter a valid recipient email address.' });
    expectNoConnection();
  });

  it('sends one message through the validated target', async () => {
    const res = await call({ body: TEST_SEND });
    expect(res.body).toEqual({ ok: true, message: 'Test email sent.' });
    expect(smtp.clients).toEqual([
      {
        connection: {
          hostname: 'smtp.example.com',
          port: 587,
          tls: false,
          auth: { username: 'mailer@example.com', password: PASSWORD },
        },
      },
    ]);
    expect(smtp.sends).toHaveLength(1);
    expect(smtp.sends[0]).toMatchObject({ from: 'Spicy Meal <alerts@example.com>', to: 'owner@example.com' });
    expect(smtp.closed).toBe(1);
    expect(res.text).not.toContain(PASSWORD);
  });

  it('reports a failed send by reason code, never by the far end’s text', async () => {
    smtp.fail = new Error('535: 5.7.8 credentials rejected internal-host-fixture');
    const res = await call({ body: TEST_SEND });
    expect(res.body).toMatchObject({ ok: false, reason: 'smtp_auth_failed' });
    expect(res.text).not.toContain('internal-host-fixture');
    expect(smtp.closed).toBe(1);
  });
});
