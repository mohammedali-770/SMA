/**
 * Bottom tabs + mandatory fresh-session order-type popup.
 *
 * Open to guests (App Store 5.1.1(v)): a signed-out customer browses the menu
 * and chooses a pickup branch like anyone else. Delivery needs an account,
 * because addresses are saved to one, so a guest who picks it is asked to sign
 * in and comes back to delivery selection afterwards. Orders and Profile show
 * their own sign-in prompt.
 */
import { Redirect, router, Tabs, usePathname } from 'expo-router';
import React, { useEffect, useState } from 'react';
import { AppState } from 'react-native';

import { HomeIcon, PersonIcon, ReceiptIcon } from '../../components/Icons';
import { loginHref } from '../../features/auth/returnPath';
import { NotificationConsentModal } from '../../features/notifications/NotificationConsentModal';
import { useNotificationOnboarding } from '../../features/onboarding/useNotificationOnboarding';
import { LaunchOrderTypeModal } from '../../features/order/LaunchOrderTypeModal';
import { UpdateModal } from '../../features/update/UpdateModal';
import { useUpdateOffer } from '../../features/update/useUpdateOffer';
import { useI18n } from '../../i18n/I18nProvider';
import { accountDeletion } from '../../services/api';
import { useAuth, useCatalog, useOrderContext } from '../../store';
import { useThemeColors } from '../../theme/ThemeProvider';

export default function TabsLayout() {
  const colors = useThemeColors();
  const pathname = usePathname();
  const { status, userId } = useAuth();
  const { loading: catalogLoading, error: catalogError } = useCatalog();
  const orderCtx = useOrderContext();
  const { t, pick, lang } = useI18n();
  // Notifications after sign-in (useNotificationOnboarding): on the first run,
  // the consent screen before the OS prompt — never the OS prompt on its own;
  // on EVERY sign-in, the claim of this device's push token for the customer who
  // just signed in, the half of "notifications survive a sign-out" that a
  // one-shot first run cannot cover; and a one-time notice where the OS never
  // asks. Location is not asked here at all: it is asked where it is used.
  const consent = useNotificationOnboarding(status === 'signed_in', userId, lang);
  // A newer version in the store is said first, before the order-type pop-up
  // and the consent screen: native modals must never stack.
  const { checking: checkingUpdate, offer: updateOffer } = useUpdateOffer();
  const [deletionPending, setDeletionPending] = useState(false);

  useEffect(() => {
    if (status !== 'signed_in') { setDeletionPending(false); return; }
    let alive = true;
    const check = () => { accountDeletion.current().then((r) => { if (alive) setDeletionPending(!!r); }).catch(() => {}); };
    check();
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') check(); });
    return () => { alive = false; sub.remove(); };
  }, [status]);

  if (deletionPending) return <Redirect href="/account/delete" />;
  // Native Modal renders above the root stack, so it is shown only while a TAB
  // is the visible route. It used to be hidden on /select alone; with guests in
  // here it would otherwise cover the login screen a guest is sent to, and any
  // legal page opened from it. If the customer returns to the tabs without a
  // valid context, the popup appears again. It never appears while no branch is
  // open: there would be nothing to choose behind it (nothingOpen).
  const onTabRoute = pathname === '/' || pathname === '/orders' || pathname === '/profile';
  const updateFirst = checkingUpdate || updateOffer !== null;
  const requireOrderChoice =
    status !== 'loading' && orderCtx.ready && !catalogLoading && !catalogError && !orderCtx.valid && !orderCtx.browseOnly && onTabRoute;
  const chooseOrderType = (type: 'delivery' | 'pickup') => {
    if (type === 'delivery' && status !== 'signed_in') {
      router.push(loginHref('/select?type=delivery'));
      return;
    }
    router.push({ pathname: '/select', params: { type } });
  };

  return (
    <>
      <Tabs screenOptions={{ headerShown: false, tabBarActiveTintColor: colors.ember, tabBarInactiveTintColor: colors.appText2, tabBarStyle: { borderTopColor: colors.appLine, backgroundColor: colors.appSurface }, tabBarLabelStyle: { fontWeight: '700' } }}>
        <Tabs.Screen name="index" options={{ title: pick('Home', 'الرئيسية'), tabBarIcon: ({ color, size }) => <HomeIcon color={color} size={size} /> }} />
        <Tabs.Screen name="orders" options={{ title: t('orderHistory'), tabBarIcon: ({ color, size }) => <ReceiptIcon color={color} size={size} /> }} />
        <Tabs.Screen name="profile" options={{ title: t('profile'), tabBarIcon: ({ color, size }) => <PersonIcon color={color} size={size} /> }} />
      </Tabs>
      {updateOffer && onTabRoute ? <UpdateModal offer={updateOffer} /> : null}
      {requireOrderChoice && !updateFirst ? <LaunchOrderTypeModal onChoose={chooseOrderType} /> : null}
      {/* Never over the order-type pop-up, and only on a tab (consentScreenVisible). */}
      <NotificationConsentModal consent={consent} blocked={requireOrderChoice || updateFirst} />
    </>
  );
}
