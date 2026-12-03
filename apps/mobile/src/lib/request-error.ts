import type { TFunction } from 'i18next';

/** A non-2xx answer thrown by a call helper; the server text is never kept (D-19). */
export class HttpError extends Error {
  constructor(readonly status: number) {
    super(`call failed: ${status}`);
  }
}

/**
 * CACHE-06, D-19: i18n key of why a request failed, or `fallback` when nothing is known. Timeout and
 * abort → `requestTimeout`; a fetch that got no response (a `TypeError`) → `connectionFailedCheckNetwork`;
 * a 5xx → `serverError`. A 4xx keeps the action's own key (`serverError` would say "try later").
 * Queries reject with the bare error body of an HTTP answer (no status): any non-Error is `serverError`.
 */
export function failureKey(e: unknown, fallback: string): string {
  if (e instanceof Error) {
    if (e.name === 'TimeoutError' || e.name === 'AbortError') return 'requestTimeout';
    if (e instanceof TypeError) return 'connectionFailedCheckNetwork';
  }
  const status = (e as { status?: unknown } | null | undefined)?.status;
  if (typeof status === 'number') return status >= 500 ? 'serverError' : fallback; // HttpError, RatingError, Response
  return !(e instanceof Error) && e ? 'serverError' : fallback;
}

/** The localized message of a failed action: the mapped cause, else the action's own `fallback` key. */
export const failureMessage = (
  t: TFunction,
  e: unknown,
  fallback: string,
  options: Record<string, unknown> = {},
) => t(failureKey(e, fallback), options);

/** The cause line of a load-error panel: the first known cause among `errors`, else nothing. */
export function cause(t: TFunction, ...errors: unknown[]): string | undefined {
  const key = errors.map((e) => failureKey(e, '')).find(Boolean);
  return key ? t(key) : undefined;
}
