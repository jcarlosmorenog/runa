import { ACCOUNTS, CATEGORIES, mxn, usd } from '@/testing/fixtures';

import { assertBalanced } from './invariants';
import { accountRef, categoryRef, posting, systemRef } from './posting';

describe('assertBalanced', () => {
  test('accepts postings that sum to zero per currency', () => {
    expect(() =>
      assertBalanced([
        posting(accountRef(ACCOUNTS.wiseUsd), usd(-1000)),
        posting(systemRef('fx_conversion'), usd(1000)),
        posting(systemRef('fx_conversion'), mxn(-18420)),
        posting(accountRef(ACCOUNTS.bbva), mxn(18420)),
      ]),
    ).not.toThrow();
  });

  test('rejects an imbalance in any currency, naming it', () => {
    expect(() =>
      assertBalanced([
        posting(accountRef(ACCOUNTS.wiseUsd), usd(-1000)),
        posting(accountRef(ACCOUNTS.bbva), mxn(18420)),
      ]),
    ).toThrow(/USD -100000.*MXN 1842000/);
  });

  test('rejects cross-currency postings that only balance numerically', () => {
    expect(() =>
      assertBalanced([
        posting(accountRef(ACCOUNTS.bbva), mxn(-100)),
        posting(accountRef(ACCOUNTS.wiseUsd), usd(100)),
      ]),
    ).toThrow(expect.objectContaining({ code: 'unbalanced' }));
  });

  test('rejects fewer than two postings', () => {
    expect(() => assertBalanced([])).toThrow(expect.objectContaining({ code: 'too_few_postings' }));
  });

  test('rejects zero-amount postings', () => {
    expect(() =>
      assertBalanced([
        posting(accountRef(ACCOUNTS.bbva), mxn(0)),
        posting(categoryRef(CATEGORIES.food), mxn(0)),
      ]),
    ).toThrow(expect.objectContaining({ code: 'zero_posting' }));
  });
});
