import { beforeEach, describe, expect, it, vi } from 'vitest';

import { caller, fetchLog, jsonResponse, resetCaller, send, stubFetch } from './__fixtures__/callerFakes.ts';
import { freshDb, loadHandler, type FakeDb } from './__fixtures__/handlerFakes.ts';
import { hashOtp } from './whatsapp.ts';

/**
 * account-delete-request, driven through the REAL handler (audit
 * F-DYN-deno-001).
 *
 * A signed-in customer asks to delete their own account. What is pinned here
 * is what the handler decides: the user id comes from the verified JWT, never
 * the body; staff accounts are refused (F-X05-001), and a failed role read
 * refuses rather than passes; a code goes only to the AUTH phone; the password
 * re-check passes only for the SAME user; and nothing is enqueued, signed out
 * or kicked until re-verification succeeds.
 */

vi.mock('./supabaseClient.ts', async () =>
  (await import('./__fixtures__/callerFakes.ts')).supabaseClientMock(),
);

const PHONE = '+966500000000';
const PEPPER = 'pepper_fixture_0000000000';
const USER = { id: 'customer-1', phone: PHONE, email: 'customer@example.com' };
const GRAPH = 'https://graph.facebook.com/v21.0/phone-number-fixture/messages';
const KICK = 'https://project.example/functions/v1/account-delete-process';

let db: FakeDb;

beforeEach(() => {
  db = freshDb({
    SUPABASE_URL: 'https://project.example',
    SUPABASE_SECRET_KEYS: JSON.stringify({ default: 'sb_secret_fixture0000' }),
  });
  resetCaller({ user: { ...USER } });
  db.rows('profiles').push({ id: USER.id, role: 'customer' });
  db.rows('integration_settings').push({
    provider_type: 'whatsapp',
    enabled: true,
    provider_name: 'meta_cloud',
    public_config: { phone_number_id: 'phone-number-fixture', otp_template_name_en: 'otp_fixture_en' },
    secret_config: { access_token: 'meta_token_fixture0000', otp_hmac_secret: PEPPER },
  });
  db.rpcs.otp_begin_send = () => [{ allowed: true }];
  db.rpcs.record_whatsapp_message = () => null;
  db.rpcs.create_account_deletion_request = (_db, args) => [
    { id: 'request-1', status: 'queued', user_id: args.p_user_id },
  ];
  caller.authAdminAnswers.signOut = () => ({ error: null });
  stubFetch((c) => {
    if (c.url === GRAPH) return jsonResponse({ messages: [{ id: 'wamid.fixture' }] });
    if (c.url === KICK) return jsonResponse({ ok: true });
    return undefined;
  });
});

const handler = () =>
  loadHandler('account-delete-request', () => import('../account-delete-request/index.ts'));

async function call(opts: Parameters<typeof send>[2] = {}) {
  return send(await handler(), 'account-delete-request', { auth: 'Bearer customer-jwt', ...opts });
}

const names = () => db.rpcLog.map((r) => r.name);

/** Nothing sent, nothing enqueued, nobody signed out. */
function expectNoEffect() {
  expect(fetchLog).toHaveLength(0);
  expect(names()).not.toContain('create_account_deletion_request');
  expect(names()).not.toContain('otp_begin_send');
  expect(caller.authAdmin).toHaveLength(0);
}

/** Store an active deletion challenge for PHONE whose code is `code`. */
async function seedChallenge(code: string, over: Record<string, unknown> = {}) {
  const salt = 'salt-fixture';
  const row = {
    id: 'challenge-1',
    otp_hash: await hashOtp(PEPPER, PHONE, 'account_deletion', code, salt),
    otp_salt: salt,
    expires_at: new Date(Date.now() + 5 * 60_000).toISOString(),
    attempt_count: 0,
    max_attempts: 5,
    ...over,
  };
  db.rpcs.otp_get_active_challenge = (_db, args) =>
    args.p_phone === PHONE && args.p_purpose === 'account_deletion' ? [row] : [];
  db.rpcs.otp_increment_attempt = () => null;
  db.rpcs.otp_consume = () => null;
}

describe('account-delete-request gates', () => {
  it('refuses any method but POST', async () => {
    expect((await call({ method: 'GET' })).status).toBe(405);
    expectNoEffect();
  });

  it('refuses a request with no Authorization header', async () => {
    expect((await call({ auth: undefined, body: { action: 'send_otp' } })).status).toBe(401);
    expectNoEffect();
  });

  it('refuses a token that resolves to no user', async () => {
    caller.user = null;
    expect((await call({ body: { action: 'submit', method: 'reauth', password: 'pw' } })).status).toBe(401);
    expectNoEffect();
  });

  it('answers a malformed body with 400', async () => {
    const res = await call({ rawBody: 'not json' });
    expect(res.status).toBe(400);
    expectNoEffect();
  });

  it('refuses a staff account with 403, whatever it asks for (F-X05-001)', async () => {
    for (const role of ['admin', 'accountant', 'branch_staff', 'call_center']) {
      db.rows('profiles')[0].role = role;
      caller.signIn = () => ({ user: { id: USER.id }, error: null });
      const res = await call({ body: { action: 'submit', method: 'reauth', password: 'right' } });
      expect(res.status).toBe(403);
      expect(res.body.code).toBe('staff_account');
    }
    expectNoEffect();
  });

  it('refuses when the role cannot be read, rather than treating it as a customer', async () => {
    db.rows('profiles').length = 0;
    // A missing profile row is a customer; a FAILED read is not. Model the
    // failure by making the profiles read return an error.
    const original = db.client;
    db.client = () => {
      const c = original.call(db);
      return {
        ...c,
        from: (table: string) => {
          const q = c.from(table) as unknown as Record<string, unknown>;
          if (table === 'profiles')
            q.maybeSingle = async () => ({ data: null, error: { message: 'timeout' } });
          return q as never;
        },
      };
    };
    const res = await call({ body: { action: 'send_otp' } });
    expect(res.status).toBe(500);
    expect(res.body.code).toBe('role_check_failed');
    expectNoEffect();
  });

  it('answers an unknown action with 400', async () => {
    expect((await call({ body: { action: 'delete_now' } })).status).toBe(400);
    expectNoEffect();
  });
});

describe('account-delete-request send_otp', () => {
  it('sends the code to the AUTH phone, never to a number in the body', async () => {
    const res = await call({ body: { action: 'send_otp', phone: '+966500000001' } });
    expect(res.body).toEqual({ status: 'sent', reauthAvailable: true });
    expect(db.rpcLog.find((r) => r.name === 'otp_begin_send')?.args).toMatchObject({
      p_phone: PHONE,
      p_purpose: 'account_deletion',
    });
    expect(fetchLog).toHaveLength(1);
    expect(JSON.parse(String(fetchLog[0].body)).to).toBe(PHONE.slice(1));
    expect(names()).not.toContain('create_account_deletion_request');
  });

  it('a user with no auth phone is told so and nothing is sent', async () => {
    caller.user = { id: USER.id, phone: null, email: null };
    const res = await call({ body: { action: 'send_otp' } });
    expect(res.body).toEqual({ status: 'no_phone', reauthAvailable: false });
    expectNoEffect();
  });
});

describe('account-delete-request submit', () => {
  it('refuses a submit with no verification method', async () => {
    const res = await call({ body: { action: 'submit' } });
    expect(res.status).toBe(400);
    expect(res.body.code).toBe('verification_required');
    expectNoEffect();
  });

  it('a wrong code counts an attempt and enqueues nothing', async () => {
    await seedChallenge('123456');
    const res = await call({ body: { action: 'submit', method: 'otp', code: '654321' } });
    expect(res.body).toMatchObject({ verified: false, code: 'verification_failed' });
    expect(names()).toContain('otp_increment_attempt');
    expect(names()).not.toContain('otp_consume');
    expectNoEffect();
  });

  it('an expired challenge does not verify, even with the right code', async () => {
    await seedChallenge('123456', { expires_at: new Date(Date.now() - 1000).toISOString() });
    const res = await call({ body: { action: 'submit', method: 'otp', code: '123456' } });
    expect(res.body.verified).toBe(false);
    expectNoEffect();
  });

  it('a password valid for ANOTHER account does not verify this one', async () => {
    caller.signIn = () => ({ user: { id: 'someone-else' }, error: null });
    const res = await call({ body: { action: 'submit', method: 'reauth', password: 'their-password' } });
    expect(res.body).toMatchObject({ verified: false, code: 'verification_failed' });
    expectNoEffect();
  });

  it('a wrong password does not verify', async () => {
    const res = await call({ body: { action: 'submit', method: 'reauth', password: 'wrong' } });
    expect(res.body.verified).toBe(false);
    expectNoEffect();
  });

  it('the right code enqueues one request for the JWT user, never a body-supplied id', async () => {
    await seedChallenge('123456');
    const res = await call({
      body: { action: 'submit', method: 'otp', code: '123456', userId: 'victim-1', user_id: 'victim-1' },
    });
    expect(res.body).toEqual({ status: 'queued', requestId: 'request-1', verified: true });
    expect(names()).toContain('otp_consume');
    expect(db.rpcLog.find((r) => r.name === 'create_account_deletion_request')?.args).toEqual({
      p_user_id: USER.id,
      p_method: 'otp',
    });
    // Every other session is revoked, with the caller's own token.
    expect(caller.authAdmin).toEqual([{ op: 'signOut', args: ['customer-jwt', 'global'] }]);
    // The processor is kicked with the service key, not the user's token.
    expect(fetchLog.map((c) => c.url)).toEqual([KICK]);
    expect(fetchLog[0].headers.apikey).toBe('sb_secret_fixture0000');
    expect(fetchLog[0].headers.authorization).toBeUndefined();
  });

  it('the same user’s password enqueues a reauth request', async () => {
    caller.signIn = (email) => ({ user: email === USER.email ? { id: USER.id } : null, error: null });
    const res = await call({ body: { action: 'submit', method: 'reauth', password: 'right' } });
    expect(res.body.verified).toBe(true);
    expect(db.rpcLog.find((r) => r.name === 'create_account_deletion_request')?.args).toEqual({
      p_user_id: USER.id,
      p_method: 'reauth',
    });
  });

  it('an active request is returned as is, without re-verification or a second enqueue', async () => {
    db.rows('account_deletion_requests').push({
      id: 'request-0',
      user_id: USER.id,
      status: 'waiting_for_active_order',
      requested_at: '2026-12-01T00:00:00Z',
    });
    const res = await call({ body: { action: 'submit', method: 'otp', code: '000000' } });
    expect(res.body).toEqual({ status: 'waiting_for_active_order', requestId: 'request-0', existing: true });
    expectNoEffect();
  });
});
