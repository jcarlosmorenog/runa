import { router, useLocalSearchParams } from 'expo-router';

import { CodeScreen } from '@/features/setup';

/** Flow 1 · 2 → 3 Restoring (no way back to sign-in after a valid code). */
export default function CodeRoute() {
  const { email } = useLocalSearchParams<{ email: string }>();
  return (
    <CodeScreen
      email={email}
      onVerified={() => router.replace('/sign-in/restoring')}
      onChangeEmail={() => router.back()}
    />
  );
}
