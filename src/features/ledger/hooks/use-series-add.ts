import type { LedgerChange } from '@/domain/ledger';
import { MAX_TIMES, occurrences } from '@/domain/schedules';
import { useServices } from '@/di';
import { formatDayMonth } from '@/shared/format';
import { useT } from '@/shared/i18n';
import { repeatLabel, repeatSummary } from '@/shared/repeat-copy';

import { useLedgerStore } from '../state/ledger-store';
import { useEntryFeedback } from './use-entry-feedback';
import { useLedgerDay } from './use-ledger-day';

/** Quick add's Repeat chip, its note, and Add for a series (Flow 4 D). */
export function useSeriesAdd() {
  const services = useServices();
  const { t, language } = useT();
  const feedback = useEntryFeedback();
  const { day, isFuture } = useLedgerDay();
  const repeat = useLedgerStore((s) => s.repeat);

  const label = repeat ? repeatLabel(t, language, repeat.recurrence, day) : null;
  const total =
    repeat && repeat.end.kind !== 'never'
      ? occurrences(day, repeat.recurrence, repeat.end, { limit: MAX_TIMES }).length
      : null;
  const note =
    !repeat || !label
      ? null
      : isFuture
        ? t('repeat.willSchedule', { date: formatDayMonth(day, language), label })
        : total === null
          ? t('repeat.addsNowNoEnd', { label })
          : t('repeat.addsNow', { count: total - 1 });

  return {
    repeat,
    chip: repeat
      ? t('repeat.chip', {
          summary: repeatSummary(t, language, repeat.recurrence, repeat.end, day),
        })
      : t('repeat.chipNever'),
    note,
    /** Records the series; `title` names it in the toast. True when saved. */
    async add(change: LedgerChange, description: string, title: string): Promise<boolean> {
      if (!repeat) return false;
      try {
        const { schedule, posted, scheduled } = await services.recordSeries({
          change,
          description,
          day,
          repeat,
        });
        feedback.savedSeries(
          t(posted ? 'repeat.seriesAdded' : 'repeat.seriesScheduled', { title, count: scheduled }),
          schedule.id,
        );
        return true;
      } catch {
        feedback.failed();
        return false;
      }
    },
  };
}
