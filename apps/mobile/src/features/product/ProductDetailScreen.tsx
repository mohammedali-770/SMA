/** Product detail + modifier selection; supports editing one existing cart line. */
import { Image } from 'expo-image';
import { router } from 'expo-router';
import React, { useCallback, useMemo, useState } from 'react';
import { Pressable, ScrollView, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Header } from '../../components/Header';
import { Price } from '../../components/Price';
import { QtyStepper } from '../../components/QtyStepper';
import { incrementQuantity } from '../cart/quantityLimit';
import { ErrorView, LoadingView } from '../../components/StateViews';
import { radius, space, type as typeScale } from '../../design-system/generated/tokens';
import { StatusPill } from '../../design-system/ui/Chip';
import { Field } from '../../design-system/ui/Field';
import { Text } from '../../design-system/ui/Text';
import { ITEM_NOTE_MAX_LENGTH } from '../order/orderNote';
import { useI18n } from '../../i18n/I18nProvider';
import { useCart, useCatalog } from '../../store';
import { cheapestVariant } from '../../store/CartProvider';
import { makeStyles } from '../../theme/makeStyles';
import { useThemeColors } from '../../theme/ThemeProvider';
import type { Modifier, ModifierGroup, ProductVariant } from '../../types/models';
import { allTiersClosed, blockingGroups, requiredCount } from '../../lib/orderability';
import { computeUnitPrice } from '../../utils/format';
import { defaultOptions } from './defaultOptions';

export function ProductDetailScreen({ productId, cartItemId, suggested }: { productId: string; cartItemId?: string; suggested?: boolean }) {
  const styles = useStyles(); const colors = useThemeColors(); const insets = useSafeAreaInsets();
  const { t, pick, rtlRow } = useI18n();
  const { loading, getProduct, groupsForProduct, selectedBranchId, isAvailable, isModifierAvailable, isVariantAvailable } = useCatalog();
  const cart = useCart();
  const product = getProduct(productId);
  const groups = useMemo(() => product ? groupsForProduct(product) : [], [product, groupsForProduct]);
  // No branch resolved yet → assume everything is on sale. That matches the
  // availability table (exceptions only) and place_order remains the authority.
  const modAvailable = useCallback(
    (modifierId: string) => !selectedBranchId || isModifierAvailable(modifierId, selectedBranchId),
    [selectedBranchId, isModifierAvailable],
  );
  // Same rule one level down: a branch can close a single PRICE TIER, leaving
  // the item and its other sizes on sale. Absent branch → assume open, for the
  // same reason as above.
  const tierAvailable = useCallback(
    (variantId: string) => !selectedBranchId || isVariantAvailable(variantId, selectedBranchId),
    [selectedBranchId, isVariantAvailable],
  );
  const editingLine = useMemo(() => cartItemId ? cart.items.find((it) => it.cartItemId === cartItemId) ?? null : null, [cart.items, cartItemId]);
  // A line being edited can name an option the branch has since closed. Drop it
  // from the initial selection rather than carrying it silently: the group then
  // reads as unmet and the customer chooses again, which is the truth.
  //
  // null = nothing chosen on this screen yet, so the options the console chose
  // to start ticked for this product apply. They are derived, not copied into the state: the
  // menu and the branch's closed options can arrive after this screen opens.
  // A line being edited keeps exactly what the customer chose for it.
  const [picked, setPicked] = useState<{ [groupId: string]: Modifier[] } | null>(() => {
    if (!editingLine) return null;
    const initial = editingLine.selectedModifiers;
    const kept: { [groupId: string]: Modifier[] } = {};
    for (const [groupId, mods] of Object.entries(initial)) {
      kept[groupId] = mods.filter((m) => modAvailable(m.id));
    }
    return kept;
  });
  const defaults = useMemo(
    () => defaultOptions(product?.defaultModifierIds ?? [], groups, modAvailable),
    [product, groups, modAvailable],
  );
  const selected = picked ?? defaults;
  // The chosen price tier. Lazywait sells "Chicken Wings / Large", so this is a
  // choice about WHAT is being bought, not a modifier on top of it — hence its
  // own state and its own picker above the option groups.
  //
  // Pre-selected rather than left empty: place_order REFUSES a tiered product
  // sent without a tier, so an empty default would build a line that fails at
  // checkout. Preselect the CHEAPEST tier, which is the price the menu card
  // advertised ("from X" comes from the same figure).
  //
  // Deliberately not `variants[0]`: tiers arrive in Lazywait `sort_order`, not
  // price order, and on the live menu 14 of 27 multi-tier products have a
  // first-by-sort tier that is NOT the cheapest — Fillet leads with "Spicy
  // Fillet" at 15.00, Chicken Twister Meal with "Spicy" at 17.00. Seeding from
  // `variants[0]` therefore opened the screen on a different price from the one
  // the card had just shown. `cheapestVariant` is the same helper the cart uses,
  // so card, picker and cart agree by construction.
  const [variant, setVariant] = useState<ProductVariant | null>(
    () => editingLine?.variant ?? cheapestVariant(product?.variants ?? []));
  const [qty, setQty] = useState(() => editingLine?.quantity ?? 1);
  // The line's own instruction. Seeded from the line being edited so reopening
  // an item shows what the customer already asked for rather than a blank box.
  const [note, setNote] = useState<string>(() => editingLine?.note ?? '');
  const [showErrors, setShowErrors] = useState(false);

  if (loading && !product) return <View style={styles.root}><Header showBack safeTop /><LoadingView label={t('loading')} /></View>;
  if (!product) return <View style={styles.root}><Header showBack safeTop /><ErrorView message={t('somethingWentWrong')} onRetry={() => router.back()} retryLabel={t('back')} /></View>;

  const toggle = (group: ModifierGroup, mod: Modifier) => setPicked((prev) => {
    if (!modAvailable(mod.id)) return prev;
    const base = prev ?? defaults;
    const current = base[group.id] ?? []; const single = group.maxSelection === 1; const already = current.some((m) => m.id === mod.id);
    let next: Modifier[];
    if (single) next = already && !group.isRequired ? [] : [mod];
    else if (already) next = current.filter((m) => m.id !== mod.id);
    else { if (current.length >= group.maxSelection) return prev; next = [...current, mod]; }
    return { ...base, [group.id]: next };
  });
  const missingGroups = groups.filter((g) => (selected[g.id] ?? []).length < requiredCount(g));
  // Closed options only stop the sale when a REQUIRED group runs out of them
  // entirely — then no valid selection exists and place_order would refuse the
  // order. Say so here instead of at the payment screen.
  const blocked = blockingGroups(groups, modAvailable);
  const productClosed = Boolean(selectedBranchId) && !isAvailable(product.id, selectedBranchId as string);
  // A single unnamed tier is just the item's price (most sauces are like this),
  // so only offer a choice when there is genuinely more than one.
  const tiers = product.variants;
  const showTierPicker = tiers.length > 1;
  const openTiers = tiers.filter((v) => tierAvailable(v.id));
  // EVERY size closed is the item closed, and it has to be said here even when
  // there is only ONE tier and therefore no picker to show it in. place_order
  // refuses such a line, so without this the customer would meet the refusal at
  // the payment step with nothing on this screen having hinted at it.
  const tiersAllClosed = allTiersClosed(tiers, tierAvailable);
  // A closed tier is never the active one while an open tier exists. That
  // matters for a line being EDITED whose size the branch has since closed:
  // dropping the selection outright would leave the screen with no price at
  // all, so fall back to the cheapest size still on sale — which the picker
  // then shows selected, beside the closed one marked as closed.
  const activeTier = (variant && tierAvailable(variant.id) ? variant : null)
    ?? cheapestVariant(openTiers) ?? cheapestVariant(tiers);
  const orderable = !productClosed && blocked.length === 0 && !tiersAllClosed;
  const canSave = orderable && missingGroups.length === 0;
  const total = Number((computeUnitPrice(product, selected, activeTier) * qty).toFixed(2));
  const isEditing = Boolean(cartItemId && editingLine);
  const save = () => {
    if (!canSave) { setShowErrors(true); return; }
    if (isEditing && cartItemId) cart.updateItem(cartItemId, product, selected, qty, note, activeTier);
    else cart.addItem(product, selected, qty, note, activeTier, suggested);
    router.back();
  };

  return (
    <View style={styles.root}>
      <Header showBack safeTop title={pick(product.nameEn, product.nameAr)} />
      <ScrollView contentContainerStyle={{ paddingBottom: 140 }} showsVerticalScrollIndicator={false}>
        {product.imageUrl ? <Image source={{ uri: product.imageUrl }} style={styles.hero} contentFit="cover" transition={150} /> : null}
        <View style={styles.body}>
          <Text variant="display" heading={1}>{pick(product.nameEn, product.nameAr)}</Text>
          {pick(product.descriptionEn, product.descriptionAr) ? <Text variant="body" tone="secondary" style={{ marginTop: space.s1 }}>{pick(product.descriptionEn, product.descriptionAr)}</Text> : null}
          <View style={[styles.metaRow, rtlRow]}><Price amount={activeTier?.price ?? product.price} size={typeScale.title.size} color={colors.appText} weight="700" />{(activeTier?.calories ?? product.calories) ? <Text variant="caption" tone="tertiary">{activeTier?.calories ?? product.calories} {t('kcal')}</Text> : null}</View>
          {!orderable ? <View style={styles.blockedNotice}>
            <Text variant="label" tone="danger">{t('outOfStock')}</Text>
            {/* The item being closed outright needs no explanation. The other
                two reasons do, because the item still LOOKS on sale. */}
            {productClosed ? null : (
              <Text variant="caption" tone="secondary" style={{ marginTop: space.s1 }}>
                {tiersAllClosed ? t('productBlockedBySizes') : t('productBlockedByOptions')}
              </Text>
            )}
          </View> : null}
          {showTierPicker ? (
            <View style={styles.group}>
              <View style={[styles.groupHead, rtlRow]}>
                <Text variant="heading" style={{ flex: 1 }}>{pick('Choose your option', 'اختر الحجم أو النوع')}</Text>
                <StatusPill label={t('required')} tone="danger" />
              </View>
              <View style={{ gap: space.s2 }}>{tiers.map((v) => {
                const checked = activeTier?.id === v.id;
                // A closed size renders as a plain View, not a disabled
                // Pressable — the same choice the option rows below make, and
                // for the same reason: there is no press to swallow, so it
                // cannot be tapped by accident or reached by the accessibility
                // focus order as something actionable.
                if (!tierAvailable(v.id)) {
                  return (
                    <View
                      key={v.id}
                      style={[styles.modRow, rtlRow, styles.modRowOff]}
                      accessibilityLabel={`${pick(v.nameEn, v.nameAr)} — ${t('sizeOutOfStock')}`}
                    >
                      <View style={[styles.check, styles.radio]} />
                      <Text variant="body" tone="tertiary" style={{ flex: 1 }}>{pick(v.nameEn, v.nameAr)}</Text>
                      <StatusPill label={t('sizeOutOfStock')} tone="neutral" />
                    </View>
                  );
                }
                return (
                  <Pressable
                    key={v.id}
                    style={[styles.modRow, rtlRow, checked && styles.modRowOn]}
                    onPress={() => setVariant(v)}
                    accessibilityRole="radio"
                    aria-checked={checked}
                  >
                    <View style={[styles.check, styles.radio, checked && styles.checkOn]}>
                      {checked ? <Text variant="label" tone="onEmber" align="center">✓</Text> : null}
                    </View>
                    <Text variant="body" style={{ flex: 1 }}>{pick(v.nameEn, v.nameAr)}</Text>
                    <Price amount={v.price} size={typeScale.label.size} color={colors.appText} weight="700" />
                  </Pressable>
                );
              })}</View>
            </View>
          ) : null}
          {groups.map((g) => {
            const count = (selected[g.id] ?? []).length; const min = requiredCount(g); const unmet = showErrors && count < min;
            return <View key={g.id} style={[styles.group, unmet && styles.groupUnmet]}>
              <View style={[styles.groupHead, rtlRow]}><Text variant="heading" style={{ flex: 1 }}>{pick(g.nameEn, g.nameAr)}</Text><StatusPill label={g.isRequired ? t('required') : t('optional')} tone={g.isRequired ? 'danger' : 'neutral'} /></View>
              {unmet ? <Text variant="caption" tone="danger" style={{ marginBottom: space.s1 }}>{t('required')} · {min}</Text> : null}
              <View style={{ gap: space.s2 }}>{g.modifiers.map((m) => {
                const checked = (selected[g.id] ?? []).some((x) => x.id === m.id);
                // A closed option renders as a plain View, not a disabled
                // Pressable: there is no press to swallow, so it cannot be
                // tapped by accident or reached by the accessibility focus
                // order as something actionable.
                if (!modAvailable(m.id)) {
                  return <View key={m.id} style={[styles.modRow, rtlRow, styles.modRowOff]} accessibilityLabel={`${pick(m.nameEn, m.nameAr)} — ${t('optionOutOfStock')}`}>
                    <View style={[styles.check, g.maxSelection === 1 ? styles.radio : null]} />
                    <Text variant="body" tone="tertiary" style={{ flex: 1 }}>{pick(m.nameEn, m.nameAr)}</Text>
                    <StatusPill label={t('optionOutOfStock')} tone="neutral" />
                  </View>;
                }
                return <Pressable key={m.id} style={[styles.modRow, rtlRow, checked && styles.modRowOn]} onPress={() => toggle(g, m)} accessibilityRole={g.maxSelection === 1 ? 'radio' : 'checkbox'} aria-checked={checked}>
                  <View style={[styles.check, g.maxSelection === 1 ? styles.radio : null, checked && styles.checkOn]}>{checked ? <Text variant="label" tone="onEmber" align="center">✓</Text> : null}</View>
                  <Text variant="body" style={{ flex: 1 }}>{pick(m.nameEn, m.nameAr)}</Text>{m.price > 0 ? <Price amount={m.price} prefix="+" size={typeScale.label.size} color={colors.emberText} weight="700" /> : null}
                </Pressable>;
              })}</View>
            </View>;
          })}
          {/* Per-LINE instruction, distinct from the order-wide note on
              Checkout. It sits with the options because it is part of choosing
              THIS dish — "no onion" belongs next to the onion, not on a screen
              three steps later that applies it to the drink as well. */}
          <View style={styles.noteBlock}>
            <Field
              id="product-item-note"
              label={pick('Note for this item (optional)', 'ملاحظة لهذا الصنف (اختياري)')}
              value={note}
              onChangeText={(v) => setNote(v.slice(0, ITEM_NOTE_MAX_LENGTH))}
              placeholder={t('notesPlaceholder')}
              multiline
              inputStyle={styles.noteInput}
            />
          </View>
          <View style={[styles.qtyRow, rtlRow]}><Text variant="heading">{t('quantity')}</Text><QtyStepper value={qty} onIncrement={() => setQty(incrementQuantity)} onDecrement={() => setQty((q) => Math.max(1, q - 1))} /></View>
        </View>
      </ScrollView>
      <View style={[styles.footer, { paddingBottom: insets.bottom + space.s2 }]}><Pressable onPress={save} style={({ pressed }) => [styles.addBtn, rtlRow, !canSave && styles.addBtnDim, pressed && canSave && { opacity: 0.9 }]} accessibilityRole="button">
        <Text variant="heading" tone={canSave ? 'onEmber' : 'secondary'}>{isEditing ? pick('Save changes', 'حفظ التعديلات') : t('addForPrice')}</Text>
        <Price amount={total} size={typeScale.heading.size} color={canSave ? colors.onEmber : colors.disabledFg} weight="700" />
      </Pressable></View>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  root: { flex: 1, backgroundColor: colors.appBg }, hero: { width: '100%', height: 260, backgroundColor: colors.appSurface2 }, body: { padding: space.s4 },
  metaRow: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: space.s4, marginTop: space.s3 },
  group: { marginTop: space.s4, backgroundColor: colors.appSurface, borderRadius: radius.lg, borderWidth: 1, borderColor: colors.appLine, padding: space.s3 }, groupUnmet: { borderColor: colors.danger },
  groupHead: { flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'space-between' as const, marginBottom: space.s2, gap: space.s2 },
  modRow: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: space.s3, backgroundColor: colors.appSurface, borderRadius: radius.md, borderWidth: 1, borderColor: colors.appLine, padding: space.s3, minHeight: 48 }, modRowOn: { borderColor: colors.ember, backgroundColor: colors.appSurface2 }, modRowOff: { backgroundColor: colors.disabledBg, opacity: 0.6 },
  blockedNotice: { marginTop: space.s3, backgroundColor: colors.dangerTint, borderRadius: radius.md, borderWidth: 1, borderColor: colors.dangerLine, padding: space.s3 },
  check: { width: 24, height: 24, borderRadius: radius.sm, borderWidth: 2, borderColor: colors.appLine, alignItems: 'center' as const, justifyContent: 'center' as const }, radio: { borderRadius: 12 }, checkOn: { backgroundColor: colors.ember, borderColor: colors.ember },
  noteBlock: { marginTop: space.s4 },
  noteInput: { minHeight: 72, paddingTop: space.s3, textAlignVertical: 'top' as const },
  qtyRow: { flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'space-between' as const, marginTop: space.s5 },
  footer: { position: 'absolute' as const, left: 0, right: 0, bottom: 0, backgroundColor: colors.appSurface, borderTopWidth: 1, borderTopColor: colors.appLine, paddingHorizontal: space.s4, paddingTop: space.s3 },
  addBtn: { flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'space-between' as const, backgroundColor: colors.ember, borderRadius: radius.lg, paddingHorizontal: space.s5, paddingVertical: space.s4, minHeight: 54 }, addBtnDim: { backgroundColor: colors.disabledBg },
}));
