import { IconTile, type TileSize } from '../primitives/icon-tile';
import { categoryColors, isCategoryColor, tint, useTheme } from '../tokens';

type CategoryIconProps = {
  /** Lucide name stored on the category. */
  icon: string;
  /** Category color token key (`orange`, `slate`…). */
  color: string;
  size?: TileSize;
  /** Subcategories draw the icon in color on a light tint of it (Flow 7 list). */
  subtle?: boolean;
};

export function CategoryIcon({ icon, color, size = 'large', subtle = false }: CategoryIconProps) {
  const { colors } = useTheme();
  const fill = categoryColors[isCategoryColor(color) ? color : 'gray'];
  return subtle ? (
    <IconTile icon={icon} size={size} background={tint(fill)} color={fill} />
  ) : (
    <IconTile icon={icon} size={size} background={fill} color={colors.onColor} />
  );
}

type DirectionIconProps = {
  direction: 'out' | 'in';
  size?: TileSize;
};

/** Stands in for the category icon on uncategorized entries: ↗ money out, ↙ money in. */
export function DirectionIcon({ direction, size = 'large' }: DirectionIconProps) {
  const { colors } = useTheme();
  return direction === 'out' ? (
    <IconTile
      icon="arrow-up-right"
      size={size}
      background={colors.expenseSoft}
      color={colors.expense}
    />
  ) : (
    <IconTile
      icon="arrow-down-left"
      size={size}
      background={colors.accentSoft}
      color={colors.income}
    />
  );
}
