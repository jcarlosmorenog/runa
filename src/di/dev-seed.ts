import { seedDefaultCategories } from '@/application/categories/seed-default-categories';
import type { Account } from '@/domain/accounts';
import { currency } from '@/domain/money';
import type {
  AccountReader,
  AccountWriter,
  CategoryReader,
  CategoryWriter,
  IdGenerator,
} from '@/domain/ports';
import type { AppLanguage } from '@/shared/i18n';

type Deps = {
  accounts: AccountReader & AccountWriter;
  categories: CategoryReader & CategoryWriter;
  ids: IdGenerator;
};

const MXN = currency('MXN');

// The mocks' accounts, so the Ledger works before Flow 1 setup exists. Development builds only.
const DEV_ACCOUNTS: readonly Omit<Account, 'id'>[] = [
  {
    name: 'BBVA Débito',
    type: 'bank',
    currency: MXN,
    icon: 'landmark',
    color: 'blue',
    archived: false,
    sortOrder: 0,
  },
  {
    name: 'Efectivo',
    type: 'cash',
    currency: MXN,
    icon: 'banknote',
    color: 'green',
    archived: false,
    sortOrder: 1,
  },
  {
    name: 'BBVA Oro',
    type: 'credit_card',
    currency: MXN,
    icon: 'credit-card',
    color: 'yellow',
    archived: false,
    sortOrder: 2,
  },
  {
    name: 'Wise',
    type: 'bank',
    currency: currency('USD'),
    icon: 'globe',
    color: 'teal',
    archived: false,
    sortOrder: 3,
  },
];

/** Until Flow 1 setup lands: on an empty database, seed the R11 categories and sample accounts. */
export async function seedDevelopmentData(deps: Deps, language: AppLanguage): Promise<void> {
  if ((await deps.accounts.listAccounts({ includeArchived: true })).length > 0) return;
  await seedDefaultCategories(deps, { language });
  for (const account of DEV_ACCOUNTS) {
    await deps.accounts.saveAccount({ id: deps.ids.next(), ...account });
  }
}
