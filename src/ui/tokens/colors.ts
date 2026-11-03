// Values from design/Runa_v1.pen: light = the file's variables, dark = the "QA · Dark mode" screens.

export type ColorScheme = 'light' | 'dark';

const light = {
  screenBg: '#F2F2F7',
  surface: '#FFFFFF',
  textPrimary: '#1C1C1E',
  textSecondary: '#8E8E93',
  textTertiary: '#C7C7CC',
  border: '#E5E5EA',
  fieldBg: '#F2F2F7',
  income: '#2BA84A',
  expense: '#FF3B30',
  accent: '#1C7C3F',
  accentSoft: '#E8F4EC',
  /** Text and icons drawn on a colored tile or the accent. */
  onColor: '#FFFFFF',
  /** Tile behind the direction arrow of an uncategorized expense. */
  expenseSoft: '#FDECEA',
  /** Not synced dot, Uncategorized row. */
  warning: '#E8890C',
  /** Exchange rate pill (Flow 3 C). */
  rateBg: '#E6F6F4',
  rateText: '#0B6B60',
  rateTag: '#0F9E8E',
  /** Amber notes (rate far from Banxico, overpaying). */
  warningSoft: '#FFF4E5',
  warningText: '#9A5207',
  toastBg: '#1C1C1E',
  toastText: '#FFFFFF',
  toastIcon: '#4ADE80',
  toastAction: '#86EFAC',
  toastActionBg: '#FFFFFF1F',
  shadow: '#00000033',
  /** Insights assets bar (Flow 8): validated categorical set, Liquid · Investments · Other. */
  chartLiquid: '#1C7C3F',
  chartInvest: '#2a78d6',
  chartOther: '#eda100',
  /** App lock cover (Flow 1 · 11): the same opaque green in light and dark. */
  lockBg: '#0F2A1A',
  lockText: '#FFFFFF',
  lockTextDim: '#FFFFFF99',
  lockErrorBg: '#FF3B3026',
  lockErrorIcon: '#FF8A80',
  lockErrorText: '#FFB4AD',
  lockLink: '#86EFAC',
};

export type ThemeColors = { readonly [K in keyof typeof light]: string };

const dark: ThemeColors = {
  screenBg: '#000000',
  surface: '#1C1C1E',
  textPrimary: '#FFFFFF',
  textSecondary: '#A1A1A6',
  textTertiary: '#636366',
  border: '#3A3A3C',
  fieldBg: '#2C2C2E',
  income: '#30D158',
  expense: '#FF453A',
  accent: '#2FB457',
  accentSoft: '#12341F',
  onColor: '#FFFFFF',
  // Not on the pen's dark screens: expenseSoft, rate*, warningSoft/Text are dark tints of their
  // light colors, warning is iOS dark orange, the toast sits one step above surface.
  expenseSoft: '#3A1D1B',
  warning: '#FF9F0A',
  rateBg: '#0F2E2B',
  rateText: '#7FE0D2',
  rateTag: '#2EC4B0',
  warningSoft: '#3A2A12',
  warningText: '#FFB340',
  toastBg: '#2C2C2E',
  toastText: '#FFFFFF',
  toastIcon: '#4ADE80',
  toastAction: '#86EFAC',
  toastActionBg: '#FFFFFF1F',
  shadow: '#00000080',
  /** Insights assets bar: the dark steps of the same set (validated on #1a1a19). */
  chartLiquid: '#239B4B',
  chartInvest: '#3987e5',
  chartOther: '#c98500',
  /** App lock cover (Flow 1 · 11): the same opaque green in light and dark. */
  lockBg: '#0F2A1A',
  lockText: '#FFFFFF',
  lockTextDim: '#FFFFFF99',
  lockErrorBg: '#FF3B3026',
  lockErrorIcon: '#FF8A80',
  lockErrorText: '#FFB4AD',
  lockLink: '#86EFAC',
};

export const themeColors: Readonly<Record<ColorScheme, ThemeColors>> = { light, dark };

/**
 * Category colors (Flow 7 color picker), same in light and dark. `slate` is only for the
 * built-in categories (Fees, Interest, Balance Adjustment); the picker offers the other eight.
 */
export const categoryColors = {
  orange: '#FF7A45',
  pink: '#FF5BA0',
  purple: '#AF7BFF',
  blue: '#5E8BFF',
  teal: '#0F9E8E',
  green: '#34C759',
  yellow: '#FFB020',
  gray: '#8E8E93',
  slate: '#556070',
} as const;

export type CategoryColor = keyof typeof categoryColors;

export const CATEGORY_PICKER_COLORS: readonly CategoryColor[] = [
  'orange',
  'pink',
  'purple',
  'blue',
  'teal',
  'green',
  'yellow',
  'gray',
];

export function isCategoryColor(key: string): key is CategoryColor {
  return Object.hasOwn(categoryColors, key);
}

/** A category color at 18 % opacity: the tile behind a subcategory's icon. */
export function tint(color: string): string {
  return `${color}2E`;
}
