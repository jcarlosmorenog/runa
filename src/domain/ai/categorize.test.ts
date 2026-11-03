import { mxn } from '@/testing/fixtures';

import { localDate } from '../time';
import {
  type LabeledEntry,
  detectRecurring,
  evaluateSuggestions,
  normalizeDescription,
  suggestFromHistory,
} from './categorize';

const entry = (
  description: string,
  categoryId: string,
  day: string,
  amount = -250,
): LabeledEntry => ({
  kind: 'expense',
  description,
  amount: mxn(amount),
  accountId: 'bbva',
  categoryId,
  occurredOn: localDate(day),
});
const input = (description: string) =>
  ({ kind: 'expense', description, amount: null, accountId: null }) as const;

describe('AI harness v1 (rules)', () => {
  test('payees match without branch numbers, accents or case', () => {
    expect(normalizeDescription('OXXO #1234 Reforma')).toBe('oxxo reforma');
    expect(normalizeDescription('Café Ñandú')).toBe('cafe nandu');
  });

  test('same description → its categories by share; a first-word match is weaker', () => {
    const history = [
      entry('Tacos El Güero', 'food', '2026-10-01'),
      entry('tacos el guero', 'food', '2026-10-03'),
      entry('Tacos El Güero', 'fun', '2026-10-04'),
      entry('Uber trip', 'transport', '2026-10-02'),
    ];
    expect(suggestFromHistory(history, input('TACOS EL GÜERO'))).toEqual([
      { categoryId: 'food', confidence: 0.67, source: 'rule', modelVersion: 'rules-1' },
      { categoryId: 'fun', confidence: 0.33, source: 'rule', modelVersion: 'rules-1' },
    ]);
    expect(suggestFromHistory(history, input('Uber Eats'))).toEqual([
      { categoryId: 'transport', confidence: 0.6, source: 'rule', modelVersion: 'rules-1' },
    ]);
    expect(suggestFromHistory(history, input('Netflix'))).toEqual([]);
    expect(suggestFromHistory(history, { ...input('Uber trip'), kind: 'income' })).toEqual([]);
  });

  test('recurring: same payee monthly within ±5 %; not when the amount or gap wanders', () => {
    const spotify = [
      entry('Spotify', 'services', '2026-07-15', -199),
      entry('Spotify', 'services', '2026-08-15', -199),
      entry('SPOTIFY', 'services', '2026-09-14', -205),
    ];
    const gym = [
      entry('Gym', 'health', '2026-07-01', -500),
      entry('Gym', 'health', '2026-08-01', -900),
      entry('Gym', 'health', '2026-09-01', -500),
    ];
    const weekly = [
      entry('Cleaning', 'home', '2026-09-01', -500),
      entry('Cleaning', 'home', '2026-09-08', -500),
      entry('Cleaning', 'home', '2026-09-15', -500),
    ];
    expect(detectRecurring([...spotify, ...gym, ...weekly])).toEqual([
      {
        description: 'SPOTIFY',
        categoryId: 'services',
        accountId: 'bbva',
        amount: mxn(-199),
        occurrences: 3,
        lastOn: '2026-09-14',
        nextOn: '2026-10-15',
      },
    ]);
  });

  test('eval: accuracy and top-3 replaying history in order', () => {
    const golden = [
      entry('Tacos', 'food', '2026-10-01'),
      entry('Tacos', 'food', '2026-10-02'),
      entry('Tacos', 'fun', '2026-10-03'),
      entry('Tacos', 'food', '2026-10-04'),
    ];
    expect(
      evaluateSuggestions(golden, (draft, before) => suggestFromHistory(before, draft)),
    ).toEqual({ total: 4, accuracy: 0.5, top3: 0.5, covered: 0.75 });
  });
});
