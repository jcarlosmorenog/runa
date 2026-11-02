import { useLocalSearchParams } from 'expo-router';

import { MsiPlanScreen } from '@/features/accounts';

/** Flow 5 D · MSI plan detail. */
export default function MsiPlanRoute() {
  const { id, tx } = useLocalSearchParams<{ id: string; tx: string }>();
  return <MsiPlanScreen accountId={id} transactionId={tx} />;
}
