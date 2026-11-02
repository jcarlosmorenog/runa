import { DomainError } from '@/domain/errors';
import { localDate } from '@/domain/time';
import { FakeCalendar } from '@/testing/fakes/fake-calendar';
import { SequentialIds } from '@/testing/fakes/sequential-ids';
import { ACCOUNTS, MXN, SCENARIO_ACCOUNTS, SCENARIO_CATEGORIES, mxn } from '@/testing/fixtures';
import { createSqliteTestRepositories } from '@/testing/sqlite-test-database';

import { createAsset, revalueAsset, sellAsset, undoAssetSale } from './manage-assets';
import { recordAssetPurchase } from './record-asset-purchase';

const TODAY = localDate('2026-10-19');

async function setup() {
  const repos = createSqliteTestRepositories();
  for (const a of SCENARIO_ACCOUNTS) await repos.accounts.saveAccount(a);
  for (const c of SCENARIO_CATEGORIES) await repos.categories.saveCategory(c);
  const deps = { ...repos, calendar: new FakeCalendar(TODAY) };
  // A car added at 312,540 (your estimate), bought for 400,000 on 1 Mar.
  await createAsset(deps, {
    id: 'acc-car',
    openingId: 'open-car',
    name: 'Mazda CX-5',
    kind: 'vehicle',
    currency: MXN,
    value: mxn(312540),
    acquiredOn: localDate('2026-03-01'),
    purchasePrice: mxn(400000),
    color: 'orange',
  });
  return { repos, deps };
}

const net = async (repos: Awaited<ReturnType<typeof setup>>['repos']) =>
  (await repos.ledger.monthToDate(TODAY).get()).net;

describe('Assets (Flow 5 B, G)', () => {
  test('a new asset opens at your estimate, never income; its history starts there', async () => {
    const { repos } = await setup();
    const view = await repos.ledger.asset('acc-car').get();
    expect(view).toMatchObject({ value: mxn(312540), lastRevaluedOn: null, sale: null });
    expect(view?.account).toMatchObject({ type: 'asset', icon: 'car-front' });
    expect(view?.account.assetTerms).toMatchObject({ kind: 'vehicle', purchasePrice: mxn(400000) });
    expect(view?.history.map((c) => c.kind)).toEqual(['opening_balance']);
    expect(await net(repos)).toEqual(mxn(0));
  });

  test('Revalue to 300,000 with a note: −12,540, never in Net balance; same value = nothing', async () => {
    const { repos, deps } = await setup();
    const t = await revalueAsset(deps, {
      id: 'tx-r',
      accountId: 'acc-car',
      value: mxn(300000),
      occurredOn: TODAY,
      note: 'Libro Azul',
    });
    expect(t?.postings.map((p) => p.amount)).toEqual([mxn(-12540), mxn(12540)]);
    const view = await repos.ledger.asset('acc-car').get();
    expect(view).toMatchObject({ value: mxn(300000), lastRevaluedOn: TODAY });
    expect(view?.history[0]).toMatchObject({
      kind: 'revaluation',
      note: 'Libro Azul',
      valueAfter: mxn(300000),
      difference: mxn(-12540),
    });
    expect(await net(repos)).toEqual(mxn(0));
    expect(
      await revalueAsset(deps, {
        id: 'x',
        accountId: 'acc-car',
        value: mxn(300000),
        occurredOn: TODAY,
        note: '',
      }),
    ).toBeNull();
  });

  test('Sell for 300,000 into BBVA: the asset ends at 0 and is archived; Undo reopens it', async () => {
    const { repos, deps } = await setup();
    const bbvaBefore = (await repos.ledger.account(ACCOUNTS.bbva).get())!.balance.amountMinor;
    const sale = await sellAsset(deps, {
      id: 'tx-sale',
      accountId: 'acc-car',
      received: mxn(300000),
      intoAccountId: ACCOUNTS.bbva,
      occurredOn: TODAY,
    });
    expect(sale.kind).toBe('asset_sale');
    const view = await repos.ledger.asset('acc-car').get();
    expect(view).toMatchObject({ value: mxn(0) });
    expect(view?.account.archived).toBe(true);
    expect(view?.sale).toMatchObject({
      received: mxn(300000),
      into: { id: ACCOUNTS.bbva, name: 'BBVA Débito' },
      difference: mxn(-12540),
    });
    const bbva = (await repos.ledger.account(ACCOUNTS.bbva).get())!.balance.amountMinor;
    expect(bbva - bbvaBefore).toBe(30000000);
    expect(await net(repos)).toEqual(mxn(0));

    await undoAssetSale(deps, { id: sale.id, accountId: 'acc-car' });
    const back = await repos.ledger.asset('acc-car').get();
    expect(back).toMatchObject({ value: mxn(312540), sale: null });
    expect(back?.account.archived).toBe(false);
  });

  test('close with nothing back; money needs a cash or bank account in its currency', async () => {
    const { repos, deps } = await setup();
    const sale = {
      id: 'tx-sale',
      accountId: 'acc-car',
      received: mxn(1000),
      intoAccountId: ACCOUNTS.wiseUsd,
      occurredOn: TODAY,
    };
    await expect(sellAsset(deps, sale)).rejects.toThrow(DomainError);
    await sellAsset(deps, { ...sale, received: mxn(0), intoAccountId: null });
    expect((await repos.ledger.asset('acc-car').get())?.sale).toMatchObject({
      into: null,
      difference: mxn(-312540),
    });
  });

  test('a car bought with a loan: selling it leaves the loan open', async () => {
    const repos = createSqliteTestRepositories();
    for (const a of SCENARIO_ACCOUNTS) await repos.accounts.saveAccount(a);
    for (const c of SCENARIO_CATEGORIES) await repos.categories.saveCategory(c);
    const calendar = new FakeCalendar(TODAY);
    await recordAssetPurchase(
      { ...repos, ids: new SequentialIds(), calendar },
      {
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
          name: 'Crédito Mazda',
          lender: null,
          amount: mxn(300000),
          annualRate: '0.125',
          vatOnInterest: true,
          months: 60,
          firstPaymentOn: localDate('2026-11-19'),
          payFromAccountId: ACCOUNTS.bbva,
          paidOutside: false,
          color: 'pink',
        },
      },
    );
    await sellAsset(
      { ...repos, calendar },
      {
        id: 'tx-sale',
        accountId: 'acc-car',
        received: mxn(350000),
        intoAccountId: ACCOUNTS.bbva,
        occurredOn: TODAY,
      },
    );
    const view = await repos.ledger.asset('acc-car').get();
    expect(view?.history.map((c) => c.kind)).toEqual(['asset_sale', 'asset_purchase']);
    expect(view?.sale?.difference).toEqual(mxn(-50000));
    expect((await repos.ledger.loan('acc-loan').get())?.owed).toEqual(mxn(300000));
  });
});
