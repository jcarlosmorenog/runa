import { useLocalSearchParams } from 'expo-router';

import { type PeriodKind, PeriodScreen } from '@/features/insights';
import { PeriodEntries } from '@/features/ledger';

/** Flow 8 C: a This month tile (Insights feature) with its entries by category (Ledger feature). */
export default function PeriodRoute() {
  const { month, kind } = useLocalSearchParams<{ month: string; kind: PeriodKind }>();
  return (
    <PeriodScreen
      month={month}
      kind={kind}
      renderEntries={(period, kinds) => (
        <PeriodEntries from={period.from} to={period.to} kinds={kinds} groupBy="category" />
      )}
    />
  );
}
