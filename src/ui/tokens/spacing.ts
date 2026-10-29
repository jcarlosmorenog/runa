// Spacing and corner radii from Runa_v1.pen (points).

export const spacing = {
  xxs: 2,
  xs: 4,
  sm: 6,
  md: 8,
  lg: 10,
  xl: 12,
  xxl: 14,
  /** Screen and row side padding. */
  gutter: 16,
} as const;

export const radius = {
  badge: 5,
  /** Account tile inside a picker field (24 pt), currency chip. */
  tileTiny: 7,
  /** Subcategory icon tile (28 pt). */
  tileSmall: 8,
  /** Category list icon tile (32 pt). */
  tileMedium: 9,
  /** Day list icon tile (36 pt). */
  tile: 10,
  field: 12,
  button: 13,
  list: 16,
  card: 18,
  toast: 22,
  pill: 999,
} as const;

/** Icon tile sizes; the glyph inside is about half the tile. */
export const tileSize = { micro: 18, tiny: 24, small: 28, medium: 32, large: 36 } as const;

/** Minimum touch target (Apple HIG). */
export const MIN_TOUCH_TARGET = 44;
