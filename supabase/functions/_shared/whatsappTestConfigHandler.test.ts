import { beforeEach, describe, expect, it, vi } from 'vitest';

import { caller, fetchLog, jsonResponse, resetCaller, send, stubFetch } from './__fixtures__/callerFakes.ts';
import { freshDb, loadHandler, type FakeDb } from './__fixtures__/handlerFakes.ts';

/**
 * whatsapp-test-config, driven through the REAL handler (audit F-DYN-deno-001).
 *
 * An administrator's console tool: `status` reports readiness booleans and
 * `test_send` sends a real WhatsApp code. The gate is role 'admin' AND
 * `is_admin()` asked as the caller (AAL2), decided by adminAuth.ts; what is
 * pinned here is that the handler acts on that decision before it reads the
 * config or sends anything, and that `status` never returns a secret.
 */

vi.mock('./supabaseClient.ts', async () =>
  (await import('./__fixtures__/callerFakes.ts')).supabaseClientMock(),
);

const PHONE = '+966500000000';
const TOKEN = 'meta_token_fixture0000';
const APP_SECRET = 'meta_app_secret_fixture0000';
const GRAPH = 'https://graph.facebook.com/v21.0/phone-number-fixture/messages';

let db: FakeDb;

beforeEach(() => {
  db = freshDb({ SUPABASE_URL: 'https://project.example' });
  resetCaller({ user: { id: 'admin-1' }, isAdmin: true });
  db.rows('profiles').push({ id: 'admin-1', role: 'admin' });
  db.rows('integration_settings').push({
    provider_type: 'whatsapp',
    enabled: true,
    provider_name: 'meta_cloud',
    public_config: {
      phone_number_id: 'phone-number-fixture',
      business_account_id: 'waba-fixture',
      otp_template_name_en: 'otp_fixture_en',
      otp_template_name_ar: 'otp_fixture_ar',
    },
    secret_config: {
      access_token: TOKEN,
      app_secret: APP_SECRET,
      otp_hmac_secret: 'pepper_fixture_0000000000',
    },
  });
  db.rpcs.otp_begin_send = () => [{ allowed: true }];
  db.rpcs.record_whatsapp_message = () => null;
  stubFetch((c) => (c.url === GRAPH ? jsonResponse({ messages: [{ id: 'wamid.fixture' }] }) : undefined));
});

const handler = () => loadHandler('whatsapp-test-config', () => import('../whatsapp-test-config/index.ts'));

async function call(opts: Parameters<typeof send>[2] = {}) {
  return send(await handler(), 'whatsapp-test-config', { auth: 'Bearer admin-jwt', ...opts });
}

function expectNothingSent() {
  expect(fetchLog).toHaveLength(0);
  expect(db.rpcLog).toHaveLength(0);
}

describe('whatsapp-test-config admin gate', () => {
  it('refuses any method but POST', async () => {
    expect((await call({ method: 'GET' })).status).toBe(405);
    expectNothingSent();
  });

  it('refuses a request with no Authorization header', async () => {
    const res = await call({ auth: undefined, body: { action: 'test_send', phone: PHONE } });
    expect(res.status).toBe(401);
    expectNothingSent();
  });

  it('refuses a token that resolves to no user, before asking is_admin()', async () => {
    caller.user = null;
    const res = await call({ body: { action: 'test_send', phone: PHONE } });
    expect(res.status).toBe(401);
    expect(caller.rpcLog).toHaveLength(0);
    expectNothingSent();
  });

  it('refuses a non-admin with 403 forbidden', async () => {
    db.rows('profiles')[0].role = 'customer';
    caller.isAdmin = false;
    const res = await call({ body: { action: 'test_send', phone: PHONE } });
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('forbidden');
    expectNothingSent();
  });

  it('refuses an administrator without AAL2 (role admin, is_admin() false)', async () => {
    caller.isAdmin = false;
    const res = await call({ body: { action: 'test_send', phone: PHONE } });
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('mfa_required');
    expect(caller.rpcLog.map((r) => r.name)).toEqual(['is_admin']);
    expectNothingSent();
  });

  it('refuses a truthy non-boolean is_admin() answer', async () => {
    caller.isAdmin = 'true';
    const res = await call({ body: { action: 'test_send', phone: PHONE } });
    expect(res.status).toBe(403);
    expectNothingSent();
  });

  it('fails closed with 500 when is_admin() errors', async () => {
    caller.isAdminError = { message: 'connection reset' };
    const res = await call({ body: { action: 'test_send', phone: PHONE } });
    expect(res.status).toBe(500);
    expect(res.body.code).toBe('authorization_check_failed');
    expectNothingSent();
  });
});

describe('whatsapp-test-config actions for an AAL2 administrator', () => {
  it('status reports readiness booleans and never a secret value', async () => {
    const res = await call({ body: { action: 'status' } });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({
      status: 'ok',
      enabled: true,
      phone_number_id_set: true,
      access_token_set: true,
      app_secret_set: true,
      webhook_verify_token_set: false,
    });
    expect(res.text).not.toContain(TOKEN);
    expect(res.text).not.toContain(APP_SECRET);
    expect(res.text).not.toContain('pepper_fixture');
    expectNothingSent();
  });

  it('a malformed body is read as no action, which is status', async () => {
    const res = await call({ rawBody: '{oops' });
    expect(res.status).toBe(200);
    expect(res.body.status).toBe('ok');
    expectNothingSent();
  });

  it('test_send refuses an invalid phone without sending', async () => {
    const res = await call({ body: { action: 'test_send', phone: 'not-a-phone' } });
    expect(res.body).toEqual({ ok: false, message: 'Invalid phone number.' });
    expectNothingSent();
  });

  it('test_send reports disabled and sends nothing while WhatsApp is switched off', async () => {
    db.rows('integration_settings')[0].enabled = false;
    const res = await call({ body: { action: 'test_send', phone: PHONE } });
    expect(res.body).toMatchObject({ ok: false, status: 'disabled' });
    expectNothingSent();
  });

  it('test_send sends one code to the given number and never returns it', async () => {
    const res = await call({ body: { action: 'test_send', phone: PHONE } });
    expect(res.body).toEqual({ ok: true, message: 'Test code sent.' });
    expect(fetchLog).toHaveLength(1);
    const sent = JSON.parse(String(fetchLog[0].body));
    expect(sent.to).toBe(PHONE.slice(1));
    expect(sent.template.name).toBe('otp_fixture_en');
    expect(res.text).not.toContain(sent.template.components[0].parameters[0].text);
    expect(db.rpcLog.map((r) => r.name)).toEqual(['otp_begin_send', 'record_whatsapp_message']);
  });
});
