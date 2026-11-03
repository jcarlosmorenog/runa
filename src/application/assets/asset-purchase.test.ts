import { fixedPayment } from '@/domain/finance';
import { localDate } from '@/domain/time';
import { FakeCalendar } from '@/testing/fakes/fake-calendar';
import { SequentialIds } from '@/testing/fakes/sequential-ids';
import { ACCOUNTS, MXN, SCENARIO_ACCOUNTS, SCENARIO_CATEGORIES, mxn } from '@/testing/fixtures';
import { createSqliteTestRepositories } from '@/testing/sqlite-test-database';

import { loanOwed, loanSchedule } from '../loans';
import { confirmOccurrence } from '../schedules/confirm-occurrence';
import {
  type AssetPurchaseDraft,
  deletePurchase,
  recordAssetPurchase,
  undoAssetPurchase,
  updatePurchase,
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
  fees: [],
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
    paidOutside: false,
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
      lending: null,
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

describe('Asset purchase, slice 2 (Flow 6 D, E, H)', () => {
  test('fees: 6,000 added to the loan (principal 306,000) and 1,500 from BBVA; only fees hit Net balance', async () => {
    const { repos, deps } = await setup();
    await recordAssetPurchase(deps, {
      ...s4,
      fees: [
        { amount: mxn(6000), fromAccountId: null },
        { amount: mxn(1500), fromAccountId: ACCOUNTS.bbva },
      ],
    });
    const loan = (await repos.accounts.getAccount('acc-loan'))!;
    expect(await loanOwed(deps, loan)).toEqual(mxn(306000));
    expect(loan.loanTerms?.payment).toEqual(fixedPayment(mxn(306000), '0.125', '0.16', 60));
    expect((await repos.ledger.monthToDate(TODAY).get()).expenses).toEqual(mxn(7500));
    const bbva = (await repos.ledger.accountBalances().get()).find(
      (b) => b.account.id === ACCOUNTS.bbva,
    );
    expect(bbva?.balance).toEqual(mxn(-101500));
  });

  test('back-dated, already paid outside Runa: no money moves; the loan starts after them', async () => {
    const { repos, deps } = await setup();
    await recordAssetPurchase(deps, {
      ...s4,
      purchasedOn: localDate('2026-08-19'),
      loan: { ...s4.loan!, firstPaymentOn: localDate('2026-09-19'), paidOutside: true },
    });
    const loan = (await repos.accounts.getAccount('acc-loan'))!;
    // 19 Sep was due before today (19 Oct): principal 3,433.48 repaid, not in Net balance.
    expect(await loanOwed(deps, loan)).toEqual(mxn('296566.52'));
    expect(loan.loanTerms?.paymentsBefore).toBe(1);
    expect((await repos.ledger.monthToDate(TODAY).get()).net).toEqual(mxn(0));
    const view = await repos.ledger.loan('acc-loan').get();
    expect(view).toMatchObject({ left: 59, paid: 1 });
    expect(view?.next?.occurredOn).toBe('2026-10-19');
  });

  test('back-dated, to confirm: the payment already due stays scheduled (overdue)', async () => {
    const { repos, deps } = await setup();
    await recordAssetPurchase(deps, {
      ...s4,
      purchasedOn: localDate('2026-08-19'),
      loan: { ...s4.loan!, firstPaymentOn: localDate('2026-09-19') },
    });
    const view = await repos.ledger.loan('acc-loan').get();
    expect(view).toMatchObject({ left: 60, paid: 0 });
    expect(view?.next?.occurredOn).toBe('2026-09-19');
  });

  test('Purchase detail: re-date and describe; amounts stay', async () => {
    const { repos, deps } = await setup();
    await recordAssetPurchase(deps, s4);
    await updatePurchase(deps, 'tx-purchase', {
      occurredOn: localDate('2026-10-18'),
      description: ' Agencia Mazda ',
    });
    expect(await repos.transactions.getTransaction('tx-purchase')).toMatchObject({
      occurredOn: '2026-10-18',
      description: 'Agencia Mazda',
    });
  });

  test('Delete purchase: allowed before activity, blocked once a loan payment is confirmed', async () => {
    const { repos, deps } = await setup();
    await recordAssetPurchase(deps, s4);
    const schedule = await loanSchedule(deps, 'acc-loan');
    const [first] = await repos.transactions.seriesTransactions(schedule!.id);
    deps.calendar.setToday(localDate('2026-11-19'));
    await confirmOccurrence(deps, { id: first!.id });
    await expect(deletePurchase(deps, 'tx-purchase')).rejects.toMatchObject({
      code: 'has_entries',
    });

    const fresh = await setup();
    await recordAssetPurchase(fresh.deps, s4);
    await deletePurchase(fresh.deps, 'tx-purchase');
    expect(await fresh.repos.accounts.getAccount('acc-car')).toBeNull();
    expect(await fresh.repos.accounts.getAccount('acc-loan')).toBeNull();
  });
});
