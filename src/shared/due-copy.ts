import { type DueState, daysAway, dueState } from '@/domain/schedules';
import type { LocalDate } from '@/domain/time';

import { formatDayMonth } from './format';
import type { AppLanguage, useT } from './i18n';

type Translate = ReturnType<typeof useT>['t'];

/** Badge tone per state: due uses the accent, overdue red, early gray (Flow 4 B mock fixes). */
export const DUE_TONE = { due: 'success', overdue: 'expense', scheduled: 'neutral' } as const;

/** A row's status badge (Flow 4 E): Scheduled · Due · Overdue. */
export function dueBadge(t: Translate, state: DueState): string {
  return state === 'scheduled' ? t('ledger.scheduled') : t(`ledger.${state}`);
}

/** The Confirm sheet's pill: Due today · 15 Oct / Overdue · 3 days · 12 Oct / Scheduled · in 5 days · 20 Oct. */
export function duePill(t: Translate, language: AppLanguage, day: LocalDate, today: LocalDate) {
  const state = dueState(day, today);
  const date = formatDayMonth(day, language);
  const count = daysAway(day, today);
  const label =
    state === 'due'
      ? t('confirm.dueToday', { date })
      : t(state === 'overdue' ? 'confirm.overdue' : 'confirm.early', { count, date });
  return { state, label };
}

/** The Review list's due line: Due today / Overdue · 3 days, 12 Oct. */
export function dueLine(t: Translate, language: AppLanguage, day: LocalDate, today: LocalDate) {
  return day < today
    ? t('review.overdueLine', { count: daysAway(day, today), date: formatDayMonth(day, language) })
    : t('review.dueToday');
}

/** Confirming last month's entry changes last month's totals; the toast says so (Flow 4 rules). */
export function lastMonthNote(
  t: Translate,
  language: AppLanguage,
  day: LocalDate,
  today: LocalDate,
): string | null {
  return day.slice(0, 7) < today.slice(0, 7)
    ? t('confirm.lastMonth', { date: formatDayMonth(day, language) })
    : null;
}
