import { afterEach, beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { currentDb, freshDb, loadHandler, type FakeDb, type Row } from './__fixtures__/handlerFakes.ts';
import { bytesToBase64Url, generateVapidKeys, type VapidKeyPair } from './webPush.ts';

/**
 * admin-push-dispatch, driven through its REAL handler (audit
 * F-DYN-deno-001). `verify_jwt = false`, so the caller check here is the only
 * gate in front of web push to staff phones.
 *
 * adminPushWiring.test.ts pins the source and adminPush/webPush.test.ts the
 * pure parts; this runs the handler:
 *   - scheduler signature headers: any one present is a scheduler call; the
 *     verifier must answer exactly `true`; an erroring verifier is a denial
 *     (401), and a partial set never falls through to the secret-key gate;
 *   - no credentials, a rejected session, a customer, and an admin without
 *     AAL2 are refused;
 *   - an admin may not drain the queue (403) and reaches ONLY their own
 *     devices; the service role reaches every subscription;
 *   - malformed JSON and an unknown mode are 400;
 *   - no VAPID key, a mismatched pair, or a key that differs from
 *     `app_settings` sends nothing;
 *   - a refused endpoint (not a push service) is never fetched;
 *   - a 410 prunes the subscription; a 2xx resets its failure count.
 *
 * Every push service request goes to the stubbed fetch, which answers only
 * the fixture endpoints and throws on anything else. Nothing real is sent.
 */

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
  'x-admin-push-nonce': 'nonce-fixture',
  'x-admin-push-timestamp': '1765700000',
  'x-admin-push-signature': 'signature-fixture',
};
const ENDPOINT_ADMIN = 'https://fcm.googleapis.com/fcm/send/fixture-admin-1';
const ENDPOINT_OTHER = 'https://fcm.googleapis.com/fcm/send/fixture-admin-2';
const ENDPOINT_BAD = 'https://internal.example.net/push/fixture';

let vapid: VapidKeyPair;
let otherVapid: VapidKeyPair;
let subscriberKey: string;
const subscriberAuth = bytesToBase64Url(new Uint8Array(16).fill(7));

let db: FakeDb;
let pushes: Array<{ url: string; init: RequestInit }>;
let pushStatus: number;
let fetchSpy: ReturnType<typeof vi.fn>;

beforeAll(async () => {
  vapid = await generateVapidKeys();
  otherVapid = await generateVapidKeys();
  subscriberKey = (await generateVapidKeys()).publicKey;
});

function subscription(id: string, adminId: string, endpoint: string, failures = 0): Row {
  return {
    id,
    admin_id: adminId,
    endpoint,
    p256dh: subscriberKey,
    auth: subscriberAuth,
    lang: 'ar',
    failure_count: failures,
  };
}

function env(keys: Partial<VapidKeyPair> | null = vapid) {
  const e: Record<string, string> = {
    SUPABASE_URL: 'https://project.example',
    SUPABASE_SECRET_KEYS: JSON.stringify({ default: SECRET_KEY }),
  };
  if (keys?.publicKey) e.ADMIN_PUSH_VAPID_PUBLIC_KEY = keys.publicKey;
  if (keys?.privateKey) e.ADMIN_PUSH_VAPID_PRIVATE_KEY = keys.privateKey;
  return e;
}

function seed(d: FakeDb) {
  d.rows('app_settings').push({ id: true, admin_push_vapid_public_key: vapid.publicKey });
  d.rows('profiles').push({ id: 'admin-1', role: 'admin' }, { id: 'cust-1', role: 'customer' });
  d.rows('admin_push_subscriptions').push(
    subscription('sub-1', 'admin-1', ENDPOINT_ADMIN, 3),
    subscription('sub-2', 'admin-2', ENDPOINT_OTHER),
  );
  d.rpcs.verify_admin_push_dispatch_signature = (_db, args) =>
    args.p_nonce === SIG['x-admin-push-nonce'] &&
    args.p_timestamp === SIG['x-admin-push-timestamp'] &&
    args.p_signature === SIG['x-admin-push-signature'];
  d.rpcs.claim_admin_push_notifications = () => [
    {
      id: 41,
      title_ar: 'إغلاق',
      body_ar: 'فرع',
      title_en: 'Closed',
      body_en: 'Branch',
      url: '/admin',
      tag: 't',
    },
  ];
  d.rpcs.finalize_admin_push_notification = () => true;
}

beforeEach(() => {
  caller = { user: null, isAdmin: false };
  db = freshDb(env());
  seed(db);
  pushes = [];
  pushStatus = 201;
  fetchSpy = vi.fn(async (url: unknown, init: RequestInit) => {
    const u = String(url);
    if (u !== ENDPOINT_ADMIN && u !== ENDPOINT_OTHER) throw new Error(`unexpected fetch ${u}`);
    pushes.push({ url: u, init });
    return new Response(null, { status: pushStatus });
  });
  vi.stubGlobal('fetch', fetchSpy);
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

afterEach(() => {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

const handler = () => loadHandler('admin-push-dispatch', () => import('../admin-push-dispatch/index.ts'));

const DIRECT = { title: 'اختبار', body: 'تنبيه تجريبي' };

async function call(
  headers: Record<string, string>,
  body: unknown = DIRECT,
  method = 'POST',
): Promise<Response> {
  return (await handler())(
    new Request('https://project.example/functions/v1/admin-push-dispatch', {
      method,
      headers: { 'content-type': 'application/json', ...headers },
      body: method === 'POST' ? (typeof body === 'string' ? body : JSON.stringify(body)) : undefined,
    }),
  );
}

const asAdmin = (body: unknown = DIRECT) => {
  caller = { user: { id: 'admin-1' }, isAdmin: true };
  return call({ Authorization: 'Bearer user.jwt.fixture' }, body);
};

function expectNothingSent() {
  expect(fetchSpy).not.toHaveBeenCalled();
  expect(db.writes).toEqual([]);
  expect(db.deletes).toEqual([]);
  expect(db.rpcLog.map((c) => c.name)).not.toContain('claim_admin_push_notifications');
}

describe('admin-push-dispatch caller gate', () => {
  it('answers a CORS preflight and refuses GET with 405', async () => {
    expect((await call({}, null, 'OPTIONS')).status).toBe(200);
    expect((await call({ apikey: SECRET_KEY }, null, 'GET')).status).toBe(405);
    expectNothingSent();
  });

  it('refuses a call with no credentials with 401', async () => {
    expect((await call({})).status).toBe(401);
    expectNothingSent();
  });

  it('refuses a session auth.getUser() rejects with 401', async () => {
    expect((await call({ Authorization: 'Bearer user.jwt.fixture' })).status).toBe(401);
    expectNothingSent();
  });

  it('refuses a signed-in customer with 403', async () => {
    caller = { user: { id: 'cust-1' }, isAdmin: false };
    expect((await call({ Authorization: 'Bearer user.jwt.fixture' })).status).toBe(403);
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

  it('refuses a forged scheduler signature with 401', async () => {
    expect((await call({ ...SIG, 'x-admin-push-signature': 'forged' }, { mode: 'queue' })).status).toBe(401);
    expectNothingSent();
  });

  it('treats a partial header set as a scheduler call, even beside a valid secret key', async () => {
    const res = await call({ 'x-admin-push-nonce': 'nonce-fixture', apikey: SECRET_KEY }, { mode: 'queue' });
    expect(res.status).toBe(401);
    expectNothingSent();
  });

  it('denies (401) rather than erroring when the verifier RPC is missing', async () => {
    db.rpcErrors.verify_admin_push_dispatch_signature = { message: 'function does not exist', code: '42883' };
    expect((await call(SIG, { mode: 'queue' })).status).toBe(401);
    expectNothingSent();
  });

  it('refuses a truthy verifier answer that is not exactly true', async () => {
    db.rpcs.verify_admin_push_dispatch_signature = () => 1;
    expect((await call(SIG, { mode: 'queue' })).status).toBe(401);
    expectNothingSent();
  });
});

describe('admin-push-dispatch request checks', () => {
  it('refuses malformed JSON with 400', async () => {
    expect((await call({ apikey: SECRET_KEY }, 'not json')).status).toBe(400);
    expectNothingSent();
  });

  it('refuses an unknown mode with 400', async () => {
    expect((await call({ apikey: SECRET_KEY }, { mode: 'broadcast' })).status).toBe(400);
    expectNothingSent();
  });

  it('refuses a direct send with no title with 400', async () => {
    expect((await call({ apikey: SECRET_KEY }, { body: 'x' })).status).toBe(400);
    expectNothingSent();
  });

  it('refuses a queue drain from an administrator with 403', async () => {
    const res = await asAdmin({ mode: 'queue' });
    expect(res.status).toBe(403);
    expectNothingSent();
  });
});

describe('admin-push-dispatch configuration', () => {
  it('answers not_configured and sends nothing with no VAPID key', async () => {
    db = freshDb(env(null));
    seed(db);
    expect(await (await call({ apikey: SECRET_KEY })).json()).toMatchObject({ status: 'not_configured' });
    expectNothingSent();
  });

  it('answers misconfigured and sends nothing when the key pair does not match', async () => {
    db = freshDb(env({ publicKey: vapid.publicKey, privateKey: otherVapid.privateKey }));
    seed(db);
    expect(await (await call({ apikey: SECRET_KEY })).json()).toMatchObject({ status: 'misconfigured' });
    expectNothingSent();
  });

  it('answers misconfigured when app_settings advertises another public key', async () => {
    db.rows('app_settings')[0].admin_push_vapid_public_key = otherVapid.publicKey;
    expect(await (await call({ apikey: SECRET_KEY })).json()).toMatchObject({
      status: 'misconfigured',
      reason: 'VAPID key does not match app_settings',
    });
    expectNothingSent();
  });
});

describe('admin-push-dispatch delivery', () => {
  it("an administrator's test reaches only their own device", async () => {
    const res = await asAdmin();
    expect(await res.json()).toMatchObject({
      status: 'ok',
      scope: 'self',
      subscriptions: 1,
      delivered: 1,
      sent: 1,
    });
    expect(pushes.map((p) => p.url)).toEqual([ENDPOINT_ADMIN]);
    const headers = pushes[0].init.headers as Record<string, string>;
    expect(headers['Content-Encoding']).toBe('aes128gcm');
    expect(headers.Authorization).toMatch(/^vapid t=.+, k=/);
    expect(pushes[0].init.redirect).toBe('manual');
    // The success resets the stored failure count.
    expect(db.rows('admin_push_subscriptions').find((r) => r.id === 'sub-1')!.failure_count).toBe(0);
  });

  it("an administrator naming another admin's endpoint reaches nobody", async () => {
    const res = await asAdmin({ ...DIRECT, endpoint: ENDPOINT_OTHER });
    expect(await res.json()).toMatchObject({ status: 'no_subscriptions' });
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('the service role reaches every subscription', async () => {
    const res = await call({ apikey: SECRET_KEY });
    expect(await res.json()).toMatchObject({ scope: 'all', subscriptions: 2, sent: 2 });
    expect(pushes.map((p) => p.url).sort()).toEqual([ENDPOINT_ADMIN, ENDPOINT_OTHER].sort());
  });

  it('never fetches an endpoint that is not a push service', async () => {
    db.rows('admin_push_subscriptions').push(subscription('sub-bad', 'admin-1', ENDPOINT_BAD));
    const res = await asAdmin();
    expect(await res.json()).toMatchObject({ subscriptions: 2, sent: 1, failed: 1 });
    expect(pushes.map((p) => p.url)).toEqual([ENDPOINT_ADMIN]);
    expect(db.rows('admin_push_subscriptions').find((r) => r.id === 'sub-bad')!.failure_count).toBe(1);
  });

  it('prunes a subscription the push service says is gone (410)', async () => {
    pushStatus = 410;
    const res = await asAdmin();
    expect(await res.json()).toMatchObject({ pruned: 1, sent: 0 });
    expect(db.rows('admin_push_subscriptions').map((r) => r.id)).toEqual(['sub-2']);
  });

  it('the scheduler drains the queue and finalizes under its claim token', async () => {
    const res = await call(SIG, { mode: 'queue' });
    expect(await res.json()).toMatchObject({ status: 'ok', mode: 'queue', claimed: 1, notified: 1, sent: 2 });
    const claim = db.rpcLog.find((c) => c.name === 'claim_admin_push_notifications')!;
    const fin = db.rpcLog.find((c) => c.name === 'finalize_admin_push_notification')!;
    expect(fin.args).toEqual({
      p_id: 41,
      p_claim_token: claim.args.p_claim_token,
      p_status: 'sent',
      p_error_safe: null,
    });
  });

  it('claims nothing from the queue when nobody is subscribed', async () => {
    db.tables.admin_push_subscriptions = [];
    expect(await (await call(SIG, { mode: 'queue' })).json()).toMatchObject({ status: 'no_subscriptions' });
    expect(db.rpcLog.map((c) => c.name)).not.toContain('claim_admin_push_notifications');
  });
});
