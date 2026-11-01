import { SEED_CATEGORIES } from '@/domain/categories';
import { accountRef, posting, systemRef } from '@/domain/ledger';
import type { AccountDraft } from '@/domain/accounts';
import type { SetupProgress } from '@/domain/setup';
import { FakeCalendar } from '@/testing/fakes/fake-calendar';
import { SequentialIds } from '@/testing/fakes/sequential-ids';
import { MXN, USD, mxn, usd } from '@/testing/fixtures';
import { createSqliteTestRepositories } from '@/testing/sqlite-test-database';

import { adoptExistingData, finishSetup, leaveSetup } from './setup';

const bbva: AccountDraft = {
  id: 'acc-bbva',
  openingId: 'txn-open-bbva',
  kind: 'cash_bank',
  name: ' BBVA Débito ',
  institution: 'BBVA',
  currency: MXN,
  balance: mxn('61480'),
  color: 'blue',
  cardTerms: null,
};
const wise: AccountDraft = {
  ...bbva,
  id: 'acc-wise',
  openingId: 'txn-open-wise',
  name: 'Wise',
  institution: null,
  currency: USD,
  balance: usd(2000),
};
const oro: AccountDraft = {
  ...bbva,
  id: 'acc-oro',
  openingId: 'txn-open-oro',
  kind: 'credit_card',
  name: 'BBVA Oro',
  balance: mxn(12480),
  color: 'yellow',
  cardTerms: {
    creditLimit: mxn(80000),
    statementDay: 30,
    dueDay: 17,
    last4: '4471',
    statementOverride: mxn(9320),
    statementOverrideFor: null,
  },
};
const progress: SetupProgress = {
  step: 'accounts',
  baseCurrency: MXN,
  skip: ['clothes', 'market'],
  accounts: [bbva, wise, oro],
};

function setup() {
  const repos = createSqliteTestRepositories();
  const deps = { ...repos, ids: new SequentialIds('id'), calendar: new FakeCalendar() };
  return { repos, deps };
}

describe('finishSetup (Flow 1, S1)', () => {
  test('accounts with opening balances that are not income', async () => {
    const { repos, deps } = setup();
    await finishSetup(deps, progress, 'en');

    const balances = await repos.ledger.accountBalances().get();
    expect(balances.map((b) => [b.account.name, b.account.type, b.balance])).toEqual([
      ['BBVA Débito', 'bank', mxn('61480')],
      ['Wise', 'cash', usd(2000)],
      ['BBVA Oro', 'credit_card', mxn(-12480)],
    ]);
    expect(balances[2]!.account.cardTerms).toEqual({
      ...oro.cardTerms,
      statementOverrideFor: '2026-09-30',
    });

    const opening = await repos.transactions.getTransaction('txn-open-bbva');
    expect(opening).toMatchObject({ kind: 'opening_balance', status: 'cleared' });
    expect(opening?.postings).toEqual([
      posting(accountRef('acc-bbva'), mxn('61480')),
      posting(systemRef('opening_balance'), mxn('-61480')),
    ]);

    const net = await repos.ledger.monthToDate(deps.calendar.today()).get();
    expect(net.net).toEqual(mxn(0));
  });

  test('the card’s typed To pay is for the statement that closed last', async () => {
    const { repos, deps } = setup();
    await finishSetup(deps, progress, 'en');
    const status = await repos.ledger.cardStatus('acc-oro', deps.calendar.today()).get();
    expect(status?.statement).toMatchObject({
      closedOn: '2026-09-30',
      toPay: mxn(9320),
      overridden: true,
    });
    expect(status?.owed).toEqual(mxn(12480));
    expect(status?.available).toEqual(mxn(80000 - 12480));
  });

  test('categories: skipped seeds and their subcategories left out, built-ins always created', async () => {
    const { repos, deps } = setup();
    await finishSetup(deps, progress, 'es-MX');
    const names = (await repos.categories.listCategories({ includeHidden: true })).map(
      (c) => c.name,
    );
    expect(names).not.toContain('Ropa');
    expect(names).not.toContain('Mercado');
    expect(names).not.toContain('Comida fresca');
    expect(names).toEqual(expect.arrayContaining(['Comida', 'Comisiones', 'Ajuste de saldo']));
    expect(names).toHaveLength(SEED_CATEGORIES.length - 3);
    expect(await repos.settings.getSetting('baseCurrency')).toBe(MXN);
    expect((await repos.settings.getSetting('setupProgress'))?.step).toBe('done');
  });

  test('running it again (after a crash) rewrites the same rows', async () => {
    const { repos, deps } = setup();
    await finishSetup(deps, progress, 'en');
    await finishSetup(deps, progress, 'en');
    expect(await repos.accounts.listAccounts()).toHaveLength(3);
    expect((await repos.ledger.accountBalances().get())[0]!.balance).toEqual(mxn('61480'));
  });

  test('a zero balance makes the account without a transaction', async () => {
    const { repos, deps } = setup();
    await finishSetup(deps, { ...progress, accounts: [{ ...bbva, balance: mxn(0) }] }, 'en');
    expect(await repos.accounts.listAccounts()).toHaveLength(1);
    expect(await repos.transactions.getTransaction('txn-open-bbva')).toBeNull();
  });

  test('invalid card days stop it before anything is written', async () => {
    const { repos, deps } = setup();
    const bad = { ...oro, cardTerms: { ...oro.cardTerms!, dueDay: 32 } };
    await expect(finishSetup(deps, { ...progress, accounts: [bad] }, 'en')).rejects.toThrow();
    expect(await repos.accounts.listAccounts()).toHaveLength(0);
  });
});

describe('leaving setup', () => {
  test('leaveSetup marks it done and drops the progress', async () => {
    const { repos, deps } = setup();
    await repos.settings.saveSetting('setupProgress', progress);
    await leaveSetup(deps);
    expect(await repos.settings.getSetting('setupCompletedAt')).toEqual(expect.any(Number));
    expect(await repos.settings.getSetting('setupProgress')).toBeNull();
  });

  test('adoptExistingData: a database with accounts counts as set up; an empty one does not', async () => {
    const { repos, deps } = setup();
    await adoptExistingData(deps);
    expect(await repos.settings.getSetting('setupCompletedAt')).toBeNull();
    await finishSetup(deps, progress, 'en');
    await adoptExistingData(deps);
    expect(await repos.settings.getSetting('setupCompletedAt')).not.toBeNull();
  });
});
