import { toDayEntry } from '@/domain/ledger';
import { money } from '@/domain/money';
import type {
  AccountReader,
  CategoryReader,
  Clock,
  LedgerQueries,
  LocalCalendar,
  Notifier,
  ScheduleReader,
  SettingsReader,
  SettingsWriter,
  TransactionReader,
} from '@/domain/ports';
import {
  type CardDue,
  DEFAULT_REMINDERS,
  type DueItem,
  type Reminder,
  type ReminderSettings,
  planReminders,
} from '@/domain/reminders';

export type RemindersDeps = {
  transactions: TransactionReader;
  accounts: AccountReader;
  categories: CategoryReader;
  schedules: ScheduleReader;
  ledger: Pick<LedgerQueries, 'cardStatus'>;
  settings: SettingsReader & SettingsWriter;
  calendar: LocalCalendar;
  clock: Clock;
  notifier: Notifier;
};

/** The words of each reminder, in the app's language (application stays language-free). */
export type ReminderCopy = (reminder: Reminder) => { title: string; body: string };

/**
 * Flow 9 F: what is due from today on: scheduled entries and loan payments (named by their
 * description, else category, else account) and each card's open statement.
 */
export async function upcomingReminders(deps: RemindersDeps): Promise<Reminder[]> {
  const today = deps.calendar.today();
  const settings = (await deps.settings.getSetting('reminders')) ?? DEFAULT_REMINDERS;
  const accounts = await deps.accounts.listAccounts({ includeArchived: true });
  const categories = await deps.categories.listCategories({ includeHidden: true });
  const schedules = await deps.schedules.listSchedules();
  const accountById = new Map(accounts.map((a) => [a.id, a]));
  const categoryById = new Map(categories.map((c) => [c.id, c]));
  const scheduleById = new Map(schedules.map((s) => [s.id, s]));
  const lookup = {
    account: (id: string) => accountById.get(id),
    category: (id: string) => categoryById.get(id),
    schedule: (id: string) => scheduleById.get(id),
  };
  const due: DueItem[] = (await deps.transactions.allTransactions())
    .filter((t) => t.status === 'scheduled' && t.occurredOn >= today)
    .map((t) => {
      const entry = toDayEntry(t, lookup);
      return {
        id: t.id,
        name: entry.description || entry.category?.name || entry.account.name,
        amount: money(Math.abs(entry.amount.amountMinor), entry.amount.currency),
        dueOn: t.occurredOn,
      };
    });
  const cards: CardDue[] = [];
  for (const account of accounts) {
    if (account.type !== 'credit_card' || account.archived) continue;
    const status = await deps.ledger.cardStatus(account.id, today).get();
    if (!status) continue;
    cards.push({
      accountId: account.id,
      name: account.name,
      toPay: status.toPay,
      dueOn: status.statement.dueOn,
    });
  }
  const now = deps.calendar.timeOf(deps.clock.now());
  return planReminders({
    settings,
    due,
    cards,
    today,
    nowMinutes: now.hours * 60 + now.minutes,
    hideAmounts: (await deps.settings.getSetting('hideAmounts')) ?? false,
  });
}

/**
 * Re-plans every reminder (after any change). Without iOS permission nothing is scheduled.
 * Returns how many are pending now.
 */
export async function scheduleReminders(deps: RemindersDeps, copy: ReminderCopy): Promise<number> {
  if ((await deps.notifier.permission()) !== 'granted') {
    await deps.notifier.replaceAll([]);
    return 0;
  }
  const reminders = await upcomingReminders(deps);
  await deps.notifier.replaceAll(
    reminders.map((reminder) => ({
      id: reminder.id,
      at: deps.calendar.instantAt(reminder.day, reminder.time),
      url: reminder.url,
      ...copy(reminder),
    })),
  );
  return reminders.length;
}

export async function saveReminderSettings(
  deps: Pick<RemindersDeps, 'settings'>,
  settings: ReminderSettings,
): Promise<void> {
  await deps.settings.saveSetting('reminders', settings);
}
