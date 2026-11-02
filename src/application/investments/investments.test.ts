import { localDate } from '@/domain/time';
import { FakeCalendar } from '@/testing/fakes/fake-calendar';
import {
  ACCOUNTS,
  SCENARIO_ACCOUNTS,
  SCENARIO_CATEGORIES,
  USD,
  mxn,
  usd,
} from '@/testing/fixtures';
import { createSqliteTestRepositories } from '@/testing/sqlite-test-database';

import { buyHolding, createInvestment, revalueInvestment } from './investments';

const TODAY = localDate('2026-10-14');

async function setup(trackBy: 'holdings' | 'total' = 'holdings') {
  const repos = createSqliteTestRepositories();
  for (const a of SCENARIO_ACCOUNTS) await repos.accounts.saveAccount(a);
  for (const c of SCENARIO_CATEGORIES) await repos.categories.saveCategory(c);
  const deps = { ...repos, calendar: new FakeCalendar(TODAY) };
  // Schwab (USD): 25 VOO bought at 447.20, now 512; 3,520 cash.
  await createInvestment(deps, {
    id: 'acc-schwab',
    openingId: 'open-schwab',
    name: 'Schwab',
    institution: 'Charles Schwab',
    currency: USD,
    trackBy,
    holdings:
      trackBy === 'holdings'
        ? [{ symbol: 'voo', quantity: '25', averageCost: '447.20', price: '512' }]
        : [],
    cash: trackBy === 'holdings' ? usd(3520) : usd(458000),
    color: 'teal',
  });
  return { repos, deps };
}

describe('Investments (Flow 5 B/F, S5)', () => {
  test('a new holdings account: value = cash + holdings at price; gain since cost', async () => {
    const { repos } = await setup();
    const view = await repos.ledger.investment('acc-schwab').get();
    expect(view).toMatchObject({
      trackBy: 'holdings',
      value: usd(16320),
      cash: usd(3520),
      gain: usd(1620),
    });
    expect(view?.holdings[0]).toMatchObject({ symbol: 'VOO', quantity: '25', value: usd(12800) });
    // Opening a position isn't income.
    expect((await repos.ledger.monthToDate(TODAY).get()).net).toEqual(mxn(0));
  });

  test('S5: buy 10 NVDA at 180 from Wise USD: Wise −1,800 · Schwab +1,800, no Net balance', async () => {
    const { repos, deps } = await setup();
    const t = await buyHolding(deps, {
      id: 'tx-buy',
      accountId: 'acc-schwab',
      symbol: 'nvda',
      quantity: '10',
      price: '180',
      fee: null,
      fromAccountId: ACCOUNTS.wiseUsd,
      occurredOn: TODAY,
    });
    expect(t.postings.map((p) => p.amount)).toEqual([usd(-1800), usd(1800)]);
    const view = await repos.ledger.investment('acc-schwab').get();
    expect(view).toMatchObject({ value: usd(18120), cash: usd(3520) });
    expect(view?.holdings.map((h) => h.symbol)).toEqual(['VOO', 'NVDA']);
    expect((await repos.ledger.monthToDate(TODAY).get()).net).toEqual(mxn(0));
  });

  test('buy from cash in the account with a fee: value drops by the fee only', async () => {
    const { repos, deps } = await setup();
    await buyHolding(deps, {
      id: 'tx-buy',
      accountId: 'acc-schwab',
      symbol: 'NVDA',
      quantity: '10',
      price: '180',
      fee: usd(1),
      fromAccountId: null,
      occurredOn: TODAY,
    });
    expect(await repos.ledger.investment('acc-schwab').get()).toMatchObject({
      value: usd(16319),
      cash: usd(1719),
    });
  });

  test('Revalue: NVDA 180 → 198 is +180, through Unrealized G/L; the history lists it', async () => {
    const { repos, deps } = await setup();
    await buyHolding(deps, {
      id: 'tx-buy',
      accountId: 'acc-schwab',
      symbol: 'NVDA',
      quantity: '10',
      price: '180',
      fee: null,
      fromAccountId: null,
      occurredOn: TODAY,
    });
    const t = await revalueInvestment(deps, {
      id: 'tx-reval',
      accountId: 'acc-schwab',
      occurredOn: TODAY,
      prices: [{ symbol: 'NVDA', price: '198' }],
      total: null,
    });
    expect(t?.postings.map((p) => p.amount)).toEqual([usd(180), usd(-180)]);
    const view = await repos.ledger.investment('acc-schwab').get();
    expect(view).toMatchObject({ value: usd(16500), gain: usd(1800), lastRevaluedOn: TODAY });
    expect(view?.revaluations[0]).toMatchObject({ valueAfter: usd(16500), difference: usd(180) });
    expect((await repos.ledger.monthToDate(TODAY).get()).net).toEqual(mxn(0));
  });

  test('total value only: Revalue 458,000 → 464,200 is +6,200 since cost', async () => {
    const { repos, deps } = await setup('total');
    await revalueInvestment(deps, {
      id: 'tx-reval',
      accountId: 'acc-schwab',
      occurredOn: TODAY,
      prices: [],
      total: usd(464200),
    });
    expect(await repos.ledger.investment('acc-schwab').get()).toMatchObject({
      value: usd(464200),
      gain: usd(6200),
    });
    expect(
      await revalueInvestment(deps, {
        id: 'x',
        accountId: 'acc-schwab',
        occurredOn: TODAY,
        prices: [],
        total: usd(464200),
      }),
    ).toBeNull();
  });
});
