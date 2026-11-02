import { localDate } from '../time';
import { clampsInShortMonths, occurrences } from './recurrence';

const day = localDate;
const dates = (list: { date: string }[]) => list.map((o) => o.date);

describe('recurrence (Flow 4 D)', () => {
  test('monthly on the 15th, 12 times: last on 15 Sep 2027', () => {
    const list = occurrences(
      day('2026-10-15'),
      { frequency: 'monthly' },
      { kind: 'after', times: 12 },
    );
    expect(list).toHaveLength(12);
    expect(dates(list).slice(0, 3)).toEqual(['2026-10-15', '2026-11-15', '2026-12-15']);
    expect(list.at(-1)!.date).toBe('2027-09-15');
  });

  test('monthly on the 31st uses the last day of shorter months, keeping the 31st after', () => {
    const list = occurrences(
      day('2026-10-31'),
      { frequency: 'monthly' },
      { kind: 'never' },
      { limit: 5 },
    );
    expect(dates(list)).toEqual([
      '2026-10-31',
      '2026-11-30',
      '2026-12-31',
      '2027-01-31',
      '2027-02-28',
    ]);
    expect(clampsInShortMonths(day('2026-10-31'), { frequency: 'monthly' })).toBe(true);
    expect(clampsInShortMonths(day('2026-10-15'), { frequency: 'monthly' })).toBe(false);
  });

  test('twice a month: the 15th and the last day (quincena)', () => {
    const list = occurrences(
      day('2026-10-15'),
      { frequency: 'semimonthly' },
      { kind: 'never' },
      { limit: 5 },
    );
    expect(dates(list)).toEqual([
      '2026-10-15',
      '2026-10-31',
      '2026-11-15',
      '2026-11-30',
      '2026-12-15',
    ]);
    const late = occurrences(
      day('2027-02-20'),
      { frequency: 'semimonthly' },
      { kind: 'never' },
      { limit: 2 },
    );
    expect(dates(late)).toEqual(['2027-02-28', '2027-03-15']);
  });

  test('weekly, every 2 weeks, yearly and custom every 2 months', () => {
    const start = day('2026-10-15');
    const first = (r: Parameters<typeof occurrences>[1]) =>
      dates(occurrences(start, r, { kind: 'never' }, { limit: 3 }));
    expect(first({ frequency: 'weekly' })).toEqual(['2026-10-15', '2026-10-22', '2026-10-29']);
    expect(first({ frequency: 'biweekly' })).toEqual(['2026-10-15', '2026-10-29', '2026-11-12']);
    expect(first({ frequency: 'yearly' })).toEqual(['2026-10-15', '2027-10-15', '2028-10-15']);
    expect(first({ frequency: 'custom', every: 2, unit: 'months' })).toEqual([
      '2026-10-15',
      '2026-12-15',
      '2027-02-15',
    ]);
  });

  test('ends on a date; stops at `through`; continues from an index', () => {
    const r = { frequency: 'monthly' } as const;
    expect(
      dates(occurrences(day('2026-10-15'), r, { kind: 'on', date: day('2027-01-14') })),
    ).toEqual(['2026-10-15', '2026-11-15', '2026-12-15']);
    expect(
      dates(
        occurrences(
          day('2026-10-15'),
          r,
          { kind: 'never' },
          { fromIndex: 2, through: day('2027-02-01') },
        ),
      ),
    ).toEqual(['2026-12-15', '2027-01-15']);
  });
});
