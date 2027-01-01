/**
 * Typed data-access layer over Supabase for the CUSTOMER mobile app.
 *
 * This mirrors the customer-relevant slice of the web app's src/lib/api.ts and
 * calls the EXACT SAME tables and RPCs created by supabase/migrations. RLS is
 * enforced server-side, so these calls are safe from the client:
 *   - anon/customer read the active catalog + app_settings,
 *   - a customer sees only their own orders / addresses,
 *   - orders are created ONLY via the place_order RPC, which recomputes every
 *     amount (subtotal, modifiers, delivery fee, coupon, VAT, loyalty) server-side.
 *
 * Deliberately absent (customer app must never touch these): admin catalog
 * writes, coupon management, integration_settings, and any service-role /
 * payment / SMS / Lazywait call. Those stay server-side behind Edge Functions.
 */
import { isAuthRetryableFetchError } from '@supabase/supabase-js';

import { readLoginFlag, type WhatsAppLoginAvailability } from '../features/auth/loginAvailability';
import type { SuggestedLine } from '../features/cart/cartOrderBody';
import { mapFirstOrderOffer, type FirstOrderOffer } from '../features/checkout/firstOrderGift';
import {
  APP_SETTINGS_SELECT, BRANCH_SELECT, CATEGORY_SELECT, MODIFIER_GROUP_SELECT, MODIFIER_SELECT,
  PRODUCT_SELECT, PRODUCT_VARIANT_SELECT,
} from '../lib/catalogSelect';
import { mapLoyaltyRedemption, mapPaymentMethodSettings } from '../lib/mappers';
import { CUSTOMER_ORDER_SELECT } from '../lib/orderSelect';
import { resolveStartSession } from '../lib/startSession';
import { readStoredSession, supabase } from '../lib/supabase';
import { regionalFunction } from '../lib/functionRegion';
import {
  isEmptyPatch, requireCustomerId, toAddressInsert, toAddressPatch, type AddressInput,
} from './addressPayload';
import type {
  DbAddress, DbAppSettings, DbBranch, DbBranchAvailability, DbBranchDeliveryZone,
  DbBranchModifierAvailability,
  DbBranchVariantAvailability, DbCategory,
  DbHomepageBanner, DbLegalDocument, DbModifier, DbModifierGroup, DbCustomerOrderWithItems, DbOrder,
  DbProduct, DbProductModifierGroup, DbProductVariant, DbProfile, DbPushDevice, OrderType,
} from '../types/db';
import type { LoyaltyRedemptionSettings } from '../types/models';
import type { PaymentMethodSettings } from '../lib/payment';

/** Return the data or throw the PostgREST error (never a silent null). */
function ok<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data as T;
}

/**
 * A PostgREST error as an Error that KEEPS its SQLSTATE.
 *
 * `ok()` throws away everything but the message, which is fine for reads but not
 * for the address writes: telling a foreign-key violation (the address is tied
 * to a payment in progress) apart from a generic failure is the difference
 * between a useful message and "something went wrong". See classifyAddressError.
 */
function codedError(error: { message: string; code?: string }): Error {
  const e = new Error(error.message) as Error & { code?: string };
  if (error.code) e.code = error.code;
  return e;
}

/** ok(), preserving the SQLSTATE. */
function okCoded<T>(res: { data: T | null; error: { message: string; code?: string } | null }): T {
  if (res.error) throw codedError(res.error);
  return res.data as T;
}

// ---------------------------------------------------------------------------
// Auth / session
// ---------------------------------------------------------------------------
export const auth = {
  /** Who is signed in at launch; still them when the refresh had no connection. */
  async startSession() {
    return resolveStartSession({
      getSession: async () => {
        const { data, error } = await supabase.auth.getSession();
        return { userId: data.session?.user?.id ?? null, error };
      },
      isRetryable: isAuthRetryableFetchError,
      readStored: readStoredSession,
    });
  },
  /**
   * An INITIAL_SESSION with no session is not a sign-out: it also arrives when
   * the launch refresh had no connection. `startSession` settles the launch.
   */
  onChange(cb: (userId: string | null) => void) {
    return supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'INITIAL_SESSION' && !session) return;
      cb(session?.user?.id ?? null);
    });
  },
  // --- Customer WhatsApp login: the app's ONLY login path ---------------------
  // There is deliberately no email/password sign-in or sign-up here. Customers
  // authenticate with a Saudi mobile (+9665XXXXXXXX) over WhatsApp; staff use
  // the web dashboard. Normalize with `lib/phone.toSaudiE164` before calling.
  //
  // signInWithOtp asks Supabase Auth to GENERATE the login OTP; Supabase then
  // calls our `auth-send-sms-whatsapp` Send SMS Hook to deliver it over WhatsApp.
  // No code is generated here and no custom OTP table is involved in login.
  async signInWithPhone(phone: string) {
    const { error } = await supabase.auth.signInWithOtp({ phone });
    if (error) throw new Error(error.message);
  },
  // verifyOtp with type 'sms' returns a REAL authenticated session (persisted by
  // the existing supabase-js session handling). This is what logs a customer in;
  // the retired custom whatsapp-verify-otp function never issued a session.
  async verifyPhone(phone: string, token: string) {
    const { data, error } = await supabase.auth.verifyOtp({ phone, token, type: 'sms' });
    if (error) throw new Error(error.message);
    return data.session;
  },
  /**
   * Throws when the server call fails: supabase-js then KEEPS the stored session,
   * so reporting "signed out" would show the guest screen over a live session
   * (audit finding F-TA3-001).
   */
  async signOut() {
    const { error } = await supabase.auth.signOut();
    if (error) throw new Error(error.message);
  },
  async myProfile(): Promise<DbProfile | null> {
    const { data: { user }, error } = await supabase.auth.getUser();
    // No connection is not "no profile": the caller keeps what it has and retries.
    if (error && isAuthRetryableFetchError(error)) throw new Error(error.message);
    if (!user) return null;
    return ok(await supabase.from('profiles').select('*').eq('id', user.id).maybeSingle());
  },
  // Anon-safe feature flag (boolean only, no secrets) telling the pre-login UI
  // whether WhatsApp login is fully configured + enabled.
  //
  // TRI-STATE on purpose. A failed read ('unknown') must NOT be reported as
  // 'disabled': WhatsApp is the only login path, so treating a transient RPC /
  // RLS / network error as "off" would lock every customer out of an app that
  // works. See features/auth/loginAvailability.ts — the caller shows the form on
  // 'unknown' and lets the Send SMS hook (which fails closed) be the authority.
  async whatsappLoginAvailability(): Promise<WhatsAppLoginAvailability> {
    return readLoginFlag(async () => supabase.rpc('whatsapp_login_enabled'));
  },
};

// ---------------------------------------------------------------------------
// Catalog (public reads under RLS)
// ---------------------------------------------------------------------------
// The six menu tables and `app_settings` are read with EXPLICIT column lists
// (lib/catalogSelect.ts), not `select('*')`. PostgREST refuses the whole select
// when one listed column is missing, so a column goes into a list only once the
// migration adding it is applied in Production; catalogSelect.test.ts pins the
// lists to what the mappers read.
export const catalog = {
  branches: async () => ok<DbBranch[]>(await supabase.from('branches').select(BRANCH_SELECT).order('name_en')),
  categories: async () =>
    ok<DbCategory[]>(await supabase.from('categories').select(CATEGORY_SELECT).order('sort_order')),
  // Homepage banners: RLS returns only ACTIVE, in-window rows to anon/customers.
  // Ordered here (sort_order asc, then newest) so the carousel needs no client filtering.
  banners: async () => ok<DbHomepageBanner[]>(await supabase
    .from('homepage_banners')
    .select('id, title_en, title_ar, image_url, is_active, sort_order, starts_at, ends_at, action_type, action_value, created_at')
    .order('sort_order', { ascending: true })
    .order('created_at', { ascending: false })),
  products: async () =>
    ok<DbProduct[]>(await supabase.from('products').select(PRODUCT_SELECT).order('sort_order')),
  /** Price tiers. RLS returns only active rows to a customer. */
  productVariants: async () => ok<DbProductVariant[]>(await supabase
    .from('product_variants')
    .select(PRODUCT_VARIANT_SELECT)
    .order('sort_order')),
  modifierGroups: async () =>
    ok<DbModifierGroup[]>(await supabase.from('modifier_groups').select(MODIFIER_GROUP_SELECT)),
  modifiers: async () =>
    ok<DbModifier[]>(await supabase.from('modifiers').select(MODIFIER_SELECT).order('sort_order')),
  productModifierGroups: async () =>
    ok<DbProductModifierGroup[]>(await supabase.from('product_modifier_groups').select('*')),
  availability: async () =>
    ok<DbBranchAvailability[]>(await supabase.from('branch_product_availability').select('*')),
  /**
   * Per-branch OPTION availability. Same shape and same exception-only storage
   * as product availability: an absent row means the option is on sale.
   */
  modifierAvailability: async () =>
    ok<DbBranchModifierAvailability[]>(
      await supabase.from('branch_modifier_availability').select('*')),
  /**
   * Per-branch PRICE TIER availability. Same exception-only storage again — an
   * absent row means the size is on sale.
   *
   * `snoozed_until` is selected, unlike the two above, because the client has to
   * apply the LAZY-EXPIRY rule itself: a timer that has run out is not a
   * closure, and the sweeper may not have ticked yet. `place_order` applies the
   * identical rule server-side, so a client that got this wrong would only ever
   * be stricter than the server, never looser.
   *
   * THE ONLY CATALOG READ THAT SWALLOWS ITS ERROR, and the reason matters.
   * `all()` is one `Promise.all` and `ok()` throws, so ANY rejection here fails
   * the WHOLE menu load and the customer sees an error screen instead of the
   * menu. `branch_variant_availability` arrived in `20260923120000`, and
   * applying a migration is a separate owner action that can land after a build
   * ships — against a project without it, PostgREST answers `404` and every
   * customer on that build loses the menu entirely. That is the
   * `orders.is_comped` outage wearing this feature's clothes.
   *
   * An empty list is not a fallback, it is the CORRECT answer here: the table
   * stores exceptions only, so "no rows" means "no size is closed" — the same
   * direction as `isVariantAvailable`'s `?? true`, and the same direction a
   * missing table implies. `place_order` remains the authority either way, so
   * the worst case is a customer meeting the refusal at checkout rather than on
   * the menu, which is exactly where they were before this feature existed.
   */
  variantAvailability: async (): Promise<DbBranchVariantAvailability[]> => {
    const { data, error } = await supabase
      .from('branch_variant_availability')
      .select('branch_id, variant_id, is_available, snoozed_until');
    if (error) return [];
    return (data ?? []) as DbBranchVariantAvailability[];
  },
  settings: async () =>
    ok<DbAppSettings>(await supabase.from('app_settings').select(APP_SETTINGS_SELECT).eq('id', true).single()),
  /**
   * The settings the server's points redemption reads, right now:
   * `loyalty_enabled`, `loyalty_pickup_only`, `min_points_to_redeem` and
   * `discount_per_point`. `null` when they could not be read.
   *
   * One narrow read of four columns, for checkout. `CatalogProvider` maps the
   * whole settings row once at launch and its foreground refresh does not
   * re-read it, so an administrator changing any of these mid-checkout would
   * otherwise leave the summary showing a points discount `place_order` does
   * not give -- the customer charged more than they were shown, or points
   * spent that the screen said would not be. Checkout reads this when it opens,
   * when the points switch is turned on, and just before an order is
   * submitted; `decideLoyaltyChannelChange` and `decideLoyaltyRedemptionChange`
   * (checkoutGuards.ts) decide what to do with the answer. This only fetches it.
   *
   * Until 2026-11-17 this read only `loyalty_pickup_only`
   * (`readLoyaltyPickupOnly`). `app_settings` is readable by `authenticated`
   * and `anon` at TABLE level with a `using (true)` policy
   * (20260707120600_app_settings), and the launch read already selects all four.
   *
   * `null` rather than a thrown error, and rather than a safe default, because
   * the guards must be able to tell "could not read" from "the rule changed":
   * an unknown answer never blocks an order, and the screen keeps the
   * launch-time values. Same contract as `compMembership.readComped()` below.
   * `mapLoyaltyRedemption` returns `null` for a row whose minimum or point
   * value is unusable, for the same reason.
   */
  async readLoyaltyRedemption(): Promise<LoyaltyRedemptionSettings | null> {
    const { data, error } = await supabase
      .from('app_settings')
      .select('loyalty_enabled, loyalty_pickup_only, min_points_to_redeem, discount_per_point')
      .eq('id', true)
      .maybeSingle();
    if (error || !data) return null;
    return mapLoyaltyRedemption(data as Parameters<typeof mapLoyaltyRedemption>[0]);
  },
  /**
   * The payment switches, re-read on demand (`CatalogProvider.refreshPayment`).
   *
   * Without it an app left open kept offering a method an administrator had
   * switched off, and the server refused the order (2026-12-27).
   *
   * `null` when it could not be read, so a failed read is never mistaken for
   * "switched off". Same contract as `readLoyaltyRedemption` above.
   */
  async readPaymentSettings(): Promise<PaymentMethodSettings | null> {
    const { data, error } = await supabase
      .from('app_settings')
      .select('online_payment_enabled, cash_payment_enabled, default_payment_method, payment_outage_mode_enabled')
      .eq('id', true)
      .maybeSingle();
    if (error || !data) return null;
    return mapPaymentMethodSettings(data as Parameters<typeof mapPaymentMethodSettings>[0]);
  },
  /**
   * The expiry schedule, re-read on demand.
   *
   * `CatalogProvider` loads settings once at mount and its foreground refresh
   * covers availability and branches only, so a session left open across an
   * administrator enabling expiry would show no warning at all — and the
   * customer would lose points having been promised a notice. Same shape and
   * same reason as `readLoyaltyPickupOnly` above.
   *
   * Returns null on any failure, which the caller treats as "keep what you
   * have": a failed read must never invent or erase a date.
   */
  async readLoyaltyExpiry(): Promise<{ enabled: boolean; nextRunOn: string | null } | null> {
    const { data, error } = await supabase
      .from('app_settings')
      .select('loyalty_expiry_enabled, loyalty_expiry_next_run_on')
      .eq('id', true)
      .maybeSingle();
    if (error || !data) return null;
    const row = data as { loyalty_expiry_enabled?: boolean | null; loyalty_expiry_next_run_on?: string | null };
    return { enabled: row.loyalty_expiry_enabled ?? false, nextRunOn: row.loyalty_expiry_next_run_on ?? null };
  },
  /** Active delivery zones (safe columns only — never `updated_by`). */
  deliveryZones: async () =>
    ok<DbBranchDeliveryZone[]>(await supabase
      .from('branch_delivery_zones')
      .select('id, branch_id, name, zone_geojson, is_active')
      .eq('is_active', true)),
  /** Fetch the whole menu graph in parallel (one app-open round of requests). */
  async all() {
    const [branches, categories, products, productVariants, modifierGroups, modifiers, links, availability,
           modifierAvailability, settings, deliveryZones, variantAvailability] =
      await Promise.all([
        this.branches(), this.categories(), this.products(), this.productVariants(),
        this.modifierGroups(),
        this.modifiers(), this.productModifierGroups(), this.availability(),
        this.modifierAvailability(), this.settings(),
        this.deliveryZones(), this.variantAvailability(),
      ]);
    return { branches, categories, products, productVariants, modifierGroups, modifiers, links, availability,
             modifierAvailability, settings, deliveryZones, variantAvailability };
  },
};

// ---------------------------------------------------------------------------
// Orders
// ---------------------------------------------------------------------------
export interface PlaceOrderInput {
  branchId: string;
  orderType: OrderType;
  /**
   * `variant_id` is the chosen price tier. place_order REFUSES a product that
   * has tiers and was sent without one, rather than guessing a price.
   */
  items: { product_id: string; quantity: number; variant_id?: string; modifier_ids?: string[] }[];
  addressId?: string | null;
  couponCode?: string | null;
  notes?: string | null;
  loyaltyPoints?: number;
  /** Retry-safe key: a repeated submit with the same key returns the same order. */
  idempotencyKey?: string | null;
  /** 'online' | 'cash' — availability is admin-controlled; place_order re-validates. */
  paymentMethod?: 'online' | 'cash' | null;
}
// ---------------------------------------------------------------------------
// Legal / policy documents — RLS returns only ACTIVE rows to anon/customers.
// ---------------------------------------------------------------------------
export const legal = {
  list: async () => ok<DbLegalDocument[]>(await supabase
    .from('legal_documents')
    .select('id, document_type, title_ar, title_en, content_ar, content_en, version, effective_date, is_active')),
  byType: async (type: string) => {
    const { data, error } = await supabase
      .from('legal_documents')
      .select('id, document_type, title_ar, title_en, content_ar, content_en, version, effective_date, is_active')
      .eq('document_type', type)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return data as DbLegalDocument | null;
  },
};

/** Order + nested lines/modifiers — the one nested order shape the app reads. */
// Explicit customer-safe column list — NEVER `*`. The internal SM-… order number
// and operational columns (including the POS fencing token) must not reach a
// customer device. See lib/orderSelect.ts and its contract test.
const ORDER_WITH_ITEMS_SELECT = CUSTOMER_ORDER_SELECT;

/** The `error` field of an Edge Function's error body, or the client's own message. */
async function functionErrorText(error: { message: string }): Promise<string> {
  const ctx = (error as { context?: { json?: () => Promise<{ error?: unknown }> } }).context;
  try {
    const body = ctx?.json ? await ctx.json() : null;
    if (body && typeof body.error === 'string' && body.error) return body.error;
  } catch { /* keep the client's message */ }
  return error.message;
}

export const orders = {
  // REMOVED: `orders.place()`.
  //
  // It called the place_order RPC directly and typed the result as `DbOrder` —
  // the whole `public.orders` row, including the internal SM-… `order_number`
  // and every operational column. It had no callers (the app creates orders
  // through `placeAndSync` → the order-intake Edge Function, which returns an
  // explicit customer-safe column list), but it left a dormant contract that
  // would have reintroduced the exposure the moment anyone wired it up.
  //
  // Order creation from the client goes through `placeAndSync` only. Nothing in
  // the customer app may receive a raw `public.orders` row — see
  // lib/orderSelect.ts and its contract test.
  /**
   * Create the order AND synchronously sync it to Lazywait POS via the
   * `order-intake` Edge Function, so the receipt can show the POS order number
   * (e.g. "#5"). The server bounds the wait (~10s) and, if the POS is slow/down,
   * returns the order WITHOUT a POS number — the order is still placed and the
   * background worker finishes the sync, so the app just falls back to the SM-…
   * number. place_order stays the authoritative order creation inside it.
   */
  async placeAndSync(input: PlaceOrderInput): Promise<DbCustomerOrderWithItems> {
    const { data, error } = await supabase.functions.invoke(regionalFunction('order-intake'), {
      body: {
        branchId: input.branchId,
        orderType: input.orderType,
        items: input.items,
        addressId: input.addressId ?? null,
        couponCode: input.couponCode ?? null,
        notes: input.notes ?? null,
        loyaltyPoints: input.loyaltyPoints ?? 0,
        idempotencyKey: input.idempotencyKey ?? null,
        paymentMethod: input.paymentMethod ?? null,
      },
    });
    // A refusal arrives as a non-2xx response, which supabase-js reports as
    // "Edge Function returned a non-2xx status code" with the body left on
    // `context`. Read the server's sentence out of it, so the checkout's
    // failureMessage can recognise an order limit and show it in the
    // customer's language instead of a generic apology.
    if (error) throw new Error(await functionErrorText(error));
    const res = (data ?? {}) as { order?: DbCustomerOrderWithItems; error?: string };
    if (res.error) throw new Error(res.error);
    if (!res.order) throw new Error('Order was not created.');
    return res.order;
  },
  /**
   * RLS returns only the signed-in customer's own orders, newest first, capped
   * to a recent page (`limit`) — My Orders is a recent-history view and must
   * not re-download the customer's entire nested history on every tab focus.
   *
   * An unpaid ONLINE order is a checkout-in-progress, not a real order, and must
   * never surface in My Orders until the backend has verified payment. We hide
   * exactly those rows (payment_method = 'online' AND payment_status <> 'paid').
   * Cash orders and paid online orders always show; a null payment_method
   * (legacy rows) is treated as not-online and shown. RLS is intentionally NOT
   * tightened — payment-verify, the retry flow, and the receipt screen still
   * read the pending order by id.
   */
  listWithItems: async (limit = 20) =>
    ok<DbCustomerOrderWithItems[]>(await supabase
      .from('orders')
      .select(ORDER_WITH_ITEMS_SELECT)
      .or('payment_method.is.null,payment_method.neq.online,payment_status.eq.paid')
      .order('created_at', { ascending: false })
      .limit(limit)),
  /** A single order with its lines (RLS still scopes it to the owner). */
  byId: async (id: string) =>
    ok<DbCustomerOrderWithItems>(await supabase
      .from('orders')
      .select(ORDER_WITH_ITEMS_SELECT)
      .eq('id', id)
      .single()),
  /**
   * Customer "Resend order" for a paid/cash order that provably never reached the
   * branch. The SERVER owns every rule: ownership, the proven-not-sent safety
   * check (a resend can never duplicate a POS ticket) and the attempt budget.
   *
   * The response deliberately carries NO counter — only an opaque outcome plus
   * the freshly derived state, so the attempt limit is never disclosed to the
   * client. One refusal adds a reason (20261012120000): a CANCELLED order is
   * answered with `reason: 'order_cancelled'` and an English `message`, which
   * discloses nothing the customer cannot already see. ReceiptScreen shows its
   * own translation of that message.
   *
   * DO NOT RENDER FROM `state`. This comment used to end "the UI renders from
   * `state` alone", and that was never what the caller did: ReceiptScreen
   * discards this response and re-reads the row, deriving locally — "the RPC's
   * own outcome is advisory, the row is the truth". That accident is the
   * OUTERMOST of three barriers that kept a SQL/TypeScript divergence in
   * customer_order_state off a customer screen on 2026-08-28 (the others: the
   * read contract grants raw columns, never a state string, and every surface
   * derives locally) — and it is the only one a future caller could remove by
   * following this comment as it used to read. The two implementations are kept
   * in step by features/orders/orderConfirmationSqlParity.test.ts, but the row
   * remains the authority for what is displayed; `state` is advisory only.
   */
  requestResend: async (id: string) =>
    ok<{ outcome: 'accepted' | 'unavailable'; state: string; reason?: string; message?: string }>(
      await supabase.rpc('request_customer_pos_resend', { p_order_id: id })),
};

/** A temporary, pre-payment checkout session (NOT an order). */
export interface DbCheckoutSession {
  id: string;
  total: number | string;
  currency: string;
  status: string;
  order_id: string | null;
}

/**
 * Tell the console's report which lines came from the "You might also like"
 * strip, under the key the order is about to be placed with. Never awaited and
 * never throws: a lost report row must not touch an order.
 */
export function recordOrderSuggestions(idempotencyKey: string, lines: SuggestedLine[]): void {
  if (lines.length === 0) return;
  void (async () => {
    try {
      await supabase.rpc('record_order_suggestions', {
        p_idempotency_key: idempotencyKey,
        p_lines: lines,
      });
    } catch {
      /* the report misses one order */
    }
  })();
}

export const checkout = {
  /**
   * Online only: validate + price the cart server-side and open a temporary
   * checkout session. NO order is created here — the order is created only after
   * the payment is verified. Retry-safe via the cart idempotency key.
   */
  begin: async (input: PlaceOrderInput): Promise<DbCheckoutSession> =>
    ok<DbCheckoutSession>(await supabase.rpc('begin_checkout_session', {
      p_branch_id: input.branchId,
      p_order_type: input.orderType,
      p_items: input.items,
      p_address_id: input.addressId ?? null,
      p_coupon_code: input.couponCode ?? null,
      p_notes: input.notes ?? null,
      p_loyalty_points: input.loyaltyPoints ?? 0,
      p_idempotency_key: input.idempotencyKey ?? null,
    })),
  /**
   * The server total of one of the caller's own sessions (RLS
   * checkout_sessions_select_own), or null when it cannot be read. The checkout
   * screen compares it with the total it shows before it reopens a saved
   * checkout's payment page (F-X02-001).
   */
  sessionTotal: async (sessionId: string): Promise<number | null> => {
    try {
      const { data, error } = await supabase
        .from('checkout_sessions')
        .select('total')
        .eq('id', sessionId)
        .maybeSingle();
      if (error || !data) return null;
      const n = Number((data as { total: unknown }).total);
      return Number.isFinite(n) ? n : null;
    } catch {
      return null;
    }
  },
  /**
   * The account's newest card checkout that is still waiting for its payment,
   * or null. Used once per sign-in when this phone holds no saved checkout (the
   * app was reinstalled, or the payment began on another phone). Filtered by
   * customer explicitly: row level security lets staff read every session.
   */
  latestOpenSession: async (userId: string, sinceMs: number): Promise<string | null> => {
    try {
      const { data, error } = await supabase
        .from('checkout_sessions')
        .select('id')
        .eq('customer_id', userId)
        .eq('status', 'pending_payment')
        .is('order_id', null)
        .gte('created_at', new Date(sinceMs).toISOString())
        .order('created_at', { ascending: false })
        .limit(1)
        .maybeSingle();
      return error || !data ? null : String((data as { id: unknown }).id);
    } catch {
      return null;
    }
  },
};

// ---------------------------------------------------------------------------
// Online payment through Moyasar's hosted invoice page. The app NEVER trusts
// the redirect result — it opens the invoice URL, then calls payment-verify,
// which fetches the invoice and its payment server-side and confirms only on a
// clean `paid`. No secret key ever reaches the app; amounts/status are always
// server-authoritative.
// ---------------------------------------------------------------------------
export interface PaymentInitiateResult {
  provider?: string;
  status?: string;            // 'disabled' | 'already_paid' | undefined
  reason?: string;            // with 'disabled': 'test_mode' (gateway in TEST mode) or 'amount_below_minimum' (total under 1.00 SAR)
  mode?: string;              // 'test' | 'live'
  invoiceId?: string;         // the Moyasar invoice id
  checkoutUrl?: string | null;
  needsVerify?: boolean;
  checkoutSessionId?: string;
  orderId?: string | null;    // set when status === 'already_paid' (session flow)
}
// No `orderNumber`: the internal SM-… id is never returned to a customer client
// (Issue #94). The app navigates by orderId and renders the branch's number only.
export interface PaymentVerifyResult {
  status: string;
  messageKey?: string;
  orderId?: string | null;
  /** With 'pending': a payment is under way or captured, so do not offer to pay again. */
  processing?: boolean;
}
/**
 * A payment function's refusal: the server's `error` text as the message, and
 * its machine `code` when it sent one (e.g. `session_not_found`, read by
 * pendingSession.isSessionGoneError). The message is never shown to a customer.
 */
export class PaymentFnError extends Error {
  readonly code: string | null;
  constructor(message: string, code: string | null) {
    super(message);
    this.name = 'PaymentFnError';
    this.code = code;
  }
}
async function invokePaymentFn<T>(fn: string, body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke(regionalFunction(fn), { body });
  if (error) {
    let msg = error.message;
    let code: string | null = null;
    const ctx = (error as { context?: { json?: () => Promise<{ error?: string; code?: unknown }> } }).context;
    try {
      const b = ctx?.json ? await ctx.json() : null;
      if (b?.error) msg = b.error;
      if (typeof b?.code === 'string') code = b.code;
    } catch { /* keep msg */ }
    throw new PaymentFnError(msg, code);
  }
  return data as T;
}
export const payments = {
  /** Start (or reuse) a Moyasar invoice for a CHECKOUT SESSION (order not yet created). */
  initiateSession: (checkoutSessionId: string, language: 'ar' | 'en') =>
    invokePaymentFn<PaymentInitiateResult>('payment-initiate', { checkoutSessionId, language }),
  /** Verify a session's payment; on 'paid' the response carries the created orderId. */
  verifySession: (checkoutSessionId: string) =>
    invokePaymentFn<PaymentVerifyResult>('payment-verify', { checkoutSessionId }),
  /**
   * Drop a checkout the customer replaced by changing their cart. The server
   * does so only when nobody has started paying it (cancelling its invoice at
   * Moyasar first) and otherwise answers 'pending', so the old checkout is
   * resumed. A server without the action answers a plain verify, likewise.
   */
  abandonSession: (checkoutSessionId: string) =>
    invokePaymentFn<PaymentVerifyResult>('payment-verify', { checkoutSessionId, action: 'abandon' }),
};

// ---------------------------------------------------------------------------
// Coupons (validation RPC only — codes are never client-readable)
// ---------------------------------------------------------------------------
/**
 * What this order will EARN, answered by the server.
 *
 * The customer asked to be told the figure at checkout. It is fetched rather
 * than computed here on purpose: the earning rule already lives in two SQL
 * functions that must agree (`place_order` and `compute_order_snapshot`), and a
 * third copy in the client would be a number that drifts from the points
 * actually granted — the exact failure `previewTotals.ts` is careful NOT to
 * introduce. `preview_loyalty_points` is a narrow SECURITY DEFINER wrapper that
 * takes the customer from `auth.uid()` and returns only these four figures.
 *
 * Returns `null` on ANY failure, including the deliberate raises for an invalid
 * cart. A preview must never block an order, so the caller shows nothing.
 */
export const loyaltyPreview = {
  async points(input: {
    branchId: string;
    orderType: 'delivery' | 'pickup';
    items: unknown;
    addressId?: string | null;
    couponCode?: string | null;
    loyaltyPoints?: number;
  }): Promise<{ earned: number; redeemed: number } | null> {
    try {
      const { data, error } = await supabase.rpc('preview_loyalty_points', {
        p_branch_id: input.branchId,
        p_order_type: input.orderType,
        p_items: input.items,
        p_address_id: input.addressId ?? null,
        p_coupon_code: input.couponCode ?? null,
        p_loyalty_points: input.loyaltyPoints ?? 0,
      });
      if (error || !data) return null;
      const row = data as { loyalty_points_earned?: number; loyalty_points_redeemed?: number };
      return {
        earned: Number(row.loyalty_points_earned ?? 0),
        redeemed: Number(row.loyalty_points_redeemed ?? 0),
      };
    } catch {
      return null;
    }
  },
};

export const coupons = {
  async validate(code: string, subtotal: number) {
    const rows = ok<{ valid: boolean; code: string; discount_amount: number; message: string }[]>(
      await supabase.rpc('validate_coupon', { p_code: code, p_subtotal: subtotal }),
    );
    return rows[0];
  },
};

// ---------------------------------------------------------------------------
// The first-order gift (first_order_offer, 20261227120000)
// ---------------------------------------------------------------------------
export const firstOrderGift = {
  /**
   * The gift this customer may use now. `null` = there is none for them;
   * `undefined` = it could not be read, which must never be taken for "none".
   */
  async offer(): Promise<FirstOrderOffer | null | undefined> {
    try {
      const { data, error } = await supabase.rpc('first_order_offer');
      return error ? undefined : mapFirstOrderOffer(data);
    } catch {
      return undefined;
    }
  },
};

// ---------------------------------------------------------------------------
// Comped membership (public.comp_members)
//
// DISPLAY ONLY. `place_order` and `compute_order_snapshot` read the same table
// themselves and never trust anything the client sends, so this cannot change
// what a customer is charged - it only stops the checkout screen quoting a
// price the customer will not be asked for.
//
// RLS lets a customer read exactly one row: their own. A missing row and an
// inactive row are the same answer, which is why this returns a plain boolean.
// ---------------------------------------------------------------------------
export const compMembership = {
  /**
   * Whether the signed-in customer currently orders at no charge, or `null`
   * when it could not be determined (signed out, network failure, RLS refusal).
   *
   * The three-state answer exists because the two callers want opposite things
   * from a failure. Painting the screen wants a definite answer and a safe
   * default; re-checking at submission wants to know that it does NOT have one,
   * so it can leave the server as the authority instead of blocking a valid
   * order on a flaky network — exactly what `refreshAvailability` already does
   * a few lines earlier in the same function.
   *
   * Only these two columns are readable: `note` holds the administrator's
   * private reason and is not granted to the customer.
   */
  async readComped(): Promise<boolean | null> {
    const { data: { user } } = await supabase.auth.getUser();
    if (!user?.id) return null;
    const { data, error } = await supabase
      .from('comp_members')
      .select('profile_id, is_active')
      .eq('profile_id', user.id)
      .maybeSingle();
    if (error) return null;
    return Boolean(data?.is_active);
  },

  /**
   * The same question with a safe default for painting the screen.
   *
   * Showing full price to a comped customer is a cosmetic disappointment;
   * showing 0.00 to someone who will be charged is a broken promise. That
   * asymmetry is why an unknown answer resolves to `false`.
   */
  async isComped(): Promise<boolean> {
    return (await compMembership.readComped()) ?? false;
  },
};

// ---------------------------------------------------------------------------
// Addresses (customer-owned, RLS-isolated)
//
// The payload/ownership/error rules live in services/addressPayload.ts, which is
// framework-free so the vitest suite can exercise them; this module is only the
// Supabase plumbing around them.
// ---------------------------------------------------------------------------
export type { AddressInput } from './addressPayload';

export const addresses = {
  listMine: async () => ok<DbAddress[]>(await supabase.from('addresses').select('*').order('created_at')),
  /** Create an address for the signed-in customer (RLS forces customer_id). The
   *  map picker writes the coordinates place_order validates against zones. */
  async create(input: AddressInput): Promise<DbAddress> {
    const { data: { user } } = await supabase.auth.getUser();
    // Stamped from the live session, never from the caller.
    const customerId = requireCustomerId(user?.id);
    return okCoded<DbAddress>(
      await supabase.from('addresses').insert(toAddressInsert(input, customerId)).select('*').single(),
    );
  },
  /** Update an existing address (RLS scopes it to the owner). */
  async update(id: string, patch: Partial<AddressInput>): Promise<DbAddress> {
    const row = toAddressPatch(patch);
    if (isEmptyPatch(row)) {
      // Nothing changed. PostgREST rejects an empty body, and issuing the write
      // anyway would surface a confusing error for a no-op save.
      return okCoded<DbAddress>(await supabase.from('addresses').select('*').eq('id', id).single());
    }
    return okCoded<DbAddress>(await supabase.from('addresses').update(row).eq('id', id).select('*').single());
  },
  /**
   * Delete an address. RLS scopes it to the owner, so an id belonging to another
   * customer deletes nothing rather than erroring.
   *
   * Both tables that reference an address are ON DELETE SET NULL — `orders`
   * since 20260707120500 and `checkout_sessions` since 20260801120100 — and
   * each keeps its own snapshot of the address it was priced against, so a
   * delete costs the customer no history and changes no order or payment. A
   * residual 23503 is therefore an unexpected constraint rather than a
   * documented dead end; see classifyAddressError.
   */
  async remove(id: string): Promise<void> {
    const res = await supabase.from('addresses').delete().eq('id', id);
    if (res.error) throw codedError(res.error);
  },
  /**
   * Make one address the customer's default.
   *
   * A single write: the database clears the previous default (see the
   * address_single_default migration). Doing it client-side would mean two
   * round-trips with a window in which the customer has two defaults or none.
   */
  async setDefault(id: string): Promise<DbAddress> {
    return okCoded<DbAddress>(
      await supabase.from('addresses').update({ is_default: true }).eq('id', id).select('*').single(),
    );
  },
};

// ---------------------------------------------------------------------------
// Profile (self-service writes)
// ---------------------------------------------------------------------------
// (Removed `profile.updateName` on 2026-09-02 — it had no call site anywhere in
//  the repository. `updateCustomerProfile` in features/profile/profileService.ts
//  supersedes it: same guarded write, plus `email`, and it is what EditableName
//  actually calls. The authorization argument below moved with it — `profiles`
//  grants UPDATE on (full_name, phone_number, email) to `authenticated` only and
//  `profiles_update_own_or_admin` scopes it to `id = auth.uid()`.)

// ---------------------------------------------------------------------------
// WhatsApp OTP (profile phone verification) — REMOVED FROM THE APP 2026-09-02
// ---------------------------------------------------------------------------
// `whatsappOtp.send`/`.verify` wrapped the `whatsapp-send-otp` and
// `whatsapp-verify-otp` Edge Functions for the Profile verification card. That
// card lost its entry point on 2026-08-13 (99dc6dd, the approved iOS UX batch)
// and the component was deleted on 2026-09-02, leaving these two wrappers with
// no caller anywhere in the repository.
//
// Nothing is lost: the OTP LOGIN path does not go through here at all — it uses
// Supabase Auth (see the `auth` section above), and the
// `handle_auth_user_phone_confirmed` trigger sets `profiles.phone_verified` on
// every successful login, which is what made the Profile card redundant.
//
// The two Edge Functions' source was removed from the repository on 2026-12-15,
// on the owner's decision; neither had a caller (the admin console's test-send
// calls `whatsapp-test-config`, not `whatsapp-send-otp`). Both stay DEPLOYED
// until the owner deletes them in the Supabase dashboard, an owner action under
// CLAUDE.md §5 — see docs/WHATSAPP_LOGIN.md §9 and docs/OWNER_ACTIONS.md.

// ---------------------------------------------------------------------------
// Push devices (customer-owned rows; RLS restricts every operation to
// auth.uid() = customer_id). Registration happens ONLY after the customer
// turns a notification toggle on (clear-context permission flow); sending is
// entirely server-side (push-dispatch) and admin/master-flag gated.
// ---------------------------------------------------------------------------
export const pushDevices = {
  /** All of MY device rows (RLS-scoped). */
  mine: async () => ok<DbPushDevice[]>(await supabase.from('push_devices').select('*')),
  /**
   * Register or refresh THIS device. SECURITY DEFINER RPC: upserts by token
   * and reassigns the row to the calling user when the device changed hands
   * (a shared phone must never keep receiving the previous account's pushes).
   */
  async register(input: {
    token: string; platform: 'android' | 'ios'; lang: 'en' | 'ar';
    orderUpdatesEnabled: boolean; promosEnabled: boolean;
  }): Promise<DbPushDevice> {
    return ok<DbPushDevice>(await supabase.rpc('register_push_device', {
      p_token: input.token,
      p_platform: input.platform,
      p_lang: input.lang,
      p_order_updates: input.orderUpdatesEnabled,
      p_promos: input.promosEnabled,
    }));
  },
  // NOTE: there is intentionally NO direct update() — RLS exposes no client
  // write path. Preference changes re-register through the RPC (which owns
  // the token-format guard and ownership rules); turning everything off goes
  // through deactivateToken.
  /** Deactivate THIS device's token (sign-out path; works across owners). */
  async deactivateToken(token: string): Promise<void> {
    const { error } = await supabase.rpc('deactivate_push_device', { p_token: token });
    if (error) throw new Error(error.message);
  },
};

// ---------------------------------------------------------------------------
// Account deletion (customer self-service). The mobile app NEVER performs the
// destructive deletion — it only re-verifies identity and enqueues a request via
// the `account-delete-request` Edge Function (JWT identity is the source of
// truth). Reading the request state is RLS-scoped to the caller's own row.
// ---------------------------------------------------------------------------
export interface DeletionRequestState { id: string; status: string }
export interface DeletionSubmitResult {
  status?: string; requestId?: string | null; verified?: boolean; existing?: boolean; code?: string;
}
/**
 * PDPL access / portability. The RPC takes NO argument — the subject is always
 * `auth.uid()` server-side, which is what stops it being an enumeration oracle
 * for other customers (`20260912120000_export_my_data.sql`). Nothing is passed
 * from here, deliberately, and there is nothing a caller could pass.
 */
export const dataExport = {
  mine: async (): Promise<unknown> => {
    const { data, error } = await supabase.rpc('export_my_data');
    if (error) throw new Error(error.message);
    return data;
  },
};

export const accountDeletion = {
  /** My current in-flight deletion request, if any (RLS returns only my row). */
  current: async (): Promise<DeletionRequestState | null> => {
    const { data, error } = await supabase
      .from('account_deletion_requests')
      .select('id, status')
      .in('status', ['queued', 'waiting_for_active_order', 'waiting_for_financial_process', 'processing', 'retry_scheduled', 'manual_review'])
      .order('requested_at', { ascending: false })
      .limit(1)
      .maybeSingle();
    if (error) throw new Error(error.message);
    return (data as DeletionRequestState | null) ?? null;
  },
  /** Send an OTP to the account's REGISTERED phone (server-derived). Also reports
   *  whether the password reauth fallback is possible (account has an email). */
  sendOtp: async (language: 'ar' | 'en'): Promise<{ status: 'sent' | 'disabled' | 'rate_limited' | 'error' | 'no_phone'; reauthAvailable?: boolean }> => {
    const { data, error } = await supabase.functions.invoke(regionalFunction('account-delete-request'), {
      body: { action: 'send_otp', language },
    });
    if (error) throw new Error(error.message);
    return data as { status: 'sent' | 'disabled' | 'rate_limited' | 'error' | 'no_phone'; reauthAvailable?: boolean };
  },
  /** Re-verify identity (OTP code or account password) and enqueue the request. */
  submit: async (method: 'otp' | 'reauth', factors: { code?: string; password?: string }): Promise<DeletionSubmitResult> => {
    const { data, error } = await supabase.functions.invoke(regionalFunction('account-delete-request'), {
      body: { action: 'submit', method, code: factors.code, password: factors.password },
    });
    if (error) throw new Error(error.message);
    return data as DeletionSubmitResult;
  },
};
