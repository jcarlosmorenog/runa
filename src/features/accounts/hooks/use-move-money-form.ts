import { router } from 'expo-router';
import { useState } from 'react';

import { useServices } from '@/di';
import { BASE_CURRENCY } from '@/domain/finance';
import { convert, deriveRate, orientRate } from '@/domain/money';
import type { InvestmentView } from '@/domain/ports';
import { parseAmountInput } from '@/shared/format';
import { useT } from '@/shared/i18n';
import { banxicoLine, rateLine } from '@/shared/rate-copy';
import { useObservable } from '@/shared/use-observable';
import { useToast } from '@/ui';

import { useOtherAccount } from './use-other-account';

export type MoveMode = 'add' | 'withdraw';

/**
 * Flow 5 F · Add money / Withdraw: a transfer between the investment and another cash, bank or
 * investment account; another currency makes it an exchange (You send · You receive, Flow 3 C).
 * Never in Net balance.
 */
export function useMoveMoneyForm(view: InvestmentView, mode: MoveMode) {
  const services = useServices();
  const { t, language } = useT();
  const toast = useToast();
  const { account } = view;
  const today = services.calendar.today();
  const [amountText, setAmount] = useState('');
  const [receivedText, setReceived] = useState('');
  const other = useOtherAccount(account, { sameCurrency: false });
  const from = mode === 'add' ? other.other : account;
  const to = mode === 'add' ? account : other.other;

  const amount = from ? parseAmountInput(amountText, from.currency) : null;
  const exchange = !!from && !!to && from.currency !== to.currency;
  const reference = useObservable(
    services.ledger.referenceRate(
      from?.currency ?? account.currency,
      to?.currency ?? account.currency,
    ),
  );
  const estimate =
    exchange && reference && amount && amount.amountMinor > 0
      ? convert(amount, orientRate(reference, from.currency))
      : null;
  const typedReceived = exchange ? parseAmountInput(receivedText, to.currency) : null;
  const received = exchange ? (typedReceived ?? estimate) : null;
  // Shown as 1 foreign = x base currency (Flow 3 C).
  const foreign = exchange ? (from.currency === BASE_CURRENCY ? to.currency : from.currency) : null;
  const rate =
    exchange && amount && received && amount.amountMinor > 0 && received.amountMinor > 0 && foreign
      ? orientRate(deriveRate(amount, received), foreign)
      : null;
  const overdraw = mode === 'withdraw' && !!amount && amount.amountMinor > view.value.amountMinor;
  const canSave =
    !!from &&
    !!to &&
    !!amount &&
    amount.amountMinor > 0 &&
    (!exchange || (!!received && received.amountMinor > 0));

  async function save() {
    if (!canSave || !from || !to || !amount) return;
    const saved = await services.recordTransfer({
      fromAccountId: from.id,
      toAccountId: to.id,
      amount,
      received: received ?? undefined,
      description: '',
      day: today,
    });
    router.back();
    toast.show({
      message: t(mode === 'add' ? 'invest.moneyAdded' : 'invest.withdrawn'),
      icon: 'check',
      action: { label: t('quickAdd.undo'), onPress: () => void services.deleteEntry(saved.id) },
    });
  }

  return {
    amountText,
    receivedText,
    setAmount,
    setReceived,
    other,
    from,
    to,
    amount,
    exchange,
    estimate,
    rate: rate && rateLine(rate),
    reference: banxicoLine(t, language, reference, foreign, today),
    overdraw,
    canSave,
    save,
  };
}
