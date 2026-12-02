import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { createServerStatus, probeHealth } from './server-status';

function setup(probeResults: boolean[] = [true], online = true) {
  const results = [...probeResults];
  const probe = vi.fn(async () => (results.length > 1 ? (results.shift() as boolean) : results[0]));
  const net = { online };
  const s = createServerStatus({ probe, isOnline: () => net.online });
  return { s, probe, net };
}

const flush = () => vi.advanceTimersByTimeAsync(0);

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

describe('createServerStatus', () => {
  it('starts online without probing', async () => {
    const { s, probe } = setup();
    await flush();
    expect(s.getState()).toBe('online');
    expect(probe).not.toHaveBeenCalled();
  });

  it('is unavailable without probing when the browser is offline', async () => {
    const { s, probe } = setup([true], false);
    await s.check();
    expect(s.getState()).toBe('unavailable');
    expect(probe).not.toHaveBeenCalled();
  });

  it('a transport error probes once; a failed probe retries every 30 s until it succeeds', async () => {
    const { s, probe } = setup([false, false, true]);
    s.transportError();
    await flush();
    expect(s.getState()).toBe('unavailable');
    await vi.advanceTimersByTimeAsync(29_999);
    expect(probe).toHaveBeenCalledTimes(1);
    await vi.advanceTimersByTimeAsync(1);
    expect(probe).toHaveBeenCalledTimes(2);
    expect(s.getState()).toBe('unavailable');
    await vi.advanceTimersByTimeAsync(30_000);
    expect(s.getState()).toBe('online');
    await vi.advanceTimersByTimeAsync(120_000);
    expect(probe).toHaveBeenCalledTimes(3);
  });

  it('a transport error while the probe is healthy stays online', async () => {
    const { s, probe } = setup([true]);
    s.transportError();
    await flush();
    expect(probe).toHaveBeenCalledTimes(1);
    expect(s.getState()).toBe('online');
  });

  it('ignores transport errors while a check runs or the panel shows', async () => {
    const { s, probe } = setup([false]);
    s.transportError();
    s.transportError();
    await flush();
    s.transportError();
    await flush();
    expect(probe).toHaveBeenCalledTimes(1);
  });

  it('retry shows retrying, then the result, and replaces the pending timer', async () => {
    const { s, probe } = setup([false, true]);
    s.transportError();
    await flush();
    let release: (ok: boolean) => void = () => {};
    probe.mockImplementationOnce(() => new Promise<boolean>((r) => (release = r)));
    const done = s.check();
    expect(s.getState()).toBe('retrying');
    release(true);
    await done;
    expect(s.getState()).toBe('online');
    await vi.advanceTimersByTimeAsync(60_000);
    expect(probe).toHaveBeenCalledTimes(2);
  });

  it('the latest check wins over a slower, older probe', async () => {
    const { s, probe } = setup();
    let slow: (ok: boolean) => void = () => {};
    probe.mockImplementationOnce(() => new Promise<boolean>((r) => (slow = r)));
    const first = s.check();
    probe.mockImplementationOnce(async () => false);
    await s.check();
    expect(s.getState()).toBe('unavailable');
    slow(true);
    await first;
    expect(s.getState()).toBe('unavailable');
  });

  it('notifies subscribers on change only, until unsubscribed', async () => {
    const { s } = setup([false, true]);
    const listener = vi.fn();
    const off = s.subscribe(listener);
    await s.check();
    await s.check();
    expect(listener.mock.calls.length).toBe(3); // unavailable, retrying, online
    off();
    s.transportError();
    expect(listener.mock.calls.length).toBe(3);
  });
});

describe('probeHealth', () => {
  it('is true only for HTTP 200 on <base>/health', async () => {
    const ok = vi.fn(async () => ({ status: 200 }) as Response);
    expect(await probeHealth('http://api', ok)).toBe(true);
    expect(ok).toHaveBeenCalledWith('http://api/health', expect.any(Object));
    expect(await probeHealth('http://api', async () => ({ status: 503 }) as Response)).toBe(false);
  });

  it('is false on a network error', async () => {
    const fail = async () => {
      throw new TypeError('Failed to fetch');
    };
    expect(await probeHealth('http://api', fail)).toBe(false);
  });

  it('aborts and is false after 3 s', async () => {
    const hang = (_: unknown, init?: RequestInit) =>
      new Promise<Response>((_, reject) =>
        init?.signal?.addEventListener('abort', () => reject(new Error('aborted'))),
      );
    let settled = false;
    const result = probeHealth('http://api', hang as typeof fetch).then((v) => {
      settled = true;
      return v;
    });
    await vi.advanceTimersByTimeAsync(2999);
    expect(settled).toBe(false);
    await vi.advanceTimersByTimeAsync(1);
    expect(await result).toBe(false);
  });
});
