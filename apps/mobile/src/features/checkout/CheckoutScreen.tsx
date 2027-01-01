/**
 * Checkout. All money math is a PREVIEW — place_order recomputes subtotal,
 * modifiers, delivery fee, coupon, VAT and loyalty server-side and is the only
 * order-creation path. Rules enforced here mirror the server so the user gets
 * fast feedback:
 *   - Order type is NOT preselected; the customer picks delivery or pickup.
 *   - The branch must be open (is_active) to place an order.
 *   - Delivery requires meeting the branch minimum, after any discount.
 * The idempotency key from the cart store makes a retried submit safe.
 *
 * This file owns STATE AND DECISIONS ONLY. Every piece of layout lives in
 * `./view/*`, which are pure presentational components that receive resolved
 * values and handlers. That split is not cosmetic: the payment states are
 * driven by internal state rather than context, so extracting
 * `PaymentStatusDialog` is what makes "declined", "expired" and "still pending"
 * reviewable without running a real charge (see src/dev/fixtureData.ts).
 */
import * as Location from 'expo-location';
import { router } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Header } from '../../components/Header';
import { formatAmount, formatCount } from '../../design-system/generated/money';
import { color, space } from '../../design-system/generated/tokens';
import { Field } from '../../design-system/ui/Field';
import {
  checkCustomerName, nameCopy, nameMessage, needsCustomerName, saveCustomerName, type NameProblem,
} from '../profile/customerName';
import { saveCustomerNameOnly } from '../profile/profileService';
import { checkDescription } from '../order/locationDescription';
import {
  ORDER_NOTE_MAX_LENGTH,
  checkOrderNote,
  normalizeOrderNote,
  orderNoteMessage,
  orderNoteRemainingMessage,
} from '../order/orderNote';
import {
  appliedCouponSurvives, decideCompChange, decideLoyaltyChannelChange, decideLoyaltyRedemptionChange,
  decideQuantityChange, effectiveLoyaltyRedemption, resolveBlockReason, type BlockReason,
} from './checkoutGuards';
import { mismatchWarning, type DeviceFix } from './deliveryLocationWarning';
import { canSubmitOrder, computePreviewTotals, lineTotal, type PreviewInput } from './previewTotals';
import { cartFingerprint, checkoutSessionKey, sessionTotalMatchesShown } from './checkoutSessionKey';
import { suggestedLines } from '../cart/cartOrderBody';
import { useI18n } from '../../i18n/I18nProvider';
import { failureMessage } from '../../lib/errors/reportFailure';
import { catalog as catalogApi, checkout, compMembership, coupons, loyaltyPreview, orders, payments, recordOrderSuggestions } from '../../services/api';
import { preselectAddress } from '../../store/addressBook';
import { legalTitle } from '../../lib/legal';
import {
  availableMethods, checkoutBlocked, clearIfUnavailable, initialPreselection,
  type PaymentMethod,
} from '../../lib/payment';
import { captureMessage } from '../../lib/observability';
import { pointInPolygon } from '../../lib/geo';
import { useAddressBook, useAuth, useCart, useCatalog, useOrderContext } from '../../store';
import { availabilityLookup, validateCartForBranch } from '../order/cartValidation';
import type { Branch, CartItem, LoyaltyRedemptionSettings, OrderType, SavedAddress } from '../../types/models';
import { cartLineLabel } from '../../utils/format';
import { closedOptions, decideLocationChange } from './locationChange';
import {
  cartChangedSince, checkoutChangedSince, describeVerifyResult, recoverPendingSession, refusalDropsSession,
} from './pendingSession';
import { pendingSessionStoreFor } from './pendingSessionStore';
import { nextCheckDelayMs } from './paymentTracking';
import { withPaymentTimeout } from './paymentCallTimeout';
import { readCheckoutPageReady, startCheckoutHandoff, type CheckoutHandoffResult } from './checkoutHandoff';
import { createCheckoutTimeline, worthReporting, type CheckoutOutcome, type CheckoutTimeline } from './checkoutTimeline';
import { loadLastPaymentMethod, saveLastPaymentMethod } from './lastPaymentMethodStore';
import { CheckoutFooter } from './view/CheckoutFooter';
import { CheckoutLines } from './view/CheckoutLines';
import { CouponRow } from './view/CouponRow';
import { FirstOrderGiftCard } from './view/FirstOrderGiftCard';
import { DeliveryLocationSection } from './view/DeliveryLocationSection';
import { ConfirmDialog } from './view/Dialog';
import { LoyaltyChannelNote } from './view/LoyaltyChannelNote';
import { LoyaltyToggle } from './view/LoyaltyToggle';
import { OrderTypeRow } from './view/OrderTypeRow';
import { PaymentMethodPicker } from './view/PaymentMethodPicker';
import { PaymentStatusDialog, type PayReason, type PayState } from './view/PaymentStatusDialog';
import { CONTENT_MAX_WIDTH } from './view/layout';
import { Section } from './view/Section';
import { TotalsCard } from './view/TotalsCard';
import { giftForOrder, giftRefused, shouldStopForGift } from './firstOrderGift';
import { useFirstOrderOffer } from './useFirstOrderOffer';
import { makeStyles } from '../../theme/makeStyles';

const LEGAL_DOCS = [
  'cancellation_refund_policy',
  'delivery_pickup_policy',
  'payment_policy',
] as const;

/**
 * The one blocking problem, resolved to copy. `amount` is separate from the
 * prose because a money figure has to render through `<Price>` rather than be
 * interpolated into a string — see the below-minimum case.
 */
interface BlockMessage {
  title: string;
  action: string | null;
  amount?: number;
  amountLabel?: string;
}

export function CheckoutScreen() {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  const { t, pick, lang } = useI18n();
  const { profile, refreshProfile, userId } = useAuth();
  // The saved card-checkout pointer belongs to this account alone (audit H07):
  // another account on the same phone never reads or resumes it.
  const pending = useMemo(() => pendingSessionStoreFor(userId), [userId]);
  // `brand.vatPercentage` IS read now. The VAT row is still a label-only note
  // with no amount — prices are VAT-inclusive, so there is nothing to add — but
  // the copy used to hardcode "15%" while the rate is admin-configurable, so a
  // branch on any other rate showed customers a FALSE tax rate. This
  // interpolates the configured rate into the label and changes nothing about
  // the calculation, the inclusivity or the totals.
  const {
    selectedBranch, loyalty, payment, deliveryZones, branchIsOpen, brand, refreshAvailability, refreshPayment,
    branches, isAvailable, isModifierAvailable, isVariantAvailable,
  } = useCatalog();
  const cart = useCart();

  // Order type + branch are PRESELECTED from the order context (chosen in the
  // blocking selection flow) — never re-picked inline. "Change" re-opens that
  // flow after a confirmation (see the modal below).
  const orderCtx = useOrderContext();
  const orderType: OrderType | null = orderCtx.context?.orderType ?? null;
  const [showTypeChange, setShowTypeChange] = useState(false);
  // CASH IS NEVER PRESELECTED (owner decision, 2026-09-14). Paying in cash means
  // having the money at the door or at the counter, and that is a decision the
  // customer should make on purpose rather than discover after the fact. The
  // Place Order button stays dead, with its own message, until they choose.
  // Amended 2026-11-19: a returning customer's OWN last choice is preselected
  // when it was online. Amended 2026-12-28: so is an admin default of online,
  // for a customer with nothing remembered (`initialPreselection`, lib/payment.ts).
  const [paymentMethod, setPaymentMethod] = useState<PaymentMethod | null>(null);
  const [rememberedMethod, setRememberedMethod] = useState<PaymentMethod | null>(null);
  // Which account's memory has been read. Until it is this one, "nothing
  // remembered" is not yet known, so the admin default must wait.
  const [rememberedFor, setRememberedFor] = useState<string | null>(null);
  const rememberAppliedRef = useRef(false);
  // The SHARED address book, not a private copy. This screen stays mounted while
  // the customer edits addresses in Profile, so a local fetched-once list would
  // keep offering an address that has since been edited or deleted.
  const addressBook = useAddressBook();
  const addressList = addressBook.addresses;
  const [addressId, setAddressId] = useState<string | null>(null);
  // The CONFIRMED delivery point, seeded from the order context — the location
  // the customer already resolved on the blocking order-type gate. Checkout
  // confirms that decision rather than asking for it a second time, and the
  // only way it changes here is selecting a different SAVED location.
  //
  // Seeding from the context (not only from a saved-address lookup) is
  // deliberate: the context carries the exact point the branch was resolved
  // against, so what the customer sees is what the order will use even if the
  // address book is still loading or has since been edited.
  const [pickedLat, setPickedLat] = useState<number | null>(
    orderCtx.context?.orderType === 'delivery' ? orderCtx.context.deliveryLat : null,
  );
  const [pickedLng, setPickedLng] = useState<number | null>(
    orderCtx.context?.orderType === 'delivery' ? orderCtx.context.deliveryLng : null,
  );
  // The change-location picker. `pendingAddressId` is held apart from
  // `addressId` so cancelling cannot leave the order pointed at a location the
  // customer only browsed past.
  const [changingLocation, setChangingLocation] = useState(false);
  const [pendingAddressId, setPendingAddressId] = useState<string | null>(null);
  // Checking which branch serves the picked location. Place Order waits for it.
  const [checkingLocation, setCheckingLocation] = useState(false);
  const [locationError, setLocationError] = useState<string | null>(null);
  // The new branch cannot make some lines: nothing changes until the customer
  // agrees to remove them.
  const [locationConflict, setLocationConflict] = useState<
    { address: SavedAddress; branch: Branch; items: CartItem[]; names: string } | null
  >(null);
  // The branch a location change moved the order to, so the customer is told.
  const [movedToBranchId, setMovedToBranchId] = useState<string | null>(null);
  // Best-effort device position, for the distance WARNING only. Never blocks,
  // never prompts — see the effect below.
  const [deviceFix, setDeviceFix] = useState<DeviceFix | null>(null);
  const [couponCode, setCouponCode] = useState('');
  /**
   * The applied coupon, TAGGED WITH THE SUBTOTAL IT WAS VALIDATED AGAINST.
   *
   * `validate_coupon` is a function of (code, subtotal) — minimum-spend and
   * percentage discounts both move with the basket — and `place_order`
   * re-runs it against the recomputed subtotal, raising `Coupon rejected: %`
   * on a mismatch (20260710120100_place_order_delivery_zone.sql:207-209, and
   * the same check in begin_checkout_session). A stale result is therefore not
   * a cosmetic wrong number on the totals card: it is an order that FAILS at
   * submit, after the customer has committed.
   *
   * Tagging is what makes the invalidation reliable. It used to be cleared by
   * hand in the two mutation handlers on this screen, which covered the
   * stepper and the remove dialog and nothing else — a line edited on the
   * product screen came back to a Checkout that had stayed mounted, holding a
   * discount computed for a basket that no longer existed.
   */
  const [couponResult, setCouponResult] = useState<
    { ok: boolean; message: string; discount: number; subtotal: number } | null
  >(null);
  const [checkingCoupon, setCheckingCoupon] = useState(false);
  const [redeemPoints, setRedeemPoints] = useState(false);
  const [notes, setNotes] = useState('');
  // Asked once: only while the account has no name. The order carries the name
  // the server reads from the profile, so it is saved there before the order is
  // sent, and the field is gone from every later checkout.
  const askName = needsCustomerName(profile);
  const [nameDraft, setNameDraft] = useState('');
  const [nameProblem, setNameProblem] = useState<NameProblem | null>(null);
  const [placing, setPlacing] = useState(false);
  const [error, setError] = useState<string | null>(null);
  // Set while a quantity change is settling; blocks submission so the server is
  // never handed a cart the customer has not seen priced, and drives the
  // stepper's `busy` state. Cleared by an effect once the cart re-renders (below)
  // — NOT synchronously in the handler, which was a no-op that never survived a
  // render.
  const [recalcLine, setRecalcLine] = useState<string | null>(null);
  // Synchronous twin of recalcLine. A second tap dispatched in the SAME frame,
  // before React commits the first, reads this ref (mutated inline) rather than
  // the not-yet-updated state, so a fast double-tap cannot enqueue two mutations
  // against one line. Reset together with recalcLine when the cart settles.
  const recalcRef = useRef<string | null>(null);
  // Line the customer is about to remove by decrementing past 1.
  const [confirmRemove, setConfirmRemove] = useState<{ cartItemId: string; name: string } | null>(null);
  // Online-payment flow overlay. null = not paying.
  // sessionId is the checkout-session flow: the order does not exist until
  // payment is verified server-side.
  const [payFlow, setPayFlow] = useState<{ state: PayState; sessionId?: string; message?: string; reason?: PayReason } | null>(null);
  const [payBusy, setPayBusy] = useState(false);
  // Only ONE payment run may be in flight at a time. Without this, a fast
  // double-tap on Continue, or a slow-network mount-recovery racing a manual
  // Place Order, could push two payment WebViews and fire two verifies for the
  // same session.
  const payRunningRef = useRef(false);
  // The total on screen at this moment, for the screen-entry resume, which runs
  // in an effect that captured the first render (F-DELTA-08-001).
  const shownTotalRef = useRef<number | null>(null);
  // Step timings for the current card checkout (checkoutTimeline.ts).
  const timelineRef = useRef<CheckoutTimeline | null>(null);
  // Disables Place Order while an interrupted payment is still being resolved on
  // mount, so the user can't start a second run before recovery decides.
  const [recovering, setRecovering] = useState(true);

  const branchOpen = branchIsOpen(selectedBranch);

  // Payment availability (admin-controlled; place_order re-validates server-side).
  // Online is never offered in the web build: the payment WebView cannot run
  // in a browser (lib/payment.ts).
  const payMethods = availableMethods(payment, Platform.OS);
  const paymentBlocked = checkoutBlocked(payment, Platform.OS);

  // Keep the chosen method valid as availability changes (e.g. admin turns cash
  // off mid-session). `clearIfUnavailable` can only ever take the choice AWAY —
  // it returns the customer's own pick or null and cannot invent a method, so
  // an availability change can never slide them onto a way of paying they did
  // not agree to. Losing the selection returns the footer to
  // "Choose a payment method", which is the truthful thing to say.
  useEffect(() => {
    setPaymentMethod((prev) => clearIfUnavailable(payment, prev, Platform.OS));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [payment.onlineEnabled, payment.cashEnabled]);

  // The switches as they are now, not as they were when the app started. A
  // failed read keeps the ones already held.
  useEffect(() => { void refreshPayment(); }, [refreshPayment]);

  // The customer's own last choice, for this account on this device.
  useEffect(() => {
    if (!userId) return;
    let live = true;
    void loadLastPaymentMethod(userId).then((m) => {
      if (!live) return;
      setRememberedMethod(m);
      setRememberedFor(userId);
    });
    return () => { live = false; };
  }, [userId]);

  // Apply it ONCE, and never over a choice the customer has already made on
  // this screen. Only ONLINE, offered now, is ever applied
  // (initialPreselection); cash is never preselected.
  useEffect(() => {
    if (rememberAppliedRef.current || !userId || rememberedFor !== userId) return;
    const preselect = initialPreselection(payment, rememberedMethod, Platform.OS);
    if (!preselect) return;
    rememberAppliedRef.current = true;
    setPaymentMethod((prev) => prev ?? preselect);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, rememberedFor, rememberedMethod, payment.onlineEnabled, payment.cashEnabled, payment.defaultMethod]);

  // Preselect ONCE, as soon as the shared book has settled. The rule is
  // unchanged — the address carried in the order context wins, then the
  // customer's default, then the first saved row — but it now lives in
  // `preselectAddress` so the order-type gate cannot drift from it.
  //
  // The guard is a ref rather than a dependency list: the book updates whenever
  // an address is edited anywhere in the app, and re-running this would yank the
  // customer's chosen pin back to their default mid-checkout.
  const preselected = useRef(false);
  useEffect(() => {
    if (preselected.current) return;
    if (addressBook.status === 'idle' || addressBook.status === 'loading') return;
    preselected.current = true;
    const ctxId = orderCtx.context?.orderType === 'delivery' ? orderCtx.context.addressId : null;
    const def = preselectAddress(addressList, ctxId);
    if (def) {
      setAddressId(def.id);
      // Only fill a pin the order context did not already supply. The context
      // point is what the branch was resolved against, so it wins; overwriting
      // it from a fallback address would silently move the delivery.
      setPickedLat((prev) => (prev == null ? def.lat : prev));
      setPickedLng((prev) => (prev == null ? def.lng : prev));
    }
    // The order context is read for the initial preselection only.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [addressBook.status, addressList]);

  /**
   * Read the device position ONCE, for the distance warning and nothing else.
   *
   * It never prompts: `getForegroundPermissionsAsync` only reports a grant the
   * customer has already given elsewhere (the order-type gate asks, in the
   * context where the answer is actually useful). Asking for location for the
   * first time on the payment screen would be both surprising and easy to
   * refuse, and a refusal here must cost nothing — the whole feature is one
   * advisory line. Every failure is swallowed: no fix simply means no warning.
   */
  useEffect(() => {
    if (orderType !== 'delivery') return;
    let active = true;
    void (async () => {
      try {
        const { granted } = await Location.getForegroundPermissionsAsync();
        if (!granted || !active) return;
        const known = await Location.getLastKnownPositionAsync({ maxAge: 5 * 60_000 });
        if (known && active) {
          setDeviceFix({ lat: known.coords.latitude, lng: known.coords.longitude, accuracyM: known.coords.accuracy });
        }
        const fresh = await Location.getCurrentPositionAsync({ accuracy: Location.Accuracy.Balanced });
        if (fresh && active) {
          setDeviceFix({ lat: fresh.coords.latitude, lng: fresh.coords.longitude, accuracyM: fresh.coords.accuracy });
        }
      } catch { /* no permission, no hardware, no fix — all mean "no warning" */ }
    })();
    return () => { active = false; };
  }, [orderType]);

  // The selected address disappearing (deleted from Profile while Checkout was
  // mounted) must not leave a dangling id that place_order would reject. The
  // pin the customer can see stays where it is; only the saved-address link is
  // dropped, so the order proceeds as a map-picked location.
  useEffect(() => {
    if (addressId && !addressList.some((a) => a.id === addressId)) setAddressId(null);
  }, [addressId, addressList]);

  // On entry, resolve any payment interrupted by an app kill / cold start BEFORE
  // the customer can act. A captured charge routes to its receipt; an unresolved
  // one resumes THAT session — never a new charge. Runs once; recovery is
  // idempotent (verify is read-only, resume reopens the same charge).
  useEffect(() => {
    let active = true;
    void (async () => {
      try {
        const rec = await recoverPendingSession({
          read: pending.load,
          verify: (id) => payments.verifySession(id),
          clear: pending.clear,
          currentCartKey: cart.idempotencyKey,
          abandon: (id) => payments.abandonSession(id),
        });
        if (!active) return;
        if (rec.kind === 'receipt') { cart.clear(); router.replace(`/receipt/${rec.orderId}`); }
        // Paid, or being paid: say so and keep checking. The payment page is
        // never opened over a payment that may already have taken the money.
        else if (rec.kind === 'processing') showProcessing(rec.sessionId);
        else if (rec.kind === 'resume') {
          // Reopened by itself only when its total is the one on screen, the
          // rule Place Order applies (F-DELTA-08-001): a checkout begun with
          // other details (pickup, then delivery) would charge its own, older
          // total. Otherwise, or when the total cannot be read, nothing opens
          // and Place Order resolves it, with a message.
          const resumedTotal = await checkout.sessionTotal(rec.sessionId);
          if (!active) return;
          if (sessionTotalMatchesShown(resumedTotal, shownTotalRef.current)) void runOnlinePayment(rec.sessionId);
        }
      } finally {
        // Re-enable Place Order once recovery has decided (a resumed charge takes
        // over the pay flow; anything else leaves a normal, placeable checkout).
        if (active) setRecovering(false);
      }
    })();
    return () => { active = false; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /**
   * The change-location flow. Three separate handlers rather than one, because
   * selecting a row and COMMITTING it are different acts: a customer scrolling
   * the list has not changed their delivery address until they confirm, and
   * cancelling must leave the order exactly as it was.
   *
   * Note what is missing: there is no "edit this location" here, and no way to
   * create one. Both belong to location settings, which owns the landmark —
   * having Checkout write it too is what let one address carry two different
   * descriptions depending on which screen last saved it.
   */
  const closeLocationChange = () => {
    setPendingAddressId(null); setChangingLocation(false); setLocationError(null); setLocationConflict(null);
  };
  const startLocationChange = () => { setPendingAddressId(addressId); setLocationError(null); setChangingLocation(true); };
  const cancelLocationChange = () => { if (!checkingLocation) closeLocationChange(); };
  /** Point the order at `next` and at the branch that serves it. The fee, the
   *  minimum and the branch name all read `selectedBranch`, so they follow. */
  const applyLocation = (next: SavedAddress, branch: Branch) => {
    setAddressId(next.id);
    setPickedLat(next.lat);
    setPickedLng(next.lng);
    setMovedToBranchId(branch.id === selectedBranch?.id ? null : branch.id);
    // The shared context too, so leaving checkout and coming back keeps it.
    orderCtx.setDelivery({ branch, addressId: next.id, lat: next.lat, lng: next.lng, description: next.description });
    setError(null);
    closeLocationChange();
  };
  const confirmLocationChange = async () => {
    const next = addressList.find((a) => a.id === pendingAddressId);
    if (!next || checkingLocation || placing) return;
    setLocationError(null);
    setCheckingLocation(true);
    try {
      // The newest stock when it can be read, and what the app holds otherwise;
      // Place Order and the server check again either way.
      const fresh = await refreshAvailability();
      const modifierOk = fresh ? availabilityLookup(fresh.modifiers) : isModifierAvailable;
      const change = decideLocationChange({
        point: { lat: next.lat, lng: next.lng },
        branches,
        zones: deliveryZones,
        currentBranchId: selectedBranch?.id ?? null,
        items: cart.items,
        isAvailable: fresh ? availabilityLookup(fresh.products) : isAvailable,
        isModifierAvailable: modifierOk,
        isVariantAvailable: fresh ? availabilityLookup(fresh.variants) : isVariantAvailable,
      });
      if (change.kind === 'unserved') { setLocationError(t('otDeliveryUnavailable')); return; }
      if (change.unavailable.length > 0) {
        const names = change.unavailable.map((it) => {
          const options = closedOptions(it, change.branch.id, modifierOk).map((m) => pick(m.nameEn, m.nameAr));
          return `• ${cartLineLabel(it, pick)}${options.length > 0 ? ` (${pick('not available:', 'غير متوفر:')} ${options.join(pick(', ', '، '))})` : ''}`;
        }).join('\n');
        setLocationConflict({ address: next, branch: change.branch, items: change.unavailable, names });
        return;
      }
      applyLocation(next, change.branch);
    } finally {
      setCheckingLocation(false);
    }
  };
  const removeUnavailableAndChange = () => {
    if (!locationConflict) return;
    locationConflict.items.forEach((it) => cart.removeLine(it.cartItemId));
    applyLocation(locationConflict.address, locationConflict.branch);
  };
  const selectPendingAddress = (a: SavedAddress) => {
    if (checkingLocation) return;
    setLocationError(null);
    setPendingAddressId(a.id);
  };
  const goToLocationSettings = () => { closeLocationChange(); router.push('/profile/addresses'); };

  const applyCoupon = async () => {
    const code = couponCode.trim();
    if (!code) return;
    setCheckingCoupon(true);
    setCouponResult(null);
    try {
      // Captured before the await so the tag is the basket actually sent, not
      // whatever it has become by the time the response lands.
      const validatedAgainst = cart.subtotal;
      const res = await coupons.validate(code, validatedAgainst);
      setCouponResult({
        ok: res.valid, message: res.message,
        discount: Number(res.discount_amount) || 0, subtotal: validatedAgainst,
      });
    } catch (e) {
      // Transport only: a coupon that is expired/invalid comes back on the
      // SUCCESS path as res.message, so nothing meaningful is lost here.
      setCouponResult({ ok: false, message: failureMessage(e, t, { subsystem: 'checkout', op: 'validate_coupon' }), discount: 0, subtotal: cart.subtotal });
    } finally {
      setCheckingCoupon(false);
    }
  };

  /**
   * Drop an applied coupon as soon as the basket it was priced against changes.
   *
   * Watching the SUBTOTAL rather than each mutation site is the point: the cart
   * can move from the stepper, the remove dialog, the product editor reached by
   * tapping a line, or the Cart screen behind this one — and this screen stays
   * mounted through all of it. Every previous fix added another `setCouponResult(null)`
   * to whichever handler had been noticed; the ones nobody thought of shipped a
   * discount the server would later reject outright.
   *
   * An unapplied rejection message is left alone: it is about the code, not the
   * basket, and clearing it would erase the explanation the customer is reading.
   */
  useEffect(() => {
    setCouponResult((prev) => (appliedCouponSurvives(prev, cart.subtotal) ? prev : null));
  }, [cart.subtotal]);

  // ---- Preview math (display only) ----
  // One tested function (previewTotals) owns every dependent number, so editing
  // a quantity below moves the line total, subtotal, discounts, minimum-order
  // eligibility and the final total together. place_order remains authoritative.
  // Comped membership. Read once when the screen mounts, because it changes
  // only when an administrator changes it - not while somebody is checking out.
  // It never gates submission: a stale `false` simply shows the ordinary price
  // and the server still charges nothing, which is the safe direction to fail.
  const [comped, setComped] = useState(false);
  // The redemption settings as re-read during this checkout
  // (`catalog.readLoyaltyRedemption`); null until one read has succeeded. See
  // `loyaltySettings` below.
  const [loyaltyOverride, setLoyaltyOverride] = useState<LoyaltyRedemptionSettings | null>(null);
  // What this order will EARN, as the server computes it. `null` renders
  // nothing — see the effect below for why it is fetched rather than derived.
  const [pointsEarned, setPointsEarned] = useState<number | null>(null);
  useEffect(() => {
    let alive = true;
    compMembership.isComped().then((v) => { if (alive) setComped(v); });
    return () => { alive = false; };
  }, [profile?.id]);

  // FRESH REDEMPTION SETTINGS AND BALANCE. `CatalogProvider` maps the settings
  // row once at launch and never re-reads it, and the balance is the cached
  // profile, so without this an administrator changing `min_points_to_redeem`
  // or `discount_per_point` (or a balance spent elsewhere) would leave the
  // summary showing a points discount the server does not give.
  //
  // Read when checkout opens and when the points switch is turned on, so the
  // summary the customer sees before Place order is computed from fresh values,
  // and again at submission (placeOrder). A failed read changes nothing: the
  // override stays as it was and the launch-time values stay in use, exactly as
  // before this read existed. `loyaltyReadSeq` drops a late answer so an older
  // read cannot overwrite a newer one.
  const loyaltyReadSeq = useRef(0);
  const readFreshLoyalty = useCallback(async (): Promise<LoyaltyRedemptionSettings | null> => {
    const seq = ++loyaltyReadSeq.current;
    const fresh = await catalogApi.readLoyaltyRedemption();
    if (fresh && seq === loyaltyReadSeq.current) setLoyaltyOverride(fresh);
    return fresh;
  }, []);
  const refreshLoyalty = useCallback(() => {
    void readFreshLoyalty();
    // The existing profile refresh: it keeps the cached profile on failure.
    void (async () => { try { await refreshProfile(); } catch { /* keep the cached balance */ } })();
  }, [readFreshLoyalty, refreshProfile]);
  useEffect(() => {
    refreshLoyalty();
    return () => { loyaltyReadSeq.current += 1; };
    // Not `refreshLoyalty`'s identity: once per checkout and per signed-in customer.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [profile?.id]);

  // The fresh copy when one has been read, the launch-time snapshot otherwise.
  const loyaltySettings = effectiveLoyaltyRedemption(loyalty, loyaltyOverride);
  const availablePoints = profile?.loyaltyPoints ?? 0;
  const loyaltyEnabled = loyaltySettings.isEnabled && availablePoints >= loyaltySettings.minPointsToRedeem;
  // Loyalty is a PICKUP incentive. `place_order` and `compute_order_snapshot`
  // both refuse to redeem on a delivery order while
  // `app_settings.loyalty_pickup_only` is on (20260907120000), so the toggle is
  // replaced by an explanation rather than left to offer a discount the server
  // will not grant. `pickupOnly` defaults TRUE in `mapLoyaltySettings`, so an
  // unloaded settings row withholds the offer rather than making a false one.
  //
  // `loyaltySettings` carries the fresher answer read during this checkout,
  // when there is one. CatalogProvider maps the settings row once at launch and
  // its foreground refresh does not re-read it, so without this an
  // administrator toggling the rule mid-checkout would leave the screen
  // offering a redemption the server refuses. Local state, exactly like
  // `comped` above, for the same reason: the catalog value is a launch-time
  // snapshot and this screen is the only place that needs the fresher one.
  const loyaltyPickupOnly = loyaltySettings.pickupOnly;
  const loyaltyChannelOk = !loyaltyPickupOnly || orderType === 'pickup';
  // THE FIRST-ORDER GIFT. A promo code the app sends by itself for a customer
  // who has never ordered (first_order_offer, 20261227120000). It goes in the
  // order's one code slot, so a promo code the customer applied replaces it.
  const { offer: giftOffer, refresh: refreshGift } = useFirstOrderOffer(profile?.id ?? null);
  const promoApplied = couponResult?.ok === true;
  const gift = giftForOrder(giftOffer, cart.subtotal, { promoApplied, comped });
  const couponDiscount = promoApplied ? couponResult.discount : gift.discount;
  const orderCode = promoApplied ? couponCode.trim() : gift.code;
  // Points cannot be spent together with another discount: the gift or a promo
  // code (owner decision 2026-12-31). The server refuses it (20261231160000).
  const pointsBlockedByDiscount = couponDiscount > 0;
  // Read at BOTH use sites below, so switching from pickup to delivery, or
  // applying a code, with the toggle already on cannot leave a stale redemption
  // in the preview or, worse, in what is submitted. `loyaltyEnabled` too, so
  // that loyalty switched off, or a minimum raised above the balance,
  // mid-checkout cannot leave points in either.
  const redeemingPoints = redeemPoints && loyaltyEnabled && loyaltyChannelOk && !pointsBlockedByDiscount
    ? availablePoints : 0;

  // The input is kept, not only the result, so submission can recompute the
  // same summary with the settings it re-reads (decideLoyaltyRedemptionChange).
  const previewInput = useMemo<PreviewInput>(() => ({
    items: cart.items,
    orderType,
    deliveryFee: selectedBranch?.deliveryFee ?? 0,
    minDeliveryOrder: selectedBranch?.minDeliveryOrder ?? 0,
    couponDiscount,
    couponPercent: gift.code && giftOffer?.type === 'percentage' ? giftOffer.value : undefined,
    couponMaxDiscount: gift.code ? giftOffer?.maxDiscount : undefined,
    loyaltyPoints: redeemingPoints,
    // Both from `loyaltySettings`: the fresh copy when one has been read.
    discountPerPoint: loyaltySettings.discountPerPoint,
    // The server uses no points when fewer than this many fit the order, so the
    // preview needs it to show what will really be charged (PG-31). Unknown
    // withholds the discount, the same direction as `loyaltyEnabled` above.
    minPointsToRedeem: loyaltySettings.minPointsToRedeem,
    // The same answer the switch and the submission use, the fresher one
    // included, so the three cannot disagree about the channel.
    loyaltyPickupOnly,
    comped,
  }), [cart.items, orderType, selectedBranch, couponDiscount, redeemingPoints,
    loyaltySettings.discountPerPoint, loyaltySettings.minPointsToRedeem, loyaltyPickupOnly, comped]);
  const totals = useMemo(() => computePreviewTotals(previewInput), [previewInput]);
  shownTotalRef.current = totals.total;

  // WHAT THIS ORDER WILL EARN — fetched, never computed here.
  //
  // The earning rule already lives in two SQL functions that must agree
  // (`place_order` and `compute_order_snapshot`); a third copy in this file
  // would be a figure that drifts from the points actually granted, and it
  // would have to absorb every later loyalty change too. `preview_loyalty_points`
  // is a narrow SECURITY DEFINER wrapper returning only the loyalty figures, so
  // the number shown is produced by the code that grants it.
  //
  // Deliberately NOT part of `canSubmitOrder`: this is a nicety on top of state
  // the customer already has, and a slow or failed read must never stop a valid
  // order. `alive` drops a late response so a stale figure cannot overwrite a
  // newer one after a quick edit.
  //
  // The figure is cleared BEFORE the request goes out, not held while it flies.
  // Every dependency below changes the answer, so a value computed from the
  // previous inputs is not "the last good value" — it is a promise about an
  // order the customer is no longer placing, and holding it to avoid a flicker
  // would keep that promise on screen until the reply lands, or forever if it
  // never does. A number that briefly disappears is a smaller harm than one
  // that is quietly wrong, and this is the customer's own reward balance.
  useEffect(() => {
    if (!selectedBranch || !orderType || cart.items.length === 0) { setPointsEarned(null); return; }
    let alive = true;
    setPointsEarned(null);
    void loyaltyPreview.points({
      branchId: selectedBranch.id,
      orderType,
      items: cart.toOrderItems(),
      addressId: orderType === 'delivery' ? addressId : null,
      couponCode: orderCode,
      loyaltyPoints: redeemingPoints,
    }).then((r) => { if (alive) setPointsEarned(r ? r.earned : null); });
    return () => { alive = false; };
    // `comped` is in the list because a comped order earns nothing and the
    // figure must disappear when the re-check flips it.
  }, [selectedBranch, orderType, cart.items, addressId, orderCode, redeemingPoints, comped]);

  // The confirmed location, and the landmark that travels WITH it.
  //
  // The landmark is read off the saved address rather than a field on this
  // screen. Checkout no longer edits it — location settings owns it — so the
  // only question left here is whether the address the customer is about to
  // order to actually carries one. An address written by the order-type gate
  // always does; one created before the landmark became mandatory may not, and
  // that is what this still guards.
  const selectedAddress = useMemo(
    () => addressList.find((a) => a.id === addressId) ?? null,
    [addressList, addressId],
  );
  const requiresDescription = orderType === 'delivery';
  const descCheck = checkDescription(selectedAddress?.description);
  const noteCheck = checkOrderNote(notes);
  const nameCheck = checkCustomerName(nameDraft);
  const missingName = askName ? nameCheck.problem : null;

  // Advisory only — see deliveryLocationWarning. Never feeds a block.
  const gpsWarning = useMemo(
    () => (orderType === 'delivery' ? mismatchWarning(deviceFix, { lat: pickedLat, lng: pickedLng }, lang) : null),
    [orderType, deviceFix, pickedLat, pickedLng, lang],
  );

  // ---- Delivery serviceability pre-check (UX only; place_order is authoritative) ----
  const branchZone = deliveryZones.find((z) => z.branchId === selectedBranch?.id && z.isActive);
  const branchDeliveryOff = selectedBranch
    ? !(selectedBranch.deliveryEnabled ?? true) || (selectedBranch.deliveryTemporarilyClosed ?? false)
    : false;
  const hasPickedCoords = pickedLat != null && pickedLng != null;
  const insideZone = Boolean(
    hasPickedCoords && branchZone
    && pointInPolygon({ lat: pickedLat as number, lng: pickedLng as number }, branchZone.geojson),
  );
  const deliveryBlockReason: string | null =
    orderType !== 'delivery' ? null
    : branchDeliveryOff ? pick('Delivery is currently closed for this branch', 'التوصيل مغلق حالياً لهذا الفرع')
    : !hasPickedCoords ? pick('No delivery location is selected', 'لم يتم تحديد موقع التوصيل')
    : !branchZone ? pick('Delivery is not available for this location', 'التوصيل غير متاح لهذا الموقع')
    : !insideZone ? pick('Outside delivery area', 'خارج منطقة التوصيل')
    : null;

  /**
   * The one blocking problem, split into "what happened" and "what to do".
   * Section 5: the title is the loudest thing on the footer and the action sits
   * directly beneath it — previously this was a single grey sentence rendered
   * *below* the policy-consent paragraph, so the legal text out-shouted the
   * reason the button was dead.
   */
  const block = useMemo((): BlockMessage | null => {
    // Priority order (and, critically, empty-cart BEFORE below-minimum) lives in
    // the pure resolver; this only maps the winning reason to localized copy.
    const reason: BlockReason | null = resolveBlockReason({
      hasBranch: Boolean(selectedBranch),
      branchOpen,
      hasOrderType: Boolean(orderType),
      isEmpty: cart.items.length === 0,
      belowMinimum: totals.belowMinimum,
      paymentBlocked,
      paymentUnselected: !paymentMethod,
      deliveryBlocked: Boolean(deliveryBlockReason),
      needsDescription: requiresDescription && !descCheck.valid,
      needsName: missingName !== null,
    });
    switch (reason) {
      case 'no-branch':
        return { title: t('selectBranchCta'), action: null };
      case 'branch-closed':
        return { title: t('branchClosedError'), action: pick('Try another branch or come back later.', 'جرّب فرعاً آخر أو عد لاحقاً.') };
      case 'no-order-type':
        return { title: t('chooseOrderType'), action: null };
      case 'empty-cart':
        return { title: pick('Your cart is empty', 'سلتك فارغة'), action: pick('Add an item to continue.', 'أضف صنفاً للمتابعة.') };
      case 'below-minimum':
        // The shortfall is a MONEY FIGURE, so it renders through <Price> on its
        // own row rather than being interpolated into the sentence: a number
        // inside a template string cannot carry the SAMA riyal glyph, and the
        // previous `formatSAR(...)` here printed the letters "SAR" — the one
        // thing the design system forbids for a visible amount.
        return {
          title: totals.belowMinimumByDiscount
            ? pick('After the discount, your order is below the delivery minimum', 'طلبك بعد الخصم أقل من الحد الأدنى للتوصيل')
            : pick('Your order is below the delivery minimum', 'طلبك أقل من الحد الأدنى للتوصيل'),
          amount: totals.missingForMinimum,
          amountLabel: pick('Still needed', 'المتبقي'),
          action: pick('Add more items, or switch to pickup.', 'أضف أصنافاً أخرى، أو حوّل إلى الاستلام.'),
        };
      case 'no-payment':
        return { title: pick('No payment method is available', 'لا توجد طريقة دفع متاحة'), action: pick('Please try again shortly.', 'يرجى المحاولة بعد قليل.') };
      case 'no-payment-selected':
        // Deliberately NOT the message above. Nothing is wrong here — the
        // customer simply has not chosen yet, and the fix is one tap on a
        // control already visible at the top of this screen.
        return {
          title: pick('Choose a payment method', 'اختر طريقة الدفع'),
          action: pick('Select how you would like to pay.', 'حدّد الطريقة التي تريد الدفع بها.'),
        };
      case 'delivery-unserviceable':
        // The fix is no longer "move the pin" — Checkout does not move pins any
        // more. It is to pick a different saved location, or add one in
        // location settings.
        return { title: deliveryBlockReason as string, action: pick('Choose a different saved location.', 'اختر موقعاً محفوظاً آخر.') };
      case 'need-description':
        // Likewise: the landmark belongs to the saved location, so the fix is to
        // edit it where it lives, not to retype it here.
        return {
          title: pick('This location needs delivery guidance', 'هذا الموقع يحتاج إرشادات توصيل'),
          action: pick('Open location settings and add a nearby landmark.', 'افتح إعدادات المواقع وأضف أقرب معلم.'),
        };
      case 'need-name':
        return { title: nameMessage(missingName, lang) as string, action: nameCopy[lang].checkoutAction };
      default:
        return null;
    }
  }, [selectedBranch, branchOpen, orderType, totals.belowMinimum, totals.belowMinimumByDiscount, lang, t, paymentBlocked, paymentMethod, pick,
      deliveryBlockReason, totals.missingForMinimum, cart.items.length, requiresDescription, descCheck, missingName]);

  const canPlace = canSubmitOrder({
    totals,
    blocked: Boolean(block) || recovering || checkingLocation,
    placing,
    pendingRecalc: recalcLine !== null,
    descriptionValid: descCheck.valid,
    requiresDescription,
  });

  /**
   * Quantity edits. The cart store is the single writer; this only guards the
   * interaction. `recalcLine` blocks submission and both stepper controls for
   * the frame the change settles in, so a fast double-tap cannot race.
   *
   * Changing the cart rotates the cart's idempotency key (see CartProvider), so
   * an edited cart is correctly treated as a different order.
   */
  const changeQuantity = (cartItemId: string, direction: 1 | -1) => {
    // Re-read the LIVE line from cart state at action time (never a captured
    // quantity), then let the pure guard decide. The decision is gated on the
    // synchronous ref so a same-frame double-tap is ignored rather than racing a
    // second decrement to zero.
    const item = cart.items.find((it) => it.cartItemId === cartItemId);
    if (!item) return;
    const decision = decideQuantityChange({
      recalcActive: recalcRef.current !== null,
      quantity: item.quantity,
      direction,
    });
    if (decision.kind === 'ignore') return;
    if (decision.kind === 'confirm-remove') {
      // Never drop a line silently — the app confirms removals everywhere else
      // (see the cart-conflict sheet in the order-type gate) and does so here.
      setConfirmRemove({ cartItemId, name: cartLineLabel(item, pick) });
      return;
    }
    // Mark the line as settling BEFORE mutating: the ref blocks the next
    // same-frame tap immediately; the state drives the stepper `busy` and blocks
    // submission until the effect below clears it once the cart re-renders.
    recalcRef.current = cartItemId;
    setRecalcLine(cartItemId);
    if (direction === 1) cart.incrementLine(cartItemId);
    else cart.decrementLine(cartItemId);
    // The coupon is invalidated by the effect below, which watches the subtotal
    // rather than each mutation site.
  };

  // A quantity edit has settled once the cart — and therefore the preview totals
  // and this row — have re-rendered with the new value. Release the recalc guard
  // here so the stepper re-enables and submission unblocks. Doing it here rather
  // than synchronously in changeQuantity is the fix: previously recalcLine was
  // set and cleared in the same frame, so it never survived a render, the
  // stepper never showed `busy`, and submission was never actually blocked
  // mid-recalc.
  useEffect(() => {
    recalcRef.current = null;
    setRecalcLine(null);
  }, [cart.items]);

  const placeOrder = async () => {
    if (!canPlace || !selectedBranch || !orderType) return;
    // An online run started from the status dialog ('Try again') is still in
    // flight. Its initiate may not have opened its attempt yet, so
    // payment-verify can answer the saved session terminal and recovery would
    // clear it. A cash order placed now could then sit under a payable invoice
    // the run is about to open: two orders, one paid (review of 2026-11-12).
    if (payRunningRef.current) return;
    timelineRef.current = paymentMethod === 'online' ? createCheckoutTimeline() : null;
    setError(null);
    setPlacing(true);
    try {
      // Availability can change between browsing and paying — a cashier closes
      // an item mid-order. Without this, the only signal was place_order's raw
      // "A product in your cart is not available at the selected branch", at the
      // very end of the flow and without saying WHICH product. Check first, and
      // name them. Options and SIZES count too: a line naming a closed modifier
      // or a closed price tier is just as unorderable as one naming a closed
      // product, and place_order refuses all three. A failed refresh returns null; in that case say nothing and
      // let the server remain the authority, rather than blocking a valid order
      // on a flaky network.
      const fresh = await refreshAvailability();
      if (fresh) {
        const soldOut = validateCartForBranch(
          cart.items, selectedBranch.id,
          availabilityLookup(fresh.products), availabilityLookup(fresh.modifiers),
          availabilityLookup(fresh.variants),
        ).invalid;
        if (soldOut.length > 0) {
          const names = soldOut.map((it) => cartLineLabel(it, pick)).join('، ');
          setError(`${t('soldOutNow')}: ${names}. ${t('soldOutBody')}`);
          return;
        }
      }

      // Comped membership can be revoked by an administrator while this screen
      // sits open. The mount-time read never re-runs (the customer has not
      // changed), so the screen would keep showing 0.00 while `place_order`
      // re-reads the now-inactive membership and charges in full — the customer
      // charged MORE than they were shown, which is the one direction that is
      // never acceptable.
      //
      // Only the losing direction blocks. Gaining a comp mid-checkout charges
      // less than was displayed, so it just corrects the screen and continues.
      // An UNKNOWN answer (null) blocks nothing: same rule as the availability
      // refresh above — the server stays the authority rather than a flaky
      // network stopping a valid order.
      const compChange = decideCompChange({
        displayed: comped,
        fresh: await compMembership.readComped(),
      });
      if (compChange.action !== 'none') {
        setComped(compChange.comped);
        if (compChange.action === 'block') {
          setError(t('compEndedBody'));
          return;
        }
      }

      // The same question for the loyalty CHANNEL rule, and the same answer
      // shape. An administrator can turn `loyalty_pickup_only` on while this
      // screen sits open on a delivery order; the settings row is read once at
      // launch and never refreshed, so the screen would keep showing a
      // reduction `place_order` refuses -- the customer charged MORE than they
      // were shown. Raised in review on PR #334.
      //
      // Only blocks when points were actually being spent: for a customer who
      // was not redeeming, nothing was promised and nothing is taken away.
      // Placed BEFORE the online/cash branch below so it covers both paths.
      //
      // One read serves this guard and the next: `readFreshLoyalty` also puts
      // the fresh settings on screen, whatever either guard decides.
      const freshLoyalty = await readFreshLoyalty();
      const freshPickupOnly = freshLoyalty ? freshLoyalty.pickupOnly : null;
      const channelChange = decideLoyaltyChannelChange({
        redeeming: redeemingPoints > 0,
        displayedChannelOk: loyaltyChannelOk,
        // The rule is about the CHANNEL, so it has to be resolved against this
        // order's type before the guard sees it: pickup is always allowed.
        freshChannelOk:
          freshPickupOnly === null ? null : !freshPickupOnly || orderType === 'pickup',
      });
      if (channelChange.action === 'block') {
        setError(t('loyaltyChannelChanged'));
        return;
      }

      // The rest of the redemption: `min_points_to_redeem`, `discount_per_point`
      // and `loyalty_enabled` can change mid-checkout too, and the server applies
      // the new values to this order. The summary is recomputed with them; if
      // the points discount, the points used or the total would differ, the
      // screen now shows the new figures and this submission stops, in either
      // direction, so nothing is charged or spent that was not on screen. A
      // failed read (null) blocks nothing, as above.
      const redemptionChange = decideLoyaltyRedemptionChange({
        displayedInput: previewInput,
        displayed: totals,
        fresh: freshLoyalty,
      });
      if (redemptionChange.action === 'block') {
        setError(t('loyaltyRedemptionChanged'));
        return;
      }

      // The first-order gift, read again. The server applies whatever the gift is
      // worth NOW, and a gift not yet read is a discount the customer was
      // promised on the menu and would lose with this order. Either way the new
      // total goes on screen and this submission stops. A gift that has ENDED is
      // left to the server, which refuses the order (see the catch below), so a
      // retry of an order whose response was lost still gets that order back.
      const freshGift = await refreshGift();
      if (shouldStopForGift(gift.discount, freshGift, cart.subtotal, {
        promoApplied,
        comped: compChange.action === 'none' ? comped : compChange.comped,
      })) {
        setError(t('giftChanged'));
        return;
      }

      // The chosen payment method can be switched off while checkout sits open.
      // Say so and stop, rather than send an order the server refuses with a
      // general error. The fresh settings are on screen by now, so the method is
      // gone from the list and the choice is cleared. A failed read (null)
      // blocks nothing, as above.
      const freshPayment = await refreshPayment();
      if (freshPayment && !clearIfUnavailable(freshPayment, paymentMethod, Platform.OS)) {
        setError(t('paymentMethodChanged'));
        return;
      }

      // The card checkout's key covers EVERY input begin_checkout_session
      // receives, not only the items (audit F-X02-001): the cart key alone let a
      // changed order type, branch, address, coupon, points or notes reuse the
      // old session, so the customer paid the old total for the old order. The
      // address is the one sent below: the selected saved address, for delivery
      // only (an unusable one is refused there before anything is sent).
      const checkoutKey = checkoutSessionKey(cart.idempotencyKey, {
        branchId: selectedBranch.id,
        orderType,
        items: cart.toOrderItems(),
        addressId: orderType === 'delivery' ? addressId : null,
        couponCode: orderCode,
        notes: normalizeOrderNote(notes),
        loyaltyPoints: redeemingPoints,
      });

      // Resolve any interrupted online payment FIRST — before creating ANY new
      // order, cash included. Otherwise a customer with an unresolved online charge
      // could switch to cash and place a second order while that charge may still
      // be captured. Recovery is idempotent (verify is read-only; resume reopens
      // the SAME charge).
      const rec = await recoverPendingSession({
        read: pending.load,
        verify: (id) => payments.verifySession(id),
        clear: pending.clear,
        // A checkout begun for a different cart, or for different order
        // details, is dropped, if nobody has started paying it, instead of
        // reopening the old amount.
        currentCartKey: cart.idempotencyKey,
        currentCheckoutKey: checkoutKey,
        abandon: (id) => payments.abandonSession(id),
      });
      if (rec.kind === 'receipt') { cart.clear(); router.replace(`/receipt/${rec.orderId}`); return; }
      if (rec.kind === 'processing') { showProcessing(rec.sessionId); return; }
      if (rec.kind === 'resume') {
        // The checkout that must be resumed (a payment on it may be under way)
        // can be for other details than the ones on screen. Its page would
        // charge its own total, so it is opened only when that total is the
        // one shown; otherwise, or when it cannot be read, nothing is opened.
        const resumedTotal = await checkout.sessionTotal(rec.sessionId);
        if (resumedTotal === null) { setError(t('somethingWentWrong')); return; }
        if (!sessionTotalMatchesShown(resumedTotal, totals.total)) {
          // Say which it is (F-DELTA-10-003). Begun for OTHER details, recovery
          // already asked the server to drop it and was refused, so a payment
          // on it may be under way. Begun for THESE details, a price, fee or
          // setting changed since: the server hands the same session back for
          // the same details until it expires, so a retry cannot help yet.
          const saved = await pending.load();
          const otherDetails = saved !== null
            && (cartChangedSince(saved, cart.idempotencyKey) || checkoutChangedSince(saved, checkoutKey));
          setError(t(otherDetails ? 'checkoutEarlierPaymentOpen' : 'checkoutTotalChanged'));
          return;
        }
        await runOnlinePayment(rec.sessionId);
        return;
      }

      // Resolve the delivery address. Checkout SELECTS one; it never writes one.
      //
      // Every delivery order arrives here with a saved address behind it: the
      // order-type gate is blocking and its `confirmNewAddress` always persists
      // the chosen point through `addressBook.create`. So the three-way
      // create/update/reuse dance that used to live here is gone, and with it
      // the second place a landmark could be written — the duplication
      // `order/locationDescription` exists to prevent.
      let deliveryAddressId: string | null = null;
      if (orderType === 'delivery') {
        const saved = addressList.find((a) => a.id === addressId);
        if (!saved) throw new Error(pick('No delivery location is selected', 'لم يتم تحديد موقع التوصيل'));
        // The landmark is the saved location's own. An address with an unusable
        // one is fixed in location settings, not retyped here.
        const desc = checkDescription(saved.description);
        if (!desc.valid) {
          throw new Error(pick(
            'This location needs delivery guidance. Open location settings and add a nearby landmark.',
            'هذا الموقع يحتاج إرشادات توصيل. افتح إعدادات المواقع وأضف أقرب معلم.',
          ));
        }
        deliveryAddressId = saved.id;
      }

      // The order's name is read from the profile on the server, so a name given
      // here is saved first. If it does not save, no order is sent: it would
      // reach the branch without one.
      if (askName) {
        const saved = await saveCustomerName(nameDraft, profile?.fullName, {
          update: saveCustomerNameOnly,
          refresh: refreshProfile,
        });
        if (saved.status === 'invalid') { setNameProblem(saved.problem); return; }
        if (saved.status === 'failed') {
          setError(failureMessage(saved.error, t, { subsystem: 'checkout', op: 'save_name' }));
          return;
        }
      }

      const orderInput = {
        branchId: selectedBranch.id,
        orderType,
        items: cart.toOrderItems(),
        addressId: deliveryAddressId,
        couponCode: orderCode,
        notes: normalizeOrderNote(notes),
        loyaltyPoints: redeemingPoints,
        // Cash keeps the cart key: place_order returns the order already placed
        // under it when a response was lost (see checkoutSessionKey.ts).
        idempotencyKey: paymentMethod === 'online' ? checkoutKey : cart.idempotencyKey,
        paymentMethod,
      };
      const isOnline = paymentMethod === 'online';
      if (userId && paymentMethod) void saveLastPaymentMethod(userId, paymentMethod);
      recordOrderSuggestions(orderInput.idempotencyKey, suggestedLines(cart.items));
      if (isOnline) {
        // Any interrupted charge was already resolved at the top of placeOrder,
        // so beginning a new session here is safe.
        // NEW online flow: create a temporary checkout SESSION (not an order). The
        // real order is created only after the backend verifies the payment. A
        // zero-total online order (fully covered) is settled server-side and comes
        // back with order_id already set → straight to the receipt.
        const session = await checkout.begin(orderInput);
        timelineRef.current?.mark('checkout_begun');
        if (session.order_id) {
          cart.clear();
          router.replace(`/receipt/${session.order_id}`);
        } else if (!sessionTotalMatchesShown(session.total, totals.total)) {
          // The server priced this order differently from the screen. Never
          // open a page that charges an amount the customer was not shown
          // (F-X02-001). The session has no payment attempt yet, so nothing
          // can be paid on it; it expires on its own.
          captureMessage('checkout session total differs from the preview', {
            level: 'warning',
            subsystem: 'checkout',
            op: 'session_total_mismatch',
            extra: { session: Number(session.total), shown: totals.total },
          });
          // The checkout key holds the order details, not the prices, so a
          // retry with the same details is handed this same session, and the
          // same mismatch, until it expires (F-DELTA-10-003). The message says
          // so and offers what does work now: cash, or changed details.
          setError(t('checkoutTotalChanged'));
        } else {
          // Keep the cart until payment actually succeeds — a failed/abandoned
          // payment must not wipe it, and there is no order to strand.
          await runOnlinePayment(session.id, cart.idempotencyKey, checkoutKey);
        }
      } else {
        // Cash: unchanged. The order is created + synced to the POS now.
        const order = await orders.placeAndSync(orderInput);
        cart.clear();
        router.replace(`/receipt/${order.id}`);
      }
    } catch (e) {
      // The server refused the gift's code: it ended, or was used elsewhere.
      if (gift.code && giftRefused(e)) {
        await refreshGift();
        setError(t('giftEnded'));
        return;
      }
      setError(failureMessage(e, t, { subsystem: 'checkout', op: 'place_order' }));
    } finally {
      setPlacing(false);
    }
  };

  // ---- Online payment (Moyasar hosted invoice → server verify) --------------
  // Session-based: the order is created by the backend ONLY after the payment is
  // verified. `verifySession` returns the created order id, which we use to open
  // the receipt. The redirect result is never trusted — server verify decides.
  // `cartKey` and `checkoutKey` are passed only when this call BEGAN the
  // checkout; a resume keeps the keys saved with it (savePendingSession), so it
  // stays tied to its order.
  const runOnlinePayment = async (sessionId: string, cartKey?: string, checkoutKey?: string) => {
    // Single-flight: a second concurrent run for the same (or any) session would
    // stack a duplicate payment WebView and fire a redundant verify. Bail if one
    // is already in progress; the ref is reset in the finally below.
    if (payRunningRef.current) return;
    payRunningRef.current = true;
    try {
      // Persist the in-flight session BEFORE opening the payment page so an app
      // kill / cold start recovers THIS payment instead of opening a new one.
      // Awaited (not fire-and-forget) so the write is committed before we hand
      // off to the in-app WebView — the exact window this recovery is meant to
      // survive (see pendingSession.ts).
      // The cart's contents are marked only when this call BEGAN the checkout.
      const cartPrint = cartKey ? cartFingerprint(JSON.stringify(cart.toOrderItems())) : undefined;
      await pending.save(sessionId, Date.now(), cartKey, checkoutKey, cartPrint);
      setPayFlow({ state: 'opening', sessionId });
      const init = await withPaymentTimeout(
        payments.initiateSession(sessionId, lang === 'ar' ? 'ar' : 'en'),
      );
      if (init.status === 'already_paid' && init.orderId) { reportTimeline('paid'); void pending.clear(); cart.clear(); setPayFlow(null); router.replace(`/receipt/${init.orderId}`); return; }
      if (init.status === 'disabled' || (!init.checkoutUrl && !init.needsVerify)) {
        if (refusalDropsSession(init)) {
          // Moyasar will not invoice a total under 1.00 SAR, so nothing can ever
          // be paid on this session (payment-initiate retires it as well). Drop
          // it, and say what to change: points off for this order, or cash.
          // Not "fewer points": the switch is all or nothing (PG-05).
          await pending.clear();
          setPayFlow(null);
          setError(t('payBelowMinimum'));
          reportTimeline('refused');
          return;
        }
        reportTimeline('refused');
        setPayFlow({ state: 'error', sessionId, message: t('payUnavailable'), reason: 'unavailable' });
        // NOT dropped blindly. This refusal is made before THIS call opens an
        // attempt, but the session may already hold an earlier one whose invoice
        // the customer paid, and with the gateway switched off the webhook
        // ignores that payment. payment-verify decides instead: it answers a
        // session with nothing payable terminal, and recovery then drops it.
        void settleRefusedSession();
        return;
      }
      if (init.checkoutUrl) {
        // Present Moyasar's hosted invoice page in the in-app WebView. There is
        // no second transport, whatever mode the server reports: the WebView is
        // where the app sees exactly when the page reaches our return URL, and
        // where Apple Pay is documented to work; the system auth browser offers
        // neither. (payment-initiate refuses customer checkout in TEST mode with
        // status 'disabled', handled above.) Hide the overlay first — the
        // WebView owns the UI while it is up. The redirect result is NEVER
        // trusted; verifyPaymentSession (server) below decides the outcome.
        setPayFlow(null);
        timelineRef.current?.mark('page_requested');
        const result = await openInAppCheckout(sessionId, init.checkoutUrl);
        const pageReadyAt = readCheckoutPageReady(sessionId);
        if (pageReadyAt != null) timelineRef.current?.mark('page_ready', pageReadyAt);
        timelineRef.current?.mark('page_left');
        await verifyPaymentSession(sessionId, { dismissed: result === 'dismissed' });
      } else {
        await verifyPaymentSession(sessionId);
      }
    } catch (e) {
      // Never the server's raw text: payment-initiate writes it in English
      // only, so an Arabic-speaking customer read English here until
      // 2026-11-19. The customer gets localized copy (offline, timeout, or
      // "could not process the payment"); the detail goes to Sentry.
      reportTimeline('error');
      setPayFlow({
        state: 'error',
        sessionId,
        message: failureMessage(e, t, { subsystem: 'payment', op: 'initiate', fallbackKey: 'payFailed' }),
      });
    } finally {
      payRunningRef.current = false;
    }
  };

  // After payment-initiate refused to open a payment: resolve the saved session
  // through payment-verify, the same way recovery does before every order. A
  // payment that did settle opens its receipt; a dead session is dropped, so
  // the next order, cash included, is not held behind it.
  const settleRefusedSession = async () => {
    try {
      const rec = await recoverPendingSession({
        read: pending.load,
        verify: (id) => payments.verifySession(id),
        clear: pending.clear,
      });
      if (rec.kind === 'receipt') { cart.clear(); setPayFlow(null); router.replace(`/receipt/${rec.orderId}`); }
      else if (rec.kind === 'processing') showProcessing(rec.sessionId);
    } catch {
      // Recovery before the next order runs the same check again.
    }
  };

  // Push the in-app payment WebView and await its result. The invoice URL (a
  // payable link) is handed over IN MEMORY only — the route param is just the
  // non-secret checkout-session id.
  const openInAppCheckout = (sessionId: string, checkoutUrl: string): Promise<CheckoutHandoffResult> => {
    const done = startCheckoutHandoff(sessionId, checkoutUrl);
    router.push({ pathname: '/payment/checkout', params: { session: sessionId } });
    return done;
  };

  const verifyPaymentSession = async (sessionId: string, opts?: { dismissed?: boolean }) => {
    setPayFlow({ state: 'verifying', sessionId });
    setPayBusy(true);
    try {
      const res = await withPaymentTimeout(payments.verifySession(sessionId));
      timelineRef.current?.mark('verified');
      if (res.status === 'paid' && res.orderId) { reportTimeline('paid'); void pending.clear(); cart.clear(); setPayFlow(null); router.replace(`/receipt/${res.orderId}`); return; }
      // Only an EXPLICITLY terminal outcome (failed/cancelled/expired/refunded)
      // clears the persisted session — the same set recovery uses, read through
      // describeVerifyResult. An 'unknown' status — and 'paid' without a resolved
      // order id yet — the backend still treats as open, so we keep the session
      // and show it as pending (verify again), never abandoning a payment that
      // may still settle into a second one.
      //
      // A user who closed the in-app checkout WITHOUT paying, on a still-open
      // (pending) payment, sees the "not completed — continue or try again" copy.
      // An automatic verify that simply lands on pending keeps the neutral copy.
      // Terminal/declined states never show a raw provider error — only safe strings.
      const shown = describeVerifyResult(res, { dismissed: opts?.dismissed });
      reportTimeline(shown.state);
      if (shown.terminal) void pending.clear();
      setPayFlow({ state: shown.state, sessionId, message: t(shown.messageKey), reason: shown.messageKey === 'payNotCompleted' ? 'left' : undefined });
    } catch (e) {
      // Transient verify error — KEEP the persisted session so recovery can
      // resolve it on the next launch / checkout entry (never a new charge).
      // Localized, as in the catch in runOnlinePayment above; an unrecognised
      // failure reads payUnknown, because whether money moved is not known.
      reportTimeline('error');
      setPayFlow({
        state: 'error',
        sessionId,
        message: failureMessage(e, t, { subsystem: 'payment', op: 'verify', fallbackKey: 'payUnknown' }),
      });
    } finally {
      setPayBusy(false);
    }
  };

  const showProcessing = (sessionId: string) =>
    setPayFlow({ state: 'processing', sessionId, message: t('payProcessingBody') });

  // While a payment is being processed the dialog checks by itself, quietly:
  // the customer sees the answer change, not a spinner every few seconds. Each
  // check that changes nothing sets a new payFlow object, which arms the next.
  // Closing the dialog, or leaving the screen, stops it; the app-wide tracker
  // (PaymentTrackerProvider) takes over once checkout is left.
  const processingChecks = useRef(0);
  useEffect(() => {
    if (payFlow?.state !== 'processing' || !payFlow.sessionId) {
      if (payFlow === null) processingChecks.current = 0;
      return;
    }
    if (payBusy) return;
    const sessionId = payFlow.sessionId;
    let live = true;
    const timer = setTimeout(() => {
      void (async () => {
        processingChecks.current += 1;
        let res: Awaited<ReturnType<typeof payments.verifySession>> | null = null;
        try { res = await payments.verifySession(sessionId); } catch { /* could not find out: check again */ }
        if (!live) return;
        if (res?.status === 'paid' && res.orderId) {
          void pending.clear(); cart.clear(); setPayFlow(null); router.replace(`/receipt/${res.orderId}`);
          return;
        }
        if (!res) { setPayFlow({ ...payFlow }); return; }
        const shown = describeVerifyResult(res, { dismissed: true });
        if (shown.terminal) void pending.clear();
        setPayFlow({ state: shown.state, sessionId, message: t(shown.messageKey), reason: shown.messageKey === 'payNotCompleted' ? 'left' : undefined });
      })();
    }, nextCheckDelayMs(processingChecks.current));
    return () => { live = false; clearTimeout(timer); };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [payFlow, payBusy]);

  // Dismiss the payment modal without paying. In the session flow no order exists
  // yet, so we simply close and keep the cart intact for a retry.
  const dismissPayFlow = () => setPayFlow(null);

  // After a TERMINAL outcome only (the dialog offers it nowhere else): that
  // session is dead and already cleared, so nothing is abandoned. This selects
  // cash and closes the dialog; the customer still places the order
  // themselves, because cash is a promise to have the money ready.
  const useCashInstead = () => {
    setPaymentMethod('cash');
    setPayFlow(null);
  };

  // The Legal & support screen lists the support contacts the console turns on.
  // Closing the dialog keeps any saved session, so recovery still resolves it.
  const openHelp = () => {
    setPayFlow(null);
    router.push('/legal');
  };

  // At most one info-level Sentry message per card checkout, and only when it
  // went wrong or kept the customer waiting (worthReporting): durations and the
  // outcome word only (checkoutTimeline.ts). The worth is judged before the
  // report is claimed, so a quiet first outcome does not hide a later failure.
  const reportTimeline = (outcome: CheckoutOutcome) => {
    const tl = timelineRef.current;
    if (!tl || !worthReporting(outcome, tl.marks()) || !tl.claimReport()) return;
    captureMessage('card checkout timeline', {
      level: 'info',
      subsystem: 'payment',
      op: 'checkout_timeline',
      tags: { outcome },
      extra: tl.marks(),
    });
  };

  // Retry after a TERMINAL payment (failed/cancelled/expired): that session is
  // dead server-side, so clear it and begin a brand-new checkout. Never reuse a
  // consumed/expired sessionId (Phase-1 requirement: expired retry = fresh session).
  const retryFresh = async () => {
    await pending.clear();
    setPayFlow(null);
    await placeOrder();
  };

  // ---- Presentation ---------------------------------------------------------

  const isDelivery = orderType === 'delivery';
  const orderTypeLabel =
    orderType === 'pickup' ? t('otPickup') : orderType === 'delivery' ? t('otDelivery') : '';

  const paymentLabelFor = (m: PaymentMethod) =>
    m === 'online' ? t('payOnline')
    : isDelivery ? t('cashOnDelivery')
    : t('cashOnPickup');

  return (
    <View style={styles.root}>
      <Header title={t('checkout')} showBack safeTop />
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={styles.flex}>
        <ScrollView
          // Tail room clears the sticky footer AND the keyboard, so the focused
          // description field and its message stay visible while typing.
          contentContainerStyle={styles.scroll}
          keyboardShouldPersistTaps="handled"
          keyboardDismissMode="none"
          showsVerticalScrollIndicator={false}
        >
          <View style={styles.column}>
          <OrderTypeRow
            typeLabel={orderTypeLabel}
            branchName={selectedBranch ? pick(selectedBranch.nameEn, selectedBranch.nameAr) : null}
            changeLabel={t('otChange')}
            onChange={() => setShowTypeChange(true)}
          />

          {askName ? (
            <Section title={nameCopy[lang].label}>
              <Field
                id="checkout-name"
                label={nameCopy[lang].label}
                labelHidden
                required
                value={nameDraft}
                onChangeText={(v) => { setNameDraft(v); if (nameProblem) setNameProblem(null); }}
                onBlur={() => setNameProblem(nameDraft ? nameCheck.problem : null)}
                placeholder={nameCopy[lang].checkoutPlaceholder}
                hint={nameCopy[lang].checkoutHint}
                error={nameMessage(nameProblem, lang)}
                disabled={placing}
                autoCapitalize="words"
                autoCorrect={false}
                autoComplete="name"
                textContentType="name"
                returnKeyType="done"
              />
            </Section>
          ) : null}

          {/* `cashNote` is order-type aware, because "cash" means two different
              errands: having the money at the door, or having it at the counter.
              The old copy said "when you receive your order" for both — true,
              and it tells a pickup customer nothing about WHERE to pay. It
              appears only once cash is chosen, so it reads as a consequence of
              the choice rather than as an instruction issued in advance. */}
          <Section title={t('paymentMethodTitle')}>
            <PaymentMethodPicker
              methods={payMethods}
              selected={paymentMethod}
              onSelect={setPaymentMethod}
              labelFor={paymentLabelFor}
              blocked={paymentBlocked}
              blockedTitle={pick('No payment method is currently available.', 'لا توجد طريقة دفع متاحة حالياً.')}
              cashNote={paymentMethod === 'cash'
                ? isDelivery
                  ? pick('Pay the driver in cash when your order arrives.', 'يُدفع المبلغ نقداً للسائق عند وصول طلبك.')
                  : pick('Pay in cash at the branch when you collect your order.', 'يُدفع المبلغ نقداً في الفرع عند استلام طلبك.')
                : null}
            />
          </Section>

          {isDelivery ? (
            <Section title={changingLocation
              ? pick('Choose your delivery location', 'اختر موقع التوصيل')
              : pick('Delivery location', 'موقع التوصيل')}>
              <DeliveryLocationSection
                lang={lang}
                lat={pickedLat}
                lng={pickedLng}
                locationLabel={selectedAddress?.label?.trim() || t('deliveryAddress')}
                locationDescription={selectedAddress?.description ?? orderCtx.context?.deliveryDescription ?? ''}
                changing={changingLocation}
                onStartChange={startLocationChange}
                onCancelChange={cancelLocationChange}
                onConfirmChange={() => void confirmLocationChange()}
                confirming={checkingLocation}
                changeError={locationError}
                branchNotice={movedToBranchId && movedToBranchId === selectedBranch?.id ? {
                  title: pick(`Your branch is now ${selectedBranch.nameEn}`, `الفرع الآن: ${selectedBranch.nameAr}`),
                  body: pick('The delivery fee and minimum are this branch’s.', 'رسوم التوصيل والحد الأدنى حسب هذا الفرع.'),
                } : null}
                onManageLocations={goToLocationSettings}
                addresses={addressList}
                selectedAddressId={changingLocation ? pendingAddressId : addressId}
                onSelectAddress={selectPendingAddress}
                gpsWarning={gpsWarning}
                blockReason={deliveryBlockReason}
                labels={{
                  change: pick('Change location', 'تغيير الموقع'),
                  showMap: pick('Show map', 'عرض الخريطة'),
                  confirm: pick('Confirm location', 'تأكيد الموقع'),
                  cancel: t('cancel'),
                  savedTitle: pick('Saved locations', 'المواقع المحفوظة'),
                  savedFallbackLabel: t('deliveryAddress'),
                  manageTitle: pick('Manage saved locations', 'إدارة المواقع المحفوظة'),
                  manageSubtitle: pick('Add a new location or edit a saved one', 'أضف موقعاً جديداً أو عدّل موقعاً محفوظاً'),
                  missing: pick('No delivery location is selected', 'لم يتم تحديد موقع التوصيل'),
                }}
                mapLabels={{
                  locateHint: pick('Move the pin to your exact location', 'حرّك الدبوس إلى موقعك بالضبط'),
                  useMyLocation: pick('Use my location', 'استخدم موقعي'),
                  setupRequired: pick('Map setup required — ask support to enable the map.', 'إعداد الخريطة مطلوب — تواصل مع الدعم لتفعيل الخريطة.'),
                }}
              />
            </Section>
          ) : null}

          {gift.state !== 'none' && giftOffer ? (
            <FirstOrderGiftCard offer={giftOffer} gift={gift} />
          ) : null}

          <Section title={t('couponTitle')}>
            <CouponRow
              code={couponCode}
              onChangeCode={(v) => { setCouponCode(v); setCouponResult(null); }}
              onApply={applyCoupon}
              applying={checkingCoupon}
              label={t('couponTitle')}
              placeholder={t('couponPlaceholder')}
              applyLabel={t('applyCoupon')}
              result={couponResult}
              appliedLabel={t('couponApplied')}
            />
          </Section>

          {loyaltyEnabled ? (
            <Section>
              {loyaltyChannelOk && !pointsBlockedByDiscount ? (
                <LoyaltyToggle
                  on={redeemPoints}
                  // Turning it on re-reads the settings and the balance, so the
                  // figures it shows are fresh ones.
                  onToggle={() => { if (!redeemPoints) refreshLoyalty(); setRedeemPoints((v) => !v); }}
                  label={t('useLoyalty')}
                  // Switched on with an order too small for the minimum, the
                  // server uses no points and the summary shows none. Say why,
                  // the way LoyaltyChannelNote does for delivery, rather than
                  // leave a switch that is on and does nothing (PG-31).
                  pointsLabel={totals.loyaltyOrderTooSmall
                    ? `${formatCount(availablePoints)} ${t('pointsAvailable')} — ${t('loyaltyOrderTooSmall').replace('{amount}', formatAmount(totals.loyaltyMinimumOrder))}`
                    : `${formatCount(availablePoints)} ${t('pointsAvailable')}`}
                />
              ) : (
                // A customer holding a redeemable balance who is shown nothing
                // reads it as the app having lost their points. Say why, and say
                // the points are still there.
                <LoyaltyChannelNote
                  title={t(loyaltyChannelOk ? 'loyaltyNoOtherDiscount' : 'loyaltyPickupOnly')}
                  balanceLine={`${formatCount(availablePoints)} ${t('pointsAvailable')} — ${t(loyaltyChannelOk ? 'loyaltyNoOtherDiscountBalance' : 'loyaltyPickupOnlyBalance')}`}
                />
              )}
            </Section>
          ) : null}

          <Section title={t('orderNotes')}>
            <Field
              id="checkout-notes"
              label={t('orderNotes')}
              labelHidden
              value={notes}
              onChangeText={setNotes}
              placeholder={t('notesPlaceholder')}
              multiline
              inputStyle={styles.multiline}
              // The server enforces the same bound
              // (supabase/migrations/20260819120000_order_note_length_limit.sql).
              // This stops the customer reaching it rather than being refused
              // after tapping Place order.
              maxLength={ORDER_NOTE_MAX_LENGTH}
              hint={orderNoteRemainingMessage(notes, lang) ?? undefined}
              error={orderNoteMessage(noteCheck.problem, lang)}
            />
          </Section>

          {/* Editable cart lines — fix a below-minimum order without leaving
              Checkout and losing the pin, coupon and payment method. */}
          <Section title={pick('Your items', 'أصنافك')}>
            <CheckoutLines
              items={cart.items}
              recalcLineId={recalcLine}
              nameOf={(it) => cartLineLabel(it, pick)}
              modifierSummaryOf={(it) => modifierSummary(it, pick)}
              amountOf={lineTotal}
              onIncrement={(id) => changeQuantity(id, 1)}
              onDecrement={(id) => changeQuantity(id, -1)}
              // Same destination the Cart screen uses, so one line edited from
              // either screen goes through one editor and one cart.updateItem.
              onEdit={(it) => router.push({ pathname: '/product/[id]', params: { id: it.product.id, cartItemId: it.cartItemId } })}
              editLabel={pick('Edit item', 'تعديل المنتج')}
            />
          </Section>

          <TotalsCard
            totals={totals}
            isDelivery={isDelivery}
            pointsEarned={pointsEarned}
            labels={{
              subtotal: t('subtotal'),
              deliveryFee: t('deliveryFee'),
              discount: gift.code ? t('giftTitle') : t('discount'),
              loyaltyDiscount: t('loyaltyDiscount'),
              compDiscount: t('compDiscount'),
              compNote: t('compNote'),
              pointsEarned: t('pointsEarnedNote'),
              // Single substitution at the point of use. The i18n layer has no
              // interpolation and this PR does not add one for a single string.
              vat: t('vat').replace('{rate}', String(brand?.vatPercentage ?? 15)),
              total: t('total'),
            }}
            serverNote={`* ${pick('Final amounts are confirmed by the server.', 'يتم تأكيد المبالغ النهائية من الخادم.')}`}
          />
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      <CheckoutFooter
        block={block}
        error={error}
        submitLabel={placing ? t('placingOrder') : t('placeOrder')}
        submitDisabled={!canPlace}
        submitting={placing}
        onSubmit={placeOrder}
        consentPrefix={pick('By placing this order, you agree to the ', 'بإتمام الطلب، فإنك توافق على ')}
        consentSeparator={pick(', ', '، ')}
        consentLastSeparator={pick(', and ', '، و')}
        links={LEGAL_DOCS.map((doc) => ({
          key: doc,
          title: legalTitle(doc, lang),
          onPress: () => router.push(`/legal/${doc}`),
        }))}
        paddingBottom={insets.bottom + space.s2}
      />

      {/* Confirm before a decrement removes the last unit of a line. */}
      <ConfirmDialog
        visible={confirmRemove !== null}
        title={pick('Remove this item?', 'إزالة هذا الصنف؟')}
        message={confirmRemove?.name ?? ''}
        confirmLabel={pick('Remove', 'إزالة')}
        cancelLabel={t('cancel')}
        onConfirm={() => {
          if (confirmRemove) {
            cart.removeLine(confirmRemove.cartItemId);
          }
          setConfirmRemove(null);
        }}
        onCancel={() => setConfirmRemove(null)}
      />

      {/* Online-payment overlay. It cannot be dismissed while opening or
          verifying. Dismissing it later (including Android back) never
          touches the persisted session, so recovery still resolves an in-flight
          charge; it never confirms or creates anything. */}
      <PaymentStatusDialog
        state={payFlow?.state ?? null}
        // `?? t('payFailed')` preserves the original fallback: a state that
        // somehow arrives without a message must not render an empty dialog.
        message={payFlow ? (payFlow.message ?? t('payFailed')) : null}
        reason={payFlow?.reason}
        busy={payBusy}
        labels={{
          title: t('payTitle'),
          opening: t('payOpening'),
          verifying: t('payVerifying'),
          close: t('close'),
          continuePayment: t('payContinue'),
          verifyAgain: t('payVerifyAgain'),
          tryAgain: t('payTryAgain'),
          statusPending: t('payStatusPending'),
          statusFailed: t('payStatusFailed'),
          statusCancelled: t('payStatusCancelled'),
          statusExpired: t('payStatusExpired'),
          statusUnavailable: t('payStatusUnavailable'),
          statusUnverified: t('payStatusUnverified'),
          useCash: t('payUseCash'),
          getHelp: t('payGetHelp'),
        }}
        onContinue={() => payFlow?.sessionId && void runOnlinePayment(payFlow.sessionId)}
        onVerifyAgain={() => payFlow?.sessionId && void verifyPaymentSession(payFlow.sessionId, { dismissed: payFlow.reason === 'left' })}
        onResume={() => payFlow?.sessionId && void runOnlinePayment(payFlow.sessionId)}
        onRetryFresh={() => void retryFresh()}
        onClose={dismissPayFlow}
        onUseCash={payMethods.includes('cash') ? useCashInstead : undefined}
        onGetHelp={openHelp}
      />

      {/* Confirm before changing order type — it can change the branch, delivery
          fee, item availability and cart contents. Confirm → re-open selection. */}
      <ConfirmDialog
        visible={showTypeChange}
        title={t('otChangeTypeTitle')}
        message={t('otChangeTypeBody')}
        confirmLabel={t('otChange')}
        cancelLabel={t('cancel')}
        onConfirm={() => { setShowTypeChange(false); router.push('/select'); }}
        onCancel={() => setShowTypeChange(false)}
      />

      {/* The branch that serves the new location cannot make everything in the
          cart. Cancel keeps the order, its location and its branch as they were. */}
      <ConfirmDialog
        visible={locationConflict !== null}
        title={t('otCartWarnTitle')}
        message={locationConflict ? pick(
          `${locationConflict.branch.nameEn} delivers to this location, and these items are not available there:\n${locationConflict.names}`,
          `${locationConflict.branch.nameAr} هو الفرع الذي يوصل إلى هذا الموقع، وهذه الأصناف غير متوفرة فيه:\n${locationConflict.names}`,
        ) : ''}
        confirmLabel={t('otRemoveContinue')}
        cancelLabel={t('cancel')}
        onConfirm={removeUnavailableAndChange}
        onCancel={() => setLocationConflict(null)}
      />
    </View>
  );
}

function modifierSummary(it: CartItem, pick: (en: string, ar: string) => string): string {
  const mods = Object.values(it.selectedModifiers).flat();
  return mods.map((m) => pick(m.nameEn, m.nameAr)).join(' · ');
}

const useStyles = makeStyles((colors) => ({
  root: { flex: 1, backgroundColor: colors.appBg },
  flex: { flex: 1 },
  scroll: {
    padding: space.s4,
    // Tail room clears the sticky footer AND the keyboard.
    paddingBottom: 260,
    // Centre the capped column. `alignItems` on the content container plus
    // `width: '100%'` on the child, rather than `alignSelf` on the container
    // itself — the latter centres on web but is not dependable for a
    // ScrollView's content container on native.
    alignItems: 'center',
  },
  // Checkout is one column of decisions. On a tablet, letting it run the full
  // width turns a 40-character line into a 120-character one and drags the
  // money column metres from its labels. Below the cap — every phone — this
  // changes nothing.
  column: { width: '100%', maxWidth: CONTENT_MAX_WIDTH, gap: space.s5 },
  multiline: { minHeight: 84, paddingTop: space.s3, textAlignVertical: 'top' },
}));
