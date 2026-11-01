import { assertCardTerms } from '@/domain/accounts';
import type { SeedLanguage } from '@/domain/categories';
import { buildTransaction } from '@/domain/ledger';
import type {
  AccountReader,
  AccountWriter,
  CategoryReader,
  CategoryWriter,
  IdGenerator,
  LocalCalendar,
  SettingsReader,
  SettingsWriter,
  TransactionWriter,
} from '@/domain/ports';
import { type SetupProgress, openingBalanceOf, toAccount } from '@/domain/setup';

import { seedDefaultCategories } from '../categories/seed-default-categories';

export type SetupDeps = {
  settings: SettingsReader & SettingsWriter;
  accounts: AccountReader & AccountWriter;
  categories: CategoryReader & CategoryWriter;
  transactions: TransactionWriter;
  ids: IdGenerator;
  calendar: LocalCalendar;
};

/** Keeps what setup collected so far, so a closed app reopens at the same step (Flow 1 §5). */
export function saveSetupProgress(
  { settings }: Pick<SetupDeps, 'settings'>,
  progress: SetupProgress,
): Promise<void> {
  return settings.saveSetting('setupProgress', progress);
}

/**
 * Finish (Flow 1 step "accounts"): creates the chosen categories, the base currency, and each
 * account with its opening balance dated today (S1: BBVA +X · Opening Balance −X, never income).
 * Ids come from the progress, so running it again after a crash rewrites the same rows.
 */
export async function finishSetup(
  deps: SetupDeps,
  progress: SetupProgress,
  language: SeedLanguage,
): Promise<void> {
  for (const account of progress.accounts) {
    if (account.cardTerms) assertCardTerms(account.cardTerms);
  }
  await seedDefaultCategories(deps, { language, skip: progress.skip });
  await deps.settings.saveSetting('baseCurrency', progress.baseCurrency);

  const today = deps.calendar.today();
  for (const [sortOrder, account] of progress.accounts.entries()) {
    await deps.accounts.saveAccount(toAccount(account, sortOrder));
    const balance = openingBalanceOf(account);
    if (balance.amountMinor === 0) continue;
    await deps.transactions.saveTransaction({
      ...buildTransaction('opening_balance', { accountId: account.id, balance }),
      id: account.openingId,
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
  await saveSetupProgress(deps, { ...progress, step: 'done' });
}

/** All set → Ledger: setup is over and never shows again on this device. */
export async function leaveSetup({ settings, calendar }: Pick<SetupDeps, 'settings' | 'calendar'>) {
  await settings.saveSetting('setupCompletedAt', calendar.atCurrentTime(calendar.today()));
  await settings.saveSetting('setupProgress', null);
}

/** A database that already has accounts (made before setup existed) counts as set up. */
export async function adoptExistingData(
  deps: Pick<SetupDeps, 'settings' | 'accounts' | 'calendar'>,
): Promise<void> {
  if ((await deps.settings.getSetting('setupCompletedAt')) !== null) return;
  if ((await deps.accounts.listAccounts({ includeArchived: true })).length === 0) return;
  await leaveSetup(deps);
}
