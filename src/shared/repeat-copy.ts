import type { Recurrence, SeriesEnd } from '@/domain/schedules';
import { type LocalDate, dateParts } from '@/domain/time';

import { formatDay, formatDayMonth, formatWeekday } from './format';
import type { AppLanguage, useT } from './i18n';

type Translate = ReturnType<typeof useT>['t'];

/** 1st, 2nd, 3rd, 15th (en). */
function ordinal(n: number): string {
  const tens = n % 100;
  if (tens >= 11 && tens <= 13) return `${n}th`;
  return `${n}${['th', 'st', 'nd', 'rd'][n % 10] ?? 'th'}`;
}

function values(start: LocalDate, language: AppLanguage) {
  const day = dateParts(start).day;
  return {
    weekday: formatWeekday(start, language),
    ordinal: ordinal(day),
    day,
    date: formatDayMonth(start, language),
  };
}

/** The repeat editor's hint next to each frequency, from the start day (Flow 4 D). */
export function repeatHint(
  t: Translate,
  language: AppLanguage,
  frequency: Recurrence['frequency'],
  start: LocalDate,
): string {
  const v = values(start, language);
  switch (frequency) {
    case 'weekly':
    case 'biweekly':
      return t('repeat.weekdayHint', v);
    case 'semimonthly':
      return t('repeat.semimonthlyHint');
    case 'monthly':
      return t('repeat.monthlyHint', v);
    case 'yearly':
      return t('repeat.yearlyHint', v);
    case 'custom':
      return t('repeat.customHint');
  }
}

/** "Monthly on the 15th", "Every 2 months". */
export function repeatLabel(
  t: Translate,
  language: AppLanguage,
  recurrence: Recurrence,
  start: LocalDate,
): string {
  if (recurrence.frequency === 'custom') {
    return t(`repeat.label.custom_${recurrence.unit}`, { count: recurrence.every });
  }
  return t(`repeat.label.${recurrence.frequency}`, values(start, language));
}

/** The cadence badge on a series' rows: ↻ Monthly (Flow 4 E). */
export function repeatBadge(t: Translate, recurrence: Recurrence): string {
  if (recurrence.frequency === 'custom') {
    return t(`repeat.badge.custom_${recurrence.unit}`, { count: recurrence.every });
  }
  return t(`repeat.badge.${recurrence.frequency}`);
}

/** The Repeat chip in quick add: "Monthly on the 15th · 12 times". */
export function repeatSummary(
  t: Translate,
  language: AppLanguage,
  recurrence: Recurrence,
  end: SeriesEnd,
  start: LocalDate,
): string {
  const label = repeatLabel(t, language, recurrence, start);
  if (end.kind === 'after') return `${label} · ${t('repeat.timesShort', { count: end.times })}`;
  if (end.kind === 'on')
    return `${label} · ${t('repeat.summaryUntil', { date: formatDay(end.date, language) })}`;
  return label;
}
