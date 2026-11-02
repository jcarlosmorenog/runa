import type { LoanTerms } from '@/domain/accounts';
import { DomainError } from '@/domain/errors';
import { INTEREST_VAT_RATE, assertLoanTerms, fixedPayment } from '@/domain/finance';
import { buildTransaction } from '@/domain/ledger';
import { type CurrencyCode, type Money, negate } from '@/domain/money';
import { Dec } from '@/domain/money/decimal';
import type { AccountWriter } from '@/domain/ports';
import type { LocalDate } from '@/domain/time';

import { assertNameFree } from '../accounts/create-account';
import { type LoanDeps, planLoanPayments } from './loan-payments';

export type CreateLoanDeps = LoanDeps & { accounts: LoanDeps['accounts'] & AccountWriter };

/** Flow 5 B · Loan: an existing loan, as on the bank statement today. */
export type LoanDraft = {
  readonly id: string;
  /** Ids fixed up front, so saving can safely run twice. */
  readonly openingId: string;
  readonly scheduleId: string;
  readonly name: string;
  /** The lender. */
  readonly institution: string | null;
  readonly currency: CurrencyCode;
  /** Remaining principal today. */
  readonly owed: Money;
  /** Yearly rate as a decimal string: 12.5 % = "0.125". */
  readonly annualRate: string;
  readonly vatOnInterest: boolean;
  readonly paymentsLeft: number;
  /** For "36 of 60"; null when unknown. */
  readonly totalPayments: number | null;
  /** Sets the payment day. */
  readonly nextPaymentOn: LocalDate;
  /** Where the scheduled payments come from; null = don't create them. */
  readonly payFromAccountId: string | null;
  readonly color: string;
};

/** The terms a draft describes, with its fixed payment (the live preview uses the same). */
export function loanTermsOf(
  draft: Omit<
    LoanDraft,
    'id' | 'openingId' | 'scheduleId' | 'name' | 'institution' | 'color' | 'nextPaymentOn'
  >,
): LoanTerms {
  if (draft.totalPayments !== null && draft.totalPayments < draft.paymentsLeft) {
    throw new DomainError('invalid_loan', 'Total payments must be at least the payments left');
  }
  const vatRate = draft.vatOnInterest ? INTEREST_VAT_RATE : '0';
  return {
    annualRate: draft.annualRate,
    vatRate,
    totalPayments: draft.totalPayments,
    paymentsBefore: draft.totalPayments === null ? 0 : draft.totalPayments - draft.paymentsLeft,
    payment: fixedPayment(draft.owed, draft.annualRate, vatRate, draft.paymentsLeft),
    payFromAccountId: draft.payFromAccountId,
  };
}

/**
 * Flow 5 B · Loan: the loan account owing `owed` (opening balance, never an expense), its terms
 * and, with a Pay from account, one loan-owned series of scheduled payments (Flow 4), each with
 * its principal · interest · VAT split from the amortization table.
 */
export async function createLoan(deps: CreateLoanDeps, draft: LoanDraft): Promise<void> {
  if (draft.owed.amountMinor <= 0) {
    throw new DomainError('invalid_amount', 'The remaining principal must be more than 0');
  }
  await assertNameFree(deps.accounts, draft.name);
  const terms = loanTermsOf(draft);
  assertLoanTerms(terms);
  const all = await deps.accounts.listAccounts({ includeArchived: true });
  await deps.accounts.saveAccount({
    id: draft.id,
    name: draft.name.trim(),
    type: 'loan',
    currency: draft.currency,
    institution: draft.institution?.trim() || null,
    cardTerms: null,
    loanTerms: terms,
    investmentTerms: null,
    assetTerms: null,
    icon: 'hand-coins',
    color: draft.color,
    archived: false,
    sortOrder: all.reduce((max, a) => Math.max(max, a.sortOrder + 1), 0),
  });
  const today = deps.calendar.today();
  await deps.transactions.saveTransaction({
    ...buildTransaction('opening_balance', { accountId: draft.id, balance: negate(draft.owed) }),
    id: draft.openingId,
    seq: null,
    occurredOn: today,
    occurredAt: deps.calendar.atCurrentTime(today),
    timeZone: deps.calendar.timeZone(),
    status: 'cleared',
    description: '',
    labelCategoryId: null,
    source: 'manual',
    scheduleId: null,
    installments: null,
  });
  if (!draft.payFromAccountId) return;
  await scheduleLoanPayments(deps, {
    loanId: draft.id,
    scheduleId: draft.scheduleId,
    firstPaymentOn: draft.nextPaymentOn,
    payments: draft.paymentsLeft,
    payFromAccountId: draft.payFromAccountId,
    owed: draft.owed,
  });
}

/**
 * The loan-owned series (Flow 4: read-only, Managed by … loan): monthly from the first payment,
 * then every scheduled payment planned with its split from what is owed.
 */
export async function scheduleLoanPayments(
  deps: LoanDeps,
  plan: {
    loanId: string;
    scheduleId: string;
    firstPaymentOn: LocalDate;
    payments: number;
    payFromAccountId: string;
    owed: Money;
  },
): Promise<void> {
  await deps.schedules.saveSchedule({
    id: plan.scheduleId,
    recurrence: { frequency: 'monthly' },
    startOn: plan.firstPaymentOn,
    end: { kind: 'after', times: plan.payments },
    amountVaries: false,
    template: {
      change: {
        kind: 'loan_payment',
        fromAccountId: plan.payFromAccountId,
        loanAccountId: plan.loanId,
        principal: plan.owed,
        interest: plan.owed,
        vat: plan.owed,
      },
      description: '',
    },
    nextIndex: null,
    loanAccountId: plan.loanId,
  });
  await planLoanPayments(deps, plan.loanId);
}

/** "12.5" (%) typed in the form → "0.125"; null when it isn't a rate from 0 to 100 %. */
export function rateFromPercent(text: string): string | null {
  const typed = text.trim().replace(',', '.');
  if (!/^\d+(\.\d+)?$/.test(typed)) return null;
  const rate = new Dec(typed).div(100);
  return rate.greaterThan(1) ? null : rate.toString();
}
