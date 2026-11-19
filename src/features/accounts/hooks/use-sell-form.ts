import { router } from 'expo-router';
import { useState } from 'react';
import { ActionSheetIOS } from 'react-native';

import { useServices } from '@/di';
import { isInvalidPositiveDecimal, parsePositiveDecimal, realizedGain } from '@/domain/finance';
import { type Money, money, roundToMinor } from '@/domain/money';
import { Dec } from '@/domain/money/decimal';
import type { InvestmentView } from '@/domain/ports';
import { formatAmount, formatDecimal, formatQuantity, parseAmountInput } from '@/shared/format';
import { useT } from '@/shared/i18n';
import { useToast } from '@/ui';

import { useOtherAccount } from './use-other-account';

/** A price as typed: "198.00" without grouping. */
const typedPrice = (price: string) => formatDecimal(price).replace(/,/g, '');

/**
 * Flow 5 F · Sell: holding, quantity (Max), price (the last one), fee; received in this account's
 * cash or another account in its currency. Shows the realized gain (not in Net balance).
 */
export function useSellForm(view: InvestmentView, initialSymbol?: string) {
  const services = useServices();
  const { t } = useT();
  const toast = useToast();
  const { account } = view;
  const first = view.holdings.find((h) => h.symbol === initialSymbol) ?? view.holdings[0];
  const [symbol, setSymbol] = useState(first?.symbol ?? '');
  const [quantityText, setQuantity] = useState('');
  const [priceText, setPrice] = useState(first ? typedPrice(first.price) : '');
  const [feeText, setFee] = useState('');
  const [target, setTarget] = useState<'cash' | 'account'>('cash');
  const receiver = useOtherAccount(account, { sameCurrency: true });
  const to = target === 'account' ? receiver.other : null;

  const holding = view.holdings.find((h) => h.symbol === symbol) ?? null;
  const quantity = parsePositiveDecimal(quantityText);
  const price = parsePositiveDecimal(priceText);
  const fee = parseAmountInput(feeText, account.currency);
  // Shown as you type, so a disabled Sell always says why.
  const errors = {
    quantity: isInvalidPositiveDecimal(quantityText),
    price: isInvalidPositiveDecimal(priceText),
  };
  const tooMany = !!holding && !!quantity && new Dec(quantity).greaterThan(holding.quantity);
  const proceeds: Money | null =
    quantity && price ? roundToMinor(new Dec(quantity).times(price), account.currency) : null;
  const gain =
    holding && quantity && proceeds && !tooMany ? realizedGain(holding, quantity, proceeds) : null;
  const net = (proceeds?.amountMinor ?? 0) - (fee?.amountMinor ?? 0);
  const cashAfter = money(view.cash.amountMinor + net, account.currency);
  const canSell = !!holding && !!proceeds && !tooMany && (target === 'cash' || !!to);

  function chooseHolding() {
    const options = [...view.holdings.map((h) => h.symbol), t('edit.cancel')];
    ActionSheetIOS.showActionSheetWithOptions(
      { title: t('invest.holding'), options, cancelButtonIndex: options.length - 1 },
      (index) => {
        const picked = view.holdings[index];
        if (!picked) return;
        setSymbol(picked.symbol);
        setPrice(typedPrice(picked.price));
        setQuantity('');
      },
    );
  }

  async function sell() {
    if (!canSell || !holding || !quantity || !price) return;
    const { transaction, realizedGain: realized } = await services.sellHolding({
      id: services.newId(),
      accountId: account.id,
      symbol: holding.symbol,
      quantity,
      price,
      fee: fee && fee.amountMinor > 0 ? fee : null,
      toAccountId: to?.id ?? null,
      occurredOn: services.calendar.today(),
    });
    router.back();
    toast.show({
      message: t('invest.sold', {
        symbol: holding.symbol,
        amount: formatAmount(realized, 'exceptZero'),
      }),
      icon: 'check',
      action: {
        label: t('quickAdd.undo'),
        onPress: () => void services.deleteEntry(transaction.id),
      },
    });
  }

  return {
    fields: { quantityText, priceText, feeText, target },
    set: { quantity: setQuantity, price: setPrice, fee: setFee },
    setTarget,
    holding,
    chooseHolding,
    useMax: () => holding && setQuantity(holding.quantity),
    maxLabel: holding ? formatQuantity(holding.quantity) : '',
    quantity,
    price,
    proceeds,
    gain,
    errors,
    tooMany,
    cashAfter,
    receiver,
    to,
    canSell,
    sell,
  };
}
