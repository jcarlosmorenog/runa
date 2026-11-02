import { useState } from 'react';

import type { InvestmentDraft } from '@/application/investments';
import { useServices } from '@/di';
import { BASE_CURRENCY, parsePositiveDecimal, parseSymbol } from '@/domain/finance';
import { type CurrencyCode, money, roundToMinor } from '@/domain/money';
import { Dec } from '@/domain/money/decimal';
import { parseAmountInput } from '@/shared/format';

export type HoldingRow = {
  readonly key: number;
  readonly symbol: string;
  readonly quantity: string;
  readonly averageCost: string;
  readonly price: string;
};

/** Flow 5 B · Investment: holdings (+ cash) or one total value, with each holding's value. */
export function useInvestmentForm() {
  const services = useServices();
  const [name, setName] = useState('');
  const [institution, setInstitution] = useState('');
  const [currency, setCurrency] = useState<CurrencyCode>(BASE_CURRENCY);
  const [trackBy, setTrackBy] = useState<'holdings' | 'total'>('holdings');
  const [rows, setRows] = useState<HoldingRow[]>([]);
  const [cashText, setCashText] = useState('');
  const [color, setColor] = useState('teal');
  const [tried, setTried] = useState(false);

  const holdings = rows.map((row) => {
    const symbol = parseSymbol(row.symbol);
    const quantity = parsePositiveDecimal(row.quantity);
    const averageCost = parsePositiveDecimal(row.averageCost);
    const price = parsePositiveDecimal(row.price);
    const complete = !!(symbol && quantity && averageCost && price);
    return {
      row,
      symbol,
      complete,
      value: complete ? roundToMinor(new Dec(quantity).times(price), currency) : null,
    };
  });
  const symbols = holdings.map((h) => h.symbol).filter(Boolean);
  const errors = {
    holdings: trackBy === 'holdings' && holdings.some((h) => !h.complete),
    duplicate: new Set(symbols).size !== symbols.length,
  };
  const cash = parseAmountInput(cashText, currency) ?? money(0, currency);
  const valid = !!name.trim() && !errors.holdings && !errors.duplicate;

  function draft(): InvestmentDraft | null {
    setTried(true);
    if (!valid) return null;
    return {
      id: services.newId(),
      openingId: services.newId(),
      name,
      institution: institution.trim() || null,
      currency,
      trackBy,
      holdings:
        trackBy === 'holdings'
          ? rows.map(({ symbol, quantity, averageCost, price }) => ({
              symbol,
              quantity,
              averageCost,
              price,
            }))
          : [],
      cash,
      color,
    };
  }

  return {
    values: { name, institution, currency, trackBy, cashText, color },
    set: {
      name: setName,
      institution: setInstitution,
      currency: setCurrency,
      trackBy: setTrackBy,
      cashText: setCashText,
      color: setColor,
    },
    holdings,
    addHolding: () =>
      setRows((list) => [
        ...list,
        { key: (list.at(-1)?.key ?? 0) + 1, symbol: '', quantity: '', averageCost: '', price: '' },
      ]),
    updateHolding: (key: number, change: Partial<Omit<HoldingRow, 'key'>>) =>
      setRows((list) => list.map((r) => (r.key === key ? { ...r, ...change } : r))),
    removeHolding: (key: number) => setRows((list) => list.filter((r) => r.key !== key)),
    errors: { holdings: tried && errors.holdings, duplicate: errors.duplicate },
    canAdd: !!name.trim(),
    draft,
  };
}
