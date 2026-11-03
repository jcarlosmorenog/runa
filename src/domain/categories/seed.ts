import type { BuiltInCategory, CategoryType } from './category';

export type SeedLanguage = 'en' | 'es-MX';

export type SeedCategory = {
  /** Stable key so setup (Flow 1) can let the user skip individual seeds. */
  readonly key: string;
  readonly type: CategoryType;
  readonly names: Readonly<Record<SeedLanguage, string>>;
  /** Lucide icon name, e.g. `shopping-cart`. */
  readonly icon: string;
  readonly color: string;
  readonly parentKey?: string;
  readonly builtIn?: BuiltInCategory;
};

// R11 seed list (Flow 1 final mock, setup step 3). Parents come before their subcategories.
// Icons are Lucide names (kebab-case; Notion decision 2026-10-25).
// Colors are ui/tokens categoryColors keys, as in the Flow 7 mocks (Runa_v1.pen).
export const SEED_CATEGORIES: readonly SeedCategory[] = [
  // Expenses
  {
    key: 'food',
    type: 'expense',
    names: { en: 'Food', 'es-MX': 'Comida' },
    icon: 'utensils',
    color: 'orange',
  },
  {
    key: 'groceries',
    type: 'expense',
    names: { en: 'Groceries', 'es-MX': 'Despensa' },
    icon: 'shopping-cart',
    color: 'green',
  },
  {
    key: 'supermarket',
    type: 'expense',
    names: { en: 'Supermarket', 'es-MX': 'Supermercado' },
    icon: 'store',
    color: 'green',
    parentKey: 'groceries',
  },
  {
    key: 'market',
    type: 'expense',
    names: { en: 'Market', 'es-MX': 'Mercado' },
    icon: 'store',
    color: 'green',
  },
  {
    key: 'fresh_food',
    type: 'expense',
    names: { en: 'Fresh food', 'es-MX': 'Comida fresca' },
    icon: 'leaf',
    color: 'green',
    parentKey: 'market',
  },
  {
    key: 'cars',
    type: 'expense',
    names: { en: 'Cars', 'es-MX': 'Autos' },
    icon: 'car-front',
    color: 'blue',
  },
  {
    key: 'housing',
    type: 'expense',
    names: { en: 'Housing', 'es-MX': 'Vivienda' },
    icon: 'house',
    color: 'purple',
  },
  {
    key: 'services',
    type: 'expense',
    names: { en: 'Services', 'es-MX': 'Servicios' },
    icon: 'wrench',
    color: 'gray',
  },
  {
    key: 'clothes',
    type: 'expense',
    names: { en: 'Clothes', 'es-MX': 'Ropa' },
    icon: 'shirt',
    color: 'pink',
  },
  {
    key: 'shopping',
    type: 'expense',
    names: { en: 'Shopping', 'es-MX': 'Compras' },
    icon: 'shopping-bag',
    color: 'yellow',
  },
  // Income
  {
    key: 'salary',
    type: 'income',
    names: { en: 'Salary', 'es-MX': 'Sueldo' },
    icon: 'banknote',
    color: 'green',
  },
  {
    key: 'freelance',
    type: 'income',
    names: { en: 'Freelance', 'es-MX': 'Freelance' },
    icon: 'briefcase',
    color: 'teal',
  },
  {
    key: 'refunds',
    type: 'income',
    names: { en: 'Refunds', 'es-MX': 'Reembolsos' },
    icon: 'rotate-ccw',
    color: 'blue',
  },
  {
    key: 'interest_earned',
    type: 'income',
    names: { en: 'Interest earned', 'es-MX': 'Intereses ganados' },
    icon: 'hand-coins',
    color: 'purple',
  },
  {
    key: 'other_income',
    type: 'income',
    names: { en: 'Other income', 'es-MX': 'Otros ingresos' },
    icon: 'piggy-bank',
    color: 'yellow',
  },
  // Movements (labels on transfers)
  {
    key: 'transfer',
    type: 'movement',
    names: { en: 'Transfer', 'es-MX': 'Transferencia' },
    icon: 'arrow-left-right',
    color: 'gray',
  },
  {
    key: 'card_payment',
    type: 'movement',
    names: { en: 'Card payment', 'es-MX': 'Pago de tarjeta' },
    icon: 'credit-card',
    color: 'purple',
  },
  {
    key: 'currency_exchange',
    type: 'movement',
    names: { en: 'Currency exchange', 'es-MX': 'Cambio de divisas' },
    icon: 'circle-dollar-sign',
    color: 'teal',
  },
  // Built-in, always created
  {
    key: 'fees',
    type: 'expense',
    names: { en: 'Fees', 'es-MX': 'Comisiones' },
    icon: 'receipt-text',
    color: 'slate',
    builtIn: 'fees',
  },
  {
    key: 'interest',
    type: 'expense',
    names: { en: 'Interest', 'es-MX': 'Intereses' },
    icon: 'percent',
    color: 'slate',
    builtIn: 'interest',
  },
  {
    key: 'balance_adjustment',
    type: 'movement',
    names: { en: 'Balance Adjustment', 'es-MX': 'Ajuste de saldo' },
    icon: 'sliders-horizontal',
    color: 'slate',
    builtIn: 'balance_adjustment',
  },
];

/** Money-lent interest goes to Interest earned (R11), else Other income, found by seed key. */
export function interestEarnedOf<C extends { seedKey: string | null }>(
  income: readonly C[],
): C | null {
  return (
    income.find((c) => c.seedKey === 'interest_earned') ??
    income.find((c) => c.seedKey === 'other_income') ??
    null
  );
}
