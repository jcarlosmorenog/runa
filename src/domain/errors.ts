export type DomainErrorCode =
  | 'invalid_currency'
  | 'invalid_amount'
  | 'currency_mismatch'
  | 'invalid_fx_rate'
  | 'same_account'
  | 'too_few_postings'
  | 'zero_posting'
  | 'unbalanced'
  | 'invalid_date'
  | 'invalid_rate'
  | 'invalid_name'
  | 'duplicate_name'
  | 'unknown_account'
  | 'invalid_category'
  | 'unknown_transaction'
  | 'unknown_category'
  | 'invalid_parent'
  | 'built_in_locked'
  | 'type_locked'
  | 'invalid_day'
  | 'invalid_last4'
  | 'balance_not_zero'
  | 'has_entries'
  | 'currency_locked'
  | 'invalid_installments'
  | 'installments_locked'
  | 'invalid_repeat'
  | 'not_scheduled'
  | 'invalid_loan';

export class DomainError extends Error {
  constructor(
    readonly code: DomainErrorCode,
    message: string,
  ) {
    super(message);
    this.name = 'DomainError';
  }
}
