import { useServices } from '@/di';
import { formatDayMonth, parseAmountInput } from '@/shared/format';
import { useT } from '@/shared/i18n';

import { useLedgerStore } from '../state/ledger-store';
import { useEntryFeedback } from './use-entry-feedback';
import { useLedgerDay } from './use-ledger-day';
import { useQuickAddAccounts } from './use-quick-add-accounts';

/** The Expense / Income form: draft from the store, default account, and Add. */
export function useQuickAdd() {
  const services = useServices();
  const { t, language } = useT();
  const feedback = useEntryFeedback();
  const { day, isFuture } = useLedgerDay();
  const draft = useLedgerStore();
  const { account } = useQuickAddAccounts();
  const kind = draft.kind === 'income' ? 'income' : 'expense';

  const amount = account ? parseAmountInput(draft.amountText, account.currency) : null;
  const canAdd = !!account && !!draft.category && !!amount && amount.amountMinor > 0;

  const buttonLabel = t(
    isFuture
      ? kind === 'expense'
        ? 'quickAdd.scheduleExpense'
        : 'quickAdd.scheduleIncome'
      : kind === 'expense'
        ? 'quickAdd.addExpense'
        : 'quickAdd.addIncome',
  );
  const savedMessage = t(
    isFuture
      ? kind === 'expense'
        ? 'quickAdd.expenseScheduled'
        : 'quickAdd.incomeScheduled'
      : kind === 'expense'
        ? 'quickAdd.expenseAdded'
        : 'quickAdd.incomeAdded',
  );

  async function add() {
    if (!canAdd || !account || !draft.category || !amount) return;
    try {
      const saved = await services.recordEntry({
        kind,
        accountId: account.id,
        categoryId: draft.category.id,
        amount,
        description: draft.description,
        day,
      });
      draft.resetAfterAdd(account.id);
      feedback.saved(savedMessage, saved.id);
    } catch {
      feedback.failed();
    }
  }

  return {
    draft,
    account,
    canAdd,
    buttonLabel,
    scheduleNote: isFuture
      ? t('quickAdd.willBeScheduled', { date: formatDayMonth(day, language) })
      : null,
    add,
  };
}
