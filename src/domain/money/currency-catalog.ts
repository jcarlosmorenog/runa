import { type CurrencyCode, currency } from './currency';

export type CatalogCurrency = { readonly code: CurrencyCode; readonly symbol: string };

// Currencies offered by the base-currency list (Flow 1 step "currency"): MXN and USD first, then
// the Americas and other common ones. Names are i18n copy (`currencies.<code>`); Hermes has no
// Intl currency names. Accounts can still use any ISO 4217 code.
export const CURRENCY_CATALOG: readonly CatalogCurrency[] = [
  { code: currency('MXN'), symbol: '$' },
  { code: currency('USD'), symbol: '$' },
  { code: currency('EUR'), symbol: '€' },
  { code: currency('CAD'), symbol: '$' },
  { code: currency('GBP'), symbol: '£' },
  { code: currency('JPY'), symbol: '¥' },
  { code: currency('CHF'), symbol: 'Fr' },
  { code: currency('CNY'), symbol: '¥' },
  { code: currency('AUD'), symbol: '$' },
  { code: currency('NZD'), symbol: '$' },
  { code: currency('ARS'), symbol: '$' },
  { code: currency('BRL'), symbol: 'R$' },
  { code: currency('CLP'), symbol: '$' },
  { code: currency('COP'), symbol: '$' },
  { code: currency('PEN'), symbol: 'S/' },
  { code: currency('UYU'), symbol: '$' },
  { code: currency('BOB'), symbol: 'Bs' },
  { code: currency('PYG'), symbol: '₲' },
  { code: currency('VES'), symbol: 'Bs' },
  { code: currency('GTQ'), symbol: 'Q' },
  { code: currency('CRC'), symbol: '₡' },
  { code: currency('DOP'), symbol: '$' },
  { code: currency('HNL'), symbol: 'L' },
  { code: currency('NIO'), symbol: 'C$' },
  { code: currency('PAB'), symbol: 'B/.' },
  { code: currency('CUP'), symbol: '$' },
  { code: currency('SEK'), symbol: 'kr' },
  { code: currency('NOK'), symbol: 'kr' },
  { code: currency('DKK'), symbol: 'kr' },
  { code: currency('PLN'), symbol: 'zł' },
  { code: currency('CZK'), symbol: 'Kč' },
  { code: currency('HUF'), symbol: 'Ft' },
  { code: currency('TRY'), symbol: '₺' },
  { code: currency('ILS'), symbol: '₪' },
  { code: currency('INR'), symbol: '₹' },
  { code: currency('KRW'), symbol: '₩' },
  { code: currency('SGD'), symbol: '$' },
  { code: currency('HKD'), symbol: '$' },
  { code: currency('THB'), symbol: '฿' },
  { code: currency('ZAR'), symbol: 'R' },
];
