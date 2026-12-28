import { readFileSync } from 'node:fs';

import { describe, expect, it } from 'vitest';

import { STRINGS } from '../../i18n/strings';
import {
  consentScreenVisible, DEFAULT_DEVICE_PREFS, FIRST_RUN_PREFS, offersAcceptedPrefs, shouldAskAboutOffers, deviceLangSyncPrefs, deviceShouldStayActive, enableFlowPlan,
  NOTIFICATION_FALLBACK_ROUTE, notificationResponseKey, PUSH_CLIENT_ENABLED, resolveNotificationRoute,
  shouldHandleResponse, shouldRegisterOnSignIn, shouldShowConsentNotice, toggleRequiresPermission,
} from './notificationPolicy';

const OID = 'a1b2c3d4-0000-4000-8000-000000000001';

describe('resolveNotificationRoute (allow-listed internal routes ONLY)', () => {
  it('order + valid uuid → that receipt', () => {
    expect(resolveNotificationRoute({ type: 'order', orderId: OID })).toBe(`/receipt/${OID}`);
  });
  it('order without a valid uuid → Orders tab', () => {
    expect(resolveNotificationRoute({ type: 'order' })).toBe('/(tabs)/orders');
    expect(resolveNotificationRoute({ type: 'order', orderId: 'not-a-uuid' })).toBe('/(tabs)/orders');
  });
  it('promo → home', () => {
    expect(resolveNotificationRoute({ type: 'promo' })).toBe(NOTIFICATION_FALLBACK_ROUTE);
  });
  it('a payload can NEVER navigate to an arbitrary/external target', () => {
    expect(resolveNotificationRoute({ type: 'order', orderId: '../../payment/checkout' })).toBe('/(tabs)/orders');
    expect(resolveNotificationRoute({ url: 'https://evil.example' })).toBe(NOTIFICATION_FALLBACK_ROUTE);
    expect(resolveNotificationRoute({ type: 'external', route: '/checkout' })).toBe(NOTIFICATION_FALLBACK_ROUTE);
    expect(resolveNotificationRoute('https://evil.example')).toBe(NOTIFICATION_FALLBACK_ROUTE);
    expect(resolveNotificationRoute(null)).toBe(NOTIFICATION_FALLBACK_ROUTE);
  });
});

describe('enableFlowPlan (Android channel MUST precede permission/token)', () => {
  it('orders the steps: channel → permission → token → register', () => {
    const plan = enableFlowPlan();
    expect(plan.indexOf('ensure_android_channel')).toBeLessThan(plan.indexOf('request_permission'));
    expect(plan.indexOf('request_permission')).toBeLessThan(plan.indexOf('get_token'));
    expect(plan.indexOf('get_token')).toBeLessThan(plan.indexOf('register_device'));
    expect(plan).toEqual(['ensure_android_channel', 'request_permission', 'get_token', 'register_device']);
  });
});

describe('exactly-once tap handling (cold start + listener see the SAME response)', () => {
  const response = { notification: { request: { identifier: 'notif-1', content: { data: { type: 'order', orderId: OID } } } }, actionIdentifier: 'default' };
  it('a response is handled exactly once', () => {
    const handled = new Set<string>();
    const key = notificationResponseKey(response);
    expect(shouldHandleResponse(handled, key)).toBe(true);
    expect(shouldHandleResponse(handled, key)).toBe(false); // duplicate ignored
  });
  it('distinct responses are handled independently', () => {
    const handled = new Set<string>();
    expect(shouldHandleResponse(handled, notificationResponseKey(response))).toBe(true);
    const other = { ...response, notification: { request: { identifier: 'notif-2' } } };
    expect(shouldHandleResponse(handled, notificationResponseKey(other))).toBe(true);
  });
  it('malformed responses still produce a stable key (no crash, safe fallback route)', () => {
    expect(notificationResponseKey(null)).toBe('unknown|default');
    expect(notificationResponseKey({})).toBe('unknown|default');
    // and their payloads resolve to the safe route, never an arbitrary target
    expect(resolveNotificationRoute(undefined)).toBe(NOTIFICATION_FALLBACK_ROUTE);
  });
});

describe('device preference defaults + lifecycle', () => {
  it('order updates default ON, offers default OFF — marketing is opt-in (owner decision 2026-11-18)', () => {
    expect(DEFAULT_DEVICE_PREFS).toEqual({ orderUpdatesEnabled: true, promosEnabled: false });
  });
  it('granting OS permission never enrols a device in offers', () => {
    // The PDPL reading in docs/OWNER_ACTIONS.md §44 item 6: marketing needs a
    // prior, separate consent, which is the Profile toggle — not the OS grant.
    // Pinned on its own so a revert to opt-out cannot hide inside a wider edit.
    expect(DEFAULT_DEVICE_PREFS.promosEnabled).toBe(false);
    // ...and a device registered with only the defaults still stays active,
    // so order updates keep arriving.
    expect(deviceShouldStayActive(DEFAULT_DEVICE_PREFS)).toBe(true);
  });
  it('device stays active while any channel is on; deactivates when both off', () => {
    expect(deviceShouldStayActive({ orderUpdatesEnabled: true, promosEnabled: false })).toBe(true);
    expect(deviceShouldStayActive({ orderUpdatesEnabled: false, promosEnabled: true })).toBe(true);
    expect(deviceShouldStayActive({ orderUpdatesEnabled: false, promosEnabled: false })).toBe(false);
  });
  it('OS permission is requested only on the off→on transition (clear context)', () => {
    const off = { orderUpdatesEnabled: false, promosEnabled: false };
    expect(toggleRequiresPermission(off, { orderUpdatesEnabled: true, promosEnabled: false })).toBe(true);
    expect(toggleRequiresPermission({ orderUpdatesEnabled: true, promosEnabled: false }, { orderUpdatesEnabled: true, promosEnabled: true })).toBe(false);
    expect(toggleRequiresPermission({ orderUpdatesEnabled: true, promosEnabled: true }, off)).toBe(false);
  });
});

/**
 * Deliberate tripwire, like the app.json coupling below — a source assertion,
 * because the behaviour it guards is the ABSENCE of a call and nothing else can
 * observe that.
 *
 * Sign-out used to call `deactivateThisDevice()`. Combined with a first-run
 * permission flag that is device-scoped and never re-raised, that left push
 * permanently dead after a single sign-out: the row went inactive and no path
 * ever re-registered it. Re-adding the call would silently restore that bug,
 * and no unit test of the pure rules would notice.
 *
 * Account DELETION still deactivates, in DeleteAccountScreen — that is a
 * different screen and deliberately unaffected.
 */
describe('sign-out must not silence the device (CLAUDE.md §7)', () => {
  const profileSource = readFileSync(
    new URL('../profile/ProfileScreen.tsx', import.meta.url),
    'utf8',
  );

  it('ProfileScreen never deactivates the push device on sign-out', () => {
    expect(profileSource).not.toContain('deactivateThisDevice');
  });

  it('the account-deletion screen still does deactivate', () => {
    const deleteSource = readFileSync(
      new URL('../account/DeleteAccountScreen.tsx', import.meta.url),
      'utf8',
    );
    expect(deleteSource).toContain('deactivateThisDevice');
  });
});

describe('shouldRegisterOnSignIn — surviving sign-out, and shared phones', () => {
  it('claims the device on a DEFINITE absence of a row for this token', () => {
    // Either a never-registered device, or a token still owned by a PREVIOUS
    // account on a shared phone. Registering reassigns it to the caller.
    expect(shouldRegisterOnSignIn({ permissionGranted: true, lookup: 'absent' })).toBe(true);
  });
  it('never registers without OS permission, and never prompts for it here', () => {
    expect(shouldRegisterOnSignIn({ permissionGranted: false, lookup: 'absent' })).toBe(false);
    expect(shouldRegisterOnSignIn({ permissionGranted: false, lookup: 'found' })).toBe(false);
    expect(shouldRegisterOnSignIn({ permissionGranted: false, lookup: 'indeterminate' })).toBe(false);
  });
  it('leaves a row of my own alone — active or deliberately switched off', () => {
    // "To stop notifications the customer turns them off" only holds if the
    // next sign-in respects that, so 'found' never triggers a write either way.
    expect(shouldRegisterOnSignIn({ permissionGranted: true, lookup: 'found' })).toBe(false);
  });
  it('does NOT treat a failed lookup as an absent row', () => {
    // The P1 this guards: pushDevices.mine() throws on a PostgREST error and
    // the token fetch can fail offline. If that collapsed into "absent", a
    // dropped request would reactivate a silenced device and flip promotions
    // back on. Only a definite absence may cause a write.
    expect(shouldRegisterOnSignIn({ permissionGranted: true, lookup: 'indeterminate' })).toBe(false);
  });
});

describe('deviceLangSyncPrefs — the server language follows the app, preferences never move (F-X08-001)', () => {
  const row = (over: Partial<{
    lang: 'en' | 'ar'; is_active: boolean; order_updates_enabled: boolean; promos_enabled: boolean;
  }> = {}) => ({
    lang: 'en' as 'en' | 'ar', is_active: true, order_updates_enabled: true, promos_enabled: false, ...over,
  });

  it('a stored language that differs from the app asks for a write', () => {
    expect(deviceLangSyncPrefs({ lang: 'ar', device: row({ lang: 'en' }) })).not.toBeNull();
    expect(deviceLangSyncPrefs({ lang: 'en', device: row({ lang: 'ar' }) })).not.toBeNull();
  });

  it('passes the STORED preferences through, whatever they are', () => {
    expect(deviceLangSyncPrefs({
      lang: 'ar', device: row({ order_updates_enabled: true, promos_enabled: true }),
    })).toEqual({ orderUpdatesEnabled: true, promosEnabled: true });
    expect(deviceLangSyncPrefs({
      lang: 'ar', device: row({ order_updates_enabled: false, promos_enabled: true }),
    })).toEqual({ orderUpdatesEnabled: false, promosEnabled: true });
    expect(deviceLangSyncPrefs({
      lang: 'ar', device: row({ order_updates_enabled: true, promos_enabled: false }),
    })).toEqual({ orderUpdatesEnabled: true, promosEnabled: false });
  });

  it('never re-defaults: a customer with offers ON keeps them, one with order updates OFF keeps that', () => {
    const on = deviceLangSyncPrefs({ lang: 'ar', device: row({ promos_enabled: true }) });
    expect(on?.promosEnabled).toBe(true);
    expect(on).not.toEqual(DEFAULT_DEVICE_PREFS);
    const off = deviceLangSyncPrefs({
      lang: 'ar', device: row({ order_updates_enabled: false, promos_enabled: true }),
    });
    expect(off?.orderUpdatesEnabled).toBe(false);
  });

  it('writes nothing when the language already matches', () => {
    expect(deviceLangSyncPrefs({ lang: 'en', device: row({ lang: 'en' }) })).toBeNull();
    expect(deviceLangSyncPrefs({ lang: 'ar', device: row({ lang: 'ar', promos_enabled: true }) })).toBeNull();
  });

  it('leaves a deliberately silenced (inactive) row alone: registering would reactivate it', () => {
    expect(deviceLangSyncPrefs({
      lang: 'ar', device: row({ is_active: false, order_updates_enabled: false, promos_enabled: false }),
    })).toBeNull();
  });

  it('writes nothing without a row', () => {
    expect(deviceLangSyncPrefs({ lang: 'ar', device: null })).toBeNull();
    expect(deviceLangSyncPrefs({ lang: 'ar', device: undefined })).toBeNull();
  });
});

describe('shouldShowConsentNotice — offers never reach a customer who was not told', () => {
  const offersOn = { is_active: true, promos_enabled: true };

  it('shows once where this device is registered for me with offers on and I have not seen the text', () => {
    // Since offers became opt-in a NEW registration has them off, so this is a
    // row that already carried offers: registered under the earlier opt-out
    // default (Android 12 and older, or a shared phone, where the OS never
    // asked and nobody would otherwise have said so), or switched on by me.
    expect(shouldShowConsentNotice({ seen: false, device: offersOn })).toBe(true);
  });

  it('never twice', () => {
    expect(shouldShowConsentNotice({ seen: true, device: offersOn })).toBe(false);
  });

  it('not when nothing is registered here, or the claim has not settled', () => {
    expect(shouldShowConsentNotice({ seen: false, device: null })).toBe(false);
    expect(shouldShowConsentNotice({ seen: false, device: undefined })).toBe(false);
  });

  it('not when offers are already off — there is nothing to disclose', () => {
    expect(shouldShowConsentNotice({ seen: false, device: { is_active: true, promos_enabled: false } })).toBe(false);
  });

  it('never for a device registered with the defaults — opt-in leaves nothing to disclose', () => {
    // A new Android 12-and-older claim registers exactly DEFAULT_DEVICE_PREFS.
    const device = { is_active: true, promos_enabled: DEFAULT_DEVICE_PREFS.promosEnabled };
    expect(shouldShowConsentNotice({ seen: false, device })).toBe(false);
  });

  it('not when the device is switched off', () => {
    expect(shouldShowConsentNotice({ seen: false, device: { is_active: false, promos_enabled: true } })).toBe(false);
  });
});

describe('shouldAskAboutOffers — everyone is asked once, and nobody twice', () => {
  const offersOff = { is_active: true, promos_enabled: false };

  it('asks a customer registered with the defaults who was never asked', () => {
    // Android 12 and older, a shared phone, or an install of version 1.0.
    expect(shouldAskAboutOffers({ asked: false, device: offersOff })).toBe(true);
  });

  it('never again after an answer', () => {
    expect(shouldAskAboutOffers({ asked: true, device: offersOff })).toBe(false);
  });

  it('not when offers are on, the device is silenced, or nothing is registered', () => {
    expect(shouldAskAboutOffers({ asked: false, device: { is_active: true, promos_enabled: true } })).toBe(false);
    expect(shouldAskAboutOffers({ asked: false, device: { is_active: false, promos_enabled: false } })).toBe(false);
    expect(shouldAskAboutOffers({ asked: false, device: null })).toBe(false);
    expect(shouldAskAboutOffers({ asked: false, device: undefined })).toBe(false);
  });

  it('never owes the question and the notice for the same row', () => {
    for (const is_active of [true, false]) for (const promos_enabled of [true, false]) {
      const device = { is_active, promos_enabled };
      expect(shouldAskAboutOffers({ asked: false, device }) && shouldShowConsentNotice({ seen: false, device })).toBe(false);
    }
  });
});

describe('what an answer about offers writes', () => {
  it('only the button that names offers turns them on', () => {
    expect(FIRST_RUN_PREFS.orders_and_offers).toEqual({ orderUpdatesEnabled: true, promosEnabled: true });
    expect(FIRST_RUN_PREFS.orders_only).toEqual({ orderUpdatesEnabled: true, promosEnabled: false });
  });

  it('a later yes keeps the stored order-updates choice', () => {
    expect(offersAcceptedPrefs({ is_active: true, order_updates_enabled: true }))
      .toEqual({ orderUpdatesEnabled: true, promosEnabled: true });
    expect(offersAcceptedPrefs({ is_active: true, order_updates_enabled: false }))
      .toEqual({ orderUpdatesEnabled: false, promosEnabled: true });
  });

  it('and never reactivates a silenced device or invents a row', () => {
    expect(offersAcceptedPrefs({ is_active: false, order_updates_enabled: true })).toBeNull();
    expect(offersAcceptedPrefs(null)).toBeNull();
    expect(offersAcceptedPrefs(undefined)).toBeNull();
  });
});

describe('consentScreenVisible — on a tab, never over anything the customer came for', () => {
  it.each(['/', '/orders', '/profile'])('shows on the %s tab', (pathname) => {
    expect(consentScreenVisible({ pathname, blocked: false })).toBe(true);
  });

  it.each(['/checkout', '/cart', '/select', '/receipt/a1b2c3d4-0000-4000-8000-000000000001', '/profile/notifications', '/login'])(
    'never over %s',
    (pathname) => {
      expect(consentScreenVisible({ pathname, blocked: false })).toBe(false);
    },
  );

  it('never over the order-type pop-up — two native modals do not stack reliably on iOS', () => {
    expect(consentScreenVisible({ pathname: '/', blocked: true })).toBe(false);
  });
});

/**
 * Deliberate tripwire, not a behavioural assertion.
 *
 * The rule this guards is a COUPLING, not a value: the app may only ask a
 * customer for OS notification permission when the binary it ships in can
 * actually receive a notification. An iOS denial is sticky
 * (`canAskAgain: false`), so a prompt raised by a build with no push
 * entitlement permanently costs us that customer's opt-in — and a
 * declared-but-undeliverable capability is a store-review question we cannot
 * answer.
 *
 * Push was enabled by explicit owner approval on 2026-08-17 (CLAUDE.md §5),
 * with EAS credentials in place for both platforms. So instead of pinning the
 * constant to a literal, this asserts the invariant that made enabling it safe:
 * whenever the client gate is open, apps/mobile/app.json MUST carry the native
 * push configuration. Flipping either side alone fails here.
 */
describe('push client gate ↔ native config coupling (CLAUDE.md §7)', () => {
  // Read the REAL manifest — a stub would defeat the point of the tripwire.
  const appJson = JSON.parse(
    readFileSync(new URL('../../../app.json', import.meta.url), 'utf8'),
  ) as {
    expo: {
      plugins?: (string | [string, Record<string, unknown>])[];
      android?: { googleServicesFile?: string; permissions?: string[] };
    };
  };
  const pluginName = (p: string | [string, Record<string, unknown>]) => (Array.isArray(p) ? p[0] : p);
  const hasNotificationsPlugin = (appJson.expo.plugins ?? []).some(
    (p) => pluginName(p) === 'expo-notifications',
  );

  it('ships the expo-notifications plugin whenever the client gate is open', () => {
    // The plugin is what puts the iOS `aps-environment` entitlement and the
    // Android notification channel into the binary. Without it the permission
    // prompt would be asking for something the build cannot honour.
    if (PUSH_CLIENT_ENABLED) expect(hasNotificationsPlugin).toBe(true);
    else expect(hasNotificationsPlugin).toBe(false);
  });

  it('points Android at google-services.json whenever the client gate is open', () => {
    // FCM V1 needs the Firebase config in the build; without it Android
    // registers no token and every send silently targets nobody.
    if (!PUSH_CLIENT_ENABLED) return;
    expect(appJson.expo.android?.googleServicesFile).toBe('./google-services.json');
    expect(appJson.expo.android?.permissions ?? []).toContain('POST_NOTIFICATIONS');
  });

  it('documents what enabling push does NOT unlock', () => {
    // Reminder for whoever reads this next: the client gate only lets a
    // customer OPT IN and register a device. Delivery is separately gated by
    // the server master flag (integration_settings provider_type='push',
    // provider 'expo', enabled=true), re-checked by push-dispatch on every
    // action. Opening this gate cannot by itself send a notification, and
    // enabling the server flag is its own owner-approval-gated step
    // (CLAUDE.md §5).
    expect(typeof PUSH_CLIENT_ENABLED).toBe('boolean');
  });
});

describe('consent copy matches the opt-in model', () => {
  // The prompt asks, so it must offer orders without offers, name offers on the
  // button that turns them on, and never say they are already on. The notice is
  // shown only for a row that HAS offers on, so it says they are.
  it.each(['en', 'ar'] as const)('%s: the prompt and the Profile subtitle do not say offers are on', (lang) => {
    const s = STRINGS[lang];
    if (lang === 'en') {
      expect(s.notifConsentBody).toContain('If you like, we can also send you our offers');
      expect(s.notifConsentBody).not.toMatch(/we’ll (also )?send|turn offers off/i);
      expect(s.notifConsentAll).toMatch(/offers/i);
      expect(s.notifConsentOrdersOnly).toMatch(/only/i);
      expect(s.notifConsentOffersYes).toMatch(/offers/i);
      expect(s.notifPromosSub).not.toMatch(/on by default/i);
      expect(s.notifConsentNoticeBody).toContain('send occasional offers');
    } else {
      expect(s.notifConsentBody).toContain('وإذا حبيت نرسل لك عروضنا');
      expect(s.notifConsentBody).not.toContain('وسنرسل لك أيضاً');
      expect(s.notifConsentAll).toContain('العروض');
      expect(s.notifConsentOrdersOnly).toContain('فقط');
      expect(s.notifConsentOffersYes).toContain('العروض');
      expect(s.notifPromosSub).not.toContain('مفعّلة تلقائياً');
    }
  });
});
