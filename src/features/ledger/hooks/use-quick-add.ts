import { useServices } from '@/di';
import type { EntryFields } from '@/domain/ledger';
import { formatDayMonth, parseAmountInput } from '@/shared/format';
import { useT } from '@/shared/i18n';

import { useLedgerStore } from '../state/ledger-store';
import { useEntryFeedback } from './use-entry-feedback';
import { useLedgerDay } from './use-ledger-day';
import { useQuickAddAccounts } from './use-quick-add-accounts';
import { useSeriesAdd } from './use-series-add';
import {
  MAX_INSTALLMENTS,
  MIN_INSTALLMENTS,
  firstStatementFor,
  installmentAmounts,
} from '@/domain/finance';

/** The Expense / Income form: draft from the store, default account, and Add. */
export function useQuickAdd() {
  const services = useServices();
  const { t, language } = useT();
  const feedback = useEntryFeedback();
  const { day, isFuture } = useLedgerDay();
  const draft = useLedgerStore();
  const { account } = useQuickAddAccounts();
  const series = useSeriesAdd();
  const kind = draft.kind === 'income' ? 'income' : 'expense';

  const amount = account ? parseAmountInput(draft.amountText, account.currency) : null;
  // MSI (S3): only a card expense, on a card with a cut day; never on a repeating one.
  const terms =
    kind === 'expense' && account?.type === 'credit_card' && !series.repeat
      ? account.cardTerms
      : null;
  const months = terms ? draft.installments : null;
  const monthsValid = months === null || (months >= MIN_INSTALLMENTS && months <= MAX_INSTALLMENTS);
  const msi = terms
    ? {
        months,
        firstStatement: firstStatementFor(day, terms.statementDay),
        amounts: months && monthsValid && amount ? installmentAmounts(amount, months) : null,
      }
    : null;
  const canAdd = !!account && !!draft.category && !!amount && amount.amountMinor > 0 && monthsValid;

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
    if (series.repeat) {
      const change: EntryFields = {
        kind,
        accountId: account.id,
        categoryId: draft.category.id,
        amount,
      };
      const title = draft.description.trim() || draft.category.name;
      if (await series.add(change, draft.description, title)) draft.resetAfterAdd(account.id);
      return;
    }
    try {
      const saved = await services.recordEntry({
        kind,
        accountId: account.id,
        categoryId: draft.category.id,
        amount,
        description: draft.description,
        day,
        installments: months ?? undefined,
        suggestion: draft.suggestion,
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
    msi,
    buttonLabel,
    scheduleNote:
      series.note ??
      (isFuture ? t('quickAdd.willBeScheduled', { date: formatDayMonth(day, language) }) : null),
    add,
  };
}
