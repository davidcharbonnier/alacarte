type ErrorKey = 'requestTimeout' | 'connectionFailedCheckNetwork' | 'serverError';

/**
 * CACHE-06, D-19: the localized message of a failed request, never the server text (the Go API sends SQL).
 * An abort (our 30 s `AbortSignal.timeout`, CACHE-05) is a timeout; a `TypeError` is what `fetch` rejects with when
 * no response came (offline, DNS, CORS); anything else is an HTTP error (the API body, `RatingError`, a status) and so `serverError`.
 */
export function errorKey(e: unknown): ErrorKey {
  const name = (e as { name?: unknown } | null | undefined)?.name; // DOMException is not an `Error` in every realm (jsdom)
  if (name === 'AbortError' || name === 'TimeoutError') return 'requestTimeout';
  if (e instanceof TypeError) return 'connectionFailedCheckNetwork';
  return 'serverError';
}
