export type ServerStatus = 'online' | 'unavailable' | 'retrying';

// Same timings as the mobile connectivity gate (OFF-02, OFF-03).
export const PROBE_TIMEOUT_MS = 3000;
export const RETRY_MS = 30_000;

/** OFF-08: only HTTP 200 from `GET <base>/health` within the timeout is up. */
export async function probeHealth(
  baseUrl: string,
  fetchImpl: typeof fetch = fetch,
  timeoutMs = PROBE_TIMEOUT_MS,
): Promise<boolean> {
  const abort = new AbortController();
  const timer = setTimeout(() => abort.abort(), timeoutMs);
  try {
    return (await fetchImpl(`${baseUrl}/health`, { signal: abort.signal })).status === 200;
  } catch {
    return false;
  } finally {
    clearTimeout(timer);
  }
}

type Deps = {
  probe: () => Promise<boolean>;
  isOnline?: () => boolean;
  retryMs?: number;
};

/**
 * Server status (D-W1, lighter than mobile): `unavailable` when the browser reports no network or
 * `/health` fails, re-probed every `retryMs` until it answers. The latest check wins: a slower,
 * older probe never overwrites a newer result.
 */
export function createServerStatus({
  probe,
  isOnline = () => navigator.onLine,
  retryMs = RETRY_MS,
}: Deps) {
  let state: ServerStatus = 'online';
  let latest = 0;
  let inflight = 0;
  let retry: ReturnType<typeof setTimeout> | undefined;
  const listeners = new Set<() => void>();

  const set = (next: ServerStatus) => {
    if (next === state) return;
    state = next;
    for (const l of listeners) l();
  };

  /** Immediate check: retry button, retry timer, browser online/offline events. */
  async function check() {
    const id = ++latest;
    clearTimeout(retry);
    inflight++;
    if (state === 'unavailable') set('retrying');
    try {
      const ok = isOnline() && (await probe().catch(() => false));
      if (id !== latest) return;
      set(ok ? 'online' : 'unavailable');
      if (!ok) retry = setTimeout(() => void check(), retryMs);
    } finally {
      inflight--;
    }
  }

  return {
    getState: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    check,
    /** An API call failed at transport level; skip while blocked or already checking. */
    transportError() {
      if (state === 'online' && inflight === 0) void check();
    },
  };
}
