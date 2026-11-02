import { seedDefaultCategories } from '@/application/categories/seed-default-categories';
import type { Account } from '@/domain/accounts';
import { currency, money } from '@/domain/money';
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

// The mocks' accounts, for the setup screen's "Use sample data" link. Development builds only.
const DEV_ACCOUNTS: readonly Omit<Account, 'id'>[] = [
  {
    name: 'BBVA Débito',
    type: 'bank',
    currency: MXN,
    icon: 'landmark',
    color: 'blue',
    institution: null,
    cardTerms: null,
    loanTerms: null,
    investmentTerms: null,
    assetTerms: null,
    archived: false,
    sortOrder: 0,
  },
  {
    name: 'Efectivo',
    type: 'cash',
    currency: MXN,
    icon: 'banknote',
    color: 'green',
    institution: null,
    cardTerms: null,
    loanTerms: null,
    investmentTerms: null,
    assetTerms: null,
    archived: false,
    sortOrder: 1,
  },
  {
    name: 'BBVA Oro',
    type: 'credit_card',
    currency: MXN,
    icon: 'credit-card',
    color: 'purple',
    institution: 'BBVA',
    cardTerms: {
      creditLimit: money(8_000_000, MXN),
      statementDay: 28,
      dueDay: 19,
      last4: '4471',
      statementOverride: null,
      statementOverrideFor: null,
    },
    loanTerms: null,
    investmentTerms: null,
    assetTerms: null,
    archived: false,
    sortOrder: 2,
  },
  {
    name: 'Wise',
    type: 'bank',
    currency: currency('USD'),
    icon: 'globe',
    color: 'teal',
    institution: null,
    cardTerms: null,
    loanTerms: null,
    investmentTerms: null,
    assetTerms: null,
    archived: false,
    sortOrder: 3,
  },
];

/** Skipping setup in development (and in Maestro flows): the R11 categories and sample accounts. */
export async function seedDevelopmentData(deps: Deps, language: AppLanguage): Promise<void> {
  if ((await deps.accounts.listAccounts({ includeArchived: true })).length > 0) return;
  await seedDefaultCategories(deps, { language });
  for (const account of DEV_ACCOUNTS) {
    await deps.accounts.saveAccount({ id: deps.ids.next(), ...account });
  }
}
