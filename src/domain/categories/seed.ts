import type { BuiltInCategory, CategoryType } from './category';

export type SeedLanguage = 'en' | 'es-MX';

export type SeedCategory = {
  /** Stable key so setup (Flow 1) can let the user skip individual seeds. */
  readonly key: string;
  readonly type: CategoryType;
  readonly names: Readonly<Record<SeedLanguage, string>>;
  readonly icon: string;
  readonly color: string;
  readonly parentKey?: string;
  readonly builtIn?: BuiltInCategory;
};

// R11 seed list (Flow 1 final mock, setup step 3). Parents come before their subcategories.
// Icons are SF Symbols; colors are ui/tokens keys (reconcile both with Runa_v1.pen in M1.1 step 4).
export const SEED_CATEGORIES: readonly SeedCategory[] = [
  // Expenses
  {
    key: 'food',
    type: 'expense',
    names: { en: 'Food', 'es-MX': 'Comida' },
    icon: 'fork.knife',
    color: 'orange',
  },
  {
    key: 'groceries',
    type: 'expense',
    names: { en: 'Groceries', 'es-MX': 'Despensa' },
    icon: 'cart',
    color: 'green',
  },
  {
    key: 'supermarket',
    type: 'expense',
    names: { en: 'Supermarket', 'es-MX': 'Supermercado' },
    icon: 'basket',
    color: 'green',
    parentKey: 'groceries',
  },
  {
    key: 'market',
    type: 'expense',
    names: { en: 'Market', 'es-MX': 'Mercado' },
    icon: 'storefront',
    color: 'teal',
  },
  {
    key: 'fresh_food',
    type: 'expense',
    names: { en: 'Fresh food', 'es-MX': 'Productos frescos' },
    icon: 'carrot',
    color: 'teal',
    parentKey: 'market',
  },
  {
    key: 'cars',
    type: 'expense',
    names: { en: 'Cars', 'es-MX': 'Autos' },
    icon: 'car',
    color: 'blue',
  },
  {
    key: 'housing',
    type: 'expense',
    names: { en: 'Housing', 'es-MX': 'Vivienda' },
    icon: 'house',
    color: 'indigo',
  },
  {
    key: 'services',
    type: 'expense',
    names: { en: 'Services', 'es-MX': 'Servicios' },
    icon: 'bolt',
    color: 'yellow',
  },
  {
    key: 'clothes',
    type: 'expense',
    names: { en: 'Clothes', 'es-MX': 'Ropa' },
    icon: 'tshirt',
    color: 'pink',
  },
  {
    key: 'shopping',
    type: 'expense',
    names: { en: 'Shopping', 'es-MX': 'Compras' },
    icon: 'bag',
    color: 'purple',
  },
  // Income
  {
    key: 'salary',
    type: 'income',
    names: { en: 'Salary', 'es-MX': 'Sueldo' },
    icon: 'briefcase',
    color: 'green',
  },
  {
    key: 'freelance',
    type: 'income',
    names: { en: 'Freelance', 'es-MX': 'Freelance' },
    icon: 'laptopcomputer',
    color: 'blue',
  },
  {
    key: 'refunds',
    type: 'income',
    names: { en: 'Refunds', 'es-MX': 'Reembolsos' },
    icon: 'arrow.uturn.backward',
    color: 'teal',
  },
  {
    key: 'interest_earned',
    type: 'income',
    names: { en: 'Interest earned', 'es-MX': 'Intereses ganados' },
    icon: 'percent',
    color: 'indigo',
  },
  {
    key: 'other_income',
    type: 'income',
    names: { en: 'Other income', 'es-MX': 'Otros ingresos' },
    icon: 'plus.circle',
    color: 'gray',
  },
  // Movements (labels on transfers)
  {
    key: 'transfer',
    type: 'movement',
    names: { en: 'Transfer', 'es-MX': 'Transferencia' },
    icon: 'arrow.left.arrow.right',
    color: 'gray',
  },
  {
    key: 'card_payment',
    type: 'movement',
    names: { en: 'Card payment', 'es-MX': 'Pago de tarjeta' },
    icon: 'creditcard',
    color: 'purple',
  },
  {
    key: 'currency_exchange',
    type: 'movement',
    names: { en: 'Currency exchange', 'es-MX': 'Cambio de divisas' },
    icon: 'dollarsign.arrow.circlepath',
    color: 'teal',
  },
  // Built-in, always created
  {
    key: 'fees',
    type: 'expense',
    names: { en: 'Fees', 'es-MX': 'Comisiones' },
    icon: 'receipt',
    color: 'red',
    builtIn: 'fees',
  },
  {
    key: 'interest',
    type: 'expense',
    names: { en: 'Interest', 'es-MX': 'Intereses' },
    icon: 'percent',
    color: 'red',
    builtIn: 'interest',
  },
  {
    key: 'balance_adjustment',
    type: 'movement',
    names: { en: 'Balance Adjustment', 'es-MX': 'Ajuste de saldo' },
    icon: 'slider.horizontal.3',
    color: 'gray',
    builtIn: 'balance_adjustment',
  },
];
