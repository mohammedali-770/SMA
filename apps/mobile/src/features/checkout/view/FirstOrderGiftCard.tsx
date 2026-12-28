/**
 * The first-order gift, on the menu (what it is) and on checkout (what it does
 * to this order). Mint only while it is an offer or is in the total.
 */
import React from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import Svg, { Path } from 'react-native-svg';

import { formatAmount } from '../../../design-system/generated/money';
import { radius, space } from '../../../design-system/generated/tokens';
import { Text } from '../../../design-system/ui/Text';
import { useI18n } from '../../../i18n/I18nProvider';
import { makeStyles } from '../../../theme/makeStyles';
import { useThemeColors } from '../../../theme/ThemeProvider';
import type { FirstOrderOffer, GiftOnOrder } from '../firstOrderGift';

/** "10", not "10.00": the figure sits inside a sentence. */
const plain = (n: number) => formatAmount(n).replace(/\.00$/, '');

export function FirstOrderGiftCard({
  offer,
  gift,
  style,
}: {
  offer: FirstOrderOffer;
  /** Omitted on the menu, where there is no order to judge yet. */
  gift?: GiftOnOrder;
  style?: StyleProp<ViewStyle>;
}) {
  const styles = useStyles();
  const colors = useThemeColors();
  const { t, rtlRow } = useI18n();
  const on = !gift || gift.state === 'applied';

  const offerText = t(offer.type === 'percentage' ? 'giftOfferPercent' : 'giftOfferSar').replace(
    '{discount}',
    plain(offer.value),
  );
  const minimum = offer.minOrder > 0 ? t('giftMinimum').replace('{amount}', plain(offer.minOrder)) : null;
  const body =
    gift?.state === 'applied'
      ? t('giftApplied')
      : gift?.state === 'below'
        ? t('giftMissing').replace('{amount}', plain(gift.missing))
        : gift?.state === 'replaced'
          ? t('giftReplaced')
          : minimum;

  return (
    <View style={[styles.card, on && styles.cardOn, rtlRow, style]} testID="first-order-gift">
      <View style={[styles.icon, on && styles.iconOn]}>
        <Svg
          width={22}
          height={22}
          viewBox="0 0 24 24"
          fill="none"
          stroke={on ? colors.mintInk : colors.appText2}
          strokeWidth={1.9}
          strokeLinecap="round"
          strokeLinejoin="round"
        >
          <Path d="M20 12v9H4v-9M2 7h20v5H2zM12 21V7M12 7H7.5a2.5 2.5 0 1 1 0-5C11 2 12 7 12 7zM12 7h4.5a2.5 2.5 0 1 0 0-5C13 2 12 7 12 7z" />
        </Svg>
      </View>
      <View style={styles.text}>
        <Text variant="label" style={{ color: on ? colors.mintInk : colors.appText }}>
          {offerText}
        </Text>
        {body ? (
          <Text variant="caption" tone="secondary">
            {body}
          </Text>
        ) : null}
      </View>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: space.s3,
    padding: space.s3,
    borderRadius: radius.lg,
    borderWidth: StyleSheet.hairlineWidth * 2,
    backgroundColor: colors.appSurface,
    borderColor: colors.appLine,
  },
  cardOn: { backgroundColor: colors.mintTint, borderColor: colors.mintLine },
  icon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: colors.appSurface2,
  },
  iconOn: { backgroundColor: colors.appSurface },
  text: { flex: 1 },
}));
