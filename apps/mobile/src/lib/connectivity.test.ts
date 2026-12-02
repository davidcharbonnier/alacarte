import { createConnectivity, probeHealth } from './connectivity';

type Listener = (s: { isConnected: boolean | null }) => void;

function setup(initial = true, probeResults: boolean[] = [true]) {
  let listener: Listener = () => {};
  const netinfo = {
    fetch: jest.fn(async () => ({ isConnected: initial })),
    addEventListener: jest.fn((l: Listener) => {
      listener = l;
      l({ isConnected: initial }); // NetInfo fires once on subscribe
      return jest.fn();
    }),
  };
  const results = [...probeResults];
  const probe = jest.fn(async () =>
    results.length > 1 ? (results.shift() as boolean) : results[0],
  );
  const c = createConnectivity({ netinfo, probe });
  c.start();
  return { c, netinfo, probe, emit: (isConnected: boolean) => listener({ isConnected }) };
}

const flush = () => jest.advanceTimersByTimeAsync(0);

beforeEach(() => jest.useFakeTimers());
afterEach(() => jest.useRealTimers());

describe('createConnectivity', () => {
  it('starts checking, then online after one probe (no 500 ms wait, no duplicate probe)', async () => {
    const { c, probe } = setup();
    expect(c.getState()).toBe('checking');
    await flush();
    expect(c.getState()).toBe('online');
    await jest.advanceTimersByTimeAsync(1000);
    expect(probe).toHaveBeenCalledTimes(1);
  });

  it('is networkOffline without probing when there is no network', async () => {
    const { c, probe } = setup(false);
    await flush();
    expect(c.getState()).toBe('networkOffline');
    expect(probe).not.toHaveBeenCalled();
  });

  it('is serverOffline when the probe fails and retries every 30 s until it succeeds', async () => {
    const { c, probe } = setup(true, [false, false, true]);
    await flush();
    expect(c.getState()).toBe('serverOffline');
    await jest.advanceTimersByTimeAsync(29_999);
    expect(probe).toHaveBeenCalledTimes(1);
    await jest.advanceTimersByTimeAsync(1);
    expect(probe).toHaveBeenCalledTimes(2);
    expect(c.getState()).toBe('serverOffline');
    await jest.advanceTimersByTimeAsync(30_000);
    expect(c.getState()).toBe('online');
    await jest.advanceTimersByTimeAsync(120_000);
    expect(probe).toHaveBeenCalledTimes(3);
  });

  it('debounces network changes by 500 ms and probes once', async () => {
    const { c, probe, emit } = setup(false);
    await flush();
    emit(true);
    emit(false);
    emit(true);
    await jest.advanceTimersByTimeAsync(499);
    expect(c.getState()).toBe('networkOffline');
    await jest.advanceTimersByTimeAsync(1);
    expect(c.getState()).toBe('online');
    expect(probe).toHaveBeenCalledTimes(1);
  });

  it('losing the network stops the retry timer', async () => {
    const { c, probe, emit } = setup(true, [false]);
    await flush();
    emit(false);
    await jest.advanceTimersByTimeAsync(500);
    expect(c.getState()).toBe('networkOffline');
    await jest.advanceTimersByTimeAsync(120_000);
    expect(probe).toHaveBeenCalledTimes(1);
  });

  it('a transport error re-checks only while online and idle', async () => {
    const { c, probe } = setup(true, [true, false]);
    await flush();
    c.transportError();
    c.transportError(); // already checking: ignored
    await flush();
    expect(probe).toHaveBeenCalledTimes(2);
    expect(c.getState()).toBe('serverOffline');
    c.transportError(); // blocked: the retry timer owns it
    await flush();
    expect(probe).toHaveBeenCalledTimes(2);
  });

  it('recheck (retry button) probes at once and the newest result wins', async () => {
    let release: (ok: boolean) => void = () => {};
    const netinfo = {
      fetch: async () => ({ isConnected: true }),
      addEventListener: () => () => {},
    };
    const probe = jest
      .fn<Promise<boolean>, []>()
      .mockImplementationOnce(() => new Promise((r) => (release = r))) // slow, stale
      .mockResolvedValueOnce(true);
    const c = createConnectivity({ netinfo, probe });
    c.start();
    await flush();
    await c.recheck();
    expect(c.getState()).toBe('online');
    release(false);
    await flush();
    expect(c.getState()).toBe('online');
  });

  it('counts an unreadable network state as offline and keeps retrying', async () => {
    const netinfo = {
      fetch: jest.fn().mockRejectedValue(new Error('boom')),
      addEventListener: () => () => {},
    };
    const c = createConnectivity({ netinfo, probe: async () => true });
    c.start();
    await flush();
    expect(c.getState()).toBe('networkOffline');
    netinfo.fetch.mockResolvedValue({ isConnected: true });
    await c.recheck();
    expect(c.getState()).toBe('online');
  });

  it('notifies subscribers only on change', async () => {
    const { c } = setup();
    const listener = jest.fn();
    c.subscribe(listener);
    await flush();
    await c.recheck();
    expect(listener).toHaveBeenCalledTimes(1);
  });
});

describe('probeHealth', () => {
  it('is true only for HTTP 200 on <base>/health', async () => {
    const ok = jest.fn(async () => ({ status: 200 }) as Response);
    expect(await probeHealth('http://api', ok)).toBe(true);
    expect(ok).toHaveBeenCalledWith('http://api/health', expect.any(Object));
    expect(await probeHealth('http://api', async () => ({ status: 503 }) as Response)).toBe(false);
  });

  it('is false on a network error', async () => {
    const fail = async () => {
      throw new TypeError('Network request failed');
    };
    expect(await probeHealth('http://api', fail)).toBe(false);
  });

  it('aborts and is false after 3 s', async () => {
    const hang = (_: unknown, init?: RequestInit) =>
      new Promise<Response>((_, reject) =>
        init?.signal?.addEventListener('abort', () => reject(new Error('aborted'))),
      );
    const result = probeHealth('http://api', hang as typeof fetch);
    await jest.advanceTimersByTimeAsync(2999);
    let settled = false;
    result.then(() => {
      settled = true;
    });
    await flush();
    expect(settled).toBe(false);
    await jest.advanceTimersByTimeAsync(1);
    expect(await result).toBe(false);
  });
});
