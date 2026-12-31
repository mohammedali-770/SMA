/**
 * Lazywait POS — server-side client + PURE helpers.
 *
 * This module is intentionally free of Deno-only APIs and `npm:` imports so the
 * pure functions (payload mapping, error classification, signature verification,
 * backoff, phone normalization) can be unit-tested under Vitest/Node while the
 * Edge Functions run it under Deno. Only the Web-standard `fetch`, `crypto`,
 * `AbortController` and `TextEncoder` are used — all available in both runtimes.
 *
 * Security: the API token + webhook secret are read from integration_settings
 * (server-side) and passed in as config — they NEVER appear in the app or logs.
 */

// ---------------------------------------------------------------------------
// Config + constants
// ---------------------------------------------------------------------------
export interface LazywaitConfig {
  baseUrl: string;   // e.g. https://apiv2.lazywait.com/v1
  clientId: string;  // vAK1AmUr... (not secret; sent as query param)
  apiToken: string;  // SECRET — Bearer token
}

/**
 * The Lazywait PRODUCTION host. This is the value migration `20260708130000`
 * seeds into `integration_settings.public_config.base_url`, and it is kept here
 * as that reference — NOT as a fallback.
 *
 * It must NEVER be substituted for a missing/blank configured base URL. The
 * live pilot points at `https://apiv2-dev.lazywait.com/v1`, so silently
 * defaulting to this constant would send live customer orders to a production
 * POS nobody is watching. Every resolution now goes through
 * `resolveLazywaitBaseUrl`, which fails closed instead.
 *
 * The constant is KEPT rather than deleted: migration `20260708130000` seeds
 * exactly this string and is applied history, so naming it here documents what
 * Production holds. Its one remaining consumer as a `??` default is
 * `paymentSync.ts`, which is under the CLAUDE.md §6 payment freeze and was not
 * touched — see the PR body. That path is best-effort and only ever runs for an
 * order that ALREADY has a `lazywait_ref`, so it cannot create a POS ticket; a
 * whitespace/empty base URL now throws out of `lazywaitFetch` there instead of
 * reaching production, and every caller already swallows it with `.catch()`.
 */
export const DEFAULT_BASE_URL = 'https://apiv2.lazywait.com/v1';
export const MAX_SYNC_ATTEMPTS = 8;
/**
 * The order's `source`: the name Lazywait's sales reports group it under. `LWAPI`
 * is every caller of their API, their own app included, so our orders could not
 * be told apart. Our ERP reads this exact text too (`lwstore.js`, `dtrules.js`).
 */
export const SOURCE = 'Spicy Meal App';
/** Sent once instead, if the POS answers 400 to an order carrying `SOURCE`. */
export const FALLBACK_SOURCE = 'LWAPI';

// ---------------------------------------------------------------------------
// Customer-confirmation lifecycle: retry budget + fixed schedule
// ---------------------------------------------------------------------------
/**
 * A customer is never told the restaurant confirmed the order unless Lazywait
 * returned a usable order_ref. Auto-retry is bounded HARD by BOTH a maximum
 * attempt count AND an absolute wall-clock deadline measured from first
 * eligibility — whichever is reached first ends the retries.
 */
export const MAX_POS_ATTEMPTS = 5;
export const POS_DEADLINE_MINUTES = 10;
/**
 * Minute offsets from pos_sync_started_at for attempts 1..5:
 *   attempt 1 immediately, then +1, +3, +6, +9 — all inside the 10-min window.
 * Index i (0-based) is the schedule for attempt i+1. The SQL helper
 * public.pos_next_attempt_at mirrors this exactly.
 */
export const POS_RETRY_OFFSETS_MIN = [0, 1, 3, 6, 9] as const;

/**
 * How long an order may sit in 'syncing' before the reaper reclaims it. If a
 * worker crashes/times out after claiming (flipping the row to 'syncing') but
 * before calling record_lazywait_sync, the row would otherwise stay stuck and
 * never be picked up again. 10 min is comfortably longer than the worker's
 * per-order network budget (8s CRM + 15s Create Order) so a still-running
 * attempt is never reaped out from under itself. Must match the RPC default.
 */
export const STALE_SYNC_TIMEOUT_MINUTES = 10;

const enc = new TextEncoder();

// ---------------------------------------------------------------------------
// Base-URL resolution — FAIL CLOSED
// ---------------------------------------------------------------------------
/**
 * Stable machine reason for "the Lazywait base URL is not configured". Terminal
 * and distinct on purpose: it is a CONFIGURATION fault, not a network fault, and
 * must never be laundered through the HTTP paths.
 *
 * Specifically it must NOT become `status: 0`. `classifyLazywaitError(0)` is
 * `retryable` and `classifyCreateOrderResult({ status: 0 })` is `ambiguous ->
 * confirmation_required`, so routing a blank config through the transport would
 * either retry a config mistake forever or flag real customer orders as needing
 * manual confirmation. Config is validated BEFORE any request is attempted and
 * recorded under this reason instead.
 */
export const LAZYWAIT_BASE_URL_NOT_CONFIGURED = 'lazywait_base_url_not_configured';

/**
 * Stable machine reason for "the Lazywait base URL is set, but is not a usable
 * absolute http(s) URL".
 *
 * Kept DISTINCT from `..._NOT_CONFIGURED` because the operator response differs:
 * one means nobody filled the field in, the other means somebody filled it in
 * wrongly. Both are terminal configuration faults, and neither may reach the
 * network.
 *
 * Why this exists at all: a blank check alone leaves the PR's own failure mode
 * open. `lazywaitFetch` builds `${base}${path}?${params}` and hands it to
 * `fetch`, which THROWS on a malformed URL; the catch there returns
 * `status: 0`, and `classifyCreateOrderResult({ status: 0 })` is
 * `ambiguous -> confirmation_required`. So a mistyped host would mark real
 * customer orders as needing manual confirmation — exactly the outcome the
 * fail-closed guard exists to prevent, reached by a typo instead of a blank.
 * The admin Integrations card used to make that concrete by offering the
 * PRODUCTION host as its input placeholder; that was fixed on 2026-08-31 and is
 * pinned by `src/components/admin/IntegrationCard.test.ts`. Hand-editing the
 * field is still the likeliest way a bad value arrives — the card no longer
 * suggests one.
 */
export const LAZYWAIT_BASE_URL_INVALID = 'lazywait_base_url_invalid';

/**
 * The configured host is not on the allowlist. Distinct from _INVALID so an
 * operator who mistyped a hostname is told something different from an operator
 * who pointed the integration somewhere it is not permitted to go.
 */
export const LAZYWAIT_BASE_URL_HOST_NOT_ALLOWED = 'lazywait_base_url_host_not_allowed';

/** Thrown when a Lazywait call is attempted with no usable base URL. */
export class LazywaitConfigError extends Error {
  readonly reason: string;
  constructor(reason: string = LAZYWAIT_BASE_URL_NOT_CONFIGURED) {
    super(reason);
    this.name = 'LazywaitConfigError';
    this.reason = reason;
  }
}

export type LazywaitBaseUrlFailure =
  | typeof LAZYWAIT_BASE_URL_NOT_CONFIGURED
  | typeof LAZYWAIT_BASE_URL_INVALID
  | typeof LAZYWAIT_BASE_URL_HOST_NOT_ALLOWED;

export type ResolvedBaseUrl =
  | { ok: true; baseUrl: string }
  | { ok: false; reason: LazywaitBaseUrlFailure };

/**
 * Resolve a configured Lazywait base URL, or fail. There is deliberately NO
 * fallback to `DEFAULT_BASE_URL` (see the note on that constant).
 *
 * Two distinct failures, both terminal and both before any request is built:
 * - absent / empty / whitespace-only -> `LAZYWAIT_BASE_URL_NOT_CONFIGURED`;
 * - present but not an absolute http(s) URL -> `LAZYWAIT_BASE_URL_INVALID`.
 *
 * A THIRD failure was added on 2026-09-14: present, well-formed and https, but
 * pointing at a host this integration is not allowed to contact ->
 * `LAZYWAIT_BASE_URL_HOST_NOT_ALLOWED`.
 *
 * This reverses what the previous revision of this comment said. It used to
 * read "it does NOT check the host, path or reachability, so it cannot reject a
 * legitimately reconfigured POS" — narrowness framed as a feature. The
 * 2026-09-13 audit showed what that narrowness cost: `base_url` is a DB column
 * an administrator edits in a browser, and `lazywaitFetch` attaches the live POS
 * Bearer token to whatever it names. Accepting any well-formed URL meant one
 * save could exfiltrate that token to an arbitrary host, or reach
 * 169.254.169.254. The host is now checked against an allowlist that covers
 * `lazywait.com` and its subdomains, which admits both the host in use today
 * and the production host a move would use — so the original concern, not
 * rejecting a legitimate reconfiguration, is still met. `https://apiv2-dev.lazywait
 * .com/v1`, the live value, is pinned as passing in `lazywait.test.ts`.
 *
 * The returned value is trimmed with trailing slashes stripped, exactly as
 * `lazywaitFetch` needs it. Note the trim is load-bearing and slightly more
 * permissive than the pre-2026-08-24 transport, which passed surrounding
 * whitespace straight into the request URL: `'  https://host  '` used to
 * produce a failed request and now resolves cleanly.
 */
export function resolveLazywaitBaseUrl(raw: unknown): ResolvedBaseUrl {
  if (raw == null) return { ok: false, reason: LAZYWAIT_BASE_URL_NOT_CONFIGURED };
  const trimmed = String(raw).trim();
  if (!trimmed) return { ok: false, reason: LAZYWAIT_BASE_URL_NOT_CONFIGURED };

  let parsed: URL;
  try {
    parsed = new URL(trimmed);
  } catch {
    return { ok: false, reason: LAZYWAIT_BASE_URL_INVALID };
  }

  // HTTPS ONLY. `http:` used to be accepted, which put the Bearer token on the
  // wire in cleartext for anyone on the path.
  if (parsed.protocol !== 'https:') {
    return { ok: false, reason: LAZYWAIT_BASE_URL_INVALID };
  }

  // THE HOST MUST BE ON AN ALLOWLIST, and this is the load-bearing check.
  //
  // `base_url` is a DB column an administrator edits in the browser
  // (`integration_settings.public_config`). `lazywaitFetch` attaches the live
  // POS Bearer token to every request built from it. Shape validation alone
  // therefore bought nothing: `https://collector.attacker.example/v1` is a
  // perfectly well-formed URL, and one save plus one "Pull catalog" would have
  // handed the token to whoever owns that host — the 2026-09-13 audit's finding
  // 2.2. The same field could reach link-local metadata endpoints
  // (169.254.169.254) and anything else inside the function's network.
  //
  // Note what this does NOT rely on: it is not a blocklist of bad hosts, which
  // can always be evaded (decimal IPs, redirects, DNS rebinding). It is a
  // positive list of the only hosts this integration is allowed to talk to.
  if (!isAllowedLazywaitHost(parsed.hostname)) {
    return { ok: false, reason: LAZYWAIT_BASE_URL_HOST_NOT_ALLOWED };
  }

  return { ok: true, baseUrl: trimmed.replace(/\/+$/, '') };
}

/**
 * Hosts this integration may contact.
 *
 * Defaults to `lazywait.com` and its subdomains, which covers both the host in
 * use today (`apiv2-dev.lazywait.com`, the live POS for this account) and the
 * `apiv2.lazywait.com` a production move would use — so this closes the hole
 * without breaking either.
 *
 * `LAZYWAIT_ALLOWED_HOSTS` (comma-separated) can extend it. Deliberately an
 * Edge Function environment variable rather than another DB column: changing it
 * requires a deploy, so it cannot be done from the admin console by whoever the
 * attacker is in the scenario above.
 */
export function isAllowedLazywaitHost(hostname: string): boolean {
  const host = hostname.trim().toLowerCase().replace(/\.$/, '');
  if (!host) return false;

  // An IP literal is never a legitimate POS host and is the SSRF shape.
  // Covers dotted-quad, bare decimal/hex (2130706433, 0x7f000001) and IPv6,
  // which `new URL()` hands back wrapped in brackets.
  if (/^\[?[0-9a-f:]*:[0-9a-f:.]*\]?$/i.test(host)) return false;
  if (/^[0-9.]+$/.test(host)) return false;
  if (/^(0x[0-9a-f]+|\d+)$/i.test(host)) return false;

  const env = (globalThis as { Deno?: { env?: { get(k: string): string | undefined } } }).Deno?.env;
  const extra = (env?.get('LAZYWAIT_ALLOWED_HOSTS') ?? '')
    .split(',')
    .map((h) => h.trim().toLowerCase())
    .filter(Boolean);

  const allowed = ['lazywait.com', ...extra];
  return allowed.some((a) => host === a || host.endsWith(`.${a}`));
}

// ---------------------------------------------------------------------------
// Error classification
// ---------------------------------------------------------------------------
export type LazywaitErrorKind = 'ok' | 'retryable' | 'terminal';

/**
 * Classify an HTTP result. 429 + 5xx + network = retryable; 401 INVALID_KEY and
 * 403 LICENSE_EXPIRED = terminal config/license errors (don't hammer); other 4xx
 * = terminal (bad payload/mapping). 2xx = ok.
 */
export function classifyLazywaitError(status: number, code?: string | null): {
  kind: LazywaitErrorKind;
  reason: string;
} {
  if (status >= 200 && status < 300) return { kind: 'ok', reason: 'ok' };
  if (status === 429) return { kind: 'retryable', reason: 'rate_limited' };
  if (status === 0) return { kind: 'retryable', reason: 'network_error' };
  if (status >= 500) return { kind: 'retryable', reason: `server_error_${status}` };
  if (status === 401) return { kind: 'terminal', reason: 'auth_invalid_key' };
  if (status === 403) return { kind: 'terminal', reason: code === 'LICENSE_EXPIRED' ? 'license_expired' : 'forbidden' };
  return { kind: 'terminal', reason: `client_error_${status}` };
}

// ---------------------------------------------------------------------------
// Create Order outcome classification (customer-confirmation safety)
// ---------------------------------------------------------------------------
/**
 * The ONLY outcomes that may be auto-retried are ones with EXPLICIT evidence the
 * Create Order was NOT processed. Everything else that did not cleanly confirm
 * is AMBIGUOUS (the POS may or may not hold the order) and — because Create
 * Order has no idempotency key — must NEVER be blindly resent.
 *
 *   ok         2xx + success:true + a usable order_ref  -> synced.
 *   safe_retry HTTP 429 (rate limited): the gateway rejected us before the POS
 *              saw it, so a resend cannot duplicate.      -> `failed`, parked for
 *              a manual resend by the database (20260813143000), customer told
 *              `pos_failed` (20261207120000).
 *              ALSO a connection that was provably never established
 *              (`neverConnected`: DNS failure, connection refused, TLS
 *              handshake rejected). No request byte was written, so the POS
 *              cannot hold the order. See `classifyConnectFailure`.
 *   ambiguous  timeout / dropped connection (status 0), 5xx, 2xx-without-ref,
 *              success:true-without-ref, malformed body   -> confirmation_required.
 *   terminal   401 / 403 / other 4xx: the request reached the POS and was
 *              definitively REJECTED (bad auth/license/payload). Known NOT
 *              created; a resend would fail identically.  -> final known failure.
 */
export type CreateOrderOutcomeKind = 'ok' | 'safe_retry' | 'ambiguous' | 'terminal';
export type PosConfirmationReason =
  | 'timeout' | 'connection' | 'missing_ref' | 'ambiguous_response' | 'provider_5xx';

export interface CreateOrderResultInput {
  status: number;                 // 0 = network/timeout (see lazywaitFetch)
  data?: unknown;                 // parsed provider body (may be malformed)
  error?: string | null;         // e.g. 'timeout' on AbortError
  /**
   * True only when `lazywaitFetch` PROVED the connection was never established
   * (see `classifyConnectFailure`). Absent/false for everything else, including
   * every failure it could not classify, which stays ambiguous.
   */
  neverConnected?: boolean;
}
export interface CreateOrderOutcome {
  kind: CreateOrderOutcomeKind;
  reason: string;                 // stable machine reason (safe to log)
  orderRef: string | null;        // present only when kind === 'ok'
  confirmationReason?: PosConfirmationReason; // set only when kind === 'ambiguous'
}

/** Pull a non-empty `order.order_ref` out of a provider body, or null. */
export function extractOrderRef(data: unknown): string | null {
  if (!data || typeof data !== 'object') return null;
  const order = (data as Record<string, unknown>).order;
  if (!order || typeof order !== 'object') return null;
  const ref = (order as Record<string, unknown>).order_ref;
  if (ref == null) return null;
  const s = String(ref).trim();
  return s.length ? s : null;
}

export function classifyCreateOrderResult(res: CreateOrderResultInput): CreateOrderOutcome {
  const status = res.status;
  const success = (res.data && typeof res.data === 'object')
    ? (res.data as Record<string, unknown>).success : undefined;
  const orderRef = extractOrderRef(res.data);

  if (status >= 200 && status < 300) {
    if (success === true && orderRef) return { kind: 'ok', reason: 'created', orderRef };
    // 2xx but no usable ref: the POS MAY have created it. Never resend.
    return {
      kind: 'ambiguous',
      reason: success === true ? 'created_without_ref' : 'unexpected_response',
      orderRef: null,
      confirmationReason: success === true ? 'missing_ref' : 'ambiguous_response',
    };
  }
  if (status === 429) return { kind: 'safe_retry', reason: 'rate_limited', orderRef: null };
  if (status === 0) {
    // A connection that was never established wrote nothing, so the POS cannot
    // hold this order: it is safe to retry, exactly like a 429. The timeout
    // check stays first — an abort can land after the request left, whatever
    // stage the connection reached, so it is never read as "never connected".
    if (res.neverConnected === true && res.error !== 'timeout') {
      return { kind: 'safe_retry', reason: 'connect_failed', orderRef: null };
    }
    // Any other network failure: the request may have reached the POS before we
    // lost the reply. Ambiguous — verify, never auto-resend.
    const isTimeout = res.error === 'timeout';
    return {
      kind: 'ambiguous',
      reason: isTimeout ? 'timeout' : 'network_error',
      orderRef: null,
      confirmationReason: isTimeout ? 'timeout' : 'connection',
    };
  }
  if (status >= 500) {
    // 5xx: the POS could have processed the order before failing. Ambiguous.
    return { kind: 'ambiguous', reason: `server_error_${status}`, orderRef: null, confirmationReason: 'provider_5xx' };
  }
  if (status === 401) return { kind: 'terminal', reason: 'auth_invalid_key', orderRef: null };
  if (status === 403) return { kind: 'terminal', reason: 'license_or_forbidden', orderRef: null };
  return { kind: 'terminal', reason: `client_error_${status}`, orderRef: null };
}

/**
 * Given how many Create Order attempts have COMPLETED (and the absolute window),
 * decide whether another attempt is allowed and when. Enforces BOTH the attempt
 * ceiling and the deadline. Mirrors the SQL helper public.pos_next_attempt_at.
 *
 * @param startedAtMs  pos_sync_started_at in epoch ms (first eligibility).
 * @param completedAttempts  sync_attempt_count AFTER the attempt that just ran.
 * @param deadlineMs  pos_sync_deadline_at in epoch ms, or null.
 */
export function computePosNextAttempt(
  startedAtMs: number,
  completedAttempts: number,
  deadlineMs: number | null,
): { final: boolean; nextAttemptAtMs?: number } {
  if (completedAttempts >= MAX_POS_ATTEMPTS) return { final: true };
  const offsetMin = POS_RETRY_OFFSETS_MIN[completedAttempts] ?? POS_RETRY_OFFSETS_MIN[POS_RETRY_OFFSETS_MIN.length - 1];
  const candidate = startedAtMs + offsetMin * 60_000;
  if (deadlineMs != null && candidate > deadlineMs) return { final: true };
  return { final: false, nextAttemptAtMs: candidate };
}

// ---------------------------------------------------------------------------
// Create Order payload mapping (pickup + delivery)
//
// Grounded in the owner-supplied Lazywait Create Order contract of 2026-08-24,
// read from the DEV host `apiv2-dev.lazywait.com`.
//
// CORRECTION (2026-08-24): this block used to add "field-level parity with the
// production host we actually POST to is UNVERIFIED". That clause was false. We
// do NOT post to `apiv2.lazywait.com`: `integration_settings.public_config
// .base_url` for `provider_type='lazywait'` has been
// `https://apiv2-dev.lazywait.com/v1` since 2026-07-24, and the owner confirmed
// on 2026-08-24 that the dev host IS the real POS for this branch — every
// pickup order that has synced went there, correctly. The contract therefore
// describes the exact host we post to, which makes it MORE directly
// applicable, not less. Nothing about the mapping below changed; only the
// claim about it did. See docs/LAZYWAIT.md.
//
// That document states only `client_id`, `branch_id` and a non-empty
// `order_items` are required and everything else is optional, and that the
// identity fields (order_ref/order_id/order_number/order_date) are generated
// server-side. DELIVERY was enabled on 2026-08-27 using only fields that
// document confirms — see buildCreateOrderPayload for what is and is not
// sent. SM-2026-000059 was the first delivery order the POS accepted
// (ticket #3, first attempt, no retries).
// ---------------------------------------------------------------------------

/**
 * One add-on line on an order item — `order_item_modifiers` joined to
 * `modifiers.lazywait_addon_id`.
 *
 * Contract shape: `{ addon_id, names{en,ar}, price, quantity,
 * is_included_in_custom_addons }`. We do not send
 * `is_included_in_custom_addons`: nothing in our data model says whether a
 * modifier arrived through a custom-addons group, and the contract makes the
 * field optional. We do NOT send `addons_group_id` either — it appears in the
 * catalog add-on-GROUP endpoints, but it is not part of the order add-on object
 * in the contract, so the earlier assumption that Create Order accepts it was
 * wrong and has been removed.
 */
export interface CreateOrderAddonInput {
  addonId: string | null;      // -> addon_id  (modifiers.lazywait_addon_id)
  nameEn: string;              // -> names.en
  nameAr?: string | null;      // -> names.ar
  /** Server-trusted snapshot price (order_item_modifiers.price), VAT-inclusive. */
  price?: number | null;
  quantity?: number;           // we have no per-add-on quantity column; defaults to 1
}

export interface CreateOrderItemInput {
  menuItemId: string | null;   // products.lazywait_item_id
  name: string;                // server-trusted item name
  nameAr?: string | null;      // order_items.name_ar -> names.ar
  quantity: number;
  /**
   * Server-trusted, VAT-INCLUSIVE unit price as stored on `order_items` — which
   * by construction ALREADY INCLUDES every selected modifier's price
   * (`place_order`: `v_unit_price := product.price + Σ modifier.price`).
   *
   * When `addons` are present the serializer subtracts them back out, so the
   * emitted `price` is the bare item price and
   * `price + Σ(addon.price × addon.quantity) === unitPrice` exactly. See
   * `serializeCreateOrderItem` for why that decomposition is mandatory.
   */
  unitPrice: number;
  menuCategoryId?: string | null;  // categories.lazywait_category_id -> menu_category_id
  priceId?: string | null;         // products.lazywait_price_id     -> price_id
  note?: string | null;            // order_items.note               -> details
  addons?: CreateOrderAddonInput[];
}

export interface CreateOrderInput {
  clientId: string;
  branchId: string | null;     // branches.lazywait_branch_id
  orderType: 'pickup' | 'delivery' | string;
  customerName: string;
  items: CreateOrderItemInput[];
  /**
   * orders.order_number, sent as `metadata.app_order_number` so a ticket whose
   * reply never reached us can be found by our own number. Lazywait stores
   * `metadata` as given (read back 2026-12-31); nothing prints it.
   */
  appOrderNumber?: string | null;
  /** orders.notes — the order-level kitchen note. Contract field: `order_details`. */
  orderDetails?: string | null;
  /** profiles.lazywait_customer_id — the CRM link. Contract field: `customer_id`. */
  customerId?: string | null;
  /**
   * Raw stored customer phone. Split into `customer_cell` (local subscriber
   * number) + `country_code` by `splitPhoneForPos` — the contract keeps them
   * apart, so E.164 must NEVER be sent in `customer_cell`.
   */
  customerPhone?: string | null;
  /**
   * Contract field `is_paid`. Supported here, but the live worker deliberately
   * does not set it: telling a cashier an order needs no cash is a financial
   * signal, and payment work is frozen (CLAUDE.md §6). Wiring it is a separate
   * owner decision.
   */
  isPaid?: boolean;
  /**
   * `orders.address_snapshot` — the delivery destination. Required for a
   * delivery order and ignored for pickup.
   *
   * Its `latitude`/`longitude` go in `location` and `metadata.address.location`
   * (see `deliveryPoint`).
   */
  deliveryAddress?: DeliveryAddressInput | string | null;
  /**
   * Order-level money. When omitted the ticket prints `0.00` for subtotal, VAT
   * and total — which is what every ticket did before 2026-08-27, and what made
   * a 28.00 cash order unreadable to the driver.
   */
  money?: CreateOrderMoneyInput | null;
  /**
   * The VAT rate our VAT-inclusive prices contain (`app_settings.vat_percentage`,
   * 15). When set, every price on the ticket except `total` and `tax` is sent
   * WITHOUT VAT, which is how the production POS stores money. See `netOfVat`.
   */
  vatPercentage?: number | null;
}

/**
 * Order-level money for the ticket, taken **verbatim** from the order snapshot.
 *
 * Every field is a stored column, never a recomputation: `subtotal`,
 * `vat_amount`, `total`, `delivery_fee` and the three discount columns are what
 * `compute_order_snapshot` already decided and what the customer's own receipt
 * shows. Copying them means the ticket cannot disagree with what was charged,
 * and there is no new rounding anywhere in this path.
 *
 * **Everything here is VAT-INCLUSIVE**, because our prices are; the builder takes
 * the VAT out of `subtotal`, `discount` and `deliveryFee` when it is given the
 * rate (`CreateOrderInput.vatPercentage`). `tax` is the VAT
 * *contained within* `total`, not an amount to be added to it — for a 28.00
 * order, `total` 28.00 and `tax` 3.65. The printed template already says
 * "Total includes VAT", which is the same convention.
 */
export interface CreateOrderMoneyInput {
  /** `orders.subtotal` — the lines before discounts, VAT-inclusive. */
  subtotal: number;
  /** Every discount summed: coupon + loyalty + comp. */
  discount?: number | null;
  /** `orders.vat_amount` — the VAT CONTAINED WITHIN `total`. */
  tax?: number | null;
  /** `orders.total` — what the customer actually pays. The number that matters. */
  total: number;
  /** `orders.delivery_fee`. Only meaningful on a delivery order. */
  deliveryFee?: number | null;
}

/** The subset of `orders.address_snapshot` that can be written to a ticket. */
export interface DeliveryAddressInput {
  label?: string | null;
  description?: string | null;
  national_short_address?: string | null;
  latitude?: number | string | null;
  longitude?: number | string | null;
}

export type BuildResult =
  | { ok: true; payload: Record<string, unknown> }
  | { ok: false; blockedReason: string };

/**
 * Prefix for the destination inside `order_details`.
 *
 * WHY THE ADDRESS IS WRITTEN TWICE. `delivery_address` is a confirmed contract
 * field, but nothing confirms the POS *renders* it — that is Q8, and no API
 * response can answer it. A ticket that reaches the kitchen without a
 * destination is the worst outcome available here: the food gets made and
 * nobody knows where it goes. `order_details` is the note field the branch
 * already reads, so putting the address there too costs one line and removes
 * that failure mode. If a real ticket shows `delivery_address` rendered, this
 * duplication can be dropped then — on evidence, not in advance.
 *
 * ARABIC ONLY since 2026-12-27 (owner decision, from a printed invoice). The
 * bilingual form `التوصيل إلى / DELIVER TO` printed as `TO DELIVER / التوصيل إلى`:
 * the receipt lays mixed Arabic and Latin text out in the wrong order.
 */
export const DELIVERY_TICKET_PREFIX = 'عنوان التوصيل';

/**
 * The label in front of the CUSTOMER'S OWN note on the ticket (F-X10-001).
 *
 * `order_details` is one string made of up to two parts joined by an em dash:
 * the system's delivery line and the customer's note. (A third, the
 * complimentary line on a comped order, was removed on 2026-12-28 at the owner's
 * request.) Until the note carried its own label, a note of
 * `عنوان التوصيل: <somewhere else>` printed exactly like the
 * system's own line, and only the customer's own order is affected, but the cost
 * lands on a branch collecting cash on delivery. A label does not stop a customer
 * typing those words; it makes the line say who wrote them, which is what the
 * cashier reading quickly needs. The per-item `details` gets the same label
 * whenever the note follows modifier choices the system wrote.
 */
export const CUSTOMER_NOTE_LABEL = 'ملاحظة العميل / CUSTOMER NOTE';

/** `<label>: <note>`, or null for no note. */
function labelCustomerNote(note: string | null): string | null {
  return note ? `${CUSTOMER_NOTE_LABEL}: ${note}` : null;
}

/**
 * One human-readable destination line from the address snapshot.
 *
 * Returns null when nothing usable is present, which is what makes
 * `missing_delivery_address` a block rather than a destination-less ticket.
 */
export function formatDeliveryAddress(
  addr: DeliveryAddressInput | string | null | undefined,
): string | null {
  if (!addr) return null;
  // A caller that already holds one composed line (the typed client) passes a
  // string; the worker passes the raw snapshot.
  if (typeof addr === 'string') {
    const one = addr.trim();
    return one.length > 0 ? one : null;
  }
  // Label first (what the customer calls the place), then the national short
  // address (the precise, driver-usable code), then free-text directions.
  //
  // DEDUPED, because nothing stops a customer saving the same text as both the
  // label and the directions — and SM-2026-000059, the first delivery order to
  // reach the POS, did exactly that. Its line composed as `X · X` for one
  // address, and because that line is repeated into `order_details` (see
  // DELIVERY_TICKET_PREFIX) the ticket carried the address FOUR times. The real
  // value is not quoted here: it is a customer's home (CLAUDE.md §9). Compare
  // case-insensitively on the trimmed value; keep the first occurrence, and
  // keep its original casing.
  const parts: string[] = [];
  const seen = new Set<string>();
  for (const raw of [addr.label, addr.national_short_address, addr.description]) {
    const v = raw == null ? '' : String(raw).trim();
    if (!v) continue;
    const key = v.toLowerCase();
    if (seen.has(key)) continue;
    seen.add(key);
    parts.push(v);
  }
  if (!parts.length) return null;
  return parts.join(' · ');
}

/**
 * The point the customer picked, or null without a usable one (owner request,
 * 2026-12-29: drivers need the location).
 *
 * WHERE THE FIELD COMES FROM. Create Order's description names no location
 * field. A delivery order from Lazywait's own app, read back through
 * `GET /pos/order` on 2026-12-30, holds the point twice: `location` and
 * `metadata.address.location`, both `{ latitude, longitude }`. Its drivers' app
 * shows the home icon and the distance for that order, and showed neither for
 * ours, even with a Google Maps link typed into the address.
 */
export function deliveryPoint(
  addr: DeliveryAddressInput | string | null | undefined,
): { latitude: number; longitude: number } | null {
  if (!addr || typeof addr === 'string') return null;
  // Number(null) and Number('') are 0, which is a real coordinate.
  const coord = (v: unknown, limit: number): number | null => {
    if (v == null || String(v).trim() === '') return null;
    const n = Number(v);
    return Number.isFinite(n) && Math.abs(n) <= limit ? n : null;
  };
  const latitude = coord(addr.latitude, 90);
  const longitude = coord(addr.longitude, 180);
  if (latitude == null || longitude == null || (latitude === 0 && longitude === 0)) return null;
  return { latitude, longitude };
}

function trimToNull(v: string | null | undefined): string | null {
  if (v == null) return null;
  const s = String(v).trim();
  return s.length ? s : null;
}

/** Decimals kept on a line price sent without VAT. */
const LINE_DECIMALS = 4;

/**
 * A VAT-inclusive amount without its VAT, at the given precision.
 *
 * WHY. The production POS (`apiv2.lazywait.com`, in use since 2026-12-27) adds
 * VAT to every line it prints. The first order sent there, SM-2026-000120, was a
 * 1.00 Ketchup sent at `price` 1.00: the receipt printed the line as 1.15 above
 * a total of 1.00. Orders made on the tills and by Lazywait's own web ordering
 * hold `unit_price`, `subtotal` and `discount` without VAT, and only `total`
 * with it (41.00 = 35.65 + 5.35), so that is the convention to follow.
 *
 * Lines keep four decimals so that adding the VAT back gives the menu price
 * (13.04 x 1.15 is 14.996; 13.0435 x 1.15 is 15.00).
 *
 * No rate, or a rate that is not a positive number, returns the amount as it is.
 */
export function netOfVat(gross: number, vatPercentage: number | null | undefined, decimals: number): number {
  const rate = Number(vatPercentage ?? 0);
  const net = Number.isFinite(rate) && rate > 0 ? gross / (1 + rate / 100) : gross;
  const f = 10 ** decimals;
  return Math.round((net + Number.EPSILON) * f) / f;
}

/** Total money carried by an item's add-on lines (round2 per line, then summed). */
function addonsTotal(addons: CreateOrderAddonInput[]): number {
  return addons.reduce(
    (sum, a) => sum + round2(Number(a.price ?? 0)) * Math.max(1, Number(a.quantity ?? 1)),
    0,
  );
}

/**
 * An add-on line may only be sent as a contract `addons[]` entry when it carries
 * a real `modifiers.lazywait_addon_id`. Anything else (null, undefined, '') is
 * UNMAPPED and is described in the item's `details` text instead.
 */
function isMappedAddon(a: CreateOrderAddonInput): boolean {
  return typeof a.addonId === 'string' && a.addonId.length > 0;
}

/** Split an item's add-on lines into the ones we can send and the ones we cannot. */
function partitionAddons(
  addons: CreateOrderAddonInput[],
): { mapped: CreateOrderAddonInput[]; unmapped: CreateOrderAddonInput[] } {
  const mapped: CreateOrderAddonInput[] = [];
  const unmapped: CreateOrderAddonInput[] = [];
  for (const a of addons) (isMappedAddon(a) ? mapped : unmapped).push(a);
  return { mapped, unmapped };
}

/**
 * Compose an item's `details` string from its kitchen note and any UNMAPPED
 * modifiers.
 *
 * A modifier with no `lazywait_addon_id` has nowhere to go in the contract's
 * `addons[]`, but the kitchen still has to see the customer's choice — a
 * "Volcano" burger cooked mild is a wrong order. So the choice is written into
 * the same free-text field the note uses, and its money stays inside the item
 * `price` (which is exactly what the pre-add-on worker did in Production).
 *
 * Shape: `"Volcano ×2, Extra Hot — No onions"` — choices joined by `', '`, then
 * the note after an em dash. Either half alone is emitted alone; a line with
 * neither returns null so the caller can OMIT the key.
 */
export function composeItemDetails(
  note: string | null | undefined,
  unmappedAddons: CreateOrderAddonInput[],
): string | null {
  const choices = unmappedAddons
    .map((a) => {
      // Arabic-only modifiers exist; fall back rather than print nothing.
      const name = trimToNull(a.nameEn) ?? trimToNull(a.nameAr);
      if (!name) return null;
      const quantity = Math.max(1, Number(a.quantity ?? 1));
      return quantity > 1 ? `${name} ×${quantity}` : name;
    })
    .filter((s): s is string => s !== null)
    .join(', ');
  const trimmedNote = trimToNull(note);
  // Labelled only where something the SYSTEM wrote precedes it: a note alone has
  // nothing to be mistaken for (F-X10-001).
  if (choices && trimmedNote) return `${choices} — ${labelCustomerNote(trimmedNote)}`;
  return choices || trimmedNote;
}

/**
 * Split a stored phone into the two fields the contract wants:
 * `customer_cell` = the LOCAL subscriber number ("541234567") and
 * `country_code` = the dialling prefix ("+966") — NOT one E.164 string.
 *
 * Only Saudi numbers are split. For anything else we return null and send
 * neither field: guessing where a foreign country code ends would put a
 * wrong number in front of a branch, which is worse than sending none.
 */
export function splitPhoneForPos(
  phone: string | null | undefined,
): { countryCode: string; cell: string } | null {
  const e164 = normalizePhone(phone);
  if (!e164 || !e164.startsWith('+966')) return null;
  const local = e164.slice(4).replace(/^0+/, '');
  if (!/^\d{6,12}$/.test(local)) return null;
  return { countryCode: '+966', cell: local };
}

/**
 * Serialize ONE order item into the contract's order_items element.
 *
 * `name` is sent ALONGSIDE `names{en,ar}`, not replaced by it. `name` is not in
 * the documented contract at all, yet pickup sync has worked in Production with
 * it since the integration went live — which is evidence the API tolerates
 * undocumented fields, and no evidence at all that dropping `name` is safe. If a
 * later Production check shows the POS reads `names`, `name` can go then.
 *
 * MONEY — why `price` is decomposed. `unitPrice` already contains the modifier
 * prices (`place_order` adds them into `order_items.unit_price`). The contract's
 * own example sums the add-on prices into the order: item `price` 25 + addon
 * `price` 5 = `subtotal` 30. So emitting the modifier-inclusive unit price AND
 * the add-on lines would charge the add-ons twice on the POS ticket. We
 * therefore emit the bare item price and let the add-on lines carry their own
 * money, which leaves the line's implied total exactly what it is today.
 *
 * MAPPED vs UNMAPPED modifiers. Only a modifier carrying a real
 * `lazywait_addon_id` can become an `addons[]` entry, and ONLY those are
 * subtracted out of `price`. A modifier with no mapping is folded into
 * `details` and its money stays inside `price` — which is precisely what the
 * pre-add-on worker sent, so the ticket's implied total is unchanged either
 * way: `price + Σ(mapped addon.price × quantity) === unitPrice`.
 *
 * With `vatPercentage`, the item price and each add-on price are then sent
 * without VAT (`netOfVat`), so the same sum holds before VAT.
 */
export function serializeCreateOrderItem(
  it: CreateOrderItemInput, vatPercentage?: number | null,
): Record<string, unknown> {
  const { mapped, unmapped } = partitionAddons(it.addons ?? []);
  const names: Record<string, string> = {};
  const nameEn = trimToNull(it.name);
  const nameAr = trimToNull(it.nameAr);
  if (nameEn) names.en = nameEn;
  if (nameAr) names.ar = nameAr;

  const item: Record<string, unknown> = {
    menu_item_id: it.menuItemId,
    // Undocumented but Production-proven — kept in addition to `names`.
    name: it.name,
    names,
    quantity: it.quantity,
    // Server-trusted, MAPPED add-ons subtracted back out (see
    // above). An unmapped modifier's money stays here, where it already is.
    // The Lazywait response total is NOT trusted.
    price: netOfVat(round2(round2(it.unitPrice) - addonsTotal(mapped)), vatPercentage, LINE_DECIMALS),
  };
  if (it.menuCategoryId != null && String(it.menuCategoryId) !== '') {
    item.menu_category_id = it.menuCategoryId;
  }
  if (it.priceId != null && String(it.priceId) !== '') item.price_id = it.priceId;

  // Per-item kitchen note PLUS any unmapped modifier. The key is OMITTED (not
  // null) when there is neither, matching every other optional field here.
  const details = composeItemDetails(it.note, unmapped);
  if (details) item.details = details;

  if (mapped.length) {
    item.addons = mapped.map((a) => {
      const addonNames: Record<string, string> = {};
      const addonEn = trimToNull(a.nameEn);
      const addonAr = trimToNull(a.nameAr);
      if (addonEn) addonNames.en = addonEn;
      if (addonAr) addonNames.ar = addonAr;
      const addon: Record<string, unknown> = {
        addon_id: a.addonId,
        // Same rationale as the item-level `name`; removable at the same check.
        name: a.nameEn,
        names: addonNames,
        quantity: Math.max(1, Number(a.quantity ?? 1)),
      };
      if (a.price != null) addon.price = netOfVat(round2(a.price), vatPercentage, LINE_DECIMALS);
      return addon;
    });
  }
  return item;
}

/**
 * The name a POS ticket should show for one line: the product, plus the chosen
 * tier when there is one.
 *
 * Evidence this exists for: on 2026-08-26, ticket #2 / invoice 19 printed
 * "Chicken Wings" for a line ordered as صغير, even though the payload carried
 * the correct `price_id` (`20005a3e…` = Small, straight from Lazywait's own
 * catalog). The POS renders the `name`/`names` we send rather than resolving
 * `price_id` into a label, so the tier has to be IN the name or it never
 * reaches the kitchen. A ticket that cannot distinguish a 7.00 Small from a
 * 13.00 Large is a wrong order waiting to happen.
 *
 * Deliberately mirrors `orderLineLabel` in the app (`utils/format.ts`),
 * separator and all, INCLUDING its rule that a tier merely repeating the
 * product name is dropped — a "Cola" whose only tier is "Cola" must not print
 * as "Cola — Cola". Receipt and ticket therefore read identically.
 *
 * Pure and null-safe: `variant_name_*` are the snapshots `place_order` writes
 * onto the line, so the ticket keeps naming the tier the customer actually
 * bought even after the catalog changes.
 */
export function posLineName(
  base: string | null | undefined,
  tier: string | null | undefined,
): string {
  const b = (base ?? '').trim();
  const t = (tier ?? '').trim();
  if (!t || t === b) return b;
  return b ? `${b} — ${t}` : t;
}

/**
 * Column list the sync worker selects from `order_items` to build a Create
 * Order body. Kept here, next to the mapper that consumes it, so the query and
 * the mapping cannot drift apart — before the 2026-08-24 contract the worker
 * selected only name/quantity/unit_price/lazywait_item_id, and the add-on,
 * category and price mappings were simply unreachable from the worker.
 */
export const ORDER_ITEM_SELECT =
  'id, name_en, name_ar, note, quantity, unit_price, product_id, variant_id,'
  + ' variant_name_en, variant_name_ar,'
  + ' products(lazywait_item_id, lazywait_price_id, categories(lazywait_category_id)),'
  + ' product_variants(lazywait_price_id),'
  + ' order_item_modifiers(modifier_id, name_en, name_ar, price, modifiers(lazywait_addon_id))';

/**
 * Map rows returned by `ORDER_ITEM_SELECT` onto Create Order items.
 *
 * PURE, so the join that feeds the POS ticket is unit-testable without a
 * database. An unmapped modifier produces `addonId: null`, which the serializer
 * folds into the item's `details` text — never a silently dropped add-on, and
 * never money that disappears off the line.
 */
export function mapOrderItemRows(rows: Array<Record<string, unknown>>): CreateOrderItemInput[] {
  return rows.map((it) => {
    const product = it.products as {
      lazywait_item_id?: string | null;
      lazywait_price_id?: string | null;
      categories?: { lazywait_category_id?: string | null } | null;
    } | null;
    // The TIER the customer chose, when the product has tiers. Its price id is
    // the one Lazywait needs: `products.lazywait_price_id` names only the
    // cheapest tier, so a Large would have been ticketed as a Small.
    const variant = it.product_variants as { lazywait_price_id?: string | null } | null;
    const modifiers = (it.order_item_modifiers ?? []) as Array<Record<string, unknown>>;
    return {
      menuItemId: product?.lazywait_item_id ?? null,
      // Tier folded into the name — the POS shows what we send, not what
      // `price_id` resolves to. See `posLineName`.
      name: posLineName(String(it.name_en ?? 'Item'), it.variant_name_en as string | null)
        || String(it.name_en ?? 'Item'),
      nameAr: posLineName(it.name_ar as string | null, it.variant_name_ar as string | null) || null,
      quantity: Number(it.quantity ?? 1),
      // VAT-inclusive AND modifier-inclusive; the serializer subtracts the
      // add-on lines back out so the POS cannot charge them twice.
      unitPrice: Number(it.unit_price ?? 0),
      menuCategoryId: product?.categories?.lazywait_category_id ?? null,
      // Variant first, product second. The fallback keeps a pre-variant line
      // (and any untiered product) syncing exactly as it does today.
      priceId: variant?.lazywait_price_id ?? product?.lazywait_price_id ?? null,
      note: (it.note as string | null) ?? null,
      addons: modifiers.map((m) => ({
        addonId: (m.modifiers as { lazywait_addon_id?: string | null } | null)?.lazywait_addon_id ?? null,
        nameEn: String(m.name_en ?? 'Option'),
        nameAr: (m.name_ar as string | null) ?? null,
        price: Number(m.price ?? 0),
      })),
    };
  });
}

/**
 * Build the Create Order body.
 *
 * DELIVERY, enabled 2026-08-27 — using only fields the contract confirms.
 *
 * It had been blocked since the integration was written, on the reasoning that
 * the contract documents a pickup order and says nothing about delivery. That
 * was too cautious, and a real customer order (SM-2026-000057) died silently
 * because of it. Re-reading the contract and the vendor's own request sample:
 *
 *   * only `client_id`, `branch_id` and a non-empty `order_items` are REQUIRED;
 *     every other field is optional;
 *   * `delivery_address` is a confirmed top-level string;
 *   * `order_deliveries[]` is sent EMPTY on the vendor's own PICKUP sample,
 *     next to `order_payments[]`, `order_discounts[]` and `order_taxes[]` —
 *     POS-side collections the caller does not populate. It is not a required
 *     part of a delivery order, so nothing here invents an element for it.
 *
 * What is still unconfirmed is narrow: whether `order_type` accepts the literal
 * `"delivery"`. It is one string, the endpoint has proven lenient about shape
 * (our body is flat while the vendor's sample is wrapped in `{ order: … }`, and
 * pickup has synced in Production for weeks), and a rejection is recorded as a
 * normal sync failure with the API's own message — which is a better answer
 * than a hypothetical.
 *
 * Money is sent as of 2026-08-27, for pickup and delivery alike, copied verbatim
 * from the order snapshot — see the money note below for what ticket #3 proved
 * and what is still deliberately withheld (`tax_percentage`, `is_paid`).
 *
 * Returns a blockedReason instead of throwing so the worker can record it.
 */
export function buildCreateOrderPayload(input: CreateOrderInput): BuildResult {
  const isDelivery = input.orderType === 'delivery';
  // `public.order_type` is exactly ('pickup','delivery'). Anything else is a
  // value this builder has never seen, so it blocks rather than guessing.
  if (input.orderType !== 'pickup' && !isDelivery) {
    return { ok: false, blockedReason: 'unsupported_order_type' };
  }

  // A delivery ticket with no destination is worse than no ticket: the food is
  // made and nobody knows where it goes. Block instead.
  let deliveryAddress: string | null = null;
  if (isDelivery) {
    deliveryAddress = formatDeliveryAddress(input.deliveryAddress);
    if (!deliveryAddress) {
      return { ok: false, blockedReason: 'missing_delivery_address' };
    }
  }
  if (!input.branchId) return { ok: false, blockedReason: 'missing_branch_mapping' };
  if (!input.items.length) return { ok: false, blockedReason: 'no_items' };
  if (input.items.some((it) => !it.menuItemId)) {
    return { ok: false, blockedReason: 'missing_item_mapping' };
  }
  // An add-on line without a mapped addon_id is NOT a blocker. It is folded into
  // the item's `details` and its money is left inside `price` — the kitchen sees
  // the choice and the line is charged exactly what the customer paid. Blocking
  // here (as this builder briefly did) would strand every order carrying one of
  // the three unmapped "Heat Level" modifiers, which have no Lazywait add-on to
  // map to at all. See docs/LAZYWAIT.md.
  //
  // Defensive: the MAPPED add-on prices are the same snapshots that were added
  // into unit_price, so this cannot go negative on well-formed data. If it ever
  // does, the decomposition is unsafe and we refuse rather than post a wrong
  // price. Unmapped add-ons are never subtracted, so they cannot trip it.
  if (input.items.some((it) => {
    const { mapped } = partitionAddons(it.addons ?? []);
    return round2(it.unitPrice) - addonsTotal(mapped) < -0.005;
  })) {
    return { ok: false, blockedReason: 'addon_price_exceeds_item_price' };
  }

  const payload: Record<string, unknown> = {
    client_id: input.clientId,
    branch_id: input.branchId,
    order_type: isDelivery ? 'delivery' : 'pickup',
    order_items: input.items.map((it) => serializeCreateOrderItem(it, input.vatPercentage)),
    customer_name: input.customerName || 'Guest',
    source: SOURCE,
  };

  // Order-level kitchen note (orders.notes), after the delivery line if any.
  //
  // A comped order adds nothing here (owner, 2026-12-28: the complimentary line
  // is off the invoice). Its discount and its 0.00 total say it is free.
  const orderNote = trimToNull(input.orderDetails);
  const orderDetails = [
    // Duplicated from `delivery_address` on purpose — see DELIVERY_TICKET_PREFIX.
    deliveryAddress ? `${DELIVERY_TICKET_PREFIX}: ${deliveryAddress}` : null,
    // Always labelled, even alone: a customer's words must not look like the
    // system's own line on a pickup ticket either (F-X10-001).
    labelCustomerNote(orderNote),
  ].filter(Boolean).join(' — ');
  if (orderDetails) payload.order_details = orderDetails;

  // The confirmed contract field. Sent in ADDITION to the note line above.
  if (deliveryAddress) {
    payload.delivery_address = deliveryAddress;
    const point = deliveryPoint(input.deliveryAddress);
    // Neither field is documented for Create Order, so the worker drops both
    // and sends the order again if the POS refuses them.
    if (point) {
      payload.location = point;
      payload.metadata = { address: { line1: deliveryAddress, location: point } };
    }
  }

  const appOrderNumber = trimToNull(input.appOrderNumber);
  if (appOrderNumber) {
    payload.metadata = { ...(payload.metadata as Record<string, unknown> | undefined), app_order_number: appOrderNumber };
  }

  // CRM link.
  if (input.customerId != null && String(input.customerId) !== '') {
    payload.customer_id = input.customerId;
  }

  // Phone: local subscriber number and dialling prefix are SEPARATE fields.
  const phone = splitPhoneForPos(input.customerPhone);
  if (phone) {
    payload.customer_cell = phone.cell;
    payload.country_code = phone.countryCode;
  }

  if (typeof input.isPaid === 'boolean') payload.is_paid = input.isPaid;

  // ---- MONEY (Q9, answered by a printed ticket on 2026-08-27) -------------
  //
  // Until this was wired, no money field was sent at all, and ticket #3 printed
  // `Subtotal 0.00 / VAT 0.00 / Total 0.00` for a CASH order really worth 28.00.
  // A driver reading that has no idea what to collect. It was never a delivery
  // bug — pickup sent nothing either — but delivery made it dangerous, because
  // the food leaves the building.
  //
  // WHAT THE TICKET SETTLED. The contract's example computes
  // `total = subtotal × 1.15`, tax added on top, while our prices are
  // VAT-inclusive; the open question was whether the POS COMPUTES or DISPLAYS.
  // Ticket #3 answers it: we sent no money and it printed 0.00 for all three. A
  // POS that computed a subtotal from the lines would have printed 28.00, since
  // the lines were there at 23.00 and 5.00. **It displays what it is given.**
  //
  // So `total` and `tax` are copied VERBATIM from the order snapshot: they are the
  // numbers on the customer's receipt, so the ticket cannot disagree with what
  // was charged. `subtotal`, `discount` and the delivery fee are snapshot values
  // too, sent without their VAT when the caller gives the rate (`netOfVat`).
  //
  // `tax` is the VAT CONTAINED WITHIN `total`, not an amount added to it. The
  // printed template already says "Total includes VAT".
  //
  // `tax_percentage` is deliberately NOT sent. It is optional, the explicit
  // `tax` amount carries the same information, and a percentage is exactly the
  // kind of field that could invite the POS to recompute `subtotal × 1.15` and
  // print 32.20 on a 28.00 order. Adding an unknown trigger to a customer-facing
  // money figure is not worth the tidiness.
  //
  // Changed 2026-12-27: line prices are sent WITHOUT VAT. The production POS adds
  // it when it prints, so a VAT-inclusive line printed 15% too high.
  //
  // `is_paid` is sent only when the caller passes `isPaid` (below). The sync
  // worker passes it for a card order whose payment is certain (owner decision
  // 2026-11-19, `lazywait-sync/index.ts` and `posPaidFlag.ts`). Telling a cashier
  // what an order is worth is not the same as telling the POS it has been paid.
  if (input.money) {
    const m = input.money;
    // subtotal and total are ALWAYS sent when money is supplied, including a
    // 0.00 total: on a comped order the discount and `Total 0.00` are the only
    // things telling the cashier there is nothing to collect.
    payload.subtotal = netOfVat(Number(m.subtotal ?? 0), input.vatPercentage, 2);
    payload.total = round2(Number(m.total ?? 0));
    // The rest are omitted when zero, matching every other optional field here:
    // a 0.00 VAT line on a comped ticket is noise, not information.
    const discount = netOfVat(Number(m.discount ?? 0), input.vatPercentage, 2);
    if (discount > 0) payload.discount = discount;
    const tax = round2(Number(m.tax ?? 0));
    if (tax > 0) payload.tax = tax;
    // Contract field is `order_delivery_fee`, NOT `delivery_fee`, and it is
    // meaningless on a pickup ticket.
    const fee = netOfVat(Number(m.deliveryFee ?? 0), input.vatPercentage, 2);
    if (isDelivery && fee > 0) payload.order_delivery_fee = fee;
  }

  return { ok: true, payload };
}

export function round2(n: number): number {
  return Math.round((Number(n) + Number.EPSILON) * 100) / 100;
}

/**
 * Decide whether the worker may (re-)POST Create Order for a claimed order.
 * Create Order has NO idempotency key, so once we hold a Lazywait `order_ref`
 * the POS ticket already exists — re-sending would duplicate it. If a ref is
 * present the caller must finalize as 'synced' WITHOUT re-POSTing. Returns
 * false when a ref is already stored, true only for genuinely un-created orders.
 */
export function shouldResendCreateOrder(order: { lazywait_ref?: string | null }): boolean {
  return !order.lazywait_ref;
}

// ---------------------------------------------------------------------------
// Webhook signature (HMAC-SHA256 hex)
// ---------------------------------------------------------------------------
export async function hmacSha256Hex(message: string, secret: string): Promise<string> {
  const key = await crypto.subtle.importKey(
    'raw', enc.encode(secret), { name: 'HMAC', hash: 'SHA-256' }, false, ['sign'],
  );
  const sig = await crypto.subtle.sign('HMAC', key, enc.encode(message));
  return [...new Uint8Array(sig)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

/**
 * Verify the X-LazyWait-Signature header. Lazywait's documented check hashes
 * `JSON.stringify(body)`; a proxy may deliver the raw body with different
 * whitespace, so we accept a match against ANY of the provided candidate
 * strings (typically the raw body and the re-serialized JSON).
 */
export async function verifyWebhookSignature(
  candidates: string[], signature: string | null, secret: string,
): Promise<boolean> {
  if (!signature || !secret) return false;
  for (const c of candidates) {
    const expected = await hmacSha256Hex(c, secret);
    if (timingSafeEqual(signature.toLowerCase(), expected)) return true;
  }
  return false;
}

// ---------------------------------------------------------------------------
// Backoff
// ---------------------------------------------------------------------------
/**
 * Exponential backoff with jitter. `attempt` is the new (1-based) attempt count.
 * 30s, 60s, 120s … capped at 1h, ±20% jitter. `rand` is injectable for tests.
 */
export function computeBackoffMs(attempt: number, rand: () => number = Math.random): number {
  const base = 30_000;
  const cap = 3_600_000;
  const raw = Math.min(cap, base * Math.pow(2, Math.max(0, attempt - 1)));
  const jitter = 1 + (rand() * 0.4 - 0.2); // ±20%
  return Math.round(raw * jitter);
}

// ---------------------------------------------------------------------------
// Phone normalization (best-effort E.164 for KSA CRM matching)
// ---------------------------------------------------------------------------
export function normalizePhone(phone: string | null | undefined): string | null {
  if (!phone) return null;
  let d = phone.replace(/[^\d+]/g, '');
  if (d.startsWith('00')) d = '+' + d.slice(2);
  if (d.startsWith('+')) return d;
  if (d.startsWith('966')) return '+' + d;
  if (d.startsWith('05')) return '+966' + d.slice(1);
  if (d.startsWith('5') && d.length === 9) return '+966' + d;
  return d ? (d.startsWith('+') ? d : '+' + d) : null;
}

// ---------------------------------------------------------------------------
// HTTP client (Deno/Node fetch). Never logs the token.
// ---------------------------------------------------------------------------
export interface LazywaitResponse<T = unknown> {
  ok: boolean;
  status: number;         // 0 = network/timeout
  data: T | null;
  code: string | null;    // provider error code (e.g. LICENSE_EXPIRED)
  retryAfterMs: number | null;
  error: string | null;
  /**
   * Raw response body text, always captured (null on a network/timeout failure).
   * Additive: existing callers ignore it. It lets the typed lazywaitApi client
   * recognise non-JSON success bodies (the product/category DELETE returns a
   * plain-text `ok`) as a first-class typed success instead of relying on the
   * `data:{raw}` fallback.
   */
  text?: string | null;
  /**
   * Set (to true) ONLY when the thrown error proves the connection was never
   * established, so no request byte can have reached the POS. Absent on every
   * success and on every failure that is not provably of that kind. Feeds
   * `classifyCreateOrderResult`; `error` then carries a stable
   * `connect_failed:<kind>` code instead of the runtime's message (which embeds
   * the request URL).
   */
  neverConnected?: boolean;
}

export type ConnectFailureKind = 'dns' | 'refused' | 'tls' | 'connect';

// Node/undici put the OS or TLS code on `error.cause.code`. Each of these can
// only be raised before the request is written: DNS resolution, `connect(2)`
// being refused, and certificate verification during the handshake. Codes that
// can also fire on an ESTABLISHED connection are deliberately absent —
// ECONNRESET, EPIPE, ETIMEDOUT, ECONNABORTED, ENETUNREACH, EHOSTUNREACH
// (unreachable can be reported mid-stream) and every UND_ERR_* socket code.
const DNS_CODES = new Set(['ENOTFOUND', 'EAI_AGAIN']);
const REFUSED_CODES = new Set(['ECONNREFUSED']);
const TLS_CODES = new Set([
  'UNABLE_TO_VERIFY_LEAF_SIGNATURE', 'CERT_HAS_EXPIRED', 'DEPTH_ZERO_SELF_SIGNED_CERT',
  'SELF_SIGNED_CERT_IN_CHAIN', 'ERR_TLS_CERT_ALTNAME_INVALID',
]);
// Deno's fetch (hyper) wraps a failure of the CONNECTOR — DNS, TCP connect and
// the TLS handshake — as `client error (Connect)` (older runtimes: `error
// trying to connect`). hyper raises that kind only before a connection exists,
// so the request has not been written. A write or read on an established
// connection is a different kind (`client error (SendRequest)`, `connection
// error`, `error reading a body from connection`, ...).
const CONNECT_MARKER = /client error \(connect\)|error trying to connect/i;
// Anything that says bytes may have moved, or that a clock ran out, vetoes the
// proof even when a connect marker is also present.
const MAY_HAVE_SENT = /sendrequest|send request|connection reset|broken pipe|connection closed|closed before|incomplete message|unexpected eof|unexpected end|error reading|body error|connection error|timed out|timeout|aborted|cancel/i;

/**
 * Decide, from a thrown fetch error, whether the connection was PROVABLY never
 * established. Returns the kind, or `null` for everything else — and `null` is
 * the answer whenever there is any doubt, because the cost is asymmetric: a
 * wrong "never connected" resends an order the POS may already hold, a duplicate
 * kitchen ticket; a wrong `null` only sends one more order to manual
 * verification, which is where every failure went before this existed.
 *
 * Pure and runtime-agnostic: it reads `message`, `code`, `cause` and
 * `AggregateError.errors` (depth-bounded), so it covers the Deno and Node error
 * shapes without importing either. A timeout (`AbortError`) never reaches it —
 * `lazywaitFetch` handles that first — and a message naming a timeout vetoes it.
 */
export function classifyConnectFailure(e: unknown): ConnectFailureKind | null {
  const nodes: Array<{ message: string; code: string }> = [];
  const seen = new Set<unknown>();
  const walk = (x: unknown, depth: number) => {
    if (x == null || typeof x !== 'object' || seen.has(x) || depth > 6) return;
    seen.add(x);
    const o = x as { message?: unknown; code?: unknown; cause?: unknown; errors?: unknown };
    nodes.push({
      message: typeof o.message === 'string' ? o.message : '',
      code: typeof o.code === 'string' ? o.code : '',
    });
    walk(o.cause, depth + 1);
    if (Array.isArray(o.errors)) for (const sub of o.errors) walk(sub, depth + 1);
  };
  walk(e, 0);
  if (nodes.length === 0) return null;

  // Every coded node must be a pre-connect code: one ECONNRESET or ETIMEDOUT
  // anywhere in the chain (a dual-stack attempt, say) means we cannot say.
  const codes = nodes.map((n) => n.code).filter((c) => c !== '');
  const allPreConnect = codes.every((c) => DNS_CODES.has(c) || REFUSED_CODES.has(c) || TLS_CODES.has(c));
  if (!allPreConnect) return null;
  if (nodes.some((n) => MAY_HAVE_SENT.test(n.message))) return null;

  const hasCode = codes.length > 0;
  const hasMarker = nodes.some((n) => CONNECT_MARKER.test(n.message));
  if (!hasCode && !hasMarker) return null;

  if (codes.some((c) => DNS_CODES.has(c)) || nodes.some((n) => /dns error|failed to lookup address|name or service not known|getaddrinfo/i.test(n.message))) return 'dns';
  if (codes.some((c) => REFUSED_CODES.has(c)) || nodes.some((n) => /connection refused/i.test(n.message))) return 'refused';
  if (codes.some((c) => TLS_CODES.has(c)) || nodes.some((n) => /invalid peer certificate|certificate verify failed|unknownissuer|invalid certificate/i.test(n.message))) return 'tls';
  return 'connect';
}

/**
 * Parse a `Retry-After` header into milliseconds. RFC 7231 allows either
 * delta-seconds ("120") or an HTTP-date. Returns null when absent/unparseable
 * (caller falls back to computeBackoffMs). Note: a valid "0" returns 0 (retry
 * now) — callers must use `??`, not `||`, so that zero is preserved.
 */
export function parseRetryAfterMs(
  value: string | null | undefined, nowMs: number = Date.now(),
): number | null {
  if (value == null) return null;
  const s = String(value).trim();
  if (s === '') return null;
  if (/^\d+$/.test(s)) return Math.max(0, Number(s) * 1000);        // delta-seconds
  const t = Date.parse(s);                                          // HTTP-date
  if (!Number.isNaN(t)) return Math.max(0, t - nowMs);
  return null;
}

export async function lazywaitFetch<T = unknown>(
  cfg: LazywaitConfig,
  opts: {
    method: 'GET' | 'POST' | 'PUT' | 'DELETE';
    path: string;                       // e.g. /pos/orders/create
    query?: Record<string, string | undefined>;
    body?: unknown;
    timeoutMs?: number;
  },
): Promise<LazywaitResponse<T>> {
  // Transport-level backstop. Callers are expected to validate config first
  // (they can then record the failure as its own terminal outcome), but if one
  // ever slips through we THROW rather than fall back to DEFAULT_BASE_URL —
  // and rather than return `status: 0`, which the classifiers read as a
  // retryable/ambiguous NETWORK fault. Nothing has left the process yet at this
  // point, so a throw here is provably "not sent".
  const resolved = resolveLazywaitBaseUrl(cfg.baseUrl);
  if (!resolved.ok) throw new LazywaitConfigError(resolved.reason);
  const base = resolved.baseUrl;
  const params = new URLSearchParams();
  // client_id is required on every call.
  params.set('client_id', cfg.clientId);
  for (const [k, v] of Object.entries(opts.query ?? {})) {
    if (v !== undefined && v !== null && v !== '') params.set(k, String(v));
  }
  const url = `${base}${opts.path}?${params.toString()}`;

  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), opts.timeoutMs ?? 15_000);
  try {
    const res = await fetch(url, {
      method: opts.method,
      headers: {
        Authorization: `Bearer ${cfg.apiToken}`,
        'Content-Type': 'application/json',
        Accept: 'application/json',
      },
      // GET never carries a body; DELETE only when one is explicitly supplied
      // (the path/query-addressed deletes send none). POST/PUT are unchanged —
      // always at least `{}` — so existing behaviour is preserved exactly.
      body: opts.method === 'GET' || (opts.method === 'DELETE' && opts.body === undefined)
        ? undefined
        : JSON.stringify(opts.body ?? {}),
      signal: controller.signal,
    });
    const text = await res.text();
    let data: unknown = null;
    try { data = text ? JSON.parse(text) : null; } catch { data = { raw: text }; }
    const code = (data && typeof data === 'object' && 'code' in (data as Record<string, unknown>))
      ? String((data as Record<string, unknown>).code) : null;
    const retryAfterMs = parseRetryAfterMs(res.headers.get('retry-after'));
    return {
      ok: res.ok,
      status: res.status,
      data: (data as T) ?? null,
      code,
      retryAfterMs,
      error: res.ok ? null : (data && typeof data === 'object' && 'message' in (data as Record<string, unknown>)
        ? String((data as Record<string, unknown>).message) : `HTTP ${res.status}`),
      text,
    };
  } catch (e) {
    const aborted = e instanceof Error && e.name === 'AbortError';
    // An abort is never "never connected": the timer can fire after the request
    // left. Everything else is classified only when it can be PROVEN.
    const connectFailure = aborted ? null : classifyConnectFailure(e);
    if (connectFailure) {
      return { ok: false, status: 0, data: null, code: null, retryAfterMs: null,
        error: `connect_failed:${connectFailure}`, text: null, neverConnected: true };
    }
    return { ok: false, status: 0, data: null, code: null, retryAfterMs: null,
      error: aborted ? 'timeout' : (e instanceof Error ? e.message : 'network_error'), text: null };
  } finally {
    clearTimeout(timer);
  }
}
