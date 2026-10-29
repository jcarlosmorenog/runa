import { SEED_CATEGORIES } from '@/domain/categories';
import { isCategoryColor, isIconName } from '@/ui';

// Lives in testing/: domain/ may not import ui/, and ui/ may only import domain types.
describe('seed categories', () => {
  test.each(SEED_CATEGORIES.map((c) => [c.key, c.icon]))('%s draws the icon %s', (_, icon) => {
    expect(isIconName(icon)).toBe(true);
  });

  test.each(SEED_CATEGORIES.map((c) => [c.key, c.color]))('%s uses the color %s', (_, color) => {
    expect(isCategoryColor(color)).toBe(true);
  });
});
