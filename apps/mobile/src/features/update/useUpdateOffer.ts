/**
 * Checks once per launch whether the store has a newer version.
 *
 * `checking` holds the order-type pop-up back so the update message can come
 * first; two native modals must never stack. It is capped at CHECK_TIMEOUT_MS,
 * and the check runs beside the menu's own loading, so a slow or missing answer
 * costs the customer nothing: every failure means "no message this time".
 */
import AsyncStorage from '@react-native-async-storage/async-storage';
import Constants from 'expo-constants';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Linking, Platform } from 'react-native';

import {
  APP_VERSION_URL,
  publishedVersion,
  shouldOfferUpdate,
  STORE_URL,
  type Postponed,
} from './updatePolicy';

const CHECK_TIMEOUT_MS = 2_000;
const POSTPONED_KEY = 'spicymeal.update.postponed.v1';

async function readPostponed(): Promise<Postponed | null> {
  try {
    const raw = JSON.parse((await AsyncStorage.getItem(POSTPONED_KEY)) ?? 'null');
    return typeof raw?.version === 'string' && typeof raw?.at === 'number' ? raw : null;
  } catch {
    return null;
  }
}

async function findUpdate(signal: AbortSignal): Promise<string | null> {
  const response = await fetch(APP_VERSION_URL, { signal, cache: 'no-store' });
  if (!response.ok) return null;
  const latest = publishedVersion(await response.json(), Platform.OS);
  const postponed = await readPostponed();
  const current = Constants.expoConfig?.version;
  return shouldOfferUpdate({ latest, current, postponed, now: Date.now() }) ? latest : null;
}

export interface UpdateOffer {
  update: () => void;
  later: () => void;
}

export function useUpdateOffer(): { checking: boolean; offer: UpdateOffer | null } {
  const [checking, setChecking] = useState(Platform.OS !== 'web'); // the web app is always current
  const [version, setVersion] = useState<string | null>(null);

  useEffect(() => {
    if (Platform.OS === 'web') return;
    let done = false;
    const finish = (found: string | null) => {
      if (done) return;
      done = true;
      setVersion(found);
      setChecking(false);
    };
    const abort = new AbortController();
    const timer = setTimeout(() => {
      finish(null);
      abort.abort();
    }, CHECK_TIMEOUT_MS);
    findUpdate(abort.signal).then(finish, () => finish(null));
    return () => {
      done = true;
      clearTimeout(timer);
      abort.abort();
    };
  }, []);

  const update = useCallback(() => {
    setVersion(null);
    void Linking.openURL(STORE_URL[Platform.OS === 'ios' ? 'ios' : 'android']).catch(() => {});
  }, []);

  const later = useCallback(() => {
    if (version) {
      const postponed: Postponed = { version, at: Date.now() };
      void AsyncStorage.setItem(POSTPONED_KEY, JSON.stringify(postponed)).catch(() => {});
    }
    setVersion(null);
  }, [version]);

  const offer = useMemo(() => (version ? { update, later } : null), [version, update, later]);
  return { checking, offer };
}
