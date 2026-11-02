import { useServices } from '@/di';
import type { Query, SeriesView } from '@/domain/ports';
import { useObservable } from '@/shared/use-observable';

const NO_SERIES: Query<null> = { get: async () => null, observe: () => () => {} };

/** The series an entry belongs to, live; null when it has none (or it was deleted). */
export function useSeries(scheduleId: string | null | undefined): SeriesView | null | undefined {
  const { ledger } = useServices();
  return useObservable(scheduleId ? ledger.series(scheduleId) : NO_SERIES);
}
