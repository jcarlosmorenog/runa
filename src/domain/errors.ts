export type DomainErrorCode =
  | 'invalid_currency'
  | 'invalid_amount'
  | 'currency_mismatch'
  | 'invalid_fx_rate'
  | 'same_account'
  | 'too_few_postings'
  | 'zero_posting'
  | 'unbalanced';

export class DomainError extends Error {
  constructor(
    readonly code: DomainErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'DomainError';
  }
}
