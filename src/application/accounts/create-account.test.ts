import type { AccountDraft } from '@/domain/accounts';
import { accountRef, posting, systemRef } from '@/domain/ledger';
import { FakeCalendar } from '@/testing/fakes/fake-calendar';
import { MXN, anAccount, mxn } from '@/testing/fixtures';
import { createSqliteTestRepositories } from '@/testing/sqlite-test-database';

import { createAccount } from './create-account';

const draft: AccountDraft = {
  id: 'acc-banorte',
  openingId: 'txn-open-banorte',
  kind: 'cash_bank',
  name: 'Banorte',
  institution: 'Banorte',
  currency: MXN,
  balance: mxn(8500),
  color: 'pink',
  cardTerms: null,
};

function setup() {
  const repos = createSqliteTestRepositories();
  return { repos, deps: { ...repos, calendar: new FakeCalendar() } };
}

describe('createAccount (Flow 5 B)', () => {
  test('saves it last, with its opening balance (never income)', async () => {
    const { repos, deps } = setup();
    await repos.accounts.saveAccount(anAccount({ sortOrder: 4 }));
    await createAccount(deps, draft);

    expect(await repos.accounts.getAccount('acc-banorte')).toMatchObject({
      type: 'bank',
      icon: 'landmark',
      sortOrder: 5,
    });
    expect((await repos.transactions.getTransaction('txn-open-banorte'))?.postings).toEqual([
      posting(accountRef('acc-banorte'), mxn(8500)),
      posting(systemRef('opening_balance'), mxn(-8500)),
    ]);
    expect((await repos.ledger.monthToDate(deps.calendar.today()).get()).net).toEqual(mxn(0));
  });

  test('names are unique among open accounts, ignoring case and spaces', async () => {
    const { repos, deps } = setup();
    await repos.accounts.saveAccount(anAccount({ name: 'Banorte' }));
    await expect(createAccount(deps, { ...draft, name: ' banorte ' })).rejects.toMatchObject({
      code: 'duplicate_name',
    });
  });

  test('an archived account frees its name', async () => {
    const { repos, deps } = setup();
    await repos.accounts.saveAccount(anAccount({ name: 'Banorte', archived: true }));
    await createAccount(deps, draft);
    expect(await repos.accounts.getAccount('acc-banorte')).not.toBeNull();
  });
});
