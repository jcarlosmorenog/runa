import { type Account, type AccountType, accountClass } from '../accounts';
import { type CurrencyCode, type FxRate, type Money, add, convert, money } from '../money';
import { BASE_CURRENCY } from './month-to-date';

/** Accounts tab groups, in their fixed order (Flow 5 A). */
export const ACCOUNT_GROUPS = [
  { key: 'cash_bank', types: ['cash', 'bank'] },
  { key: 'credit_cards', types: ['credit_card'] },
  { key: 'loans', types: ['loan'] },
  { key: 'investments', types: ['investment'] },
  { key: 'assets', types: ['asset', 'receivable'] },
] as const satisfies readonly { key: string; types: readonly AccountType[] }[];
export type AccountGroupKey = (typeof ACCOUNT_GROUPS)[number]['key'];

export type NetWorthRow = {
  readonly account: Account;
  readonly balance: Money;
  /** The balance in the base currency; null for a foreign account with no rate yet. */
  readonly inBase: Money | null;
};

export type NetWorthGroup = {
  readonly key: AccountGroupKey;
  readonly rows: readonly NetWorthRow[];
  readonly subtotal: Money;
  /** Some foreign balance had no rate and was left out. */
  readonly approximate: boolean;
};

export type NetWorth = {
  readonly total: Money;
  readonly assets: Money;
  /** Signed: what is owed is negative. */
  readonly debt: Money;
  readonly approximate: boolean;
  /** Only groups with accounts. */
  readonly groups: readonly NetWorthGroup[];
};

/**
 * Net worth = Σ asset-class balances + Σ liability-class balances (negative), in the base currency
 * (Data model · Derived values). Foreign balances use the newest known rate into the base.
 */
export function netWorth(
  balances: readonly { account: Account; balance: Money }[],
  rates: ReadonlyMap<CurrencyCode, FxRate>,
): NetWorth {
  const zero = money(0, BASE_CURRENCY);
  let assets = zero;
  let debt = zero;
  let approximate = false;

  const groups = ACCOUNT_GROUPS.map(({ key, types }) => {
    let subtotal = zero;
    let missing = false;
    const rows = balances
      .filter((b) => (types as readonly AccountType[]).includes(b.account.type))
      .map(({ account, balance }): NetWorthRow => {
        const rate = rates.get(balance.currency);
        // A zero balance needs no rate.
        const inBase =
          balance.currency === BASE_CURRENCY
            ? balance
            : balance.amountMinor === 0
              ? zero
              : rate
                ? convert(balance, rate)
                : null;
        if (inBase) {
          subtotal = add(subtotal, inBase);
          if (accountClass(account.type) === 'asset') assets = add(assets, inBase);
          else debt = add(debt, inBase);
        } else {
          missing = true;
        }
        return { account, balance, inBase };
      });
    approximate ||= missing;
    return { key, rows, subtotal, approximate: missing };
  }).filter((group) => group.rows.length > 0);

  return { total: add(assets, debt), assets, debt, approximate, groups };
}
