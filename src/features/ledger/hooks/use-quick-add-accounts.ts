import { useServices } from '@/di';
import type { AccountBalance } from '@/domain/ports';
import { useObservable } from '@/shared/use-observable';

import { useLedgerStore } from '../state/ledger-store';

/** Account types quick add offers (Flow 2 B, Flow 3 rules: Cash & Bank, Credit cards). */
const QUICK_ADD_TYPES = new Set(['cash', 'bank', 'credit_card']);

/** The accounts quick add can use, and the chosen (or default) first account. */
export function useQuickAddAccounts() {
  const { ledger } = useServices();
  const accountId = useLedgerStore((s) => s.accountId);
  const balances = useObservable(ledger.accountBalances());
  const lastUsedId = useObservable(ledger.lastUsedAccountId());
  const accounts = (balances ?? []).filter((b) => QUICK_ADD_TYPES.has(b.account.type));

  // Last used account, else the first one (never an empty placeholder, Flow 2 B).
  const account: AccountBalance['account'] | undefined = (
    accounts.find((b) => b.account.id === (accountId ?? lastUsedId)) ?? accounts[0]
  )?.account;

  return { accounts, account };
}
