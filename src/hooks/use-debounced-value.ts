import { useEffect, useState } from 'react';

/**
 * How long a search waits after the last keystroke before filtering. Component tests mock it to
 * 0 (jest.setup.dom.ts), which makes the debounce synchronous.
 */
export const SEARCH_DEBOUNCE_MS = 250;

/** `value`, but only once it has stopped changing for `delay` ms. An empty value goes through at
 * once: clearing a search shouldn't wait. */
export function useDebouncedValue<T>(value: T, delay: number = SEARCH_DEBOUNCE_MS): T {
  const [debounced, setDebounced] = useState(value);
  const immediate = delay <= 0 || value === '';
  if (immediate && debounced !== value) setDebounced(value);

  useEffect(() => {
    if (immediate) return;
    const timeout = window.setTimeout(() => setDebounced(value), delay);
    return () => window.clearTimeout(timeout);
  }, [value, delay, immediate]);

  return debounced;
}
