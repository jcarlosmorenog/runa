import { type AccountDraft, assertCardTerms, openingBalanceOf, toAccount } from '@/domain/accounts';
import { DomainError } from '@/domain/errors';
import { buildTransaction } from '@/domain/ledger';
import type {
  AccountReader,
  AccountWriter,
  LocalCalendar,
  TransactionWriter,
} from '@/domain/ports';

const nameKey = (name: string) => name.trim().normalize('NFC').toLocaleLowerCase();

export type CreateAccountDeps = {
  accounts: AccountReader & AccountWriter;
  transactions: TransactionWriter;
  calendar: LocalCalendar;
};

/**
 * Saves the account and, unless it starts at zero, its opening balance dated today (S1:
 * Account +X · Opening Balance −X, never income). Ids come from the draft, so running it again
 * rewrites the same rows.
 */
export async function saveAccountDraft(
  deps: CreateAccountDeps,
  draft: AccountDraft,
  sortOrder: number,
): Promise<void> {
  if (draft.cardTerms) assertCardTerms(draft.cardTerms);
  await deps.accounts.saveAccount(toAccount(draft, sortOrder));
  const balance = openingBalanceOf(draft);
  if (balance.amountMinor === 0) return;
  const today = deps.calendar.today();
  await deps.transactions.saveTransaction({
    ...buildTransaction('opening_balance', { accountId: draft.id, balance }),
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
  });
}

/** Flow 5 B: a new Cash & Bank or Credit card account, last in its list. Names are unique among open accounts. */
export async function createAccount(deps: CreateAccountDeps, draft: AccountDraft): Promise<void> {
  const all = await deps.accounts.listAccounts({ includeArchived: true });
  const key = nameKey(draft.name);
  if (all.some((a) => !a.archived && nameKey(a.name) === key)) {
    throw new DomainError('duplicate_name', `An open account is already called "${draft.name}"`);
  }
  const sortOrder = all.reduce((max, a) => Math.max(max, a.sortOrder + 1), 0);
  await saveAccountDraft(deps, draft, sortOrder);
}
