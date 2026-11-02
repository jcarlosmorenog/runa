import type { Transaction, TransactionKind } from '../ledger';
import { type CurrencyCode, type Money, money } from '../money';
import type { LocalDate } from '../time';

/** One step in an account's value: the day, the value after it, and what it changed. */
export type ValueChange = {
  readonly id: string;
  readonly kind: TransactionKind;
  readonly occurredOn: LocalDate;
  readonly valueAfter: Money;
  readonly difference: Money;
  /** The entry's description (a revaluation's note). */
  readonly note: string;
};

/**
 * An asset's or investment's value over time (Flow 5 F, G), from its transactions in date order:
 * the balance after each one, newest first, and the total its revaluations moved (their
 * Unrealized G/L legs, never in Net balance).
 */
export function valueHistory(
  transactions: readonly Transaction[],
  accountId: string,
  currency: CurrencyCode,
): { changes: ValueChange[]; revalued: Money } {
  let running = 0;
  let revalued = 0;
  const changes: ValueChange[] = [];
  for (const t of transactions) {
    const change = t.postings
      .filter((p) => p.ref.type === 'account' && p.ref.id === accountId)
      .reduce((sum, p) => sum + p.amount.amountMinor, 0);
    running += change;
    revalued += t.postings
      .filter((p) => p.ref.type === 'system' && p.ref.account === 'unrealized_gain_loss')
      .reduce((sum, p) => sum - p.amount.amountMinor, 0);
    changes.unshift({
      id: t.id,
      kind: t.kind,
      occurredOn: t.occurredOn,
      valueAfter: money(running, currency),
      difference: money(change, currency),
      note: t.description,
    });
  }
  return { changes, revalued: money(revalued, currency) };
}
