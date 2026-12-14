import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { currentDb, freshDb, loadHandler, type FakeDb, type Row } from './__fixtures__/handlerFakes.ts';
import { base64ToBytes, hmacSha256Base64 } from './authHook.ts';

/**
 * auth-send-sms-whatsapp, driven through its REAL handler (audit
 * F-DYN-deno-001). This is the delivery leg of real customer login, and
 * `verify_jwt = false`: the Standard Webhooks signature checked in the handler
 * is the only proof the call came from our Supabase Auth. Every send is a
 * billable Meta authentication message.
 *
 * whatsappLoginSendWiring.test.ts pins the reservation ORDER as text and
 * authHook.test.ts tests the pure verifier; this runs the gate end to end:
 *   - no hook secret configured: refused (500), nothing read or sent;
 *   - missing headers, a wrong signature, or a stale timestamp: 401;
 *   - a malformed payload: 400; a non-Saudi number: 400, never reserved;
 *   - login switched off, or the provider not fully configured: 503;
 *   - the limiter erroring: 503 (fail CLOSED), and saying no: 429;
 *   - a good call: one reservation for the normalised number, then exactly
 *     one Graph POST carrying Supabase's OTP, and `{}`;
 *   - Meta failing: 502, and the reservation is handed back.
 * Every refusal asserts no Graph request was made. fetch answers only the one
 * Graph URL; anything else throws.
 *
 * Supabase reads the hook's BODY, not its status, so a refusal is a 200 whose
 * body is `{ error: { http_code, message } }`.
 */

vi.mock('./supabaseClient.ts', () => ({
  adminClient: () => currentDb().client(),
  userClient: () => currentDb().client(),
}));

/** `v1,whsec_` + base64 of 32 fixture bytes, the shape Supabase presents. */
const HOOK_KEY_B64 = btoa('hook-secret-fixture-0000000000000');
const HOOK_SECRET = `v1,whsec_${HOOK_KEY_B64}`;
const GRAPH_URL = 'https://graph.facebook.com/v21.0/1000000000000001/messages';
const ACCESS_TOKEN = 'meta_access_token_fixture0000';
const OTP = '482913';

let db: FakeDb;
let graph: Array<{ url: string; init: RequestInit }>;
let graphAnswer: () => Response;
let fetchSpy: ReturnType<typeof vi.fn>;

function baseEnv(extra: Record<string, string> = {}) {
  return {
    SUPABASE_URL: 'https://project.example',
    SUPABASE_SECRET_KEYS: JSON.stringify({ default: 'sb_secret_fixture0000' }),
    WHATSAPP_OTP_HMAC_SECRET: 'otp_pepper_fixture_0000000000000',
    ...extra,
  };
}

function provider(overrides: { public?: Row; secret?: Row; enabled?: boolean } = {}): Row {
  return {
    provider_type: 'whatsapp',
    enabled: overrides.enabled ?? true,
    provider_name: 'meta',
    public_config: {
      whatsapp_login_enabled: true,
      phone_number_id: '1000000000000001',
      otp_template_name_en: 'login_code_fixture',
      ...overrides.public,
    },
    secret_config: { access_token: ACCESS_TOKEN, ...overrides.secret },
  };
}

beforeEach(() => {
  db = freshDb(baseEnv({ SEND_SMS_HOOK_SECRET: HOOK_SECRET }));
  db.rows('integration_settings').push(provider());
  db.rpcs.otp_reserve_send = () => [{ allowed: true, reservation_id: 'reservation-1' }];
  db.rpcs.otp_release_send = () => true;
  db.rpcs.record_whatsapp_message = () => null;
  graph = [];
  graphAnswer = () => new Response(JSON.stringify({ messages: [{ id: 'wamid.fixture' }] }), { status: 200 });
  fetchSpy = vi.fn(async (url: unknown, init: RequestInit) => {
    if (String(url) !== GRAPH_URL) throw new Error(`unexpected fetch ${String(url)}`);
    graph.push({ url: String(url), init });
    return graphAnswer();
  });
  vi.stubGlobal('fetch', fetchSpy);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const handler = () =>
  loadHandler('auth-send-sms-whatsapp', () => import('../auth-send-sms-whatsapp/index.ts'));

function payload(phone = '966500000000', otp = OTP): string {
  return JSON.stringify({ user: { id: 'u-1', phone }, sms: { otp } });
}

async function sign(raw: string, opts: { keyB64?: string; ts?: number; id?: string } = {}) {
  const id = opts.id ?? 'msg_fixture_1';
  const ts = String(opts.ts ?? Math.floor(Date.now() / 1000));
  const sig = await hmacSha256Base64(base64ToBytes(opts.keyB64 ?? HOOK_KEY_B64), `${id}.${ts}.${raw}`);
  return { 'webhook-id': id, 'webhook-timestamp': ts, 'webhook-signature': `v1,${sig}` };
}

async function call(raw: string, headers: Record<string, string>, method = 'POST'): Promise<Response> {
  return (await handler())(
    new Request('https://project.example/functions/v1/auth-send-sms-whatsapp', {
      method,
      headers: { 'content-type': 'application/json', ...headers },
      body: method === 'GET' ? undefined : raw,
    }),
  );
}

async function signedCall(raw = payload()): Promise<Response> {
  return call(raw, await sign(raw));
}

/** The hook's answer: `{}` on success, `{ error: { http_code } }` otherwise. */
async function httpCode(res: Response): Promise<number | 'ok'> {
  expect(res.status).toBe(200);
  const body = (await res.json()) as { error?: { http_code: number } };
  return body.error ? body.error.http_code : 'ok';
}

const reserved = () => db.rpcLog.filter((c) => c.name === 'otp_reserve_send');
const released = () => db.rpcLog.filter((c) => c.name === 'otp_release_send');

function expectNothingSent() {
  expect(fetchSpy).not.toHaveBeenCalled();
  expect(db.rpcLog.filter((c) => c.name === 'record_whatsapp_message')).toEqual([]);
}

describe('auth-send-sms-whatsapp signature gate', () => {
  it('refuses GET', async () => {
    expect(await httpCode(await call('', {}, 'GET'))).toBe(405);
    expectNothingSent();
  });

  it('refuses (500) and sends nothing when no hook secret is configured anywhere', async () => {
    db = freshDb(baseEnv());
    db.rows('integration_settings').push(provider());
    const raw = payload();
    expect(await httpCode(await call(raw, await sign(raw)))).toBe(500);
    expect(reserved()).toEqual([]);
    expectNothingSent();
  });

  it('refuses a call with no Standard Webhooks headers with 401', async () => {
    expect(await httpCode(await call(payload(), {}))).toBe(401);
    expect(reserved()).toEqual([]);
    expectNothingSent();
  });

  it('refuses a call signed with another key with 401', async () => {
    const raw = payload();
    const headers = await sign(raw, { keyB64: btoa('some-other-hook-key-000000000000') });
    expect(await httpCode(await call(raw, headers))).toBe(401);
    expect(reserved()).toEqual([]);
    expectNothingSent();
  });

  it('refuses a signature over a different body with 401 (no swapping the phone)', async () => {
    const headers = await sign(payload('966500000000'));
    expect(await httpCode(await call(payload('966500000001'), headers))).toBe(401);
    expectNothingSent();
  });

  it('refuses a correctly signed call whose timestamp is outside the 5-minute window', async () => {
    const raw = payload();
    const headers = await sign(raw, { ts: Math.floor(Date.now() / 1000) - 600 });
    expect(await httpCode(await call(raw, headers))).toBe(401);
    expectNothingSent();
  });

  it('accepts the secret from secret_config when the env var is unset', async () => {
    db = freshDb(baseEnv());
    db.rows('integration_settings').push(provider({ secret: { send_sms_hook_secret: HOOK_SECRET } }));
    db.rpcs.otp_reserve_send = () => [{ allowed: true, reservation_id: 'reservation-1' }];
    db.rpcs.record_whatsapp_message = () => null;
    expect(await httpCode(await signedCall())).toBe('ok');
    expect(graph).toHaveLength(1);
  });
});

describe('auth-send-sms-whatsapp after a valid signature', () => {
  it('refuses a payload without phone and otp with 400', async () => {
    const raw = JSON.stringify({ user: {}, sms: {} });
    expect(await httpCode(await call(raw, await sign(raw)))).toBe(400);
    expect(reserved()).toEqual([]);
    expectNothingSent();
  });

  it('refuses a non-Saudi number with 400 and never reserves for it', async () => {
    expect(await httpCode(await signedCall(payload('14155550100')))).toBe(400);
    expect(reserved()).toEqual([]);
    expectNothingSent();
  });

  it('refuses with 503 while WhatsApp login is switched off', async () => {
    db.rows('integration_settings')[0] = provider({ public: { whatsapp_login_enabled: false } });
    expect(await httpCode(await signedCall())).toBe(503);
    expect(reserved()).toEqual([]);
    expectNothingSent();
  });

  it('refuses with 503 while the provider row is disabled', async () => {
    db.rows('integration_settings')[0] = provider({ enabled: false });
    expect(await httpCode(await signedCall())).toBe(503);
    expect(reserved()).toEqual([]);
    expectNothingSent();
  });

  it('refuses with 503 while the template is not configured', async () => {
    db.rows('integration_settings')[0] = provider({ public: { otp_template_name_en: '' } });
    expect(await httpCode(await signedCall())).toBe(503);
    expectNothingSent();
  });

  it('fails CLOSED (503) when the limiter RPC errors, and sends nothing', async () => {
    db.rpcErrors.otp_reserve_send = { message: 'function does not exist', code: '42883' };
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    expect(await httpCode(await signedCall())).toBe(503);
    err.mockRestore();
    expectNothingSent();
  });

  it('refuses with 429 when the budget says no, and sends nothing', async () => {
    db.rpcs.otp_reserve_send = () => [{ allowed: false, reason: 'cooldown' }];
    const res = await signedCall();
    const body = (await res.clone().json()) as { error: { message: string } };
    expect(await httpCode(res)).toBe(429);
    // The reason is not echoed: it would tell an enumerator about the number.
    expect(body.error.message).not.toContain('cooldown');
    expectNothingSent();
  });

  it("reserves for the normalised number, then sends Supabase's OTP once", async () => {
    expect(await httpCode(await signedCall())).toBe('ok');
    expect(reserved()).toHaveLength(1);
    expect(reserved()[0].args).toMatchObject({ p_phone: '+966500000000', p_purpose: 'auth_login' });
    const order = db.rpcLog.map((c) => c.name);
    expect(order).toEqual(['otp_reserve_send', 'record_whatsapp_message']);

    expect(graph).toHaveLength(1);
    const { init } = graph[0];
    expect(init.method).toBe('POST');
    expect((init.headers as Record<string, string>).Authorization).toBe(`Bearer ${ACCESS_TOKEN}`);
    const sent = JSON.parse(String(init.body));
    expect(sent).toMatchObject({
      messaging_product: 'whatsapp',
      to: '966500000000',
      type: 'template',
      template: { name: 'login_code_fixture', language: { code: 'en_US' } },
    });
    expect(sent.template.components[0].parameters[0].text).toBe(OTP);
    expect(released()).toEqual([]);

    // The log row never carries the OTP or the token.
    const logged = JSON.stringify(db.rpcLog.find((c) => c.name === 'record_whatsapp_message'));
    expect(logged).not.toContain(OTP);
    expect(logged).not.toContain(ACCESS_TOKEN);
  });

  it('answers 502 and hands the reservation back when Meta refuses the send', async () => {
    graphAnswer = () =>
      new Response(JSON.stringify({ error: { code: 131000, message: 'x' } }), { status: 500 });
    expect(await httpCode(await signedCall())).toBe(502);
    expect(graph).toHaveLength(1);
    expect(released()).toHaveLength(1);
    expect(released()[0].args).toEqual({ p_reservation_id: 'reservation-1' });
  });
});
