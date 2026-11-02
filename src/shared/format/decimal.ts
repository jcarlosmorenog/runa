import { Dec } from '@/domain/money/decimal';

const group = (whole: string) => whole.replace(/\B(?=(\d{3})+(?!\d))/g, ',');

/** A price from its decimal string: 2 to 4 decimals, grouped (180.00, 1,234.5678). */
export function formatDecimal(value: string): string {
  const [whole, fraction = ''] = new Dec(value).toFixed().split('.');
  const digits = fraction.replace(/0+$/, '').slice(0, 4).padEnd(2, '0');
  return `${group(whole!)}.${digits}`;
}

/** A quantity as typed, grouped, no forced decimals (10, 0.5, 1,250). */
export function formatQuantity(value: string): string {
  const [whole, fraction] = new Dec(value).toFixed().split('.');
  return fraction ? `${group(whole!)}.${fraction}` : group(whole!);
}
