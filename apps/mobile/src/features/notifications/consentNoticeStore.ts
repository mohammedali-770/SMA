/**
 * AsyncStorage side of the consent text: whether THIS customer has seen it on
 * THIS device, and whether they have answered the offers question. Kept apart from `notificationPolicy.ts` so the rule that reads
 * them (`shouldShowConsentNotice`, `shouldAskAboutOffers`) stays pure and unit-tested.
 *
 * Per customer, not per device, because a shared phone is the case the notice
 * exists for: the first customer's grant says nothing about whether the second
 * was ever told that this device's row has offers on.
 *
 * Reads fail SOFT, as `firstRunStore.ts` does: if storage is unreadable the
 * text counts as seen and the question as answered. Getting that backwards would raise the notice on every
 * launch, which is worse than missing it once; the offers switch itself stays in
 * Profile either way.
 */
import AsyncStorage from '@react-native-async-storage/async-storage';

const SEEN_PREFIX = 'spicymeal.notifConsent.seen.v1:';
// A key of its own: version 1.0 set the one above without ever asking about offers.
const OFFERS_ANSWERED_PREFIX = 'spicymeal.offersConsent.answered.v1:';

/** Never rejects. On any storage failure, reports the flag as already set. */
async function readFlag(key: string): Promise<boolean> {
  try {
    return (await AsyncStorage.getItem(key)) === '1';
  } catch {
    return true;
  }
}

async function setFlag(key: string): Promise<void> {
  try {
    await AsyncStorage.setItem(key, '1');
  } catch {
    /* best-effort */
  }
}

export const readConsentSeen = (userId: string) => readFlag(SEEN_PREFIX + userId);
export const markConsentSeen = (userId: string) => setFlag(SEEN_PREFIX + userId);
export const readOffersAnswered = (userId: string) => readFlag(OFFERS_ANSWERED_PREFIX + userId);
export const markOffersAnswered = (userId: string) => setFlag(OFFERS_ANSWERED_PREFIX + userId);
