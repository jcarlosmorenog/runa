import type { RecurringPattern } from '@/domain/ai';
import { type MonthTotals, BASE_CURRENCY } from '@/domain/finance';
import type { CategoryShare, UpcomingItem } from '@/domain/insights';
import type { DayEntry } from '@/domain/ledger';
import { type Money, money } from '@/domain/money';
import type { LedgerQueries, LocalCalendar, PatternDetector } from '@/domain/ports';
import { type LocalDate, addDays, firstOfMonth } from '@/domain/time';

export type QueryApiDeps = {
  ledger: Pick<LedgerQueries, 'netWorth' | 'periodEntries' | 'insights'>;
  patterns: PatternDetector;
  calendar: LocalCalendar;
};

export type TransactionFilter = {
  readonly from: LocalDate;
  readonly to: LocalDate;
  readonly kinds?: readonly DayEntry['kind'][];
  readonly categoryIds?: readonly string[];
  readonly accountIds?: readonly string[];
  /** Matches the description, category or account name (any case). */
  readonly text?: string;
};

/**
 * AI harness · Ledger Query API: read-only, typed, plain data. Today it answers the same
 * questions Insights shows; in v2 each function becomes a tool for the on-device model.
 */
export type LedgerQueryApi = {
  /** Every open account's balance at the end of `asOf`, and net worth in the base currency. */
  balances(asOf: LocalDate): Promise<{
    asOf: LocalDate;
    accounts: { id: string; name: string; type: string; balance: Money; inBase: Money | null }[];
    netWorth: Money;
    approximate: boolean;
  }>;
  /** Posted entries in a range, newest first. */
  transactions(filter: TransactionFilter): Promise<DayEntry[]>;
  /** Income, expenses and Net (R8) for a month, with spending and income by category. */
  monthlySummary(month: LocalDate): Promise<{
    month: LocalDate;
    totals: MonthTotals;
    expenses: readonly CategoryShare[];
    income: readonly CategoryShare[];
  }>;
  /**
   * Scheduled entries and card dues in the next `days` days (1–30) and what to set aside. Under 30
   * days Set aside adds only base-currency items (`approximate` when others were left out).
   */
  upcoming(
    days: number,
  ): Promise<{ items: readonly UpcomingItem[]; setAside: Money; approximate: boolean }>;
  /** Monthly charges paid by hand (not in a series yet). */
  recurring(): Promise<RecurringPattern[]>;
};

export function createLedgerQueryApi(deps: QueryApiDeps): LedgerQueryApi {
  const today = () => deps.calendar.today();
  return {
    async balances(asOf) {
      const worth = await deps.ledger.netWorth(asOf).get();
      return {
        asOf,
        accounts: worth.groups.flatMap((group) =>
          group.rows.map((row) => ({
            id: row.account.id,
            name: row.account.name,
            type: row.account.type,
            balance: row.balance,
            inBase: row.inBase,
          })),
        ),
        netWorth: worth.total,
        approximate: worth.approximate,
      };
    },
    async transactions(filter) {
      const entries = await deps.ledger.periodEntries(filter.from, filter.to).get();
      const needle = filter.text?.trim().toLocaleLowerCase();
      return entries.filter(
        (e) =>
          (!filter.kinds || filter.kinds.includes(e.kind)) &&
          (!filter.categoryIds || (!!e.category && filter.categoryIds.includes(e.category.id))) &&
          (!filter.accountIds ||
            filter.accountIds.includes(e.account.id) ||
            (!!e.toAccount && filter.accountIds.includes(e.toAccount.id))) &&
          (!needle ||
            [e.description, e.category?.name, e.account.name, e.toAccount?.name]
              .filter(Boolean)
              .some((text) => text!.toLocaleLowerCase().includes(needle))),
      );
    },
    async monthlySummary(month) {
      const view = await deps.ledger.insights(firstOfMonth(month), today()).get();
      return {
        month: firstOfMonth(month),
        totals: view.totals,
        expenses: view.expenseShares,
        income: view.incomeShares,
      };
    },
    async upcoming(days) {
      const window = Math.max(1, Math.min(days, 30));
      const view = await deps.ledger.insights(today(), today()).get();
      const all = view.upcoming?.items ?? [];
      if (window === 30) {
        return {
          items: all,
          setAside: view.upcoming?.setAside ?? money(0, BASE_CURRENCY),
          approximate: false,
        };
      }
      const last = addDays(today(), window - 1);
      const items = all.filter((item) => item.day <= last);
      let total = 0;
      let approximate = false;
      for (const item of items) {
        if (!item.outgoing) continue;
        const amount = item.kind === 'card_due' ? item.card.toPay : item.entry.amount;
        if (amount.currency === BASE_CURRENCY) total += Math.abs(amount.amountMinor);
        else approximate = true;
      }
      return { items, setAside: money(total, BASE_CURRENCY), approximate };
    },
    recurring: () => deps.patterns.recurring(),
  };
}
