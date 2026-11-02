import type { Account } from '@/domain/accounts';
import { amortization } from '@/domain/finance';
import { type Transaction, buildTransaction } from '@/domain/ledger';
import { type Money, money } from '@/domain/money';
import type {
  AccountReader,
  CategoryReader,
  IdGenerator,
  LocalCalendar,
  ScheduleReader,
  ScheduleWriter,
  TransactionReader,
  TransactionWriter,
} from '@/domain/ports';
import { type Schedule, occurrence } from '@/domain/schedules';

export type LoanDeps = {
  accounts: AccountReader;
  categories: CategoryReader;
  transactions: TransactionReader & TransactionWriter;
  schedules: ScheduleReader & ScheduleWriter;
  ids: IdGenerator;
  calendar: LocalCalendar;
};

const COUNTED = new Set(['cleared', 'pending']);

/** What is still owed on a loan: its posted balance, as a positive amount (Data model · Loan). */
export async function loanOwed(
  deps: Pick<LoanDeps, 'transactions'>,
  loan: Account,
): Promise<Money> {
  let minor = 0;
  for (const t of await deps.transactions.accountTransactions(loan.id)) {
    if (!COUNTED.has(t.status)) continue;
    for (const p of t.postings) {
      if (p.ref.type === 'account' && p.ref.id === loan.id) minor += p.amount.amountMinor;
    }
  }
  return money(-minor, loan.currency);
}

/** The loan's own series (Flow 4: loan-owned, read-only in Recurring). */
export async function loanSchedule(
  deps: Pick<LoanDeps, 'schedules'>,
  loanId: string,
): Promise<Schedule | null> {
  return (await deps.schedules.listSchedules()).find((s) => s.loanAccountId === loanId) ?? null;
}

/**
 * Plans the scheduled payments from what is really owed now (Flow 5 rules: the confirmed split
 * wins; the next rows recalculate from the real remaining principal). Rows still scheduled are
 * rewritten in place, extra ones removed and missing ones added, each with its own split.
 */
export async function planLoanPayments(deps: LoanDeps, loanId: string): Promise<void> {
  const loan = await deps.accounts.getAccount(loanId);
  const terms = loan?.loanTerms;
  const schedule = loan && (await loanSchedule(deps, loanId));
  if (!loan || !terms?.payFromAccountId || !schedule) return;

  const occurrences = await deps.transactions.seriesTransactions(schedule.id);
  const handled = occurrences.filter((t) => t.status !== 'scheduled').length;
  const waiting = occurrences.filter((t) => t.status === 'scheduled');
  const owed = await loanOwed(deps, loan);
  const rows = amortization(
    owed,
    terms,
    occurrence(schedule.startOn, schedule.recurrence, handled),
  );
  const interest = await deps.categories.getBuiltInCategory('interest');
  if (!interest) return;

  for (const [index, row] of rows.entries()) {
    const draft = buildTransaction('loan_payment', {
      fromAccountId: terms.payFromAccountId,
      loanAccountId: loan.id,
      interestCategoryId: interest.id,
      principal: row.principal,
      interest: row.interest,
      vat: row.vat,
    });
    const existing: Transaction | undefined = waiting[index];
    await deps.transactions.saveTransaction({
      ...(existing ?? {
        id: deps.ids.next(),
        seq: null,
        timeZone: deps.calendar.timeZone(),
        status: 'scheduled' as const,
        description: '',
        labelCategoryId: null,
        source: 'schedule' as const,
        scheduleId: schedule.id,
        installments: null,
      }),
      ...draft,
      occurredOn: row.dueOn,
      occurredAt: deps.calendar.atCurrentTime(row.dueOn),
    });
  }
  for (const extra of waiting.slice(rows.length)) {
    await deps.transactions.deleteTransaction(extra.id);
  }
  const first = rows[0];
  await deps.schedules.saveSchedule({
    ...schedule,
    end: { kind: 'after', times: handled + rows.length },
    nextIndex: null,
    template: first
      ? {
          change: {
            kind: 'loan_payment',
            fromAccountId: terms.payFromAccountId,
            loanAccountId: loan.id,
            principal: first.principal,
            interest: first.interest,
            vat: first.vat,
          },
          description: '',
        }
      : schedule.template,
  });
}

/** After a loan payment is confirmed, skipped, deleted or restored: the later ones recalculate. */
export async function replanAfter(deps: LoanDeps, payment: Transaction | null): Promise<void> {
  if (payment?.kind !== 'loan_payment') return;
  const loanLeg = payment.postings.find((p) => p.role === 'principal');
  if (loanLeg?.ref.type === 'account') await planLoanPayments(deps, loanLeg.ref.id);
}
