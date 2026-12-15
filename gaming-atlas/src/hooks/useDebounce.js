import { useEffect, useState } from 'react';

// Returns `value`, but only after it has stopped changing for `delay` milliseconds.
// Used for search-as-you-type, so a request goes out when typing pauses, not per key.
export function useDebounce(value, delay = 300) {
  const [debounced, setDebounced] = useState(value);
  useEffect(() => {
    const timer = setTimeout(() => setDebounced(value), delay);
    return () => clearTimeout(timer);
  }, [value, delay]);
  return debounced;
}
