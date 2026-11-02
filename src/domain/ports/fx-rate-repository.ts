import type { DatedRate } from '../finance/rates';

/** Which stored rate: one per day, pair and source. */
export type RateKey = Pick<DatedRate, 'date' | 'base' | 'quote' | 'source'>;

export interface FxRateReader {
  /** Every stored rate, newest day first. */
  listRates(): Promise<DatedRate[]>;
}

export interface FxRateWriter {
  /** Insert or replace by day, pair and source. */
  saveRate(rate: DatedRate): Promise<void>;
  deleteRate(key: RateKey): Promise<void>;
}
