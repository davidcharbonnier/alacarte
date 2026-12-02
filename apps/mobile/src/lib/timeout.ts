import type { Middleware } from '@alacarte/api-client';

export const REQUEST_TIMEOUT_MS = 30_000;

/** CACHE-05: aborts every request that has no response after `ms`. The caller's own signal still aborts. */
export function timeoutMiddleware(ms = REQUEST_TIMEOUT_MS): Middleware {
  const timers = new Map<string, ReturnType<typeof setTimeout>>();
  const clear = (id: string) => {
    clearTimeout(timers.get(id));
    timers.delete(id);
  };
  return {
    onRequest({ request, id }) {
      const abort = new AbortController();
      request.signal.addEventListener('abort', () => abort.abort());
      if (request.signal.aborted) abort.abort(); // cancelled while an earlier middleware awaited
      timers.set(
        id,
        setTimeout(() => {
          // A timer missing in `onError` marks the abort as ours.
          timers.delete(id);
          abort.abort();
        }, ms),
      );
      return new Request(request, { signal: abort.signal });
    },
    onResponse({ id }) {
      clear(id);
    },
    // A timeout is a transport failure, not a caller abort: the OFF-04 middleware (registered
    // before this one, so it runs after it on errors) re-checks connectivity.
    onError({ id }) {
      const timedOut = !timers.has(id);
      clear(id);
      if (timedOut) return Object.assign(new Error('Request timed out'), { name: 'TimeoutError' });
    },
  };
}
