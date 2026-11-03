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

/** Year, month (1–12) and day of a LocalDate. */
export function dateParts(day: LocalDate): { year: number; month: number; day: number } {
  const [year, month, date] = day.split('-').map(Number) as [number, number, number];
  return { year, month, day: date };
}

export function addDays(day: LocalDate, days: number): LocalDate {
  const { year, month, day: date } = dateParts(day);
  return new Date(Date.UTC(year, month - 1, date + days)).toISOString().slice(0, 10) as LocalDate;
}

/** The Monday on or before `day` (Flow 8 D groups Upcoming by week). */
export function weekStart(day: LocalDate): LocalDate {
  const { year, month, day: date } = dateParts(day);
  const weekday = new Date(Date.UTC(year, month - 1, date)).getUTCDay();
  return addDays(day, -((weekday + 6) % 7));
}

/** The 1st of the day's month: where Net balance starts (R8). */
export function firstOfMonth(day: LocalDate): LocalDate {
  return `${day.slice(0, 8)}01` as LocalDate;
}

/** Whole days from `from` to `to` (negative when `to` is earlier). */
export function daysBetween(from: LocalDate, to: LocalDate): number {
  const ms = (day: LocalDate) => {
    const { year, month, day: date } = dateParts(day);
    return Date.UTC(year, month - 1, date);
  };
  return Math.round((ms(to) - ms(from)) / 86_400_000);
}

/** Day `day` of a month, or its last day when the month is shorter (a card's cut day 31 in Feb). */
export function clampedDay(year: number, month: number, day: number): LocalDate {
  const last = new Date(Date.UTC(year, month, 0)).getUTCDate();
  return new Date(Date.UTC(year, month - 1, Math.min(day, last)))
    .toISOString()
    .slice(0, 10) as LocalDate;
}
