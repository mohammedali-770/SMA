/**
 * Runs a REAL Edge Function handler inside Vitest, over a small in-memory
 * database, for the handlers paymentRuntime.ts does not cover.
 *
 * A handler module calls `Deno.serve` when it is imported and builds its
 * clients through `_shared/supabaseClient.ts`, which imports supabase-js from
 * an `npm:` specifier Vite cannot resolve. A test that uses this mocks that
 * module to hand out `currentDb().client()`, exactly as the payment tests do:
 *
 *   vi.mock('./supabaseClient.ts', () => ({
 *     adminClient: () => currentDb().client(),
 *     userClient: () => currentDb().client(),
 *   }));
 *
 * What the fake models, and no more: `from(t).select(cols)` with the columns
 * PROJECTED (a column the handler did not select reads as absent, so a check
 * on an unselected column fails here as it would against PostgREST),
 * `.update(patch)`, `.eq`, `.in`, `.order`, `.limit`, `.maybeSingle`, and
 * `rpc(name, args)` answered by functions the test supplies. It does not model
 * SQL: every RPC answer is whatever the test says it is.
 *
 * Added 2026-12-14 (audit F-DYN-deno-001, handler tests for the verify_jwt =
 * false functions), each additive so the tests above behave as before:
 *   - `.insert(row | rows)`, recorded in `inserts` (a test that patches its own
 *     `insert` onto the query still wins, since it assigns after this);
 *   - `.delete()`, recorded in `deletes`;
 *   - `.not(col, 'in', '(a,b)')`;
 *   - `.gt(col, val)`, comparing instants when both sides parse as dates
 *     (added 2026-12-16 for account-delete-process's 48-hour order rule);
 *   - `select(cols, { count: 'exact', head: true })`, answering `count`;
 *   - `.select(cols)` after `.update()` answers the updated rows, as PostgREST
 *     does with `return=representation`;
 *   - `failTables[table]` and `rpcErrors[name]`: that table's queries, or that
 *     RPC, answer `{ error }`, so a fail-closed branch can be reached;
 *   - `client().auth`: `getUser()` answers `authUser` (null reads as no
 *     session), and `admin.deleteUser(id)` is recorded in `deletedUsers` and
 *     answers `deleteUserError`.
 */

export type Row = Record<string, unknown>;
export type Handler = (req: Request) => Promise<Response>;
type DbError = { message: string; code?: string; status?: number };
type Result = { data: unknown; error: DbError | null; count?: number | null };
export type RpcFn = (db: FakeDb, args: Row) => unknown;

const g = globalThis as Record<string, unknown>;
let captured: Handler | null = null;
let env: Record<string, string> = {};

g.Deno = {
  env: { get: (key: string) => env[key] },
  serve: (h: Handler) => {
    captured = h;
    return { finished: Promise.resolve(), shutdown() {} };
  },
};

class Query implements PromiseLike<Result> {
  private op: 'select' | 'update' | 'insert' | 'delete' = 'select';
  private cols = '*';
  private returning = false;
  private head = false;
  private counted = false;
  private inserted: Row[] = [];
  private patch: Row = {};
  private filters: Array<(r: Row) => boolean> = [];
  private sort: { col: string; asc: boolean } | null = null;
  private max: number | null = null;
  private single = false;

  constructor(
    private db: FakeDb,
    private table: string,
  ) {}

  select(cols = '*', opts: { count?: string; head?: boolean } = {}) {
    if (this.op === 'select') {
      this.cols = cols;
      this.counted = opts.count != null;
      this.head = opts.head === true;
    } else {
      this.returning = true;
      this.cols = cols;
    }
    return this;
  }
  update(patch: Row) {
    this.op = 'update';
    this.patch = patch;
    return this;
  }
  insert(rows: Row | Row[]) {
    this.op = 'insert';
    this.inserted = (Array.isArray(rows) ? rows : [rows]).map((r) => structuredClone(r));
    return this;
  }
  delete() {
    this.op = 'delete';
    return this;
  }
  not(col: string, op: string, val: unknown) {
    if (op !== 'in') throw new Error(`handlerFakes: not(${col}, ${op}) is not modelled`);
    const list = String(val)
      .replace(/^\(|\)$/g, '')
      .split(',')
      .map((x) => x.trim());
    this.filters.push((r) => !list.includes(String(r[col])));
    return this;
  }
  gt(col: string, val: unknown) {
    // Timestamps compare as instants when both sides parse, else as strings.
    this.filters.push((r) => {
      if (r[col] == null) return false;
      const a = Date.parse(String(r[col]));
      const b = Date.parse(String(val));
      return Number.isFinite(a) && Number.isFinite(b) ? a > b : String(r[col]) > String(val);
    });
    return this;
  }
  eq(col: string, val: unknown) {
    this.filters.push((r) => r[col] != null && String(r[col]) === String(val));
    return this;
  }
  in(col: string, vals: unknown[]) {
    this.filters.push((r) => vals.map(String).includes(String(r[col])));
    return this;
  }
  order(col: string, opts: { ascending?: boolean } = {}) {
    this.sort = { col, asc: opts.ascending ?? true };
    return this;
  }
  limit(n: number) {
    this.max = n;
    return this;
  }
  maybeSingle() {
    this.single = true;
    return this;
  }

  then<A = Result, B = never>(
    ok?: ((v: Result) => A | PromiseLike<A>) | null,
    fail?: ((e: unknown) => B | PromiseLike<B>) | null,
  ): PromiseLike<A | B> {
    return Promise.resolve()
      .then(() => this.run())
      .then(ok, fail);
  }

  private run(): Result {
    const failure = this.db.failTables[this.table];
    if (failure) return { data: null, error: { ...failure } };
    if (this.op === 'insert') {
      for (const r of this.inserted) {
        this.db.inserts.push({ table: this.table, row: structuredClone(r) });
        this.db.rows(this.table).push(r);
      }
      return { data: null, error: null };
    }
    const rows = this.db.rows(this.table).filter((r) => this.filters.every((f) => f(r)));
    if (this.op === 'delete') {
      this.db.deletes.push({ table: this.table, matched: rows.length });
      this.db.tables[this.table] = this.db.rows(this.table).filter((r) => !rows.includes(r));
      return { data: null, error: null };
    }
    if (this.op === 'update') {
      this.db.writes.push({ table: this.table, patch: { ...this.patch }, matched: rows.length });
      for (const r of rows) Object.assign(r, this.patch);
      if (!this.returning) return { data: null, error: null };
      const picked = rows.map((r) => project(r, this.cols));
      return { data: this.single ? (picked[0] ?? null) : picked, error: null };
    }
    if (this.counted && this.head) return { data: null, error: null, count: rows.length };
    let out = [...rows];
    if (this.sort) {
      const { col, asc } = this.sort;
      out.sort((a, b) => (asc ? 1 : -1) * String(a[col] ?? '').localeCompare(String(b[col] ?? '')));
    }
    if (this.max != null) out = out.slice(0, this.max);
    const picked = out.map((r) => project(r, this.cols));
    if (this.single) return { data: picked[0] ?? null, error: null };
    return { data: picked, error: null };
  }
}

/**
 * A plain column list is projected; a select carrying an embed (`a(b, c)`) is
 * returned whole, because the fixture rows for it are written in the embedded
 * shape already.
 */
function project(row: Row, cols: string): Row {
  if (cols.trim() === '*' || cols.includes('(')) return structuredClone(row);
  const out: Row = {};
  for (const c of cols.split(',').map((x) => x.trim())) if (c in row) out[c] = structuredClone(row[c]);
  return out;
}

export class FakeDb {
  tables: Record<string, Row[]> = {};
  rpcs: Record<string, RpcFn> = {};
  rpcLog: { name: string; args: Row }[] = [];
  writes: { table: string; patch: Row; matched: number }[] = [];
  inserts: { table: string; row: Row }[] = [];
  deletes: { table: string; matched: number }[] = [];
  failTables: Record<string, DbError> = {};
  rpcErrors: Record<string, DbError> = {};
  authUser: Row | null = null;
  deletedUsers: string[] = [];
  deleteUserError: DbError | null = null;

  rows(table: string): Row[] {
    return (this.tables[table] ??= []);
  }

  client() {
    return {
      from: (table: string) => new Query(this, table),
      rpc: async (name: string, args: Row = {}): Promise<Result> => {
        this.rpcLog.push({ name, args: structuredClone(args) });
        const failure = this.rpcErrors[name];
        if (failure) return { data: null, error: { ...failure } };
        const fn = this.rpcs[name];
        if (!fn) return { data: null, error: { message: `rpc ${name} not modelled` } };
        return { data: structuredClone(fn(this, args)), error: null };
      },
      auth: {
        getUser: async () =>
          this.authUser
            ? { data: { user: structuredClone(this.authUser) }, error: null }
            : { data: { user: null }, error: { message: 'no session' } },
        admin: {
          deleteUser: async (id: string) => {
            this.deletedUsers.push(id);
            return { data: null, error: this.deleteUserError };
          },
        },
      },
    };
  }
}

let db = new FakeDb();

/** A fresh database and environment for the next test. */
export function freshDb(nextEnv: Record<string, string> = {}): FakeDb {
  db = new FakeDb();
  env = { ...nextEnv };
  return db;
}

export function currentDb(): FakeDb {
  return db;
}

const handlers = new Map<string, Handler>();

/** Import a handler module once and return what it passed to `Deno.serve`. */
export async function loadHandler(name: string, importer: () => Promise<unknown>): Promise<Handler> {
  const have = handlers.get(name);
  if (have) return have;
  captured = null;
  await importer();
  const h = captured as Handler | null;
  if (!h) throw new Error(`${name} did not call Deno.serve`);
  handlers.set(name, h);
  return h;
}
