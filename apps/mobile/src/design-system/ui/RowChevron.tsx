/**
 * The trailing chevron of a navigation row (F-X14-009).
 *
 * It points toward the row's trailing edge in either language (`›` in English,
 * `‹` in Arabic, where the row is reversed) and is hidden from screen readers:
 * the row it sits in is the accessible element, and the glyph's character name
 * would otherwise be read at the end of the row's name.
 */
import React from 'react';

import { useI18n } from '../../i18n/I18nProvider';
import { decorativeA11y, rowChevronGlyph } from './a11yState';
import { Text, type TextTone } from './Text';

export function RowChevron({ tone = 'primary' }: { tone?: TextTone }) {
  const { isRTL } = useI18n();
  return (
    <Text variant="title" tone={tone} {...decorativeA11y}>
      {rowChevronGlyph(isRTL)}
    </Text>
  );
}
