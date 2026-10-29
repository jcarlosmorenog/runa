import { useEffect, useState } from 'react';

import type { Query } from '@/domain/ports';

/**
 * Live React state from a Query: loads once, then follows every write. Keeps the last value while
 * a new query loads, so changing day doesn't flash empty. Pass a memoized query.
 */
export function useObservable<T>(query: Query<T>): T | undefined {
  const [value, setValue] = useState<T>();

  useEffect(() => {
    let active = true;
    const update = (next: T) => {
      if (active) setValue(() => next);
    };
    query.get().then(update, () => {});
    const stop = query.observe(update);
    return () => {
      active = false;
      stop();
    };
  }, [query]);

  return value;
}
