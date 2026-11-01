import { useLocalSearchParams } from 'expo-router';

import { AccountDetailScreen } from '@/features/accounts';
import { AccountActivity } from '@/features/ledger';

/** Flow 5 C: the account screen (Accounts feature) with its activity (Ledger feature). */
export default function AccountRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <AccountDetailScreen accountId={id} activity={<AccountActivity accountId={id} />} />;
}
