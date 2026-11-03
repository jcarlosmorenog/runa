import { aTransaction, mxn, usd } from '@/testing/fixtures';

import { buildTransaction, toDayEntry } from '../ledger';

import { CSV_COLUMNS, dataSetJson, inRange, plainAmount, transactionsCsv } from './export-files';

const TITLES = Object.fromEntries(CSV_COLUMNS.map((c) => [c, c])) as Record<
  (typeof CSV_COLUMNS)[number],
  string
>;

describe('Export files (Flow 9 I)', () => {
  test('amounts are plain decimals a spreadsheet reads', () => {
    expect(plainAmount(mxn(-1234.5))).toBe('-1234.50');
    expect(plainAmount(usd(18))).toBe('18.00');
  });

  test('CSV: a header, one row per entry, quoted when needed', () => {
    const expense = toDayEntry(
      aTransaction(
        buildTransaction('expense', {
          accountId: 'acc-bbva',
          categoryId: 'cat-food',
          amount: mxn(250),
        }),
        { id: 't-1', description: 'Tacos, "al pastor"' },
      ),
      {
        account: (id) => ({ id, name: 'BBVA Débito' }),
        category: (id) => ({ id, name: 'Food', icon: 'utensils', color: 'orange' }),
        schedule: () => undefined,
      },
    );
    const csv = transactionsCsv(
      [expense],
      TITLES,
      () => 'Expense',
      () => 'Cleared',
    );
    const [header, row] = csv.split('\r\n');
    expect(header).toBe(CSV_COLUMNS.join(','));
    expect(row).toBe(
      `${expense.occurredOn},Expense,Cleared,BBVA Débito,,Food,"Tacos, ""al pastor""",-250.00,MXN,,,`,
    );
  });

  test('JSON is versioned; ranges are inclusive and open-ended', () => {
    const json = JSON.parse(
      dataSetJson({
        exportedAt: '2026-11-02T12:00:00.000Z',
        baseCurrency: 'MXN',
        accounts: [],
        categories: [],
        transactions: [],
        schedules: [],
        rates: [],
      }),
    );
    expect(json).toMatchObject({ app: 'Runa', format: 1, baseCurrency: 'MXN' });
    const day = '2026-03-01' as Parameters<typeof inRange>[0];
    expect(inRange(day, { from: day, to: day })).toBe(true);
    expect(inRange(day, { from: null, to: null })).toBe(true);
    expect(inRange(day, { from: '2026-03-02' as typeof day, to: null })).toBe(false);
  });
});
