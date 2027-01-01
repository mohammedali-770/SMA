/** Profile hub: personal info, loyalty, preferences, social links and support. */
import Constants from 'expo-constants';
import { router, useFocusEffect } from 'expo-router';
import React from 'react';
import { Alert, Linking, Platform, Pressable, ScrollView, View } from 'react-native';
import { AwardIcon, SignOutIcon } from '../../components/Icons';
import { InstagramIcon, SnapchatIcon, TikTokIcon, WhatsAppIcon } from '../../components/SocialIcons';
import { Screen } from '../../components/Screen';
import { hitTarget, radius, space } from '../../design-system/generated/tokens';
import { SelectableChip } from '../../design-system/ui/Chip';
import { columnStyles } from '../../design-system/ui/ContentColumn';
import { Notice } from '../../design-system/ui/Notice';
import { RowChevron } from '../../design-system/ui/RowChevron';
import { Text } from '../../design-system/ui/Text';
import { useI18n } from '../../i18n/I18nProvider';
import { whatsappLink } from '../../lib/supportContact';
import { catalog as catalogApi } from '../../services/api';
import { useAddressBook, useAuth, useCatalog } from '../../store';
import { SignInPrompt } from '../auth/SignInPrompt';
import { ConfirmDialog } from '../checkout/view/Dialog';
import { signOutFailureCopy, signOutFailureSurface } from '../auth/signOutFailure';
import { expiryNotice } from './loyaltyExpiry';
import { useTheme, type ThemePreference } from '../../theme/ThemeProvider';
import { makeStyles } from '../../theme/makeStyles';
import { EditableName } from './EditableName';
import { formatCount } from '../../design-system/generated/money';
/** The installed build's own number, so it is right after every release. */
const APP_VERSION = Constants.expoConfig?.version ?? '';
const APPEARANCE: ThemePreference[] = ['system', 'light', 'dark'];
// Official brand marks and the brand's own profiles. WhatsApp opens a chat with
// the number saved in the console's support settings (owner request 2026-12-28);
// this link, the broadcast channel, is used only while no usable number is saved.
const SOCIALS = [
  { key: 'instagram', label: 'Instagram', Icon: InstagramIcon, url: 'https://www.instagram.com/spicymeal/' },
  { key: 'snapchat', label: 'Snapchat', Icon: SnapchatIcon, url: 'https://snapchat.com/t/GcTKw0h0' },
  { key: 'tiktok', label: 'TikTok', Icon: TikTokIcon, url: 'https://www.tiktok.com/@spicymeal' },
  {
    key: 'whatsapp',
    label: 'WhatsApp',
    Icon: WhatsAppIcon,
    url: 'https://whatsapp.com/channel/0029VbCRe0y1noyzP6Ds3z0Q',
  },
] as const;
// Signing out deliberately does NOT deactivate this device's push row. A
// customer who signs out still has orders in flight, and silencing the device
// here meant push stayed dead after signing back in: the first-run permission
// flag is device-scoped and never re-raised, so nothing re-registered. The
// token is instead re-claimed at the next sign-in (usePushDeviceSync), which
// is also what hands a shared phone over to its new account. Account DELETION
// still deactivates — see DeleteAccountScreen.
export function ProfileScreen() {
  const { t, pick, lang, setLang, rtlRow } = useI18n();
  const { preference, setPreference, colors } = useTheme();
  const s = useStyles();
  const { profile, status, signOut } = useAuth();
  const addressBook = useAddressBook();
  const { loyalty, support } = useCatalog();
  const whatsappChat = support?.whatsappEnabled ? whatsappLink(support.whatsapp) : null;
  // THE MOUNT-TIME SNAPSHOT IS NOT GOOD ENOUGH FOR THIS ONE.
  //
  // `CatalogProvider` loads settings once and its foreground refresh covers
  // availability and branches only, so a session left open across an
  // administrator enabling expiry keeps reporting `expiryEnabled: false`
  // forever. The customer then loses points having been shown no warning —
  // which is precisely the notice this screen exists to give. Review found it
  // on #337; it is the same staleness class as the pickup-only re-read added
  // to checkout on #334, and it is fixed the same narrow way.
  //
  // Re-read on focus rather than subscribing: this is a screen the customer
  // opens occasionally, the answer changes about once a year, and a realtime
  // subscription for a date is far more machinery than the problem deserves.
  // A failed read keeps whatever is already on screen — never invent a date,
  // and never erase one because the network blinked.
  const [expiryOverride, setExpiryOverride] =
    React.useState<{ enabled: boolean; nextRunOn: string | null } | null>(null);
  useFocusEffect(
    React.useCallback(() => {
      let alive = true;
      void catalogApi.readLoyaltyExpiry().then((fresh) => {
        if (alive && fresh) setExpiryOverride(fresh);
      });
      return () => {
        alive = false;
      };
    }, []),
  );
  // Null unless expiry is on, a reset is scheduled AND this customer has points
  // to lose — see loyaltyExpiry.ts for why each of those stays silent.
  const expiresOn = expiryNotice({
    enabled: expiryOverride?.enabled ?? loyalty?.expiryEnabled ?? false,
    nextRunOn: expiryOverride ? expiryOverride.nextRunOn : loyalty?.expiryNextRunOn ?? null,
    points: profile?.loyaltyPoints ?? 0,
    lang,
  });
  // Signing out leaves the customer here, now as a guest: this screen re-renders
  // with the sign-in prompt and the menu stays browsable (App Store 5.1.1(v)).
  // It used to replace to /(auth)/login, which became a dead end once login
  // stopped being the only way in.
  // Shown inline on the web, where Alert.alert does nothing (F-DELTA-10-001).
  const [signOutFailed, setSignOutFailed] = React.useState(false);
  // Two steps (owner request 2027-01-01): signing back in costs a WhatsApp code.
  const [confirmingSignOut, setConfirmingSignOut] = React.useState(false);
  const confirmSignOut = async () => {
    setConfirmingSignOut(false);
    setSignOutFailed(false);
    try {
      await signOut();
    } catch {
      // The session is still stored when the server call fails, so stay signed in
      // and say so rather than showing the guest screen over a live session.
      const copy = signOutFailureCopy(pick);
      if (signOutFailureSurface(Platform.OS) === 'alert') Alert.alert(copy.title, copy.body);
      else setSignOutFailed(true);
    }
  };
  const signedIn = status === 'signed_in';
  const signedOut = status === 'signed_out';
  const addressCount = addressBook.addresses.length;
  const appearanceLabel = (v: ThemePreference) =>
    v === 'system' ? pick('System', 'النظام') : v === 'light' ? pick('Light', 'فاتح') : pick('Dark', 'داكن');
  const openUrl = (url?: string) => {
    if (url) void Linking.openURL(url).catch(() => {});
  };
  return (
    <Screen>
      <ScrollView contentContainerStyle={s.scroll} showsVerticalScrollIndicator={false}>
        <View style={[columnStyles.column, s.column]}>
          <Text variant="display" heading={1}>{t('profile')}</Text>
          {/* A guest has no name or points to show (guest browsing, App Store
              5.1.1(v)); they get the way in instead. Language, appearance,
              socials and the legal pages below stay usable either way. */}
          {signedOut ? (
            <SignInPrompt
              title={pick('Sign in to your account', 'سجّل الدخول إلى حسابك')}
              body={pick(
                'Manage your addresses, points and orders.',
                'أدِر عناوينك ونقاطك وطلباتك.',
              )}
              returnTo="/(tabs)/profile"
            />
          ) : (
            <>
              <EditableName />
              <View style={[s.card, s.loyalty, rtlRow]}>
                <View style={[s.loyaltyLabel, rtlRow]}>
                  <AwardIcon size={22} color={colors.saffron} />
                  <Text variant="heading" style={{ color: colors.amberInk }}>
                    {t('loyaltyPoints')}
                  </Text>
                </View>
                <Text variant="display" style={{ color: colors.amberInk }}>
                  {formatCount(profile?.loyaltyPoints ?? 0)}
                </Text>
              </View>
              {/* The balance is not allowed to vanish unannounced. Shown only when
                  there is genuinely something to lose on a genuinely scheduled
                  date. */}
              {expiresOn ? (
                <Text variant="caption" tone="secondary" style={s.expiry}>
                  {t('pointsExpireOn').replace('{date}', expiresOn)}
                </Text>
              ) : null}
            </>
          )}
          {/*
            Gated on AUTH, not on profile data — the same rule as the delete row
            below, and for the same reason. This read `{profile ? … : null}` until
            2026-09-03, which hid address management from a signed-in customer
            whose profile row is null. Nothing here needs a profile: `addressCount`
            comes from `useAddressBook()`, and AddressProvider loads the book from
            `status` and `userId` alone (AddressProvider.tsx:58). The destination is
            `AuthGate`-wrapped, and AuthGate itself gates on `status`, so it renders
            for exactly the states this condition admits.
          */}
          {signedIn ? (
            <MenuRow
              label={t('addrManage')}
              subtitle={addressCount === 0 ? t('addrEmptyTitle') : `${addressCount}`}
              onPress={() => router.push('/profile/addresses')}
            />
          ) : null}
          {/* Notification settings are per device AND per customer (push_devices
              is keyed by customer), so a guest has nothing here to set. */}
          {signedIn ? (
            <MenuRow
              label={t('notificationsTitle')}
              subtitle={pick('Order updates and offers', 'تحديثات الطلب والعروض')}
              onPress={() => router.push('/profile/notifications')}
            />
          ) : null}
          <Text variant="title" heading={2} style={s.sectionTitle}>
            {pick('Follow us', 'تابعنا')}
          </Text>
          <View style={[s.socialRow, rtlRow]}>
            {SOCIALS.map((x) => (
              <SocialButton key={x.key} label={x.label} icon={<x.Icon />} onPress={() => openUrl(x.key === 'whatsapp' ? (whatsappChat ?? x.url) : x.url)} />
            ))}
          </View>
          <Text variant="title" heading={2} style={s.sectionTitle}>
            {t('language')}
          </Text>
          <View style={s.langRow}>
            <SelectableChip
              label={t('english')}
              selected={lang === 'en'}
              onPress={() => setLang('en')}
              style={s.langChip}
            />
            <SelectableChip
              label={t('arabic')}
              selected={lang === 'ar'}
              onPress={() => setLang('ar')}
              style={s.langChip}
            />
          </View>
          <Text variant="title" heading={2} style={s.sectionTitle}>
            {pick('Appearance', 'المظهر')}
          </Text>
          <View style={s.appearanceRow}>
            {APPEARANCE.map((v) => (
              <SelectableChip
                key={v}
                label={appearanceLabel(v)}
                selected={preference === v}
                onPress={() => setPreference(v)}
                style={s.appearanceChip}
              />
            ))}
          </View>
          <Text variant="title" heading={2} style={s.sectionTitle}>
            {t('legalSupport')}
          </Text>
          <MenuRow
            label={pick('Policies, privacy & contact', 'السياسات والخصوصية والتواصل')}
            onPress={() => router.push('/legal')}
          />
          {signedIn ? (
            <Pressable
              onPress={() => setConfirmingSignOut(true)}
              accessibilityRole="button"
              accessibilityLabel={t('signOut')}
              style={({ pressed }) => [s.signOut, rtlRow, pressed && s.pressed]}
            >
              <SignOutIcon size={16} color={colors.dangerInk} />
              <Text variant="label" tone="danger">
                {t('signOut')}
              </Text>
            </Pressable>
          ) : null}
          {/*
            Quiet since 2026-12-28 (owner request): a text link under sign-out, not
            a full card. It stays on this screen, in plain words, with a full-size
            touch target; do not move it deeper or hide it.

            Apple 5.1.1(v) requires account deletion to be EASILY FOUND. Until this
            row existed the only route was Profile -> "Policies, privacy & contact"
            -> a network-fetched list of nine legal documents -> "Account & privacy"
            -> "Delete account": four taps, behind a loading state, under a heading
            that gives no hint deletion lives there. It links straight to
            `/account/delete`; the intermediate screen stays reachable from the
            legal list for anyone who arrives that way.

            GATED ON AUTHENTICATION, NOT ON PROFILE DATA, which is now the rule
            for BOTH menu rows on this screen. This comment once said the Addresses
            row guards on `profile` because it needs one to render the address
            count; it does not, and that row was corrected to match on 2026-09-03.
            `status === 'signed_in'` with `profile === null` is
            reachable three ways in AuthProvider: a `fetch_success` carrying an
            authoritative null (no profile row), the synchronous `signed_in` in
            `onChange` before the deferred fetch resolves, and retry exhaustion
            leaving the last known profile null. `/account/delete` is valid for that
            auth account in every one of those states, so guarding on `profile`
            would hide deletion from a signed-in user — the exact failure this row
            exists to fix.
          */}
          {status === 'signed_in' ? (
            <Pressable
              onPress={() => router.push('/account/delete')}
              accessibilityRole="button"
              style={({ pressed }) => [s.deleteAccount, pressed && s.pressed]}
            >
              <Text variant="caption" tone="secondary" style={s.deleteLabel}>
                {t('delAccount')}
              </Text>
            </Pressable>
          ) : null}
          {signedIn && signOutFailed ? (
            <Notice
              title={signOutFailureCopy(pick).title}
              action={signOutFailureCopy(pick).body}
            />
          ) : null}
          <Text variant="caption" tone="tertiary" align="center" style={s.version}>
            {pick(`Spicy Meal · v${APP_VERSION}`, `سبايسي ميل · الإصدار ${APP_VERSION}`)}
          </Text>
        </View>
      </ScrollView>
      <ConfirmDialog
        visible={confirmingSignOut}
        title={t('signOutTitle')}
        message={t('signOutBody')}
        confirmLabel={t('signOut')}
        cancelLabel={t('cancel')}
        onConfirm={() => { void confirmSignOut(); }}
        onCancel={() => setConfirmingSignOut(false)}
      />
    </Screen>
  );
}
function MenuRow({ label, subtitle, onPress }: { label: string; subtitle?: string; onPress: () => void }) {
  const { rtlRow } = useI18n();
  const s = useStyles();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      style={({ pressed }) => [s.card, s.menuRow, rtlRow, pressed && s.pressed]}
    >
      <View style={s.menuText}>
        <Text variant="body">{label}</Text>
        {subtitle ? (
          <Text variant="caption" tone="secondary">
            {subtitle}
          </Text>
        ) : null}
      </View>
      <RowChevron tone="ember" />
    </Pressable>
  );
}
function SocialButton({
  label,
  icon,
  onPress,
}: {
  label: string;
  icon: React.ReactNode;
  onPress: () => void;
}) {
  const s = useStyles();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="link"
      accessibilityLabel={label}
      style={({ pressed }) => [s.social, pressed && s.pressed]}
    >
      {icon}
      <Text variant="caption" align="center" numberOfLines={1}>
        {label}
      </Text>
    </Pressable>
  );
}
const useStyles = makeStyles((c) => ({
  // Tucked under the balance card rather than inside it: it qualifies the number
  // above, and putting it in the card would compete with the figure itself.
  expiry: { marginTop: -space.s2, paddingHorizontal: space.s1 },
  scroll: { padding: space.s4, paddingBottom: space.s6 * 2, alignItems: 'center' as const },
  column: { gap: space.s3 },
  card: {
    backgroundColor: c.appSurface,
    borderRadius: radius.lg,
    borderCurve: 'continuous' as const,
    borderWidth: 1,
    borderColor: c.appLine,
    padding: space.s4,
  },
  pressed: { opacity: 0.78 },
  loyalty: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    justifyContent: 'space-between' as const,
    backgroundColor: c.warnTint,
    borderColor: c.warnLine,
  },
  loyaltyLabel: { flexDirection: 'row' as const, alignItems: 'center' as const, gap: space.s2 },
  menuRow: {
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    justifyContent: 'space-between' as const,
    minHeight: 64,
    gap: space.s3,
  },
  menuText: { flex: 1, gap: 2 },
  sectionTitle: { marginTop: space.s2 },
  socialRow: { flexDirection: 'row' as const, gap: space.s2 },
  social: {
    flex: 1,
    minWidth: 0,
    minHeight: 72,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    gap: 6,
    borderRadius: radius.md,
    borderWidth: 1,
    borderColor: c.appLine,
    backgroundColor: c.appSurface,
  },
  langRow: { flexDirection: 'row' as const, gap: space.s2 },
  langChip: { flex: 1, minHeight: 44 },
  appearanceRow: { flexDirection: 'row' as const, gap: space.s2 },
  appearanceChip: { flex: 1, minHeight: 44, paddingHorizontal: space.s2 },
  signOut: {
    flexDirection: 'row' as const,
    alignSelf: 'center' as const,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    gap: space.s2,
    borderRadius: radius.pill,
    borderWidth: 1,
    borderColor: c.appLine,
    minHeight: hitTarget,
    paddingHorizontal: space.s5,
    marginTop: space.s4,
  },
  deleteAccount: {
    alignSelf: 'center' as const,
    justifyContent: 'center' as const,
    minHeight: hitTarget,
    paddingHorizontal: space.s4,
  },
  deleteLabel: { textDecorationLine: 'underline' as const },
  version: { marginTop: space.s2 },
}));
