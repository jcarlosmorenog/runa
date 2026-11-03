import { MINUS } from './money';

/** A yearly rate stored as a decimal string, as people type it: "0.125" → "12.5". */
export function formatRatePercent(rate: string): string {
  // Display only (never money): up to 4 decimals of a percent, no trailing zeros.
  return String(Math.round(Number(rate) * 1_000_000) / 10_000);
}

/** Display only: a share or change as "42.9 %" / "+2.4 %" (one decimal). */
export function formatPercent(value: number, signed = false): string {
  const text = `${Math.abs(value * 100).toFixed(1)} %`;
  if (!signed || value === 0) return text;
  return `${value > 0 ? '+' : MINUS}${text}`;
}
