/**
 * Postgres row shapes (snake_case) returned by PostgREST / the RPCs, mirroring
 * the customer-facing subset of the web app's src/lib/api.ts. These match the
 * columns produced by the existing supabase/migrations — the mobile app does
 * NOT redefine or migrate anything, it reuses the same backend.
 *
 * Admin-only shapes (coupons table, integration_settings) are intentionally
 * omitted: the customer app never reads or writes them.
 */
export type UserRole = 'customer' | 'admin' | 'accountant';
export type OrderStatus =
  | 'received' | 'preparing' | 'ready' | 'out_for_delivery' | 'delivered' | 'cancelled';
export type OrderType = 'delivery' | 'pickup';
export type DbSyncStatus = 'not_synced' | 'syncing' | 'synced' | 'failed';

export interface DbBranch {
  id: string; name_en: string; name_ar: string;
  address_en: string | null; address_ar: string | null; phone: string | null;
  latitude: number | null; longitude: number | null;
  delivery_fee: number; min_delivery_order: number; is_active: boolean;
  // Delivery-zone feature flags (optional so a pre-migration project still parses).
  delivery_enabled?: boolean;
  pickup_enabled?: boolean;
  delivery_temporarily_closed?: boolean;
  estimated_delivery_minutes?: number | null;
}
/** Active per-branch delivery coverage polygon (safe columns only). */
export interface DbBranchDeliveryZone {
  id: string; branch_id: string; name: string | null;
  zone_geojson: unknown; is_active: boolean;
}
export interface DbCategory {
  id: string; name_en: string; name_ar: string; sort_order: number; is_active: boolean;
}
/** Legal/policy document (RLS returns only active rows to customers). */
export interface DbPushDevice {
  id: string;
  customer_id: string;
  expo_push_token: string;
  platform: 'android' | 'ios';
  lang: 'en' | 'ar';
  is_active: boolean;
  order_updates_enabled: boolean;
  promos_enabled: boolean;
  created_at: string;
  updated_at: string;
}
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
}
/** Homepage marketing banner (RLS returns only active, in-window rows to customers). */
export interface DbHomepageBanner {
  id: string;
  title_en: string | null;
  title_ar: string | null;
  image_url: string;
  is_active: boolean;
  sort_order: number;
  starts_at: string | null;
  ends_at: string | null;
  action_type: string | null;
  action_value: string | null;
  created_at: string;
}
export interface DbProduct {
  id: string; category_id: string; name_en: string; name_ar: string;
  description_en: string | null; description_ar: string | null;
  price: number; calories: number | null; image_url: string | null;
  is_active: boolean; sort_order: number;
}
export interface DbModifierGroup {
  id: string; name_en: string; name_ar: string;
  min_select: number; max_select: number | null; is_required: boolean;
}
export interface DbModifier {
  id: string; group_id: string; name_en: string; name_ar: string;
  price: number; sort_order: number; is_active: boolean;
}
/** A named price tier of a product — the local mirror of a Lazywait item price. */
export interface DbProductVariant {
  id: string; product_id: string; name_en: string; name_ar: string;
  price: number; calories: number | null; sort_order: number; is_active: boolean;
}
export interface DbProductModifierGroup {
  product_id: string; group_id: string; sort_order: number;
  /** Options that start ticked for this product. Absent until 20261230120000 is applied. */
  default_modifier_ids?: string[] | null;
}
export interface DbBranchAvailability { branch_id: string; product_id: string; is_available: boolean; }
export interface DbBranchModifierAvailability { branch_id: string; modifier_id: string; is_available: boolean; }
/**
 * Per-branch PRICE TIER availability (20260923120000). Exceptions only, exactly
 * as for products and options: an absent row means the tier is on sale.
 *
 * `snoozed_until` is carried because a LAPSED timer is not a closure — the
 * server applies that rule in `place_order` and the sweeper reopens on its own
 * tick, so a client that ignored it would refuse a size that is already back.
 */
export interface DbBranchVariantAvailability {
  branch_id: string; variant_id: string; is_available: boolean;
  snoozed_until?: string | null;
}
export interface DbAppSettings {
  id: boolean; brand_name_en: string; brand_name_ar: string;
  primary_color: string; secondary_color: string; currency: string;
  vat_percentage: number; loyalty_enabled: boolean;
  points_per_riyal: number; discount_per_point: number; min_points_to_redeem: number;
  // Loyalty is a PICKUP incentive while this is on: a delivery order neither
  // earns nor may redeem. Optional so a pre-migration project still parses, and
  // every reader defaults it to TRUE — the same direction as the column default,
  // so an unknown value withholds points rather than promising them.
  loyalty_pickup_only?: boolean;
  // Points expiry (20260909120000). Optional so a pre-migration project parses.
  // `loyalty_expiry_next_run_on` is written by the system and is the date the
  // customer is shown; it is null whenever expiry is disabled.
  loyalty_expiry_enabled?: boolean;
  loyalty_expiry_next_run_on?: string | null;
  // Admin-configured payment availability (optional so a pre-migration project
  // still parses; the app falls back to cash-on / online-off defaults).
  online_payment_enabled?: boolean;
  cash_payment_enabled?: boolean;
  default_payment_method?: 'online' | 'cash' | null;
  payment_outage_mode_enabled?: boolean;
  // Contact & Support (optional so a pre-migration project still parses; every
  // channel defaults to hidden until the admin configures AND enables it).
  support_phone?: string | null;
  support_whatsapp?: string | null;
  support_email?: string | null;
  support_hours_en?: string | null;
  support_hours_ar?: string | null;
  support_desc_en?: string | null;
  support_desc_ar?: string | null;
  support_phone_enabled?: boolean;
  support_whatsapp_enabled?: boolean;
  support_email_enabled?: boolean;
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
export interface DbOrder {
  id: string; order_number: string; customer_id: string | null;
  customer_name: string | null; customer_phone: string | null;
  branch_id: string; branch_name_en: string | null; branch_name_ar: string | null;
  status: OrderStatus; order_type: OrderType;
  subtotal: number; delivery_fee: number; discount_amount: number;
  loyalty_discount_amount: number; is_comped?: boolean; comp_discount_amount?: number;
  vat_amount: number; total: number;
  payment_status: 'pending' | 'paid'; payment_method: string | null;
  payment_provider?: string | null; paid_at?: string | null;
  coupon_code: string | null; notes: string | null; created_at: string;
  // Lazywait POS number, set on the order once it syncs (customer-readable).
  lazywait_order_number?: string | null;
  // POS confirmation lifecycle (drives the customer-facing status; no secrets).
  lazywait_sync_state?: string | null;
  lazywait_ref?: string | null; // POS order reference; REQUIRED to show "confirmed"
  sync_blocked_reason?: string | null; // 'no POS channel' vs a real send failure
  first_pos_sync_failure_at?: string | null;
  sync_next_attempt_at?: string | null;
  pos_create_attempted_at?: string | null;   // may-have-been-sent phase marker
  pos_customer_retry_count?: number | null;  // SERVER-counted manual resends
  refund_state?: string | null;              // none|pending|processing|refunded|failed
  sync_status: DbSyncStatus; address_snapshot: Record<string, unknown> | null;
  loyalty_points_earned: number; loyalty_points_redeemed: number;
}
export interface DbOrderItem {
  id: string; order_id: string; product_id: string | null;
  name_en: string; name_ar: string; unit_price: number; quantity: number; line_total: number;
  /** The customer's instruction for this line. See migration 20260821170000. */
  note: string | null;
}
export interface DbOrderItemModifier {
  id: string; order_item_id: string; modifier_id: string | null;
  name_en: string; name_ar: string; price: number;
}
export type DbOrderWithItems = DbOrder & {
  order_items: (DbOrderItem & { order_item_modifiers: DbOrderItemModifier[] })[];
};

/**
 * The CUSTOMER projection of an order — exactly the columns lib/orderSelect.ts
 * requests. Deliberately a SEPARATE type rather than `Partial<DbOrder>`: the
 * internal SM-… order number and every operational column are not merely
 * optional here, they are absent, so code that tries to read one fails to
 * compile instead of silently shipping `undefined` (Issue #94).
 */
export interface DbCustomerOrder {
  id: string;
  status: OrderStatus;
  order_type: OrderType;
  created_at: string;
  branch_id: string;
  branch_name_en: string | null;
  branch_name_ar: string | null;
  subtotal: number;
  delivery_fee: number;
  discount_amount: number;
  loyalty_discount_amount: number;
  is_comped?: boolean;
  comp_discount_amount?: number;
  vat_amount: number;
  total: number;
  loyalty_points_earned: number;
  payment_status: 'pending' | 'paid';
  payment_method: string | null;
  /** The customer's own kitchen note. See lib/orderSelect.ts. */
  notes?: string | null;
  lazywait_order_number?: string | null;
  lazywait_sync_state?: string | null;
  lazywait_ref?: string | null;
  sync_blocked_reason?: string | null;
  sync_next_attempt_at?: string | null;
  pos_create_attempted_at?: string | null;
  pos_customer_retry_count?: number | null;
  refund_state?: string | null;
}

/**
 * `order_items` is OPTIONAL, and that is not laziness.
 *
 * `orders.byId` and `orders.listWithItems` always select it, so on those paths it
 * is always there. `placeAndSync` is the exception: when the order-intake
 * function's post-commit re-read yields no usable row it falls back to
 * `place_customer_order`'s own projection, which is the same 24 scalar columns
 * with NO line items. That response is correct and the order is real — it simply
 * cannot carry an embed the RPC never returned.
 *
 * Declaring the field required would make that a lie the compiler cannot catch,
 * because the response is cast unchecked at the `functions.invoke` boundary. The
 * only reader is `mapOrder` (lib/mappers.ts), which already defends with `?? []`,
 * and the sole `placeAndSync` caller keeps `.id` alone.
 */
export type DbCustomerOrderWithItems = DbCustomerOrder & {
  order_items?: (Pick<DbOrderItem, 'id' | 'name_en' | 'name_ar' | 'unit_price' | 'quantity'> & {
    note?: string | null;
    order_item_modifiers: Pick<DbOrderItemModifier, 'id' | 'name_en' | 'name_ar' | 'price'>[];
  })[];
};
export interface DbLoyaltyTransaction {
  id: string; profile_id: string; order_id: string | null;
  type: 'earn' | 'redeem' | 'adjustment'; points: number;
  balance_after: number | null; reason: string | null; created_at: string;
}
