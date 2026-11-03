import { type LocalDate, dateParts, localDate } from '@/domain/time';

import type { AppLanguage } from '../i18n/locale';

// Day first in both languages (Flow 2 rules): 14 Oct 2026 / 14 oct 2026. en-GB gives that order.
const LOCALE: Record<AppLanguage, string> = { en: 'en-GB', 'es-MX': 'es-MX' };

function format(day: LocalDate, language: AppLanguage, options: Intl.DateTimeFormatOptions) {
  const { year, month, day: date } = dateParts(day);
  return new Intl.DateTimeFormat(LOCALE[language], { ...options, timeZone: 'UTC' }).format(
    new Date(Date.UTC(year, month - 1, date)),
  );
}

// Intl adds abbreviation points in Spanish (oct., dom.) and some en-GB data says "Sept"; the
// mocks use oct, dom and Sep.
const noDots = (text: string) => text.replace(/\./g, '').replace(/\bSept\b/, 'Sep');

/** 14 Oct 2026 */
export function formatDay(day: LocalDate, language: AppLanguage): string {
  return noDots(format(day, language, { day: 'numeric', month: 'short', year: 'numeric' }));
}

/** 14 Oct */
export function formatDayMonth(day: LocalDate, language: AppLanguage): string {
  return noDots(format(day, language, { day: 'numeric', month: 'short' }));
}

/** Wednesday / miércoles */
export function formatWeekday(day: LocalDate, language: AppLanguage): string {
  return format(day, language, { weekday: 'long' });
}

/** Sun 11 Oct / dom 11 oct: the day list header on days other than today. */
export function formatShortDay(day: LocalDate, language: AppLanguage): string {
  const weekday = noDots(format(day, language, { weekday: 'short' }));
  return `${weekday} ${formatDayMonth(day, language)}`;
}

/** 1 – 14 Oct: the Net balance range (always within one month). */
export function formatDayRange(from: LocalDate, to: LocalDate, language: AppLanguage): string {
  return `${dateParts(from).day} – ${formatDayMonth(to, language)}`;
}

/** Oct / oct: the account's In · Oct strip (Flow 5 C). */
export function formatMonth(day: LocalDate, language: AppLanguage): string {
  return noDots(format(day, language, { month: 'short' }));
}

/** Sep 2026 / sep 2026: a card statement's name (Flow 5 D). */
export function formatMonthYear(day: LocalDate, language: AppLanguage): string {
  return noDots(format(day, language, { month: 'short', year: 'numeric' }));
}

/** October 2026 / octubre 2026: the Insights month picker (Flow 8 B). */
export function formatMonthLong(day: LocalDate, language: AppLanguage): string {
  const text = format(day, language, { month: 'long', year: 'numeric' }).replace(' de ', ' ');
  return text.charAt(0).toUpperCase() + text.slice(1);
}

/** A day as a native picker's Date: noon in the phone's time zone, so it never shifts a day. */
export function dateOfDay(day: LocalDate): Date {
  const { year, month, day: date } = dateParts(day);
  return new Date(year, month - 1, date, 12);
}

/** A native picker's Date (phone time zone) as the day it shows. */
export function dayOfDate(value: Date): LocalDate {
  const pad = (n: number) => String(n).padStart(2, '0');
  return localDate(`${value.getFullYear()}-${pad(value.getMonth() + 1)}-${pad(value.getDate())}`);
}

/** "12:41" today, else "14 Oct 12:41" (24-hour, this iPhone's time zone): Last synced. */
export function formatMoment(at: number, today: LocalDate, language: AppLanguage): string {
  const date = new Date(at);
  const time = new Intl.DateTimeFormat(LOCALE[language], {
    hour: '2-digit',
    minute: '2-digit',
    hour12: false,
  }).format(date);
  const day = localDate(
    `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, '0')}-${String(date.getDate()).padStart(2, '0')}`,
  );
  return day === today ? time : `${formatDayMonth(day, language)} ${time}`;
}
