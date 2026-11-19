import { router } from 'expo-router';
import { useState } from 'react';

import { useServices } from '@/di';
import {
  BASE_CURRENCY,
  isInvalidPositiveDecimal,
  parsePositiveDecimal,
  parseSymbol,
} from '@/domain/finance';
import {
  type Money,
  add,
  convert,
  deriveRate,
  money,
  orientRate,
  roundToMinor,
} from '@/domain/money';
import { Dec } from '@/domain/money/decimal';
import type { InvestmentView } from '@/domain/ports';
import { parseAmountInput } from '@/shared/format';
import { useT } from '@/shared/i18n';
import { banxicoLine, rateLine } from '@/shared/rate-copy';
import { useObservable } from '@/shared/use-observable';
import { useToast } from '@/ui';

import { useOtherAccount } from './use-other-account';

/**
 * Flow 5 F · Buy (S5): symbol, quantity, price, fee; paid from this account's cash or another
 * account. A payer in another currency adds You send, estimated at Banxico's rate until typed
 * (Flow 3 C); the rate is calculated from both amounts.
 */
export function useBuyForm(view: InvestmentView) {
  const services = useServices();
  const { t, language } = useT();
  const toast = useToast();
  const { account } = view;
  const [symbolText, setSymbol] = useState('');
  const [quantityText, setQuantity] = useState('');
  const [priceText, setPrice] = useState('');
  const [feeText, setFee] = useState('');
  const [sentText, setSent] = useState('');
  const [source, setSource] = useState<'cash' | 'account'>('cash');
  const payer = useOtherAccount(account, { sameCurrency: false });
  const from = source === 'account' ? payer.other : null;

  const symbol = parseSymbol(symbolText);
  const quantity = parsePositiveDecimal(quantityText);
  const price = parsePositiveDecimal(priceText);
  const fee = parseAmountInput(feeText, account.currency);
  // Shown as you type, so a disabled Buy always says why.
  const errors = {
    symbol: symbolText.trim() !== '' && !symbol,
    quantity: isInvalidPositiveDecimal(quantityText),
    price: isInvalidPositiveDecimal(priceText),
  };
  const cost: Money | null =
    quantity && price ? roundToMinor(new Dec(quantity).times(price), account.currency) : null;
  const total = cost && fee && fee.amountMinor > 0 ? add(cost, fee) : cost;
  const cashAfter = money(view.cash.amountMinor - (total?.amountMinor ?? 0), account.currency);

  // Paid in another currency: You send (Flow 3 C), the estimate until it's typed.
  const foreign = !!from && from.currency !== account.currency;
  const reference = useObservable(
    services.ledger.referenceRate(from?.currency ?? account.currency, account.currency),
  );
  const estimate =
    foreign && reference && total ? convert(total, orientRate(reference, account.currency)) : null;
  const typedSent = foreign ? parseAmountInput(sentText, from.currency) : null;
  const sent = foreign ? (typedSent ?? estimate) : null;
  const shownIn = account.currency === BASE_CURRENCY ? from?.currency : account.currency;
  const rate =
    foreign && sent && total && sent.amountMinor > 0 && shownIn
      ? orientRate(deriveRate(sent, total), shownIn)
      : null;

  const canBuy =
    !!symbol &&
    !!cost &&
    (source === 'cash' || !!from) &&
    (!foreign || (!!sent && sent.amountMinor > 0));

  async function buy() {
    if (!canBuy || !symbol || !quantity || !price) return;
    const bought = await services.buyHolding({
      id: services.newId(),
      accountId: account.id,
      symbol,
      quantity,
      price,
      fee: fee && fee.amountMinor > 0 ? fee : null,
      fromAccountId: from?.id ?? null,
      sent,
      occurredOn: services.calendar.today(),
    });
    router.back();
    toast.show({
      message: t('invest.bought', { symbol }),
      icon: 'check',
      action: { label: t('quickAdd.undo'), onPress: () => void services.deleteEntry(bought.id) },
    });
  }

  return {
    fields: { symbolText, quantityText, priceText, feeText, sentText, source },
    set: { symbol: setSymbol, quantity: setQuantity, price: setPrice, fee: setFee, sent: setSent },
    setSource,
    errors,
    symbol,
    quantity,
    price,
    cost,
    cashAfter,
    payer,
    from,
    foreign,
    sent,
    estimate,
    rate: rate && rateLine(rate),
    reference: banxicoLine(t, language, reference, shownIn, services.calendar.today()),
    canBuy,
    buy,
  };
}
