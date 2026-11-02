import { type DatedRate, assertManualRate } from '@/domain/finance';
import type { FxRateWriter, LocalCalendar, RateKey } from '@/domain/ports';

export type ManualRatesDeps = { rates: FxRateWriter; calendar: LocalCalendar };

/** Flow 9 C · + Add rate: replaces Banxico for that day in conversions, never an exchange's rate. */
export async function addManualRate(
  deps: ManualRatesDeps,
  rate: Omit<DatedRate, 'source'>,
): Promise<DatedRate> {
  const manual: DatedRate = { ...rate, source: 'manual' };
  assertManualRate(manual, deps.calendar.today());
  await deps.rates.saveRate(manual);
  return manual;
}

/** Swipe to delete: Banxico's rate for that day (if any) applies again. */
export async function deleteManualRate(
  deps: ManualRatesDeps,
  key: Omit<RateKey, 'source'>,
): Promise<void> {
  await deps.rates.deleteRate({ ...key, source: 'manual' });
}
