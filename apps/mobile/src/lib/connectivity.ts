export type Connectivity = 'checking' | 'online' | 'networkOffline' | 'serverOffline';

export const DEBOUNCE_MS = 500;
export const PROBE_TIMEOUT_MS = 3000;
export const RETRY_MS = 30_000;

// Copied in apps/web/src/lib/server-status.ts (with the timings above): change both together.
/** OFF-02: only HTTP 200 from `GET <base>/health` within the timeout is online. */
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

type NetState = { isConnected: boolean | null };

type Deps = {
  netinfo: {
    fetch: () => Promise<NetState>;
    addEventListener: (listener: (state: NetState) => void) => () => void;
  };
  probe: () => Promise<boolean>;
  debounceMs?: number;
  retryMs?: number;
};

/**
 * Connectivity state machine (OFF-01..04). Network changes are debounced, a network triggers one
 * probe, a failed probe repeats every `retryMs` until it succeeds or the network drops. The
 * latest check wins: a slower, older probe never overwrites a newer result.
 */
export function createConnectivity({
  netinfo,
  probe,
  debounceMs = DEBOUNCE_MS,
  retryMs = RETRY_MS,
}: Deps) {
  let state: Connectivity = 'checking';
  let latest = 0;
  let inflight = 0;
  let debounce: ReturnType<typeof setTimeout> | undefined;
  let retry: ReturnType<typeof setTimeout> | undefined;
  const listeners = new Set<() => void>();

  const set = (next: Connectivity) => {
    if (next === state) return;
    state = next;
    for (const l of listeners) l();
  };

  async function check(connected: boolean | Promise<boolean>, id = ++latest) {
    clearTimeout(retry);
    inflight++;
    try {
      if (!(await connected)) return id === latest ? set('networkOffline') : undefined;
      const ok = await probe().catch(() => false);
      if (id !== latest) return;
      set(ok ? 'online' : 'serverOffline');
      if (!ok) retry = setTimeout(() => void recheck(), retryMs);
    } finally {
      inflight--;
    }
  }

  /** Immediate check (retry button, retry timer): reads the network state again. */
  function recheck() {
    clearTimeout(debounce);
    return check(
      netinfo.fetch().then(
        (s) => !!s.isConnected,
        () => false,
      ),
    );
  }

  return {
    getState: () => state,
    subscribe(listener: () => void) {
      listeners.add(listener);
      return () => void listeners.delete(listener);
    },
    recheck,
    /** OFF-04: an API call failed at transport level; skip while blocked or already checking. */
    transportError() {
      if (state === 'online' && inflight === 0) void recheck();
    },
    start() {
      let connected: boolean | undefined;
      // An unreadable network state counts as offline: the panel and retry button stay reachable.
      void netinfo
        .fetch()
        .then(
          (s) => !!s.isConnected,
          () => false,
        )
        .then((up) => {
          connected = up;
          void check(up);
          // The listener fires once on subscribe with the current state: ignore unchanged values.
          netinfo.addEventListener((next) => {
            if (!!next.isConnected === connected) return;
            connected = !!next.isConnected;
            clearTimeout(debounce);
            debounce = setTimeout(() => void check(connected as boolean), debounceMs);
          });
        });
    },
  };
}
