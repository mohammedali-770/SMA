/**
 * The caller side of a handler test, on top of handlerFakes.ts: who is signed
 * in, what `is_admin()` answers for them, GoTrue's Admin API, and a `fetch` that
 * refuses anything the test did not route. Test code only; nothing here is
 * deployed.
 *
 * A test file mocks the client module with it:
 *
 *   vi.mock('./supabaseClient.ts', async () =>
 *     (await import('./__fixtures__/callerFakes.ts')).supabaseClientMock());
 *
 * `userClient(header)` is the CALLER: `auth.getUser()` answers `caller.user`
 * only when a header was forwarded, and `rpc()` answers from `caller.rpcs`
 * (`is_admin` from `caller.isAdmin` / `caller.isAdminError` unless overridden).
 * Every caller RPC is logged in `caller.rpcLog`, apart from the service-role
 * RPCs that land in `currentDb().rpcLog`, so a test can tell the two identities
 * apart. `adminClient()` is the fake database plus `auth.admin`, whose calls are
 * logged in `caller.authAdmin` and answered from `caller.authAdminAnswers`.
 *
 * `stubFetch(route)` replaces global `fetch`: `route` returns a Response for a
 * request it expects and `undefined` for anything else, which then THROWS, so a
 * request the test did not anticipate fails the test instead of leaving the
 * process. Every request, routed or not, is kept in `fetchLog`.
 */
import { currentDb, type Row } from './handlerFakes.ts';

type Rpc = { data: unknown; error: { message: string } | null };
export type CallerUser = { id: string; email?: string | null; phone?: string | null };

export interface CallerState {
  user: CallerUser | null;
  isAdmin: unknown;
  isAdminError: { message: string } | null;
  rpcs: Record<string, (args: Row) => Rpc>;
  rpcLog: { name: string; args: Row }[];
  /** The Authorization header each userClient() was built with (null for none). */
  headers: (string | null)[];
  /** `signInWithPassword` for the password re-check; null user means a wrong password. */
  signIn: (
    email: string,
    password: string,
  ) => { user: { id: string } | null; error: { message: string } | null };
  authAdmin: { op: string; args: unknown[] }[];
  authAdminAnswers: Record<string, (...args: unknown[]) => unknown>;
}

export const caller: CallerState = blank();

function blank(): CallerState {
  return {
    user: null,
    isAdmin: false,
    isAdminError: null,
    rpcs: {},
    rpcLog: [],
    headers: [],
    signIn: () => ({ user: null, error: { message: 'Invalid login credentials' } }),
    authAdmin: [],
    authAdminAnswers: {},
  };
}

/** Reset the caller to "nobody signed in, not an admin", then apply `over`. */
export function resetCaller(over: Partial<CallerState> = {}): CallerState {
  Object.assign(caller, blank(), over);
  return caller;
}

const authAdminOp =
  (op: string) =>
  async (...args: unknown[]) => {
    caller.authAdmin.push({ op, args: structuredClone(args) });
    const answer = caller.authAdminAnswers[op];
    return answer ? answer(...args) : { data: null, error: { message: `auth.admin.${op} not modelled` } };
  };

export function supabaseClientMock() {
  return {
    adminClient: () => ({
      ...currentDb().client(),
      auth: {
        admin: {
          createUser: authAdminOp('createUser'),
          deleteUser: authAdminOp('deleteUser'),
          updateUserById: authAdminOp('updateUserById'),
          signOut: authAdminOp('signOut'),
        },
      },
    }),
    userClient: (header: string | null) => {
      caller.headers.push(header);
      return {
        auth: {
          getUser: async () => ({
            data: { user: header ? structuredClone(caller.user) : null },
            error: header && caller.user ? null : { message: 'invalid JWT' },
          }),
          signInWithPassword: async ({ email, password }: { email: string; password: string }) => {
            const r = caller.signIn(email, password);
            return { data: { user: r.user, session: null }, error: r.error };
          },
        },
        rpc: async (name: string, args: Row = {}): Promise<Rpc> => {
          caller.rpcLog.push({ name, args: structuredClone(args) });
          const fn = caller.rpcs[name];
          if (fn) return fn(args);
          if (name === 'is_admin') return { data: caller.isAdmin, error: caller.isAdminError };
          return { data: null, error: { message: `caller rpc ${name} not modelled` } };
        },
        from: (table: string) => currentDb().client().from(table),
      };
    },
  };
}

export interface FetchCall {
  url: string;
  method: string;
  headers: Record<string, string>;
  body: string | null;
}

export const fetchLog: FetchCall[] = [];

const g = globalThis as Record<string, unknown>;

/** Replace global fetch with `route`; anything it does not answer throws. */
export function stubFetch(
  route: (call: FetchCall) => Response | Promise<Response> | undefined = () => undefined,
) {
  fetchLog.length = 0;
  g.fetch = async (input: string | URL | Request, init: RequestInit = {}) => {
    const url = input instanceof Request ? input.url : String(input);
    const headers: Record<string, string> = {};
    new Headers(init.headers ?? (input instanceof Request ? input.headers : undefined)).forEach((v, k) => {
      headers[k] = v;
    });
    const call: FetchCall = {
      url,
      method: String(init.method ?? 'GET').toUpperCase(),
      headers,
      body: init.body == null ? null : String(init.body),
    };
    fetchLog.push(call);
    const res = await route(call);
    if (!res) throw new Error(`unexpected fetch ${call.method} ${url}`);
    return res;
  };
}

/** A JSON Response, for routes. */
export function jsonResponse(body: unknown, status = 200): Response {
  return new Response(JSON.stringify(body), { status, headers: { 'Content-Type': 'application/json' } });
}

export interface Reply {
  status: number;
  // deno-lint-ignore no-explicit-any
  body: any;
  text: string;
  headers: Headers;
}

/**
 * Send one request to a handler and read the answer. `body` is JSON-encoded;
 * `rawBody` is sent as is (for a malformed body); `auth` becomes the
 * Authorization header.
 */
export async function send(
  handler: (req: Request) => Promise<Response> | Response,
  name: string,
  opts: {
    method?: string;
    auth?: string;
    body?: unknown;
    rawBody?: string;
    headers?: Record<string, string>;
    query?: string;
  } = {},
): Promise<Reply> {
  const headers: Record<string, string> = { 'Content-Type': 'application/json', ...(opts.headers ?? {}) };
  if (opts.auth) headers.Authorization = opts.auth;
  const method = opts.method ?? 'POST';
  const body =
    method === 'GET' || method === 'OPTIONS'
      ? undefined
      : (opts.rawBody ?? (opts.body === undefined ? undefined : JSON.stringify(opts.body)));
  const res = await handler(
    new Request(`https://project.example/functions/v1/${name}${opts.query ?? ''}`, { method, headers, body }),
  );
  const text = await res.text();
  let parsed: unknown = null;
  try {
    parsed = JSON.parse(text);
  } catch {
    parsed = null;
  }
  return { status: res.status, body: parsed, text, headers: res.headers };
}
