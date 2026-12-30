/**
 * App-facing domain types (camelCase, modifiers nested), mirroring the web
 * app's src/types.ts for the customer subset. Screens consume these; the
 * mappers translate the snake_case DB rows into them.
 */
import type { OrderStatus, OrderType, UserRole } from './db';

export type { OrderStatus, OrderType, UserRole };

export interface UserProfile {
  id: string;
  fullName: string;
  phoneNumber: string;
  email?: string;
  role: UserRole;
  loyaltyPoints: number;
  phoneVerified: boolean;
}

export interface Branch {
  id: string;
  nameEn: string;
  nameAr: string;
  addressEn: string;
  addressAr: string;
  phone: string;
  latitude: number;
  longitude: number;
  isActive: boolean;
  deliveryFee: number;
  minDeliveryOrder: number;
  // Delivery-zone feature (admin-configured). Optional; mapBranch always sets
  // them and consumers default (?? true / ?? false).
  deliveryEnabled?: boolean;
  pickupEnabled?: boolean;
  deliveryTemporarilyClosed?: boolean;
  estimatedDeliveryMinutes?: number;
}

/** An active per-branch delivery coverage polygon (GeoJSON Geometry). */
export interface DeliveryZone {
  id: string;
  branchId: string;
  name?: string;
  geojson: import('../lib/geo').GeoJSONGeometry;
  isActive: boolean;
}

export interface Category {
  id: string;
  nameEn: string;
  nameAr: string;
  sortOrder: number;
}

export interface HomeBanner {
  id: string;
  titleEn: string;
  titleAr: string;
  imageUrl: string;
  actionType: 'none' | 'category' | 'product';
  actionValue: string | null;
}

export interface LegalDoc {
  id: string;
  type: string;
  titleEn: string;
  titleAr: string;
  contentEn: string;
  contentAr: string;
  version: string;
  effectiveDate: string | null;
}

/**
 * A named price tier of a product — "Small"/"Large", "Spicy"/"Regular".
 *
 * This is the level Lazywait has always had and the app did not: a POS item
 * carries a list of PRICES, each with its own id, and the id of the one the
 * customer chose is what the POS ticket must name.
 */
export interface ProductVariant {
  id: string;
  productId: string;
  nameEn: string;
  nameAr: string;
  price: number; // VAT-inclusive, like Product.price
  calories: number | null;
}

export interface Product {
  id: string;
  categoryId: string;
  nameEn: string;
  nameAr: string;
  descriptionEn: string;
  descriptionAr: string;
  /**
   * VAT-inclusive. When `variants` is non-empty this is the CHEAPEST tier —
   * the "from" price on a menu card — and the line is priced from the chosen
   * variant instead. With no variants it is the price, as it always was.
   */
  price: number;
  imageUrl: string;
  calories: number;
  isActive: boolean;
  /**
   * Display rank WITHIN its category, set by an administrator. Compared only
   * against other products in the same category — `reorder_products` is
   * category-scoped, so the value is meaningless across categories.
   */
  sortOrder: number;
  modifierGroupIds: string[];
  /** Options that start ticked for this product; the customer can untick them. */
  defaultModifierIds?: string[];
  /** Orderable price tiers, cheapest-relevant order. Empty = a single price. */
  variants: ProductVariant[];
}

export interface Modifier {
  id: string;
  groupId: string;
  nameEn: string;
  nameAr: string;
  price: number;
}

export interface ModifierGroup {
  id: string;
  nameEn: string;
  nameAr: string;
  minSelection: number;
  maxSelection: number;
  isRequired: boolean;
  modifiers: Modifier[];
}

export interface SavedAddress {
  id: string;
  label: string;
  description: string;
  nationalShortAddress: string;
  lat: number;
  lng: number;
  isDefault: boolean;
}

export interface OrderItemModifier {
  id: string;
  nameEn: string;
  nameAr: string;
  price: number;
}

export interface OrderItem {
  id: string;
  /** The customer's instruction for this line, when they left one. */
  note?: string;
  // productId / modifierId are NOT fetched for a customer order (they are catalog
  // joins the receipt never uses) — see lib/orderSelect.ts.
  nameEn: string;
  nameAr: string;
  price: number; // unit price incl. selected modifiers
  quantity: number;
  /**
   * The price tier this line was ordered at, snapshotted onto the line at
   * checkout. Absent for an untiered product and for any order placed before
   * `20260824120000_product_variants`. Without it two receipt lines both
   * reading "Coral" are indistinguishable, though they may be different food at
   * different prices — see `orderLineLabel`.
   */
  variantNameEn?: string;
  variantNameAr?: string;
  selectedModifiers: OrderItemModifier[];
}

/**
 * The CUSTOMER view of an order. Deliberately narrower than the table: the
 * internal `SM-…` order number, customer-identity copies, the coupon code, the
 * address snapshot and every operational column are neither fetched nor
 * representable here (Issue #94). See lib/orderSelect.ts. The customer's own
 * kitchen note IS carried — it is their text, on their order.
 */
export interface Order {
  id: string;
  branchId: string;
  branchNameEn: string;
  branchNameAr: string;
  status: OrderStatus;
  orderType: OrderType;
  subtotal: number;
  deliveryFee: number;
  discountAmount: number;
  loyaltyDiscountAmount: number;
  /** The order was placed by a comped member (`public.comp_members`). */
  isComped: boolean;
  /** What the comp was worth: everything the customer would have owed. */
  compDiscountAmount: number;
  vatAmount: number;
  total: number;
  loyaltyPointsEarned: number;
  paymentStatus: 'pending' | 'paid';
  paymentMethod?: string; // 'online' | 'cash' (admin-configured availability)
  createdAt: string;
  /** The kitchen note the customer attached at checkout, shown back on the receipt. */
  notes?: string;
  /** Branch (POS) order number once accepted — the ONLY number ever shown. */
  lazywaitOrderNumber?: string;
  // Confirmation state-machine inputs (see features/orders/orderConfirmation.ts).
  lazywaitSyncState?: string;
  lazywaitRef?: string; // POS order reference; REQUIRED to show "confirmed"
  /** Distinguishes "no POS channel for this order" from a real send failure. */
  syncBlockedReason?: string;
  syncNextAttemptAt?: string;
  /** May-have-been-sent phase marker; blocks any resend when set. */
  posCreateAttemptedAt?: string;
  /** SERVER-counted manual resends. Never rendered — see CUSTOMER_RESEND_LIMIT. */
  posCustomerRetryCount?: number;
  /** 'none' | 'pending' | 'processing' | 'refunded' | 'failed'. */
  refundState?: string;
  items: OrderItem[];
}

/** A configured product in the cart (product + the modifiers chosen per group). */
export interface CartItem {
  cartItemId: string; // product.id + variant id + sorted modifier ids + the note
  product: Product;
  /**
   * The chosen price tier, when the product has any. Part of `cartItemId`, so
   * a Small and a Large of the same dish are two lines rather than one.
   */
  variant?: ProductVariant;
  selectedModifiers: { [groupId: string]: Modifier[] };
  quantity: number;
  unitPrice: number; // base price + selected modifier prices (per single item)
  /**
   * Optional instruction for THIS line ("no onion"). Part of `cartItemId`, so
   * the same dish ordered twice with different notes stays two lines.
   * Bounded by ITEM_NOTE_MAX_LENGTH; absent rather than '' when there is none.
   */
  note?: string;
  /**
   * Added from the cart's "You might also like" strip. For the console's report
   * only: it is not part of `cartItemId`, of the order body or of the
   * idempotency key, so it can never change an order.
   */
  suggested?: boolean;
  /**
   * Set by `repriceCart` when the menu no longer offers what this line names:
   * the product itself, its price tier, or one of its options. Absent on an
   * orderable line. Recomputed from fresh menu rows on every reprice, so a
   * line whose product returns is cleared again. `validateCartForBranch` treats
   * a flagged line as unorderable, which is what makes checkout name it.
   */
  unavailable?: CartLineIssue;
}

/** What `repriceCart` found missing from a cart line. */
export type CartLineIssue = 'product' | 'tier' | 'option';

export interface BrandSettings {
  primaryColor: string;
  secondaryColor: string;
  vatPercentage: number;
  currency: string;
  brandNameEn: string;
  brandNameAr: string;
}

export interface LoyaltySettings {
  isEnabled: boolean;
  pointsPerRiyal: number;
  minPointsToRedeem: number;
  discountPerPoint: number;
  /**
   * Points are earned and redeemed on PICKUP orders only. Server-authoritative
   * (`app_settings.loyalty_pickup_only`, read by `place_order` and
   * `compute_order_snapshot`); this copy only decides what the checkout screen
   * shows and explains.
   */
  pickupOnly: boolean;
  /**
   * Points expire on a fixed calendar reset the administrator sets. When
   * disabled, `expiryNextRunOn` is null and nothing is shown to the customer.
   */
  expiryEnabled: boolean;
  /** ISO date of the next reset, or null when expiry is off. */
  expiryNextRunOn: string | null;
}

/**
 * The four settings the server's points redemption reads, as checkout re-reads
 * them (`catalog.readLoyaltyRedemption`). The launch-time `LoyaltySettings` is a
 * snapshot that is never refreshed; this is the fresher copy, and checkout uses
 * it in place of that snapshot whenever one has been read.
 */
export type LoyaltyRedemptionSettings =
  Pick<LoyaltySettings, 'isEnabled' | 'pickupOnly' | 'minPointsToRedeem' | 'discountPerPoint'>;
