import { DomainError } from '../errors';

export type CurrencyCode = string & { readonly __brand: 'CurrencyCode' };

const ISO_4217 = /^[A-Z]{3}$/;

// ISO 4217 currencies whose minor unit is not 2 digits.
const MINOR_UNIT_EXCEPTIONS: Readonly<Record<string, number>> = {
  BHD: 3,
  BIF: 0,
  CLF: 4,
  CLP: 0,
  DJF: 0,
  GNF: 0,
  IQD: 3,
  ISK: 0,
  JOD: 3,
  JPY: 0,
  KMF: 0,
  KRW: 0,
  KWD: 3,
  LYD: 3,
  OMR: 3,
  PYG: 0,
  RWF: 0,
  TND: 3,
  UGX: 0,
  UYI: 0,
  UYW: 4,
  VND: 0,
  VUV: 0,
  XAF: 0,
  XOF: 0,
  XPF: 0,
};

export function currency(code: string): CurrencyCode {
  if (!ISO_4217.test(code)) {
    throw new DomainError('invalid_currency', `Not an ISO 4217 currency code: "${code}"`);
  }
  return code as CurrencyCode;
}

export function minorUnits(code: CurrencyCode): number {
  return MINOR_UNIT_EXCEPTIONS[code] ?? 2;
}
