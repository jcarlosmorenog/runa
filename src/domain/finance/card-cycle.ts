import { type LocalDate, addDays, clampedDay, dateParts } from '../time';

// A card's statement cycle: cuts on `statementDay` each month (clamped to short months).

/** The cut on or before `day`. */
export function lastCut(day: LocalDate, statementDay: number): LocalDate {
  const { year, month } = dateParts(day);
  const thisMonth = clampedDay(year, month, statementDay);
  if (thisMonth <= day) return thisMonth;
  return month === 1
    ? clampedDay(year - 1, 12, statementDay)
    : clampedDay(year, month - 1, statementDay);
}

export function previousCut(cut: LocalDate, statementDay: number): LocalDate {
  return lastCut(addDays(cut, -1), statementDay);
}

export function nextCut(cut: LocalDate, statementDay: number): LocalDate {
  const { year, month } = dateParts(cut);
  return month === 12
    ? clampedDay(year + 1, 1, statementDay)
    : clampedDay(year, month + 1, statementDay);
}

/** The first `dueDay` after the cut. */
export function dueAfter(cut: LocalDate, dueDay: number): LocalDate {
  const { year, month } = dateParts(cut);
  const same = clampedDay(year, month, dueDay);
  if (same > cut) return same;
  return month === 12 ? clampedDay(year + 1, 1, dueDay) : clampedDay(year, month + 1, dueDay);
}
