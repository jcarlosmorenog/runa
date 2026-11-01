import type { AccountDraft } from '@/domain/accounts';
import { accountRef, posting, systemRef } from '@/domain/ledger';
import { FakeCalendar } from '@/testing/fakes/fake-calendar';
import { SequentialIds } from '@/testing/fakes/sequential-ids';
import { CATEGORIES, MXN, USD, aCategory, mxn, usd } from '@/testing/fixtures';
import { createSqliteTestRepositories } from '@/testing/sqlite-test-database';

import { recordEntry } from '../ledger/record-entry';
import { createAccount } from './create-account';
import {
  adjustBalance,
  archiveAccount,
  deleteAccount,
  moveAccount,
  setStatementAmount,
  unarchiveAccount,
  updateAccount,
} from './manage-accounts';

const banorte: AccountDraft = {
  id: 'acc-banorte',
  openingId: 'txn-open',
  kind: 'cash_bank',
  name: 'Banorte',
  institution: 'Banorte',
  currency: MXN,
  balance: mxn(8500),
  color: 'pink',
  cardTerms: null,
};

async function setup(draft: AccountDraft = banorte) {
  const repos = createSqliteTestRepositories();
  const deps = { ...repos, ids: new SequentialIds('id'), calendar: new FakeCalendar() };
  await repos.categories.saveCategory(aCategory());
  await repos.categories.saveCategory(
    aCategory({
      id: 'cat-adjust',
      name: 'Balance Adjustment',
      type: 'movement',
      builtIn: 'balance_adjustment',
    }),
  );
  await createAccount(deps, draft);
  const spend = (amount = mxn(100)) =>
    recordEntry(deps, {
      kind: 'expense',
      accountId: draft.id,
      categoryId: CATEGORIES.food,
      amount,
      description: '',
      day: deps.calendar.today(),
    });
  const balance = async () => (await repos.ledger.account(draft.id).get())!.balance;
  return { repos, deps, spend, balance };
}

const edit = {
  kind: 'cash_bank',
  name: 'Banorte',
  institution: 'Banorte',
  currency: MXN,
  color: 'pink',
  cardTerms: null,
} as const;

describe('Edit account (Flow 5 H)', () => {
  test('renames and recolors; names stay unique', async () => {
    const { repos, deps } = await setup();
    await updateAccount(deps, 'acc-banorte', { ...edit, name: 'Banorte Nómina', color: 'teal' });
    expect(await repos.accounts.getAccount('acc-banorte')).toMatchObject({
      name: 'Banorte Nómina',
      color: 'teal',
      sortOrder: 0,
    });
    await createAccount(deps, { ...banorte, id: 'acc-2', openingId: 'o-2', name: 'Cash' });
    await expect(
      updateAccount(deps, 'acc-2', { ...edit, name: 'banorte nómina' }),
    ).rejects.toMatchObject({
      code: 'duplicate_name',
    });
  });

  test('currency locks once there are entries; before that the opening balance follows', async () => {
    const { repos, deps, spend, balance } = await setup();
    await updateAccount(deps, 'acc-banorte', { ...edit, currency: USD });
    expect(await balance()).toEqual(usd(8500));
    await updateAccount(deps, 'acc-banorte', { ...edit, currency: MXN });
    await spend();
    await expect(
      updateAccount(deps, 'acc-banorte', { ...edit, currency: USD }),
    ).rejects.toMatchObject({ code: 'currency_locked' });
    expect((await repos.accounts.getAccount('acc-banorte'))?.currency).toBe(MXN);
  });
});

describe('Adjust balance (Flow 5 H)', () => {
  test('records the difference with the Balance Adjustment label, not in Net balance', async () => {
    const { repos, deps, balance } = await setup();
    const adjustment = await adjustBalance(deps, 'acc-banorte', mxn(8550));
    expect(adjustment).toMatchObject({ kind: 'adjustment', labelCategoryId: 'cat-adjust' });
    expect(adjustment?.postings).toEqual([
      posting(accountRef('acc-banorte'), mxn(50)),
      posting(systemRef('balance_adjustment'), mxn(-50)),
    ]);
    expect(await balance()).toEqual(mxn(8550));
    expect((await repos.ledger.monthToDate(deps.calendar.today()).get()).net).toEqual(mxn(0));
    expect(await adjustBalance(deps, 'acc-banorte', mxn(8550))).toBeNull();
  });
});

describe('Archive · Delete (Flow 5 H)', () => {
  test('archive needs a zero balance; unarchive brings it back', async () => {
    const { repos, deps } = await setup();
    await expect(archiveAccount(deps, 'acc-banorte')).rejects.toMatchObject({
      code: 'balance_not_zero',
    });
    await adjustBalance(deps, 'acc-banorte', mxn(0));
    await archiveAccount(deps, 'acc-banorte');
    expect(await repos.ledger.archivedAccounts().get()).toHaveLength(1);
    expect(await repos.ledger.accountBalances().get()).toHaveLength(0);
    await unarchiveAccount(deps, 'acc-banorte');
    expect(await repos.ledger.accountBalances().get()).toHaveLength(1);
  });

  test('delete only without entries; the opening balance goes with it', async () => {
    const { repos, deps } = await setup();
    expect((await repos.ledger.account('acc-banorte').get())?.hasEntries).toBe(false);
    await deleteAccount(deps, 'acc-banorte');
    expect(await repos.accounts.getAccount('acc-banorte')).toBeNull();
    expect(await repos.transactions.getTransaction('txn-open')).toBeNull();

    const other = await setup({ ...banorte, id: 'acc-x', openingId: 'o-x' });
    await other.spend();
    await expect(deleteAccount(other.deps, 'acc-x')).rejects.toMatchObject({ code: 'has_entries' });
  });
});

describe('Reorder (Flow 5 A)', () => {
  test('moves within its group; other groups keep their order', async () => {
    const { repos, deps } = await setup();
    await createAccount(deps, {
      ...banorte,
      id: 'acc-cash',
      openingId: 'o-c',
      name: 'Cash',
      institution: null,
    });
    await createAccount(deps, {
      ...banorte,
      id: 'acc-card',
      openingId: 'o-k',
      name: 'Oro',
      kind: 'credit_card',
      cardTerms: {
        creditLimit: null,
        statementDay: 1,
        dueDay: 20,
        last4: null,
        statementOverride: null,
        statementOverrideFor: null,
      },
    });
    await createAccount(deps, {
      ...banorte,
      id: 'acc-wise',
      openingId: 'o-w',
      name: 'Wise',
      institution: null,
    });
    await moveAccount(deps, 'acc-wise', 0);
    const names = (await repos.accounts.listAccounts()).map((a) => a.name);
    expect(names.filter((n) => n !== 'Oro')).toEqual(['Wise', 'Banorte', 'Cash']);
    expect((await repos.accounts.getAccount('acc-card'))?.sortOrder).toBe(2);
  });
});

describe('Edit statement amount (Flow 5 D)', () => {
  test('replaces To pay for that statement; null goes back to the calculation', async () => {
    const { repos, deps } = await setup();
    await createAccount(deps, {
      ...banorte,
      id: 'acc-card',
      openingId: 'o-k',
      name: 'Oro',
      kind: 'credit_card',
      balance: mxn(0),
      cardTerms: {
        creditLimit: null,
        statementDay: 28,
        dueDay: 19,
        last4: null,
        statementOverride: null,
        statementOverrideFor: null,
      },
    });
    const cut = '2026-09-28' as never;
    await setStatementAmount(deps, 'acc-card', cut, mxn(9320));
    const today = deps.calendar.today();
    expect((await repos.ledger.cardStatus('acc-card', today).get())?.toPay).toEqual(mxn(9320));
    await setStatementAmount(deps, 'acc-card', cut, null);
    expect((await repos.ledger.cardStatus('acc-card', today).get())?.toPay).toEqual(mxn(0));
  });
});
