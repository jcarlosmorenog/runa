import { CSV_COLUMNS } from '@/domain/export';
import { buildTransaction } from '@/domain/ledger';
import { localDate } from '@/domain/time';
import { FakeCalendar } from '@/testing/fakes/fake-calendar';
import { FakeClock } from '@/testing/fakes/fake-clock';
import { FakeDeviceAuth } from '@/testing/fakes/fake-device-auth';
import { FakeFileExporter } from '@/testing/fakes/fake-file-exporter';
import {
  ACCOUNTS,
  CATEGORIES,
  SCENARIO_ACCOUNTS,
  SCENARIO_CATEGORIES,
  aTransaction,
  mxn,
} from '@/testing/fixtures';
import { createSqliteTestRepositories } from '@/testing/sqlite-test-database';

import { type CsvCopy, buildExport, exportData, exportPreview } from './export-data';

const TODAY = localDate('2026-10-21');
const COPY: CsvCopy = {
  titles: Object.fromEntries(CSV_COLUMNS.map((c) => [c, c])) as CsvCopy['titles'],
  type: (entry) => entry.kind,
  status: (entry) => entry.status,
};

/** Food 250 on 5 Oct 2026 and salary 22,000 on 15 Dec 2025, both on BBVA. */
async function setup() {
  const repos = createSqliteTestRepositories();
  for (const a of SCENARIO_ACCOUNTS) await repos.accounts.saveAccount(a);
  for (const c of SCENARIO_CATEGORIES) await repos.categories.saveCategory(c);
  await repos.transactions.saveTransaction(
    aTransaction(
      buildTransaction('expense', {
        accountId: ACCOUNTS.bbva,
        categoryId: CATEGORIES.food,
        amount: mxn(250),
      }),
      { id: 't-food', description: 'Tacos' },
    ),
  );
  await repos.transactions.saveTransaction(
    aTransaction(
      buildTransaction('income', {
        accountId: ACCOUNTS.bbva,
        categoryId: CATEGORIES.salary,
        amount: mxn(22000),
      }),
      {
        id: 't-salary',
        occurredOn: localDate('2025-12-15'),
        occurredAt: Date.UTC(2025, 11, 15, 18),
      },
    ),
  );
  return {
    ...repos,
    calendar: new FakeCalendar(TODAY),
    clock: new FakeClock(Date.UTC(2026, 9, 21, 18)),
  };
}

describe('Export (Flow 9 I)', () => {
  test('CSV, all time: a row per entry, oldest first, named by today', async () => {
    const deps = await setup();
    const file = await buildExport(deps, { format: 'csv', range: { kind: 'all' }, copy: COPY });
    expect(file).toMatchObject({ name: 'runa-2026-10-21.csv', mimeType: 'text/csv' });
    const rows = file.content.trim().split('\r\n');
    expect(rows).toHaveLength(3);
    expect(rows[1]).toContain('2025-12-15,income,cleared');
    expect(rows[2]).toContain('-250.00,MXN');
  });

  test('This year and Custom keep only their days; the preview counts them', async () => {
    const deps = await setup();
    const year = await buildExport(deps, { format: 'csv', range: { kind: 'year' }, copy: COPY });
    expect(year.content.trim().split('\r\n')).toHaveLength(2);
    const custom = await buildExport(deps, {
      format: 'csv',
      range: { kind: 'custom', from: localDate('2025-12-01'), to: localDate('2025-12-31') },
      copy: COPY,
    });
    expect(custom.content).toContain('2025-12-15');
    expect(custom.content).not.toContain('Tacos');
    expect(await exportPreview(deps, 'csv', { kind: 'all' })).toEqual({
      name: 'runa-2026-10-21.csv',
      entries: 2,
      accounts: 1,
      currencies: ['MXN'],
      firstDay: localDate('2025-12-15'),
    });
  });

  test('JSON: everything, versioned', async () => {
    const deps = await setup();
    const file = await buildExport(deps, { format: 'json', range: { kind: 'all' } });
    const data = JSON.parse(file.content);
    expect(data).toMatchObject({
      app: 'Runa',
      format: 1,
      baseCurrency: 'MXN',
      exportedAt: '2026-10-21T18:00:00.000Z',
    });
    expect(data.transactions).toHaveLength(2);
    expect(data.accounts).toHaveLength(SCENARIO_ACCOUNTS.length);
  });

  test('always asks Face ID first; a cancel shares nothing', async () => {
    const deviceAuth = new FakeDeviceAuth('face_id', 'cancelled');
    const files = new FakeFileExporter();
    const deps = { ...(await setup()), deviceAuth, files };
    const input = { format: 'json', range: { kind: 'all' } } as const;
    const prompt = { message: '', fallback: '', cancel: '' };
    expect(await exportData(deps, input, prompt)).toBe('cancelled');
    expect(files.shared).toHaveLength(0);
    deviceAuth.next = 'success';
    expect(await exportData(deps, input, prompt)).toBe('shared');
    expect(files.shared[0]?.name).toBe('runa-2026-10-21.json');
  });
});
