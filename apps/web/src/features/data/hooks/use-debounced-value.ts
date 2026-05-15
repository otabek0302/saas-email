'use client';

/**
 * useDebouncedValue — local utility hook.
 *
 * Returns the debounced version of `value`, updated only after `delay` ms
 * of stillness. Used to debounce the /data full-text search box (300ms)
 * so we don't fire a query on every keystroke.
 */
import { useEffect, useState } from 'react';

export function useDebouncedValue<T>(value: T, delay: number): T {
  const [debounced, setDebounced] = useState(value);

  useEffect(() => {
    const handle = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(handle);
  }, [value, delay]);

  return debounced;
}
