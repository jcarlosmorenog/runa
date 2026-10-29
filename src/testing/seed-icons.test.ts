import { SEED_CATEGORIES } from '@/domain/categories';

// Lives in testing/: domain/ may not import lucide-react-native, and ui/ may only import domain types.
describe('seed category icons', () => {
  test.each(SEED_CATEGORIES.map((c) => [c.key, c.icon]))(
    '%s uses the Lucide icon %s',
    (_, icon) => {
      expect(() => require.resolve(`lucide-react-native/icons/${icon}`)).not.toThrow();
    },
  );
});
