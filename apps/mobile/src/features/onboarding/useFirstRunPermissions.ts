/**
 * The first run after sign-in, once per device: OFFERS the notification consent
 * screen. It never raises an OS dialog on its own.
 *
 * WHAT CHANGED, AND WHY (2026-11-10). This used to raise the OS notification
 * prompt and then the OS location prompt straight away, with no in-app screen
 * in front of either — both on top of the order-type pop-up. Both asked before
 * telling the customer why:
 *
 *  - Notifications. Marketing was opt-out then (DEFAULT_DEVICE_PREFS, CLAUDE.md
 *    §7), so granting the OS prompt also turned offers on — which the OS dialog
 *    has no way to say. Apple 4.5.4 wants that said in the app's own UI first.
 *    Since 2026-11-18 offers are opt-IN, and since 2026-12-28 the screen asks
 *    about them: "orders and offers" or "orders only". The OS prompt follows
 *    only from one of those two buttons (`allow`), and the grant registers what
 *    that button said. "Not now" asks nothing; the Profile toggles stay the way
 *    in later.
 *  - Location is no longer asked here at all. It is asked where it is used:
 *    the pickup tab (nearest branches) and "Use my location" on the delivery
 *    map. Google Play expects a permission to be requested in that context.
 *
 * ONE-SHOT, and it must stay that way on iOS: a notification denial there is
 * permanent (`canAskAgain: false`). The storage key is UNCHANGED on purpose, so
 * every customer who already went through first run is never asked again.
 *
 * The flag is written when the screen is actually SHOWN (`shown`), not when it
 * is decided. The screen waits for a calm moment — a tab, with no order-type
 * pop-up up (`consentScreenVisible`) — that may not come this session; nothing
 * is asked before then, so offering it again on the next launch costs nothing.
 * When there is nothing to ask, the flag is written at once, as before.
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';

import { FIRST_RUN_PREFS, PUSH_CLIENT_ENABLED, type ConsentChoice } from '../notifications/notificationPolicy';
import {
  ensureAndroidChannel,
  ensureNotificationPermission,
  hasNotificationPermission,
  readNotificationPermission,
  registerThisDevice,
} from '../notifications/pushRegistration';
import { firstRunNotificationStep, shouldRegisterOnFirstRun, shouldRequestFirstRunPermissions } from './firstRun';
import { markPermissionsRequested, readFirstRun } from './firstRunStore';

export interface FirstRunConsentOffer {
  /** The consent screen is on screen: spends this device's first run. */
  shown: () => void;
  /**
   * The customer tapped one of the two Allow buttons: raise the OS prompt, and
   * register that choice on a grant. True when it was registered.
   */
  allow: (choice: ConsentChoice) => Promise<boolean>;
  /** The customer chose "Not now": withdraw the offer, asking nothing. */
  close: () => void;
}

/** A permission that cannot be read is treated as one there is nothing to ask about. */
const UNREADABLE = { granted: true, canAskAgain: false };

export function useFirstRunPermissions(signedIn: boolean, lang: 'en' | 'ar'): FirstRunConsentOffer | null {
  // Guards against a second run from a re-render while the first is still in
  // flight — the storage flag alone is written asynchronously.
  const started = useRef(false);
  const [offered, setOffered] = useState(false);

  useEffect(() => {
    if (!signedIn) {
      setOffered(false);
      return;
    }
    if (started.current) return;
    started.current = true;

    void (async () => {
      // THE ANDROID CHANNEL, ON EVERY SIGNED-IN LAUNCH — never behind Allow.
      // push-dispatch sends every notification on channel 'default', and Expo
      // does not display a notification whose channel does not exist. On
      // Android 12 and older the permission is granted from install, so there
      // is no consent prompt and Allow is never tapped — but the sign-in claim
      // still registers the device. Creating the channel only inside `allow`
      // would leave those customers registered, with both switches on, and
      // shown nothing (review finding on #425). Idempotent, a no-op on iOS, and
      // on Android 13+ it does not raise the permission prompt for an app
      // targeting SDK 33 or later.
      if (PUSH_CLIENT_ENABLED) {
        try {
          await ensureAndroidChannel();
        } catch {
          /* a notification channel must never break app start */
        }
      }

      const state = await readFirstRun();
      if (!shouldRequestFirstRunPermissions(state, signedIn)) return;

      let permission = UNREADABLE;
      try {
        permission = await readNotificationPermission();
      } catch {
        /* a permission check must never break app start */
      }
      const step = firstRunNotificationStep({ state, signedIn, pushEnabled: PUSH_CLIENT_ENABLED, permission });
      if (step === 'offer_consent') setOffered(true);
      else await markPermissionsRequested(); // nothing honest to ask: spend the first run now
    })();
  }, [signedIn]);

  const shown = useCallback(() => {
    void markPermissionsRequested();
  }, []);

  const allow = useCallback(async (choice: ConsentChoice): Promise<boolean> => {
    setOffered(false);
    try {
      // The Android channel must exist before the prompt (enableFlowPlan). The
      // launch above already created it; this repeats it in case that failed.
      await ensureAndroidChannel();

      // ONLY register when the customer grants permission ON THIS RUN.
      //
      // The screen can wait a while for a calm moment, so this is checked again
      // now rather than trusted from when the screen was offered. A grant that
      // arrived some other way meanwhile — a Profile toggle, or the OS Settings
      // app — came with a choice of its own, and `register_push_device` upserts
      // `is_active = true` along with both preference columns
      // (20260714090000_push_notifications.sql:157): registering here would
      // overwrite that choice. First run is for ASKING someone who has not been
      // asked, never for restating an answer already given.
      if (!shouldRegisterOnFirstRun(await hasNotificationPermission())) return false;

      if (!(await ensureNotificationPermission())) return false;
      // Exactly what the tapped button said: offers are on only behind the one
      // that names them (FIRST_RUN_PREFS; CLAUDE.md section 7).
      return (await registerThisDevice(lang, FIRST_RUN_PREFS[choice])) !== null;
    } catch {
      return false; // a permission prompt must never break the app
    }
  }, [lang]);

  const close = useCallback(() => setOffered(false), []);

  return useMemo(() => (offered ? { shown, allow, close } : null), [offered, shown, allow, close]);
}
