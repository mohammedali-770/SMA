/**
 * Moyasar helpers (pure, web-standard only — no Deno APIs — so vitest can import
 * them, mirroring _shared/whatsapp.ts). Nothing here logs or returns a secret;
 * the secret key is only ever used as the HTTP Basic username by the caller.
 *
 * WHY THE INVOICE, NOT A CHARGE
 * Moyasar's authentication page states, without qualification: "Sending
 * cardholder data to the merchant backend is prohibited and will result in
 * canceling the agreement between Moyasar and the merchant in addition to the
 * immediate termination of the service."
 * (https://docs.moyasar.com/api/authentication)
 *
 * So `POST /v1/payments` with `source[type]=creditcard` — which carries the PAN,
 * CVC and expiry — is NOT a server-side option for us. The server-side hosted
 * checkout is the INVOICE: we create an invoice, the customer is redirected to
 * Moyasar's own checkout page, and the card never touches our infrastructure.
 * That is what this module builds.
 *
 * TWO IDS, NOT ONE
 * Moyasar gives two:
 *   - the INVOICE id, known when we open the attempt, which owns the hosted URL;
 *   - the PAYMENT id, which only exists once the customer actually pays, and
 *     which is the thing `POST /v1/payments/:id/refund` takes.
 * We store the invoice id in `payment_records.provider_checkout_ref` and the
 * payment id in `provider_ref`, so the refund path and the (provider,
 * provider_ref) confirmation idempotency both key off the payment, with no
 * change to any shared RPC.
 *
 * AMOUNTS ARE MINOR UNITS. Moyasar takes "a positive integer representing the
 * payment amount in the smallest currency unit" — 1.00 SAR is `100`, not `1`,
 * while `orders.total` holds major units. Getting this wrong is a 100x charge,
 * so the conversion lives here behind unit tests and is never done inline at a
 * call site.
 */

const encoder = new TextEncoder();

/** Base URL for every Moyasar REST call. */
export const MOYASAR_API_BASE = 'https://api.moyasar.com/v1';

// ---------------------------------------------------------------------------
// Amounts — minor units ("smallest currency unit"). SAR -> halalas.
// ---------------------------------------------------------------------------

/**
 * ISO 4217 minor-unit exponent per currency. SAR = 2 (halalas). Defaults to 2,
 * which is correct for every currency Spicy Meal can plausibly bill in; the
 * three-decimal Gulf currencies and the zero-decimal ones are listed explicitly
 * so a future expansion does not silently mis-scale by 10x or 100x.
 */
export function currencyExponent(currency: string): number {
  switch ((currency || '').toUpperCase()) {
    case 'KWD':
    case 'BHD':
    case 'OMR':
    case 'JOD':
    case 'TND':
      return 3;
    case 'JPY':
    case 'KRW':
      return 0;
    default:
      return 2; // SAR, AED, QAR, USD, EUR, GBP, EGP …
  }
}

/**
 * Convert a major-unit amount (what `orders.total` holds: 45.5 SAR) into the
 * integer minor-unit amount Moyasar wants (4550 halalas).
 *
 * Scale FIRST, then clear the binary representation error, then round half-up.
 * The order matters. `45.55 * 100` is 4554.999999999999 in IEEE-754: truncating
 * gives 4554 — a silent one-halala shortfall — and even `Math.round` on a value
 * that landed just below a .5 boundary can go the wrong way. Fixing the scaled
 * value to six decimals collapses the representation error (4554.999999999999
 * becomes 4555.000000, 100.49999999999999 becomes 100.500000) without touching
 * any digit that carries real money, and the rounding is then unambiguous.
 *
 * A shortfall is not a rounding curiosity here: it is an amount mismatch, and
 * validateAndConfirmMoyasarPayment refuses to confirm a mismatched amount — so a
 * customer would be charged for an order that never completes.
 *
 * `orders.total` is `numeric(10,2)`, so a third decimal cannot reach this
 * function from an order in the first place; the extra precision is defence for
 * the callers that are not an order total.
 *
 * Non-finite or negative input returns 0, which every caller treats as invalid.
 */
export function toMinorUnits(amount: number, currency = 'SAR'): number {
  const n = Number(amount);
  if (!Number.isFinite(n) || n < 0) return 0;
  const scale = 10 ** currencyExponent(currency);
  return Math.round(Number((n * scale).toFixed(6)));
}

/** Convert Moyasar's integer minor units back into major units (4550 -> 45.5). */
export function fromMinorUnits(minor: number, currency = 'SAR'): number {
  const n = Number(minor);
  if (!Number.isFinite(n)) return 0;
  const exp = currencyExponent(currency);
  return Number((n / 10 ** exp).toFixed(exp));
}

/**
 * True when two amounts are the same money, comparing in MINOR UNITS.
 * Comparison is integer-to-integer, so no float equality is ever relied on.
 */
export function amountsMatch(majorUnits: number, minorUnits: number, currency = 'SAR'): boolean {
  const expected = toMinorUnits(majorUnits, currency);
  const actual = Number(minorUnits);
  return Number.isInteger(actual) && expected === actual && expected > 0;
}

/**
 * The smallest invoice Moyasar accepts: 100 minor units, 1.00 SAR
 * (docs/integrations/Moyasar_API_Reference.md §2 and §3.1, "Minimum `100`").
 *
 * The ONE place this number lives on the server. payment-initiate refuses a
 * smaller total before it opens an attempt, and the admin sandbox invoice is
 * exactly this floor. The database refuses it too, in begin_session_attempt and
 * begin_payment_attempt (20261003120000), as `total < 1.00`: SQL cannot import
 * this constant, so paymentWiring.test.ts holds the two together.
 */
export const MOYASAR_MIN_INVOICE_MINOR_UNITS = 100;

/**
 * True when an amount in MAJOR units is below what Moyasar will put on an
 * invoice. Such a total can never be paid online: the invoice create is
 * refused, so an attempt opened for it ends with no invoice at all.
 */
export function isBelowMoyasarMinimum(majorUnits: number, currency = 'SAR'): boolean {
  return toMinorUnits(majorUnits, currency) < MOYASAR_MIN_INVOICE_MINOR_UNITS;
}

// ---------------------------------------------------------------------------
// Authentication — HTTP Basic, key as username, EMPTY password.
// ---------------------------------------------------------------------------

/** Base64 of a byte string, without depending on Node's Buffer. */
function base64(input: string): string {
  const bytes = encoder.encode(input);
  let binary = '';
  for (let i = 0; i < bytes.length; i++) binary += String.fromCharCode(bytes[i]);
  // btoa is available in Deno and in the browser/vitest environments we run in.
  return btoa(binary);
}

/**
 * Moyasar authenticates with HTTP Basic where the API key is the USERNAME and
 * "the password must be kept empty" (https://docs.moyasar.com/api/authentication).
 * The trailing colon is therefore load-bearing: `sk_test_x` and `sk_test_x:`
 * base64-encode to different credentials and only the second one authenticates.
 */
export function basicAuthHeader(apiKey: string): string {
  return `Basic ${base64(`${apiKey}:`)}`;
}

/** Constant-time string comparison (avoid secret-token timing oracles). */
export function timingSafeEqual(a: string, b: string): boolean {
  if (typeof a !== 'string' || typeof b !== 'string' || a.length !== b.length) return false;
  let diff = 0;
  for (let i = 0; i < a.length; i++) diff |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return diff === 0;
}

// ---------------------------------------------------------------------------
// Config resolution — fail-closed key selection (pure, so it is unit-tested).
// ---------------------------------------------------------------------------

export type MoyasarMode = 'test' | 'live';

export interface ResolvedMoyasarConfig {
  ok: boolean;
  reason?: 'disabled' | 'not_moyasar' | 'missing_key' | 'key_mode_mismatch' | 'missing_webhook_secret';
  mode: MoyasarMode;
  secretKey: string;
  /** Publishable key for the selected mode. Client-safe by design; may be blank. */
  publishableKey: string;
  webhookSecret: string;
  currency: string;
  expiryMinutes: number;
  descriptor: string;
}

/** Moyasar key prefixes, per https://docs.moyasar.com/api/authentication. */
export const SECRET_KEY_PREFIX: Record<MoyasarMode, string> = {
  test: 'sk_test_',
  live: 'sk_live_',
};
export const PUBLISHABLE_KEY_PREFIX: Record<MoyasarMode, string> = {
  test: 'pk_test_',
  live: 'pk_live_',
};

/** True when a key string carries the prefix Moyasar documents for that mode. */
export function keyMatchesMode(key: string, mode: MoyasarMode, kind: 'secret' | 'publishable' = 'secret'): boolean {
  const prefix = kind === 'secret' ? SECRET_KEY_PREFIX[mode] : PUBLISHABLE_KEY_PREFIX[mode];
  return typeof key === 'string' && key.startsWith(prefix);
}

/**
 * Resolve the effective Moyasar config from integration_settings. Fail-closed:
 *   - the provider must be enabled and provider_name 'moyasar';
 *   - the key for the SELECTED mode must exist (no silent live -> test fallback);
 *   - a webhook secret must exist, because `secret_token` is the ONLY thing
 *     authenticating an inbound webhook (see verifyWebhookSecretToken);
 *   - the key must carry the prefix for the mode it is filed under.
 *
 * That last check is deliberate. A live key pasted into the test slot would
 * charge real cards from an interface labelled TEST. Moyasar's keys are
 * self-describing (`sk_test_` / `sk_live_`), so we can refuse that outright
 * rather than discovering it from a customer's statement.
 *
 * `secretKey` is chosen strictly by the stored/selected `mode` — callers pass
 * the mode of the ATTEMPT when verifying an older payment, so switching Admin
 * test<->live never breaks retrieval of prior attempts.
 */
export function resolveMoyasarConfig(
  enabled: boolean,
  providerName: string | null,
  publicConfig: Record<string, unknown>,
  secretConfig: Record<string, unknown>,
  modeOverride?: MoyasarMode,
): ResolvedMoyasarConfig {
  const mode: MoyasarMode =
    modeOverride ?? (String(publicConfig.mode ?? 'test').toLowerCase() === 'live' ? 'live' : 'test');
  // NAMESPACED KEY NAMES, and the reason matters.
  //
  // `integration_settings` holds ONE row per provider_type, and
  // upsert_integration_settings MERGES secret_config (`old || new`) rather than
  // replacing it — so keys the new payload does not mention survive a save,
  // Tap's old `test_secret_key` / `live_secret_key` included wherever they were
  // ever saved. Distinct names are what guarantee a leftover Tap credential is
  // never read as a Moyasar one.
  //
  // Do not rename these. They are live data: the admin card writes them, and
  // Production already stores `moyasar_test_publishable_key` under this name.
  const secretKey = String(
    (mode === 'live' ? secretConfig.moyasar_live_secret_key : secretConfig.moyasar_test_secret_key) ?? '',
  ).trim();
  const publishableKey = String(
    (mode === 'live'
      ? publicConfig.moyasar_live_publishable_key
      : publicConfig.moyasar_test_publishable_key) ?? '',
  ).trim();
  // Moyasar's dashboard keeps test and live entirely separate, so a webhook
  // registered against the live account carries a different secret from the test
  // one. Prefer a mode-specific secret when the operator has configured one and
  // fall back to a single shared value, so a merchant who only runs one webhook
  // is not forced to fill both slots.
  const webhookSecret = String(
    (mode === 'live'
      ? secretConfig.moyasar_live_webhook_secret_token
      : secretConfig.moyasar_test_webhook_secret_token)
    ?? secretConfig.moyasar_webhook_secret_token
    ?? '',
  ).trim();
  const currency = String(publicConfig.currency ?? 'SAR').trim().toUpperCase() || 'SAR';
  const rawExpiry = Number(publicConfig.invoice_expiry_minutes ?? 30);
  const expiryMinutes = Number.isFinite(rawExpiry) ? Math.min(60, Math.max(5, Math.round(rawExpiry))) : 30;
  const descriptor = String(publicConfig.statement_descriptor ?? '').trim();
  const base = { mode, secretKey, publishableKey, webhookSecret, currency, expiryMinutes, descriptor };

  if (!enabled) return { ok: false, reason: 'disabled', ...base };
  if ((providerName ?? '').toLowerCase() !== 'moyasar') return { ok: false, reason: 'not_moyasar', ...base };
  if (!secretKey) return { ok: false, reason: 'missing_key', ...base };
  if (!keyMatchesMode(secretKey, mode, 'secret')) return { ok: false, reason: 'key_mode_mismatch', ...base };
  if (!webhookSecret) return { ok: false, reason: 'missing_webhook_secret', ...base };
  return { ok: true, ...base };
}

// ---------------------------------------------------------------------------
// Invoice request builder (hosted checkout).
// ---------------------------------------------------------------------------

export interface BuildInvoiceParams {
  amount: number;                 // MAJOR units — the server-trusted order total
  currency: string;               // 'SAR'
  /**
   * Customer-safe text only — Moyasar renders `description` on the hosted
   * checkout page the customer sees. NEVER embed the internal SM-… order number
   * here; the verification binding lives in metadata + invoice_id, not this
   * field (Issue #94).
   */
  description: string;
  /** Our unique per-attempt reference (sm_<uuid>). */
  referenceTransaction: string;
  /**
   * Opaque PER-ORDER reference: 'ORD-<order uuid fragment>' for the direct-order
   * path, 'CS-<session uuid fragment>' for the checkout-session path. NEVER the
   * internal SM-… order number.
   */
  referenceOrder: string;
  expiryMinutes: number;          // 5..60
  /** Where the customer lands after paying successfully. */
  successUrl: string;
  /** Where the customer lands if they press back out of the hosted page. */
  backUrl: string;
  /** ISO-8601 instant the invoice stops being payable. */
  expiresAtIso: string;
  metadata?: Record<string, string>;
}

/**
 * Build the Create-Invoice body.
 *
 * Only documented fields are sent. `metadata` carries our two opaque references
 * so a human reconciling in the Moyasar dashboard can tie an invoice back to an
 * attempt — but note that metadata is NOT part of the verification binding,
 * because Moyasar does not document metadata propagating from an invoice to the
 * payment that settles it. The binding that IS load-bearing is
 * `payment.invoice_id === the invoice id we stored`, which Moyasar sets itself
 * and a client cannot influence. See moyasarVerify.ts.
 *
 * `amount` is emitted in MINOR units. Moyasar rejects an invoice under
 * MOYASAR_MIN_INVOICE_MINOR_UNITS (1.00 SAR); payment-initiate refuses such a
 * total before it opens an attempt, and the server-side amount check in
 * validateAndConfirm re-compares independently.
 *
 * `callback_url` IS DELIBERATELY NOT SENT, and the omission is the considered
 * choice rather than an oversight. Moyasar documents it as "an endpoint on your
 * server that will get a POST request with the INVOICE object when the invoice
 * is paid" — a bare invoice body. It is NOT the dashboard/API webhook, so it
 * carries no `secret_token` and there is nothing on it we could authenticate.
 * Pointing it at payment-webhook would mean either (a) the function rejects
 * every one of those POSTs as unauthenticated, which is just noise at a payment
 * endpoint, or (b) we accept an unauthenticated POST as a reason to go make
 * outbound API calls, which hands any stranger a lever on our infrastructure.
 *
 * Two channels already cover confirmation and both are authenticated: the
 * registered `payment_paid` webhook, which arrives with a `secret_token` and a
 * payment carrying `invoice_id`, and the app's own call to payment-verify after
 * the redirect. Neither is trusted on its own — both re-fetch server-side. A
 * third, unauthenticatable channel adds no safety and some risk.
 */
export function buildInvoicePayload(p: BuildInvoiceParams): Record<string, unknown> {
  const currency = (p.currency || 'SAR').toUpperCase();
  const metadata: Record<string, string> = {
    reference_transaction: p.referenceTransaction,
    reference_order: p.referenceOrder,
    ...(p.metadata ?? {}),
  };

  const body: Record<string, unknown> = {
    amount: toMinorUnits(p.amount, currency),
    currency,
    description: p.description,
    success_url: p.successUrl,
    back_url: p.backUrl,
    expired_at: p.expiresAtIso,
    metadata,
  };
  return body;
}

export type CheckoutLanguage = 'ar' | 'en';

/**
 * The invoice's hosted-checkout URL as it may be handed to the app, or null.
 *
 * The app opens whatever payment-initiate returns, so only Moyasar's own
 * domain may come back: https on moyasar.com or a subdomain of it. Moyasar's
 * documented example is `http://checkout.moyasar.com/invoices/<id>?lang=en`
 * (https://docs.moyasar.com/api/invoices/01-create-invoice), so http on that
 * domain is upgraded rather than refused. Anything else is refused: another
 * host or a look-alike such as moyasar.com.evil.example, credentials, a port,
 * another scheme.
 *
 * `lang` is set to the customer's language. It is not a documented request
 * field, but it appears in every invoice URL Moyasar's documentation shows;
 * a page that ignores it is unharmed.
 */
export function customerCheckoutUrl(raw: unknown, lang: CheckoutLanguage): string | null {
  let url: URL;
  try {
    url = new URL(String(raw ?? ''));
  } catch {
    return null;
  }
  const host = url.hostname.toLowerCase();
  if (host !== 'moyasar.com' && !host.endsWith('.moyasar.com')) return null;
  if (url.protocol === 'http:') url.protocol = 'https:';
  if (url.protocol !== 'https:' || url.username || url.password || url.port) return null;
  url.searchParams.set('lang', lang);
  return url.toString();
}

/** Clamp an expiry to Moyasar-safe bounds and render the ISO instant. */
export function invoiceExpiryIso(nowMs: number, expiryMinutes: number): string {
  const minutes = Math.min(60, Math.max(5, Math.round(Number(expiryMinutes) || 30)));
  return new Date(nowMs + minutes * 60_000).toISOString();
}

/**
 * How far short of its attempt's `expires_at` an invoice stops being payable.
 * The attempt's instant is the DATABASE's clock and Moyasar applies the
 * invoice's by its own, so the margin absorbs skew between the two.
 */
export const INVOICE_EXPIRY_MARGIN_MS = 60_000;

/**
 * The shortest invoice worth handing a customer. A card payment with a 3-D
 * Secure challenge does not fit in less, and an attempt this close to its end
 * is better closed, so the next start gets a full window of its own.
 */
export const MIN_INVOICE_LIFETIME_MS = 2 * 60_000;

/**
 * The `expired_at` for an invoice opened on an attempt, or null when the
 * attempt has too little time left to be worth one.
 *
 * AN INVOICE MUST NEVER OUTLIVE ITS ATTEMPT. begin_payment_attempt and
 * begin_session_attempt close an expired attempt and open a new one, whose
 * invoice is new too. If the old invoice were still payable then, one checkout
 * would hold two payable invoices, and a customer who paid both would be
 * charged twice for one order. The attempt's own `expires_at` is set once, by
 * the database, from the same clamped `invoice_expiry_minutes`; computing the
 * invoice's from `Date.now()` instead let it run past that, by request latency
 * on a fresh attempt and by the attempt's whole age on a reused one whose first
 * create failed.
 *
 * So the invoice ends INVOICE_EXPIRY_MARGIN_MS before the attempt does, and
 * never later than a fresh window from now. An attempt with no `expires_at`
 * (none the RPCs write) is never closed for age, so the fresh window cannot
 * outlive it. An `expires_at` that is not a date fails closed, as no time left.
 */
export function invoiceExpiryForAttempt(
  nowMs: number,
  attemptExpiresAt: unknown,
  expiryMinutes: number,
): string | null {
  const fresh = Date.parse(invoiceExpiryIso(nowMs, expiryMinutes));
  let ends = fresh;
  if (attemptExpiresAt != null && attemptExpiresAt !== '') {
    const attemptEnds = Date.parse(String(attemptExpiresAt));
    if (!Number.isFinite(attemptEnds)) return null;
    ends = Math.min(fresh, attemptEnds - INVOICE_EXPIRY_MARGIN_MS);
  }
  if (ends - nowMs < MIN_INVOICE_LIFETIME_MS) return null;
  return new Date(ends).toISOString();
}

/**
 * True when an invoice/payment is the admin dashboard's isolated test invoice
 * (not linked to any Spicy Meal order). Recognised by our own metadata so the
 * webhook can ignore it and never touch order or payment state.
 */
export function isAdminTestInvoice(obj: unknown): boolean {
  const o = (obj ?? {}) as Record<string, unknown>;
  const meta = (o.metadata ?? {}) as Record<string, unknown>;
  return String(meta.purpose ?? '') === 'admin_test'
    || String(meta.reference_order ?? '') === 'admin_test';
}

// ---------------------------------------------------------------------------
// Status mapping — only `paid`/`captured` is money we hold. UNKNOWN is never paid.
// ---------------------------------------------------------------------------

export type MoyasarOutcome = 'paid' | 'pending' | 'failed' | 'cancelled' | 'expired' | 'refunded' | 'unknown';

/**
 * Map a Moyasar PAYMENT status to our coarse outcome + a customer-safe message
 * key. The eight documented statuses are at
 * https://docs.moyasar.com/api/payments/payment-status-reference.
 *
 * `authorized` maps to 'pending', not 'paid': an authorized payment reserves
 * funds but, in Moyasar's own words, "the cardholder is not charged yet". We
 * never place a manual-capture invoice, so seeing one means something is
 * configured differently than we think — which is a reason to hold, not to feed
 * an order to the kitchen.
 *
 * `verified` is the tokenization card-check status, not a sale. Also pending.
 */
export function mapMoyasarPaymentStatus(status: unknown): { outcome: MoyasarOutcome; messageKey: string } {
  switch (String(status ?? '').toLowerCase()) {
    case 'paid':
    case 'captured':
      return { outcome: 'paid', messageKey: 'paySuccess' };
    case 'initiated':
    case 'authorized':
    case 'verified':
      return { outcome: 'pending', messageKey: 'payPending' };
    case 'failed':
      return { outcome: 'failed', messageKey: 'payDeclined' };
    case 'voided':
      return { outcome: 'cancelled', messageKey: 'payCancelled' };
    case 'refunded':
      // The money came back, so there is nothing to confirm. The key is
      // payUnknown because the shipped app has no refund-specific string, and
      // its t() prints a missing key's own name on screen. payUnknown's copy is
      // true of a refunded payment too: "We could not confirm the payment.
      // Please contact support if an amount was deducted."
      // (apps/mobile/src/i18n/strings.ts, en and ar).
      return { outcome: 'refunded', messageKey: 'payUnknown' };
    default: // anything unrecognised — NEVER paid.
      return { outcome: 'unknown', messageKey: 'payUnknown' };
  }
}

/**
 * The message key for a confirmation result. A payment Moyasar reports as paid
 * that we did NOT confirm (a binding mismatch, a TEST-mode attempt) must not
 * tell the customer "Payment successful": the app shows the server's key as it
 * is, beside a failed state. payUnknown says what is true: "We could not
 * confirm the payment" (apps/mobile/src/i18n/strings.ts, en and ar).
 */
export function confirmMessageKey(paymentStatus: unknown, paid: boolean): string {
  const mapped = mapMoyasarPaymentStatus(paymentStatus);
  return mapped.outcome === 'paid' && !paid ? 'payUnknown' : mapped.messageKey;
}

/**
 * Map a Moyasar INVOICE status. Invoices add `canceled`, `on_hold` and
 * `expired` to the payment set (https://docs.moyasar.com/api/invoices/01-create-invoice).
 * `on_hold` is deliberately 'pending': it is not a terminal state and closing
 * the attempt on it would strand a payment that may still complete.
 */
export function mapMoyasarInvoiceStatus(status: unknown): { outcome: MoyasarOutcome; messageKey: string } {
  switch (String(status ?? '').toLowerCase()) {
    case 'paid':
      return { outcome: 'paid', messageKey: 'paySuccess' };
    case 'initiated':
    case 'on_hold':
      return { outcome: 'pending', messageKey: 'payPending' };
    case 'failed':
      return { outcome: 'failed', messageKey: 'payDeclined' };
    case 'canceled':
    case 'cancelled':
    case 'voided':
      return { outcome: 'cancelled', messageKey: 'payCancelled' };
    case 'expired':
      return { outcome: 'expired', messageKey: 'payExpired' };
    case 'refunded':
      // payUnknown, not a refund-specific key — see mapMoyasarPaymentStatus.
      return { outcome: 'refunded', messageKey: 'payUnknown' };
    default:
      return { outcome: 'unknown', messageKey: 'payUnknown' };
  }
}

export interface ClosedInvoiceOutcome {
  outcome: 'expired' | 'cancelled';
  messageKey: string;
  failureCode: string;
}

/**
 * The terminal outcome of an invoice Moyasar has CLOSED without a settled
 * payment, or null while it is open or once it is paid.
 *
 * An invoice with no paid payment used to read 'pending' whatever its own
 * status said. Neither of these can ever be paid: "User will be prevented from
 * paying the invoice once expired" (api/invoices/01-create-invoice), and
 * cancelling one means "it can no longer be paid by the customer"
 * (api/invoices/06-cancel-invoice). 'pending' kept the app resuming a page
 * nobody could pay, and, while it did, refusing every new order, cash
 * included. The outcomes and keys are ones the shipped app already treats as
 * terminal and can show: 'expired' / payExpired and 'cancelled' / payCancelled
 * (apps/mobile/src/features/checkout/pendingSession.ts TERMINAL_STATUSES;
 * apps/mobile/src/i18n/strings.ts, en and ar).
 *
 * A settled payment always wins: money Moyasar holds is confirmed or refunded,
 * never written off. `on_hold` (a SADAD bill not yet paid) is still open.
 */
export function closedInvoiceOutcome(invoice: Record<string, unknown>): ClosedInvoiceOutcome | null {
  const payments = Array.isArray(invoice?.payments) ? (invoice.payments as Record<string, unknown>[]) : [];
  if (payments.some((p) => mapMoyasarPaymentStatus(p?.status).outcome === 'paid')) return null;
  switch (String(invoice?.status ?? '').toLowerCase()) {
    case 'expired':
      return { outcome: 'expired', messageKey: 'payExpired', failureCode: 'invoice_expired' };
    case 'canceled':
    case 'cancelled':
      return { outcome: 'cancelled', messageKey: 'payCancelled', failureCode: 'invoice_canceled' };
    default:
      return null;
  }
}

// ---------------------------------------------------------------------------
// Abandoning a checkout the customer has replaced (a changed cart).
// ---------------------------------------------------------------------------

/**
 * May an invoice be cancelled because the customer changed their order?
 *
 *  - 'closed': Moyasar has already closed it (expired or cancelled) with nothing
 *    settled. Nothing to do.
 *  - 'cancellable': still open, and no payment on it is anything but `failed`.
 *    A declined card leaves a `failed` payment that can never settle, so it
 *    does not block; an empty invoice is the ordinary case.
 *  - 'in_progress': any other payment exists (`initiated` is a 3-D Secure
 *    challenge under way; `paid`, `authorized`, `captured` hold money). The
 *    customer may yet complete it, so the checkout must NOT be dropped: doing so
 *    is exactly the double charge the app's pending-session recovery prevents.
 *
 * Anything unrecognised is 'in_progress'. Refusing to abandon only costs the
 * customer the old behaviour (the old checkout reopens); abandoning wrongly
 * could cost them a second charge.
 */
export type AbandonInvoiceVerdict = 'closed' | 'cancellable' | 'in_progress';

export function abandonInvoiceVerdict(invoice: Record<string, unknown>): AbandonInvoiceVerdict {
  if (closedInvoiceOutcome(invoice)) return 'closed';
  const payments = Array.isArray(invoice?.payments) ? (invoice.payments as Record<string, unknown>[]) : [];
  if (payments.some((p) => String(p?.status ?? '').toLowerCase() !== 'failed')) return 'in_progress';
  return String(invoice?.status ?? '').toLowerCase() === 'initiated' ? 'cancellable' : 'in_progress';
}

/**
 * Did `PUT /v1/invoices/{id}/cancel` leave the invoice closed with nothing
 * settled or in flight? The answer it returns is the invoice itself, read again
 * here rather than assumed, because a payment could have started between the
 * read that judged it cancellable and the cancel.
 */
export function invoiceCancelConfirmed(invoice: Record<string, unknown>): boolean {
  return abandonInvoiceVerdict(invoice) === 'closed'
    && closedInvoiceOutcome(invoice)?.outcome === 'cancelled';
}

// ---------------------------------------------------------------------------
// "Is a payment on this invoice being processed right now?"
// ---------------------------------------------------------------------------

/**
 * How long a payment that has started but not settled (`initiated`: the bank's
 * 3-D Secure step) is treated as still being processed. A bank's one-time code
 * lasts a few minutes, and a customer who really did give up must be able to
 * pay again soon after. The app only reads the yes/no answer, so this can
 * change without an app build.
 */
export const PAYMENT_PROCESSING_WINDOW_MS = 5 * 60_000;

/**
 * Does this invoice hold a payment the customer must not be asked to repeat?
 *
 *  - money taken or held (`paid`, `captured`, `authorized`): always yes. It
 *    reaches the app only when OUR confirmation has not finished, and asking
 *    for a second payment then is the double charge this exists to prevent;
 *  - ended without money (`failed`, `voided`, `refunded`): no;
 *  - anything else (`initiated`, or a status we do not know): yes for
 *    PAYMENT_PROCESSING_WINDOW_MS from its creation, and yes when its age
 *    cannot be read. The invoice's own expiry bounds that second case.
 */
export function invoicePaymentProcessing(invoice: Record<string, unknown>, nowMs: number): boolean {
  const payments = Array.isArray(invoice?.payments) ? (invoice.payments as Record<string, unknown>[]) : [];
  return payments.some((p) => {
    const status = String(p?.status ?? '').toLowerCase();
    if (status === 'paid' || status === 'captured' || status === 'authorized') return true;
    if (status === 'failed' || status === 'voided' || status === 'refunded') return false;
    const createdAt = Date.parse(String(p?.created_at ?? ''));
    return !Number.isFinite(createdAt) || nowMs - createdAt < PAYMENT_PROCESSING_WINDOW_MS;
  });
}

// ---------------------------------------------------------------------------
// Webhook authentication — a shared secret in the BODY, not a signature.
// ---------------------------------------------------------------------------

/**
 * Moyasar authenticates a webhook with a `secret_token` field inside the JSON
 * body — "a password you need to validate on your server to make sure the
 * notification is coming from moyasar"
 * (https://docs.moyasar.com/guides/dashboard/setting-up-webhooks). There is NO
 * HMAC and NO signature header; the webhook reference documents `secret_token`
 * as a field of the event object and nothing else.
 *
 * A BEARER SECRET IS NOT A SIGNATURE, AND THE DIFFERENCE MATTERS.
 * A bearer secret in a request body proves only that the sender knows the
 * secret. It does not bind the secret to the payload, so it cannot detect a
 * tampered body the way an HMAC over the payment fields would — anyone who ever
 * obtains the token (a log, a proxy, a misrouted request) can post an arbitrary
 * "paid" event. The mitigation is architectural, not cryptographic: this check
 * only decides whether we BOTHER to look, and the webhook body is never trusted
 * as evidence of payment.
 * Confirmation always comes from a server-to-server fetch of the payment with
 * our own secret key (moyasarVerify.ts), so a forged webhook achieves nothing
 * beyond making us perform a lookup that will not confirm.
 *
 * Compared timing-safe. Returns false for a missing/blank configured secret so
 * an unconfigured provider can never be spoofed into accepting everything.
 */
export function verifyWebhookSecretToken(provided: unknown, configured: string): boolean {
  const expected = String(configured ?? '');
  if (!expected) return false;
  const got = provided == null ? '' : String(provided);
  if (!got) return false;
  return timingSafeEqual(got, expected);
}

/** Pull the event envelope fields out of a Moyasar webhook body. */
export interface MoyasarWebhookEnvelope {
  id: string;
  type: string;
  secretToken: string;
  /**
   * NULL when the event carried no boolean `live` field.
   *
   * Coercing an absent flag to `false` made `checkPaymentBinding` compare it
   * anyway — its "compared only when the caller actually has one" contract was
   * never reachable from the webhook path — so a live event that omitted or
   * mistyped `live` marked a genuinely PAID attempt `verification_mismatch`.
   * Keeping the absence distinct restores the intended behaviour: no flag, no
   * comparison. Which secret to try is decided separately, and still
   * fail-closed. */
  live: boolean | null;
  createdAt: string;
  data: Record<string, unknown>;
}

export function parseWebhookEnvelope(body: unknown): MoyasarWebhookEnvelope {
  const b = (body ?? {}) as Record<string, unknown>;
  return {
    id: String(b.id ?? ''),
    type: String(b.type ?? ''),
    secretToken: b.secret_token != null ? String(b.secret_token) : '',
    live: typeof b.live === 'boolean' ? b.live : null,
    createdAt: b.created_at != null ? String(b.created_at) : '',
    data: (b.data ?? {}) as Record<string, unknown>,
  };
}

/**
 * Webhook event types we act on. Everything else is acknowledged and ignored.
 * `payment_faild` is Moyasar's own spelling — it is reproduced verbatim because
 * correcting it here would simply stop matching the events they send.
 */
export const HANDLED_WEBHOOK_TYPES = new Set([
  'payment_paid',
  'payment_captured',
  // Moyasar's dashboard lists the failure event as `payment_faild`, while
  // GET /v1/webhooks/available_events returns `payment_failed`. Both spellings
  // are accepted because we cannot tell from the documentation which one the
  // sender actually uses, and guessing wrong means silently ignoring every
  // failed payment.
  'payment_faild',
  'payment_failed',
  'payment_voided',
  'payment_refunded',
  'payment_authorized',
  'payment_abandoned',
  'payment_verified',
]);

// ---------------------------------------------------------------------------
// Webhook verification — a one-time code for the dashboard, not a payment event.
// ---------------------------------------------------------------------------

/**
 * Moyasar may require a new webhook to be verified before it delivers
 * anything. It then sends ONE `webhook_verification` event, with
 * `data.webhook_id` and a 6-digit `data.verification_code`, never retried; the
 * code must be entered in the dashboard within 30 minutes, and "Until it's
 * verified, the webhook receives no events, and they aren't delivered later
 * either" (https://docs.moyasar.com/api/other/webhooks/verify-webhook,
 * published 2026-11-11). Deliberately absent from HANDLED_WEBHOOK_TYPES: it
 * carries no payment, so nothing is re-fetched or confirmed on it.
 */
export const WEBHOOK_VERIFICATION_TYPE = 'webhook_verification';

/** Every slot resolveMoyasarConfig reads a webhook token from. */
const WEBHOOK_SECRET_SLOTS = [
  'moyasar_test_webhook_secret_token',
  'moyasar_live_webhook_secret_token',
  'moyasar_webhook_secret_token',
] as const;

/**
 * True when `provided` matches the token in ANY configured slot: test, live or
 * the shared fallback. A verification event is the step that sets the webhook
 * up, so it is checked against every slot rather than the one its `live` flag
 * would pick. Each slot is compared, whatever matched first.
 */
export function matchesAnyWebhookSecret(provided: unknown, secretConfig: Record<string, unknown>): boolean {
  let matched = false;
  for (const slot of WEBHOOK_SECRET_SLOTS) {
    if (verifyWebhookSecretToken(provided, String(secretConfig[slot] ?? '').trim())) matched = true;
  }
  return matched;
}

/**
 * The integration_sync_logs row a verified event becomes. The console reads
 * the code from `response.verification_code` (staff-only through RLS,
 * 20260707121300); nothing else may carry it, the console log included.
 */
export function webhookVerificationLogRow(evt: MoyasarWebhookEnvelope): Record<string, unknown> {
  return {
    provider: 'moyasar',
    direction: 'webhook',
    status: 'success',
    request: { type: WEBHOOK_VERIFICATION_TYPE, webhook_id: String(evt.data.webhook_id ?? '').slice(0, 64) },
    response: { verification_code: String(evt.data.verification_code ?? '').slice(0, 16) },
    error: null,
  };
}

// ---------------------------------------------------------------------------
// Response sanitization + error extraction.
// ---------------------------------------------------------------------------

/**
 * Reduce a masked PAN to its last four digits.
 *
 * Moyasar returns `source.number` masked as first-six + last-four. The first six
 * are the BIN: they identify the issuing bank and card product, which is more
 * about the customer than we need to keep. So we store only the last four.
 */
export function lastFourOf(maskedNumber: unknown): string | null {
  const s = String(maskedNumber ?? '').replace(/\D/g, '');
  if (s.length < 4) return null;
  return s.slice(-4);
}

/**
 * Keep only safe, non-sensitive fields from a Moyasar payment for auditing.
 * Drops the BIN, tokens, the payer IP, and everything unlisted.
 */
export function sanitizeMoyasarPayment(resp: unknown): Record<string, unknown> {
  const p = (resp ?? {}) as Record<string, unknown>;
  const source = (p.source ?? {}) as Record<string, unknown>;
  return {
    id: p.id ?? null,
    status: p.status ?? null,
    amount: p.amount ?? null,
    currency: p.currency ?? null,
    fee: p.fee ?? null,
    refunded: p.refunded ?? null,
    captured: p.captured ?? null,
    invoice_id: p.invoice_id ?? null,
    created_at: p.created_at ?? null,
    // Safe display + reconciliation fields only — never the BIN, never a token.
    source: {
      type: source.type ?? null,
      company: source.company ?? null,
      last_four: lastFourOf(source.number),
      message: source.message != null ? String(source.message).slice(0, 200) : null,
      reference_number: source.reference_number ?? null,
      authorization_code: source.authorization_code ?? null,
      response_code: source.response_code ?? null,
      issuer_name: source.issuer_name ?? null,
      issuer_country: source.issuer_country ?? null,
    },
  };
}

/** Keep only safe fields from a Moyasar invoice for auditing. */
export function sanitizeMoyasarInvoice(resp: unknown): Record<string, unknown> {
  const i = (resp ?? {}) as Record<string, unknown>;
  const payments = Array.isArray(i.payments) ? (i.payments as unknown[]) : [];
  return {
    id: i.id ?? null,
    status: i.status ?? null,
    amount: i.amount ?? null,
    currency: i.currency ?? null,
    description: i.description ?? null,
    expired_at: i.expired_at ?? null,
    created_at: i.created_at ?? null,
    payments: payments.map((p) => sanitizeMoyasarPayment(p)),
  };
}

/**
 * Extract ONLY the safe error type + message from a rejected Moyasar response.
 * The documented error shape is `{ type, message, errors }`
 * (https://docs.moyasar.com/api/errors). `errors` is a field->messages map on a
 * validation failure; we fold it into a short, bounded string so Admin can see
 * the real reason without us persisting a raw provider payload.
 */
export function extractMoyasarError(body: unknown): { type: string | null; message: string | null } {
  const b = (body ?? {}) as Record<string, unknown>;
  const type = b.type != null ? String(b.type).slice(0, 60) : null;
  let message = b.message != null ? String(b.message) : '';

  const errs = b.errors;
  if (errs && typeof errs === 'object' && !Array.isArray(errs)) {
    const parts: string[] = [];
    for (const [field, val] of Object.entries(errs as Record<string, unknown>)) {
      const detail = Array.isArray(val) ? val.map((v) => String(v)).join(', ') : String(val);
      parts.push(`${field}: ${detail}`);
    }
    if (parts.length) message = message ? `${message} (${parts.join('; ')})` : parts.join('; ');
  }

  const trimmed = message.trim();
  return { type, message: trimmed ? trimmed.slice(0, 200) : null };
}

/**
 * A short, customer-safe reason for a failed payment. Moyasar puts the human
 * message on `source.message` (the strings catalogued at
 * https://docs.moyasar.com/guides/references/payment-errors). Bounded and
 * never a raw payload.
 */
export function paymentFailureMessage(payment: unknown): string | null {
  const p = (payment ?? {}) as Record<string, unknown>;
  const source = (p.source ?? {}) as Record<string, unknown>;
  const raw = source.message != null ? String(source.message).trim() : '';
  return raw ? raw.slice(0, 200) : null;
}

// ---------------------------------------------------------------------------
// Allowed IPs — Moyasar LIVE refuses a secret-key call from an unlisted address.
// ---------------------------------------------------------------------------

/** The reason code for that refusal, wherever it is logged or recorded. */
export const MOYASAR_IP_NOT_ALLOWED = 'moyasar_ip_not_allowed';

/** What fixes it, in the words every log line uses. */
export const MOYASAR_IP_NOT_ALLOWED_REMEDY =
  'configure MOYASAR_PROXY_URL and list the proxy IPs in Moyasar Allowed IPs';

/**
 * True when Moyasar refused a request because of the account's Allowed IPs
 * list, not because of the key or the request.
 *
 * Dashboard → Settings → API Keys → Allowed IPs restricts secret-key calls by
 * source address; in LIVE at least one address must be listed, and any other
 * gets 401 `authentication_error` "This IP Address is not whitelisted to do
 * this operation" (https://docs.moyasar.com/guides/dashboard/setting-up-your-ip-whitelist).
 * A wrong or revoked key gets the same status and the same type, so only the
 * message tells the two apart: it must name the IP and the allow-list.
 *
 * The difference matters. A bad key is a credential to fix; a refused address
 * is a network route to fix (moyasarHttp.ts), and the request itself was fine.
 */
export function isMoyasarIpNotAllowed(httpStatus: number, body: unknown): boolean {
  if (httpStatus !== 401) return false;
  const message = extractMoyasarError(body).message ?? '';
  return /\bip\b/i.test(message) && /whitelist|allow/i.test(message);
}

// ---------------------------------------------------------------------------
// Verification binding — the security-critical decision, kept pure and tested.
// ---------------------------------------------------------------------------

/**
 * The stored attempt fields the binding compares against. Mirrors the columns
 * moyasarVerify reads, but as a plain shape so this decision can be unit-tested
 * without a database.
 */
export interface BindingAttempt {
  provider_checkout_ref: string | null;
  amount: number;            // MAJOR units, server-trusted
  currency: string | null;
  mode: string | null;
}

export interface BindingResult {
  hasId: boolean;
  invoiceMatch: boolean;
  amountMatch: boolean;
  currencyMatch: boolean;
  modeMatch: boolean;
  allMatch: boolean;
}

/**
 * Decide whether a retrieved Moyasar payment provably belongs to this attempt.
 *
 * `payment.invoice_id` is the load-bearing check. Moyasar sets it itself when a
 * payment settles an invoice, so it cannot be steered by a customer or an
 * attacker; matching it against the invoice id we stored when we opened the
 * attempt is what stops somebody else's real payment being credited to this
 * order.
 *
 * `metadata` is deliberately NOT compared. Moyasar does not document metadata
 * propagating from an invoice to the payment that settles it, so requiring it
 * would reject legitimate payments; it is written for human reconciliation only.
 *
 * MODE is bound by construction rather than by a field: Moyasar's test and live
 * key spaces are disjoint, and the caller resolves the secret key from the
 * ATTEMPT's stored mode, so a live payment cannot be fetched with the test key
 * that opened a test attempt. `liveMode` is compared only when the caller
 * actually has one (the webhook envelope), as a second check that costs nothing.
 */
export function checkPaymentBinding(
  attempt: BindingAttempt,
  payment: Record<string, unknown>,
  opts: { liveMode?: boolean | null } = {},
): BindingResult {
  const currency = String(attempt.currency ?? 'SAR').toUpperCase();
  const hasId = String(payment.id ?? '').length > 0;
  const invoiceMatch = Boolean(attempt.provider_checkout_ref)
    && String(payment.invoice_id ?? '') === String(attempt.provider_checkout_ref);
  const amountMatch = amountsMatch(Number(attempt.amount), Number(payment.amount ?? -1), currency);
  const currencyMatch = String(payment.currency ?? '').toUpperCase() === currency;
  const modeMatch = opts.liveMode == null || opts.liveMode === (attempt.mode === 'live');
  return {
    hasId,
    invoiceMatch,
    amountMatch,
    currencyMatch,
    modeMatch,
    allMatch: hasId && invoiceMatch && amountMatch && currencyMatch && modeMatch,
  };
}

/**
 * Choose the settled payment from an invoice's `payments` array.
 *
 * An invoice can accumulate several payment attempts — a declined card followed
 * by a successful one leaves both on the invoice. We take a `paid`/`captured`
 * one if it exists, and otherwise return the most recent attempt so the caller
 * can report a real failure reason rather than a bare "pending".
 *
 * `preferredPaymentId` is the payment the attempt already carries in
 * provider_ref. When that one is settled it is chosen over any other, so a
 * second settled payment on the same invoice, which is recorded as a duplicate,
 * can never stand in front of the payment that owns the attempt and keep it
 * from being confirmed.
 */
export function selectInvoicePayment(
  invoice: Record<string, unknown>,
  preferredPaymentId?: string | null,
): Record<string, unknown> | null {
  const payments = Array.isArray(invoice?.payments) ? (invoice.payments as Record<string, unknown>[]) : [];
  if (!payments.length) return null;
  const isSettled = (p: Record<string, unknown>) => {
    const st = String(p?.status ?? '').toLowerCase();
    return st === 'paid' || st === 'captured';
  };
  const preferred = preferredPaymentId
    ? payments.find((p) => isSettled(p) && String(p?.id ?? '') === preferredPaymentId)
    : undefined;
  if (preferred) return preferred;
  const settled = payments.find(isSettled);
  if (settled) return settled;
  // Most recent by created_at, falling back to array order.
  const sorted = [...payments].sort((a, b) =>
    String(b?.created_at ?? '').localeCompare(String(a?.created_at ?? '')));
  return sorted[0] ?? null;
}

// ---------------------------------------------------------------------------
// Duplicate payments — a second settled payment for something already paid.
// ---------------------------------------------------------------------------

/**
 * The failure_code, sync-log error and result reason for a DUPLICATE: a
 * payment that Moyasar holds, that binds to its attempt, and that did not pay
 * the order, because another payment already had.
 *
 * It is recorded the way a binding mismatch is, on a `failed` row, and never
 * as `paid`: every reader of payment_records, the refund worker and the order
 * integrity watchdog included, expects at most one paid row per order. Staff
 * refund it by hand from that row; nothing refunds it automatically.
 */
export const DUPLICATE_PAYMENT = 'duplicate_payment';

/** The failure_message_safe on that row. Staff read it in the console. */
export const DUPLICATE_PAYMENT_MESSAGE = 'Duplicate payment: the order was already paid. Refund this payment.';

/**
 * The message confirm_order_payment raises (P0001) when the order is already
 * paid by a DIFFERENT payment (20261003120000). It is decided under the order's
 * row lock, so two payments confirmed at the same moment cannot both pass it,
 * which the read before the stamp in moyasarVerify.ts cannot promise.
 */
export const ORDER_ALREADY_PAID_BY_ANOTHER = 'order_already_paid_by_another_payment';

/** Is this RPC error confirm_order_payment's "already paid by another payment"? */
export function isOrderAlreadyPaidByAnother(error: { message?: unknown; code?: unknown } | null | undefined): boolean {
  if (!error) return false;
  return String(error.code ?? '') === 'P0001'
    && String(error.message ?? '').includes(ORDER_ALREADY_PAID_BY_ANOTHER);
}

/**
 * Is this RPC error a refusal the function RAISED ON PURPOSE (a plpgsql RAISE, SQLSTATE
 * P0001: "session not payable", "amount does not match")? Anything else (a statement
 * timeout, a deadlock, a dropped connection, a PostgREST or HTTP fault, an empty answer)
 * says nothing about the payment, so it must never be read as "this payment failed".
 * Audit finding F-D2-002 (first F-EFP-04-001): the confirming RPC failing after Moyasar
 * captured the money was answered as a terminal failure and acknowledged, so Moyasar
 * stopped redelivering and the app dropped the saved checkout.
 */
export function isDeliberateRefusal(error: { code?: unknown } | null | undefined): boolean {
  return !!error && String(error.code ?? '') === 'P0001';
}

/**
 * Reasons that mean "our own write, read or confirmation did not complete, the payment
 * may be genuine". Each is answered `pending` (never `failed`), the webhook answers 503 so
 * Moyasar redelivers, and the app keeps its saved checkout.
 */
export const RETRYABLE_CONFIRM_REASONS: ReadonlySet<string> = new Set([
  'stamp_failed', 'readback_failed', 'finalize_unknown', 'confirm_unknown',
]);

export function isRetryableConfirmReason(reason: unknown): boolean {
  return RETRYABLE_CONFIRM_REASONS.has(String(reason ?? ''));
}

/**
 * PostgREST filter that leaves recorded duplicates out of an "attempts" lookup.
 * A duplicate row is a record of money to give back, not an attempt: a lookup
 * that took the newest row as THE attempt would otherwise read a duplicate,
 * which carries no invoice, in place of the attempt whose payment is still
 * being confirmed. `neq` alone would drop the NULL failure_code of every open
 * attempt as well, hence the explicit `is.null`.
 */
export const NOT_A_DUPLICATE_FILTER = `failure_code.is.null,failure_code.neq.${DUPLICATE_PAYMENT}`;

/**
 * Did confirmation attach THIS payment to the order it returned?
 *
 * finalize_checkout_session returns the session's existing order for any
 * payment id once the session is consumed, so its answer alone cannot tell the
 * payment that paid it from a second one. The row carrying this payment id
 * can: the genuine payment's row is `paid` and linked to that order. A second
 * payment's row is still the attempt it was stamped on, unpaid.
 */
export function isGenuineConfirmation(
  row: { status?: unknown; order_id?: unknown } | null | undefined,
  orderId: unknown,
): boolean {
  const order = String(orderId ?? '');
  return Boolean(row) && String(row?.status ?? '') === 'paid' && order !== ''
    && String(row?.order_id ?? '') === order;
}

// ---------------------------------------------------------------------------
// payment-verify for a checkout session whose newest attempt has no invoice.
// ---------------------------------------------------------------------------

export type SessionVerifyVerdict =
  | { kind: 'ask_moyasar' }
  | { kind: 'pending' }
  | { kind: 'terminal'; status: 'expired' | 'cancelled'; messageKey: 'payExpired' | 'payCancelled' };

/**
 * What payment-verify answers for an unconsumed checkout session, decided
 * before it needs the payment configuration or a key.
 *
 * WHY IT EXISTS. Every build of the app saves the session id before it calls
 * payment-initiate, and before EVERY order, cash included, resolves that saved
 * session through payment-verify. Only an answer it treats as terminal
 * ('failed', 'cancelled', 'expired') or 'paid' lets it go; anything else
 * resumes the dead session and places nothing. A session that never got a
 * usable invoice used to be answered 'pending' for ever — a refusal before any
 * attempt (TEST mode, a disabled gateway, a total under the minimum), or a
 * failed invoice create — and that locked the device out of every order. The
 * answer has to come from the server, because that is the only fix that
 * reaches the builds already installed.
 *
 *   - the newest MOYASAR attempt carries an invoice: Moyasar decides
 *     (verifyMoyasarAttempt), exactly as before;
 *   - there is no Moyasar attempt at all (old provider rows do not count), or
 *     the newest one is closed and never got an invoice: terminal. Nothing
 *     can be paid: the customer is handed a checkout URL only after its
 *     invoice id is stored;
 *   - the newest one is 'initiated' with no invoice yet: 'pending' while the
 *     session can still be paid, because an initiate may be in flight or its
 *     invoice reconcilable; terminal once the session is over, because
 *     begin_session_attempt refuses an expired or unpayable session, so no
 *     invoice can ever be opened for it.
 *
 * Terminal is 'expired' / payExpired once the session's expires_at has passed
 * or it is no longer 'pending_payment', else 'cancelled' / payCancelled: both
 * are statuses every shipped build treats as terminal, with keys every build
 * has copy for. NEVER a new key: an old build would print its name.
 *
 * Read-only by design. payment-verify never writes the session: marking it
 * cancelled could race an initiate in flight and refuse a payment the customer
 * then makes, because finalize_checkout_session rejects a cancelled session.
 */
export function decideSessionVerify(input: {
  sessionStatus: unknown;
  sessionExpiresAt: unknown;
  attempt: { status?: unknown; provider_checkout_ref?: unknown } | null | undefined;
  nowMs: number;
}): SessionVerifyVerdict {
  const { attempt } = input;
  if (attempt && String(attempt.provider_checkout_ref ?? '') !== '') return { kind: 'ask_moyasar' };

  const expiresAt = Date.parse(String(input.sessionExpiresAt ?? ''));
  const sessionOver = String(input.sessionStatus ?? '') !== 'pending_payment'
    || (Number.isFinite(expiresAt) && expiresAt <= input.nowMs);

  if (attempt && String(attempt.status ?? '') === 'initiated' && !sessionOver) return { kind: 'pending' };
  return sessionOver
    ? { kind: 'terminal', status: 'expired', messageKey: 'payExpired' }
    : { kind: 'terminal', status: 'cancelled', messageKey: 'payCancelled' };
}

/**
 * The status payment-verify answers for a confirmation result.
 *
 * 'refunded' IS NEVER SENT. Every shipped build before the Moyasar change
 * treats only 'failed', 'cancelled' and 'expired' as terminal for a saved
 * checkout session (the Tap server never produced 'refunded'), so an answer of
 * 'refunded' kept that build resuming the session, and once it expired,
 * refusing every order on the device, cash included. A refunded payment paid
 * for nothing, which is what 'failed' says; its key stays payUnknown, whose
 * copy is true of it ("contact support if an amount was deducted"). A binding
 * mismatch is 'failed' too, as it always was.
 */
export function verifyAnswerStatus(outcome: MoyasarOutcome | 'mismatch', paid: boolean): string {
  if (paid) return 'paid';
  if (outcome === 'mismatch' || outcome === 'refunded') return 'failed';
  return outcome;
}

/** The answers every shipped build treats as terminal for a saved session. */
export const SESSION_TERMINAL_STATUSES: ReadonlySet<string> = new Set(['failed', 'cancelled', 'expired']);

/**
 * What an OLDER invoice of a session says, when the newest attempt's answer
 * would let the app drop the session (terminal) or has no invoice to ask.
 *
 * A session can hold several attempts: one expires, the next opens. A payment
 * made in time on the first invoice can settle after that invoice expired
 * (a slow 3-D Secure), and the webhook then finalizes the session from it. Read
 * only the newest attempt, and a session whose newest attempt never got an
 * invoice was answered 'cancelled' while the older invoice held the captured
 * payment: the app dropped it, placed a cash order, and the late webhook made a
 * second, paid order (review of 2026-11-12).
 *
 *   - 'paid': confirmed from the older invoice;
 *   - 'pending': a payment on it is still in flight, or Moyasar could not be
 *     asked. Only while the session can still be paid: an abandoned 3-D Secure
 *     payment can stay 'initiated' at Moyasar indefinitely, and 'pending' for
 *     ever is the lock-out this file exists to prevent. Past the session's
 *     life the newest attempt's answer stands;
 *   - 'ignore': nothing on it can still pay (no payment ever made, a decline,
 *     a closed invoice, a refund, a mismatch).
 */
export function olderInvoiceVerdict(
  result: { outcome: MoyasarOutcome | 'mismatch'; paid: boolean; reason?: string },
  sessionLive: boolean,
): 'paid' | 'pending' | 'ignore' {
  if (result.paid) return 'paid';
  if (result.reason === 'no_payment') return 'ignore';
  // Moyasar reported this payment captured and bound to the invoice; only OUR
  // read failed (the stamp read-back, or the post-finalize "did it pay" read,
  // which runs after finalize may already have created the order). That is
  // never a reason to let the app drop the session, live or not.
  if (isRetryableConfirmReason(result.reason)) return 'pending';
  if ((result.outcome === 'pending' || result.outcome === 'unknown') && sessionLive) return 'pending';
  return 'ignore';
}

/** Is a checkout session still payable: pending_payment and not past its expires_at. */
export function isSessionLive(status: unknown, expiresAt: unknown, nowMs: number): boolean {
  const at = Date.parse(String(expiresAt ?? ''));
  return String(status ?? '') === 'pending_payment' && !(Number.isFinite(at) && at <= nowMs);
}
