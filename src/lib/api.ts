/**
 * Typed data-access layer over Supabase (PostgREST + RLS + RPCs).
 *
 * Every function here maps to a table/RPC created by the supabase/ migrations.
 * RLS is enforced server-side, so these calls are safe to run from the client:
 * anon can read active catalog + settings; authenticated customers see only
 * their own orders/addresses; admins manage catalog/coupons and advance order
 * status; accountants read-only. Orders are created only via the place_order
 * RPC, which recomputes all amounts server-side.
 */
import { supabase } from './supabase';
import { BANNER_BUCKET, bannerStoragePath, planBannerUpload } from './banners';
import { UPLOADED_IMAGE_CACHE_CONTROL } from './imageUpload';
import { prepareImageForUpload } from './imageUploadBrowser';
import { PRODUCT_IMAGE_BUCKET, planProductImageUpload, productImagePathFromUrl, productImageStoragePath } from './productImages';
import { classifyWatchdogProbe, WatchdogCapability } from './orderIntegrityCapability';
import {
  BranchDependencyCounts, BranchHasDependenciesError,
  branchHasBlockingDependencies, isBranchDependencyError,
} from './branchDeletion';

// ---------------------------------------------------------------------------
// Row types (subset of columns the app uses).
// ---------------------------------------------------------------------------
export type { UserRole } from './roles';
import type { UserRole } from './roles';
export type OrderStatus =
  | 'received' | 'preparing' | 'ready' | 'out_for_delivery' | 'delivered' | 'cancelled';
export type OrderType = 'delivery' | 'pickup';

export interface DbBranch {
  id: string; name_en: string; name_ar: string;
  address_en: string | null; address_ar: string | null; phone: string | null;
  email?: string | null;
  latitude: number | null; longitude: number | null;
  delivery_fee: number; min_delivery_order: number; is_active: boolean;
  lazywait_branch_id?: string | null;
  // Delivery-zone feature (admin-configured operational flags).
  delivery_enabled?: boolean;
  pickup_enabled?: boolean;
  delivery_temporarily_closed?: boolean;
  /**
   * Scheduled resume time for a TIMED pause. Null on the admin's untimed toggle.
   * `delivery_temporarily_closed` stays the authoritative flag; this is only when
   * the sweeper will lift it. Public-safe by design — the reason code and the
   * staff actor live on `branch_delivery_events`, which anon cannot read.
   */
  delivery_closed_until?: string | null;
  estimated_delivery_minutes?: number | null;
}
/** An active per-branch delivery coverage polygon (non-secret; safe columns only). */
export interface DbBranchDeliveryZone {
  id: string;
  branch_id: string;
  name: string | null;
  zone_geojson: unknown; // GeoJSON Geometry (Polygon | MultiPolygon)
  is_active: boolean;
}
export interface DbCategory { id: string; name_en: string; name_ar: string; sort_order: number; is_active: boolean; lazywait_category_id?: string | null; }
export interface DbProduct {
  /**
   * Earn-side only: FALSE means ordering this item grants no loyalty points.
   * Points may still be REDEEMED against an order containing it. Optional so a
   * pre-migration project still parses; every reader defaults it TRUE, matching
   * the column default (20260908120000).
   */
  earns_loyalty_points?: boolean;
  id: string; category_id: string; name_en: string; name_ar: string;
  description_en: string | null; description_ar: string | null;
  price: number; calories: number | null; image_url: string | null;
  is_active: boolean; sort_order: number;
  lazywait_item_id?: string | null; lazywait_price_id?: string | null;
  lazywait_price_ref?: LazywaitPriceRef | null;
}
export interface DbModifierGroup {
  id: string; name_en: string; name_ar: string;
  min_select: number; max_select: number | null; is_required: boolean;
  lazywait_group_id?: string | null;
}
export interface DbModifier {
  id: string; group_id: string; name_en: string; name_ar: string;
  price: number; sort_order: number; is_active: boolean;
  lazywait_addon_id?: string | null;
}
/** A named price tier of a product — the local mirror of a Lazywait item price. */
export interface DbProductVariant {
  id: string; product_id: string; name_en: string; name_ar: string;
  price: number; calories: number | null; sort_order: number; is_active: boolean;
  lazywait_price_id: string | null;
}
export interface DbProductModifierGroup {
  product_id: string; group_id: string; sort_order: number;
  /** Options that start ticked for this product. Absent until 20261230120000 is applied. */
  default_modifier_ids?: string[] | null;
}
export interface DbBranchAvailability { branch_id: string; product_id: string; is_available: boolean; }
export interface DbAppSettings {
  id: boolean; brand_name_en: string; brand_name_ar: string;
  primary_color: string; secondary_color: string; currency: string;
  vat_percentage: number; loyalty_enabled: boolean;
  points_per_riyal: number; discount_per_point: number; min_points_to_redeem: number;
  // Loyalty is a PICKUP incentive while this is on: a delivery order neither
  // earns nor may redeem. Optional so a pre-migration project still parses;
  // every reader defaults it TRUE, the same direction as the column default.
  loyalty_pickup_only?: boolean;
  // Per-size closing (20260926120000). Gates the branch console's per-tier
  // controls only; the server refuses a closed tier unconditionally. Optional
  // because it is read through its OWN query in opsApi, which resolves a
  // missing column to false rather than failing — see the comment there.
  variant_closing_enabled?: boolean;
  // Points expiry (20260909120000). `loyalty_expiry_next_run_on` is written by
  // a trigger and the driver, never by the admin form.
  loyalty_expiry_enabled?: boolean;
  loyalty_expiry_anchor_month?: number;
  loyalty_expiry_anchor_day?: number;
  loyalty_expiry_period_months?: number;
  loyalty_expiry_next_run_on?: string | null;
  // Payment-method availability (non-secret; admin-editable, public-readable).
  online_payment_enabled?: boolean; cash_payment_enabled?: boolean;
  default_payment_method?: 'online' | 'cash' | null; payment_outage_mode_enabled?: boolean;
  // Contact & Support channels (non-secret; admin-editable, public-readable;
  // each channel is hidden in the app until configured AND enabled).
  support_phone?: string | null; support_whatsapp?: string | null; support_email?: string | null;
  support_hours_en?: string | null; support_hours_ar?: string | null;
  support_desc_en?: string | null; support_desc_ar?: string | null;
  support_phone_enabled?: boolean; support_whatsapp_enabled?: boolean; support_email_enabled?: boolean;
}
export interface DbProfile {
  id: string; full_name: string | null; phone_number: string | null;
  email: string | null; role: UserRole; loyalty_points: number;
  phone_verified?: boolean; phone_verified_at?: string | null;
}
export interface DbAddress {
  id: string; customer_id: string; label: string | null; description: string | null;
  national_short_address: string | null; latitude: number | null; longitude: number | null;
  is_default: boolean;
}
export type DbSyncStatus = 'not_synced' | 'syncing' | 'synced' | 'failed';
/** One row of `admin_lazywait_sync_monitor`: sync columns, nothing about the customer. */
export interface LazywaitMonitorRow {
  id: string;
  order_number: string;
  order_type: string;
  created_at: string;
  lazywait_sync_state: string | null;
  lazywait_ref: string | null;
  lazywait_order_number: string | null;
  sync_attempt_count: number | null;
  sync_last_error: string | null;
  sync_blocked_reason: string | null;
  pos_sync_deadline_at: string | null;
  pos_create_attempted_at: string | null;
}

export interface DbOrder {
  id: string; order_number: string; customer_id: string | null;
  customer_name: string | null; customer_phone: string | null;
  branch_id: string; branch_name_en: string | null; branch_name_ar: string | null;
  status: OrderStatus; order_type: OrderType;
  subtotal: number; delivery_fee: number; discount_amount: number;
  loyalty_discount_amount: number; vat_amount: number; total: number;
  payment_status: 'pending' | 'paid'; payment_method: string | null;
  payment_provider?: string | null; paid_at?: string | null;
  coupon_code: string | null; notes: string | null; created_at: string;
  // Extra columns returned by `select('*')` that the app maps for display.
  sync_status: DbSyncStatus; address_snapshot: Record<string, unknown> | null;
  loyalty_points_earned: number; loyalty_points_redeemed: number;
  // Lazywait POS sync tracking (see 20260708130000_lazywait_integration).
  lazywait_sync_state?: LazywaitSyncState; lazywait_ref?: string | null;
  lazywait_order_id?: string | null; lazywait_order_number?: string | null;
  lazywait_status?: string | null; sync_attempt_count?: number;
  sync_next_attempt_at?: string | null; sync_last_error?: string | null;
  sync_blocked_reason?: string | null; synced_at?: string | null;
  // Customer-confirmation lifecycle (see 20260721120000). Drive the deadline-safe
  // manual-retry eligibility check; never customer secrets.
  pos_sync_deadline_at?: string | null; pos_create_attempted_at?: string | null;
}
export type LazywaitSyncState =
  | 'pending' | 'syncing' | 'synced' | 'failed' | 'blocked' | 'dead_letter' | 'skipped'
  | 'awaiting_payment' | 'confirmation_required';

// ---- Ranged report feed ----------------------------------------------------
/**
 * One order line item as the REPORT feed returns it. Deliberately narrower than
 * `DbOrderItem`: no id, no order_id and no modifiers, because the reports
 * aggregate by product and never render a line.
 */
export interface DbReportOrderItem {
  product_id: string | null;
  name_en: string; name_ar: string;
  unit_price: number; quantity: number;
}
/**
 * One order as the REPORT feed returns it (`admin_list_orders_for_range`).
 *
 * NOT a subset of `DbOrder` by accident — the missing fields are the point.
 * There is no customer_name, customer_phone, customer_id, notes or
 * address_snapshot here because running a financial report has no business
 * pulling customer PII into a browser.
 */
export interface DbReportOrder {
  id: string; order_number: string;
  branch_id: string; branch_name_en: string | null; branch_name_ar: string | null;
  status: OrderStatus; order_type: OrderType;
  subtotal: number; delivery_fee: number; discount_amount: number;
  loyalty_discount_amount: number; vat_amount: number; total: number;
  coupon_code: string | null; created_at: string;
  sync_status: DbSyncStatus;
  lazywait_sync_state?: LazywaitSyncState | null;
  lazywait_ref?: string | null; lazywait_order_number?: string | null;
  sync_last_error?: string | null; sync_blocked_reason?: string | null;
  order_items: DbReportOrderItem[];
}
/**
 * The report-feed envelope. `limit_exceeded` means the window held more orders
 * than `max_rows` and the server returned NONE of them — `orders` is empty and
 * `row_count` is the true size, so the console can say how far over it is.
 */
export interface AdminOrderRange {
  row_count: number;
  max_rows: number;
  limit_exceeded: boolean;
  orders: DbReportOrder[];
}

/** What the cart's "You might also like" strip sold, in delivered orders. */
export interface AdminSuggestionSales {
  order_count: number;
  quantity: number;
  revenue: number;
  products: { product_id: string; name_en: string; name_ar: string; quantity: number; revenue: number }[];
}

// ---- Aggregate dashboard stats ---------------------------------------------
export interface AdminBranchStats {
  branch_id: string;
  sales: number;
  order_count: number;
}
/**
 * Server-side equivalents of the sums StatsPanel used to compute over the whole
 * in-memory order list. `total_amount` spans EVERY status, including cancelled,
 * because that is what the average-ticket tile has always divided by.
 */
/** `admin_loyalty_stats()` — every row with `role = 'customer'`, as one figure each. */
export interface AdminLoyaltyStats {
  member_count: number;
  points_total: number;
}

export interface AdminOrderStats {
  total_orders: number;
  total_amount: number;
  delivered_revenue: number;
  active_orders: number;
  branches: AdminBranchStats[];
}

// ---- Lazywait catalog mapping ---------------------------------------------
/** Reference-only price snapshot chosen from a Lazywait item's price list. */
export interface LazywaitPriceRef {
  price_id?: string | null; name?: string | null;
  price_with_vat?: number | null; price_excl_vat?: number | null;
}
export type LazywaitCatalogEntity = 'branch' | 'category' | 'item' | 'addon' | 'addon_group';
/** Local entity a mapping is confirmed onto (maps to set/clear_lazywait_mapping). */
export type LazywaitMappingEntity = 'branch' | 'category' | 'product' | 'modifier_group' | 'modifier';
/** A pulled Lazywait catalog record (cache; non-secret names/ids/prices only). */
export interface DbLazywaitCatalogItem {
  id: string; entity_type: LazywaitCatalogEntity; lazywait_id: string;
  name_en: string | null; name_ar: string | null; name_other: string | null;
  parent_id: string | null; prices: LazywaitPriceRef[] | null; branches_ids: string[] | null;
  min_selection: number | null; max_selection: number | null; multi_max: number | null;
  pulled_at: string;
}
/**
 * The columns `DbLazywaitCatalogItem` declares, and nothing else. Not `*`: the
 * table also keeps `raw`, the full Lazywait snapshot of every record, which the
 * mapping screen never reads and which is most of each row's size.
 */
export const LAZYWAIT_CATALOG_ITEM_COLUMNS =
  'id, entity_type, lazywait_id, name_en, name_ar, name_other, parent_id, prices, branches_ids, '
  + 'min_selection, max_selection, multi_max, pulled_at';
export interface LazywaitMappingCount { mapped: number; total: number; }
export interface LazywaitMappingStatus {
  branches: LazywaitMappingCount; categories: LazywaitMappingCount; products: LazywaitMappingCount;
  modifier_groups: LazywaitMappingCount; modifiers: LazywaitMappingCount;
  blocked_orders: number; secrets_configured: boolean; last_pull_at: string | null;
  readiness: {
    secrets: boolean; branch_mapped: boolean; active_products_mapped: boolean;
    no_blocked_orders: boolean; ready: boolean;
  };
}
export interface LazywaitPullResult {
  status: 'success' | 'partial' | 'error';
  counts: Record<string, number>;
  errors: { endpoint: string; message: string }[];
  pulled_at: string;
}
/** Result of import_lazywait_catalog() — Lazywait catalog applied to the local menu. */
export interface LazywaitImportResult {
  categories: { created: number; updated: number; deactivated: number };
  products: { created: number; updated: number; deactivated: number };
  branches: { created: number; updated: number };
}
/** NON-secret projection of an integration_settings row (secrets never sent). */
export interface DbIntegrationSetting {
  provider_type: 'payment' | 'sms' | 'push' | 'lazywait' | 'whatsapp' | 'email';
  provider_name: string | null;
  enabled: boolean;
  public_config: Record<string, unknown>;
  has_secret: boolean;
  updated_at: string;
}
export interface DbOrderItem {
  id: string; order_id: string; product_id: string | null;
  name_en: string; name_ar: string; unit_price: number; quantity: number; line_total: number;
  // Tier snapshot. admin_list_orders_with_items has projected these since
  // 20260824130000; they were being fetched and then discarded by the mapper,
  // so every tiered line rendered as the bare product name.
  variant_id?: string | null;
  variant_name_en?: string | null;
  variant_name_ar?: string | null;
}
export interface DbOrderItemModifier {
  id: string; order_item_id: string; modifier_id: string | null;
  name_en: string; name_ar: string; price: number;
}
/** An order row with its items + modifiers embedded via PostgREST resource embedding. */
export type DbOrderWithItems = DbOrder & {
  order_items: (DbOrderItem & { order_item_modifiers: DbOrderItemModifier[] })[];
};
export interface DbCoupon {
  id: string; code: string; type: 'percentage' | 'fixed'; value: number;
  is_active: boolean; min_order_amount: number; max_discount_amount: number | null;
  usage_limit: number | null; usage_count: number;
}

/**
 * Whether an error is PostgREST failing to find an RPC, rather than the RPC
 * failing.
 *
 * These two are worth telling apart in the UI. A missing function means a
 * migration in the repository has not been applied to this project yet — an
 * operational state with a known fix — whereas anything else is a real fault.
 * Raw, it surfaces as "Could not find the function public.x in the schema
 * cache", which reads to an operator as a bug.
 */
export function isMissingFunctionError(e: unknown): boolean {
  const message = e instanceof Error ? e.message : String(e);
  return /could not find the function/i.test(message)
    || /PGRST202/.test(message);
}

/** Small wrapper so callers get a value or a thrown Error (never a silent null). */
function ok<T>(res: { data: T | null; error: { message: string } | null }): T {
  if (res.error) throw new Error(res.error.message);
  return res.data as T;
}

// ---------------------------------------------------------------------------
// Auth / session
// ---------------------------------------------------------------------------
export const auth = {
  async getSession() {
    return (await supabase.auth.getSession()).data.session;
  },
  onChange(cb: (userId: string | null) => void) {
    return supabase.auth.onAuthStateChange((_e, session) => cb(session?.user?.id ?? null));
  },
  async signIn(email: string, password: string) {
    const { error } = await supabase.auth.signInWithPassword({ email, password });
    if (error) throw new Error(error.message);
  },
  /**
   * supabase-js only clears the stored session when the server call succeeds or
   * answers 401/403/404. On a network failure it returns `{ error }` and KEEPS the
   * session, so ignoring that result left the AAL2 session stored while the
   * screen showed the sign-in form, and a reload reopened the console with no
   * password or code (audit finding F-TA3-001). Throw instead, so the caller can
   * keep showing the truth: still signed in.
   */
  async signOut() {
    const { error } = await supabase.auth.signOut();
    if (error) throw new Error(error.message);
  },
  /**
   * The signed-in user's profile row, or `null` when there is genuinely no row
   * for them.
   *
   * A `getUser()` failure is THROWN rather than folded into that `null`. It
   * used to be discarded, which made a transport or token failure
   * indistinguishable from "this account has no profile" — and `bootstrap`
   * read that absence as `role: 'customer'`, so a network blip could route an
   * administrator to the customer app. The two cases are now distinct: a fault
   * raises, and `null` means only what it says.
   */
  async myProfile(): Promise<DbProfile | null> {
    const { data: { user }, error } = await supabase.auth.getUser();
    if (error) throw new Error(error.message);
    if (!user) return null;
    return ok(await supabase.from('profiles').select('*').eq('id', user.id).maybeSingle());
  },
};

// ---------------------------------------------------------------------------
// Profiles (RLS: a customer reads only their own row; staff read all)
// ---------------------------------------------------------------------------
//
// THERE IS DELIBERATELY NO `list()`. It used to read every profile, `select('*')`,
// on every staff sign-in, so the Loyalty tiles could be summed in the browser.
// PostgREST caps a response at 1 000 rows, so past that the tiles were silently
// wrong, and every sign-in downloaded every customer's name, phone and email.
// The tiles now come from `loyalty.stats()` and the ledger is read a page at a
// time, only when the Loyalty section is open.
/** Rows per page of the Settings → Loyalty customer ledger. */
export const LOYALTY_LEDGER_PAGE_SIZE = 50;
/** Exactly the columns the ledger renders, plus `role` so the row maps as a profile. */
export const LOYALTY_LEDGER_COLUMNS = 'id, full_name, phone_number, email, role, loyalty_points';
export interface LoyaltyLedgerPage {
  rows: DbProfile[];
  /** Customers in total, from `count: 'exact'`; null when the server did not say. */
  total: number | null;
}
export const profiles = {
  /**
   * One page of customers for the loyalty ledger, starting at row `from`.
   * Ordered by name and then id: `full_name` alone is not unique, and paging on
   * a non-unique order repeats some rows and drops others between pages.
   */
  loyaltyLedgerPage: async (from: number, pageSize: number = LOYALTY_LEDGER_PAGE_SIZE): Promise<LoyaltyLedgerPage> => {
    const res = await supabase
      .from('profiles')
      .select(LOYALTY_LEDGER_COLUMNS, { count: 'exact' })
      .eq('role', 'customer')
      .order('full_name')
      .order('id')
      .range(from, from + pageSize - 1);
    if (res.error) throw new Error(res.error.message);
    return { rows: (res.data ?? []) as unknown as DbProfile[], total: res.count ?? null };
  },
};

// ---------------------------------------------------------------------------
// Loyalty (server-authoritative point mutations)
// ---------------------------------------------------------------------------
export const loyalty = {
  /**
   * Admin-only manual point adjustment (delta may be negative). RLS/`is_admin()`
   * inside the RPC rejects non-admins. Earning + checkout redemption are handled
   * atomically inside place_order, not here. Writes a ledger row.
   */
  async adjustPoints(customerId: string, delta: number, reason?: string): Promise<DbProfile> {
    return ok<DbProfile>(await supabase.rpc('adjust_loyalty_points', {
      p_customer_id: customerId, p_delta: delta, p_reason: reason ?? null,
    }));
  },
  /**
   * Loyalty programme totals for the Settings tiles (`admin_loyalty_stats`,
   * `is_staff()` enforced inside). Constant-size, so the tiles no longer depend
   * on how many customers the browser happens to have downloaded.
   */
  stats: async () => ok<AdminLoyaltyStats>(await supabase.rpc('admin_loyalty_stats')),
};

// ---------------------------------------------------------------------------
// Integration settings (admin-only; secrets never returned — see migration)
// ---------------------------------------------------------------------------
export interface UpsertIntegrationInput {
  providerType: DbIntegrationSetting['provider_type'];
  providerName: string;
  enabled: boolean;
  publicConfig: Record<string, unknown>;
  /** Only send when the admin entered a NEW secret; omit/null keeps the stored one. */
  secretConfig?: Record<string, unknown> | null;
  /**
   * The `updated_at` of the row the admin's form was built from (`null` when the
   * form was built with no row). The RPC overwrites `enabled`, `provider_name`
   * and the whole `public_config`, so a form that is older than the row would
   * silently undo someone else's change; the save is refused instead (F-X09-004).
   */
  expectedUpdatedAt: string | null;
}
/**
 * Thrown by `integrations.upsert` when the row moved since the form was loaded.
 * `latest` is the row as it is now, so the caller can show it rather than leave
 * the admin looking at values that are no longer stored.
 */
export class IntegrationConflictError extends Error {
  readonly latest: DbIntegrationSetting | null;
  constructor(latest: DbIntegrationSetting | null) {
    super(
      'These settings were changed by someone else after this form was loaded. Nothing was saved. '
      + 'The form now shows the current values; review them and save again if you still want your change.',
    );
    this.name = 'IntegrationConflictError';
    this.latest = latest;
  }
}
const sameInstant = (a: string | null, b: string | null): boolean => {
  if (a === null || b === null) return a === b;
  const ta = Date.parse(a);
  const tb = Date.parse(b);
  return Number.isNaN(ta) || Number.isNaN(tb) ? a === b : ta === tb;
};
export const integrations = {
  /** Admin-only. Returns the non-secret projection (`has_secret` flag only). */
  list: async () => ok<DbIntegrationSetting[]>(await supabase.rpc('list_integration_settings')),
  /**
   * Compare-then-write. `upsert_integration_settings` has no version argument
   * (and a migration is outside this change), so the check is made here against a
   * fresh read immediately before the write. That closes the real exposure - a
   * console tab that has sat open for minutes or hours - and leaves only the
   * millisecond window between this read and the RPC, which needs a server-side
   * `p_expected_updated_at` to close completely.
   */
  async upsert(input: UpsertIntegrationInput): Promise<DbIntegrationSetting> {
    const fresh = ok<DbIntegrationSetting[]>(await supabase.rpc('list_integration_settings'));
    const current = fresh.find(r => r.provider_type === input.providerType) ?? null;
    if (!sameInstant(current?.updated_at ?? null, input.expectedUpdatedAt)) {
      throw new IntegrationConflictError(current);
    }
    const rows = ok<DbIntegrationSetting[]>(await supabase.rpc('upsert_integration_settings', {
      p_provider_type: input.providerType,
      p_provider_name: input.providerName,
      p_enabled: input.enabled,
      p_public_config: input.publicConfig,
      p_secret_config: input.secretConfig ?? null,
    }));
    return rows[0];
  },
};

// ---------------------------------------------------------------------------
// WhatsApp OTP admin controls (status + test send via Edge Function). No secret
// ever crosses this boundary — the function returns booleans / generic results.
// ---------------------------------------------------------------------------
export interface WhatsAppOtpStatus {
  status: string;
  enabled: boolean;
  provider: string;
  graph_api_version: string | null;
  phone_number_id_set: boolean;
  business_account_id_set: boolean;
  template_ar_set: boolean;
  template_en_set: boolean;
  access_token_set: boolean;
  app_secret_set: boolean;
  webhook_verify_token_set: boolean;
  pepper_set: boolean;
  login_enabled?: boolean;
  send_sms_hook_secret_set?: boolean;
}
async function invokeWhatsAppTestConfig<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke('whatsapp-test-config', { body });
  if (error) {
    let msg = error.message;
    const ctx = (error as { context?: { json?: () => Promise<{ error?: string }> } }).context;
    try { const b = ctx?.json ? await ctx.json() : null; if (b?.error) msg = b.error; } catch { /* keep msg */ }
    throw new Error(msg);
  }
  return data as T;
}
export const whatsappOtp = {
  /** Admin-only: config status booleans (no secret values). */
  status: () => invokeWhatsAppTestConfig<WhatsAppOtpStatus>({ action: 'status' }),
  /** Admin-only: send a test OTP (never reveals the code). */
  testSend: (phone: string, language: 'ar' | 'en') =>
    invokeWhatsAppTestConfig<{ ok: boolean; message?: string; status?: string }>({ action: 'test_send', phone, language }),
};

// ---------------------------------------------------------------------------
// Email server (SMTP) admin controls (status + test send via Edge Function).
// The SMTP password never crosses this boundary — only booleans / generic results.
// ---------------------------------------------------------------------------
export interface EmailServerStatus {
  status: string;
  enabled: boolean;
  provider: string;
  host_set: boolean;
  port: string | null;
  secure: boolean;
  username_set: boolean;
  from_email_set: boolean;
  from_name: string | null;
  reply_to_set: boolean;
  password_set: boolean;
}
async function invokeEmailTestConfig<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke('email-test-config', { body });
  if (error) {
    let msg = error.message;
    const ctx = (error as { context?: { json?: () => Promise<{ error?: string }> } }).context;
    try { const b = ctx?.json ? await ctx.json() : null; if (b?.error) msg = b.error; } catch { /* keep msg */ }
    throw new Error(msg);
  }
  return data as T;
}
export const emailServer = {
  /** Admin-only: SMTP config status booleans (no secret values). */
  status: () => invokeEmailTestConfig<EmailServerStatus>({ action: 'status' }),
  /** Admin-only: send a test email via the stored SMTP settings. */
  testSend: (to: string) =>
    invokeEmailTestConfig<{ ok: boolean; message?: string }>({ action: 'test_send', to }),
};

// ---------------------------------------------------------------------------
// Moyasar payment admin controls. Secret keys never cross this boundary — only
// readiness booleans / generic results. `record` is a staff read of the safe
// payment_records columns (no raw provider payload, no secrets).
// ---------------------------------------------------------------------------
export interface PaymentGatewayStatus {
  status: string;
  provider: string | null;
  enabled: boolean;
  mode: 'test' | 'live';
  currency: string;
  /**
   * Constants in the Moyasar status ('invoice' / true), kept by the server for
   * older consoles. Moyasar has no source id and no merchant id; nothing here
   * reads them.
   */
  source_id?: string;
  merchant_id_set?: boolean;
  test_key_set: boolean;
  live_key_set: boolean;
  active_key_set: boolean;
  expiry_minutes: number;
  /**
   * Moyasar readiness. Optional because a payment-test-config bundle deployed
   * before Moyasar does not emit them: its key booleans describe another
   * gateway's keys. `isMoyasarShapedStatus` reads their absence as exactly that.
   */
  webhook_secret_set?: boolean;
  key_prefix_ok?: boolean;
  config_ok?: boolean;
  config_reason?: string | null;
}
export interface DbPaymentRecord {
  id: string;
  order_id: string;
  provider: string;
  provider_ref: string | null;
  status: 'initiated' | 'authorized' | 'paid' | 'failed' | 'refunded';
  amount: number;
  currency: string;
  mode: 'test' | 'live' | null;
  card_scheme: string | null;
  card_last_four: string | null;
  failure_code: string | null;
  failure_message_safe: string | null;
  confirmed_at: string | null;
  last_verified_at: string | null;
  created_at: string;
}
/**
 * "Refunds and payments needing attention" (`list_payments_needing_attention`,
 * 20261013120000). Admin-only; safe columns only. `payment_ref` is the Moyasar
 * payment id, which is what staff search for in Moyasar's dashboard.
 */
export interface AttentionRefund {
  id: string;
  order_id: string;
  order_number: string;
  amount: number;
  currency: string;
  attempt_count: number;
  failure_code: string | null;
  last_error_safe: string | null;
  created_at: string;
  updated_at: string;
  payment_ref: string | null;
}
export interface AttentionPayment {
  id: string;
  kind: 'duplicate_payment' | 'verification_mismatch';
  order_id: string | null;
  order_number: string | null;
  amount: number;
  currency: string;
  mode: 'test' | 'live' | null;
  failure_message_safe: string | null;
  payment_ref: string | null;
  created_at: string;
  last_verified_at: string | null;
}
export interface AttentionUnconfirmed {
  payment_ref: string;
  error: 'finalize_failed' | 'confirm_failed';
  order_id: string | null;
  order_number: string | null;
  payment_record_id: string | null;
  amount: number | null;
  currency: string | null;
  mode: 'test' | 'live' | null;
  log_count: number;
  first_logged_at: string;
  last_logged_at: string;
}
export interface AttentionList<T> {
  total: number;
  items: T[];
}
export interface PaymentsNeedingAttention {
  failed_refunds: AttentionList<AttentionRefund>;
  retrying_refunds: AttentionList<AttentionRefund>;
  payments_to_refund: AttentionList<AttentionPayment>;
  unconfirmed_payments: AttentionList<AttentionUnconfirmed>;
}
/** An RPC failure that keeps PostgREST's code, so a caller can tell "not applied yet" from a real error. */
export class RpcError extends Error {
  constructor(message: string, readonly code: string | null) {
    super(message);
    this.name = 'RpcError';
  }
}
/** The newest Moyasar webhook-verification code, as `latestWebhookVerification` reads it. */
export interface DbWebhookVerification {
  created_at: string;
  verification_code: string | null;
}
async function invokePaymentTestConfig<T>(body: Record<string, unknown>): Promise<T> {
  const { data, error } = await supabase.functions.invoke('payment-test-config', { body });
  if (error) {
    let msg = error.message;
    const ctx = (error as { context?: { json?: () => Promise<{ error?: string }> } }).context;
    try { const b = ctx?.json ? await ctx.json() : null; if (b?.error) msg = b.error; } catch { /* keep msg */ }
    throw new Error(msg);
  }
  return data as T;
}
export const paymentGateway = {
  /** Admin-only: active payment provider's config readiness booleans (no secret values). */
  status: () => invokePaymentTestConfig<PaymentGatewayStatus>({ action: 'status' }),
  /** Admin-only: validate the selected-mode key against Moyasar (never creates a payment). */
  testConnection: () => invokePaymentTestConfig<{ ok: boolean; message?: string }>({ action: 'test_connection' }),
  /**
   * Admin-only: re-verify an order's Moyasar payment. It can only CONFIRM: the
   * order is marked paid only for a paid payment retrieved from Moyasar whose
   * invoice, amount and currency match the attempt.
   */
  adminVerify: (orderId: string) =>
    invokePaymentTestConfig<{ status: string; message?: string }>({ action: 'verify_order', orderId }),
  /**
   * Admin-only: create an isolated 1 SAR TEST invoice (no order created) and
   * return its hosted URL. The server echoes the invoice id in both `invoiceId`
   * and `chargeId`.
   */
  testCheckout: () =>
    invokePaymentTestConfig<{ ok: boolean; message?: string; invoiceId?: string; chargeId?: string; checkoutUrl?: string; mode?: string; providerErrorCode?: string | null; providerErrorDescription?: string | null; httpStatus?: number }>({ action: 'test_checkout' }),
  /**
   * Admin-only: read the admin test invoice back (display only — never confirms
   * an order). `chargeId` is sent as an alias because the payment-test-config
   * bundle deployed before Moyasar reads only that name.
   */
  testCheckoutResult: (invoiceId: string) =>
    invokePaymentTestConfig<{ ok: boolean; message?: string; invoiceId?: string; chargeId?: string; status?: string; amount?: number; currency?: string; mode?: string; messageKey?: string }>({ action: 'test_checkout_result', invoiceId, chargeId: invoiceId }),
  /**
   * Staff read (RLS: integration_sync_logs_staff_read) of the newest
   * webhook-verification code payment-webhook recorded, or null. Moyasar sends
   * that code once, when a webhook is registered; only the time and the code
   * are selected, nothing else from the logged request or response.
   */
  async latestWebhookVerification(): Promise<DbWebhookVerification | null> {
    const rows = ok<DbWebhookVerification[]>(await supabase
      .from('integration_sync_logs')
      .select('created_at, verification_code:response->>verification_code')
      .eq('provider', 'moyasar')
      .eq('request->>type', 'webhook_verification')
      .order('created_at', { ascending: false })
      .limit(1));
    return rows[0] ?? null;
  },
  /**
   * Admin-only (role and AAL2): failed refunds, refunds still being retried,
   * duplicate and mismatch payments, and payments whose order was never
   * confirmed. Throws an RpcError carrying PostgREST's code: PGRST202 until
   * 20261013120000 is applied, 42501 for anyone who is not an admin at AAL2.
   */
  async attention(limit = 20): Promise<PaymentsNeedingAttention> {
    const { data, error } = await supabase.rpc('list_payments_needing_attention', { p_limit: limit });
    if (error) throw new RpcError(error.message, (error as { code?: string }).code ?? null);
    return data as PaymentsNeedingAttention;
  },
  /** Staff read of the latest safe payment record for an order (no raw/secret). */
  async record(orderId: string): Promise<DbPaymentRecord | null> {
    const rows = ok<DbPaymentRecord[]>(await supabase
      .from('payment_records')
      .select('id, order_id, provider, provider_ref, status, amount, currency, mode, card_scheme, card_last_four, failure_code, failure_message_safe, confirmed_at, last_verified_at, created_at')
      .eq('order_id', orderId)
      .order('created_at', { ascending: false })
      .limit(1));
    return rows[0] ?? null;
  },
};

// ---------------------------------------------------------------------------
// Lazywait catalog mapping (admin pull + confirm; secrets stay server-side)
// ---------------------------------------------------------------------------
export const lazywaitCatalog = {
  /** Staff read of the pulled catalog cache (RLS: is_staff). */
  items: async () =>
    ok<DbLazywaitCatalogItem[]>(
      await supabase.from('lazywait_catalog_items').select(LAZYWAIT_CATALOG_ITEM_COLUMNS),
    ),
  /** Staff readiness + mapped/total summary (never returns secrets). */
  status: async () => ok<LazywaitMappingStatus>(await supabase.rpc('lazywait_mapping_status')),
  /** Admin-only: trigger the server-side catalog pull (Edge Function). */
  async pull(): Promise<LazywaitPullResult> {
    const { data, error } = await supabase.functions.invoke('lazywait-catalog', { body: { action: 'pull' } });
    if (error) {
      let msg = error.message;
      const ctx = (error as { context?: { json?: () => Promise<{ error?: string }> } }).context;
      try { const body = ctx?.json ? await ctx.json() : null; if (body?.error) msg = body.error; } catch { /* keep msg */ }
      throw new Error(msg);
    }
    return data as LazywaitPullResult;
  },
  /**
   * Admin-only: import the pulled Lazywait catalog INTO the local menu (Lazywait
   * = source of truth). Creates/updates categories + products, syncs branch
   * names, and deactivates local rows not present in the latest pull. Reversible
   * (deactivates, never deletes); place_order still prices server-side.
   */
  async importToApp(): Promise<LazywaitImportResult> {
    return ok<LazywaitImportResult>(await supabase.rpc('import_lazywait_catalog'));
  },
  /** Admin-only: confirm a mapping id onto a local record (+ optional product price ref). */
  async setMapping(entity: LazywaitMappingEntity, localId: string, lazywaitId: string, priceRef?: LazywaitPriceRef | null) {
    const { error } = await supabase.rpc('set_lazywait_mapping', {
      p_entity: entity, p_local_id: localId, p_lazywait_id: lazywaitId, p_price_ref: priceRef ?? null,
    });
    if (error) throw new Error(error.message);
  },
  /** Admin-only: clear a mapping (+ price ref for products). */
  async clearMapping(entity: LazywaitMappingEntity, localId: string) {
    const { error } = await supabase.rpc('clear_lazywait_mapping', { p_entity: entity, p_local_id: localId });
    if (error) throw new Error(error.message);
  },
};

// ---------------------------------------------------------------------------
// Catalog (public reads)
// ---------------------------------------------------------------------------
export const catalog = {
  branches: async () => ok<DbBranch[]>(await supabase.from('branches').select('*').order('name_en')),
  categories: async () => ok<DbCategory[]>(await supabase.from('categories').select('*').order('sort_order')),
  products: async () => ok<DbProduct[]>(await supabase.from('products').select('*').order('sort_order')),
  /** Price tiers. RLS returns active rows to everyone and all rows to staff. */
  productVariants: async () => ok<DbProductVariant[]>(await supabase
    .from('product_variants')
    .select('id, product_id, name_en, name_ar, price, calories, sort_order, is_active, lazywait_price_id')
    .order('sort_order')),
  modifierGroups: async () => ok<DbModifierGroup[]>(await supabase.from('modifier_groups').select('*')),
  modifiers: async () => ok<DbModifier[]>(await supabase.from('modifiers').select('*').order('sort_order')),
  productModifierGroups: async () =>
    ok<DbProductModifierGroup[]>(await supabase.from('product_modifier_groups').select('*')),
  availability: async () =>
    ok<DbBranchAvailability[]>(await supabase.from('branch_product_availability').select('*')),
  settings: async () =>
    ok<DbAppSettings>(await supabase.from('app_settings').select('*').eq('id', true).single()),
  /** Active delivery zones (safe columns only — never `updated_by`). RLS returns
   *  active zones to everyone and all zones to staff. */
  deliveryZones: async () =>
    ok<DbBranchDeliveryZone[]>(await supabase
      .from('branch_delivery_zones')
      .select('id, branch_id, name, zone_geojson, is_active')
      .eq('is_active', true)),
  /** Fetch the whole menu graph in parallel. */
  async all() {
    const [branches, categories, products, productVariants, modifierGroups, modifiers, links,
           availability, settings, deliveryZones] =
      await Promise.all([
        this.branches(), this.categories(), this.products(), this.productVariants(),
        this.modifierGroups(),
        this.modifiers(), this.productModifierGroups(), this.availability(), this.settings(),
        this.deliveryZones(),
      ]);
    return { branches, categories, products, productVariants, modifierGroups, modifiers, links,
             availability, settings, deliveryZones };
  },
};

// ---------------------------------------------------------------------------
// Orders
// ---------------------------------------------------------------------------

/** Recent-orders window the admin live poll fetches to keep the frequent refetch
 *  bounded. The full load (which the reports read from) is intentionally UNBOUNDED
 *  so no delivered order is ever dropped from a report. */
export const ORDERS_POLL_LIMIT = 500;

export interface PlaceOrderInput {
  branchId: string;
  orderType: OrderType;
  items: { product_id: string; quantity: number; modifier_ids?: string[] }[];
  addressId?: string | null;
  couponCode?: string | null;
  notes?: string | null;
  loyaltyPoints?: number;
  /** Retry-safe key: a repeated submit with the same key returns the same order. */
  idempotencyKey?: string | null;
  /** 'online' | 'cash' — validated server-side against admin payment settings. */
  paymentMethod?: 'online' | 'cash' | null;
}
/** One row of the read-only "Orders Requiring Verification" admin feed (safe fields only). */
export interface PosConfirmationRequiredItem {
  id: string;
  order_number: string;
  order_type: string;
  total: number;
  created_at: string;
  pos_sync_started_at: string | null;
  first_pos_sync_failure_at: string | null;
  /** Stable machine reason: timeout | connection | missing_ref | ambiguous_response | provider_5xx. */
  reason: string;
}
export interface PosConfirmationRequired {
  total: number;
  items: PosConfirmationRequiredItem[];
}

// The columns a CUSTOMER holds SELECT privilege on for `public.orders` after
// migration 20260724200000. Mirrors the column grant EXACTLY. `select('*')` is
// no longer valid for a customer — it would request columns they cannot read and
// PostgREST would return a privilege error. The internal `SM-…` order number and
// every operational column are absent.
// Typed `string` (not a string literal) on purpose: supabase-js infers the row
// TYPE from a literal select, which would then be a narrow subset that no longer
// satisfies DbOrderWithItems. The subset is CORRECT at runtime (mapOrder reads
// the internal fields as undefined, which the web customer path never renders —
// it redirects to /app), so we keep the shared DbOrderWithItems shape and let
// the string stay loose. The DB grant is the real enforcement point.
const CUSTOMER_ORDER_COLUMNS =
  'id, status, order_type, created_at, branch_id, branch_name_en, branch_name_ar, subtotal, delivery_fee, discount_amount, loyalty_discount_amount, vat_amount, total, loyalty_points_earned, payment_status, payment_method, lazywait_order_number, lazywait_sync_state, lazywait_ref, sync_blocked_reason, sync_next_attempt_at, pos_create_attempted_at, pos_customer_retry_count, refund_state';
const CUSTOMER_ORDER_WITH_ITEMS_SELECT: string =
  `${CUSTOMER_ORDER_COLUMNS}, order_items(*, order_item_modifiers(*))`;

export const orders = {
  /**
   * Server-authoritative order creation. Calls `place_customer_order`, a thin
   * wrapper over the UNCHANGED `place_order`: identical pricing, coupon, VAT,
   * loyalty, transactionality and idempotency, but it returns an explicit
   * customer-safe projection (no order_number, no pos_create_attempt_token, no
   * internals) instead of the whole `public.orders` row. `place_order` itself is
   * no longer granted to `authenticated` (20260724200000).
   */
  async place(input: PlaceOrderInput): Promise<DbOrder> {
    return ok<DbOrder>(await supabase.rpc('place_customer_order', {
      p_branch_id: input.branchId,
      p_order_type: input.orderType,
      p_items: input.items,
      p_address_id: input.addressId ?? null,
      p_coupon_code: input.couponCode ?? null,
      p_notes: input.notes ?? null,
      p_loyalty_points: input.loyaltyPoints ?? 0,
      p_idempotency_key: input.idempotencyKey ?? null,
      p_payment_method: input.paymentMethod ?? null,
    }));
  },
  /*
   * There is deliberately no `list()` here any more. It read `admin_list_orders`,
   * the general staff feed, whose every row carries the customer's name, phone,
   * address and notes, and without a limit it returned every order (63 MB at
   * 50 000 orders). Its last caller was the Lazywait monitor, which now reads
   * `lazywaitMonitor()` below. Staff hold no direct SELECT on `public.orders`;
   * the SECURITY DEFINER RPCs in this object are the staff contract.
   */
  /**
   * The Lazywait sync monitor's feed: `admin_lazywait_sync_monitor`
   * (20261009120000, `is_staff()`). The newest orders whose sync state is set
   * and not 'skipped', filtered in SQL, with the twelve sync columns only: no
   * customer name, phone, address, notes or coupon. It also carries
   * `pos_sync_deadline_at`, which the requeue-eligibility mirror reads and
   * `admin_list_orders` never returned. The server clamps `limit` to 1..200.
   */
  lazywaitMonitor: async (limit = 50) =>
    ok<LazywaitMonitorRow[]>(await supabase.rpc('admin_lazywait_sync_monitor', { p_limit: limit })),
  /**
   * CUSTOMER order feed with items. `public.orders` no longer grants table-wide
   * SELECT to `authenticated`; a customer holds column privileges for exactly the
   * safe columns above, so `select('*')` would now fail. Embedded item/modifier
   * relations stay scoped to the owner by RLS. Staff must use
   * `adminListWithItems()` instead.
   */
  listWithItems: async (limit?: number) => {
    let q = supabase
      .from('orders')
      .select(CUSTOMER_ORDER_WITH_ITEMS_SELECT)
      .order('created_at', { ascending: false });
    if (limit) q = q.limit(limit);
    // The select is a loose `string` (see CUSTOMER_ORDER_COLUMNS), so supabase-js
    // yields GenericStringError instead of a row type; the runtime rows are the
    // customer-safe subset, mapped as the shared DbOrderWithItems shape (internal
    // fields read as undefined and are never rendered on the web customer path).
    const res = (await q) as unknown as { data: DbOrderWithItems[] | null; error: { message: string } | null };
    return ok<DbOrderWithItems[]>(res);
  },
  /**
   * STAFF order feed with items + modifiers — the dashboard's full load and live
   * poll. Goes through the SECURITY DEFINER `admin_list_orders_with_items` RPC
   * (is_staff enforced), returning the staff column set with items embedded. It
   * never returns pos_create_attempt_token. Uses the staff member's own JWT.
   *
   * ALWAYS pass a limit. The unbounded arm still exists server-side, but no
   * console surface calls it any more: the reports fetch their own date range
   * through `listForRange` and the dashboard tiles read `stats`, so nothing
   * needs the whole table in memory. Leaving `limit` off re-creates the
   * every-order-on-every-sign-in download this replaced.
   */
  adminListWithItems: async (limit?: number) =>
    ok<DbOrderWithItems[]>(
      await supabase.rpc('admin_list_orders_with_items', { p_limit: limit ?? null }),
    ),
  /**
   * Report feed for one half-open `[from, to)` window, optionally one branch.
   *
   * Separate from the live feed on purpose. Its projection carries no customer
   * name, phone, notes, address snapshot or item modifiers — the reports read
   * none of them — so a financial report is both a much smaller payload and no
   * longer a reason for customer PII to reach the browser.
   *
   * Returns an ENVELOPE. When the window holds more than `max_rows` orders the
   * server returns NONE of them and sets `limit_exceeded`, rather than the first
   * N: a truncated financial report is a wrong number that looks right.
   */
  listForRange: async (fromIso: string, toIso: string, branchId?: string | null) =>
    ok<AdminOrderRange>(
      await supabase.rpc('admin_list_orders_for_range', {
        p_from: fromIso, p_to: toIso, p_branch: branchId ?? null,
      }),
    ),
  /** The suggestion strip's sales for the same half-open window as `listForRange`. */
  suggestionSales: async (fromIso: string, toIso: string, branchId?: string | null) =>
    ok<AdminSuggestionSales>(
      await supabase.rpc('admin_suggestion_sales', {
        p_from: fromIso, p_to: toIso, p_branch: branchId ?? null,
      }),
    ),
  /**
   * Aggregate order figures for the dashboard tiles and the per-branch chart.
   * Constant-size payload — the client no longer sums the whole table to render
   * four numbers.
   */
  stats: async () => ok<AdminOrderStats>(await supabase.rpc('admin_order_stats')),
  items: async (orderId: string) =>
    ok<DbOrderItem[]>(await supabase.from('order_items').select('*').eq('order_id', orderId)),
  /**
   * Admin only — enforced INSIDE the SECURITY DEFINER `admin_set_order_status`
   * RPC (`is_admin()`), the same predicate the old `orders_admin_update` policy
   * used, so staff authorization is unchanged. Goes through an RPC because staff
   * no longer hold any direct privilege on `public.orders` (an `UPDATE … WHERE
   * id` would otherwise require a grant on the table).
   */
  async setStatus(orderId: string, status: OrderStatus) {
    const { error } = await supabase.rpc('admin_set_order_status', {
      p_order_id: orderId, p_status: status,
    });
    if (error) throw new Error(error.message);
    // Fire-and-forget push notification for the customer. Push is LIVE, so this
    // really does reach the customer's phone. Server-side push-dispatch
    // re-verifies the caller is an admin, re-reads the order's REAL status
    // (anti-spoof), and is idempotent per (order,status) — a push failure never
    // fails the status change itself, and a repeated call never double-sends.
    void supabase.functions.invoke('push-dispatch', {
      body: { action: 'order_status', orderId, status },
    }).catch(() => {});
  },
  /** Admin-only: re-queue a failed/blocked/dead-lettered order for Lazywait sync. */
  async requeueLazywait(orderId: string): Promise<DbOrder> {
    return ok<DbOrder>(await supabase.rpc('requeue_lazywait_order', { p_order_id: orderId }));
  },
  /**
   * Admin-only (is_admin: role AND AAL2): mark a stuck order (blocked, gave up,
   * or awaiting POS verification) as handled by hand, with a note kept in the
   * admin audit log. Ends its watchdog alerts and any requeue; never sends it.
   * The server refuses while the customer could still resend it
   * (20261210120000).
   */
  async markPosHandledManually(orderId: string, note: string): Promise<{ outcome: string; order_id: string }> {
    return ok<{ outcome: string; order_id: string }>(
      await supabase.rpc('admin_mark_pos_handled_manually', { p_order_id: orderId, p_note: note }),
    );
  },
  /**
   * Admin-only READ-ONLY feed for the "Orders Requiring Verification" card:
   * ambiguous POS outcomes (state 'confirmation_required'), oldest-first, top N,
   * with only safe fields (no phone, no secrets, no payment refs). The RPC is
   * is_admin()-gated server-side.
   */
  async posConfirmationRequired(limit = 20): Promise<PosConfirmationRequired> {
    return ok<PosConfirmationRequired>(
      await supabase.rpc('list_pos_confirmation_required', { p_limit: limit }),
    );
  },
};

// ---------------------------------------------------------------------------
// Addresses (customer-owned)
// ---------------------------------------------------------------------------
export const addresses = {
  listMine: async () => ok<DbAddress[]>(await supabase.from('addresses').select('*').order('created_at')),
  async add(a: Partial<DbAddress> & { customer_id: string }) {
    return ok<DbAddress>(await supabase.from('addresses').insert(a).select().single());
  },
  async update(id: string, patch: Partial<DbAddress>) {
    const { error } = await supabase.from('addresses').update(patch).eq('id', id);
    if (error) throw new Error(error.message);
  },
  async remove(id: string) {
    const { error } = await supabase.from('addresses').delete().eq('id', id);
    if (error) throw new Error(error.message);
  },
};

// ---------------------------------------------------------------------------
// Coupons (admin) + validation RPC (any authenticated user)
// ---------------------------------------------------------------------------
export const coupons = {
  async validate(code: string, subtotal: number) {
    const rows = ok<any[]>(await supabase.rpc('validate_coupon', { p_code: code, p_subtotal: subtotal }));
    return rows[0] as { valid: boolean; code: string; discount_amount: number; message: string };
  },
  list: async () => ok<DbCoupon[]>(await supabase.from('coupons').select('*').order('code')),
  async create(c: Partial<DbCoupon>) { return ok<DbCoupon>(await supabase.from('coupons').insert(c).select().single()); },
  async update(id: string, patch: Partial<DbCoupon>) {
    const { error } = await supabase.from('coupons').update(patch).eq('id', id); if (error) throw new Error(error.message);
  },
  async remove(id: string) { const { error } = await supabase.from('coupons').delete().eq('id', id); if (error) throw new Error(error.message); },
};

// ---------------------------------------------------------------------------
// Admin catalog + settings writes (RLS admin-only)
// ---------------------------------------------------------------------------
export const admin = {
  createProduct: (p: Partial<DbProduct>) => wrapInsert('products', p),
  updateProduct: (id: string, patch: Partial<DbProduct>) => wrapUpdate('products', id, patch),
  /**
   * ONE column, on purpose. Whether an item earns loyalty points is an
   * administrator's standing decision, and it must not be reachable from the
   * generic product edit — `productToDbUpdate` omits it for the same reason it
   * omits `is_active`, so that correcting a price cannot silently restore
   * earning on an item somebody deliberately zeroed.
   */
  setProductEarnsPoints: (id: string, earns: boolean) =>
    wrapUpdate('products', id, { earns_loyalty_points: earns }),
  /** Which options of ONE group start ticked for ONE product in the customer app. */
  setDefaultOptions: async (productId: string, groupId: string, modifierIds: string[]) => {
    const { error } = await supabase.from('product_modifier_groups')
      .update({ default_modifier_ids: modifierIds })
      .eq('product_id', productId).eq('group_id', groupId);
    if (error) throw new Error(error.message);
  },
  deleteProduct: (id: string) => wrapDelete('products', id),
  createCategory: (c: Partial<DbCategory>) => wrapInsert('categories', c),
  updateCategory: (id: string, patch: Partial<DbCategory>) => wrapUpdate('categories', id, patch),
  deleteCategory: (id: string) => wrapDelete('categories', id),
  updateBranch: (id: string, patch: Partial<DbBranch>) => wrapUpdate('branches', id, patch),
  /**
   * Admin-only branch delete with a friendly dependent-data guard.
   *
   * The delete CASCADES to fifteen tables (`BRANCH_CASCADE_TABLES`, in
   * `branchDeletion.ts`), three of them append-only audit tables, and leaves any
   * Vault secret behind; only `orders.branch_id` (ON DELETE RESTRICT) and
   * `checkout_sessions.branch_id` (NO ACTION) HARD-BLOCK deleting a branch that
   * owns order history — that FK, plus the admin-only RLS, is the real guarantee.
   * This wrapper only adds UX:
   *   1. Advisory pre-check: count orders + checkout sessions and, if any exist,
   *      block locally with a typed {@link BranchHasDependenciesError} (carrying
   *      the counts) instead of firing a delete the FK would reject anyway.
   *   2. Hard backstop: if a delete still trips the FK (an order/session landed
   *      between the count and the delete, or the pre-count was RLS-limited),
   *      map the Postgres 23503 violation to the same typed error rather than
   *      leaking the raw constraint string.
   * Non-admins are still blocked server-side by RLS (their delete matches 0
   * rows); this wrapper never weakens that.
   */
  async deleteBranch(id: string): Promise<void> {
    const counts = await countBranchDependencies(id);
    if (branchHasBlockingDependencies(counts)) {
      throw new BranchHasDependenciesError(counts);
    }
    const { error } = await supabase.from('branches').delete().eq('id', id);
    if (error) {
      if (isBranchDependencyError(error)) throw new BranchHasDependenciesError();
      throw new Error(error.message);
    }
  },
  async setAvailability(branchId: string, productId: string, isAvailable: boolean) {
    const { error } = await supabase.from('branch_product_availability')
      .upsert({ branch_id: branchId, product_id: productId, is_available: isAvailable });
    if (error) throw new Error(error.message);
  },
  async updateSettings(patch: Partial<DbAppSettings>) {
    const { error } = await supabase.from('app_settings').update(patch).eq('id', true);
    if (error) throw new Error(error.message);
  },
  /** Admin-only: set payment-method availability. The RPC re-checks is_admin() server-side. */
  async setPaymentSettings(input: {
    onlineEnabled: boolean; cashEnabled: boolean;
    defaultMethod: 'online' | 'cash' | null; outageMode: boolean;
  }) {
    return ok<DbAppSettings>(await supabase.rpc('set_payment_settings', {
      p_online_enabled: input.onlineEnabled,
      p_cash_enabled: input.cashEnabled,
      p_default_method: input.defaultMethod,
      p_outage_mode: input.outageMode,
    }));
  },
  /** Admin-only: upsert a branch's active delivery zone. `geojson` is a GeoJSON
   *  Geometry (Polygon | MultiPolygon). The RPC validates geometry + is_admin(). */
  async setBranchDeliveryZone(input: { branchId: string; geojson: unknown; name?: string | null }) {
    return ok<DbBranchDeliveryZone>(await supabase.rpc('set_branch_delivery_zone', {
      p_branch_id: input.branchId,
      p_geojson: input.geojson,
      p_name: input.name ?? null,
      p_is_active: true,
    }));
  },
  /** Admin-only: deactivate a branch's active delivery zone. */
  async clearBranchDeliveryZone(branchId: string) {
    const { error } = await supabase.rpc('clear_branch_delivery_zone', { p_branch_id: branchId });
    if (error) throw new Error(error.message);
  },
};

async function wrapInsert(table: string, row: any) {
  const { error } = await supabase.from(table).insert(row); if (error) throw new Error(error.message);
}
async function wrapUpdate(table: string, id: string, patch: any) {
  const { error } = await supabase.from(table).update(patch).eq('id', id); if (error) throw new Error(error.message);
}
async function wrapDelete(table: string, id: string) {
  const { error } = await supabase.from(table).delete().eq('id', id); if (error) throw new Error(error.message);
}

/**
 * Count the FK-protected dependents of a branch (orders + checkout sessions) that
 * block its deletion. Admin/staff RLS lets an admin SELECT every such row, so
 * this advisory count is accurate for the admin performing the delete. Cascade
 * tables (delivery zones, product availability) are deliberately not counted —
 * they are removed with the branch. `head: true` fetches counts only (no rows).
 */
async function countBranchDependencies(branchId: string): Promise<BranchDependencyCounts> {
  const [ordersRes, sessionsRes] = await Promise.all([
    supabase.from('orders').select('id', { count: 'exact', head: true }).eq('branch_id', branchId),
    supabase.from('checkout_sessions').select('id', { count: 'exact', head: true }).eq('branch_id', branchId),
  ]);
  return {
    orders: ordersRes.count ?? 0,
    checkoutSessions: sessionsRes.count ?? 0,
  };
}

// ---------------------------------------------------------------------------
// Homepage banners (admin-managed marketing banners shown in the mobile app).
// RLS: staff (admin+accountant) read all; only admins write. Images live in the
// public `banner-images` bucket (public read, admin-only upload).
// ---------------------------------------------------------------------------
export interface DbHomepageBanner {
  id: string;
  title_en: string | null;
  title_ar: string | null;
  image_url: string;
  storage_path: string | null;
  is_active: boolean;
  sort_order: number;
  starts_at: string | null;
  ends_at: string | null;
  action_type: 'none' | 'category' | 'product';
  action_value: string | null;
  created_at: string;
  updated_at: string;
  updated_by: string | null;
}

export const banners = {
  /** Staff read of ALL banners for management (RLS returns all for admin/accountant). */
  list: async () =>
    ok<DbHomepageBanner[]>(
      await supabase
        .from('homepage_banners')
        .select('*')
        .order('sort_order', { ascending: true })
        .order('created_at', { ascending: false }),
    ),
  create: async (b: Partial<DbHomepageBanner>) =>
    ok<DbHomepageBanner>(await supabase.from('homepage_banners').insert(b).select('*').single()),
  update: async (id: string, patch: Partial<DbHomepageBanner>) =>
    ok<DbHomepageBanner>(await supabase.from('homepage_banners').update(patch).eq('id', id).select('*').single()),
  async remove(id: string) {
    const { error } = await supabase.from('homepage_banners').delete().eq('id', id);
    if (error) throw new Error(error.message);
  },
  /**
   * Admin-only: upload an image to the public banner-images bucket and return
   * its stored path + public URL. RLS on storage.objects enforces admin. Uses a
   * unique path (no overwrite). `upsert:false` also guards against collisions.
   */
  async uploadImage(picked: File): Promise<{ path: string; publicUrl: string }> {
    // Resized to 1200 px and re-encoded (WebP) first, unless already small;
    // any failure there uploads the picked file unchanged. src/lib/imageUpload.ts.
    const file = await prepareImageForUpload(picked, planBannerUpload);
    const unique = `${Date.now()}-${crypto.randomUUID()}`;
    const path = bannerStoragePath(file.name, unique);
    // A year, because this path is never reused (unique name, upsert:false) —
    // see UPLOADED_IMAGE_CACHE_CONTROL before changing either.
    const { error } = await supabase.storage
      .from(BANNER_BUCKET)
      .upload(path, file, { cacheControl: UPLOADED_IMAGE_CACHE_CONTROL, upsert: false, contentType: file.type || undefined });
    if (error) throw new Error(error.message);
    const { data } = supabase.storage.from(BANNER_BUCKET).getPublicUrl(path);
    return { path, publicUrl: data.publicUrl };
  },
  /** Best-effort delete of a stored image (used when replacing / cleaning up). */
  async removeImage(path: string) {
    const { error } = await supabase.storage.from(BANNER_BUCKET).remove([path]);
    if (error) throw new Error(error.message);
  },
};

// ---------------------------------------------------------------------------
// Product images (admin-uploaded photography for menu items).
//
// `products.image_url` is unchanged and still holds ANY public URL — a
// hand-pasted external one still works. These helpers just give an
// administrator a way to produce one without leaving the dashboard, which is
// what was missing: 55 of 55 active products had a NULL image_url, and Lazywait
// cannot supply photos (its `photo` field is null on every cached item).
//
// RLS on storage.objects enforces admin (role AND AAL2 via public.is_admin()).
// ---------------------------------------------------------------------------
/**
 * Menu display order. Both RPCs write the WHOLE ordering in one statement from
 * an array whose POSITION is the rank, so the list is never observable
 * half-renumbered and a client-computed integer is never trusted. See
 * 20260827150000_menu_display_order.sql for why this is not N row updates.
 */
export const menuOrder = {
  /** Persist the full ordered list of category ids. */
  async categories(ids: string[]): Promise<void> {
    const { error } = await supabase.rpc('reorder_categories', { p_ids: ids });
    if (error) throw new Error(error.message);
  },
  /**
   * Persist the order of products WITHIN one category. Every id must belong to
   * that category — the RPC refuses the whole call otherwise rather than
   * writing a partial order from a stale view of the menu.
   */
  async products(categoryId: string, ids: string[]): Promise<void> {
    const { error } = await supabase.rpc('reorder_products', { p_category_id: categoryId, p_ids: ids });
    if (error) throw new Error(error.message);
  },
};

export const productImages = {
  /**
   * Upload an image to the public product-images bucket and return its stored
   * path + public URL. Uses a unique path so an upload NEVER overwrites an
   * existing object; `upsert:false` makes a collision an error rather than a
   * silent replacement.
   */
  async upload(picked: File): Promise<{ path: string; publicUrl: string }> {
    // Resized to 1200 px and re-encoded (WebP) first, unless already small;
    // any failure there uploads the picked file unchanged. src/lib/imageUpload.ts.
    const file = await prepareImageForUpload(picked, planProductImageUpload);
    const unique = `${Date.now()}-${crypto.randomUUID()}`;
    const path = productImageStoragePath(file.name, unique);
    // A year, because this path is never reused (unique name, upsert:false) —
    // see UPLOADED_IMAGE_CACHE_CONTROL before changing either.
    const { error } = await supabase.storage
      .from(PRODUCT_IMAGE_BUCKET)
      .upload(path, file, { cacheControl: UPLOADED_IMAGE_CACHE_CONTROL, upsert: false, contentType: file.type || undefined });
    if (error) throw new Error(error.message);
    const { data } = supabase.storage.from(PRODUCT_IMAGE_BUCKET).getPublicUrl(path);
    return { path, publicUrl: data.publicUrl };
  },

  /**
   * Best-effort cleanup of an image THIS bucket produced, given the public URL
   * currently stored on the product.
   *
   * Deliberately a no-op for any URL we did not produce, so replacing a
   * hand-pasted Unsplash link never attempts a delete, and a banner-bucket URL
   * can never be reached from here. Never throws: losing an orphaned object is
   * strictly better than failing the administrator's save.
   */
  async removeByUrl(url: string | null | undefined): Promise<void> {
    const path = productImagePathFromUrl(url, import.meta.env.VITE_SUPABASE_URL);
    if (!path) return;
    try {
      // Another row may point at the same object: a pasted URL reuses a photo.
      // Deleting it would break that row's image, so look first, and when the
      // look itself fails keep the file (an orphan costs kilobytes). The match is
      // on the path, so a copy with a different query string still counts.
      const pattern = `%${path}%`;
      const [prod, banner] = await Promise.all([
        supabase.from('products').select('id', { count: 'exact', head: true }).like('image_url', pattern),
        supabase.from('homepage_banners').select('id', { count: 'exact', head: true }).like('image_url', pattern),
      ]);
      if (prod.error || banner.error) return;
      if ((prod.count ?? 0) > 0 || (banner.count ?? 0) > 0) return;
      await supabase.storage.from(PRODUCT_IMAGE_BUCKET).remove([path]);
    } catch { /* orphan, not a failure */ }
  },
};

// ---------------------------------------------------------------------------
// Legal documents (admin-editable policies shown in the mobile app).
// RLS: staff (admin+accountant) read all; only admins write. Customers/anon
// read only active rows.
// ---------------------------------------------------------------------------
export interface DbLegalDocument {
  id: string;
  document_type: string;
  title_ar: string;
  title_en: string;
  content_ar: string;
  content_en: string;
  version: string;
  effective_date: string | null;
  is_active: boolean;
  requires_acceptance: boolean;
  created_at: string;
  updated_at: string;
  updated_by: string | null;
}

export const legalDocs = {
  /** Staff read of ALL documents for management (RLS returns all for admin/accountant). */
  list: async () => ok<DbLegalDocument[]>(await supabase.from('legal_documents').select('*')),
  update: async (id: string, patch: Partial<DbLegalDocument>) =>
    ok<DbLegalDocument>(await supabase.from('legal_documents').update(patch).eq('id', id).select('*').single()),
};

// ---------------------------------------------------------------------------
// Push notifications (admin tools). All calls hit the push-dispatch Edge
// Function with the ADMIN's JWT; the function re-verifies role AND MFA
// assurance level server-side by asking Postgres for is_admin().
// Push is LIVE: `broadcast` reaches every opted-in customer device immediately
// and cannot be recalled. The master flag remains the server-side kill switch.
// ---------------------------------------------------------------------------
export interface PushSendResult { status: string; targeted?: number; sent?: number; failed?: number; deactivated?: number; hint?: string; reason?: string }

/**
 * Edge Function errors arrive as a generic "non-2xx status" message with the
 * useful text in the response BODY, so unwrap it — the same way
 * staffAccountsApi.ts does. Without this the panel shows "Edge Function returned
 * a non-2xx status code" instead of the server's actual sentence, which now
 * includes the one telling an admin to complete their two-factor step.
 */
async function invokePush(body: Record<string, unknown>): Promise<PushSendResult> {
  const { data, error } = await supabase.functions.invoke('push-dispatch', { body });
  if (error) {
    let msg = error.message;
    const ctx = (error as { context?: { json?: () => Promise<unknown> } }).context;
    try { msg = pushErrorMessage(ctx?.json ? await ctx.json() : null, msg); } catch { /* keep msg */ }
    throw new Error(msg);
  }
  return data as PushSendResult;
}

/**
 * The sentence to show for a failed push-dispatch call. Its refusals put the
 * text in `error`, but its dependency failures (a device lookup or a claim that
 * failed, answered 500) put it in `reason`, so reading `error` alone showed the
 * generic "non-2xx status code" for exactly the failures worth reading.
 */
export function pushErrorMessage(body: unknown, fallback: string): string {
  if (!body || typeof body !== 'object') return fallback;
  const b = body as { error?: unknown; reason?: unknown };
  if (typeof b.error === 'string' && b.error.trim()) return b.error;
  if (typeof b.reason === 'string' && b.reason.trim()) return b.reason;
  return fallback;
}

export const pushAdmin = {
  async test(): Promise<PushSendResult> {
    return invokePush({ action: 'test' });
  },
  async broadcast(input: { titleEn: string; titleAr: string; bodyEn: string; bodyAr: string }): Promise<PushSendResult> {
    return invokePush({ action: 'broadcast', ...input });
  },
  /**
   * Device / opt-in counts for the panel, from `customer_push_device_counts`
   * (20261010120000, `is_admin()`). It returns two numbers and no row, so the
   * console needs no read of `push_devices`, whose rows hold Expo tokens. A
   * failure throws rather than reporting 0: a zero beside the broadcast button
   * would misstate who a broadcast reaches.
   */
  async deviceCounts(): Promise<{ activeDevices: number; promoOptIns: number }> {
    const r = ok<{ active_devices: number; promo_opt_ins: number }>(
      await supabase.rpc('customer_push_device_counts'),
    );
    return { activeDevices: Number(r.active_devices), promoOptIns: Number(r.promo_opt_ins) };
  },
};

// ---------------------------------------------------------------------------
// Order Integrity Watchdog (observe-only). All access is via SECURITY DEFINER,
// is_admin()/is_staff()-gated RPCs that return SAFE (no-PII) projections only.
// ---------------------------------------------------------------------------
export interface OrderIntegrityHealth {
  overall_state: 'healthy' | 'degraded' | 'failing' | 'configuration_error';
  watchdog_cron_active: boolean;
  latest_run_at: string | null;
  latest_successful_run_at: string | null;
  latest_run_age_seconds: number | null;
  open_critical_count: number;
  open_warning_count: number;
  acknowledged_count: number;
  suppressed_count: number;
  oldest_open_critical_at: string | null;
  latest_incident: Record<string, unknown> | null;
  incidents_opened_last_24h: number;
  incidents_resolved_last_24h: number;
  /**
   * Orders stuck blocked / dead-letter in the POS queue. Any of them makes
   * `overall_state` 'failing' even with no open incident row, so the card has
   * to show them. Optional because a database that predates
   * 20260810113000 does not return them.
   */
  stranded_order_count?: number;
  stranded_dead_letter_count?: number;
  stranded_missing_mapping_count?: number;
  oldest_stranded_order_at?: string | null;
}
export interface OrderIntegrityIncident {
  id: string;
  rule_code: string;
  severity: 'warning' | 'critical';
  entity_type: string;
  status: 'open' | 'acknowledged' | 'resolved' | 'suppressed';
  order_id: string | null;
  order_number: string | null;
  branch_id: string | null;
  first_detected_at: string;
  last_detected_at: string;
  occurrence_count: number;
  consecutive_detection_count: number;
  consecutive_clean_count: number;
  acknowledged_at: string | null;
  suppression_until: string | null;
  suppression_reason: string | null;
  resolved_at: string | null;
  safe_details: Record<string, unknown>;
}

export const orderIntegrity = {
  /**
   * Capability probe used to gate the admin tab before the migration is applied.
   * 'available' = RPC works; 'absent' = confirmed missing function (migration not
   * applied yet); 'unknown' = transient/auth/other error (do NOT treat as absent).
   */
  probeAvailability: async (): Promise<WatchdogCapability> => {
    const { error } = await supabase.rpc('order_integrity_admin_summary');
    return classifyWatchdogProbe(error);
  },
  /** Safe aggregate health for the panel (is_staff gated). */
  summary: async (): Promise<OrderIntegrityHealth> =>
    ok<OrderIntegrityHealth>(await supabase.rpc('order_integrity_admin_summary')),
  /** Safe incident list with optional filters (is_staff gated). */
  list: async (filters: {
    status?: string | null; severity?: string | null; ruleCode?: string | null;
    branchId?: string | null; limit?: number;
  } = {}): Promise<OrderIntegrityIncident[]> =>
    ok<OrderIntegrityIncident[]>(await supabase.rpc('order_integrity_list_incidents', {
      p_status: filters.status ?? null, p_severity: filters.severity ?? null,
      p_rule_code: filters.ruleCode ?? null, p_branch_id: filters.branchId ?? null,
      p_limit: filters.limit ?? 100,
    })),
  /** Safe incident timeline / audit history (is_staff gated). */
  timeline: async (incidentId: string): Promise<Record<string, unknown>> =>
    ok<Record<string, unknown>>(await supabase.rpc('order_integrity_incident_timeline', { p_incident_id: incidentId })),
  /** Acknowledge an open incident (admin-only, audited). */
  acknowledge: async (incidentId: string, note?: string): Promise<Record<string, unknown>> =>
    ok<Record<string, unknown>>(await supabase.rpc('order_integrity_acknowledge_incident', {
      p_incident_id: incidentId, p_note: note ?? null,
    })),
  /** Suppress an incident until a future time, with a required reason (admin-only, audited). */
  suppress: async (incidentId: string, until: string, reason: string): Promise<Record<string, unknown>> =>
    ok<Record<string, unknown>>(await supabase.rpc('order_integrity_suppress_incident', {
      p_incident_id: incidentId, p_until: until, p_reason: reason,
    })),
};
