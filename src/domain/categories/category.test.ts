import { categoryName, categoryNameKey } from './category';
import { SEED_CATEGORIES } from './seed';

describe('categoryName (Flow 7 B)', () => {
  test('trims surrounding spaces', () => {
    expect(categoryName('  Food ')).toBe('Food');
  });

  test.each(['', '   '])('rejects an empty name %p', (name) => {
    expect(() => categoryName(name)).toThrow(expect.objectContaining({ code: 'invalid_name' }));
  });

  test('allows 30 characters, rejects 31', () => {
    expect(categoryName('a'.repeat(30))).toHaveLength(30);
    expect(() => categoryName('a'.repeat(31))).toThrow(
      expect.objectContaining({ code: 'invalid_name' }),
    );
  });

  test('counts characters, not UTF-16 units', () => {
    expect(categoryName('🍔'.repeat(30))).toBe('🍔'.repeat(30));
  });
});

describe('categoryNameKey (R9 uniqueness)', () => {
  test('ignores case and surrounding spaces, including accented letters', () => {
    expect(categoryNameKey('  COMISIÓN ')).toBe(categoryNameKey('comisión'));
  });

  test('treats composed and decomposed accents as the same name', () => {
    expect(categoryNameKey('Café')).toBe(categoryNameKey('Café'));
  });

  test('keeps accents significant', () => {
    expect(categoryNameKey('Comision')).not.toBe(categoryNameKey('Comisión'));
  });
});

describe('SEED_CATEGORIES (R11)', () => {
  test('names are unique in each language and valid', () => {
    for (const language of ['en', 'es-MX'] as const) {
      const keys = SEED_CATEGORIES.map((s) => categoryNameKey(categoryName(s.names[language])));
      expect(new Set(keys).size).toBe(keys.length);
    }
  });

  test('subcategories follow their parent, one level, same type, never movements', () => {
    SEED_CATEGORIES.forEach((seed, index) => {
      if (!seed.parentKey) return;
      const parentIndex = SEED_CATEGORIES.findIndex((s) => s.key === seed.parentKey);
      const parent = SEED_CATEGORIES[parentIndex];
      expect(parentIndex).toBeGreaterThanOrEqual(0);
      expect(parentIndex).toBeLessThan(index);
      expect(parent?.parentKey).toBeUndefined();
      expect(parent?.type).toBe(seed.type);
      expect(seed.type).not.toBe('movement');
    });
  });

  test('includes exactly the three built-ins', () => {
    expect(SEED_CATEGORIES.flatMap((s) => (s.builtIn ? [s.builtIn] : []))).toEqual([
      'fees',
      'interest',
      'balance_adjustment',
    ]);
  });
});
