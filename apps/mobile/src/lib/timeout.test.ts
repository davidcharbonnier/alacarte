import { timeoutMiddleware } from './timeout';

const call = (mw: ReturnType<typeof timeoutMiddleware>, id: string, request: Request) =>
  // biome-ignore lint/suspicious/noExplicitAny: only `request` and `id` are read
  (mw.onRequest as any)({ request, id }) as Request;

describe('request timeout (CACHE-05)', () => {
  beforeEach(() => jest.useFakeTimers());
  afterEach(() => jest.useRealTimers());

  it('aborts a request without a response after the delay', () => {
    const mw = timeoutMiddleware(1000);
    const req = call(mw, 'a', new Request('http://x/y'));
    jest.advanceTimersByTime(999);
    expect(req.signal.aborted).toBe(false);
    jest.advanceTimersByTime(1);
    expect(req.signal.aborted).toBe(true);
  });

  it('stops the timer once the response arrives', () => {
    const mw = timeoutMiddleware(1000);
    const req = call(mw, 'a', new Request('http://x/y'));
    // biome-ignore lint/suspicious/noExplicitAny: only `id` is read
    (mw.onResponse as any)({ id: 'a' });
    jest.advanceTimersByTime(5000);
    expect(req.signal.aborted).toBe(false);
  });

  it('keeps the caller signal working', () => {
    const caller = new AbortController();
    const req = call(
      timeoutMiddleware(1000),
      'a',
      new Request('http://x/y', { signal: caller.signal }),
    );
    caller.abort();
    expect(req.signal.aborted).toBe(true);
  });

  it('turns its own abort into a TimeoutError, not an AbortError (OFF-04)', () => {
    const mw = timeoutMiddleware(1000);
    call(mw, 'a', new Request('http://x/y'));
    jest.advanceTimersByTime(1000);
    // biome-ignore lint/suspicious/noExplicitAny: only `id` is read
    const err = (mw.onError as any)({ id: 'a' }) as Error;
    expect(err.name).toBe('TimeoutError');
  });

  it('keeps a request that was cancelled before this middleware ran cancelled', () => {
    const caller = new AbortController();
    caller.abort();
    const req = call(
      timeoutMiddleware(1000),
      'a',
      new Request('http://x/y', { signal: caller.signal }),
    );
    expect(req.signal.aborted).toBe(true);
  });

  it('leaves a caller abort alone', () => {
    const mw = timeoutMiddleware(1000);
    call(mw, 'a', new Request('http://x/y'));
    // biome-ignore lint/suspicious/noExplicitAny: only `id` is read
    expect((mw.onError as any)({ id: 'a' })).toBeUndefined();
  });
});
