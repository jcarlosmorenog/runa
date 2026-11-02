import { useLocalSearchParams } from 'expo-router';

import { LoanAmortizationScreen } from '@/features/accounts';

/** Flow 5 E · Amortization table. */
export default function AmortizationRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <LoanAmortizationScreen accountId={id} />;
}
