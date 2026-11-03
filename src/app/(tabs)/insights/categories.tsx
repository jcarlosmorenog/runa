import { useLocalSearchParams } from 'expo-router';

import { AllCategoriesScreen } from '@/features/insights';

export default function AllCategoriesRoute() {
  const { month, type } = useLocalSearchParams<{ month: string; type: 'expense' | 'income' }>();
  return <AllCategoriesScreen month={month} type={type ?? 'expense'} />;
}
