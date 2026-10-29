import { NotificationFeedbackType, notificationAsync } from 'expo-haptics';
import { Keyboard } from 'react-native';

import { useServices } from '@/di';
import type { AccountBalance } from '@/domain/ports';
import { formatDayMonth, parseAmountInput } from '@/shared/format';
import { useT } from '@/shared/i18n';
import { useObservable } from '@/shared/use-observable';
import { useToast } from '@/ui';

import { useLedgerStore } from '../state/ledger-store';
import { useLedgerDay } from './use-ledger-day';

/** Account types quick add offers (Flow 2 B: Cash & Bank, Credit cards). */
const QUICK_ADD_TYPES = new Set(['cash', 'bank', 'credit_card']);

/** The quick add form: draft from the store, defaults from live queries, and Add. */
export function useQuickAdd() {
  const services = useServices();
  const { t, language } = useT();
  const toast = useToast();
  const { day, isFuture } = useLedgerDay();
  const draft = useLedgerStore();

  const balances = useObservable(services.ledger.accountBalances());
  const lastUsedId = useObservable(services.ledger.lastUsedAccountId());
  const accounts = (balances ?? []).filter((b) => QUICK_ADD_TYPES.has(b.account.type));

  // Last used account, else the first one (never an empty placeholder, Flow 2 B).
  const account: AccountBalance['account'] | undefined = (
    accounts.find((b) => b.account.id === (draft.accountId ?? lastUsedId)) ?? accounts[0]
  )?.account;

  const amount = account ? parseAmountInput(draft.amountText, account.currency) : null;
  const canAdd = !!account && !!draft.category && !!amount && amount.amountMinor > 0;

  const verb = isFuture ? 'schedule' : 'add';
  const buttonLabel = t(
    isFuture
      ? draft.kind === 'expense'
        ? 'quickAdd.scheduleExpense'
        : 'quickAdd.scheduleIncome'
      : draft.kind === 'expense'
        ? 'quickAdd.addExpense'
        : 'quickAdd.addIncome',
  );

  async function add() {
    if (!canAdd || !account || !draft.category || !amount) return;
    try {
      const saved = await services.recordEntry({
        kind: draft.kind,
        accountId: account.id,
        categoryId: draft.category.id,
        amount,
        description: draft.description,
        day,
      });
      draft.resetAfterAdd(account.id);
      Keyboard.dismiss();
      void notificationAsync(NotificationFeedbackType.Success);
      toast.show({
        message: t(
          verb === 'schedule'
            ? draft.kind === 'expense'
              ? 'quickAdd.expenseScheduled'
              : 'quickAdd.incomeScheduled'
            : draft.kind === 'expense'
              ? 'quickAdd.expenseAdded'
              : 'quickAdd.incomeAdded',
        ),
        action: { label: t('quickAdd.undo'), onPress: () => void services.deleteEntry(saved.id) },
      });
    } catch {
      void notificationAsync(NotificationFeedbackType.Error);
      toast.show({ message: t('quickAdd.saveFailed'), icon: 'circle-alert' });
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
