import { DomainError } from '../errors';
import type { Holding, Transaction } from '../ledger';
import { type CurrencyCode, type Money, minorUnits, money, roundToMinor } from '../money';
import { Dec } from '../money/decimal';

type InvestmentTx = Pick<Transaction, 'occurredOn' | 'occurredAt' | 'status' | 'investment'> & {
  readonly seq?: number | null;
};

const COUNTED = new Set(['cleared', 'pending']);

/**
 * The holdings an investment account has today, folded from its transactions in date order: buys
 * add quantity and cost, sells take cost out at the average cost, and trades and revaluations
 * set the last price. Holdings sold to zero drop out.
 */
export function holdingsOf(transactions: readonly InvestmentTx[]): Holding[] {
  const held = new Map<string, Holding>();
  const ordered = transactions
    .filter((t) => t.investment && COUNTED.has(t.status))
    // Same instant: the order they were saved in (seq).
    .sort(
      (a, b) =>
        a.occurredOn.localeCompare(b.occurredOn) ||
        a.occurredAt - b.occurredAt ||
        (a.seq ?? Infinity) - (b.seq ?? Infinity),
    );
  for (const t of ordered) {
    for (const trade of t.investment!.trades) {
      const now = held.get(trade.symbol);
      const quantity = new Dec(now?.quantity ?? '0');
      const q = new Dec(trade.quantity);
      let costMinor = (now?.costMinor ?? 0) + (q.isPositive() ? trade.costMinor : 0);
      if (q.isNegative() && !quantity.isZero()) {
        // Average cost: the part sold takes its share of the cost basis.
        const share = q.negated().div(quantity);
        costMinor -= Math.round(share.times(now!.costMinor).toNumber());
      }
      held.set(trade.symbol, {
        symbol: trade.symbol,
        quantity: quantity.plus(q).toString(),
        costMinor,
        price: trade.price,
        pricedOn: t.occurredOn,
      });
    }
    for (const update of t.investment!.prices) {
      const now = held.get(update.symbol);
      if (now) held.set(update.symbol, { ...now, price: update.price, pricedOn: t.occurredOn });
    }
  }
  return [...held.values()].filter((h) => new Dec(h.quantity).greaterThan(0));
}

/** quantity × price, rounded once to minor units. */
export function holdingValue(
  holding: Pick<Holding, 'quantity' | 'price'>,
  currency: CurrencyCode,
): Money {
  return roundToMinor(new Dec(holding.quantity).times(holding.price), currency);
}

/** What changes in value when a holding's price moves (a revaluation's difference). */
export function revaluationOf(
  holdings: readonly Holding[],
  prices: readonly { symbol: string; price: string }[],
  currency: CurrencyCode,
): Money {
  let minor = 0;
  for (const update of prices) {
    const holding = holdings.find((h) => h.symbol === update.symbol);
    if (!holding) continue;
    minor +=
      holdingValue({ ...holding, price: update.price }, currency).amountMinor -
      holdingValue(holding, currency).amountMinor;
  }
  return money(minor, currency);
}

/**
 * Flow 5 F header: the account's value (its balance), the part in holdings, the cash left, and
 * the unrealized gain since cost.
 */
export function investmentSummary(
  balance: Money,
  holdings: readonly Holding[],
): { value: Money; invested: Money; cash: Money; costMinor: number; gain: Money } {
  const { currency } = balance;
  const invested = holdings.reduce((sum, h) => sum + holdingValue(h, currency).amountMinor, 0);
  const costMinor = holdings.reduce((sum, h) => sum + h.costMinor, 0);
  return {
    value: balance,
    invested: money(invested, currency),
    cash: money(balance.amountMinor - invested, currency),
    costMinor,
    gain: money(invested - costMinor, currency),
  };
}

/** "NVDA" typed in Buy: uppercase letters, digits, dot and dash; 1–12 characters. */
export function parseSymbol(text: string): string | null {
  const symbol = text.trim().toUpperCase();
  return /^[A-Z0-9][A-Z0-9.\-]{0,11}$/.test(symbol) ? symbol : null;
}

/** A positive decimal quantity or price typed in a form ("10", "0.5", "198.25"). */
export function parsePositiveDecimal(text: string): string | null {
  const typed = text.trim().replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(typed)) return null;
  const value = new Dec(typed);
  return value.isZero() ? null : value.toString();
}

/** Throws unless a trade has a positive quantity and price. */
export function assertTrade(quantity: string, price: string): void {
  if (!new Dec(quantity).isPositive() || new Dec(quantity).isZero()) {
    throw new DomainError('invalid_amount', 'A quantity is more than 0');
  }
  if (!new Dec(price).isPositive() || new Dec(price).isZero()) {
    throw new DomainError('invalid_amount', 'A price is more than 0');
  }
}

/** Average cost per unit as a decimal string (cost basis ÷ quantity), for display. */
export function averageCost(
  holding: Pick<Holding, 'quantity' | 'costMinor'>,
  currency: CurrencyCode,
): string {
  const quantity = new Dec(holding.quantity);
  if (quantity.isZero()) return '0';
  return new Dec(holding.costMinor)
    .div(new Dec(10).pow(minorUnits(currency)))
    .div(quantity)
    .toString();
}
