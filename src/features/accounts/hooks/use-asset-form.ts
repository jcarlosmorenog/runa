import { useState } from 'react';

import type { AssetDraft } from '@/application/assets';
import { useServices } from '@/di';
import { BASE_CURRENCY } from '@/domain/finance';
import type { CurrencyCode } from '@/domain/money';
import type { LocalDate } from '@/domain/time';
import { parseAmountInput } from '@/shared/format';

export type AssetFormKind = AssetDraft['kind'];

/**
 * Flow 5 B · Asset: kind, your estimate today, and optionally what it cost and when (for "Since
 * purchase"). Money lent has its own form (Flow 5 G).
 */
export function useAssetForm() {
  const services = useServices();
  const today = services.calendar.today();
  const [name, setName] = useState('');
  const [kind, setKind] = useState<AssetFormKind>('vehicle');
  const [currency, setCurrency] = useState<CurrencyCode>(BASE_CURRENCY);
  const [valueText, setValueText] = useState('');
  const [priceText, setPriceText] = useState('');
  const [acquiredOn, setAcquiredOn] = useState<LocalDate>(today);
  const [color, setColor] = useState('orange');
  const [tried, setTried] = useState(false);

  const value = parseAmountInput(valueText, currency);
  const price = parseAmountInput(priceText, currency);
  const hasPrice = !!price && price.amountMinor > 0;
  const valid = !!name.trim() && !!value && value.amountMinor > 0;

  function draft(): AssetDraft | null {
    setTried(true);
    if (!valid || !value) return null;
    return {
      id: services.newId(),
      openingId: services.newId(),
      name,
      kind,
      currency,
      value,
      purchasePrice: hasPrice ? price : null,
      acquiredOn: hasPrice ? acquiredOn : null,
      color,
    };
  }

  return {
    values: { name, kind, currency, valueText, priceText, acquiredOn, color },
    set: {
      name: setName,
      kind: setKind,
      currency: setCurrency,
      valueText: setValueText,
      priceText: setPriceText,
      // A purchase is today or earlier.
      acquiredOn: (day: LocalDate) => setAcquiredOn(day > today ? today : day),
      color: setColor,
    },
    hasPrice,
    errors: { value: tried && (!value || value.amountMinor <= 0) },
    canAdd: valid,
    draft,
  };
}
