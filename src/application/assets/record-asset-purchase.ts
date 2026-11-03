import type { AssetKind } from '@/domain/accounts';
import { DomainError } from '@/domain/errors';
import { INTEREST_VAT_RATE, amortization, assertLoanTerms, fixedPayment } from '@/domain/finance';
import { type Transaction, buildTransaction } from '@/domain/ledger';
import { type CurrencyCode, type Money, money } from '@/domain/money';
import type { AccountWriter } from '@/domain/ports';
import { occurrence } from '@/domain/schedules';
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
  /**
   * Back-dated purchase (Flow 6 D): the payments already due were paid outside Runa. They count
   * as paid without moving money; the loan starts at the principal left after them.
   */
  readonly paidOutside: boolean;
  readonly color: string;
};

/** Flow 6 E · a fee: spending in Fees, paid from a Cash or Bank account or added to the loan. */
export type PurchaseFeeDraft = {
  readonly amount: Money;
  /** null = added to the loan. */
  readonly fromAccountId: string | null;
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
  readonly fees: readonly PurchaseFeeDraft[];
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
  const payers = [draft.downPayment?.fromAccountId, ...draft.fees.map((f) => f.fromAccountId)];
  for (const id of new Set(payers.filter((p): p is string => !!p))) {
    const account = await deps.accounts.getAccount(id);
    if (!account || account.archived || (account.type !== 'bank' && account.type !== 'cash')) {
      throw new DomainError('unknown_account', 'Purchases are paid from Cash or a Bank');
    }
    if (account.currency !== draft.currency) {
      throw new DomainError('currency_mismatch', `Exchange to ${draft.currency} first`);
    }
  }
  const feesCategory = draft.fees.length ? await deps.categories.getBuiltInCategory('fees') : null;
  // Validates the amounts before anything is saved.
  const postings = buildTransaction('asset_purchase', {
    assetAccountId: draft.assetId,
    price: draft.price,
    downPayment: draft.downPayment,
    loan: loan ? { loanAccountId: loan.id, amount: loan.amount } : null,
    fees: draft.fees,
    feesCategoryId: feesCategory?.id ?? null,
  });
  // Fees added to the loan are borrowed too (Flow 6 E: 300,000 + 6,000 fees).
  const principal = loan
    ? money(
        loan.amount.amountMinor +
          draft.fees
            .filter((f) => f.fromAccountId === null)
            .reduce((sum, f) => sum + f.amount.amountMinor, 0),
        draft.currency,
      )
    : null;

  const all = await deps.accounts.listAccounts({ includeArchived: true });
  const sortOrder = all.reduce((max, a) => Math.max(max, a.sortOrder + 1), 0);
  // Payments due before today that were paid outside Runa (Flow 6 D).
  let repaid = { count: 0, principal: 0 };
  if (loan && principal) {
    const vatRate = loan.vatOnInterest ? INTEREST_VAT_RATE : '0';
    const payment = purchaseLoanPayment({ ...loan, amount: principal });
    const due = amortization(
      principal,
      { annualRate: loan.annualRate, vatRate, payment },
      loan.firstPaymentOn,
    ).filter((row) => row.dueOn < deps.calendar.today());
    if (loan.paidOutside && due.length > 0) {
      repaid = {
        count: due.length,
        principal: due.reduce((sum, row) => sum + row.principal.amountMinor, 0),
      };
    }
  }
  if (loan && principal) {
    const terms = {
      annualRate: loan.annualRate,
      vatRate: loan.vatOnInterest ? INTEREST_VAT_RATE : '0',
      totalPayments: loan.months,
      paymentsBefore: repaid.count,
      payment: purchaseLoanPayment({ ...loan, amount: principal }),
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
      investmentTerms: null,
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
    investmentTerms: null,
    assetTerms: {
      kind: draft.kind,
      purchasePrice: draft.price,
      acquiredOn: draft.purchasedOn,
      linkedLoanId: loan?.id ?? null,
      lending: null,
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
  if (loan && principal && repaid.count > 0) {
    // Repaid outside Runa: the principal already paid comes back from Opening Balance (no money
    // moves, not in Net balance).
    await saveOpening(deps, loan.id, money(repaid.principal, draft.currency), draft.purchasedOn);
  }
  if (loan && principal && loan.payFromAccountId && repaid.count < loan.months) {
    await scheduleLoanPayments(deps, {
      loanId: loan.id,
      scheduleId: loan.scheduleId,
      firstPaymentOn: occurrence(loan.firstPaymentOn, { frequency: 'monthly' }, repaid.count),
      payments: loan.months - repaid.count,
      payFromAccountId: loan.payFromAccountId,
      owed: money(principal.amountMinor - repaid.principal, draft.currency),
    });
  }
  return { assetId: draft.assetId, loanId: loan?.id ?? null, purchaseId: draft.purchaseId };
}

async function saveOpening(deps: AssetPurchaseDeps, loanId: string, amount: Money, day: LocalDate) {
  await deps.transactions.saveTransaction({
    ...buildTransaction('opening_balance', { accountId: loanId, balance: amount }),
    id: deps.ids.next(),
    seq: null,
    occurredOn: day,
    occurredAt: deps.calendar.atCurrentTime(day),
    timeZone: deps.calendar.timeZone(),
    status: 'cleared',
    description: '',
    labelCategoryId: null,
    source: 'manual',
    scheduleId: null,
    installments: null,
  });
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

const POSTED = new Set(['cleared', 'pending']);

/** The asset and loan a purchase entry created, read from its postings. */
export async function purchaseOf(
  deps: Pick<AssetPurchaseDeps, 'transactions'>,
  purchaseId: string,
): Promise<{ receipt: AssetPurchaseReceipt; purchase: Transaction }> {
  const purchase = await deps.transactions.getTransaction(purchaseId);
  if (!purchase || purchase.kind !== 'asset_purchase') {
    throw new DomainError('unknown_transaction', `No purchase ${purchaseId}`);
  }
  const accountOf = (leg: Transaction['postings'][number] | undefined) =>
    leg?.ref.type === 'account' ? leg.ref.id : null;
  const asset = purchase.postings.find((p) => p.amount.amountMinor > 0 && p.ref.type === 'account');
  const loan = purchase.postings.find((p) => p.role === 'principal');
  return {
    purchase,
    receipt: { assetId: accountOf(asset)!, loanId: accountOf(loan), purchaseId },
  };
}

/** Flow 6 H · Date and description of the purchase entry; amounts never change here. */
export async function updatePurchase(
  deps: AssetPurchaseDeps,
  purchaseId: string,
  edit: { occurredOn: LocalDate; description: string },
): Promise<void> {
  const { purchase } = await purchaseOf(deps, purchaseId);
  if (edit.occurredOn > deps.calendar.today()) {
    throw new DomainError('invalid_date', 'Purchases can’t be scheduled');
  }
  await deps.transactions.saveTransaction({
    ...purchase,
    occurredOn: edit.occurredOn,
    occurredAt: deps.calendar.atCurrentTime(edit.occurredOn),
    description: edit.description.trim(),
  });
}

/**
 * Flow 6 H · Delete purchase: removes the asset, the loan and its scheduled payments, while
 * nothing has happened on them. Blocked once a loan payment was made (or the asset changed).
 */
export async function deletePurchase(deps: AssetPurchaseDeps, purchaseId: string): Promise<void> {
  const { receipt } = await purchaseOf(deps, purchaseId);
  const activity = async (accountId: string) =>
    (await deps.transactions.accountTransactions(accountId)).some(
      (t) => t.id !== purchaseId && t.kind !== 'opening_balance' && POSTED.has(t.status),
    );
  if ((await activity(receipt.assetId)) || (receipt.loanId && (await activity(receipt.loanId)))) {
    throw new DomainError('has_entries', 'This purchase has activity');
  }
  await undoAssetPurchase(deps, receipt);
}
