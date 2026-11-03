import { interestEarnedOf } from '@/domain/categories';
import { DomainError } from '@/domain/errors';
import { type Transaction, type TransactionDraft, buildTransaction } from '@/domain/ledger';
import { type CurrencyCode, type Money, money } from '@/domain/money';
import type {
  AccountReader,
  AccountWriter,
  CategoryReader,
  LedgerQueries,
  LocalCalendar,
  TransactionWriter,
} from '@/domain/ports';
import type { LocalDate } from '@/domain/time';

import { assertNameFree } from '../accounts/create-account';
import { ASSET_KIND_ICON } from './record-asset-purchase';

export type LendingDeps = {
  accounts: AccountReader & AccountWriter;
  categories: CategoryReader;
  transactions: TransactionWriter;
  ledger: Pick<LedgerQueries, 'asset'>;
  calendar: LocalCalendar;
};

/** Flow 5 B · Money lent: who owes it, how much today, and where the money left from (optional). */
export type LendingDraft = {
  readonly id: string;
  /** The lending entry (Lent from) or the opening balance (an old loan). */
  readonly entryId: string;
  readonly name: string;
  readonly currency: CurrencyCode;
  /** Still owed to you today. */
  readonly amount: Money;
  readonly borrower: string;
  readonly annualRate: string | null;
  readonly expectedRepaymentOn: LocalDate | null;
  /** Records the money leaving that account today; null for an old loan. */
  readonly lentFromAccountId: string | null;
  readonly color: string;
};

function save(
  deps: LendingDeps,
  id: string,
  draft: TransactionDraft,
  occurredOn: LocalDate,
): Promise<Transaction> {
  return deps.transactions.saveTransaction({
    ...draft,
    id,
    seq: null,
    occurredOn,
    occurredAt: deps.calendar.atCurrentTime(occurredOn),
    timeZone: deps.calendar.timeZone(),
    status: 'cleared',
    description: '',
    labelCategoryId: null,
    source: 'manual',
    scheduleId: null,
    installments: null,
  });
}

/** An open cash or bank account in `currency`: where lent money leaves from or comes back to. */
async function cashOrBank(deps: LendingDeps, id: string, currency: CurrencyCode) {
  const account = await deps.accounts.getAccount(id);
  if (!account || account.archived || !(account.type === 'cash' || account.type === 'bank')) {
    throw new DomainError('unknown_account', 'Use a cash or bank account');
  }
  if (account.currency !== currency) {
    throw new DomainError('currency_mismatch', `Use an account in ${currency}`);
  }
  return account;
}

/** The open money-lent asset and what is still owed. */
async function lentOf(deps: LendingDeps, id: string) {
  const view = await deps.ledger.asset(id).get();
  if (!view || view.account.archived || !view.account.assetTerms?.lending) {
    throw new DomainError('unknown_account', `No money lent ${id}`);
  }
  return view;
}

function assertPastOrToday(deps: LendingDeps, day: LocalDate) {
  if (day > deps.calendar.today()) throw new DomainError('invalid_date', 'Today or an earlier day');
}

/**
 * Flow 5 B · Money lent: the asset at what's owed today. Lent from an account: From −amount ·
 * Money lent +amount today; an old loan: an opening balance. Never in Net balance.
 */
export async function createLending(deps: LendingDeps, draft: LendingDraft): Promise<void> {
  await assertNameFree(deps.accounts, draft.name);
  const borrower = draft.borrower.trim();
  if (!borrower) throw new DomainError('invalid_amount', 'Who owes it');
  if (draft.amount.currency !== draft.currency || draft.amount.amountMinor <= 0) {
    throw new DomainError('invalid_amount', `More than 0 in ${draft.currency}`);
  }
  const from = draft.lentFromAccountId
    ? await cashOrBank(deps, draft.lentFromAccountId, draft.currency)
    : null;
  const today = deps.calendar.today();
  const all = await deps.accounts.listAccounts({ includeArchived: true });
  await deps.accounts.saveAccount({
    id: draft.id,
    name: draft.name.trim(),
    type: 'asset',
    currency: draft.currency,
    institution: null,
    cardTerms: null,
    loanTerms: null,
    investmentTerms: null,
    assetTerms: {
      kind: 'lending',
      purchasePrice: null,
      acquiredOn: from ? today : null,
      linkedLoanId: null,
      lending: {
        borrower,
        annualRate: draft.annualRate,
        expectedRepaymentOn: draft.expectedRepaymentOn,
      },
    },
    icon: ASSET_KIND_ICON.lending,
    color: draft.color,
    archived: false,
    sortOrder: all.reduce((max, a) => Math.max(max, a.sortOrder + 1), 0),
  });
  await save(
    deps,
    draft.entryId,
    from
      ? buildTransaction('lending', {
          fromAccountId: from.id,
          lentAccountId: draft.id,
          amount: draft.amount,
        })
      : buildTransaction('opening_balance', { accountId: draft.id, balance: draft.amount }),
    today,
  );
}

export type LendMoreInput = {
  readonly id: string;
  readonly accountId: string;
  readonly fromAccountId: string;
  readonly amount: Money;
  readonly occurredOn: LocalDate;
};

/** Flow 5 G · Lend more: From −amount · Money lent +amount. Undo = deleteEntry. */
export async function lendMore(deps: LendingDeps, input: LendMoreInput): Promise<Transaction> {
  const view = await lentOf(deps, input.accountId);
  assertPastOrToday(deps, input.occurredOn);
  const from = await cashOrBank(deps, input.fromAccountId, view.value.currency);
  return save(
    deps,
    input.id,
    buildTransaction('lending', {
      fromAccountId: from.id,
      lentAccountId: view.account.id,
      amount: input.amount,
    }),
    input.occurredOn,
  );
}

export type RepaymentInput = {
  readonly id: string;
  readonly accountId: string;
  readonly intoAccountId: string;
  /** Everything that came in. */
  readonly amount: Money;
  /** Of which interest (income). */
  readonly interest: Money;
  /** The income category for the interest; null = Interest earned (or Other income). */
  readonly interestCategoryId: string | null;
  readonly occurredOn: LocalDate;
};

/**
 * Flow 5 G · Record repayment: the principal lowers what's owed, the interest is income. The
 * principal is at most what's owed; interest alone is an income entry. Undo = deleteEntry.
 */
export async function recordRepayment(
  deps: LendingDeps,
  input: RepaymentInput,
): Promise<Transaction> {
  const view = await lentOf(deps, input.accountId);
  assertPastOrToday(deps, input.occurredOn);
  const code = view.value.currency;
  const into = await cashOrBank(deps, input.intoAccountId, code);
  if (input.amount.currency !== code || input.interest.currency !== code) {
    throw new DomainError('currency_mismatch', `In ${code}`);
  }
  const principal = money(input.amount.amountMinor - input.interest.amountMinor, code);
  if (principal.amountMinor < 0) {
    throw new DomainError('invalid_amount', 'The interest is part of the amount');
  }
  if (principal.amountMinor > view.value.amountMinor) {
    throw new DomainError('invalid_amount', 'More than what is owed');
  }
  let categoryId = input.interestCategoryId;
  if (input.interest.amountMinor > 0 && !categoryId) {
    const income = await deps.categories.listCategories({ type: 'income', includeHidden: true });
    categoryId = interestEarnedOf(income)?.id ?? null;
  }
  if (categoryId) {
    const category = await deps.categories.getCategory(categoryId);
    if (!category || category.type !== 'income') {
      throw new DomainError('invalid_category', 'Interest goes to an income category');
    }
  }
  // Only interest: nothing comes off what's owed, so it's an income entry (Interest earned).
  if (principal.amountMinor === 0) {
    if (!categoryId) throw new DomainError('invalid_category', 'No income category for interest');
    return save(
      deps,
      input.id,
      buildTransaction('income', { accountId: into.id, categoryId, amount: input.interest }),
      input.occurredOn,
    );
  }
  return save(
    deps,
    input.id,
    buildTransaction('lending_repayment', {
      lentAccountId: view.account.id,
      intoAccountId: into.id,
      principal,
      interest: input.interest,
      interestCategoryId: categoryId,
    }),
    input.occurredOn,
  );
}
