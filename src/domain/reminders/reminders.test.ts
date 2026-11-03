import { mxn } from '@/testing/fixtures';

import { localDate } from '../time';
import { DEFAULT_REMINDERS, MAX_REMINDERS, planReminders } from './reminders';

const TODAY = localDate('2026-10-21');
const base = {
  settings: DEFAULT_REMINDERS,
  due: [],
  cards: [],
  today: TODAY,
  nowMinutes: 8 * 60,
  hideAmounts: false,
};

describe('Reminders (Flow 9 F)', () => {
  test('due today at 9:00; nothing in the past or already past its time today', () => {
    const due = [
      { id: 'rent', name: 'Rent', amount: mxn(-18000), dueOn: TODAY },
      { id: 'old', name: 'Gym', amount: mxn(-500), dueOn: localDate('2026-10-20') },
    ];
    expect(planReminders({ ...base, due })).toEqual([
      {
        id: 'due:rent',
        day: TODAY,
        time: { hours: 9, minutes: 0 },
        kind: 'due_today',
        name: 'Rent',
        amount: mxn(-18000),
        daysLeft: 0,
        url: '/review',
      },
    ]);
    expect(planReminders({ ...base, due, nowMinutes: 9 * 60 + 1 })).toEqual([]);
  });

  test('card: 3 days before and on the due day; a paid statement gets none', () => {
    const cards = [
      { accountId: 'oro', name: 'BBVA Oro', toPay: mxn(9320), dueOn: localDate('2026-10-28') },
      { accountId: 'paid', name: 'Nu', toPay: mxn(0), dueOn: localDate('2026-10-28') },
    ];
    const plan = planReminders({ ...base, cards });
    expect(plan.map((r) => [r.kind, r.day, r.daysLeft])).toEqual([
      ['card_due', '2026-10-25', 3],
      ['card_due_today', '2026-10-28', 0],
    ]);
    expect(plan[0]?.url).toBe('/accounts/oro');
  });

  test('Hide amounts drops the amount; switched off kinds plan nothing; capped', () => {
    const due = Array.from({ length: 80 }, (_, i) => ({
      id: `d${i}`,
      name: 'X',
      amount: mxn(-1),
      dueOn: localDate(`2026-11-${String((i % 28) + 1).padStart(2, '0')}`),
    }));
    const hidden = planReminders({ ...base, due, hideAmounts: true });
    expect(hidden).toHaveLength(MAX_REMINDERS);
    expect(hidden.every((r) => r.amount === null)).toBe(true);
    const off = {
      dueDay: { ...DEFAULT_REMINDERS.dueDay, enabled: false },
      card: { ...DEFAULT_REMINDERS.card, enabled: false },
    };
    expect(planReminders({ ...base, due, settings: off })).toEqual([]);
  });
});
