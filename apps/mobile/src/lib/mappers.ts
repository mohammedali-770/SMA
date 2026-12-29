/**
 * Translation between the snake_case Supabase rows (api.ts / types/db.ts) and
 * the camelCase domain models the screens consume (types/models.ts). Mirrors
 * the customer slice of the web app's src/lib/mappers.ts.
 */
import type {
  DbAddress, DbAppSettings, DbBranch, DbBranchAvailability, DbBranchDeliveryZone,
  DbBranchModifierAvailability, DbBranchVariantAvailability, DbCategory,
  DbCustomerOrderWithItems, DbHomepageBanner, DbLegalDocument, DbModifier, DbModifierGroup,
  DbOrderItem, DbOrderItemModifier,
  DbProduct, DbProductModifierGroup, DbProductVariant, DbProfile,
} from '../types/db';
import type {
  Branch, BrandSettings, Category, DeliveryZone, HomeBanner, LegalDoc, LoyaltyRedemptionSettings, LoyaltySettings, Modifier, ModifierGroup,
  Order, OrderItem, OrderItemModifier, Product, ProductVariant, SavedAddress, UserProfile,
} from '../types/models';
import type { PaymentMethodSettings } from './payment';
import type { SupportSettings } from './supportContact';

/** Homepage banner row -> display model. Normalizes the optional action fields. */
export function mapBanner(b: DbHomepageBanner): HomeBanner {
  const action = b.action_type === 'category' || b.action_type === 'product' ? b.action_type : 'none';
  return {
    id: b.id,
    titleEn: b.title_en ?? '',
    titleAr: b.title_ar ?? '',
    imageUrl: b.image_url,
    actionType: action,
    actionValue: action === 'none' ? null : (b.action_value ?? null),
  };
}

/** Legal document row -> display model. */
export function mapLegalDoc(d: DbLegalDocument): LegalDoc {
  return {
    id: d.id,
    type: d.document_type,
    titleEn: d.title_en,
    titleAr: d.title_ar,
    contentEn: d.content_en,
    contentAr: d.content_ar,
    version: d.version,
    effectiveDate: d.effective_date ?? null,
  };
}

// --- Catalog ---------------------------------------------------------------
export function mapBranch(b: DbBranch): Branch {
  return {
    id: b.id,
    nameEn: b.name_en,
    nameAr: b.name_ar,
    addressEn: b.address_en ?? '',
    addressAr: b.address_ar ?? '',
    phone: b.phone ?? '',
    latitude: b.latitude ?? 0,
    longitude: b.longitude ?? 0,
    isActive: b.is_active,
    deliveryFee: Number(b.delivery_fee),
    minDeliveryOrder: Number(b.min_delivery_order),
    deliveryEnabled: b.delivery_enabled ?? true,
    pickupEnabled: b.pickup_enabled ?? true,
    deliveryTemporarilyClosed: b.delivery_temporarily_closed ?? false,
    estimatedDeliveryMinutes: b.estimated_delivery_minutes ?? undefined,
  };
}

/** DB delivery-zone row -> domain DeliveryZone (geojson kept for pre-check/render). */
export function mapDeliveryZone(z: DbBranchDeliveryZone): DeliveryZone {
  return {
    id: z.id,
    branchId: z.branch_id,
    name: z.name ?? undefined,
    geojson: z.zone_geojson as DeliveryZone['geojson'],
    isActive: z.is_active,
  };
}

export function mapCategory(c: DbCategory): Category {
  return { id: c.id, nameEn: c.name_en, nameAr: c.name_ar, sortOrder: c.sort_order };
}

export function mapProductVariant(v: DbProductVariant): ProductVariant {
  return {
    id: v.id,
    productId: v.product_id,
    nameEn: v.name_en,
    nameAr: v.name_ar,
    price: Number(v.price),
    calories: v.calories,
  };
}

export function mapProduct(
  p: DbProduct,
  links: DbProductModifierGroup[],
  variants: DbProductVariant[] = [],
): Product {
  // RLS already withholds inactive tiers from a customer; filtering again keeps
  // a staff session (which CAN see them) from offering one for sale.
  const tiers = variants
    .filter((v) => v.product_id === p.id && v.is_active)
    .sort((a, b) => a.sort_order - b.sort_order || Number(a.price) - Number(b.price))
    .map(mapProductVariant);
  return {
    id: p.id,
    categoryId: p.category_id,
    nameEn: p.name_en,
    nameAr: p.name_ar,
    descriptionEn: p.description_en ?? '',
    descriptionAr: p.description_ar ?? '',
    price: Number(p.price),
    // NO stock-photo fallback. This used to substitute a single Unsplash
    // BURGER for every product with a null image_url — which was all 55 of
    // them — so the menu showed the same burger beside "Chicken Wings" and
    // "Fries with cheese". It was commented "a neutral food image"; a photo of
    // one specific dish is not neutral.
    //
    // ProductCard already renders a neutral DishIcon when imageUrl is empty
    // (ProductCard.tsx: `showImage = !!product.imageUrl && !imgFailed`), so
    // removing the substitution activates an empty state that was already
    // built, already styled and previously unreachable.
    sortOrder: p.sort_order ?? 0,
    imageUrl: p.image_url ?? '',
    calories: p.calories ?? 0,
    isActive: p.is_active,
    modifierGroupIds: links.filter((l) => l.product_id === p.id).map((l) => l.group_id),
    defaultModifierIds: links.filter((l) => l.product_id === p.id).flatMap((l) => l.default_modifier_ids ?? []),
    variants: tiers,
  };
}

export function mapModifier(m: DbModifier): Modifier {
  return { id: m.id, groupId: m.group_id, nameEn: m.name_en, nameAr: m.name_ar, price: Number(m.price) };
}

export function mapModifierGroup(g: DbModifierGroup, modifiers: DbModifier[]): ModifierGroup {
  return {
    id: g.id,
    nameEn: g.name_en,
    nameAr: g.name_ar,
    minSelection: g.min_select,
    // null max_select == "no upper bound"; use a large sentinel that still
    // behaves as multi-select for the UI.
    maxSelection: g.max_select ?? 99,
    isRequired: g.is_required,
    modifiers: modifiers.filter((m) => m.group_id === g.id).map(mapModifier),
  };
}

/**
 * productId -> branchId -> available. The table stores only explicit rows; an
 * absent row means "available", so seed every pair true, then apply exceptions.
 *
 * The seed parameters are typed by what this actually reads — an id — rather
 * than by the full DB rows. That lets a caller rebuild the matrix from ids it
 * already holds (the availability-only refresh) without re-fetching the whole
 * catalog just to satisfy the type. Full DbProduct/DbBranch rows still pass.
 */
export function buildAvailabilityMatrix(
  products: { id: string }[], branches: { id: string }[], rows: DbBranchAvailability[],
): { [productId: string]: { [branchId: string]: boolean } } {
  return buildMatrix(products, branches, rows.map((r) => ({
    id: r.product_id, branch_id: r.branch_id, is_available: r.is_available,
  })));
}

/**
 * The same, for individual OPTIONS. A branch that has run out of one sauce
 * closes the option rather than the whole item, so this is a separate axis with
 * identical semantics — exception rows only, absent means on sale.
 */
export function buildModifierAvailabilityMatrix(
  modifiers: { id: string }[], branches: { id: string }[], rows: DbBranchModifierAvailability[],
): { [modifierId: string]: { [branchId: string]: boolean } } {
  return buildMatrix(modifiers, branches, rows.map((r) => ({
    id: r.modifier_id, branch_id: r.branch_id, is_available: r.is_available,
  })));
}

/**
 * The same again, for one PRICE TIER at a branch (20260923120000).
 *
 * TWO THINGS MAKE IT DIFFERENT FROM THE OTHER TWO, and both are deliberate.
 *
 * It is NOT seeded. The other two builders fill every entity x branch pair with
 * `true` before applying exceptions; every reader then defaults an absent entry
 * to `true` anyway, so the seed changes no answer. Skipping it here means the
 * provider does not have to carry a variant id list in `matrixSeed` purely to
 * rebuild this — one fewer list to keep in step with the catalog.
 *
 * It applies LAZY EXPIRY. A closure may carry a restore time, and the sweeper
 * reopens it on its own tick — so between the timer running out and that tick
 * the row still reads `is_available = false` while the size is genuinely back on
 * sale. `place_order` treats such a row as OPEN
 * (`snoozed_until is null or snoozed_until > now()`), so this must too, or the
 * app would refuse a customer an item the server would sell them.
 *
 * `now` is injected so the clock is never a source of test flake.
 */
export function buildVariantAvailabilityMatrix(
  rows: DbBranchVariantAvailability[], now: number = Date.now(),
): { [variantId: string]: { [branchId: string]: boolean } } {
  const matrix: { [variantId: string]: { [branchId: string]: boolean } } = {};
  for (const r of rows) {
    if (r.is_available) continue;
    const until = r.snoozed_until ?? null;
    if (until !== null && Date.parse(until) <= now) continue;   // timer ran out: open
    if (!matrix[r.variant_id]) matrix[r.variant_id] = {};
    matrix[r.variant_id][r.branch_id] = false;
  }
  return matrix;
}

function buildMatrix(
  entities: { id: string }[],
  branches: { id: string }[],
  rows: { id: string; branch_id: string; is_available: boolean }[],
): { [id: string]: { [branchId: string]: boolean } } {
  const matrix: { [id: string]: { [branchId: string]: boolean } } = {};
  for (const e of entities) {
    matrix[e.id] = {};
    for (const b of branches) matrix[e.id][b.id] = true;
  }
  for (const r of rows) {
    if (!matrix[r.id]) matrix[r.id] = {};
    matrix[r.id][r.branch_id] = r.is_available;
  }
  return matrix;
}

// --- Profile / address -----------------------------------------------------
export function mapProfile(p: DbProfile): UserProfile {
  return {
    id: p.id,
    fullName: p.full_name ?? '',
    phoneNumber: p.phone_number ?? '',
    email: p.email ?? undefined,
    role: p.role,
    loyaltyPoints: p.loyalty_points,
    phoneVerified: Boolean(p.phone_verified),
  };
}

export function mapAddress(a: DbAddress): SavedAddress {
  return {
    id: a.id,
    label: a.label ?? '',
    description: a.description ?? '',
    nationalShortAddress: a.national_short_address ?? '',
    lat: a.latitude ?? 0,
    lng: a.longitude ?? 0,
    isDefault: a.is_default,
  };
}

function mapAddressSnapshot(snap: Record<string, unknown>): SavedAddress {
  return {
    id: String(snap.id ?? ''),
    label: (snap.label as string) ?? '',
    description: (snap.description as string) ?? '',
    nationalShortAddress: (snap.national_short_address as string) ?? '',
    lat: Number(snap.latitude ?? 0),
    lng: Number(snap.longitude ?? 0),
    isDefault: Boolean(snap.is_default),
  };
}

// --- Orders ----------------------------------------------------------------
// The parameter types are the CUSTOMER projections (see lib/orderSelect.ts):
// order_id / product_id / modifier_id / line_total are not fetched, so they are
// not readable here either.
type CustomerOrderItemModifier = Pick<DbOrderItemModifier, 'id' | 'name_en' | 'name_ar' | 'price'>;
type CustomerOrderItem = Pick<DbOrderItem, 'id' | 'name_en' | 'name_ar' | 'unit_price' | 'quantity'>
  & { note?: string | null; variant_name_en?: string | null; variant_name_ar?: string | null };

function mapOrderItemModifier(m: CustomerOrderItemModifier): OrderItemModifier {
  return { id: m.id, nameEn: m.name_en, nameAr: m.name_ar, price: Number(m.price) };
}

function mapOrderItem(i: CustomerOrderItem & { order_item_modifiers?: CustomerOrderItemModifier[] }): OrderItem {
  return {
    id: i.id,
    nameEn: i.name_en,
    nameAr: i.name_ar,
    // unit_price already includes the selected modifiers (place_order sums them).
    price: Number(i.unit_price),
    quantity: i.quantity,
    note: i.note?.trim() || undefined,
    // The tier, so the receipt can say "Coral — Large" rather than "Coral".
    variantNameEn: i.variant_name_en ?? undefined,
    variantNameAr: i.variant_name_ar ?? undefined,
    selectedModifiers: (i.order_item_modifiers ?? []).map(mapOrderItemModifier),
  };
}

export function mapOrder(o: DbCustomerOrderWithItems): Order {
  return {
    // NOTE: order_number (the internal SM-â€¦ id), customer_* copies, coupon_code,
    // address_snapshot and every operational column are deliberately NOT mapped â€”
    // they are no longer fetched either (see lib/orderSelect.ts). Issue #94.
    // `notes` IS mapped: it is the customer's own kitchen note, shown back to
    // them on their own receipt.
    id: o.id,
    branchId: o.branch_id,
    branchNameEn: o.branch_name_en ?? '',
    branchNameAr: o.branch_name_ar ?? '',
    status: o.status,
    orderType: o.order_type,
    subtotal: Number(o.subtotal),
    deliveryFee: Number(o.delivery_fee),
    discountAmount: Number(o.discount_amount),
    loyaltyDiscountAmount: Number(o.loyalty_discount_amount),
    // Default rather than assert: an app build can outlive the migration that
    // adds these, and a receipt that renders without the comp line is a much
    // better failure than one that throws.
    isComped: Boolean(o.is_comped),
    compDiscountAmount: Number(o.comp_discount_amount ?? 0),
    vatAmount: Number(o.vat_amount),
    total: Number(o.total),
    loyaltyPointsEarned: o.loyalty_points_earned ?? 0,
    paymentStatus: o.payment_status,
    paymentMethod: o.payment_method ?? undefined,
    createdAt: o.created_at,
    notes: o.notes?.trim() || undefined,
    lazywaitOrderNumber: o.lazywait_order_number ?? undefined,
    lazywaitSyncState: o.lazywait_sync_state ?? undefined,
    lazywaitRef: o.lazywait_ref ?? undefined,
    syncBlockedReason: o.sync_blocked_reason ?? undefined,
    syncNextAttemptAt: o.sync_next_attempt_at ?? undefined,
    posCreateAttemptedAt: o.pos_create_attempted_at ?? undefined,
    posCustomerRetryCount: o.pos_customer_retry_count ?? 0,
    refundState: o.refund_state ?? 'none',
    items: (o.order_items ?? []).map(mapOrderItem),
  };
}

/**
 * The order number to show the customer.
 *
 * ONLY the branch's own (Lazywait) order number is ever customer-visible. The
 * internal SM-â€¦ number is an internal database reference and must not appear in
 * any screen, receipt, notification or client-facing payload (Issue #94) â€” it
 * previously leaked as the primary value before sync and as a labelled
 * "Order ref" afterwards, which showed customers an identifier for an order the
 * restaurant had not accepted.
 *
 * Returns null while the branch has not issued a number yet; callers render the
 * confirmation state instead of a number in that case. `orderNumber` remains the
 * canonical internal id for support/admin use â€” it is simply never displayed.
 */
export function orderDisplayNumber(
  o: { lazywaitOrderNumber?: string | null },
): string | null {
  const pos = (o.lazywaitOrderNumber ?? '').trim();
  return pos.length > 0 ? pos : null;
}

// --- Settings (single app_settings row feeds brand + loyalty) --------------
export function mapBrandSettings(s: DbAppSettings): BrandSettings {
  return {
    primaryColor: s.primary_color,
    secondaryColor: s.secondary_color,
    vatPercentage: Number(s.vat_percentage),
    currency: s.currency,
    brandNameEn: s.brand_name_en,
    brandNameAr: s.brand_name_ar,
  };
}

export function mapLoyaltySettings(s: DbAppSettings): LoyaltySettings {
  return {
    isEnabled: s.loyalty_enabled,
    pointsPerRiyal: Number(s.points_per_riyal),
    minPointsToRedeem: s.min_points_to_redeem,
    discountPerPoint: Number(s.discount_per_point),
    // Defaults TRUE, matching the column default. A project that has not been
    // migrated yet therefore shows the pickup-only rule rather than offering a
    // redemption the server would refuse.
    pickupOnly: s.loyalty_pickup_only ?? true,
    // Defaults OFF, unlike pickupOnly. Expiry destroys customer value, so an
    // unmigrated project or a failed read must show NO expiry date rather than
    // invent one — the safe direction here is silence.
    expiryEnabled: s.loyalty_expiry_enabled ?? false,
    expiryNextRunOn: s.loyalty_expiry_next_run_on ?? null,
  };
}

/**
 * The redemption settings as checkout re-reads them, or `null` when the row
 * cannot be trusted. `null` means "use what the app already has": the caller
 * falls back to the launch-time `LoyaltySettings`, so a bad read is never
 * looser than no read at all.
 *
 * A missing or non-numeric minimum or point value makes the WHOLE row `null`
 * rather than defaulting one field. `Number(null)` is 0, and a minimum of 0
 * would promise a discount on orders the server gives none on.
 */
export function mapLoyaltyRedemption(row: {
  loyalty_enabled?: boolean | null;
  loyalty_pickup_only?: boolean | null;
  min_points_to_redeem?: number | string | null;
  discount_per_point?: number | string | null;
}): LoyaltyRedemptionSettings | null {
  const count = (v: number | string | null | undefined): number | null => {
    if (v === null || v === undefined || v === '') return null;
    const n = Number(v);
    return Number.isFinite(n) && n >= 0 ? n : null;
  };
  const minPointsToRedeem = count(row.min_points_to_redeem);
  const discountPerPoint = count(row.discount_per_point);
  if (minPointsToRedeem === null || discountPerPoint === null) return null;
  return {
    // The column defaults, as `mapLoyaltySettings` and the server read them.
    isEnabled: row.loyalty_enabled ?? false,
    pickupOnly: row.loyalty_pickup_only ?? true,
    minPointsToRedeem,
    discountPerPoint,
  };
}

export function mapSupportSettings(s: DbAppSettings): SupportSettings {
  return {
    phone: s.support_phone ?? null,
    whatsapp: s.support_whatsapp ?? null,
    email: s.support_email ?? null,
    hoursEn: s.support_hours_en ?? null,
    hoursAr: s.support_hours_ar ?? null,
    descEn: s.support_desc_en ?? null,
    descAr: s.support_desc_ar ?? null,
    phoneEnabled: s.support_phone_enabled ?? false,
    whatsappEnabled: s.support_whatsapp_enabled ?? false,
    emailEnabled: s.support_email_enabled ?? false,
  };
}

/** Admin-configurable payment availability (non-secret). Falls back to cash-on /
 *  online-off so a project without the migration still checks out safely. */
export function mapPaymentMethodSettings(
  s: Pick<
    DbAppSettings,
    'online_payment_enabled' | 'cash_payment_enabled' | 'default_payment_method' | 'payment_outage_mode_enabled'
  >,
): PaymentMethodSettings {
  return {
    onlineEnabled: Boolean(s.online_payment_enabled),
    cashEnabled: s.cash_payment_enabled ?? true,
    defaultMethod: (s.default_payment_method ?? null) as 'online' | 'cash' | null,
    outageMode: Boolean(s.payment_outage_mode_enabled),
  };
}
