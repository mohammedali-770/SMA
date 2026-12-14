import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { currentDb, freshDb, loadHandler, type FakeDb } from './__fixtures__/handlerFakes.ts';
import { hashOtp } from './whatsapp.ts';

/**
 * whatsapp-verify-otp, driven through its REAL handler (audit F-DYN-deno-001,
 * which found no test referencing this function at all).
 *
 * It has `verify_jwt = true`, but the gateway proves only that SOME session is
 * present. What the handler adds, and what is tested here:
 *   - no Authorization header, or a session `auth.getUser()` rejects, is 401;
 *   - the phone being verified must be the caller's own `auth.users.phone`,
 *     otherwise no challenge is even read (no cross-account verification);
 *   - a malformed body, a wrong purpose or a non-6-digit code is the generic
 *     refusal and reads nothing;
 *   - an expired or exhausted challenge refuses without consuming it;
 *   - a wrong code increments the attempt counter and marks nothing verified;
 *   - only the right code consumes the challenge and calls
 *     `mark_phone_verified` for the CALLER's id.
 *
 * Every RPC answer is the test's (handlerFakes.ts models no SQL). Nothing goes
 * out: fetch is a stub that throws.
 */

const authHeaders: Array<string | null> = [];

vi.mock('./supabaseClient.ts', () => ({
  adminClient: () => currentDb().client(),
  userClient: (authHeader: string | null) => {
    authHeaders.push(authHeader);
    return currentDb().client();
  },
}));

const PEPPER = 'otp_pepper_fixture_0000000000000';
const PHONE = '+966500000000';
const OTHER_PHONE = '+966500000001';
const USER_ID = 'user-fixture-1';
const CODE = '123456';
const SALT = 'salt-fixture';
const GENERIC = { verified: false, message: 'Invalid or expired verification code.' };

let db: FakeDb;
let fetchSpy: ReturnType<typeof vi.fn>;
let challenge: Record<string, unknown> | null;

beforeEach(async () => {
  authHeaders.length = 0;
  db = freshDb({
    SUPABASE_URL: 'https://project.example',
    SUPABASE_SECRET_KEYS: JSON.stringify({ default: 'sb_secret_fixture0000' }),
    SUPABASE_PUBLISHABLE_KEYS: JSON.stringify({ default: 'sb_publishable_fixture0000' }),
    WHATSAPP_OTP_HMAC_SECRET: PEPPER,
  });
  db.rows('integration_settings').push({
    provider_type: 'whatsapp',
    enabled: true,
    provider_name: 'meta',
    public_config: {},
    secret_config: {},
  });
  db.authUser = { id: USER_ID, phone: '966500000000' };
  challenge = {
    id: 'challenge-1',
    expires_at: new Date(Date.now() + 5 * 60_000).toISOString(),
    attempt_count: 0,
    max_attempts: 5,
    otp_salt: SALT,
    otp_hash: await hashOtp(PEPPER, PHONE, 'phone_verification', CODE, SALT),
  };
  db.rpcs.otp_get_active_challenge = () => (challenge ? [challenge] : []);
  db.rpcs.otp_increment_attempt = () => null;
  db.rpcs.otp_consume = () => null;
  db.rpcs.mark_phone_verified = () => null;
  fetchSpy = vi.fn(async (url: unknown) => {
    throw new Error(`unexpected fetch ${String(url)}`);
  });
  vi.stubGlobal('fetch', fetchSpy);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const handler = () => loadHandler('whatsapp-verify-otp', () => import('../whatsapp-verify-otp/index.ts'));

async function call(body: unknown, opts: { auth?: string | null; method?: string } = {}): Promise<Response> {
  const headers: Record<string, string> = { 'content-type': 'application/json' };
  const auth = opts.auth === undefined ? 'Bearer user.jwt.fixture' : opts.auth;
  if (auth !== null) headers.Authorization = auth;
  return (await handler())(
    new Request('https://project.example/functions/v1/whatsapp-verify-otp', {
      method: opts.method ?? 'POST',
      headers,
      body: typeof body === 'string' ? body : JSON.stringify(body),
    }),
  );
}

const rpcNames = () => db.rpcLog.map((c) => c.name);

describe('whatsapp-verify-otp gate', () => {
  it('answers a CORS preflight and refuses GET with 405', async () => {
    const h = await handler();
    expect((await h(new Request('https://p.example/x', { method: 'OPTIONS' }))).status).toBe(200);
    expect((await h(new Request('https://p.example/x', { method: 'GET' }))).status).toBe(405);
    expect(db.rpcLog).toEqual([]);
  });

  it('refuses a request with no Authorization header with 401, before any client is built', async () => {
    const res = await call({ phone: PHONE, code: CODE }, { auth: null });
    expect(res.status).toBe(401);
    expect(authHeaders).toEqual([]);
    expect(db.rpcLog).toEqual([]);
  });

  it('refuses a session that auth.getUser() rejects with 401', async () => {
    db.authUser = null;
    const res = await call({ phone: PHONE, code: CODE });
    expect(res.status).toBe(401);
    expect(authHeaders).toEqual(['Bearer user.jwt.fixture']);
    expect(db.rpcLog).toEqual([]);
  });

  it("refuses to verify a phone that is not the caller's own, reading no challenge", async () => {
    const res = await call({ phone: OTHER_PHONE, code: CODE });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(GENERIC);
    expect(db.rpcLog).toEqual([]);
  });

  it('refuses when the caller has no phone on their account', async () => {
    db.authUser = { id: USER_ID, phone: null };
    expect(await (await call({ phone: PHONE, code: CODE })).json()).toEqual(GENERIC);
    expect(db.rpcLog).toEqual([]);
  });

  it.each([
    ['malformed JSON', 'not json'],
    ['a five-digit code', { phone: PHONE, code: '12345' }],
    ['a non-numeric code', { phone: PHONE, code: '12a456' }],
    ['another purpose', { phone: PHONE, code: CODE, purpose: 'auth_login' }],
    ['a non-Saudi number', { phone: '+14155550100', code: CODE }],
  ])('answers the generic refusal for %s and reads nothing', async (_label, body) => {
    const res = await call(body);
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual(GENERIC);
    expect(db.rpcLog).toEqual([]);
  });
});

describe('whatsapp-verify-otp challenge handling', () => {
  it('verifies the right code: consumes the challenge and marks the CALLER verified', async () => {
    const res = await call({ phone: '0500000000', code: CODE });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({
      verified: true,
      session: true,
      message: 'Phone verified successfully',
    });
    expect(rpcNames()).toEqual(['otp_get_active_challenge', 'otp_consume', 'mark_phone_verified']);
    expect(db.rpcLog[0].args).toEqual({
      p_phone: PHONE,
      p_purpose: 'phone_verification',
      p_channel: 'whatsapp',
    });
    expect(db.rpcLog[1].args).toEqual({ p_id: 'challenge-1' });
    expect(db.rpcLog[2].args).toEqual({ p_user_id: USER_ID, p_phone: PHONE });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('counts a wrong code as an attempt and verifies nothing', async () => {
    const res = await call({ phone: PHONE, code: '654321' });
    expect(await res.json()).toEqual(GENERIC);
    expect(rpcNames()).toEqual(['otp_get_active_challenge', 'otp_increment_attempt']);
  });

  it('refuses an expired challenge without consuming it', async () => {
    challenge!.expires_at = new Date(Date.now() - 1000).toISOString();
    expect(await (await call({ phone: PHONE, code: CODE })).json()).toEqual(GENERIC);
    expect(rpcNames()).toEqual(['otp_get_active_challenge']);
  });

  it('refuses the right code once the attempts are exhausted', async () => {
    challenge!.attempt_count = 5;
    expect(await (await call({ phone: PHONE, code: CODE })).json()).toEqual(GENERIC);
    expect(rpcNames()).toEqual(['otp_get_active_challenge']);
  });

  it('refuses when there is no active challenge', async () => {
    challenge = null;
    expect(await (await call({ phone: PHONE, code: CODE })).json()).toEqual(GENERIC);
    expect(rpcNames()).toEqual(['otp_get_active_challenge']);
  });

  it('refuses when no pepper can be resolved (no env, no provider row)', async () => {
    db = freshDb({
      SUPABASE_URL: 'https://project.example',
      SUPABASE_SECRET_KEYS: JSON.stringify({ default: 'sb_secret_fixture0000' }),
    });
    db.authUser = { id: USER_ID, phone: PHONE };
    expect(await (await call({ phone: PHONE, code: CODE })).json()).toEqual(GENERIC);
    expect(db.rpcLog).toEqual([]);
  });

  it('fails closed (generic refusal) when the challenge read throws', async () => {
    db.rpcs.otp_get_active_challenge = () => {
      throw new Error('boom');
    };
    expect(await (await call({ phone: PHONE, code: CODE })).json()).toEqual(GENERIC);
    expect(rpcNames()).toEqual(['otp_get_active_challenge']);
  });
});
