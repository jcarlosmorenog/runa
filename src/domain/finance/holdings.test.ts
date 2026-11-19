import { usd } from '@/testing/fixtures';

import type { InvestmentDetail } from '../ledger';
import { currency } from '../money';
import { localDate } from '../time';
import {
  holdingValue,
  holdingsOf,
  investmentSummary,
  isInvalidPositiveDecimal,
  parsePositiveDecimal,
  parseSymbol,
  realizedGain,
  revaluationOf,
  tradeRevaluation,
} from './holdings';

const USD = currency('USD');
let at = 0;
const tx = (day: string, investment: InvestmentDetail, status: 'cleared' | 'void' = 'cleared') => ({
  occurredOn: localDate(day),
  occurredAt: ++at,
  status,
  investment,
});
const buy = (symbol: string, quantity: string, price: string, costMinor: number) => ({
  trades: [{ symbol, quantity, price, costMinor }],
  prices: [],
});

describe('holdings (Flow 5 F, S5)', () => {
  test('S5: 10 NVDA at 180 → cost 1,800, value 1,800; revalued at 198 → value 1,980, +180', () => {
    const bought = holdingsOf([tx('2026-10-01', buy('NVDA', '10', '180', 180000))]);
    expect(bought).toEqual([
      { symbol: 'NVDA', quantity: '10', costMinor: 180000, price: '180', pricedOn: '2026-10-01' },
    ]);
    const revalued = holdingsOf([
      tx('2026-10-01', buy('NVDA', '10', '180', 180000)),
      tx('2026-10-03', { trades: [], prices: [{ symbol: 'NVDA', price: '198' }] }),
    ]);
    expect(holdingValue(revalued[0]!, USD)).toEqual(usd(1980));
    expect(investmentSummary(usd(5500), revalued)).toEqual({
      value: usd(5500),
      invested: usd(1980),
      cash: usd(3520),
      costMinor: 180000,
      gain: usd(180),
    });
  });

  test('a second buy averages the cost; a sale takes cost out at the average; zero drops out', () => {
    const txs = [
      tx('2026-10-01', buy('VOO', '10', '400', 400000)),
      tx('2026-10-02', buy('VOO', '10', '500', 500000)),
    ];
    expect(holdingsOf(txs)[0]).toMatchObject({ quantity: '20', costMinor: 900000, price: '500' });
    const sold = [...txs, tx('2026-10-05', buy('VOO', '-5', '520', 0))];
    expect(holdingsOf(sold)[0]).toMatchObject({ quantity: '15', costMinor: 675000, price: '520' });
    const all = [...txs, tx('2026-10-05', buy('VOO', '-20', '520', 0))];
    expect(holdingsOf(all)).toEqual([]);
  });

  test('void entries are ignored; dates order the fold, not the input order', () => {
    const txs = [
      tx('2026-10-05', { trades: [], prices: [{ symbol: 'NVDA', price: '200' }] }),
      tx('2026-10-01', buy('NVDA', '1', '180', 18000)),
      tx('2026-10-06', buy('NVDA', '5', '100', 50000), 'void'),
    ];
    expect(holdingsOf(txs)[0]).toMatchObject({ quantity: '1', price: '200' });
  });

  test('revaluation difference and parsing', () => {
    const held = holdingsOf([tx('2026-10-01', buy('NVDA', '10', '198', 198000))]);
    expect(revaluationOf(held, [{ symbol: 'NVDA', price: '228' }], USD)).toEqual(usd(300));
    expect(parseSymbol(' nvda ')).toBe('NVDA');
    expect(parseSymbol('')).toBeNull();
    expect(parsePositiveDecimal('0,5')).toBe('0.5');
    expect(parsePositiveDecimal('.5436')).toBe('0.5436');
    expect(parsePositiveDecimal(',5')).toBe('0.5');
    expect(parsePositiveDecimal('.')).toBeNull();
    expect(parsePositiveDecimal('0')).toBeNull();
  });

  test('flags a typed quantity or price only once it can no longer become valid', () => {
    expect(isInvalidPositiveDecimal('')).toBe(false);
    expect(isInvalidPositiveDecimal('5.')).toBe(false);
    expect(isInvalidPositiveDecimal('.5436')).toBe(false);
    expect(isInvalidPositiveDecimal('0')).toBe(true);
    expect(isInvalidPositiveDecimal('1.2.3')).toBe(true);
    expect(isInvalidPositiveDecimal('abc')).toBe(true);
  });

  test('a trade moves the holding to its price, net of the cash it moves; sales realize gain', () => {
    const held = holdingsOf([
      tx('2026-10-01', buy('VOO', '10', '400', 400000)),
      tx('2026-10-02', buy('VOO', '10', '500', 500000)),
    ]);
    // Sell 5 at 520: 15 × 520 − 20 × 500 + 2,600 proceeds = +400; 2,600 − 5 × 450 = +350.
    const sale = { symbol: 'VOO', quantity: '-5', price: '520', amountMinor: -260000 };
    expect(tradeRevaluation(held, sale, USD)).toEqual(usd(400));
    expect(realizedGain(held[0]!, '5', usd(2600))).toEqual(usd(350));
    // A new symbol at its own price: nothing to reprice.
    const fresh = { symbol: 'NVDA', quantity: '10', price: '180', amountMinor: 180000 };
    expect(tradeRevaluation(held, fresh, USD)).toEqual(usd(0));
  });

  test('rounding: the value after a buy is rounded once, so the balance never drifts a cent', () => {
    const held = holdingsOf([tx('2026-10-01', buy('X', '1', '0.006', 1))]);
    // 1 × 0.006 → 0.01, buy 1 more at 0.006 → cost 0.01, but 2 × 0.006 → 0.01: −0.01.
    const trade = { symbol: 'X', quantity: '1', price: '0.006', amountMinor: 1 };
    expect(tradeRevaluation(held, trade, USD)).toEqual(usd('-0.01'));
  });
});
