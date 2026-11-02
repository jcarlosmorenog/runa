import type { AssetKind } from '@/domain/accounts';
import { DomainError } from '@/domain/errors';
import { INTEREST_VAT_RATE, assertLoanTerms, fixedPayment } from '@/domain/finance';
import { buildTransaction } from '@/domain/ledger';
import type { CurrencyCode, Money } from '@/domain/money';
import type { AccountWriter } from '@/domain/ports';
import type { LocalDate } from '@/domain/time';

import { assertNameFree } from '../accounts/create-account';
import { type LoanDeps, loanSchedule, scheduleLoanPayments } from '../loans';

export type AssetPurchaseDeps = LoanDeps & { accounts: LoanDeps['accounts'] & AccountWriter };

/** Flow 6 · the new loan (step 3), when part of the price is borrowed. */
export type PurchaseLoanDraft = {
  readonly id: string;
  readonly scheduleId: string;
  readonly name: string;
  readonly lender: string | null;
  readonly amount: Money;
  /** Yearly rate as a decimal string: 12.5 % = "0.125". */
  readonly annualRate: string;
  readonly vatOnInterest: boolean;
  readonly months: number;
  readonly firstPaymentOn: LocalDate;
  /** Where the scheduled payments come from; null = don't schedule them. */
  readonly payFromAccountId: string | null;
  readonly color: string;
};

/** Flow 6 · the whole purchase as the wizard collects it. Ids fixed up front (safe to retry). */
export type AssetPurchaseDraft = {
  readonly assetId: string;
  readonly purchaseId: string;
  readonly name: string;
  readonly kind: AssetKind;
  readonly currency: CurrencyCode;
  readonly price: Money;
  readonly purchasedOn: LocalDate;
  readonly icon: string;
  readonly color: string;
  /** Savings: from a Cash or Bank account, or null when the balances already reflect it. */
  readonly downPayment: { readonly fromAccountId: string | null; readonly amount: Money } | null;
  readonly loan: PurchaseLoanDraft | null;
};

/** What Undo removes. */
export type AssetPurchaseReceipt = {
  readonly assetId: string;
  readonly loanId: string | null;
  readonly purchaseId: string;
};

/** Flow 6 B: the icon each kind starts with. */
export const ASSET_KIND_ICON: Record<AssetKind, string> = {
  vehicle: 'car-front',
  real_estate: 'house',
  other: 'gem',
  lending: 'hand-coins',
};

/** The loan's fixed payment for the preview and the terms (French method, Flow 5 rules). */
export function purchaseLoanPayment(
  loan: Pick<PurchaseLoanDraft, 'amount' | 'annualRate' | 'vatOnInterest' | 'months'>,
) {
  return fixedPayment(
    loan.amount,
    loan.annualRate,
    loan.vatOnInterest ? INTEREST_VAT_RATE : '0',
    loan.months,
  );
}

/**
 * Flow 6 · Save purchase: the asset (starting value = price), the loan with its terms and
 * loan-owned scheduled payments, and one asset purchase entry (S4: Car +400,000 · BBVA −100,000 ·
 * Loan −300,000). Not spending: Net worth and Net balance don't move.
 */
export async function recordAssetPurchase(
  deps: AssetPurchaseDeps,
  draft: AssetPurchaseDraft,
): Promise<AssetPurchaseReceipt> {
  if (draft.purchasedOn > deps.calendar.today()) {
    throw new DomainError('invalid_date', 'Purchases can’t be scheduled');
  }
  await assertNameFree(deps.accounts, draft.name);
  const loan = draft.loan;
  if (loan) {
    await assertNameFree(deps.accounts, loan.name);
    if (loan.name.trim().toLocaleLowerCase() === draft.name.trim().toLocaleLowerCase()) {
      throw new DomainError('duplicate_name', 'The asset and the loan need different names');
    }
    if (!Number.isInteger(loan.months) || loan.months < 1 || loan.months > 480) {
      throw new DomainError('invalid_loan', 'A term is 1 to 480 months');
    }
    if (loan.firstPaymentOn <= draft.purchasedOn) {
      throw new DomainError('invalid_date', 'The first payment comes after the purchase');
    }
  }
  const from = draft.downPayment?.fromAccountId;
  if (from) {
    const account = await deps.accounts.getAccount(from);
    if (!account || account.archived || (account.type !== 'bank' && account.type !== 'cash')) {
      throw new DomainError('unknown_account', 'A down payment comes from Cash or a Bank');
    }
    if (account.currency !== draft.currency) {
      throw new DomainError('currency_mismatch', `Exchange to ${draft.currency} first`);
    }
  }
  // Validates the amounts before anything is saved.
  const postings = buildTransaction('asset_purchase', {
    assetAccountId: draft.assetId,
    price: draft.price,
    downPayment: draft.downPayment,
    loan: loan ? { loanAccountId: loan.id, amount: loan.amount } : null,
    fees: [],
    feesCategoryId: null,
  });

  const all = await deps.accounts.listAccounts({ includeArchived: true });
  const sortOrder = all.reduce((max, a) => Math.max(max, a.sortOrder + 1), 0);
  if (loan) {
    const terms = {
      annualRate: loan.annualRate,
      vatRate: loan.vatOnInterest ? INTEREST_VAT_RATE : '0',
      totalPayments: loan.months,
      paymentsBefore: 0,
      payment: purchaseLoanPayment(loan),
      payFromAccountId: loan.payFromAccountId,
    };
    assertLoanTerms(terms);
    await deps.accounts.saveAccount({
      id: loan.id,
      name: loan.name.trim(),
      type: 'loan',
      currency: draft.currency,
      institution: loan.lender?.trim() || null,
      cardTerms: null,
      loanTerms: terms,
      assetTerms: null,
      icon: 'hand-coins',
      color: loan.color,
      archived: false,
      sortOrder: sortOrder + 1,
    });
  }
  await deps.accounts.saveAccount({
    id: draft.assetId,
    name: draft.name.trim(),
    type: 'asset',
    currency: draft.currency,
    institution: null,
    cardTerms: null,
    loanTerms: null,
    assetTerms: {
      kind: draft.kind,
      purchasePrice: draft.price,
      acquiredOn: draft.purchasedOn,
      linkedLoanId: loan?.id ?? null,
    },
    icon: draft.icon,
    color: draft.color,
    archived: false,
    sortOrder,
  });
  await deps.transactions.saveTransaction({
    ...postings,
    id: draft.purchaseId,
    seq: null,
    occurredOn: draft.purchasedOn,
    occurredAt: deps.calendar.atCurrentTime(draft.purchasedOn),
    timeZone: deps.calendar.timeZone(),
    status: 'cleared',
    description: '',
    labelCategoryId: null,
    source: 'manual',
    scheduleId: null,
    installments: null,
  });
  if (loan?.payFromAccountId) {
    await scheduleLoanPayments(deps, {
      loanId: loan.id,
      scheduleId: loan.scheduleId,
      firstPaymentOn: loan.firstPaymentOn,
      payments: loan.months,
      payFromAccountId: loan.payFromAccountId,
      owed: loan.amount,
    });
  }
  return { assetId: draft.assetId, loanId: loan?.id ?? null, purchaseId: draft.purchaseId };
}

/** Undo (Flow 6 G): everything the purchase created goes. */
export async function undoAssetPurchase(
  deps: AssetPurchaseDeps,
  receipt: AssetPurchaseReceipt,
): Promise<void> {
  if (receipt.loanId) {
    const schedule = await loanSchedule(deps, receipt.loanId);
    for (const t of await deps.transactions.accountTransactions(receipt.loanId)) {
      await deps.transactions.deleteTransaction(t.id);
    }
    if (schedule) await deps.schedules.deleteSchedule(schedule.id);
  }
  await deps.transactions.deleteTransaction(receipt.purchaseId);
  await deps.accounts.deleteAccount(receipt.assetId);
  if (receipt.loanId) await deps.accounts.deleteAccount(receipt.loanId);
}
