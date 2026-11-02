import type { LoanTerms } from '@/domain/accounts';
import { DomainError } from '@/domain/errors';
import { INTEREST_VAT_RATE, assertLoanTerms, fixedPayment } from '@/domain/finance';
import type { Money } from '@/domain/money';

import { loadLoan, type LoanWriteDeps } from './extra-payment';
import { loanOwed, loanSchedule, planLoanPayments } from './loan-payments';

/** Flow 5 E · Edit terms: what the bank changed. Paid rows never change. */
export type LoanTermsEdit = {
  /** Yearly rate as a decimal string: 11 % = "0.11". */
  readonly annualRate: string;
  readonly vatOnInterest: boolean;
  readonly paymentsLeft: number;
};

const POSTED = new Set(['cleared', 'pending']);

/**
 * The terms after an edit: the payment that repays `owed` in the payments left at the new rate.
 * A known total follows the payments made plus the payments left (`paid` counts both before Runa
 * and in Runa).
 */
export function editedTerms(
  terms: LoanTerms,
  owed: Money,
  paid: number,
  edit: LoanTermsEdit,
): LoanTerms {
  if (!Number.isInteger(edit.paymentsLeft) || edit.paymentsLeft < 1) {
    throw new DomainError('invalid_loan', 'At least 1 payment left');
  }
  const vatRate = edit.vatOnInterest ? INTEREST_VAT_RATE : '0';
  return {
    ...terms,
    annualRate: edit.annualRate,
    vatRate,
    totalPayments: terms.totalPayments === null ? null : paid + edit.paymentsLeft,
    payment:
      owed.amountMinor > 0
        ? fixedPayment(owed, edit.annualRate, vatRate, edit.paymentsLeft)
        : terms.payment,
  };
}

/** Saves the edited terms and re-plans the scheduled payments from the next one. */
export async function updateLoanTerms(
  deps: LoanWriteDeps,
  loanId: string,
  edit: LoanTermsEdit,
): Promise<void> {
  const { loan, terms } = await loadLoan(deps, loanId);
  const schedule = await loanSchedule(deps, loanId);
  const posted = schedule
    ? (await deps.transactions.seriesTransactions(schedule.id)).filter((t) => POSTED.has(t.status))
        .length
    : 0;
  const next = editedTerms(terms, await loanOwed(deps, loan), terms.paymentsBefore + posted, edit);
  assertLoanTerms(next);
  await deps.accounts.saveAccount({ ...loan, loanTerms: next });
  await planLoanPayments(deps, loanId);
}

/**
 * Flow 5 H for loans: a loan with no payments made in Runa can be deleted, with its opening
 * balance, its series and the payments still scheduled. Otherwise it is archived once paid off.
 */
export async function deleteLoan(deps: LoanWriteDeps, loanId: string): Promise<void> {
  await loadLoan(deps, loanId);
  const all = await deps.transactions.accountTransactions(loanId);
  if (all.some((t) => t.kind !== 'opening_balance' && POSTED.has(t.status))) {
    throw new DomainError('has_entries', 'This loan has payments; archive it once paid off');
  }
  const schedule = await loanSchedule(deps, loanId);
  for (const t of all) await deps.transactions.deleteTransaction(t.id);
  if (schedule) await deps.schedules.deleteSchedule(schedule.id);
  await deps.accounts.deleteAccount(loanId);
}
