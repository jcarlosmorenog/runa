import { localDate } from '@/domain/time';
import { FakeCalendar } from '@/testing/fakes/fake-calendar';
import { ACCOUNTS, CATEGORIES, mxn } from '@/testing/fixtures';
import { createTestServices } from '@/testing/test-services';

const TODAY = localDate('2026-10-14');

async function withHistory() {
  const services = await createTestServices({ calendar: new FakeCalendar(TODAY) });
  const spend = (
    description: string,
    day: string,
    categoryId: string = CATEGORIES.food,
    amount = 250,
  ) =>
    services.recordEntry({
      kind: 'expense',
      accountId: ACCOUNTS.bbva,
      categoryId,
      amount: mxn(amount),
      day: localDate(day),
      description,
    });
  await spend('Tacos El Güero', '2026-10-01');
  await spend('tacos el guero', '2026-10-02');
  await spend('Spotify', '2026-07-15', CATEGORIES.fees, 199);
  await spend('Spotify', '2026-08-15', CATEGORIES.fees, 199);
  await spend('Spotify', '2026-09-14', CATEGORIES.fees, 199);
  return { services, spend };
}

const draft = (description: string) =>
  ({ kind: 'expense', description, amount: null, accountId: ACCOUNTS.bbva }) as const;

describe('AI harness v1', () => {
  test('suggests from history; nothing when AI is off', async () => {
    const { services } = await withHistory();
    expect(await services.suggestCategory(draft('TACOS EL GÜERO'))).toEqual([
      { categoryId: CATEGORIES.food, confidence: 1, source: 'rule', modelVersion: 'rules-1' },
    ]);
    await services.setAiSuggestions(false);
    expect(await services.suggestCategory(draft('Tacos el Güero'))).toEqual([]);
  });

  test('a kept suggestion is stored as rule + confidence; a changed one is logged', async () => {
    const { services } = await withHistory();
    const [suggestion] = await services.suggestCategory(draft('Tacos el Güero'));
    const kept = await services.recordEntry({
      kind: 'expense',
      accountId: ACCOUNTS.bbva,
      categoryId: CATEGORIES.food,
      amount: mxn(90),
      day: TODAY,
      description: 'Tacos el Güero',
      suggestion,
    });
    expect(kept.categorization).toEqual({ source: 'rule', confidence: 1, modelVersion: 'rules-1' });

    const changed = await services.recordEntry({
      kind: 'expense',
      accountId: ACCOUNTS.bbva,
      categoryId: CATEGORIES.fees,
      amount: mxn(90),
      day: TODAY,
      description: 'Tacos el Güero',
      suggestion,
    });
    expect(changed.categorization).toEqual({
      source: 'user',
      confidence: null,
      modelVersion: null,
    });
    expect(await services.exportGoldenSet()).toMatchObject({ corrections: 1 });
  });

  test('Query API: balances, transactions, month summary, upcoming, recurring', async () => {
    const { services, spend } = await withHistory();
    await spend('Rent', '2026-10-20', CATEGORIES.food, 1800); // scheduled
    const api = services.queryApi;
    const balances = await api.balances(TODAY);
    expect(balances.accounts.find((a) => a.id === ACCOUNTS.bbva)?.balance).toEqual(mxn(-1097));
    expect(
      (await api.transactions({ from: localDate('2026-10-01'), to: TODAY, text: 'tacos' })).length,
    ).toBe(2);
    expect((await api.monthlySummary(TODAY)).totals.expenses).toEqual(mxn(500));
    expect((await api.upcoming(3)).items).toEqual([]);
    expect(await api.upcoming(7)).toMatchObject({ setAside: mxn(1800), approximate: false });
    expect(await api.recurring()).toMatchObject([
      { description: 'Spotify', amount: mxn(-199), nextOn: '2026-10-15', occurrences: 3 },
    ]);
  });

  test('eval: the rules replayed over the labeled history', async () => {
    const { services } = await withHistory();
    expect(await services.evaluateRules()).toEqual({
      total: 5,
      accuracy: 0.6,
      top3: 0.6,
      covered: 0.6,
    });
  });
});
