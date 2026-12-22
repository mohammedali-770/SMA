/**
 * What the payment tracker has to say, on Home and Orders. Draws nothing while
 * there is nothing to say. It never offers to pay: a payment being processed
 * must not be made twice, and one that ended is retried from the cart.
 */
import { router } from 'expo-router';
import React from 'react';
import { View } from 'react-native';

import { space } from '../../../design-system/generated/tokens';
import { Button } from '../../../design-system/ui/Button';
import { columnStyles } from '../../../design-system/ui/ContentColumn';
import { Notice } from '../../../design-system/ui/Notice';
import { useI18n } from '../../../i18n/I18nProvider';
import { makeStyles } from '../../../theme/makeStyles';
import { usePaymentTracker } from '../PaymentTrackerProvider';

export function PaymentStatusNotice() {
  const { notice, dismiss } = usePaymentTracker();
  const { t, rtlRow } = useI18n();
  const styles = useStyles();
  if (notice.kind === 'idle') return null;
  return (
    <View style={styles.wrap}>
      <View style={[columnStyles.column, styles.stack]}>
        {notice.kind === 'processing' ? (
          <Notice tone="info" title={t('payProcessingTitle')} action={t('payProcessingBody')} />
        ) : notice.kind === 'paid' ? (
          <>
            <Notice tone="success" title={t('payConfirmedTitle')} action={t('payConfirmedBody')} />
            <View style={[styles.actions, rtlRow]}>
              <Button
                label={t('payViewOrder')}
                onPress={() => {
                  dismiss();
                  router.push(`/receipt/${notice.orderId}`);
                }}
                variant="primary"
                style={styles.action}
              />
              <Button label={t('close')} onPress={dismiss} variant="ghost" style={styles.action} />
            </View>
          </>
        ) : (
          <>
            <Notice tone="warning" title={t('payTitle')} action={t(notice.messageKey)} />
            <Button label={t('close')} onPress={dismiss} variant="ghost" />
          </>
        )}
      </View>
    </View>
  );
}

const useStyles = makeStyles(() => ({
  wrap: { paddingHorizontal: space.s4, paddingVertical: space.s2, alignItems: 'center' as const },
  stack: { gap: space.s2 },
  actions: { flexDirection: 'row' as const, gap: space.s2 },
  action: { flex: 1 },
}));
