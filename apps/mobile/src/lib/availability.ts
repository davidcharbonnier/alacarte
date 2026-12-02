import { useEffect, useState } from 'react';
import { client } from './api';

export type Availability = 'idle' | 'checking' | 'available' | 'taken' | 'error';

export const DEBOUNCE_MS = 1000; // PROF-05
export const MIN_LENGTH = 2; // PROF-04
export const MAX_LENGTH = 50;

/** Unicode characters, like the API's length check (`.length` counts an emoji as 2). */
export const chars = (s: string) => [...s].length;

type Result = { name: string; status: 'available' | 'taken' | 'error' };

/**
 * PROF-05/06, D-16: debounced `GET /profile/check-display-name` for the trimmed name.
 * `checking` covers the debounce wait too, so editing clears the previous result at once and a
 * response for an older value is dropped. A failed request is `error` (not `taken`); `retry` re-asks.
 */
export function useAvailability(name: string, delay = DEBOUNCE_MS) {
  const trimmed = name.trim();
  const eligible = chars(trimmed) >= MIN_LENGTH && chars(trimmed) <= MAX_LENGTH;
  const [result, setResult] = useState<Result | null>(null);
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    if (!eligible) return;
    let stale = false;
    const timer = setTimeout(async () => {
      const status: Result['status'] = await client
        .GET('/profile/check-display-name', { params: { query: { display_name: trimmed } } })
        .then(({ data }) => (data ? (data.available ? 'available' : 'taken') : 'error'))
        .catch(() => 'error' as const);
      if (!stale) setResult({ name: trimmed, status });
    }, delay);
    return () => {
      stale = true;
      clearTimeout(timer);
    };
  }, [trimmed, eligible, delay, attempt]);

  const status: Availability = !eligible
    ? 'idle'
    : result?.name === trimmed
      ? result.status
      : 'checking';
  const retry = () => {
    setResult(null);
    setAttempt((n) => n + 1);
  };
  return { status, retry };
}
