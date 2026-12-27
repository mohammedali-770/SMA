/** Opens the page a post-order message asks for (docs/ORDER_FOLLOW_UPS.md). */
import { Linking, Platform } from 'react-native';

import { orders } from '../../services/api';
import type { ExternalFollowUp } from '../notifications/notificationPolicy';
import { markReviewAsked } from '../onboarding/firstRunStore';

const STORE_REVIEW_URL =
  Platform.OS === 'ios'
    ? 'https://apps.apple.com/app/id6836319823?action=write-review'
    : 'https://play.google.com/store/apps/details?id=sa.com.spicymeal.app';

/** False when nothing opened, so the caller can show the order instead. */
export async function openExternalFollowUp(followUp: ExternalFollowUp): Promise<boolean> {
  try {
    const url = followUp.kind === 'rate_app' ? STORE_REVIEW_URL : await orders.reviewUrl(followUp.orderId);
    if (!url) return false;
    await Linking.openURL(url);
    // They have been to the store page: the in-app rating dialog must not ask again.
    if (followUp.kind === 'rate_app') await markReviewAsked();
    return true;
  } catch {
    return false;
  }
}
