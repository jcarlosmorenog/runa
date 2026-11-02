import { router } from 'expo-router';
import { useEffect } from 'react';
import { ActionSheetIOS } from 'react-native';

import type { LedgerChange } from '@/application/ledger';
import { useServices } from '@/di';
import { BASE_CURRENCY, INSTALLMENT_CHOICES, billedInstallments } from '@/domain/finance';
import { transferShape } from '@/domain/ledger';
import { add as addMoney, convert, deriveRate, displayRate, orientRate } from '@/domain/money';
import { formatAmount, formatDayMonth, parseAmountInput, spokenAmount } from '@/shared/format';
import { useT } from '@/shared/i18n';
import { useObservable } from '@/shared/use-observable';
import { useToast } from '@/ui';

import { editSnapshot, useEditStore } from '../state/edit-store';

/** The Edit sheet (Flow 2 D, Flow 3 E) for one transaction. */
export function useEditForm(id: string) {
  const services = useServices();
  const { t, language } = useT();
  const toast = useToast();
  const draft = useEditStore();

  const stored = useObservable(services.ledger.transaction(id));
  const day = stored?.transaction.occurredOn ?? services.calendar.today();
  const entry = useObservable(services.ledger.dayEntries(day))?.find((e) => e.id === id);
  const balances = useObservable(services.ledger.accountBalances()) ?? [];

  useEffect(() => {
    if (!stored || !entry || useEditStore.getState().entryId === id) return;
    useEditStore
      .getState()
      .load(
        entry,
        stored.transaction.occurredOn,
        services.calendar.timeOf(stored.transaction.occurredAt),
      );
  }, [entry, stored, id, services.calendar]);

  const loaded = draft.entryId === id && !!stored && !!entry;
  const account = balances.find((b) => b.account.id === draft.accountId)?.account;
  const to = balances.find((b) => b.account.id === draft.toAccountId)?.account;
  const isMove = draft.kind === 'transfer';
  const shape = isMove && account && to ? transferShape(account, to) : null;
  const isExchange = shape === 'exchange';

  const amount = account ? parseAmountInput(draft.amountText, account.currency) : null;
  const received = isExchange && to ? parseAmountInput(draft.receivedText, to.currency) : null;
  const fee =
    isMove && draft.feeOpen && account ? parseAmountInput(draft.feeText, account.currency) : null;

  const amountMissing =
    !amount || amount.amountMinor <= 0 || (isExchange && (!received || received.amountMinor <= 0));
  const feeMissing = isMove && draft.feeOpen && (!fee || fee.amountMinor <= 0);
  const categoryMissing = !isMove && !draft.category;
  const toMissing = isMove && !to;
  const valid = !!account && !amountMissing && !feeMissing && !categoryMissing && !toMissing;
  const dirty = loaded && editSnapshot(draft) !== draft.initial;

  function change(): LedgerChange | null {
    if (!valid || !account || !amount) return null;
    if (!isMove) {
      return {
        kind: draft.kind === 'income' ? 'income' : 'expense',
        accountId: account.id,
        categoryId: draft.category!.id,
        amount,
      };
    }
    return {
      kind: 'transfer',
      fromAccountId: account.id,
      toAccountId: to!.id,
      amount,
      received: received ?? undefined,
      fee: fee ?? undefined,
      labelCategoryId: draft.label?.id,
    };
  }

  const title = entry?.description || entry?.category?.name || t('ledger.transfer');

  // MSI (Flow 2 D): a card expense; months change only before the first installment is billed.
  const terms = !isMove && draft.kind === 'expense' ? account?.cardTerms : null;
  const savedPlan =
    entry?.installments && entry.account.id === account?.id ? entry.installments : null;
  const billed =
    savedPlan && terms
      ? billedInstallments(savedPlan, services.calendar.today(), terms.statementDay)
      : 0;
  const installments = terms ? { months: draft.installments, billed, locked: billed > 0 } : null;

  function chooseInstallments() {
    if (!installments || installments.locked) return;
    const options = [
      t('edit.paidAtOnce'),
      ...INSTALLMENT_CHOICES.map((count) => t('quickAdd.installmentsChip', { count })),
      t('edit.cancel'),
    ];
    ActionSheetIOS.showActionSheetWithOptions(
      { title: t('edit.installments'), options, cancelButtonIndex: options.length - 1 },
      (index) => {
        if (index === 0) draft.setInstallments(null);
        else if (index <= INSTALLMENT_CHOICES.length)
          draft.setInstallments(INSTALLMENT_CHOICES[index - 1]!);
      },
    );
  }

  async function save() {
    draft.trySave();
    const next = change();
    if (!next || !draft.day) return;
    try {
      await services.updateTransaction({
        id,
        change: next,
        description: draft.description,
        day: draft.day,
        time: draft.time,
        status: draft.status === 'pending' ? 'pending' : 'cleared',
        installments: installments ? installments.months : null,
      });
    } catch {
      toast.show({ message: t('quickAdd.saveFailed'), icon: 'circle-alert' });
      return;
    }
    router.back();
    toast.show({ message: t('edit.saved') });
  }

  function cancel() {
    if (!dirty) return router.back();
    ActionSheetIOS.showActionSheetWithOptions(
      {
        title: t('edit.discardTitle'),
        message: t('edit.discardMessage', { title }),
        options: [t('edit.discard'), t('edit.keepEditing')],
        destructiveButtonIndex: 0,
        cancelButtonIndex: 1,
      },
      (index) => index === 0 && router.back(),
    );
  }

  function remove() {
    if (!entry) return;
    ActionSheetIOS.showActionSheetWithOptions(
      {
        title: t('edit.deleteTitle'),
        message: t('edit.deleteMessage', {
          title,
          amount: `${formatAmount(entry.amount, entry.toAccount ? 'negativeOnly' : 'exceptZero')} ${entry.amount.currency}`,
        }),
        options: [t('edit.delete'), t('edit.cancel')],
        destructiveButtonIndex: 0,
        cancelButtonIndex: 1,
      },
      (index) => {
        if (index !== 0) return;
        void services.deleteEntry(id).then(() => {
          router.back();
          toast.show({
            message: t('ledger.deleted'),
            icon: 'trash',
            action: { label: t('quickAdd.undo'), onPress: () => void services.restoreEntry(id) },
          });
        });
      },
    );
  }

  function chooseStatus() {
    const options = [t('edit.pending'), t('edit.cleared'), t('edit.cancel')];
    ActionSheetIOS.showActionSheetWithOptions({ options, cancelButtonIndex: 2 }, (index) => {
      if (index === 0) draft.setStatus('pending');
      if (index === 1) draft.setStatus('cleared');
    });
  }

  // The non-base side: USD entries show "≈ MXN … at 18.50 (Banxico, 14 Oct)" (Flow 2 D); exchanges
  // show their rate as 1 foreign = x MXN next to Banxico's (Flow 3 E).
  const foreign =
    isExchange && account && to
      ? account.currency === BASE_CURRENCY
        ? to.currency
        : account.currency
      : (account?.currency ?? BASE_CURRENCY);
  const reference = useObservable(services.ledger.referenceRate(foreign, BASE_CURRENCY));
  const inBase =
    !isMove && account && account.currency !== BASE_CURRENCY && reference && amount
      ? {
          amount: convert(amount, orientRate(reference, account.currency)),
          rate: displayRate(orientRate(reference, account.currency)),
          date: formatDayMonth(reference.date, language),
        }
      : null;

  return {
    loaded,
    stored,
    entry,
    draft,
    account,
    to,
    shape,
    dirty,
    errors: {
      amount: draft.triedSave && amountMissing,
      fee: draft.triedSave && feeMissing,
      category: draft.triedSave && categoryMissing,
      to: draft.triedSave && toMissing,
    },
    amount,
    received,
    rate:
      isExchange && amount && received && amount.amountMinor > 0 && received.amountMinor > 0
        ? {
            value: displayRate(orientRate(deriveRate(amount, received), foreign)),
            banxico: reference ? displayRate(orientRate(reference, foreign)) : null,
          }
        : null,
    leaves:
      isMove && account && amount && fee && fee.amountMinor > 0
        ? `${formatAmount(addMoney(amount, fee), 'negativeOnly')} ${account.currency}`
        : null,
    inBase: inBase && {
      text: `≈ ${BASE_CURRENCY} ${formatAmount(inBase.amount, 'negativeOnly')}`,
      detail: t('edit.atRate', { rate: inBase.rate, date: inBase.date }),
      spoken: spokenAmount(inBase.amount, language),
    },
    installments,
    chooseInstallments,
    save,
    cancel,
    remove,
    chooseStatus,
  };
}
