import type { Account } from '@/domain/accounts';
import type { Category } from '@/domain/categories';
import type { Transaction, TransactionDraft } from '@/domain/ledger';
import { currency, roundToMinor } from '@/domain/money';
import { localDate } from '@/domain/time';

// Accounts and categories used by the Notion scenarios (page 6, S1–S11).
export const MXN = currency('MXN');
export const USD = currency('USD');

export const ACCOUNTS = {
  bbva: 'acc-bbva-mxn',
  cash: 'acc-cash-mxn',
  wiseUsd: 'acc-wise-usd',
} as const;

export const CATEGORIES = {
  food: 'cat-food',
  salary: 'cat-salary',
  fees: 'cat-fees',
  interest: 'cat-interest',
  interestEarned: 'cat-interest-earned',
} as const;

/** Money from major units written as in Notion, e.g. mxn(2030) = 2,030.00 MXN. */
export const mxn = (major: number | string) => roundToMinor(String(major), MXN);
export const usd = (major: number | string) => roundToMinor(String(major), USD);

export function anAccount(overrides: Partial<Account> = {}): Account {
  return {
    id: ACCOUNTS.bbva,
    name: 'BBVA Débito',
    type: 'bank',
    currency: MXN,
    institution: null,
    cardTerms: null,
    loanTerms: null,
    investmentTerms: null,
    assetTerms: null,
    icon: 'landmark',
    color: 'blue',
    archived: false,
    sortOrder: 0,
    ...overrides,
  };
}

export function aCategory(overrides: Partial<Category> = {}): Category {
  return {
    id: CATEGORIES.food,
    name: 'Food',
    type: 'expense',
    parentId: null,
    icon: 'utensils',
    color: 'orange',
    hidden: false,
    sortOrder: 0,
    builtIn: null,
    seedKey: null,
    ...overrides,
  };
}

/** The scenario accounts and categories, so postings can reference them. */
export const SCENARIO_ACCOUNTS: readonly Account[] = [
  anAccount(),
  anAccount({ id: ACCOUNTS.cash, name: 'Efectivo', type: 'cash', sortOrder: 1 }),
  anAccount({ id: ACCOUNTS.wiseUsd, name: 'Wise', currency: USD, sortOrder: 2 }),
];

export const SCENARIO_CATEGORIES: readonly Category[] = [
  aCategory(),
  aCategory({ id: CATEGORIES.salary, name: 'Salary', type: 'income' }),
  aCategory({ id: CATEGORIES.fees, name: 'Fees', builtIn: 'fees', sortOrder: 9 }),
  aCategory({ id: CATEGORIES.interest, name: 'Interest', builtIn: 'interest', sortOrder: 10 }),
];

/** Interest earned (R11 seed): money-lent interest; saved by the tests that need it. */
export const INTEREST_EARNED = aCategory({
  id: CATEGORIES.interestEarned,
  name: 'Interest earned',
  type: 'income',
  seedKey: 'interest_earned',
  sortOrder: 1,
});

export function aTransaction(
  draft: TransactionDraft,
  overrides: Partial<Transaction> = {},
): Transaction {
  return {
    ...draft,
    id: 'txn-0001',
    seq: null,
    occurredOn: localDate('2026-10-05'),
    occurredAt: Date.UTC(2026, 9, 5, 18, 0),
    timeZone: 'America/Mexico_City',
    status: 'cleared',
    description: '',
    labelCategoryId: null,
    source: 'manual',
    scheduleId: null,
    installments: null,
    ...overrides,
  };
}
