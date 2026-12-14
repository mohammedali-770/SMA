import { beforeEach, describe, expect, it, vi } from 'vitest';

import { caller, fetchLog, jsonResponse, resetCaller, send, stubFetch } from './__fixtures__/callerFakes.ts';
import { freshDb, loadHandler, type FakeDb } from './__fixtures__/handlerFakes.ts';

/**
 * whatsapp-send-otp, driven through the REAL handler (audit F-DYN-deno-001).
 *
 * The endpoint is the signed-in customer's phone-ownership check. What is
 * pinned here is what the HANDLER decides before anything reaches Meta: a
 * signed-in user is required (the anon key is a valid JWT too), only the
 * `phone_verification` purpose is accepted, and the requested number must be
 * the AUTH user's own phone. Every refusal answers the same generic sentence,
 * so the endpoint is not an oracle, and sends nothing.
 */

vi.mock('./supabaseClient.ts', async () =>
  (await import('./__fixtures__/callerFakes.ts')).supabaseClientMock(),
);

const PHONE = '+966500000000';
const OTHER_PHONE = '+966500000001';
const GENERIC = 'If this phone number is valid, a verification code will be sent.';
const GRAPH = 'https://graph.facebook.com/v21.0/phone-number-fixture/messages';

let db: FakeDb;

beforeEach(() => {
  db = freshDb({ SUPABASE_URL: 'https://project.example' });
  resetCaller({ user: { id: 'customer-1', phone: PHONE } });
  db.rows('integration_settings').push({
    provider_type: 'whatsapp',
    enabled: true,
    provider_name: 'meta_cloud',
    public_config: {
      phone_number_id: 'phone-number-fixture',
      otp_template_name_en: 'otp_fixture_en',
      otp_template_name_ar: 'otp_fixture_ar',
    },
    secret_config: { access_token: 'meta_token_fixture0000', otp_hmac_secret: 'pepper_fixture_0000000000' },
  });
  db.rpcs.otp_begin_send = () => [{ allowed: true }];
  db.rpcs.record_whatsapp_message = () => null;
  stubFetch((c) => (c.url === GRAPH ? jsonResponse({ messages: [{ id: 'wamid.fixture' }] }) : undefined));
});

const handler = () => loadHandler('whatsapp-send-otp', () => import('../whatsapp-send-otp/index.ts'));

async function call(opts: Parameters<typeof send>[2] = {}) {
  return send(await handler(), 'whatsapp-send-otp', { auth: 'Bearer customer-jwt', ...opts });
}

/** Nothing reached Meta and no challenge was opened. */
function expectNothingSent() {
  expect(fetchLog).toHaveLength(0);
  expect(db.rpcLog.map((r) => r.name)).not.toContain('otp_begin_send');
}

describe('whatsapp-send-otp refuses before any provider work', () => {
  it('answers a preflight and refuses any method but POST', async () => {
    expect((await call({ method: 'OPTIONS' })).status).toBe(200);
    const res = await call({ method: 'GET' });
    expect(res.status).toBe(405);
    expectNothingSent();
  });

  it('refuses a request with no Authorization header, without resolving a user', async () => {
    const res = await call({ auth: undefined, body: { phone: PHONE } });
    expect(res.status).toBe(401);
    expect(caller.headers).toHaveLength(0);
    expectNothingSent();
  });

  it('refuses a bearer that resolves to no user (the bundled anon key)', async () => {
    caller.user = null;
    const res = await call({ body: { phone: PHONE } });
    expect(res.status).toBe(401);
    expect(res.body).toEqual({ error: 'Unauthorized' });
    expectNothingSent();
  });

  it('answers a malformed body with the generic sentence and sends nothing', async () => {
    const res = await call({ rawBody: '{not json' });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok', message: GENERIC });
    expectNothingSent();
  });

  it('refuses the login and signup purposes, which belong to the Auth hook', async () => {
    for (const purpose of ['login', 'signup']) {
      const res = await call({ body: { phone: PHONE, purpose } });
      expect(res.body).toEqual({ status: 'ok', message: GENERIC });
    }
    expectNothingSent();
  });

  it('sends nothing to a number that is not the signed-in user’s own, and says so generically', async () => {
    const res = await call({ body: { phone: OTHER_PHONE } });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok', message: GENERIC });
    expectNothingSent();
  });

  it('binds to the AUTH phone: a user with no auth phone gets nothing sent', async () => {
    caller.user = { id: 'customer-1', phone: null };
    const res = await call({ body: { phone: PHONE } });
    expect(res.body).toEqual({ status: 'ok', message: GENERIC });
    expectNothingSent();
  });

  it('reports the global disabled state and sends nothing when WhatsApp is switched off', async () => {
    db.rows('integration_settings')[0].enabled = false;
    const res = await call({ body: { phone: PHONE } });
    expect(res.body).toEqual({
      status: 'disabled',
      message: 'WhatsApp verification is not available right now.',
    });
    expectNothingSent();
  });

  it('sends nothing when the rate limit refuses the challenge', async () => {
    db.rpcs.otp_begin_send = () => [{ allowed: false }];
    const res = await call({ body: { phone: PHONE } });
    expect(res.body).toEqual({ status: 'ok', message: GENERIC });
    expect(fetchLog).toHaveLength(0);
  });
});

describe('whatsapp-send-otp sends to the owner’s own number', () => {
  it('opens one challenge and makes one Meta send, to that number, and never returns the code', async () => {
    const res = await call({
      body: { phone: '0500000000', language: 'ar' },
      headers: { 'x-forwarded-for': '203.0.113.7, 10.0.0.1' },
    });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({ status: 'ok', message: GENERIC });

    const begin = db.rpcLog.find((r) => r.name === 'otp_begin_send');
    expect(begin?.args).toMatchObject({
      p_phone: PHONE,
      p_purpose: 'phone_verification',
      p_channel: 'whatsapp',
    });
    // The IP is stored hashed, never raw.
    expect(String(begin?.args.p_ip_hash)).toMatch(/^[0-9a-f]{64}$/);
    expect(JSON.stringify(begin?.args)).not.toContain('203.0.113.7');

    expect(fetchLog).toHaveLength(1);
    expect(fetchLog[0].headers.authorization).toBe('Bearer meta_token_fixture0000');
    const sent = JSON.parse(String(fetchLog[0].body));
    expect(sent.to).toBe(PHONE.slice(1)); // Meta takes the number without '+'
    expect(sent.template.name).toBe('otp_fixture_ar');
    const code = sent.template.components[0].parameters[0].text as string;
    expect(code).toMatch(/^\d{6}$/);
    expect(res.text).not.toContain(code);
    expect(db.rpcLog.map((r) => r.name)).toEqual(['otp_begin_send', 'record_whatsapp_message']);
  });
});
