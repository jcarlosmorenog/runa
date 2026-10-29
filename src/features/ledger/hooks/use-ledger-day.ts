import { useServices } from '@/di';
import { addDays } from '@/domain/time';

import { useLedgerStore } from '../state/ledger-store';

/** The navigator's day: today unless the user moved, plus the ‹ › and Today actions. */
export function useLedgerDay() {
  const { calendar } = useServices();
  const selectedDay = useLedgerStore((s) => s.selectedDay);
  const selectDay = useLedgerStore((s) => s.selectDay);

  const today = calendar.today();
  const day = selectedDay ?? today;
  const go = (offset: number) => {
    const next = addDays(day, offset);
    selectDay(next === today ? null : next);
  };

  return {
    day,
    today,
    isToday: day === today,
    isFuture: day > today,
    previous: () => go(-1),
    next: () => go(1),
    backToToday: () => selectDay(null),
  };
}
