/** A non-2xx answer thrown by a call helper; the server text is never kept (D-19). */
export class HttpError extends Error {
  constructor(readonly status: number) {
    super(`call failed: ${status}`);
  }
}

/**
 * CACHE-06, D-19: i18n key of why a request failed, or `fallback` (the action's own key) when nothing
 * else is known. Reads only `name` and `status`, never the server text. A timeout or abort
 * → `requestTimeout`; a fetch that got no response (a `TypeError`) → `connectionFailedCheckNetwork`;
 * a 5xx → `serverError`; a 4xx keeps `fallback` (`serverError` would say "try later").
 * Matches by `name`: a `DOMException` is not an `Error` in every realm.
 */
export function failureKey(e: unknown, fallback: string): string {
  const { name, status } = (e ?? {}) as { name?: unknown; status?: unknown };
  if (name === 'TimeoutError' || name === 'AbortError') return 'requestTimeout';
  if (name === 'TypeError') return 'connectionFailedCheckNetwork';
  return typeof status === 'number' && status >= 500 ? 'serverError' : fallback;
}
