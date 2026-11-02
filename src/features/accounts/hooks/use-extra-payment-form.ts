import { useState } from 'react';

import type { ExtraPaymentApply, ExtraPaymentReceipt } from '@/application/loans';
import { useServices } from '@/di';
import { type LoanOutlook, extraPaymentOptions, loanOutlook } from '@/domain/finance';
import type { LoanView } from '@/domain/ports';
import { occurrence } from '@/domain/schedules';
import type { LocalDate } from '@/domain/time';
import { parseAmountInput } from '@/shared/format';
import { useObservable } from '@/shared/use-observable';

/** Flow 5 E · Extra payment (S11): amount, from, date, and what it does to the plan. */
export function useExtraPaymentForm(view: LoanView) {
  const services = useServices();
  const today = services.calendar.today();
  const balances = useObservable(services.ledger.accountBalances()) ?? [];
  const { account, terms, owed } = view;

  const [text, setText] = useState('');
  const [chosenFrom, setFrom] = useState<string | null>(null);
  const [occurredOn, setOccurredOn] = useState<LocalDate>(today);
  const [apply, setApply] = useState<ExtraPaymentApply>('term');

  // Paid from cash or a bank in the loan's currency; the scheduled payments' account first.
  const sources = balances
    .map((b) => b.account)
    .filter((a) => (a.type === 'bank' || a.type === 'cash') && a.currency === account.currency);
  const from =
    sources.find((a) => a.id === chosenFrom) ??
    sources.find((a) => a.id === terms.payFromAccountId) ??
    sources[0] ??
    null;

  const amount = parseAmountInput(text, account.currency);
  const tooMuch = !!amount && amount.amountMinor > owed.amountMinor;
  const firstDueOn = view.next?.occurredOn ?? occurrence(today, { frequency: 'monthly' }, 1);
  let before: LoanOutlook | null = null;
  let options: { reduceTerm: LoanOutlook; reducePayment: LoanOutlook } | null = null;
  try {
    before = loanOutlook(owed, terms, firstDueOn);
    if (amount && amount.amountMinor > 0 && !tooMuch) {
      options = extraPaymentOptions(owed, terms, amount, firstDueOn);
    }
  } catch {
    options = null;
  }

  async function pay(): Promise<ExtraPaymentReceipt | null> {
    if (!amount || !options || !from) return null;
    return services.recordExtraPayment({
      id: services.newId(),
      loanAccountId: account.id,
      fromAccountId: from.id,
      amount,
      occurredOn,
      apply,
    });
  }

  return {
    text,
    setText,
    amount,
    tooMuch,
    sources,
    from,
    setFrom,
    today,
    occurredOn,
    // A future day isn't a payment yet.
    setOccurredOn: (day: LocalDate) => setOccurredOn(day > today ? today : day),
    apply,
    setApply,
    before,
    options,
    paysOff: !!options && options.reduceTerm.count === 0,
    canPay: !!options && !!from,
    pay,
  };
}
