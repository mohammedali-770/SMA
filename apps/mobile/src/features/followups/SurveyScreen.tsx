/**
 * The survey after a customer's second message (docs/ORDER_FOLLOW_UPS.md): three
 * questions, one tap each, no typing. The server keeps the first answer, so an
 * order that was already answered gets the same thank-you.
 */
import { router } from 'expo-router';
import React, { useState } from 'react';
import { ScrollView, View } from 'react-native';

import { CheckCircleIcon } from '../../components/Icons';
import { Header } from '../../components/Header';
import { Screen } from '../../components/Screen';
import { hitTarget, radius, space } from '../../design-system/generated/tokens';
import { Button } from '../../design-system/ui/Button';
import { SelectableChip } from '../../design-system/ui/Chip';
import { columnStyles } from '../../design-system/ui/ContentColumn';
import { Notice } from '../../design-system/ui/Notice';
import { Text } from '../../design-system/ui/Text';
import { useI18n } from '../../i18n/I18nProvider';
import { failureMessage } from '../../lib/errors/reportFailure';
import { orders } from '../../services/api';
import { makeStyles } from '../../theme/makeStyles';
import { useThemeColors } from '../../theme/ThemeProvider';

const QUESTIONS = [
  { key: 'food', label: 'sv_food' },
  { key: 'speed', label: 'sv_speed' },
  { key: 'service', label: 'sv_service' },
] as const;
const ANSWERS = [
  { value: 3, label: 'sv_excellent' },
  { value: 2, label: 'sv_good' },
  { value: 1, label: 'sv_poor' },
] as const;
type Answers = Partial<Record<(typeof QUESTIONS)[number]['key'], number>>;

export function SurveyScreen({ orderId }: { orderId: string }) {
  const styles = useStyles();
  const colors = useThemeColors();
  const { t, rtlRow } = useI18n();
  const [answers, setAnswers] = useState<Answers>({});
  const [phase, setPhase] = useState<'form' | 'sending' | 'done'>('form');
  const [error, setError] = useState<string | null>(null);
  const { food, speed, service } = answers;
  const complete = food != null && speed != null && service != null;

  const send = async () => {
    if (!complete || phase !== 'form') return;
    setError(null);
    setPhase('sending');
    try {
      await orders.submitSurvey(orderId, { food, speed, service });
      setPhase('done');
    } catch (e) {
      setError(failureMessage(e, t, { subsystem: 'orders', op: 'submit_survey' }));
      setPhase('form');
    }
  };

  if (phase === 'done') {
    return (
      <Screen edges={['top', 'left', 'right', 'bottom']}>
        <View style={styles.done} accessibilityLiveRegion="polite">
          <CheckCircleIcon size={56} color={colors.mintInk} />
          <Text variant="title" align="center" heading={1}>
            {t('sv_thanks')}
          </Text>
          <Text variant="body" tone="secondary" align="center">
            {t('sv_thanks_body')}
          </Text>
        </View>
        <View style={styles.footer}>
          <View style={columnStyles.column}>
            <Button label={t('backToMenu')} onPress={() => router.dismissTo('/(tabs)')} variant="primary" />
          </View>
        </View>
      </Screen>
    );
  }

  return (
    <Screen edges={['top', 'left', 'right', 'bottom']}>
      <Header title={t('sv_title')} showBack />
      <ScrollView contentContainerStyle={styles.scroll} showsVerticalScrollIndicator={false}>
        <View style={[columnStyles.column, styles.questions]}>
          {QUESTIONS.map((q) => (
            <View key={q.key} style={styles.card}>
              <Text variant="heading" heading={2}>
                {t(q.label)}
              </Text>
              <View style={[styles.answers, rtlRow]}>
                {ANSWERS.map((a) => (
                  <SelectableChip
                    key={a.value}
                    label={t(a.label)}
                    selected={answers[q.key] === a.value}
                    onPress={() => setAnswers((prev) => ({ ...prev, [q.key]: a.value }))}
                    style={styles.answer}
                  />
                ))}
              </View>
            </View>
          ))}
          {error ? <Notice title={error} tone="blocking" /> : null}
        </View>
      </ScrollView>
      <View style={styles.footer}>
        <View style={columnStyles.column}>
          <Button
            label={t('sv_send')}
            onPress={() => {
              void send();
            }}
            disabled={!complete}
            loading={phase === 'sending'}
            variant="primary"
          />
        </View>
      </View>
    </Screen>
  );
}

const useStyles = makeStyles((colors) => ({
  scroll: { padding: space.s4, alignItems: 'center' as const },
  questions: { gap: space.s4 },
  card: {
    gap: space.s3,
    padding: space.s4,
    backgroundColor: colors.appSurface,
    borderWidth: 1,
    borderColor: colors.appLine,
    borderRadius: radius.lg,
    borderCurve: 'continuous' as const,
  },
  answers: { flexDirection: 'row' as const, gap: space.s2 },
  answer: { flex: 1, minHeight: hitTarget },
  footer: {
    padding: space.s4,
    borderTopWidth: 1,
    borderTopColor: colors.appLine,
    backgroundColor: colors.appSurface,
    alignItems: 'center' as const,
  },
  done: {
    flex: 1,
    alignItems: 'center' as const,
    justifyContent: 'center' as const,
    padding: space.s5,
    gap: space.s3,
  },
}));
