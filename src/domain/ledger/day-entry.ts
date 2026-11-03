import type { Account } from '../accounts/account';
import type { Category } from '../categories/category';
import type { FxRate, Money } from '../money';
import type { Recurrence } from '../schedules/recurrence';
import type { LocalDate } from '../time/local-date';
import type { Posting } from './posting';
import type { Installments, Transaction, TransactionKind, TransactionStatus } from './transaction';

export type NamedAccount = Pick<Account, 'id' | 'name'> & Partial<Pick<Account, 'icon' | 'color'>>;
export type CategoryLook = Pick<Category, 'id' | 'name' | 'icon' | 'color'>;

/** One row of the Ledger day list (Flow 2 C, Flow 3 D). */
export type DayEntry = {
  readonly id: string;
  readonly seq: number;
  readonly kind: TransactionKind;
  readonly status: TransactionStatus;
  readonly occurredAt: number;
  /** The local day it belongs to (account activity groups by it). */
  readonly occurredOn: LocalDate;
  readonly description: string;
  /**
   * Expense/income: the account's side, signed (money out is negative). Moves between accounts:
   * what arrived in To, positive (an exchange shows the received amount).
   */
  readonly amount: Money;
  /** Expense/income: the account. Moves: From. */
  readonly account: NamedAccount;
  /** Moves between accounts only. */
  readonly toAccount: NamedAccount | null;
  /** The expense/income category, or a move's movement label. null = Uncategorized / no label. */
  readonly category: CategoryLook | null;
  /** Optional fee on a move (Flow 3 A). */
  readonly fee: Money | null;
  /** Exchanges: what left From, and the rate (received ÷ sent). */
  readonly sent: Money | null;
  readonly fxRate: FxRate | null;
  /** MSI card purchases (S3). */
  readonly installments: Installments | null;
  /** Loan payments (S10): principal · interest · VAT; the amount is the total paid. */
  readonly split: {
    readonly principal: Money;
    readonly interest: Money;
    readonly vat: Money;
  } | null;
  /** Asset purchases (Flow 6 H): the loan, when savings paid the rest ("BBVA + loan → car"). */
  readonly alsoFrom: NamedAccount | null;
  /** Investment buys and sells (Flow 5 F): "Buy NVDA · 10 × 180.00" (quantity unsigned). */
  readonly trade: {
    readonly symbol: string;
    readonly quantity: string;
    readonly price: string;
  } | null;
  /** Purchases and buys: what each account gained or lost, so its own activity shows its side. */
  readonly accountAmounts: Readonly<Record<string, Money>> | null;
  /** Occurrences of a series: its cadence, for the ↻ badge (Flow 4 E). */
  readonly repeat: Recurrence | null;
  readonly scheduleId: string | null;
  /** A series whose amount is typed at confirm: no 1-tap ✓ (Flow 4 A). */
  readonly amountVaries: boolean;
};

/** What a row needs from its series. */
export type SeriesLook = { readonly recurrence: Recurrence; readonly amountVaries: boolean };

export type EntryLookup = {
  account(id: string): NamedAccount | undefined;
  category(id: string): CategoryLook | undefined;
  schedule(id: string): SeriesLook | undefined;
};

const UNKNOWN = { id: '', name: '' };
const refId = (leg: Posting | undefined) =>
  leg && (leg.ref.type === 'account' || leg.ref.type === 'category') ? leg.ref.id : '';

/**
 * Reads a row from the postings, whatever the kind: two account legs = a move (From is the
 * negative one), one = expense or income. Fees carry the `fee` role (R3).
 */
export function toDayEntry(transaction: Transaction, lookup: EntryLookup): DayEntry {
  const { postings } = transaction;
  const accountLegs = postings.filter((p) => p.ref.type === 'account');
  const fee = postings.find((p) => p.role === 'fee')?.amount ?? null;
  const series = transaction.scheduleId ? lookup.schedule(transaction.scheduleId) : undefined;
  const base = {
    id: transaction.id,
    seq: transaction.seq ?? 0,
    kind: transaction.kind,
    status: transaction.status,
    occurredAt: transaction.occurredAt,
    occurredOn: transaction.occurredOn,
    description: transaction.description,
    fee,
    fxRate: transaction.fxRate,
    installments: transaction.installments,
    repeat: series?.recurrence ?? null,
    scheduleId: transaction.scheduleId,
    amountVaries: series?.amountVaries ?? false,
    alsoFrom: null,
    accountAmounts: null,
    trade: null,
  };
  const perAccount = () => {
    const sums: Record<string, Money> = {};
    for (const leg of accountLegs) {
      const id = refId(leg);
      sums[id] = {
        ...leg.amount,
        amountMinor: (sums[id]?.amountMinor ?? 0) + leg.amount.amountMinor,
      };
    }
    return sums;
  };

  if (transaction.kind === 'investment_buy' && transaction.investment) {
    // The cost into the investment (neutral, like a move); From = the payer (or its own cash).
    const trade = transaction.investment.trades[0]!;
    const into = accountLegs.find((p) => p.amount.amountMinor > 0 && p.role === null)!;
    const payer = accountLegs.find((p) => p.amount.amountMinor < 0)!;
    const fees = postings.filter((p) => p.role === 'fee');
    const feeTotal = fees.reduce((sum, p) => sum + p.amount.amountMinor, 0);
    return {
      ...base,
      amount: { ...into.amount, amountMinor: trade.costMinor },
      account: lookup.account(refId(payer)) ?? UNKNOWN,
      toAccount: lookup.account(refId(into)) ?? UNKNOWN,
      category: null,
      fee: feeTotal > 0 ? { ...into.amount, amountMinor: feeTotal } : null,
      // Paid in another currency: what left the payer (Flow 3 C You send).
      sent:
        payer.amount.currency !== into.amount.currency
          ? { ...payer.amount, amountMinor: -payer.amount.amountMinor }
          : null,
      split: null,
      trade: { symbol: trade.symbol, quantity: trade.quantity, price: trade.price },
      accountAmounts: perAccount(),
    };
  }

  if (transaction.kind === 'investment_sell' && transaction.investment) {
    // The proceeds out of the investment (neutral, like a move); To = the receiver (or its cash).
    const trade = transaction.investment.trades[0]!;
    const [out, into] = accountLegs;
    const feeTotal = postings
      .filter((p) => p.role === 'fee')
      .reduce((sum, p) => sum + p.amount.amountMinor, 0);
    return {
      ...base,
      amount: { ...into!.amount, amountMinor: trade.costMinor },
      account: lookup.account(refId(out)) ?? UNKNOWN,
      toAccount: lookup.account(refId(into)) ?? UNKNOWN,
      category: null,
      fee: feeTotal > 0 ? { ...into!.amount, amountMinor: feeTotal } : null,
      sent: null,
      split: null,
      trade: {
        symbol: trade.symbol,
        quantity: trade.quantity.replace('-', ''),
        price: trade.price,
      },
      accountAmounts: perAccount(),
    };
  }

  if (transaction.kind === 'lending_repayment') {
    // What came back (neutral, like a move): From = the money lent, To = the account; the
    // interest part is income, shown in the split.
    const lent = accountLegs.find((p) => p.amount.amountMinor < 0)!;
    const into = accountLegs.find((p) => p.amount.amountMinor > 0)!;
    const interest = postings.find((p) => p.role === 'interest');
    const zero = { ...into.amount, amountMinor: 0 };
    return {
      ...base,
      amount: into.amount,
      account: lookup.account(refId(lent)) ?? UNKNOWN,
      toAccount: lookup.account(refId(into)) ?? UNKNOWN,
      category: interest ? (lookup.category(refId(interest)) ?? null) : null,
      sent: null,
      split: {
        principal: { ...lent.amount, amountMinor: -lent.amount.amountMinor },
        interest: interest
          ? { ...interest.amount, amountMinor: -interest.amount.amountMinor }
          : zero,
        vat: zero,
      },
      accountAmounts: perAccount(),
    };
  }

  if (transaction.kind === 'asset_sale') {
    // What came in for the asset (neutral, like a move): From = the asset, To = the account.
    const asset = accountLegs.find((p) => p.amount.amountMinor < 0)!;
    const into = accountLegs.find((p) => p.amount.amountMinor > 0);
    return {
      ...base,
      amount: into?.amount ?? { ...asset.amount, amountMinor: 0 },
      account: lookup.account(refId(asset)) ?? UNKNOWN,
      toAccount: into ? (lookup.account(refId(into)) ?? UNKNOWN) : null,
      category: null,
      sent: null,
      split: null,
      accountAmounts: perAccount(),
    };
  }

  if (transaction.kind === 'asset_purchase') {
    // Price into the asset (neutral, like a move); From = savings account, else the loan.
    const asset = accountLegs.find((p) => p.amount.amountMinor > 0 && p.role === null);
    const savings = accountLegs.find((p) => p.amount.amountMinor < 0 && p.role === null);
    const loan = accountLegs.find((p) => p.amount.amountMinor < 0 && p.role === 'principal');
    const fees = postings.filter((p) => p.role === 'fee');
    const feeTotal = fees.reduce((sum, p) => sum + p.amount.amountMinor, 0);
    const first = savings ?? loan;
    const accountAmounts = perAccount();
    return {
      ...base,
      amount: asset!.amount,
      account: (first && lookup.account(refId(first))) ?? UNKNOWN,
      toAccount: lookup.account(refId(asset)) ?? UNKNOWN,
      alsoFrom: savings && loan ? (lookup.account(refId(loan)) ?? null) : null,
      accountAmounts,
      category: null,
      fee: feeTotal > 0 ? { ...asset!.amount, amountMinor: feeTotal } : null,
      sent: null,
      split: null,
    };
  }

  if (accountLegs.length >= 2) {
    const from = accountLegs.find((p) => p.amount.amountMinor < 0);
    const to = accountLegs.find((p) => p.amount.amountMinor > 0);
    if (transaction.kind === 'loan_payment' && from) {
      const zero = { ...from.amount, amountMinor: 0 };
      const role = (r: Posting['role']) => postings.find((p) => p.role === r)?.amount ?? zero;
      const loanLeg = postings.find((p) => p.role === 'principal');
      return {
        ...base,
        amount: { ...from.amount, amountMinor: -from.amount.amountMinor },
        account: lookup.account(refId(from)) ?? UNKNOWN,
        toAccount: lookup.account(refId(loanLeg)) ?? UNKNOWN,
        category: null,
        fee: null,
        sent: null,
        split: { principal: role('principal'), interest: role('interest'), vat: role('tax') },
      };
    }
    const sent = postings.find(
      (p) =>
        p.ref.type === 'system' && p.ref.account === 'fx_conversion' && p.amount.amountMinor > 0,
    );
    return {
      ...base,
      amount: (to ?? accountLegs[0])!.amount,
      account: lookup.account(refId(from)) ?? UNKNOWN,
      toAccount: lookup.account(refId(to)) ?? UNKNOWN,
      category: transaction.labelCategoryId
        ? (lookup.category(transaction.labelCategoryId) ?? null)
        : null,
      sent: sent?.amount ?? null,
      split: null,
    };
  }

  const accountLeg = accountLegs[0];
  const categoryLeg = postings.find((p) => p.ref.type === 'category' && p.role !== 'fee');
  return {
    ...base,
    amount: accountLeg?.amount ?? postings[0]!.amount,
    account: lookup.account(refId(accountLeg)) ?? UNKNOWN,
    toAccount: null,
    // A balance adjustment has no category leg; it carries the Balance Adjustment label.
    category:
      lookup.category(refId(categoryLeg)) ??
      (transaction.labelCategoryId ? (lookup.category(transaction.labelCategoryId) ?? null) : null),
    sent: null,
    split: null,
  };
}
