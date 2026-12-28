/**
 * The notification consent screen, in the three modes useNotificationOnboarding
 * decides between:
 *
 *  - PROMPT — before the OS notification prompt, which is raised only from one
 *    of its two Allow buttons: orders and offers, or orders only. Apple 4.5.4
 *    asks for consent language in the app's own UI before marketing push, and
 *    the OS dialog cannot carry it.
 *  - OFFERS — once, for a customer already registered for order updates whom
 *    nobody ever asked about offers (`shouldAskAboutOffers`).
 *  - NOTICE — once, where the OS never asks (Android 12 and older, or a second
 *    account on a phone someone else allowed), so offers never reach a customer
 *    who was not told about them. It writes nothing.
 *
 * Offers are opt-IN (2026-11-18), so each mode says only what is true where it
 * is shown. PROMPT and OFFERS turn offers on only through the button that names
 * them (owner request 2026-12-28: ask the customer the first time). NOTICE is
 * reached only by a device whose row really has offers on
 * (`shouldShowConsentNotice`), so it says they are on and where to turn them
 * off.
 *
 * It appears only on a tab and never over the order-type pop-up
 * (`consentScreenVisible`): both are native modals, and this one must never
 * cover checkout, a receipt or the branch picker.
 */
import { router, usePathname } from 'expo-router';
import React, { useEffect, useRef } from 'react';
import { Modal, View } from 'react-native';

import { radius, space } from '../../design-system/generated/tokens';
import { Button } from '../../design-system/ui/Button';
import { Text } from '../../design-system/ui/Text';
import { useI18n } from '../../i18n/I18nProvider';
import { makeStyles } from '../../theme/makeStyles';
import type { ConsentMode, NotificationConsent } from '../onboarding/useNotificationOnboarding';
import { consentScreenVisible } from './notificationPolicy';

const COPY = {
  prompt: {
    title: 'notifConsentTitle',
    body: 'notifConsentBody',
    accept: 'notifConsentAll',
    decline: 'notifConsentNotNow',
  },
  offers: {
    title: 'notifConsentOffersTitle',
    body: 'notifConsentOffersBody',
    accept: 'notifConsentOffersYes',
    decline: 'notifConsentOffersNo',
  },
  notice: {
    title: 'notifConsentNoticeTitle',
    body: 'notifConsentNoticeBody',
    accept: 'notifConsentOk',
    decline: 'notifConsentSettings',
  },
} as const;

export function NotificationConsentModal({
  consent,
  blocked,
}: {
  consent: NotificationConsent | null;
  blocked: boolean;
}) {
  const styles = useStyles();
  const { t } = useI18n();
  const pathname = usePathname();
  const visible = consent !== null && consentScreenVisible({ pathname, blocked });

  // Record "shown" once each time the screen is offered, when it is really on
  // screen — not when it was decided, which may be long before a tab is reached.
  // Reset when the offer ends, so the next one (perhaps for another customer on
  // the same phone) is recorded too.
  const shownMode = useRef<ConsentMode | null>(null);
  useEffect(() => {
    if (!consent) {
      shownMode.current = null;
      return;
    }
    if (!visible || shownMode.current === consent.mode) return;
    shownMode.current = consent.mode;
    consent.onShown();
  }, [visible, consent]);

  if (!visible || !consent) return null;

  const copy = COPY[consent.mode];
  const openSettings = () => {
    consent.onDecline();
    router.push('/profile/notifications');
  };

  return (
    <Modal visible transparent animationType="fade" onRequestClose={consent.onDecline}>
      <View style={styles.backdrop}>
        <View style={styles.card} accessibilityViewIsModal>
          <Text variant="title" align="center" accessibilityRole="header">
            {t(copy.title)}
          </Text>
          <Text variant="body" tone="secondary">
            {t(copy.body)}
          </Text>
          <View style={styles.actions}>
            <Button label={t(copy.accept)} onPress={consent.onAccept} />
            {consent.onOrdersOnly ? (
              <Button variant="secondary" label={t('notifConsentOrdersOnly')} onPress={consent.onOrdersOnly} />
            ) : null}
            <Button
              variant="ghost"
              label={t(copy.decline)}
              onPress={consent.mode === 'notice' ? openSettings : consent.onDecline}
            />
          </View>
        </View>
      </View>
    </Modal>
  );
}

const useStyles = makeStyles((colors) => ({
  backdrop: {
    flex: 1,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    padding: space.s4,
    backgroundColor: colors.scrim,
  },
  card: {
    width: '100%' as const,
    maxWidth: 430,
    gap: space.s3,
    padding: space.s5,
    borderRadius: radius.xl,
    borderCurve: 'continuous' as const,
    backgroundColor: colors.appSurface,
    borderWidth: 1,
    borderColor: colors.appLine,
  },
  actions: { gap: space.s2, marginTop: space.s2 },
}));
