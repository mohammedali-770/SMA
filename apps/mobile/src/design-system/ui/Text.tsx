/**
 * Design-system typography (mobile).
 *
 * One component for every piece of text so the IBM Plex faces, the type scale
 * and the reading-edge alignment are applied in exactly one place rather than
 * being restated in every screen's StyleSheet.
 */
import React from 'react';
import { Text as RNText, type StyleProp, type TextProps, type TextStyle } from 'react-native';

import { useI18n } from '../../i18n/I18nProvider';
import { useThemeColors } from '../../theme/ThemeProvider';
import { fontFamily, type as typeScale } from '../generated/tokens';
import { headingA11y, type HeadingLevel } from './a11yState';

export type TextVariant = keyof typeof typeScale;
export type TextTone = 'primary' | 'secondary' | 'tertiary' | 'ember' | 'success' | 'danger' | 'onEmber';

interface Props extends Omit<TextProps, 'style'> {
  variant?: TextVariant;
  tone?: TextTone;
  /** Align to the reading edge (right in Arabic). Default true for prose. */
  align?: 'reading' | 'center' | 'ltr-start';
  style?: StyleProp<TextStyle>;
  /**
   * Expose this text as a heading of the given level: 1 for a screen title, 2
   * for a section title. Opt-in, never implied by `variant`, because `title`
   * and `heading` also draw chevrons, emoji, row labels and button text.
   */
  heading?: HeadingLevel;
  children: React.ReactNode;
}

/** Weight -> registered family, per language. */
function familyFor(lang: 'ar' | 'en', weight: string): string {
  const set = lang === 'ar' ? fontFamily.ar : fontFamily.en;
  if (weight === '700') return set.bold;
  if (weight === '600') return set.semibold;
  return set.regular;
}

export function Text({
  variant = 'body',
  tone = 'primary',
  align = 'reading',
  style,
  heading,
  children,
  ...rest
}: Props) {
  const colors = useThemeColors();
  const { lang, isRTL } = useI18n();
  const scale = typeScale[variant];
  // Every tone resolves to an INK. `ember`, `mint` and `danger` are fills: as
  // label- and caption-size text they measured 3.37-4.29:1 (R07#2), and
  // `emberText` / `mintInk` / `dangerInk` exist for exactly this job.
  const toneColor =
    tone === 'primary' ? colors.appText
    : tone === 'secondary' ? colors.appText2
    : tone === 'tertiary' ? colors.appText3
    : tone === 'ember' ? colors.emberText
    : tone === 'success' ? colors.mintInk
    : tone === 'danger' ? colors.dangerInk
    : colors.onEmber;

  return (
    <RNText
      {...rest}
      {...(heading ? headingA11y(heading) : null)}
      style={[
        {
          fontSize: scale.size,
          lineHeight: scale.lineHeight,
          fontFamily: familyFor(lang, scale.weight),
          color: toneColor,
          textAlign:
            align === 'center' ? 'center'
            : align === 'ltr-start' ? 'left'
            : isRTL ? 'right' : 'left',
        },
        style,
      ]}
    >
      {children}
    </RNText>
  );
}
