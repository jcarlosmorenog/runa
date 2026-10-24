import { currency, roundToMinor } from '@/domain/money';

// Accounts and categories used by the Notion scenarios (page 6, S1–S11).
export const MXN = currency('MXN');
export const USD = currency('USD');

export const ACCOUNTS = {
  bbva: 'acc-bbva-mxn',
  cash: 'acc-cash-mxn',
  wiseUsd: 'acc-wise-usd',
} as const;

export const CATEGORIES = {
  food: 'cat-food',
  salary: 'cat-salary',
  fees: 'cat-fees',
} as const;

/** Money from major units written as in Notion, e.g. mxn(2030) = 2,030.00 MXN. */
export const mxn = (major: number | string) => roundToMinor(String(major), MXN);
export const usd = (major: number | string) => roundToMinor(String(major), USD);
