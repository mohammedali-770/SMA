import { beforeEach, describe, expect, it, vi } from 'vitest';

import { caller, fetchLog, resetCaller, send, stubFetch } from './__fixtures__/callerFakes.ts';
import { freshDb, loadHandler, type FakeDb } from './__fixtures__/handlerFakes.ts';

/**
 * staff-accounts, driven through the REAL handler (audit F-DYN-deno-001).
 * adminAuthWiring.test.ts and auditTrailWiring.test.ts read the source;
 * guards.test.ts tests the pure rules. This runs the handler, and pins what
 * only running can: no GoTrue Admin API call happens for a refused caller or
 * an out-of-scope target, the role and branch RPCs run as the CALLER (so the
 * audit names the human), a failed role assignment deletes the half-made user,
 * and the re-assertion before reset and delete really stops a caller whose
 * authority lapsed mid-request.
 */

vi.mock('./supabaseClient.ts', async () =>
  (await import('./__fixtures__/callerFakes.ts')).supabaseClientMock(),
);

const NEW_PASSWORD = 'correct-horse-fixture';

let db: FakeDb;

beforeEach(() => {
  db = freshDb({ SUPABASE_URL: 'https://project.example' });
  resetCaller({ user: { id: 'admin-1' }, isAdmin: true });
  db.rows('profiles').push(
    { id: 'admin-1', role: 'admin', full_name: 'Admin', email: 'admin@example.com' },
    { id: 'admin-2', role: 'admin', full_name: 'Other Admin', email: 'admin2@example.com' },
    { id: 'staff-1', role: 'branch_staff', full_name: 'Cashier', email: 'cashier@example.com' },
    { id: 'cc-1', role: 'call_center', full_name: 'Agent', email: 'agent@example.com' },
    { id: 'cust-1', role: 'customer', full_name: 'Customer', email: 'customer@example.com' },
  );
  db.rows('staff_branch_assignments').push({ user_id: 'staff-1', branch_id: 'branch-1' });
  db.rpcs.record_admin_action = () => null;
  caller.rpcs.admin_set_user_role = () => ({ data: null, error: null });
  caller.rpcs.admin_set_staff_branch = () => ({ data: null, error: null });
  caller.authAdminAnswers = {
    createUser: () => ({ data: { user: { id: 'new-user-1' } }, error: null }),
    deleteUser: () => ({ data: null, error: null }),
    updateUserById: () => ({ data: null, error: null }),
  };
  stubFetch();
});

const handler = () => loadHandler('staff-accounts', () => import('../staff-accounts/index.ts'));

async function call(opts: Parameters<typeof send>[2] = {}) {
  return send(await handler(), 'staff-accounts', { auth: 'Bearer admin-jwt', ...opts });
}

const CREATE = {
  action: 'create',
  email: 'New.Cashier@Example.com',
  password: NEW_PASSWORD,
  fullName: 'New Cashier',
  role: 'branch_staff',
  branchId: 'branch-2',
};

/** No GoTrue Admin call, no role or branch write, no audit row. */
function expectNoMutation() {
  expect(caller.authAdmin).toHaveLength(0);
  expect(caller.rpcLog.filter((r) => r.name !== 'is_admin')).toHaveLength(0);
  expect(db.rpcLog).toHaveLength(0);
  expect(fetchLog).toHaveLength(0);
}

/** is_admin() answers true for the first `n` calls, then false. */
function adminForCalls(n: number) {
  let left = n;
  caller.rpcs.is_admin = () => ({ data: left-- > 0, error: null });
}

describe('staff-accounts admin gate', () => {
  it('refuses any method but POST', async () => {
    expect((await call({ method: 'GET' })).status).toBe(405);
    expectNoMutation();
  });

  it('refuses a request with no Authorization header', async () => {
    expect((await call({ auth: undefined, body: CREATE })).status).toBe(401);
    expectNoMutation();
  });

  it('refuses a token that resolves to no user', async () => {
    caller.user = null;
    expect((await call({ body: CREATE })).status).toBe(401);
    expectNoMutation();
  });

  it('refuses a non-admin, and an administrator without AAL2, before creating anyone', async () => {
    caller.user = { id: 'staff-1' };
    caller.isAdmin = false;
    expect((await call({ body: CREATE })).body.code).toBe('forbidden');

    caller.user = { id: 'admin-1' };
    const res = await call({ body: CREATE });
    expect(res.status).toBe(403);
    expect(res.body.code).toBe('mfa_required');
    expectNoMutation();
  });

  it('fails closed with 500 when is_admin() errors', async () => {
    caller.isAdminError = { message: 'reset' };
    expect((await call({ body: CREATE })).status).toBe(500);
    expectNoMutation();
  });

  it('answers a malformed body, or an unknown action, with 400 and no mutation', async () => {
    expect((await call({ rawBody: '{x' })).status).toBe(400);
    expect((await call({ body: { action: 'promote' } })).status).toBe(400);
    expectNoMutation();
  });
});

describe('staff-accounts list', () => {
  it('lists only branch and call-centre accounts, with their branch', async () => {
    const res = await call({ body: { action: 'list' } });
    expect(res.status).toBe(200);
    expect(res.body.accounts.map((a: { id: string }) => a.id).sort()).toEqual(['cc-1', 'staff-1']);
    expect(res.body.accounts.find((a: { id: string }) => a.id === 'staff-1').branchId).toBe('branch-1');
    expectNoMutation();
  });
});

describe('staff-accounts create', () => {
  it('refuses a bad email, a short password, an admin role or a branchless cashier before GoTrue', async () => {
    for (const body of [
      { ...CREATE, email: 'nope' },
      { ...CREATE, password: 'short' },
      { ...CREATE, role: 'admin' },
      { ...CREATE, role: 'customer' },
      { ...CREATE, branchId: '' },
    ]) {
      expect((await call({ body })).status).toBe(400);
    }
    expectNoMutation();
  });

  it('creates the user, then assigns role and branch AS THE CALLER', async () => {
    const res = await call({ body: CREATE });
    expect(res.status).toBe(200);
    expect(res.body).toEqual({
      id: 'new-user-1',
      email: 'new.cashier@example.com',
      role: 'branch_staff',
      branchId: 'branch-2',
    });
    expect(res.text).not.toContain(NEW_PASSWORD);
    expect(caller.authAdmin.map((a) => a.op)).toEqual(['createUser']);
    expect(caller.authAdmin[0].args[0]).toMatchObject({
      email: 'new.cashier@example.com',
      email_confirm: true,
    });
    expect(caller.rpcLog.filter((r) => r.name !== 'is_admin')).toEqual([
      {
        name: 'admin_set_user_role',
        args: {
          p_user_id: 'new-user-1',
          p_role: 'branch_staff',
          p_reason: 'Operations console account provisioning',
        },
      },
      { name: 'admin_set_staff_branch', args: { p_user_id: 'new-user-1', p_branch_id: 'branch-2' } },
    ]);
    // Never through the service role.
    expect(db.rpcLog).toHaveLength(0);
  });

  it('a call-centre account is not pinned to a branch', async () => {
    const res = await call({ body: { ...CREATE, role: 'call_center', branchId: '' } });
    expect(res.status).toBe(200);
    expect(caller.rpcLog.map((r) => r.name)).not.toContain('admin_set_staff_branch');
  });

  it('deletes the half-made user when the role assignment fails', async () => {
    caller.rpcs.admin_set_user_role = () => ({ data: null, error: { message: 'last administrator' } });
    const res = await call({ body: CREATE });
    expect(res.status).toBe(400);
    expect(caller.authAdmin.map((a) => [a.op, a.args[0]])).toEqual([
      ['createUser', expect.anything()],
      ['deleteUser', 'new-user-1'],
    ]);
  });

  it('deletes the half-made user when the branch assignment fails', async () => {
    caller.rpcs.admin_set_staff_branch = () => ({ data: null, error: { message: 'no such branch' } });
    expect((await call({ body: CREATE })).status).toBe(400);
    expect(caller.authAdmin.at(-1)).toEqual({ op: 'deleteUser', args: ['new-user-1'] });
  });
});

describe('staff-accounts reset_password and delete', () => {
  it('refuses an administrator or customer target, and the caller’s own account', async () => {
    for (const action of ['reset_password', 'delete']) {
      expect((await call({ body: { action, userId: 'admin-2', password: NEW_PASSWORD } })).status).toBe(403);
      expect((await call({ body: { action, userId: 'cust-1', password: NEW_PASSWORD } })).status).toBe(403);
      expect((await call({ body: { action, userId: 'admin-1', password: NEW_PASSWORD } })).status).toBe(400);
      expect((await call({ body: { action, userId: 'ghost', password: NEW_PASSWORD } })).status).toBe(404);
      expect((await call({ body: { action, userId: '' } })).status).toBe(400);
    }
    expectNoMutation();
  });

  it('resets a cashier’s password and audits it with the caller as actor', async () => {
    const res = await call({ body: { action: 'reset_password', userId: 'staff-1', password: NEW_PASSWORD } });
    expect(res.body).toEqual({ id: 'staff-1', updated: true });
    expect(caller.authAdmin).toEqual([
      { op: 'updateUserById', args: ['staff-1', { password: NEW_PASSWORD }] },
    ]);
    expect(db.rpcLog).toEqual([
      {
        name: 'record_admin_action',
        args: {
          p_actor: 'admin-1',
          p_action: 'staff_password_reset',
          p_target_table: 'auth.users',
          p_target_id: 'staff-1',
          p_detail: { target_role: 'branch_staff' },
        },
      },
    ]);
    expect(res.text).not.toContain(NEW_PASSWORD);
  });

  it('refuses a short new password before touching GoTrue', async () => {
    expect(
      (await call({ body: { action: 'reset_password', userId: 'staff-1', password: 'short' } })).status,
    ).toBe(400);
    expectNoMutation();
  });

  it('deletes a call-centre account and audits it', async () => {
    const res = await call({ body: { action: 'delete', userId: 'cc-1' } });
    expect(res.body).toEqual({ id: 'cc-1', deleted: true });
    expect(caller.authAdmin).toEqual([{ op: 'deleteUser', args: ['cc-1'] }]);
    expect(db.rpcLog[0].args).toMatchObject({ p_action: 'staff_account_delete', p_target_id: 'cc-1' });
  });

  it('re-asserts authority before the mutation: lapsed mid-request, nothing is reset or deleted', async () => {
    adminForCalls(1);
    let res = await call({ body: { action: 'reset_password', userId: 'staff-1', password: NEW_PASSWORD } });
    expect(res.status).toBe(403);
    adminForCalls(1);
    res = await call({ body: { action: 'delete', userId: 'staff-1' } });
    expect(res.status).toBe(403);
    expect(caller.rpcLog.filter((r) => r.name === 'is_admin')).toHaveLength(4);
    expectNoMutation();
  });
});
