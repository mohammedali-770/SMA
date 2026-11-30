/**
 * Runs the REAL payment Edge Function handlers inside Vitest.
 *
 * A handler module calls `Deno.serve` when it is imported and builds its
 * Supabase clients through `_shared/supabaseClient.ts`, which imports
 * supabase-js from an `npm:` specifier Vite cannot resolve. So a test file
 * that uses this mocks `./supabaseClient.ts` to hand out the fake database
 * (see paymentFakes.ts), and this module provides the rest: a `Deno` with
 * just `env` and `serve`, the captured handlers, and Moyasar behind `fetch`.
 *
 *   vi.mock('./supabaseClient.ts', () => ({
 *     adminClient: () => currentDb().client(),
 *     userClient: () => currentDb().client(),
 *   }));
 */
import { FakeMoyasar, FakePaymentDb } from './paymentFakes.ts';

export type Handler = (req: Request) => Promise<Response>;
type Name = 'payment-initiate' | 'payment-verify' | 'payment-webhook' | 'payment-refund' | 'payment-reconcile';

const g = globalThis as Record<string, unknown>;
const handlers = new Map<Name, Handler>();
let captured: Handler | null = null;

/** Edge Function secrets the test has set, beyond SUPABASE_URL; cleared by freshRuntime. */
const env = new Map<string, string>();

g.Deno = {
  env: {
    get: (key: string) => (key === 'SUPABASE_URL' ? 'https://project.example' : env.get(key)),
  },
  serve: (h: Handler) => {
    captured = h;
    return { finished: Promise.resolve(), shutdown() {} };
  },
};

let db = new FakePaymentDb();
let moyasar = new FakeMoyasar();

/** A fresh database and Moyasar for the next test, both returned. */
export function freshRuntime(): { db: FakePaymentDb; moyasar: FakeMoyasar } {
  db = new FakePaymentDb();
  moyasar = new FakeMoyasar();
  g.fetch = moyasar.fetch;
  env.clear();
  return { db, moyasar };
}

/** Set (or, with undefined, unset) one Edge Function secret until the next freshRuntime. */
export function setEnv(key: string, value: string | undefined): void {
  if (value === undefined) env.delete(key);
  else env.set(key, value);
}

export function currentDb(): FakePaymentDb {
  return db;
}

async function load(name: Name): Promise<Handler> {
  const have = handlers.get(name);
  if (have) return have;
  captured = null;
  if (name === 'payment-initiate') await import('../../payment-initiate/index.ts');
  else if (name === 'payment-verify') await import('../../payment-verify/index.ts');
  else if (name === 'payment-refund') await import('../../payment-refund/index.ts');
  else if (name === 'payment-reconcile') await import('../../payment-reconcile/index.ts');
  else await import('../../payment-webhook/index.ts');
  const h = captured as Handler | null;
  if (!h) throw new Error(`${name} did not call Deno.serve`);
  handlers.set(name, h);
  return h;
}

export interface Reply {
  status: number;
  // deno-lint-ignore no-explicit-any
  body: any;
}

/** POST a JSON body to a handler as a signed-in customer, and read the answer. */
export async function call(name: Name, body: unknown): Promise<Reply> {
  const h = await load(name);
  const res = await h(
    new Request(`https://project.example/functions/v1/${name}`, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: 'Bearer customer-jwt' },
      body: JSON.stringify(body),
    }),
  );
  return { status: res.status, body: await res.json() };
}

/** Deliver a Moyasar webhook for a payment, as Moyasar would. */
export function webhook(payment: Record<string, unknown>, type = 'payment_paid'): Promise<Reply> {
  return call('payment-webhook', {
    id: `evt_${String(payment.id)}_${type}`,
    type,
    live: true,
    secret_token: 'whsec_live_fixture',
    data: payment,
  });
}

/** One run of the refund worker, as the pg_cron driver sends it. */
export async function refundRun(secret: string, limit = 5): Promise<Reply> {
  const h = await load('payment-refund');
  const res = await h(
    new Request('https://project.example/functions/v1/payment-refund', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-refund-secret': secret },
      body: JSON.stringify({ limit }),
    }),
  );
  return { status: res.status, body: await res.json() };
}

/**
 * One run of the reconciliation sweep, as the pg_cron driver sends it, or, with
 * the body omitted, as a person calling it by hand would: `body` is sent as is.
 */
export async function reconcileRun(secret: string, ...rest: [body?: unknown]): Promise<Reply> {
  // Passing `undefined` explicitly means NO body; passing nothing means the live
  // sweep the driver sends. A default parameter would conflate the two.
  const body = rest.length > 0 ? rest[0] : { dry_run: false };
  const h = await load('payment-reconcile');
  const res = await h(
    new Request('https://project.example/functions/v1/payment-reconcile', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', 'x-reconcile-secret': secret },
      body: body === undefined ? undefined : JSON.stringify(body),
    }),
  );
  return { status: res.status, body: await res.json() };
}
