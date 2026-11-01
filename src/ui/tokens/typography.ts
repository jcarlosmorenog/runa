import type { TextStyle } from 'react-native';

// iOS system font (SF Pro), sizes from Runa_v1.pen; amounts use tabular figures so digits line up
// (owner decision 2026-10-29, instead of the mocks' Inter + Roboto Mono). Dynamic Type scales all of them.

const amount: TextStyle = { fontWeight: '700', fontVariant: ['tabular-nums'] };

export const typography = {
  /** Setup step titles (Flow 1). */
  largeTitle: { fontSize: 28, fontWeight: '700', letterSpacing: -0.5 },
  /** Setup step subtitles. */
  lead: { fontSize: 16, fontWeight: '400' },
  /** Header wordmark. */
  title: { fontSize: 20, fontWeight: '700', letterSpacing: -0.3 },
  /** Date navigator, button labels. */
  headline: { fontSize: 16, fontWeight: '700' },
  /** Toast message. */
  callout: { fontSize: 15, fontWeight: '600' },
  /** Row title. */
  body: { fontSize: 14.5, fontWeight: '600' },
  /** Field values, picker values. */
  field: { fontSize: 14, fontWeight: '600' },
  /** Row route, captions. */
  subhead: { fontSize: 12, fontWeight: '500' },
  /** Uppercase section labels (NET BALANCE, PAID FROM). */
  label: { fontSize: 10.5, fontWeight: '600', letterSpacing: 0.4, textTransform: 'uppercase' },
  /** Badges inside rows. */
  badge: { fontSize: 10.5, fontWeight: '600' },
  /** Currency code under a row amount. */
  code: { fontSize: 10, fontWeight: '600' },
  /** Currency code next to the Net balance. */
  codeLarge: { fontSize: 13, fontWeight: '600' },
  amountHero: { ...amount, fontSize: 28, letterSpacing: -1 },
  amountTile: { ...amount, fontSize: 15 },
  amountRow: { ...amount, fontSize: 14.5 },
} as const satisfies Record<string, TextStyle>;

export type TypographyVariant = keyof typeof typography;

/** iOS accessibility text sizes (AX1 and up) start around this font scale. */
export const ACCESSIBILITY_FONT_SCALE = 1.6;
