import { useServices } from '@/di';
import { BASE_CURRENCY } from '@/domain/finance';
import { type Money, add, convert, currency, money, orientRate } from '@/domain/money';
import type { AccountDraft } from '@/domain/accounts';
import { netWorthByCurrency } from '@/domain/setup';
import { useObservable } from '@/shared/use-observable';

const USD = currency('USD');

/**
 * Starting net worth in MXN. USD accounts convert at the newest cached Banxico rate; without one
 * they're listed apart (`unconverted`) rather than guessed.
 */
export function useNetWorth(accounts: readonly AccountDraft[]) {
  const services = useServices();
  const rate = useObservable(services.ledger.referenceRate(USD, BASE_CURRENCY));
  let total = money(0, BASE_CURRENCY);
  const unconverted: Money[] = [];
  for (const amount of netWorthByCurrency(accounts)) {
    if (amount.currency === BASE_CURRENCY) total = add(total, amount);
    else if (rate) total = add(total, convert(amount, orientRate(rate, amount.currency)));
    else unconverted.push(amount);
  }
  return { total, unconverted };
}
