import { localDate } from './local-date';

describe('localDate', () => {
  test.each(['2026-10-05', '2028-02-29', '2026-12-31'])('accepts %s', (value) => {
    expect(localDate(value)).toBe(value);
  });

  test.each(['2026-02-29', '2026-13-01', '2026-10-32', '2026-1-5', '05/10/2026', ''])(
    'rejects %p',
    (value) => {
      expect(() => localDate(value)).toThrow(expect.objectContaining({ code: 'invalid_date' }));
    },
  );
});
