/** A yearly rate stored as a decimal string, as people type it: "0.125" → "12.5". */
export function formatRatePercent(rate: string): string {
  // Display only (never money): up to 4 decimals of a percent, no trailing zeros.
  return String(Math.round(Number(rate) * 1_000_000) / 10_000);
}
