/**
 * One saved address in the profile list, with its three actions: edit and
 * delete as two equal buttons, and "make default" in the header.
 *
 * Deliberately NOT `checkout/view/SavedAddressList` and deliberately not a
 * variant of it. That component is a radio group: its whole job is "which one
 * are you ordering to", it returns null when the list is empty, and every row is
 * one big press target. Here the row is not selectable at all — it carries three
 * separate destinations (edit, make default, delete), so making the card itself
 * pressable would put a destructive action inside a tap target that also means
 * "open". They render the same information in the same visual language because
 * they are the same address, not because one is a copy of the other.
 *
 * Presentational only: every string is injected, exactly like SavedAddressList,
 * so the copy stays with the screen that owns the flow.
 */
import React from 'react';
import { Pressable, View } from 'react-native';

import { hitTarget, motion, radius, space } from '../../../design-system/generated/tokens';
import { Button } from '../../../design-system/ui/Button';
import { StatusPill } from '../../../design-system/ui/Chip';
import { Text } from '../../../design-system/ui/Text';
import { useI18n } from '../../../i18n/I18nProvider';
import type { SavedAddress } from '../../../types/models';
import { makeStyles } from '../../../theme/makeStyles';

/** Brings the header control's press area up to the minimum hit target. */
const HEAD_HIT_SLOP = { top: hitTarget / 4, bottom: hitTarget / 4, left: space.s2, right: space.s2 };

export function AddressCard({
  address,
  busy,
  fallbackLabel,
  defaultLabel,
  setDefaultLabel,
  editLabel,
  deleteLabel,
  onEdit,
  onSetDefault,
  onDelete,
}: {
  address: SavedAddress;
  /** A write is in flight for THIS address; its actions are inert meanwhile. */
  busy: boolean;
  fallbackLabel: string;
  defaultLabel: string;
  setDefaultLabel: string;
  editLabel: string;
  deleteLabel: string;
  onEdit: () => void;
  onSetDefault: () => void;
  onDelete: () => void;
}) {
  const styles = useStyles();
  const { rtlRow } = useI18n();
  const name = address.label || fallbackLabel;

  return (
    <View style={styles.card}>
      <View style={[styles.head, rtlRow]}>
        <Text variant="label" style={styles.name} numberOfLines={1}>{name}</Text>
        {/* One slot, opposite the name, on every card: the default address
            says so, any other offers the promotion. The default has nowhere to
            be promoted to, so it gets the pill and no control. */}
        {address.isDefault ? (
          <StatusPill label={defaultLabel} tone="success" />
        ) : (
          <Pressable
            accessibilityRole="button"
            accessibilityLabel={`${setDefaultLabel} — ${name}`}
            aria-disabled={busy}
            aria-busy={busy}
            disabled={busy}
            onPress={onSetDefault}
            hitSlop={HEAD_HIT_SLOP}
            style={({ pressed }) => [styles.promote, busy && styles.muted, pressed && styles.pressed]}
          >
            <Text variant="caption" tone="ember" numberOfLines={1}>{setDefaultLabel}</Text>
          </Pressable>
        )}
      </View>

      {/* The mandatory landmark is the thing a driver actually reads, so it is
          the body of the card rather than a footnote. */}
      {address.description ? (
        <Text variant="caption" tone="secondary" numberOfLines={3}>{address.description}</Text>
      ) : null}

      {/* The short address is a code, so it stays LTR even in Arabic. */}
      {address.nationalShortAddress ? (
        <Text variant="caption" tone="tertiary" align="ltr-start">{address.nationalShortAddress}</Text>
      ) : null}

      <View style={[styles.actions, rtlRow]}>
        <Button
          label={editLabel}
          variant="secondary"
          size="md"
          onPress={onEdit}
          disabled={busy}
          style={styles.action}
          accessibilityLabel={`${editLabel} — ${name}`}
        />
        <Button
          label={deleteLabel}
          variant="ghost"
          size="md"
          onPress={onDelete}
          disabled={busy}
          style={[styles.action, styles.remove]}
          accessibilityLabel={`${deleteLabel} — ${name}`}
        />
      </View>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  card: {
    gap: space.s2,
    padding: space.s4,
    borderRadius: radius.lg,
    borderCurve: 'continuous',
    borderWidth: 1,
    borderColor: colors.appLine,
    backgroundColor: colors.appSurface,
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: space.s3 },
  name: { flex: 1 },
  promote: { paddingVertical: space.s1 },
  muted: { opacity: 0.5 },
  pressed: { opacity: motion.pressedOpacity },
  // Two equal buttons on every card, default or not, so the list lines up.
  actions: { flexDirection: 'row', gap: space.s2, marginTop: space.s2 },
  action: { flex: 1 },
  // Quiet on purpose: this only opens the confirmation, and the red fill belongs
  // to the confirm button there. A filled red on every card outweighed Edit.
  remove: { borderWidth: 1.5, borderColor: colors.appLine },
}));
