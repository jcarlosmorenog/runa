import { addDays, dateParts, firstOfMonth, localDate, weekStart } from './local-date';

describe('localDate', () => {
  test.each(['2026-10-05', '2028-02-29', '2026-12-31'])('accepts %s', (value) => {
    expect(localDate(value)).toBe(value);
  });

  test.each(['2026-02-29', '2026-13-01', '2026-10-32', '2026-1-5', '05/10/2026', ''])(
    'rejects %p',
    (value) => {
      expect(() => localDate(value)).toThrow(expect.objectContaining({ code: 'invalid_date' }));
    },
  );
});

describe('date arithmetic', () => {
  test('weekStart is the Monday on or before the day', () => {
    expect(weekStart(localDate('2026-11-03'))).toBe('2026-11-02');
    expect(weekStart(localDate('2026-11-02'))).toBe('2026-11-02');
    expect(weekStart(localDate('2026-11-01'))).toBe('2026-10-26');
  });

  test('addDays crosses months, years and leap days', () => {
    expect(addDays(localDate('2026-10-31'), 1)).toBe('2026-11-01');
    expect(addDays(localDate('2026-01-01'), -1)).toBe('2025-12-31');
    expect(addDays(localDate('2028-02-28'), 1)).toBe('2028-02-29');
  });

  test('firstOfMonth and dateParts', () => {
    expect(firstOfMonth(localDate('2026-10-14'))).toBe('2026-10-01');
    expect(dateParts(localDate('2026-10-14'))).toEqual({ year: 2026, month: 10, day: 14 });
  });
});
