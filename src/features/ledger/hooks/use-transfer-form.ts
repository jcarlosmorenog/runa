import { useServices } from '@/di';
import type { Category } from '@/domain/categories';
import { DEFAULT_LABEL_SEED, transferShape } from '@/domain/ledger';
import {
  add as addMoney,
  convert,
  deriveRate,
  displayRate,
  orientRate,
  percentApart,
} from '@/domain/money';
import { BASE_CURRENCY } from '@/domain/finance';
import { formatAmount, formatDayMonth, parseAmountInput } from '@/shared/format';
import { useT } from '@/shared/i18n';
import { useObservable } from '@/shared/use-observable';

import { useLedgerStore } from '../state/ledger-store';
import { useEntryFeedback } from './use-entry-feedback';
import { useLedgerDay } from './use-ledger-day';
import { useQuickAddAccounts } from './use-quick-add-accounts';
import { useSeriesAdd } from './use-series-add';

/** Flow 3 C: warn when the typed rate is this far from Banxico (not blocking). */
const RATE_WARNING_PERCENT = 5;

/** The Transfer tab (Flow 3): transfer, card payment or exchange, chosen by the two accounts. */
export function useTransferForm() {
  const services = useServices();
  const { t, language } = useT();
  const feedback = useEntryFeedback();
  const { day, today, isFuture } = useLedgerDay();
  const draft = useLedgerStore();
  const { accounts, account: from } = useQuickAddAccounts();
  const labels = useMovementLabels();
  const series = useSeriesAdd();

  const lastTargetId = useObservable(services.ledger.lastTransferTargetId(from?.id ?? ''));
  const toId = draft.toAccountId ?? lastTargetId;
  const to = accounts.find((b) => b.account.id === toId && toId !== from?.id)?.account;
  const shape = from && to ? transferShape(from, to) : 'transfer';

  const amount = from ? parseAmountInput(draft.amountText, from.currency) : null;
  const fee = from && draft.feeOpen ? parseAmountInput(draft.feeText, from.currency) : null;

  // Exchange: the Banxico rate gives the estimate until "You receive" is typed (Flow 3 C).
  const reference = useObservable(
    services.ledger.referenceRate(from?.currency ?? BASE_CURRENCY, to?.currency ?? BASE_CURRENCY),
  );
  const exchange = shape === 'exchange' && from && to ? { from, to } : null;
  const estimate =
    exchange && reference && amount && amount.amountMinor > 0
      ? convert(amount, orientRate(reference, exchange.from.currency))
      : null;
  const typedReceived = exchange
    ? parseAmountInput(draft.receivedText, exchange.to.currency)
    : null;
  const received = typedReceived ?? estimate;
  const rate =
    exchange && amount && received && amount.amountMinor > 0 && received.amountMinor > 0
      ? deriveRate(amount, received)
      : null;
  // Always shown as 1 foreign = x base currency (Flow 3 C).
  const foreign = exchange
    ? exchange.from.currency === BASE_CURRENCY
      ? exchange.to.currency
      : exchange.from.currency
    : null;
  const shownRate = rate && foreign ? orientRate(rate, foreign) : null;
  const shownReference = reference && foreign ? orientRate(reference, foreign) : null;
  const apart = rate && reference ? percentApart(rate, reference) : 0;

  const autoLabel = labels.find((c) => c.seedKey === DEFAULT_LABEL_SEED[shape]) ?? null;
  const label = draft.label ?? autoLabel;

  const canAdd =
    !!from &&
    !!to &&
    !!amount &&
    amount.amountMinor > 0 &&
    (!draft.feeOpen || (!!fee && fee.amountMinor > 0)) &&
    (!exchange || (!!received && received.amountMinor > 0));

  const buttonLabel = t(
    shape === 'exchange'
      ? isFuture
        ? 'quickAdd.scheduleExchange'
        : 'quickAdd.recordExchange'
      : isFuture
        ? 'quickAdd.scheduleTransfer'
        : shape === 'card_payment'
          ? 'quickAdd.payCard'
          : 'quickAdd.addTransfer',
  );
  const savedMessage = t(
    isFuture
      ? shape === 'exchange'
        ? 'quickAdd.exchangeScheduled'
        : 'quickAdd.transferScheduled'
      : shape === 'exchange'
        ? 'quickAdd.exchangeRecorded'
        : shape === 'card_payment'
          ? 'quickAdd.cardPaymentAdded'
          : 'quickAdd.transferAdded',
  );

  async function add() {
    if (!canAdd || !from || !to || !amount) return;
    const move = {
      fromAccountId: from.id,
      toAccountId: to.id,
      amount,
      received: exchange ? (received ?? undefined) : undefined,
      fee: fee ?? undefined,
      labelCategoryId: draft.label?.id,
    };
    if (series.repeat) {
      const title = draft.description.trim() || label?.name || to.name;
      if (await series.add({ kind: 'transfer', ...move }, draft.description, title)) {
        draft.resetAfterAdd(from.id);
      }
      return;
    }
    try {
      const saved = await services.recordTransfer({ ...move, description: draft.description, day });
      draft.resetAfterAdd(from.id);
      feedback.saved(savedMessage, saved.id);
    } catch {
      feedback.failed();
    }
  }

  return {
    draft,
    from,
    to,
    shape,
    canAdd,
    buttonLabel,
    add,
    swap: () => from && to && draft.swap(from.id, to.id),
    label,
    labelIsAuto: !draft.label,
    feeSummary:
      from && amount && fee && fee.amountMinor > 0
        ? t('quickAdd.feeSummary', {
            account: from.name,
            total: formatAmount(addMoney(amount, fee), 'negativeOnly'),
            amount: formatAmount(amount, 'negativeOnly'),
            fee: formatAmount(fee, 'negativeOnly'),
          })
        : null,
    exchange: exchange && {
      estimate: estimate ? formatAmount(estimate, 'negativeOnly') : undefined,
      rate: shownRate && `1 ${shownRate.base} = ${displayRate(shownRate)} ${shownRate.quote}`,
      reference: shownReference
        ? reference!.date === today
          ? t('quickAdd.banxicoToday', { rate: displayRate(shownReference) })
          : t('quickAdd.banxicoOn', {
              date: formatDayMonth(reference!.date, language),
              rate: displayRate(shownReference),
            })
        : t('quickAdd.banxicoOffline'),
      warning:
        typedReceived && apart > RATE_WARNING_PERCENT
          ? t('quickAdd.rateWarning', { percent: apart })
          : null,
    },
    scheduleNote:
      series.note ??
      (isFuture ? t('quickAdd.willBeScheduled', { date: formatDayMonth(day, language) }) : null),
  };
}

/** Movement categories, for the automatic label and the label sheet. */
export function useMovementLabels(): Category[] {
  const { ledger } = useServices();
  // Built-in Balance Adjustment is a movement category too, but never a transfer label.
  return (useObservable(ledger.categories('movement')) ?? []).filter((c) => !c.builtIn);
}
