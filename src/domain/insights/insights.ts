import type { Account } from '../accounts';
import type { Category } from '../categories';
import {
  BASE_CURRENCY,
  type DatedRate,
  type MonthTotals,
  type NetWorth,
  baseAmount,
  monthTotals,
  netWorth,
  ratesOn,
} from '../finance';
import type { DayEntry } from '../ledger';
import { type CurrencyCode, type Money, money } from '../money';
import { type LocalDate, addDays, dateParts, firstOfMonth, localDate } from '../time';

/** One posting of a counted (cleared or pending) entry, as Insights reads it. */
export type InsightLeg = {
  readonly accountId: string | null;
  readonly categoryId: string | null;
  readonly amount: Money;
  readonly occurredOn: LocalDate;
  /** Stored base amount, when known. */
  readonly baseAmountMinor: number | null;
};

export type Period = { readonly from: LocalDate; readonly to: LocalDate };

/** The first day of the month `by` months from `first`. */
export function shiftMonth(first: LocalDate, by: number): LocalDate {
  const { year, month } = dateParts(first);
  const index = year * 12 + (month - 1) + by;
  const y = Math.floor(index / 12);
  return localDate(`${y}-${String((index % 12) + 1).padStart(2, '0')}-01`);
}

export const lastDayOf = (first: LocalDate) => addDays(shiftMonth(first, 1), -1);

/**
 * Flow 8 B: the current month compares the same days of last month (1–19 Oct vs 1–19 Sep); a
 * past month compares the full month with the full one before.
 */
export function insightPeriods(month: LocalDate, today: LocalDate) {
  const first = firstOfMonth(month);
  const isCurrent = first === firstOfMonth(today);
  const previousFirst = shiftMonth(first, -1);
  const previousLast = lastDayOf(previousFirst);
  if (!isCurrent) {
    return {
      isCurrent,
      current: { from: first, to: lastDayOf(first) },
      previous: { from: previousFirst, to: previousLast },
    };
  }
  const sameDay = addDays(previousFirst, dateParts(today).day - 1);
  return {
    isCurrent,
    current: { from: first, to: today },
    previous: { from: previousFirst, to: sameDay > previousLast ? previousLast : sameDay },
  };
}

/** Every account's balance at the end of `day` (archived ones too: they had money then). */
export function balancesAt(
  legs: readonly InsightLeg[],
  accounts: readonly Account[],
  day: LocalDate,
): { account: Account; balance: Money }[] {
  const totals = new Map<string, number>();
  for (const leg of legs) {
    if (leg.accountId && leg.occurredOn <= day) {
      totals.set(leg.accountId, (totals.get(leg.accountId) ?? 0) + leg.amount.amountMinor);
    }
  }
  return accounts.map((account) => ({
    account,
    balance: money(totals.get(account.id) ?? 0, account.currency),
  }));
}

/** Net worth at the end of `day`, at the newest rates known that day. */
export function netWorthAt(
  legs: readonly InsightLeg[],
  accounts: readonly Account[],
  rates: readonly DatedRate[],
  day: LocalDate,
): NetWorth {
  return netWorth(balancesAt(legs, accounts, day), ratesOn(rates, BASE_CURRENCY, day));
}

/** Month-end days ending at `end` (itself last), oldest first, never before `firstMonth`. */
export function monthEnds(
  end: LocalDate,
  count: number,
  firstMonth: LocalDate | null,
): LocalDate[] {
  const first = firstOfMonth(end);
  const days: LocalDate[] = [];
  for (let back = count - 1; back >= 1; back -= 1) {
    const month = shiftMonth(first, -back);
    if (firstMonth && month < firstMonth) continue;
    days.push(lastDayOf(month));
  }
  days.push(end);
  return days;
}

export type CategoryInfo = Pick<Category, 'id' | 'type' | 'parentId'> & {
  readonly deleted: boolean;
};

/** Expense / income legs of a period with their category type (R8: movements never count). */
function categoryLegs(
  legs: readonly InsightLeg[],
  period: Period,
  categories: ReadonlyMap<string, CategoryInfo>,
) {
  return legs.flatMap((leg) => {
    if (!leg.categoryId || leg.occurredOn < period.from || leg.occurredOn > period.to) return [];
    const category = categories.get(leg.categoryId);
    if (!category || (category.type !== 'income' && category.type !== 'expense')) return [];
    return [{ ...leg, categoryType: category.type, category }];
  });
}

/** Flow 8 A · This month: income, expenses and net exactly as the Ledger's Net balance (R8). */
export function periodTotals(
  legs: readonly InsightLeg[],
  period: Period,
  categories: ReadonlyMap<string, CategoryInfo>,
  rates: readonly DatedRate[],
) {
  return monthTotals(categoryLegs(legs, period, categories), rates);
}

/**
 * Flow 8 E · Original: income, expenses and Net per currency, each in its own currency (no
 * conversion, never approximate), currencies in first-seen order.
 */
export function nativeTotals(
  legs: readonly InsightLeg[],
  period: Period,
  categories: ReadonlyMap<string, CategoryInfo>,
): Map<CurrencyCode, MonthTotals> {
  const sums = new Map<CurrencyCode, { income: number; expenses: number }>();
  for (const leg of categoryLegs(legs, period, categories)) {
    const sum = sums.get(leg.amount.currency) ?? { income: 0, expenses: 0 };
    if (leg.categoryType === 'income') sum.income -= leg.amount.amountMinor;
    else sum.expenses += leg.amount.amountMinor;
    sums.set(leg.amount.currency, sum);
  }
  return new Map(
    [...sums].map(([code, sum]) => [
      code,
      {
        income: money(sum.income, code),
        expenses: money(sum.expenses, code),
        net: money(sum.income - sum.expenses, code),
        approximate: false,
      },
    ]),
  );
}

/** A By category row: the parent category (null = Uncategorized), its total and share. */
export type CategoryShare = {
  readonly categoryId: string | null;
  readonly total: Money;
  /** Of the type's total, 0–1. */
  readonly share: number;
};

/** A leg's row key, or undefined to leave it out. */
type ShareKey = (category: CategoryInfo) => string | null | undefined;

function shares(
  legs: readonly InsightLeg[],
  period: Period,
  type: 'expense' | 'income',
  categories: ReadonlyMap<string, CategoryInfo>,
  rates: readonly DatedRate[],
  keyOf: ShareKey,
  /** Flow 8 E · Original: only this currency's entries, unconverted. */
  native?: CurrencyCode,
): CategoryShare[] {
  const totals = new Map<string | null, number>();
  for (const leg of categoryLegs(legs, period, categories)) {
    if (leg.categoryType !== type) continue;
    if (native && leg.amount.currency !== native) continue;
    const key = keyOf(leg.category);
    if (key === undefined) continue;
    const minor = native ? leg.amount.amountMinor : baseAmount(leg, rates)?.minor;
    if (minor === undefined) continue;
    // Expenses are debits (positive), income credits (negative): both shown positive.
    const amount = type === 'expense' ? minor : -minor;
    totals.set(key, (totals.get(key) ?? 0) + amount);
  }
  const sum = [...totals.values()].reduce((a, b) => a + b, 0);
  return [...totals.entries()]
    .filter(([, total]) => total !== 0)
    .map(([categoryId, total]) => ({
      categoryId,
      total: money(total, native ?? BASE_CURRENCY),
      share: sum === 0 ? 0 : total / sum,
    }))
    .sort((a, b) =>
      a.categoryId === null
        ? 1
        : b.categoryId === null
          ? -1
          : b.total.amountMinor - a.total.amountMinor,
    );
}

/**
 * Flow 8 A · By category: subcategories roll up into their parent; deleted categories read as
 * Uncategorized (last); largest first.
 */
export function categoryShares(
  legs: readonly InsightLeg[],
  period: Period,
  type: 'expense' | 'income',
  categories: ReadonlyMap<string, CategoryInfo>,
  rates: readonly DatedRate[],
  native?: CurrencyCode,
): CategoryShare[] {
  return shares(
    legs,
    period,
    type,
    categories,
    rates,
    (c) => (c.deleted ? null : (c.parentId ?? c.id)),
    native,
  );
}

/**
 * Flow 8 C · Category detail: a parent's subcategories with their totals; the parent's own entries
 * keep its id ("Groceries (other)").
 */
export function subcategoryShares(
  legs: readonly InsightLeg[],
  period: Period,
  parentId: string,
  categories: ReadonlyMap<string, CategoryInfo>,
  rates: readonly DatedRate[],
): CategoryShare[] {
  const parent = categories.get(parentId);
  if (!parent || (parent.type !== 'expense' && parent.type !== 'income')) return [];
  return shares(legs, period, parent.type, categories, rates, (c) =>
    !c.deleted && (c.parentId ?? c.id) === parentId ? c.id : undefined,
  );
}

/** Flow 8 C · 6-month bars: a parent's total (subcategories included) in each period. */
export function categoryTotals(
  legs: readonly InsightLeg[],
  periods: readonly Period[],
  parentId: string,
  categories: ReadonlyMap<string, CategoryInfo>,
  rates: readonly DatedRate[],
): Money[] {
  return periods.map((period) =>
    subcategoryShares(legs, period, parentId, categories, rates).reduce(
      (sum, row) => money(sum.amountMinor + row.total.amountMinor, BASE_CURRENCY),
      money(0, BASE_CURRENCY),
    ),
  );
}

/** A card's open statement for Upcoming: To pay, and when. */
export type CardToPay = {
  readonly account: Pick<Account, 'id' | 'name' | 'currency'>;
  readonly toPay: Money;
  readonly dueOn: LocalDate;
};

export type UpcomingItem =
  | {
      readonly kind: 'entry';
      readonly day: LocalDate;
      readonly entry: DayEntry;
      /** Money leaving your cash (counts in Set aside). */
      readonly outgoing: boolean;
      readonly overdue: boolean;
      /** Loan payments: "payment 25 of 60" (total unknown for an open-ended loan). */
      readonly payment?: { readonly number: number; readonly total: number | null };
    }
  | {
      readonly kind: 'card_due';
      readonly day: LocalDate;
      readonly card: CardToPay;
      readonly outgoing: true;
      readonly overdue: boolean;
    };

/** Flow 8 D: the next 30 days, today included. */
export const UPCOMING_DAYS = 30;

const OUTGOING_MOVES = new Set(['card_payment', 'loan_payment']);

/**
 * Flow 8 D · Upcoming + Set aside: scheduled entries (overdue ones too) and each unpaid card's
 * To pay in the next 30 days, soonest first. A scheduled payment to a card replaces its card due
 * row. Set aside = outgoing items only (expenses, card To pay, loan and card payments), in the
 * base currency; incoming items and moves between your own cash accounts don't count.
 */
export function upcoming(
  scheduled: readonly DayEntry[],
  cards: readonly CardToPay[],
  today: LocalDate,
  rates: readonly DatedRate[],
): { items: UpcomingItem[]; setAside: Money } {
  const last = addDays(today, UPCOMING_DAYS - 1);
  const entries = scheduled.filter((e) => e.occurredOn <= last);
  const paidCards = new Set(
    entries.filter((e) => e.kind === 'card_payment' && e.toAccount).map((e) => e.toAccount!.id),
  );
  const items: UpcomingItem[] = [
    ...entries.map((entry) => ({
      kind: 'entry' as const,
      day: entry.occurredOn,
      entry,
      outgoing:
        (entry.kind === 'expense' && entry.amount.amountMinor < 0) ||
        OUTGOING_MOVES.has(entry.kind),
      overdue: entry.occurredOn < today,
    })),
    ...cards
      .filter((c) => c.toPay.amountMinor > 0 && c.dueOn <= last && !paidCards.has(c.account.id))
      .map((card) => ({
        kind: 'card_due' as const,
        day: card.dueOn,
        card,
        outgoing: true as const,
        overdue: card.dueOn < today,
      })),
  ].sort((a, b) => a.day.localeCompare(b.day));
  let total = 0;
  for (const item of items) {
    if (!item.outgoing) continue;
    const amount = item.kind === 'card_due' ? item.card.toPay : item.entry.amount;
    const converted = baseAmount(
      {
        amount: money(Math.abs(amount.amountMinor), amount.currency),
        occurredOn: today,
        baseAmountMinor: null,
      },
      rates,
    );
    if (converted) total += converted.minor;
  }
  return { items, setAside: money(total, BASE_CURRENCY) };
}
