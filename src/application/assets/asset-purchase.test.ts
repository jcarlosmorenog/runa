import { localDate } from '@/domain/time';
import { FakeCalendar } from '@/testing/fakes/fake-calendar';
import { SequentialIds } from '@/testing/fakes/sequential-ids';
import { ACCOUNTS, MXN, SCENARIO_ACCOUNTS, SCENARIO_CATEGORIES, mxn } from '@/testing/fixtures';
import { createSqliteTestRepositories } from '@/testing/sqlite-test-database';

import { loanOwed, loanSchedule } from '../loans';
import {
  type AssetPurchaseDraft,
  recordAssetPurchase,
  undoAssetPurchase,
} from './record-asset-purchase';

const TODAY = localDate('2026-10-19');

/** S4: Mazda CX-5 400,000 = 100,000 from BBVA + a 300,000 loan at 12.5 % + VAT over 60 months. */
const s4: AssetPurchaseDraft = {
  assetId: 'acc-car',
  purchaseId: 'tx-purchase',
  name: 'Mazda CX-5',
  kind: 'vehicle',
  currency: MXN,
  price: mxn(400000),
  purchasedOn: TODAY,
  icon: 'car-front',
  color: 'orange',
  downPayment: { fromAccountId: ACCOUNTS.bbva, amount: mxn(100000) },
  loan: {
    id: 'acc-loan',
    scheduleId: 'sch-loan',
    name: 'Crédito Mazda CX-5',
    lender: 'BBVA',
    amount: mxn(300000),
    annualRate: '0.125',
    vatOnInterest: true,
    months: 60,
    firstPaymentOn: localDate('2026-11-19'),
    payFromAccountId: ACCOUNTS.bbva,
    color: 'pink',
  },
};

async function setup() {
  const repos = createSqliteTestRepositories();
  for (const a of SCENARIO_ACCOUNTS) await repos.accounts.saveAccount(a);
  for (const c of SCENARIO_CATEGORIES) await repos.categories.saveCategory(c);
  const deps = { ...repos, ids: new SequentialIds('id'), calendar: new FakeCalendar(TODAY) };
  return { repos, deps };
}

describe('Asset purchase (Flow 6, S4)', () => {
  test('S4: Car +400,000 · BBVA −100,000 · Loan −300,000; Net worth and Net balance unchanged', async () => {
    const { repos, deps } = await setup();
    const before = await repos.ledger.netWorth(TODAY).get();
    await recordAssetPurchase(deps, s4);

    const balances = new Map(
      (await repos.ledger.accountBalances().get()).map((b) => [b.account.id, b.balance]),
    );
    expect(balances.get('acc-car')).toEqual(mxn(400000));
    expect(balances.get(ACCOUNTS.bbva)).toEqual(mxn(-100000));
    expect(balances.get('acc-loan')).toEqual(mxn(-300000));
    expect((await repos.ledger.netWorth(TODAY).get()).total).toEqual(before.total);
    expect((await repos.ledger.monthToDate(TODAY).get()).net).toEqual(mxn(0));

    const car = await repos.accounts.getAccount('acc-car');
    expect(car?.assetTerms).toEqual({
      kind: 'vehicle',
      purchasePrice: mxn(400000),
      acquiredOn: TODAY,
      linkedLoanId: 'acc-loan',
    });
    const loan = (await repos.accounts.getAccount('acc-loan'))!;
    expect(loan.loanTerms).toMatchObject({ payment: mxn('7058.48'), totalPayments: 60 });
    expect(await loanOwed(deps, loan)).toEqual(mxn(300000));
  });

  test('the loan’s 60 payments are scheduled from 19 Nov with the golden split', async () => {
    const { repos, deps } = await setup();
    await recordAssetPurchase(deps, s4);
    const schedule = await loanSchedule(deps, 'acc-loan');
    const payments = await repos.transactions.seriesTransactions(schedule!.id);
    expect(payments).toHaveLength(60);
    expect(payments[0]).toMatchObject({ occurredOn: '2026-11-19', status: 'scheduled' });
    const legs = Object.fromEntries(payments[0]!.postings.map((p) => [p.role ?? 'from', p.amount]));
    expect(legs).toEqual({
      from: mxn('-7058.48'),
      principal: mxn('3433.48'),
      interest: mxn('3125.00'),
      tax: mxn('500.00'),
    });
  });

  test('Undo removes the asset, the loan, its payments and the purchase', async () => {
    const { repos, deps } = await setup();
    const receipt = await recordAssetPurchase(deps, s4);
    await undoAssetPurchase(deps, receipt);
    expect(await repos.accounts.getAccount('acc-car')).toBeNull();
    expect(await repos.accounts.getAccount('acc-loan')).toBeNull();
    expect(await repos.transactions.getTransaction('tx-purchase')).toBeNull();
    expect(await loanSchedule(deps, 'acc-loan')).toBeNull();
    expect(
      (await repos.ledger.accountBalances().get()).find((b) => b.account.id === ACCOUNTS.bbva)
        ?.balance,
    ).toEqual(mxn(0));
  });

  test('paid in full: no loan; a future date or a taken name is refused', async () => {
    const { repos, deps } = await setup();
    await recordAssetPurchase(deps, {
      ...s4,
      loan: null,
      downPayment: { fromAccountId: ACCOUNTS.bbva, amount: mxn(400000) },
    });
    expect((await repos.accounts.getAccount('acc-car'))?.assetTerms?.linkedLoanId).toBeNull();
    await expect(
      recordAssetPurchase(deps, {
        ...s4,
        assetId: 'acc-2',
        purchaseId: 'tx-2',
        name: 'Mazda CX-5',
      }),
    ).rejects.toMatchObject({ code: 'duplicate_name' });
    await expect(
      recordAssetPurchase(deps, {
        ...s4,
        assetId: 'acc-3',
        purchaseId: 'tx-3',
        name: 'Casa',
        purchasedOn: localDate('2026-10-20'),
      }),
    ).rejects.toMatchObject({ code: 'invalid_date' });
  });
});
