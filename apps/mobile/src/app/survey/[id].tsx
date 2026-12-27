import { useLocalSearchParams } from 'expo-router';
import React from 'react';

import { AuthGate } from '../../components/AuthGate';
import { SurveyScreen } from '../../features/followups/SurveyScreen';

export default function SurveyRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return (
    <AuthGate>
      <SurveyScreen orderId={String(id)} />
    </AuthGate>
  );
}
