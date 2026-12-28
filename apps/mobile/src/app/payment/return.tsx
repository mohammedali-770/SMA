/**
 * payment/return — the in-app landing for the `spicymeal://payment/return` deep
 * link that the payment-return Edge Function bounces to (Moyasar's success_url
 * and back_url point at that function). The in-app payment WebView intercepts
 * the return before that page renders, so the app reaches this route only when
 * the deep link is opened from outside it — the return page reached in a
 * browser, say. Its whole job is to resolve that payment, including on a COLD
 * START, when the CheckoutScreen promise that would normally verify it is not
 * running.
 *
 * It trusts NOTHING from the redirect except a strict-UUID `session` (or legacy
 * `order`) id, seeds the shared, unit-tested recovery (recoverPendingSession),
 * and routes: a captured charge → its receipt; anything unresolved → back to
 * checkout, whose mount effect resumes the SAME charge (never a new one).
 *
 * The UUID guard and the routing are as before; the effect now records the
 * link's session only when nothing else is pending or the same session is (see
 * the session-flow comment in the effect).
 */
import { router, useLocalSearchParams } from 'expo-router';
import React, { useEffect, useRef } from 'react';
import { StyleSheet, View } from 'react-native';

import { color, space } from '../../design-system/generated/tokens';
import { Button } from '../../design-system/ui/Button';
import { Text } from '../../design-system/ui/Text';
import { useI18n } from '../../i18n/I18nProvider';
import { payments } from '../../services/api';
import {
  recoverPendingSession,
} from '../../features/checkout/pendingSession';
import { pendingSessionStoreFor } from '../../features/checkout/pendingSessionStore';
import { PaymentMotion } from '../../features/checkout/view/PaymentMotion';
import { useAuth, useCart } from '../../store';
import { makeStyles } from '../../theme/makeStyles';

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

/** First value of a possibly-array route param, validated as a UUID (else ''). */
function uuidParam(v: string | string[] | undefined): string {
  const s = Array.isArray(v) ? v[0] : v;
  return typeof s === 'string' && UUID_RE.test(s) ? s : '';
}

export default function PaymentReturnRoute() {
  const styles = useStyles();
  const params = useLocalSearchParams<{ session?: string; order?: string }>();
  const { pick } = useI18n();
  const cart = useCart();
  const { status, userId } = useAuth();
  const handled = useRef(false);
  const mounted = useRef(true);
  useEffect(() => () => { mounted.current = false; }, []);

  // Runs once, after the session is known: a cold start from the link renders
  // this route before auth has loaded, and the pointer is per account (H07).
  // `mounted` (not a per-run flag) guards the navigation, so a re-run of this
  // effect cannot cancel the one handling that already started.
  useEffect(() => {
    if (status === 'loading' || handled.current) return;
    handled.current = true;
    void (async () => {
      // Legacy order-first deep link: the order already exists server-side — just
      // open its receipt (verification lives on that flow's screen, not here).
      const orderId = uuidParam(params.order);
      if (orderId) { cart.clear(); router.replace(`/receipt/${orderId}`); return; }

      // Session flow: the deep-link session id is recorded only under the rule
      // below; when a different session is already pending, the link's id is
      // ignored and the shared recovery resolves the pending one.
      const sid = uuidParam(params.session);
      // A link may only (re)record the checkout this device already has pending,
      // or the first one. It must never REPLACE a different pending session: any
      // web page or app can open this custom-scheme link with any well-formed
      // id, and that would otherwise displace a real in-flight payment's pointer
      // (audit finding F-TA5-001).
      // The pointer is the signed-in account's own (audit H07); with nobody
      // signed in nothing is saved or recovered, and checkout asks for sign-in.
      const pending = pendingSessionStoreFor(userId);
      if (sid) {
        const existing = await pending.load();
        if (!existing || existing.sessionId === sid) await pending.save(sid, Date.now());
      }

      const rec = await recoverPendingSession({
        read: pending.load,
        verify: (id) => payments.verifySession(id),
        clear: pending.clear,
      });
      if (!mounted.current) return;
      if (rec.kind === 'receipt') { cart.clear(); router.replace(`/receipt/${rec.orderId}`); return; }
      // Unresolved (resume) or terminal (cleared/none): hand back to checkout. Its
      // mount effect resumes a still-pending charge and shows a cleared/none one
      // as a normal, retryable checkout — never opening a second charge here.
      router.replace('/checkout');
    })();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [status]);

  return (
    <View style={styles.root}>
      {/* The same motion as the payment page's loader (owner, 2026-12-28). */}
      <PaymentMotion size={1.25} />
      <Text variant="heading" align="center">
        {pick('Confirming your payment…', 'جارٍ تأكيد الدفع…')}
      </Text>
      {/* Money may have moved, so say so plainly rather than leaving a bare
          spinner: the customer must not read this screen as "nothing is
          happening" and start a second attempt elsewhere. */}
      <Text variant="body" tone="secondary" align="center">
        {pick(
          'Please keep the app open — this only takes a moment.',
          'يرجى إبقاء التطبيق مفتوحاً — لن يستغرق هذا سوى لحظات.',
        )}
      </Text>
      {/* Escape hatch if the redirect ever leaves us here longer than expected. */}
      <View style={styles.fallback}>
        <Button
          label={pick('Back to checkout', 'العودة إلى الدفع')}
          onPress={() => router.replace('/checkout')}
          variant="secondary"
        />
      </View>
    </View>
  );
}

const useStyles = makeStyles((colors) => ({
  root: {
    flex: 1, backgroundColor: colors.appBg,
    alignItems: 'center', justifyContent: 'center',
    padding: space.s5, gap: space.s4,
  },
  fallback: { marginTop: space.s5, alignSelf: 'stretch' },
}));
