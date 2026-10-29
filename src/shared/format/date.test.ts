import { localDate } from '@/domain/time';

import { formatDay, formatDayMonth, formatDayRange, formatShortDay, formatWeekday } from './date';

const day = localDate('2026-10-14');

describe('date formatting (Flow 2: day first)', () => {
  test('en', () => {
    expect(formatDay(day, 'en')).toBe('14 Oct 2026');
    expect(formatDayMonth(day, 'en')).toBe('14 Oct');
    expect(formatWeekday(day, 'en')).toBe('Wednesday');
    expect(formatDayRange(localDate('2026-10-01'), day, 'en')).toBe('1 – 14 Oct');
    expect(formatShortDay(localDate('2026-10-11'), 'en')).toBe('Sun 11 Oct');
  });

  test('es-MX', () => {
    expect(formatDay(day, 'es-MX')).toBe('14 oct 2026');
    expect(formatWeekday(day, 'es-MX')).toBe('miércoles');
    expect(formatDayRange(localDate('2026-10-01'), day, 'es-MX')).toBe('1 – 14 oct');
    expect(formatShortDay(localDate('2026-10-11'), 'es-MX')).toBe('dom 11 oct');
  });
});
