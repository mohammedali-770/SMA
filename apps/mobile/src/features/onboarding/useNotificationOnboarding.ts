/**
 * Notifications after sign-in, in one place: what the tabs layout used to do
 * with two hooks, plus the consent screen that now stands in front of the OS.
 *
 *  - FIRST RUN (`useFirstRunPermissions`): once per device, the consent screen
 *    in PROMPT mode: orders and offers, or orders only. The OS prompt is raised
 *    only from one of those two buttons.
 *  - EVERY SIGN-IN (`usePushDeviceSync`): claims this device's push token for
 *    whoever just signed in, exactly as before, and reports the row it settled
 *    on.
 *  - THE NOTICE: if that row has offers on and this customer has not seen the
 *    consent text on this device, the same screen in NOTICE mode, once. Since
 *    offers became opt-IN (2026-11-18) a new registration has them off, so this
 *    is now only a row that already carried offers — registered under the
 *    earlier opt-out default, or switched on by its customer.
 *
 *  - THE OFFERS QUESTION: a customer whose device is registered with offers off
 *    and who never saw the first-run question (Android 12 and older, a shared
 *    phone, or an install of version 1.0) is asked once, in OFFERS mode.
 *
 * Offers stay opt-IN (CLAUDE.md §7): they are turned on only by a button that
 * names them. Every other path, silence included, leaves them off, and the
 * notice writes nothing at all.
 */
import { useCallback, useEffect, useMemo, useState } from 'react';

import {
  markConsentSeen, markOffersAnswered, readConsentSeen, readOffersAnswered,
} from '../notifications/consentNoticeStore';
import {
  shouldAskAboutOffers, shouldShowConsentNotice, type ConsentChoice,
} from '../notifications/notificationPolicy';
import { acceptOffersOnThisDevice } from '../notifications/pushRegistration';
import { usePushDeviceSync } from '../notifications/usePushDeviceSync';
import { useFirstRunPermissions } from './useFirstRunPermissions';

export type ConsentMode = 'prompt' | 'offers' | 'notice';

export interface NotificationConsent {
  mode: ConsentMode;
  /** The screen is on screen. Records that the customer has seen the text. */
  onShown: () => void;
  /** Prompt: orders AND offers, then the OS prompt. Offers: yes. Notice: "OK". */
  onAccept: () => void;
  /** Prompt only: orders without offers, then the OS prompt. */
  onOrdersOnly?: () => void;
  /** Prompt: "Not now", which asks nothing. Offers: no. Notice: the same as OK. */
  onDecline: () => void;
}

export function useNotificationOnboarding(
  signedIn: boolean,
  userId: string | null,
  lang: 'en' | 'ar',
): NotificationConsent | null {
  const firstRun = useFirstRunPermissions(signedIn, lang);
  const settled = usePushDeviceSync(signedIn, lang);
  const [owed, setOwed] = useState<'offers' | 'notice' | null>(null);

  useEffect(() => {
    if (!signedIn || !userId || settled === undefined) {
      setOwed(null);
      return;
    }
    let active = true;
    void Promise.all([readConsentSeen(userId), readOffersAnswered(userId)]).then(([seen, asked]) => {
      if (!active) return;
      if (shouldShowConsentNotice({ seen, device: settled })) setOwed('notice');
      else setOwed(shouldAskAboutOffers({ asked, device: settled }) ? 'offers' : null);
    });
    return () => {
      active = false;
    };
  }, [signedIn, userId, settled]);

  const markSeen = useCallback(() => {
    if (userId) void markConsentSeen(userId);
  }, [userId]);
  const markAnswered = useCallback(() => {
    if (userId) void markOffersAnswered(userId);
  }, [userId]);

  return useMemo((): NotificationConsent | null => {
    // Prompt mode first: it is the one that can still raise the OS prompt, and
    // it asks about offers itself.
    if (firstRun) {
      const allow = async (choice: ConsentChoice) => {
        const registered = await firstRun.allow(choice);
        // A yes that did not reach the server (offline, or the OS refused) is
        // left open, so the offers question can ask again once it can be kept.
        if (choice === 'orders_only' || registered) markAnswered();
      };
      return {
        mode: 'prompt',
        onShown: () => {
          firstRun.shown();
          markSeen();
        },
        onAccept: () => void allow('orders_and_offers'),
        onOrdersOnly: () => void allow('orders_only'),
        onDecline: () => {
          markAnswered();
          firstRun.close();
        },
      };
    }
    const close = () => setOwed(null);
    if (owed === 'offers') {
      const accept = async () => {
        close();
        try {
          if (await acceptOffersOnThisDevice(lang)) markAnswered();
        } catch {
          /* not saved: the question stays open for the next launch */
        }
      };
      return {
        mode: 'offers',
        onShown: markSeen,
        onAccept: () => void accept(),
        onDecline: () => {
          markAnswered();
          close();
        },
      };
    }
    if (owed === 'notice') {
      return { mode: 'notice', onShown: markSeen, onAccept: close, onDecline: close };
    }
    return null;
  }, [firstRun, owed, lang, markSeen, markAnswered]);
}
