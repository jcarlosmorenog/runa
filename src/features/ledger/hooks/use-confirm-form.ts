import { router } from 'expo-router';
import { useState } from 'react';

import { useServices } from '@/di';
import { BASE_CURRENCY } from '@/domain/finance';
import { type Money, convert, negate, orientRate } from '@/domain/money';
import { confirmDate, seriesProgress } from '@/domain/schedules';
import { amountInputText, formatAmount, parseAmountInput } from '@/shared/format';
import { useT } from '@/shared/i18n';
import { useObservable } from '@/shared/use-observable';

import { confirmKind, useOccurrenceActions } from './use-occurrence-actions';
import { useSeries } from './use-series';

type SplitPart = 'principal' | 'interest' | 'vat';

const positive = (value: Money) => (value.amountMinor < 0 ? negate(value) : value);
const moneyText = (value: Money) => `${value.currency} ${formatAmount(value, 'negativeOnly')}`;

/**
 * The Confirm sheet (Flow 4 B) for one scheduled entry: what it confirms, the amount to type when
 * it changes each time (or a card payment's chosen amount, or an exchange's received amount), and
 * Keep repeating.
 */
export function useConfirmForm(id: string) {
  const services = useServices();
  const { t } = useT();
  const actions = useOccurrenceActions();
  const today = services.calendar.today();

  const stored = useObservable(services.ledger.transaction(id));
  const day = stored?.transaction.occurredOn ?? today;
  const entry = useObservable(services.ledger.dayEntries(day))?.find((e) => e.id === id);
  const series = useSeries(entry?.scheduleId);
  const [typed, setTyped] = useState<string>();
  const [keepRepeating, setKeepRepeating] = useState(true);
  const sentCurrency = entry?.sent?.currency ?? entry?.amount.currency ?? BASE_CURRENCY;
  const foreign = entry?.sent
    ? entry.sent.currency === BASE_CURRENCY
      ? entry.amount.currency
      : entry.sent.currency
    : BASE_CURRENCY;
  const reference = useObservable(services.ledger.referenceRate(foreign, BASE_CURRENCY));
  // Loan payments (S10): the split as on the bank statement, and where the loan stands.
  const loan = useObservable(
    services.ledger.loan(entry?.kind === 'loan_payment' ? (entry.toAccount?.id ?? '') : ''),
  );
  const [splitTyped, setSplitTyped] = useState<Partial<Record<SplitPart, string>>>({});

  if (!entry || entry.status !== 'scheduled') return { entry: undefined } as const;

  const kind = confirmKind(entry);
  const progress =
    series && entry.scheduleId ? seriesProgress(series.schedule, series.entries, entry.id) : null;
  // The amount to type: an exchange's You receive, a varying amount, or a card payment's amount.
  const input =
    kind === 'exchange'
      ? ('received' as const)
      : entry.amountVaries || kind === 'card_payment'
        ? ('amount' as const)
        : null;
  const scheduledAmount = positive(entry.sent ?? entry.amount);
  const lastConfirmed = series?.entries
    .filter((e) => e.status === 'cleared' || e.status === 'pending')
    .at(-1)?.amount;
  const estimate =
    kind === 'exchange' && entry.sent && reference
      ? convert(entry.sent, orientRate(reference, entry.sent.currency))
      : null;
  const text =
    typed ?? (input === 'amount' && !entry.amountVaries ? amountInputText(scheduledAmount) : '');
  const currency = input === 'received' ? entry.amount.currency : sentCurrency;
  const value = input ? parseAmountInput(text, currency) : null;
  const valid = !input || (!!value && value.amountMinor > 0);

  const split = entry.split
    ? (() => {
        const part = (key: SplitPart) =>
          parseAmountInput(splitTyped[key] ?? amountInputText(entry.split![key]), currency);
        return { principal: part('principal'), interest: part('interest'), vat: part('vat') };
      })()
    : null;
  const splitValid =
    !split ||
    (!!split.principal && split.principal.amountMinor > 0 && !!split.interest && !!split.vat);
  const loanLine =
    loan && entry.kind === 'loan_payment'
      ? loan.terms.totalPayments
        ? t('loans.paymentOf', {
            number: loan.paid + 1,
            total: loan.terms.totalPayments,
            left: Math.max(0, loan.left - 1),
          })
        : t('loans.paymentNumber', { number: loan.paid + 1, left: Math.max(0, loan.left - 1) })
      : null;

  async function confirm() {
    if (!entry || !valid || !splitValid) return;
    const done = await actions.confirm(entry, {
      ...(input === 'amount' && value && { amount: value }),
      ...(input === 'received' && value && { received: value }),
      ...(split?.principal &&
        split.interest &&
        split.vat && {
          split: { principal: split.principal, interest: split.interest, vat: split.vat },
        }),
      // The loan owns its plan: no Keep repeating there.
      endSeries: !loan && progress?.left !== 0 && !keepRepeating,
    });
    if (done) router.back();
  }

  async function skip() {
    if (entry && (await actions.skip(entry))) router.back();
  }

  return {
    entry,
    kind,
    progress,
    keepRepeating,
    setKeepRepeating,
    savedOn: confirmDate(entry.occurredOn, today),
    today,
    input,
    text,
    setText: setTyped,
    currency,
    placeholder:
      input === 'received' && estimate
        ? amountInputText(estimate)
        : entry.amountVaries
          ? amountInputText(positive(lastConfirmed ?? scheduledAmount))
          : undefined,
    lastTime: entry.amountVaries
      ? t('confirm.lastTime', { amount: moneyText(positive(lastConfirmed ?? scheduledAmount)) })
      : null,
    scheduledAmount,
    valid: valid && splitValid,
    isLoan: entry.kind === 'loan_payment',
    loanLine,
    splitText: (key: SplitPart) =>
      splitTyped[key] ?? (entry.split ? amountInputText(entry.split[key]) : ''),
    setSplitText: (key: SplitPart, text: string) =>
      setSplitTyped((typed) => ({ ...typed, [key]: text })),
    splitTotal:
      split?.principal && split.interest && split.vat
        ? {
            ...split.principal,
            amountMinor:
              split.principal.amountMinor + split.interest.amountMinor + split.vat.amountMinor,
          }
        : null,
    confirm,
    skip,
    // Replaces the sheet rather than stacking a second modal on it.
    edit: () =>
      router.replace({ pathname: '/entry/[id]', params: { id: entry.id, mode: 'confirm' } }),
  };
}
