import { Decimal } from 'decimal.js';

// The only Decimal used for money math: 34 significant digits, ties round away from zero.
export const Dec = Decimal.clone({ precision: 34, rounding: Decimal.ROUND_HALF_UP });

export type DecimalValue = Decimal;
