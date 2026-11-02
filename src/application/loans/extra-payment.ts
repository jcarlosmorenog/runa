import type { LoanTerms } from '@/domain/accounts';
import { DomainError } from '@/domain/errors';
import { extraPaymentOptions } from '@/domain/finance';
import { type Money, money } from '@/domain/money';
import type { AccountWriter } from '@/domain/ports';
import { occurrence } from '@/domain/schedules';
import type { LocalDate } from '@/domain/time';

import { draftFor } from '../ledger/drafts';
import { type LoanDeps, loanOwed, loanSchedule, planLoanPayments } from './loan-payments';

export type LoanWriteDeps = LoanDeps & { accounts: LoanDeps['accounts'] & AccountWriter };

/** S11: what to do with the payments left after paying principal early. */
export type ExtraPaymentApply = 'term' | 'payment';

export type ExtraPaymentInput = {
  /** Fixed up front, so saving can safely run twice. */
  readonly id: string;
  readonly loanAccountId: string;
  readonly fromAccountId: string;
  readonly amount: Money;
  readonly occurredOn: LocalDate;
  readonly apply: ExtraPaymentApply;
};

/** Undo puts the terms back as they were and removes the payment. */
export type ExtraPaymentReceipt = {
  readonly transactionId: string;
  readonly loanAccountId: string;
  readonly previousTerms: LoanTerms;
};

/** The loan and its terms, or an error when the account isn't a loan. */
export async function loadLoan(deps: Pick<LoanDeps, 'accounts'>, loanId: string) {
  const loan = await deps.accounts.getAccount(loanId);
  if (!loan?.loanTerms || loan.type !== 'loan') {
    throw new DomainError('unknown_account', `No loan ${loanId}`);
  }
  return { loan, terms: loan.loanTerms };
}

/** The next scheduled payment's day, or a month from today for a loan without a plan. */
export async function nextDueOn(deps: LoanDeps, loanId: string): Promise<LocalDate> {
  const schedule = await loanSchedule(deps, loanId);
  const waiting = schedule
    ? (await deps.transactions.seriesTransactions(schedule.id)).filter(
        (t) => t.status === 'scheduled',
      )
    : [];
  return waiting[0]?.occurredOn ?? occurrence(deps.calendar.today(), { frequency: 'monthly' }, 1);
}

/**
 * S11: From −amount · Loan +amount, all to principal (not an expense). Reduce term keeps the
 * payment so the plan ends sooner; reduce payment keeps the number of payments, each smaller.
 * The scheduled payments re-plan from the new remaining principal.
 */
export async function recordExtraPayment(
  deps: LoanWriteDeps,
  input: ExtraPaymentInput,
): Promise<ExtraPaymentReceipt> {
  const { loan, terms } = await loadLoan(deps, input.loanAccountId);
  if (input.occurredOn > deps.calendar.today()) {
    throw new DomainError('invalid_date', 'An extra payment is made today or earlier');
  }
  const owed = await loanOwed(deps, loan);
  const options = extraPaymentOptions(owed, terms, input.amount, await nextDueOn(deps, loan.id));
  const { draft } = await draftFor(deps, {
    kind: 'loan_payment',
    fromAccountId: input.fromAccountId,
    loanAccountId: loan.id,
    principal: input.amount,
    interest: money(0, loan.currency),
    vat: money(0, loan.currency),
  });
  await deps.transactions.saveTransaction({
    ...draft,
    id: input.id,
    seq: null,
    occurredOn: input.occurredOn,
    occurredAt: deps.calendar.atCurrentTime(input.occurredOn),
    timeZone: deps.calendar.timeZone(),
    status: 'cleared',
    description: '',
    labelCategoryId: null,
    source: 'manual',
    scheduleId: null,
    installments: null,
  });
  if (input.apply === 'payment' && options.reducePayment.count > 0) {
    await deps.accounts.saveAccount({
      ...loan,
      loanTerms: { ...terms, payment: options.reducePayment.payment },
    });
  }
  await planLoanPayments(deps, loan.id);
  return { transactionId: input.id, loanAccountId: loan.id, previousTerms: terms };
}

export async function undoExtraPayment(
  deps: LoanWriteDeps,
  receipt: ExtraPaymentReceipt,
): Promise<void> {
  const { loan } = await loadLoan(deps, receipt.loanAccountId);
  await deps.transactions.deleteTransaction(receipt.transactionId);
  await deps.accounts.saveAccount({ ...loan, loanTerms: receipt.previousTerms });
  await planLoanPayments(deps, loan.id);
}
