/** Home + Menu on ONE page with virtualized sections and a sticky cart bar. */
import { Image } from 'expo-image';
import { router, useFocusEffect } from 'expo-router';
import React, { useCallback, useEffect, useMemo, useReducer, useRef, useState } from 'react';
import {
  Pressable,
  ScrollView,
  SectionList,
  TextInput,
  View,
  type LayoutChangeEvent,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
  type SectionListData,
  type ListViewToken,
  type ScrollViewInstance,
  type ViewInstance,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BannerCarousel, useHomeBanners } from './BannerCarousel';
import { categoryArrivalVerdict, categoryFocusReducer, INITIAL_CATEGORY_FOCUS } from './categoryFocus';
import {
  buildMenuSections,
  buildSearchIndex,
  menuItemKey,
  type MenuSection,
  type MenuSectionItem,
} from './menuSections';
import { AlertIcon, DishIcon, SearchIcon } from '../../components/Icons';
import { Price } from '../../components/Price';
import { EmptyView, ErrorView, LoadingView } from '../../components/StateViews';
import { radius, space, type as typeScale } from '../../design-system/generated/tokens';
import { SelectableChip } from '../../design-system/ui/Chip';
import { ProductCard } from '../../design-system/ui/ProductCard';
import { Text } from '../../design-system/ui/Text';
import { useI18n } from '../../i18n/I18nProvider';
import { useNavigationLatch } from '../../lib/useNavigationLatch';
import { useFirstOrderOffer } from '../checkout/useFirstOrderOffer';
import { FirstOrderGiftCard } from '../checkout/view/FirstOrderGiftCard';
import { PaymentStatusNotice } from '../checkout/view/PaymentStatusNotice';
import { shouldForceSelection } from '../order/orderContext';
import { useAuth, useCart, useCatalog, useOrderContext } from '../../store';
import { makeStyles } from '../../theme/makeStyles';
import { useThemeColors } from '../../theme/ThemeProvider';
import { formatSAR } from '../../utils/format';
import type { Product } from '../../types/models';

export { ProductCard };
const SECTION_HEADER_OFFSET = 40;
/**
 * How long a tapped chip outranks the scroll spy when no momentum event
 * arrives. `scrollToLocation` has no completion callback, and fires no momentum
 * event at all when the target is already on screen — without this the spy
 * would stay muted for good. Comfortably longer than the animation, and short
 * enough that a dropped momentum event costs at most this much spy latency.
 */
const CATEGORY_SETTLE_MS = 700;
/**
 * How long the list gets to draw rows after a raw jump to an estimate, before
 * the tap looks again. No animation is running then, so there is nothing to
 * wait for but the rows.
 */
const CATEGORY_RETRY_MS = 120;
/**
 * How long after the title is seen in place the tap looks once more. Rows
 * above the target can still be drawn after the scroll, at their real height
 * instead of the estimated one, and that moves everything below them.
 */
const CATEGORY_CONFIRM_MS = 250;

/** One chip tap, from the press until its section title is seen in place. */
interface PendingCategoryScroll {
  catId: string;
  /** Scrolls made for this tap so far. */
  attempts: number;
  /** The title was already seen in place once; one more look confirms it. */
  seenInPlace: boolean;
}
/**
 * How long after the finger lifts the chip strip waits to see whether a glide
 * follows. Long enough for `onMomentumScrollBegin` to arrive on a flick, short
 * enough that a plain drag-and-stop hands the strip back without a visible
 * pause.
 */
const CHIP_RELEASE_GRACE_MS = 80;
const VIEWABILITY_CONFIG = { itemVisiblePercentThreshold: 10 };

export function HomeMenuScreen({
  suppressInvalidRedirect = false,
}: { suppressInvalidRedirect?: boolean } = {}) {
  const colors = useThemeColors();
  const insets = useSafeAreaInsets();
  const { t, pick, lang, toggle, isRTL, rtlText, rtlRow } = useI18n();
  const styles = useStyles();
  const {
    loading,
    error,
    reload,
    refreshAvailability,
    categories,
    products,
    selectedBranch,
    selectedBranchId,
    isOrderable,
    branchIsOpen,
    groupsForProduct,
  } = useCatalog();
  const cart = useCart();
  const { userId } = useAuth();
  const { addItem } = cart;
  // Choose, Change and the cart bar each pushed a duplicate screen on a double
  // press. Only the navigation is latched: a one-tap Add stays unthrottled.
  const guardNavigation = useNavigationLatch();
  const orderCtx = useOrderContext();
  useEffect(() => {
    if (
      !suppressInvalidRedirect &&
      shouldForceSelection({ ready: orderCtx.ready, loading, error, valid: orderCtx.valid, browseOnly: orderCtx.browseOnly })
    )
      router.replace('/select');
  }, [orderCtx.ready, orderCtx.valid, orderCtx.browseOnly, loading, error, suppressInvalidRedirect]);

  // Returning to the menu is the other moment stale availability shows up: the
  // customer may have been sitting on the cart or a product page while the
  // branch closed something. Cheap enough to run on every focus.
  useFocusEffect(
    useCallback(() => {
      void refreshAvailability();
    }, [refreshAvailability]),
  );

  const [search, setSearch] = useState('');
  const listRef = useRef<SectionList<MenuSectionItem, MenuSection>>(null);
  const chipScrollRef = useRef<ScrollViewInstance>(null);
  const chipOffsets = useRef<Record<string, { x: number; width: number }>>({});
  const [catFocus, dispatchCatFocus] = useReducer(categoryFocusReducer, INITIAL_CATEGORY_FOCUS);
  const activeCatId = catFocus.activeCatId;
  const branchOpen = branchIsOpen(selectedBranch);
  const searchIndex = useMemo(() => buildSearchIndex(products), [products]);
  const hasModifiers = useCallback((p: Product) => groupsForProduct(p).length > 0, [groupsForProduct]);
  const sections = useMemo(
    () =>
      buildMenuSections({
        products,
        categories,
        branchId: selectedBranchId,
        browseOnly: orderCtx.browseOnly,
        query: search,
        searchIndex,
        isOrderable,
        hasModifiers,
      }),
    [products, categories, selectedBranchId, orderCtx.browseOnly, search, searchIndex, isOrderable, hasModifiers],
  );
  // `dispatch` has a stable identity, so this stays referentially stable — which
  // SectionList requires; changing it at runtime throws. The reducer, not this
  // callback, decides whether a report is allowed to move the chip.
  const onViewableItemsChanged = useCallback(({ viewableItems }: { viewableItems: ListViewToken[] }) => {
    const section = viewableItems.find((v) => v.section)?.section as MenuSection | undefined;
    if (section) dispatchCatFocus({ kind: 'spy', catId: section.category.id });
  }, []);
  // Fetched HERE rather than inside BannerCarousel so the request starts when
  // the screen mounts, concurrently with the menu load. The carousel is the
  // list header now, so it does not exist until the menu has rendered — a
  // fetch owned by it would start only then, and the header would expand late
  // and shove the visible rows down. Review caught that on PR #280.
  const banners = useHomeBanners();
  // Read again each time the menu is shown, so it goes once the order is placed.
  const { offer: giftOffer, refresh: refreshGift } = useFirstOrderOffer(userId);
  useFocusEffect(useCallback(() => { void refreshGift(); }, [refreshGift]));
  const pendingScroll = useRef<PendingCategoryScroll | null>(null);
  const sectionsRef = useRef(sections);
  useEffect(() => {
    sectionsRef.current = sections;
  }, [sections]);
  // The banner is the list header, so every row sits that much further down.
  // scrollToLocation already accounts for it (VirtualizedList tracks the header
  // in its frame offsets); the onScrollToIndexFailed FALLBACK below does not,
  // because it does raw arithmetic on averageItemLength. Measured rather than
  // computed from the 16:6 ratio, since the header collapses to zero when there
  // are no active banners.
  const headerHeight = useRef(0);
  const settleTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  // What the arrival check measures: the box the list scrolls in, and the
  // section titles that are drawn right now. A title leaves this map when the
  // list recycles its row, so a missing entry means "not on screen".
  const listBoxRef = useRef<ViewInstance>(null);
  const sectionTitleRefs = useRef<Record<string, ViewInstance>>({});
  // Where the list is, to tell "cannot scroll further" from "landed short".
  const scrollMetrics = useRef({ y: 0, viewport: 0, content: 0 });
  const onListScroll = useCallback((e: NativeSyntheticEvent<NativeScrollEvent>) => {
    const { contentOffset, layoutMeasurement, contentSize } = e.nativeEvent;
    scrollMetrics.current = { y: contentOffset.y, viewport: layoutMeasurement.height, content: contentSize.height };
  }, []);
  const clearSettleTimer = useCallback(() => {
    if (settleTimer.current) {
      clearTimeout(settleTimer.current);
      settleTimer.current = null;
    }
  }, []);
  // Set by `onScrollToIndexFailed`, which the list calls INSIDE
  // `scrollToLocation`. It tells the caller the scroll was only a raw jump.
  const scrollFailed = useRef(false);
  const arrivalCheck = useRef(0);
  /**
   * The list stopped: is the tapped section where the tap should have put it?
   *
   * `scrollToLocation` is exact only for a section the list has measured. The
   * first tap after the menu opens aims at one it has not, lands on an
   * estimate, and used to stay there, so "Sauces" opened "Sides" and the second
   * tap was needed (1.1.0 test build, 2026-12-28). This is that second tap,
   * made by the app: look at the title, and scroll again while it is not in
   * place. The spy stays muted until this says the tap is over.
   *
   * `settleRef` rather than a dependency: the two functions call each other.
   */
  const settleRef = useRef<() => void>(() => {});
  const scrollPending = useCallback(
    (pending: PendingCategoryScroll) => {
      // Looked up at each scroll, not once at the tap: a search typed in the
      // meantime changes the sections, and a stale index is out of range.
      const sectionIndex = sectionsRef.current.findIndex((s) => s.category.id === pending.catId);
      if (sectionIndex < 0) {
        pendingScroll.current = null;
        clearSettleTimer();
        dispatchCatFocus({ kind: 'settled' });
        return;
      }
      pending.attempts += 1;
      scrollFailed.current = false;
      listRef.current?.scrollToLocation({
        sectionIndex,
        itemIndex: 0,
        viewOffset: SECTION_HEADER_OFFSET,
        animated: true,
      });
      clearSettleTimer();
      settleTimer.current = setTimeout(
        () => settleRef.current(),
        scrollFailed.current ? CATEGORY_RETRY_MS : CATEGORY_SETTLE_MS,
      );
    },
    [clearSettleTimer],
  );
  const settleNow = useCallback(() => {
    clearSettleTimer();
    const pending = pendingScroll.current;
    if (!pending) {
      dispatchCatFocus({ kind: 'settled' });
      return;
    }
    // One answer per look, and only for the newest look: the list can stop
    // again (a momentum event) while a measurement is still on its way.
    arrivalCheck.current += 1;
    const check = arrivalCheck.current;
    const decide = (gap: number | null) => {
      if (check !== arrivalCheck.current) return;
      arrivalCheck.current += 1;
      // A newer tap or the customer's finger replaced this one while the
      // measurement was on its way.
      if (pendingScroll.current !== pending) return;
      clearSettleTimer();
      const { y, viewport, content } = scrollMetrics.current;
      const verdict = categoryArrivalVerdict({
        gap,
        attempts: pending.attempts,
        atStart: y <= 1,
        atEnd: viewport > 0 && y + viewport >= content - 1,
      });
      if (verdict === 'scroll-again') {
        pending.seenInPlace = false;
        // Still the same tap, so the spy stays muted through this scroll too.
        dispatchCatFocus({ kind: 'rescroll' });
        scrollPending(pending);
        return;
      }
      if (verdict === 'arrived' && !pending.seenInPlace) {
        pending.seenInPlace = true;
        settleTimer.current = setTimeout(() => settleRef.current(), CATEGORY_CONFIRM_MS);
        return;
      }
      pendingScroll.current = null;
      dispatchCatFocus({ kind: 'settled' });
    };
    const box = listBoxRef.current;
    const title = sectionTitleRefs.current[pending.catId];
    if (!box || !title) {
      decide(null);
      return;
    }
    // A view that left the screen after the lookup never answers. Without this
    // the tap would wait for it for good, with the spy muted.
    settleTimer.current = setTimeout(() => decide(null), CATEGORY_CONFIRM_MS);
    box.measureInWindow((_x: number, boxY: number) => {
      title.measureInWindow((_tx: number, titleY: number, _w: number, height: number) => {
        // A recycled row can still answer, with zeros.
        decide(height > 0 ? titleY - boxY - SECTION_HEADER_OFFSET : null);
      });
    });
  }, [clearSettleTimer, scrollPending]);
  useEffect(() => {
    settleRef.current = settleNow;
  }, [settleNow]);
  // The user putting a finger down outranks their last tap. `onScrollBeginDrag`
  // fires ONLY for real drags — a programmatic `scrollToLocation` never emits
  // it — so releasing the hold here cannot reintroduce the lag this fixes.
  const dragBegan = useCallback(() => {
    // The finger outranks a tap that is still being checked too: no further
    // scroll may land mid-gesture.
    pendingScroll.current = null;
    clearSettleTimer();
    dispatchCatFocus({ kind: 'drag' });
  }, [clearSettleTimer]);
  const scrollToCategory = (catId: string) => {
    dispatchCatFocus({ kind: 'tap', catId });
    // A newer tap retires the previous one: its checks see a different object
    // in `pendingScroll` and stop.
    const pending: PendingCategoryScroll = { catId, attempts: 0, seenInPlace: false };
    pendingScroll.current = pending;
    scrollPending(pending);
  };
  const onScrollToIndexFailed = (info: { index: number; averageItemLength: number }) => {
    // The target is not measured yet. Go to an estimate so its rows get drawn;
    // the arrival check then scrolls again, exactly, once they are.
    scrollFailed.current = true;
    listRef.current
      ?.getScrollResponder()
      ?.scrollTo({ y: headerHeight.current + info.averageItemLength * info.index, animated: false });
  };
  const activeCatIdResolved = activeCatId ?? sections[0]?.category.id ?? null;
  /**
   * True while the customer is swiping the CHIP STRIP itself.
   *
   * The strip auto-centres on the active chip, and the active chip changes
   * constantly while the menu scrolls — so a customer swiping the strip was
   * fighting an animation that kept yanking it back to wherever the menu had
   * got to. Reported on build 26 with a screenshot of the strip mid-fight,
   * showing two scroll positions at once.
   *
   * A ref rather than state: this must not re-render the strip on every touch,
   * and the effect below reads it at the moment it fires.
   */
  const chipStripHeld = useRef(false);
  /**
   * Releases the strip only if no momentum follows the finger lifting.
   *
   * `onScrollEndDrag` fires at finger-up, WHILE a flick is still gliding, so
   * releasing there hands the strip back mid-glide — the exact yank this is
   * meant to stop. Review caught that on #411, in code whose own comment
   * claimed it released on momentum end. RN offers no "will momentum follow?"
   * flag, so the drag end schedules a release that `onMomentumScrollBegin`
   * cancels when a glide does start.
   */
  const chipReleaseTimer = useRef<ReturnType<typeof setTimeout> | null>(null);
  const holdChipStrip = useCallback(() => {
    if (chipReleaseTimer.current) {
      clearTimeout(chipReleaseTimer.current);
      chipReleaseTimer.current = null;
    }
    chipStripHeld.current = true;
  }, []);
  const releaseChipStrip = useCallback(() => {
    if (chipReleaseTimer.current) {
      clearTimeout(chipReleaseTimer.current);
      chipReleaseTimer.current = null;
    }
    chipStripHeld.current = false;
  }, []);
  /**
   * Every timer this screen owns, cleared together.
   *
   * Placed AFTER the refs it names rather than beside the first one: a cleanup
   * that names a ref declared eighty lines below it works — the closure runs at
   * unmount — but it reads like a mistake and invites one.
   *
   * A pending timer outliving the screen would dispatch into an unmounted
   * reducer on every navigation away mid-scroll.
   */
  useEffect(
    () => () => {
      // Also stops a measurement that answers after the screen has gone.
      pendingScroll.current = null;
      if (settleTimer.current) clearTimeout(settleTimer.current);
      if (chipReleaseTimer.current) clearTimeout(chipReleaseTimer.current);
    },
    [],
  );
  useEffect(() => {
    if (chipStripHeld.current) return;
    const off = activeCatIdResolved ? chipOffsets.current[activeCatIdResolved] : null;
    if (off) chipScrollRef.current?.scrollTo({ x: Math.max(0, off.x - space.s4), animated: true });
  }, [activeCatIdResolved]);
  // `needsChoice` covers modifier groups AND multi-tier products. A tiered
  // product must never be added straight from the card: addItem falls back to
  // cheapestVariant, so the customer would be given the cheapest tier without
  // being asked. The detail screen already renders the tier picker.
  const handleAdd = useCallback(
    (product: Product, needsChoice: boolean) => {
      if (needsChoice) guardNavigation(() => router.push(`/product/${product.id}`));
      else addItem(product, {}, 1);
    },
    [addItem, guardNavigation],
  );
  const renderItem = useCallback(
    ({ item }: { item: MenuSectionItem }) => (
      <ProductCard
        product={item.product}
        needsChoice={item.needsChoice}
        showFromPrice={item.showFromPrice}
        available={item.available}
        onAdd={handleAdd}
      />
    ),
    [handleAdd],
  );

  return (
    <View style={styles.root}>
      <View style={[styles.topBar, { paddingTop: insets.top + space.s2 }]}>
        <Image source={require('../../../assets/logo-mark.png')} style={styles.mark} contentFit="contain" />
        {orderCtx.context && !orderCtx.browseOnly ? (
          <Pressable
            style={[styles.context, rtlRow]}
            onPress={() => guardNavigation(() => router.push('/select'))}
            accessibilityRole="button"
          >
            <View style={styles.contextCopy}>
              <View style={[styles.contextLine, rtlRow]}>
                <Text variant="caption" tone="secondary" numberOfLines={1} style={styles.contextType}>
                  {orderCtx.context.orderType === 'pickup' ? t('otPickup') : t('otDelivery')}
                </Text>
                {selectedBranch ? (
                  <>
                    <View
                      style={[
                        styles.statusDot,
                        { backgroundColor: branchOpen ? colors.mint : colors.danger },
                      ]}
                    />
                    <Text variant="caption" style={{ color: branchOpen ? colors.mintInk : colors.dangerInk }}>
                      {branchOpen ? t('open') : t('closed')}
                    </Text>
                  </>
                ) : null}
              </View>
              <Text variant="heading" numberOfLines={1}>
                {pick(orderCtx.context.branchNameEn, orderCtx.context.branchNameAr)}
              </Text>
              {orderCtx.context.orderType === 'delivery' ? (
                <Text variant="caption" tone="secondary" numberOfLines={1}>
                  {[
                    orderCtx.context.deliveryFee != null
                      ? `${t('deliveryFee')} ${formatSAR(orderCtx.context.deliveryFee, lang)}`
                      : null,
                    orderCtx.context.deliveryDescription,
                  ]
                    .filter(Boolean)
                    .join(' · ')}
                </Text>
              ) : null}
            </View>
            <Text variant="label" tone="ember">
              {t('otChange')}
            </Text>
          </Pressable>
        ) : (
          <View style={styles.brandCopy}>
            <Text variant="title">{pick('Spicy Meal', 'سبايسي ميل')}</Text>
            <Text variant="caption" tone="secondary" numberOfLines={1}>
              {pick('Since 1997', 'منذ 1997')}
            </Text>
          </View>
        )}
        <Pressable onPress={toggle} hitSlop={8} style={styles.langBtn} accessibilityRole="button">
          <Text variant="label" tone="ember" align="center">
            {lang === 'en' ? 'العربية' : 'EN'}
          </Text>
        </Pressable>
      </View>
      <PaymentStatusNotice />
      {/* The banner is NOT fixed chrome. It is the menu list's header, so it
        scrolls away and gives the vertical space back to the food — see
        BannerCarousel's header comment. It is still rendered statically in the
        states below that have no list to attach a header to. */}
      {loading ? (
        <MenuSkeleton />
      ) : error ? (
        <>
          <BannerCarousel banners={banners} />
          <ErrorView
            message={error}
            onRetry={reload}
            retryLabel={t('retry')}
            icon={<AlertIcon />}
            fallbackTitle={pick("The menu didn't load", 'تعذّر تحميل القائمة')}
          />
        </>
      ) : !orderCtx.valid && !orderCtx.browseOnly ? (
        <LoadingView label={t('loading')} />
      ) : (
        <>
          {orderCtx.browseOnly || !branchOpen ? (
            <View style={styles.closedNotice}>
              <Text variant="label" style={{ color: colors.dangerInk }}>
                {t(orderCtx.browseOnly ? 'allBranchesClosedNotice' : 'branchClosedNotice')}
              </Text>
            </View>
          ) : null}
          <View style={[styles.searchWrap, rtlRow]}>
            <SearchIcon color={colors.appText3} />
            <TextInput
              value={search}
              onChangeText={setSearch}
              placeholder={t('searchPlaceholder')}
              placeholderTextColor={colors.appText3}
              style={[styles.searchInput, rtlText]}
              autoCapitalize="none"
              returnKeyType="search"
            />
          </View>
          {sections.length > 0 ? (
            <View style={styles.chipsWrap}>
              <ScrollView
                ref={chipScrollRef}
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={[styles.chips, isRTL && styles.chipsRTL]}
                // While the customer is swiping the strip, it is theirs. The
                // hold is released on momentum end rather than on finger-up, so
                // a flick is not yanked back mid-glide.
                onScrollBeginDrag={holdChipStrip}
                // Finger up. A flick is still gliding at this point, so the
                // release is only PROVISIONAL — momentum starting cancels it.
                onScrollEndDrag={() => {
                  if (chipReleaseTimer.current) clearTimeout(chipReleaseTimer.current);
                  chipReleaseTimer.current = setTimeout(releaseChipStrip, CHIP_RELEASE_GRACE_MS);
                }}
                onMomentumScrollBegin={holdChipStrip}
                onMomentumScrollEnd={releaseChipStrip}
                onContentSizeChange={() => {
                  // Only the RTL initial placement. Doing this mid-swipe would
                  // be the same fight in a different costume.
                  if (isRTL && !chipStripHeld.current) {
                    chipScrollRef.current?.scrollToEnd({ animated: false });
                  }
                }}
              >
                {sections.map((s) => (
                  <SelectableChip
                    key={s.category.id}
                    label={pick(s.category.nameEn, s.category.nameAr)}
                    selected={s.category.id === activeCatIdResolved}
                    onPress={() => scrollToCategory(s.category.id)}
                    onLayout={(e: LayoutChangeEvent) => {
                      chipOffsets.current[s.category.id] = {
                        x: e.nativeEvent.layout.x,
                        width: e.nativeEvent.layout.width,
                      };
                    }}
                  />
                ))}
              </ScrollView>
            </View>
          ) : null}
          {sections.length === 0 ? (
            <>
              <BannerCarousel banners={banners} />
              <EmptyView icon={<DishIcon />} title={t('noProducts')} />
            </>
          ) : (
            <View ref={listBoxRef} collapsable={false} style={styles.listBox}>
              <SectionList
                ref={listRef}
                sections={sections}
                keyExtractor={menuItemKey}
                renderItem={renderItem}
                renderSectionHeader={({
                  section,
                }: {
                  section: SectionListData<MenuSectionItem, MenuSection>;
                }) => (
                  // Kept as a real view so the arrival check can measure it.
                  <View
                    collapsable={false}
                    ref={(node: ViewInstance | null) => {
                      if (node) sectionTitleRefs.current[section.category.id] = node;
                      else delete sectionTitleRefs.current[section.category.id];
                    }}
                  >
                    <Text variant="title" heading={2} style={styles.sectionTitle}>
                      {pick(section.category.nameEn, section.category.nameAr)}
                    </Text>
                  </View>
                )}
                renderSectionFooter={SectionFooter}
                ItemSeparatorComponent={ItemSeparator}
                ListHeaderComponent={
                  <View
                    onLayout={(e: LayoutChangeEvent) => {
                      headerHeight.current = e.nativeEvent.layout.height;
                    }}
                  >
                    <BannerCarousel banners={banners} inset={false} />
                    {giftOffer ? <FirstOrderGiftCard offer={giftOffer} style={styles.gift} /> : null}
                  </View>
                }
                stickySectionHeadersEnabled={false}
                onViewableItemsChanged={onViewableItemsChanged}
                viewabilityConfig={VIEWABILITY_CONFIG}
                onMomentumScrollEnd={settleNow}
                onScrollBeginDrag={dragBegan}
                onScroll={onListScroll}
                onContentSizeChange={(_w: number, h: number) => {
                  scrollMetrics.current.content = h;
                }}
                onScrollToIndexFailed={onScrollToIndexFailed}
                initialNumToRender={8}
                maxToRenderPerBatch={8}
                windowSize={9}
                contentContainerStyle={[styles.listContent, cart.count > 0 && styles.listContentWithCart]}
                showsVerticalScrollIndicator={false}
              />
            </View>
          )}
        </>
      )}
      {cart.count > 0 ? (
        <View style={styles.cartBar}>
          <Pressable
            style={[styles.cartBtn, rtlRow]}
            onPress={() => guardNavigation(() => router.push('/cart'))}
            accessibilityRole="button"
          >
            <View style={styles.cartCount}>
              <Text variant="label" tone="onEmber" align="center">
                {cart.count}
              </Text>
            </View>
            <Text variant="heading" tone="onEmber" style={{ flex: 1 }}>
              {t('myCart')}
            </Text>
            <Price amount={cart.subtotal} size={typeScale.body.size} color={colors.onEmber} weight="700" />
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}
function ItemSeparator() {
  return <View style={{ height: space.s3 }} />;
}
function MenuSkeleton() {
  const s = useSkeletonStyles();
  return (
    <View style={{ padding: space.s4, gap: space.s3 }} pointerEvents="none" accessibilityElementsHidden>
      <View style={[s.block, { height: 64 }]} />
      <View style={{ flexDirection: 'row', gap: space.s2 }}>
        <View style={[s.chip, { width: 88 }]} />
        <View style={[s.chip, { width: 72 }]} />
        <View style={[s.chip, { width: 96 }]} />
      </View>
      {[0, 1, 2, 3].map((i) => (
        <View key={i} style={s.card}>
          <View style={s.img} />
          <View style={{ flex: 1, padding: space.s3, gap: space.s2 }}>
            <View style={[s.line, { width: '70%' }]} />
            <View style={[s.line, { width: '95%' }]} />
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginTop: space.s2 }}>
              <View style={[s.line, { width: 64 }]} />
              <View style={[s.chip, { width: 76 }]} />
            </View>
          </View>
        </View>
      ))}
    </View>
  );
}
const useSkeletonStyles = makeStyles((color) => ({
  block: {
    backgroundColor: color.appSurface2,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: color.appLine,
  },
  chip: {
    height: 34,
    borderRadius: radius.pill,
    backgroundColor: color.appSurface2,
    borderWidth: 1,
    borderColor: color.appLine,
  },
  card: {
    flexDirection: 'row' as const,
    backgroundColor: color.appSurface,
    borderRadius: radius.lg,
    overflow: 'hidden' as const,
    borderWidth: 1,
    borderColor: color.appLine,
  },
  img: { width: 104, minHeight: 112, backgroundColor: color.appSurface2 },
  line: { height: 12, borderRadius: 6, backgroundColor: color.appSurface2 },
}));
function SectionFooter() {
  return <View style={{ height: space.s5 }} />;
}
const useStyles = makeStyles((color) => ({
  root: { flex: 1, backgroundColor: color.appBg },
  topBar: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: space.s2,
    paddingHorizontal: space.s4,
    paddingBottom: space.s3,
    backgroundColor: color.appSurface,
    borderBottomWidth: 1,
    borderBottomColor: color.appLine,
  },
  // The artwork has clear space either side; the negative margin spends it, so
  // the bird lines up with the cards below and the block beside it keeps its width.
  mark: { width: 84, height: 84, marginHorizontal: -8, marginVertical: -8 },
  // Shown until an order type is chosen; the order context takes its place.
  // The row does not mirror in Arabic, so the wordmark stays beside the logo.
  brandCopy: { flex: 1, alignItems: 'flex-start' as const },
  context: {
    flex: 1,
    alignItems: 'center' as const,
    gap: space.s2,
    paddingHorizontal: space.s3,
    paddingVertical: space.s1,
    backgroundColor: color.appSurface2,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: color.appLine,
  },
  contextCopy: { flex: 1 },
  contextType: { flexShrink: 1 },
  contextLine: { alignItems: 'center' as const, gap: 6 },
  statusDot: { width: 6, height: 6, borderRadius: radius.pill },
  langBtn: {
    paddingHorizontal: space.s3,
    paddingVertical: 6,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    borderColor: color.ember,
  },
  closedNotice: {
    backgroundColor: color.dangerTint,
    marginHorizontal: space.s4,
    marginTop: space.s3,
    padding: space.s3,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: color.dangerLine,
  },
  searchWrap: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: space.s2,
    marginHorizontal: space.s4,
    marginTop: space.s3,
    paddingHorizontal: space.s3,
    backgroundColor: color.appSurface,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: color.appLine,
  },
  searchInput: { flex: 1, paddingVertical: space.s3, fontSize: typeScale.body.size, color: color.appText },
  // The bottom margin keeps rows scrolling under the strip from touching the
  // chips; `listContent` gives the same amount back at the top so the resting
  // position does not drift down.
  chipsWrap: { marginTop: space.s3, marginBottom: space.s3 },
  listBox: { flex: 1 },
  gift: { marginBottom: space.s4 },
  listContent: { paddingHorizontal: space.s4, paddingTop: space.s1, paddingBottom: space.s6 },
  // Clears the cart bar (58) and leaves a gap above it.
  listContentWithCart: { paddingBottom: 58 + space.s4 },
  chips: { paddingHorizontal: space.s4, gap: space.s2 },
  chipsRTL: { flexDirection: 'row-reverse' as const },
  sectionTitle: { marginBottom: space.s3 },
  // Docked straight onto the tab bar. No safe-area inset here: this screen is
  // only ever a tab, and the tab bar below it already covers the home indicator.
  cartBar: { position: 'absolute' as const, left: 0, right: 0, bottom: 0 },
  cartBtn: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    gap: space.s3,
    backgroundColor: color.ember,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    paddingHorizontal: space.s4,
    paddingVertical: space.s4,
  },
  cartCount: {
    minWidth: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: color.emberDeep,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
  },
}));
