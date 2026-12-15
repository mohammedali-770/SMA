import React from 'react';
import { View } from 'react-native';
import { Header } from '../../components/Header';
import { Screen } from '../../components/Screen';
import { space } from '../../design-system/generated/tokens';
import { NotificationSettings } from '../notifications/NotificationSettings';
import { useI18n } from '../../i18n/I18nProvider';
export function NotificationPreferencesScreen() {
  const { t } = useI18n();
  return (
    <Screen>
      <Header title={t('notificationsTitle')} showBack />
      <View style={{ padding: space.s4 }}>
        <NotificationSettings />
      </View>
    </Screen>
  );
}
