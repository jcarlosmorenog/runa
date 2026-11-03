import { DomainError } from '@/domain/errors';
import { localDate } from '@/domain/time';
import { FakeCalendar } from '@/testing/fakes/fake-calendar';
import {
  ACCOUNTS,
  MXN,
  SCENARIO_ACCOUNTS,
  SCENARIO_CATEGORIES,
  USD,
  mxn,
  usd,
} from '@/testing/fixtures';
import { createSqliteTestRepositories } from '@/testing/sqlite-test-database';

import { updateAsset } from './edit-asset';
import { createLending } from './lending';
import { createAsset } from './manage-assets';

const TODAY = localDate('2026-10-19');

/** A car at 312,540 (bought for 400,000 on 1 Mar) and 20,000 lent to Juan from BBVA. */
async function setup() {
  const repos = createSqliteTestRepositories();
  for (const a of SCENARIO_ACCOUNTS) await repos.accounts.saveAccount(a);
  for (const c of SCENARIO_CATEGORIES) await repos.categories.saveCategory(c);
  const deps = { ...repos, calendar: new FakeCalendar(TODAY) };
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
  await createLending(deps, {
    id: 'acc-juan',
    entryId: 'tx-lent',
    name: 'Loan to Juan',
    currency: MXN,
    amount: mxn(20000),
    borrower: 'Juan',
    annualRate: '0.1',
    expectedRepaymentOn: null,
    lentFromAccountId: ACCOUNTS.bbva,
    color: 'purple',
  });
  return { repos, deps };
}

const CAR_EDIT = {
  name: 'Mazda CX-5',
  currency: MXN,
  color: 'orange',
  kind: 'vehicle',
  purchasePrice: mxn(400000),
  acquiredOn: localDate('2026-03-01'),
} as const;

describe('Edit asset (Flow 5 H)', () => {
  test('name, kind, price, date and color change; the value and history stay', async () => {
    const { repos, deps } = await setup();
    await updateAsset(deps, 'acc-car', {
      ...CAR_EDIT,
      name: ' Casa Mazda ',
      kind: 'other',
      purchasePrice: mxn(380000),
      acquiredOn: localDate('2026-02-15'),
      color: 'blue',
    });
    const view = await repos.ledger.asset('acc-car').get();
    expect(view?.account).toMatchObject({ name: 'Casa Mazda', color: 'blue', icon: 'gem' });
    expect(view?.account.assetTerms).toEqual({
      kind: 'other',
      purchasePrice: mxn(380000),
      acquiredOn: localDate('2026-02-15'),
      linkedLoanId: null,
      lending: null,
    });
    expect(view?.value).toEqual(mxn(312540));
    expect(view?.history).toHaveLength(1);
  });

  test('clearing the price clears its date; a future purchase date is refused', async () => {
    const { repos, deps } = await setup();
    await updateAsset(deps, 'acc-car', { ...CAR_EDIT, purchasePrice: null });
    const view = await repos.ledger.asset('acc-car').get();
    expect(view?.account.assetTerms).toMatchObject({ purchasePrice: null, acquiredOn: null });
    await expect(
      updateAsset(deps, 'acc-car', { ...CAR_EDIT, acquiredOn: localDate('2026-10-20') }),
    ).rejects.toMatchObject({ code: 'invalid_date' });
  });

  test('money lent: borrower, rate and expected repayment; it stays money lent', async () => {
    const { repos, deps } = await setup();
    const lending = {
      name: 'Loan to Juan P.',
      currency: MXN,
      color: 'purple',
      kind: 'lending',
      borrower: ' Juan Pérez ',
      annualRate: '0.12',
      expectedRepaymentOn: localDate('2027-06-30'),
    } as const;
    await updateAsset(deps, 'acc-juan', lending);
    const view = await repos.ledger.asset('acc-juan').get();
    expect(view?.account.name).toBe('Loan to Juan P.');
    expect(view?.account.assetTerms).toMatchObject({
      kind: 'lending',
      acquiredOn: TODAY,
      lending: {
        borrower: 'Juan Pérez',
        annualRate: '0.12',
        expectedRepaymentOn: localDate('2027-06-30'),
      },
    });
    expect(view?.value).toEqual(mxn(20000));
    await expect(updateAsset(deps, 'acc-juan', { ...lending, borrower: ' ' })).rejects.toThrow(
      DomainError,
    );
    await expect(
      updateAsset(deps, 'acc-juan', { ...CAR_EDIT, name: 'Loan to Juan' }),
    ).rejects.toMatchObject({ code: 'type_locked' });
    await expect(
      updateAsset(deps, 'acc-car', { ...lending, name: 'Mazda CX-5' }),
    ).rejects.toMatchObject({ code: 'type_locked' });
  });

  test('names stay unique; the currency moves with the opening, then locks once used', async () => {
    const { repos, deps } = await setup();
    await expect(
      updateAsset(deps, 'acc-car', { ...CAR_EDIT, name: 'loan to juan' }),
    ).rejects.toMatchObject({ code: 'duplicate_name' });
    await updateAsset(deps, 'acc-car', { ...CAR_EDIT, currency: USD, purchasePrice: usd(20000) });
    expect((await repos.ledger.asset('acc-car').get())?.value).toEqual(usd(312540));
    // Lent from BBVA: the lending entry locks it.
    await expect(
      updateAsset(deps, 'acc-juan', {
        name: 'Loan to Juan',
        currency: USD,
        color: 'purple',
        kind: 'lending',
        borrower: 'Juan',
        annualRate: null,
        expectedRepaymentOn: null,
      }),
    ).rejects.toMatchObject({ code: 'currency_locked' });
  });
});
