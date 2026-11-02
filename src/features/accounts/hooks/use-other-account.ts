import { useState } from 'react';
import { ActionSheetIOS } from 'react-native';

import { useServices } from '@/di';
import type { Account } from '@/domain/accounts';
import { useT } from '@/shared/i18n';
import { useObservable } from '@/shared/use-observable';

const MOVABLE = new Set<Account['type']>(['cash', 'bank', 'investment']);

/**
 * Buy · Sell · Add money · Withdraw (Flow 5 F): the other open cash, bank or investment account
 * money moves with, picked from a native sheet. Same-currency accounts come first.
 */
export function useOtherAccount(
  account: Account,
  {
    sameCurrency,
    types = MOVABLE,
  }: { sameCurrency: boolean; types?: ReadonlySet<Account['type']> },
) {
  const services = useServices();
  const { t } = useT();
  const balances = useObservable(services.ledger.accountBalances()) ?? [];
  const [chosenId, setChosenId] = useState<string | null>(null);
  const others = balances
    .map((b) => b.account)
    .filter(
      (a) =>
        a.id !== account.id &&
        types.has(a.type) &&
        (!sameCurrency || a.currency === account.currency),
    )
    .sort(
      (a, b) => Number(b.currency === account.currency) - Number(a.currency === account.currency),
    );
  const other = others.find((a) => a.id === chosenId) ?? others[0] ?? null;

  function choose() {
    const options = [
      ...others.map((a) =>
        a.currency === account.currency ? a.name : `${a.name} · ${a.currency}`,
      ),
      t('edit.cancel'),
    ];
    ActionSheetIOS.showActionSheetWithOptions(
      { title: t('invest.account'), options, cancelButtonIndex: options.length - 1 },
      (index) => {
        const picked = others[index];
        if (picked) setChosenId(picked.id);
      },
    );
  }

  return { others, other, choose };
}
