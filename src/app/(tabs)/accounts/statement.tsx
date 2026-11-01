import { useLocalSearchParams } from 'expo-router';

import { StatementScreen } from '@/features/accounts';
import { StatementEntries } from '@/features/ledger';

/** Flow 5 D · Statement detail: the Accounts screen with its entries (Ledger feature). */
export default function StatementRoute() {
  const { id, closed } = useLocalSearchParams<{ id: string; closed: string }>();
  return (
    <StatementScreen
      accountId={id}
      closedOn={closed}
      entries={(statement) => <StatementEntries accountId={id} statement={statement} />}
    />
  );
}
