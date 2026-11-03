import { useLocalSearchParams } from 'expo-router';

import { CategoryDetailScreen } from '@/features/insights';
import { PeriodEntries } from '@/features/ledger';

/** Flow 8 C: the category (Insights feature) with its entries (Ledger feature). */
export default function CategoryInsightRoute() {
  const { id, month } = useLocalSearchParams<{ id: string; month: string }>();
  return (
    <CategoryDetailScreen
      categoryId={id}
      month={month}
      renderEntries={(period, categoryIds) => (
        <PeriodEntries from={period.from} to={period.to} categoryIds={categoryIds} />
      )}
    />
  );
}
