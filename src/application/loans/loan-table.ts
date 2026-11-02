import type { DayEntry } from '@/domain/ledger';
import { type Money, money } from '@/domain/money';
import type { LoanView } from '@/domain/ports';
import type { LocalDate } from '@/domain/time';

/** One row of the amortization table (Flow 5 E): paid ones carry the real split. */
export type LoanTableRow = {
  readonly id: string;
  readonly number: number;
  readonly dueOn: LocalDate;
  readonly payment: Money;
  readonly principal: Money;
  readonly interest: Money;
  readonly vat: Money;
  readonly balanceAfter: Money;
  readonly state: 'paid' | 'next' | 'future';
};

export type LoanTable = {
  readonly rows: LoanTableRow[];
  readonly interestPaid: Money;
  readonly vatPaid: Money;
  /** Interest still scheduled (VAT not included). */
  readonly interestLeft: Money;
  /** The last scheduled payment, or the last one paid once the loan is paid off. */
  readonly lastDueOn: LocalDate | null;
};

const POSTED = new Set(['cleared', 'pending']);
const byTime = (a: DayEntry, b: DayEntry) =>
  a.occurredOn.localeCompare(b.occurredOn) || a.occurredAt - b.occurredAt;

/**
 * The table from the loan's payments: paid rows with what was really paid, then the scheduled
 * ones (each carries its split). Balances run back from what is owed now, so extra payments to
 * principal show in the balance after the payment that followed them.
 */
export function loanTable(view: LoanView): LoanTable {
  const { currency } = view.owed;
  const sum = (entries: DayEntry[], part: 'principal' | 'interest' | 'vat') =>
    money(
      entries.reduce((total, e) => total + (e.split?.[part].amountMinor ?? 0), 0),
      currency,
    );
  const paid = view.payments.filter((p) => POSTED.has(p.status) && p.split).sort(byTime);
  const scheduled = view.payments.filter((p) => p.status === 'scheduled' && p.split);

  // Balance after each posted payment: walk back from today's balance.
  const after = new Map<string, number>();
  let running = view.owed.amountMinor;
  for (const entry of [...paid, ...view.extras].sort(byTime).reverse()) {
    after.set(entry.id, running);
    running += entry.split?.principal.amountMinor ?? 0;
  }

  const row = (
    entry: DayEntry,
    number: number,
    balanceAfter: number,
    state: LoanTableRow['state'],
  ) => ({
    id: entry.id,
    number,
    dueOn: entry.occurredOn,
    payment: entry.amount,
    principal: entry.split!.principal,
    interest: entry.split!.interest,
    vat: entry.split!.vat,
    balanceAfter: money(balanceAfter, currency),
    state,
  });
  const first = view.terms.paymentsBefore + 1;
  let left = view.owed.amountMinor;
  const rows = [
    ...paid.map((p, i) => row(p, first + i, after.get(p.id) ?? 0, 'paid')),
    ...scheduled.map((s, i) => {
      left -= s.split!.principal.amountMinor;
      return row(s, first + paid.length + i, left, i === 0 ? 'next' : 'future');
    }),
  ];
  return {
    rows,
    interestPaid: sum(paid, 'interest'),
    vatPaid: sum(paid, 'vat'),
    interestLeft: sum(scheduled, 'interest'),
    lastDueOn: rows.at(-1)?.dueOn ?? null,
  };
}
