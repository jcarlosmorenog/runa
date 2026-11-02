import { currency, money } from '../money';
import { localDate } from '../time';
import { confirmDate, daysAway, dueState, seriesProgress } from './due';
import type { Schedule } from './schedule';

const TODAY = localDate('2026-10-15');

const rent = (end: Schedule['end'], nextIndex: number | null): Schedule => ({
  id: 'sch',
  recurrence: { frequency: 'monthly' },
  startOn: localDate('2026-01-15'),
  end,
  amountVaries: false,
  template: {
    change: {
      kind: 'expense',
      accountId: 'a',
      categoryId: 'c',
      amount: money(1, currency('MXN')),
    },
    description: 'Rent',
  },
  nextIndex,
  loanAccountId: null,
});

const occ = (id: string, day: string, status: 'scheduled' | 'cleared' | 'void') => ({
  id,
  occurredOn: localDate(day),
  status,
});

describe('due state (Flow 4)', () => {
  test('scheduled · due · overdue, and the date a confirm saves', () => {
    expect(dueState(localDate('2026-10-20'), TODAY)).toBe('scheduled');
    expect(dueState(TODAY, TODAY)).toBe('due');
    expect(dueState(localDate('2026-10-12'), TODAY)).toBe('overdue');
    expect(daysAway(localDate('2026-10-12'), TODAY)).toBe(3);
    expect(daysAway(localDate('2026-10-20'), TODAY)).toBe(5);
    expect(confirmDate(localDate('2026-10-20'), TODAY)).toBe(TODAY);
    expect(confirmDate(localDate('2026-10-12'), TODAY)).toBe('2026-10-12');
  });
});

describe('seriesProgress', () => {
  const history = [
    occ('sep', '2026-09-15', 'cleared'),
    occ('oct', '2026-10-15', 'scheduled'),
    occ('nov', '2026-11-15', 'scheduled'),
    occ('dec', '2026-12-15', 'scheduled'),
  ];

  test('12 times, all created: what is left after this one', () => {
    expect(seriesProgress(rent({ kind: 'after', times: 12 }, null), history, 'oct')).toEqual({
      left: 2,
      total: 12,
      next: '2026-11-15',
    });
  });

  test('not all created yet: the rest count too', () => {
    expect(seriesProgress(rent({ kind: 'after', times: 12 }, 11), history, 'oct')).toMatchObject({
      left: 3,
    });
  });

  test('a skipped one is used up', () => {
    const skipped = history.map((o) => (o.id === 'nov' ? { ...o, status: 'void' as const } : o));
    expect(seriesProgress(rent({ kind: 'after', times: 12 }, null), skipped, 'oct')).toEqual({
      left: 1,
      total: 12,
      next: '2026-12-15',
    });
  });

  test('no end date', () => {
    expect(seriesProgress(rent({ kind: 'never' }, 12), history, 'dec')).toEqual({
      left: null,
      total: null,
      next: '2027-01-15',
    });
  });
});
