import { type Account, type AccountDraft, toAccount } from '@/domain/accounts';
import { DomainError } from '@/domain/errors';
import { ACCOUNT_GROUPS } from '@/domain/finance';
import { type Transaction, buildTransaction } from '@/domain/ledger';
import { type CurrencyCode, type Money, money, subtract } from '@/domain/money';
import type {
  AccountReader,
  AccountWriter,
  CategoryReader,
  IdGenerator,
  LedgerQueries,
  LocalCalendar,
  TransactionReader,
  TransactionWriter,
} from '@/domain/ports';
import type { LocalDate } from '@/domain/time';

import { assertNameFree } from './create-account';

export type ManageAccountsDeps = {
  accounts: AccountReader & AccountWriter;
  categories: CategoryReader;
  transactions: TransactionReader & TransactionWriter;
  ledger: LedgerQueries;
  ids: IdGenerator;
  calendar: LocalCalendar;
};

/** What Edit can change (Flow 5 H): the form without today's balance. */
export type AccountEdit = Omit<AccountDraft, 'id' | 'openingId' | 'balance'>;

async function load(deps: Pick<ManageAccountsDeps, 'accounts'>, id: string) {
  const account = await deps.accounts.getAccount(id);
  if (!account) throw new DomainError('unknown_account', `No account ${id}`);
  return account;
}

async function usage(deps: Pick<ManageAccountsDeps, 'transactions'>, id: string) {
  const all = await deps.transactions.accountTransactions(id);
  return {
    openings: all.filter((t) => t.kind === 'opening_balance'),
    entries: all.filter((t) => t.kind !== 'opening_balance'),
  };
}

/**
 * Edit account: name, bank, color and card terms. The currency locks once the account has entries;
 * before that, its opening balance moves to the new currency with it.
 */
export async function updateAccount(
  deps: ManageAccountsDeps,
  id: string,
  edit: AccountEdit,
): Promise<void> {
  const current = await load(deps, id);
  await assertNameFree(deps.accounts, edit.name, id);
  await changeCurrency(deps, current, edit.currency);
  const next = toAccount(
    { ...edit, id, openingId: '', balance: money(0, edit.currency) },
    current.sortOrder,
  );
  await deps.accounts.saveAccount({ ...next, archived: current.archived });
}

/**
 * Flow 5 H, every Edit: the currency locks once the account has entries; before that, its opening
 * balance moves to the new currency with it.
 */
export async function changeCurrency(
  deps: Pick<ManageAccountsDeps, 'transactions'>,
  account: Account,
  currency: CurrencyCode,
): Promise<void> {
  if (currency === account.currency) return;
  const { openings, entries } = await usage(deps, account.id);
  if (entries.length > 0) {
    throw new DomainError('currency_locked', 'This account already has entries');
  }
  for (const opening of openings) {
    await deps.transactions.saveTransaction({
      ...opening,
      postings: opening.postings.map((p) => ({
        ...p,
        amount: money(p.amount.amountMinor, currency),
      })),
    });
  }
}

/**
 * Adjust balance (Flow 5 H): records real − Runa as Account +Δ · Balance Adjustment −Δ, labelled
 * Balance Adjustment, today. Not in Net balance. null when the balances already match.
 */
export async function adjustBalance(
  deps: ManageAccountsDeps,
  id: string,
  realBalance: Money,
): Promise<Transaction | null> {
  const detail = await deps.ledger.account(id).get();
  if (!detail) throw new DomainError('unknown_account', `No account ${id}`);
  const difference = subtract(realBalance, detail.balance);
  if (difference.amountMinor === 0) return null;
  const label = await deps.categories.getBuiltInCategory('balance_adjustment');
  const today = deps.calendar.today();
  return deps.transactions.saveTransaction({
    ...buildTransaction('adjustment', { accountId: id, difference }),
    id: deps.ids.next(),
    seq: null,
    occurredOn: today,
    occurredAt: deps.calendar.atCurrentTime(today),
    timeZone: deps.calendar.timeZone(),
    status: 'cleared',
    description: '',
    labelCategoryId: label?.id ?? null,
    source: 'manual',
    scheduleId: null,
    installments: null,
  });
}

/** Archive (Flow 5 H): only at a zero balance, so Net worth stays right. History stays. */
export async function archiveAccount(deps: ManageAccountsDeps, id: string): Promise<void> {
  const detail = await deps.ledger.account(id).get();
  if (!detail) throw new DomainError('unknown_account', `No account ${id}`);
  if (detail.balance.amountMinor !== 0) {
    throw new DomainError('balance_not_zero', 'Move or adjust the remaining balance first');
  }
  await deps.accounts.saveAccount({ ...detail.account, archived: true });
}

export async function unarchiveAccount(deps: ManageAccountsDeps, id: string): Promise<void> {
  const account = await load(deps, id);
  await deps.accounts.saveAccount({ ...account, archived: false });
}

/** Delete (Flow 5 H): only an account with no entries; its opening balance goes with it. */
export async function deleteAccount(deps: ManageAccountsDeps, id: string): Promise<void> {
  await load(deps, id);
  const { openings, entries } = await usage(deps, id);
  if (entries.length > 0) throw new DomainError('has_entries', 'Archive it instead');
  for (const opening of openings) await deps.transactions.deleteTransaction(opening.id);
  await deps.accounts.deleteAccount(id);
}

/**
 * Reorder (Flow 5 A): moves an open account within its Accounts-tab group; other groups keep
 * their order. The same order is used by the account pickers.
 */
export async function moveAccount(
  deps: Pick<ManageAccountsDeps, 'accounts'>,
  id: string,
  toIndex: number,
): Promise<void> {
  const current = await load(deps, id);
  const group = ACCOUNT_GROUPS.find((g) => (g.types as readonly string[]).includes(current.type))!;
  const siblings = (await deps.accounts.listAccounts()).filter((a) =>
    (group.types as readonly string[]).includes(a.type),
  );
  const from = siblings.findIndex((a) => a.id === id);
  const to = Math.max(0, Math.min(siblings.length - 1, toIndex));
  if (from < 0 || from === to) return;
  let slots = siblings.map((a) => a.sortOrder);
  // Equal sort orders can't express an order: spread them from the lowest.
  if (new Set(slots).size < slots.length) slots = slots.map((_, i) => Math.min(...slots) + i);
  const reordered = [...siblings];
  reordered.splice(to, 0, ...reordered.splice(from, 1));
  for (const [index, account] of reordered.entries()) {
    if (account.sortOrder !== slots[index]) {
      await deps.accounts.saveAccount({ ...account, sortOrder: slots[index]! });
    }
  }
}

/**
 * Edit statement amount (Flow 5 D): the card's To pay for the statement that closed on `closedOn`,
 * replacing the calculation for that statement only. null goes back to the calculation.
 */
export async function setStatementAmount(
  deps: Pick<ManageAccountsDeps, 'accounts'>,
  id: string,
  closedOn: LocalDate,
  amount: Money | null,
): Promise<void> {
  const account = await load(deps, id);
  if (!account.cardTerms) throw new DomainError('unknown_account', `${id} is not a credit card`);
  await deps.accounts.saveAccount({
    ...account,
    cardTerms: {
      ...account.cardTerms,
      statementOverride: amount,
      statementOverrideFor: amount ? closedOn : null,
    },
  });
}
