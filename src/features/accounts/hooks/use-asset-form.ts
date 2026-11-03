import { useState } from 'react';

import type { AssetDraft, LendingDraft } from '@/application/assets';
import { rateFromPercent } from '@/application/loans';
import { useServices } from '@/di';
import type { Account } from '@/domain/accounts';
import { BASE_CURRENCY } from '@/domain/finance';
import type { CurrencyCode } from '@/domain/money';
import { type LocalDate, addDays } from '@/domain/time';
import { parseAmountInput } from '@/shared/format';
import { useObservable } from '@/shared/use-observable';

export type AssetFormKind = AssetDraft['kind'] | 'lending';

/** What Add saves: an asset, or money lent. */
export type AssetSubmission =
  | { readonly kind: 'asset'; readonly draft: AssetDraft }
  | { readonly kind: 'lending'; readonly draft: LendingDraft };

/**
 * Flow 5 B · Asset: kind, your estimate today, and optionally what it cost and when (for "Since
 * purchase"). Money lent instead asks who owes it, the yearly rate, when they plan to repay and
 * where the money left from (optional: empty for an old loan).
 */
export function useAssetForm() {
  const services = useServices();
  const today = services.calendar.today();
  const balances = useObservable(services.ledger.accountBalances()) ?? [];
  const [name, setName] = useState('');
  const [kind, setKind] = useState<AssetFormKind>('vehicle');
  const [currency, setCurrency] = useState<CurrencyCode>(BASE_CURRENCY);
  const [valueText, setValueText] = useState('');
  const [priceText, setPriceText] = useState('');
  const [acquiredOn, setAcquiredOn] = useState<LocalDate>(today);
  const [borrower, setBorrower] = useState('');
  const [rateText, setRateText] = useState('');
  const [expects, setExpects] = useState(false);
  const [repayOn, setRepayOn] = useState<LocalDate>(addDays(today, 182));
  const [fromId, setFromId] = useState<string | null | undefined>(undefined);
  const [color, setColor] = useState('orange');
  const [tried, setTried] = useState(false);

  const lending = kind === 'lending';
  const value = parseAmountInput(valueText, currency);
  const price = parseAmountInput(priceText, currency);
  const hasPrice = !lending && !!price && price.amountMinor > 0;
  const rate = rateText.trim() ? rateFromPercent(rateText) : null;
  // Lent from: cash or bank in its currency; the first one until chosen, null = an old loan.
  const sources: Account[] = balances
    .map((b) => b.account)
    .filter((a) => (a.type === 'cash' || a.type === 'bank') && a.currency === currency);
  const from =
    fromId === null ? null : (sources.find((a) => a.id === fromId) ?? sources[0] ?? null);
  const errors = {
    value: tried && (!value || value.amountMinor <= 0),
    borrower: tried && lending && !borrower.trim(),
    rate: lending && !!rateText.trim() && rate === null,
  };
  const valid =
    !!name.trim() &&
    !!value &&
    value.amountMinor > 0 &&
    (!lending || (!!borrower.trim() && !errors.rate));

  function draft(): AssetSubmission | null {
    setTried(true);
    if (!valid || !value) return null;
    if (lending) {
      return {
        kind: 'lending',
        draft: {
          id: services.newId(),
          entryId: services.newId(),
          name,
          currency,
          amount: value,
          borrower,
          annualRate: rate && rate !== '0' ? rate : null,
          expectedRepaymentOn: expects ? repayOn : null,
          lentFromAccountId: from?.id ?? null,
          color,
        },
      };
    }
    return {
      kind: 'asset',
      draft: {
        id: services.newId(),
        openingId: services.newId(),
        name,
        kind,
        currency,
        value,
        purchasePrice: hasPrice ? price : null,
        acquiredOn: hasPrice ? acquiredOn : null,
        color,
      },
    };
  }

  return {
    values: {
      name,
      kind,
      currency,
      valueText,
      priceText,
      acquiredOn,
      borrower,
      rateText,
      expects,
      repayOn,
      color,
    },
    set: {
      name: setName,
      kind: setKind,
      currency: (code: CurrencyCode) => {
        setCurrency(code);
        setFromId(undefined);
      },
      valueText: setValueText,
      priceText: setPriceText,
      // A purchase is today or earlier; a planned repayment after today.
      acquiredOn: (day: LocalDate) => setAcquiredOn(day > today ? today : day),
      borrower: setBorrower,
      rateText: setRateText,
      expects: setExpects,
      repayOn: (day: LocalDate) => setRepayOn(day < today ? today : day),
      from: setFromId,
      color: setColor,
    },
    lending,
    hasPrice,
    sources,
    from,
    errors,
    canAdd: valid,
    draft,
  };
}
