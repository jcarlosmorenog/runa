import { DomainError } from '../errors';

/** A calendar day in the user's time zone, `YYYY-MM-DD`. Drives day lists and Net balance (R8). */
export type LocalDate = string & { readonly __brand: 'LocalDate' };

const FORMAT = /^(\d{4})-(\d{2})-(\d{2})$/;

export function localDate(value: string): LocalDate {
  const match = FORMAT.exec(value);
  const [, y, m, d] = match ?? [];
  const date = match ? new Date(Date.UTC(Number(y), Number(m) - 1, Number(d))) : null;
  if (!date || date.getUTCMonth() !== Number(m) - 1 || date.getUTCDate() !== Number(d)) {
    throw new DomainError('invalid_date', `Not a calendar date (YYYY-MM-DD): "${value}"`);
  }
  return value as LocalDate;
}
