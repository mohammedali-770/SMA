import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import { STALE_ORDER_MS } from './accountDeletion.ts';
import { currentDb, freshDb, loadHandler, type FakeDb } from './__fixtures__/handlerFakes.ts';

/**
 * account-delete-process, driven through its REAL handler (audit
 * F-DYN-deno-001). `verify_jwt = false`, and the processor ERASES customer
 * data and deletes the Auth user, so its own caller check is the only gate on
 * an irreversible path.
 *
 * accountDeletion.test.ts covers the pure decisions and the two *Wiring tests
 * pin the source order; this runs the handler:
 *   - only a secret key on `apikey`, or `x-process-secret` that the Vault RPC
 *     answers with exactly `true`, is let in; a publishable key, a legacy
 *     `Bearer <secret>`, a wrong key, a false/erroring/truthy-non-boolean RPC
 *     answer are 403, and nothing is claimed;
 *   - a claim error is a 500 carrying a safe code only;
 *   - a customer with no blockers is anonymized, THEN the Auth user is
 *     deleted, THEN the request is completed under its lock token;
 *   - a staff account is held for a human, a customer with an open order
 *     waits, and an erroring capturable-session read stops at the blocker
 *     stage: none of the three is anonymized or deleted;
 *   - a failed Auth delete is retried, not reported completed.
 *
 * handlerFakes.ts models no SQL; every RPC answer is the test's. fetch is a
 * stub that throws: this function makes no direct outbound call (the Auth
 * delete goes through the client, which is faked).
 */

vi.mock('./supabaseClient.ts', () => ({
  adminClient: () => currentDb().client(),
  userClient: () => currentDb().client(),
}));

const SECRET_KEY = 'sb_secret_fixture0000';
const PUBLISHABLE_KEY = 'sb_publishable_fixture0000';
const PROCESS_SECRET = 'process_secret_fixture0000';
const USER_ID = 'user-to-erase-1';
const REQ_ID = 'deletion-request-1';

let db: FakeDb;
let fetchSpy: ReturnType<typeof vi.fn>;

beforeEach(() => {
  db = freshDb({
    SUPABASE_URL: 'https://project.example',
    SUPABASE_SECRET_KEYS: JSON.stringify({ default: SECRET_KEY }),
    SUPABASE_PUBLISHABLE_KEYS: JSON.stringify({ default: PUBLISHABLE_KEY }),
  });
  db.rows('account_deletion_requests').push({
    id: REQ_ID,
    user_id: USER_ID,
    status: 'queued',
    attempt_count: 0,
    requested_at: new Date().toISOString(),
    lock_token: null,
  });
  db.rows('profiles').push({ id: USER_ID, role: 'customer' });
  db.rpcs.verify_account_deletion_process_secret = (_db, args) => args.p_secret === PROCESS_SECRET;
  db.rpcs.claim_due_account_deletions = (d) =>
    d
      .rows('account_deletion_requests')
      .filter((r) => r.status === 'queued')
      .map((r) => {
        r.lock_token = `token-${r.id}`;
        r.status = 'processing';
        return { ...r };
      });
  db.rpcs.account_capturable_checkout_sessions = () => 0;
  db.rpcs.anonymize_account_data = () => ({ orders_kept: 0 });
  fetchSpy = vi.fn(async (url: unknown) => {
    throw new Error(`unexpected fetch ${String(url)}`);
  });
  vi.stubGlobal('fetch', fetchSpy);
});

afterEach(() => {
  vi.unstubAllGlobals();
});

const handler = () =>
  loadHandler('account-delete-process', () => import('../account-delete-process/index.ts'));

async function call(headers: Record<string, string> = {}, method = 'POST'): Promise<Response> {
  return (await handler())(
    new Request('https://project.example/functions/v1/account-delete-process', {
      method,
      headers,
      body: method === 'POST' ? '{}' : undefined,
    }),
  );
}

const asService = () => call({ apikey: SECRET_KEY });
const rpcNames = () => db.rpcLog.map((c) => c.name);
const request = () => db.rows('account_deletion_requests')[0];

/** Nothing was claimed, erased or deleted. */
function expectNothingDone() {
  expect(rpcNames()).not.toContain('claim_due_account_deletions');
  expect(rpcNames()).not.toContain('anonymize_account_data');
  expect(db.deletedUsers).toEqual([]);
  expect(db.writes).toEqual([]);
  expect(request().status).toBe('queued');
  expect(fetchSpy).not.toHaveBeenCalled();
}

describe('account-delete-process caller gate', () => {
  it('answers a CORS preflight and refuses GET with 405', async () => {
    expect((await call({}, 'OPTIONS')).status).toBe(200);
    expect((await call({ apikey: SECRET_KEY }, 'GET')).status).toBe(405);
    expectNothingDone();
  });

  it('refuses a call with no credentials with 403', async () => {
    expect((await call()).status).toBe(403);
    expectNothingDone();
  });

  it('refuses the publishable key on apikey', async () => {
    expect((await call({ apikey: PUBLISHABLE_KEY })).status).toBe(403);
    expectNothingDone();
  });

  it('refuses a secret-shaped key that is not configured', async () => {
    expect((await call({ apikey: 'sb_secret_fixture9999' })).status).toBe(403);
    expectNothingDone();
  });

  it('refuses the legacy Authorization: Bearer <secret key> form', async () => {
    expect((await call({ Authorization: `Bearer ${SECRET_KEY}` })).status).toBe(403);
    expectNothingDone();
  });

  it('refuses a wrong x-process-secret', async () => {
    expect((await call({ 'x-process-secret': 'wrong' })).status).toBe(403);
    expect(rpcNames()).toEqual(['verify_account_deletion_process_secret']);
    expectNothingDone();
  });

  it('refuses when the secret RPC errors (fails closed)', async () => {
    db.rpcErrors.verify_account_deletion_process_secret = { message: 'missing function' };
    expect((await call({ 'x-process-secret': PROCESS_SECRET })).status).toBe(403);
    expectNothingDone();
  });

  it('refuses a truthy answer that is not exactly true', async () => {
    db.rpcs.verify_account_deletion_process_secret = () => 'true';
    expect((await call({ 'x-process-secret': PROCESS_SECRET })).status).toBe(403);
    expectNothingDone();
  });

  it('lets the scheduler in with the right x-process-secret', async () => {
    const res = await call({ 'x-process-secret': PROCESS_SECRET });
    expect(res.status).toBe(200);
    expect(rpcNames()).toContain('claim_due_account_deletions');
  });

  it('answers a claim error with 500 and a safe code only', async () => {
    db.rpcErrors.claim_due_account_deletions = { message: 'relation "x" does not exist at character 42' };
    const res = await asService();
    expect(res.status).toBe(500);
    expect(await res.json()).toEqual({ error: 'claim_failed', code: 'deletion_claim_failed' });
  });
});

describe('account-delete-process work', () => {
  it('erases a customer with no blockers: anonymize, then delete Auth, then complete', async () => {
    const res = await asService();
    expect(res.status).toBe(200);
    expect(await res.json()).toMatchObject({ ok: true, processed: 1, completed: 1, errored: 0 });
    expect(rpcNames()).toEqual([
      'claim_due_account_deletions',
      'account_capturable_checkout_sessions',
      'anonymize_account_data',
    ]);
    expect(db.rpcLog[2].args).toEqual({ p_user_id: USER_ID });
    expect(db.deletedUsers).toEqual([USER_ID]);
    const r = request();
    expect(r.status).toBe('completed');
    expect(r.retention_summary).toEqual({ orders_kept: 0 });
    expect(r.lock_token).toBeNull();
    expect(fetchSpy).not.toHaveBeenCalled();
  });

  it('holds a staff account for a human and erases nothing', async () => {
    db.rows('profiles')[0].role = 'admin';
    const res = await asService();
    expect(await res.json()).toMatchObject({ manual_review: 1, completed: 0 });
    expect(request()).toMatchObject({
      status: 'manual_review',
      manual_review_reason: 'staff_account_requires_admin',
    });
    expect(rpcNames()).not.toContain('anonymize_account_data');
    expect(db.deletedUsers).toEqual([]);
  });

  it('waits while the customer has an open order, and erases nothing', async () => {
    db.rows('orders').push({
      id: 'o-1',
      customer_id: USER_ID,
      status: 'preparing',
      created_at: new Date().toISOString(),
    });
    const res = await asService();
    expect(await res.json()).toMatchObject({ waiting: 1, completed: 0 });
    expect(request().status).toBe('waiting_for_active_order');
    expect(rpcNames()).not.toContain('anonymize_account_data');
    expect(db.deletedUsers).toEqual([]);
  });

  // Owner decision 2026-12-16 (audit F-X19-001): an open order blocks for
  // 48 hours after it was placed, not for ever; payment still blocks at any age.
  it('still waits on an open order placed just under 48 hours ago', async () => {
    db.rows('orders').push({
      id: 'o-1',
      customer_id: USER_ID,
      status: 'ready',
      created_at: new Date(Date.now() - STALE_ORDER_MS + 60_000).toISOString(),
    });
    expect(await (await asService()).json()).toMatchObject({ waiting: 1, completed: 0 });
    expect(request().status).toBe('waiting_for_active_order');
    expect(db.deletedUsers).toEqual([]);
  });

  it('erases once the only open order is older than 48 hours', async () => {
    db.rows('orders').push({
      id: 'o-1',
      customer_id: USER_ID,
      status: 'preparing',
      payment_method: 'cash',
      payment_status: 'pending',
      created_at: new Date(Date.now() - STALE_ORDER_MS - 60_000).toISOString(),
    });
    expect(await (await asService()).json()).toMatchObject({ completed: 1 });
    expect(rpcNames()).toContain('anonymize_account_data');
    expect(db.deletedUsers).toEqual([USER_ID]);
  });

  it('keeps waiting on an old online order still pending payment', async () => {
    db.rows('orders').push({
      id: 'o-1',
      customer_id: USER_ID,
      status: 'received',
      payment_method: 'online',
      payment_status: 'pending',
      created_at: new Date(Date.now() - 10 * STALE_ORDER_MS).toISOString(),
    });
    expect(await (await asService()).json()).toMatchObject({ waiting: 1, completed: 0 });
    expect(request().status).toBe('waiting_for_financial_process');
    expect(rpcNames()).not.toContain('anonymize_account_data');
    expect(db.deletedUsers).toEqual([]);
  });

  it('keeps waiting on a capturable session whatever the order age', async () => {
    db.rows('orders').push({
      id: 'o-1',
      customer_id: USER_ID,
      status: 'preparing',
      created_at: new Date(Date.now() - 10 * STALE_ORDER_MS).toISOString(),
    });
    db.rpcs.account_capturable_checkout_sessions = () => 1;
    expect(await (await asService()).json()).toMatchObject({ waiting: 1 });
    expect(request().status).toBe('waiting_for_financial_process');
    expect(db.deletedUsers).toEqual([]);
  });

  it('does not count a delivered order as a blocker', async () => {
    db.rows('orders').push({ id: 'o-1', customer_id: USER_ID, status: 'delivered' });
    expect(await (await asService()).json()).toMatchObject({ completed: 1 });
  });

  it('waits while a checkout session can still capture', async () => {
    db.rpcs.account_capturable_checkout_sessions = () => 1;
    expect(await (await asService()).json()).toMatchObject({ waiting: 1 });
    expect(request().status).toBe('waiting_for_financial_process');
    expect(db.deletedUsers).toEqual([]);
  });

  it('stops at the blocker stage when the capturable-session read errors', async () => {
    db.rpcErrors.account_capturable_checkout_sessions = { message: 'boom' };
    expect(await (await asService()).json()).toMatchObject({ retry: 1, completed: 0 });
    expect(request()).toMatchObject({
      status: 'retry_scheduled',
      attempt_count: 1,
      failure_stage: 'blockers',
      failure_code: 'deletion_blockers_failed',
    });
    expect(rpcNames()).not.toContain('anonymize_account_data');
    expect(db.deletedUsers).toEqual([]);
  });

  it('retries, and does not report completed, when the Auth delete fails', async () => {
    db.deleteUserError = { message: 'upstream timeout', status: 504 };
    expect(await (await asService()).json()).toMatchObject({ retry: 1, completed: 0 });
    expect(request()).toMatchObject({ status: 'retry_scheduled', failure_stage: 'auth_delete' });
  });

  it('treats an already-deleted Auth user as done', async () => {
    db.deleteUserError = { message: 'User not found', status: 404 };
    expect(await (await asService()).json()).toMatchObject({ completed: 1 });
    expect(request().status).toBe('completed');
  });
});
