import { act, renderHook } from '@testing-library/react-native';
import { client } from './api';
import { DEBOUNCE_MS, useAvailability } from './availability';

jest.mock('./api', () => ({ client: { GET: jest.fn() } }));

const get = client.GET as unknown as jest.Mock;
const answer = (available: boolean) => ({ data: { available }, response: { status: 200 } });
const tick = (ms: number) => act(() => jest.advanceTimersByTimeAsync(ms));

beforeEach(() => {
  jest.useFakeTimers();
  get.mockReset();
});
afterEach(() => jest.useRealTimers());

describe('useAvailability', () => {
  it('asks once, 1 s after the last keystroke, for the trimmed name (PROF-05)', async () => {
    get.mockResolvedValue(answer(true));
    const { result, rerender } = await renderHook(
      ({ name }: { name: string }) => useAvailability(name),
      {
        initialProps: { name: 'Al' },
      },
    );
    await tick(DEBOUNCE_MS - 1);
    await rerender({ name: ' Ali ' });
    await tick(DEBOUNCE_MS - 1);
    expect(get).not.toHaveBeenCalled();
    expect(result.current.status).toBe('checking');

    await tick(1);
    expect(get).toHaveBeenCalledTimes(1);
    expect(get).toHaveBeenCalledWith('/profile/check-display-name', {
      params: { query: { display_name: 'Ali' } },
    });
    expect(result.current.status).toBe('available');
  });

  it('does not ask for fewer than 2 or more than 50 characters', async () => {
    const { result, rerender } = await renderHook(
      ({ name }: { name: string }) => useAvailability(name),
      {
        initialProps: { name: ' a ' },
      },
    );
    await tick(DEBOUNCE_MS);
    await rerender({ name: 'x'.repeat(51) });
    await tick(DEBOUNCE_MS);
    expect(get).not.toHaveBeenCalled();
    expect(result.current.status).toBe('idle');
  });

  it('reports taken, and clears the result as soon as the name changes', async () => {
    get.mockResolvedValue(answer(false));
    const { result, rerender } = await renderHook(
      ({ name }: { name: string }) => useAvailability(name),
      {
        initialProps: { name: 'Ali' },
      },
    );
    await tick(DEBOUNCE_MS);
    expect(result.current.status).toBe('taken');
    await rerender({ name: 'Alix' });
    expect(result.current.status).toBe('checking');
  });

  it('ignores a stale response for an older name', async () => {
    let resolveFirst: (v: unknown) => void = () => {};
    get
      .mockReturnValueOnce(new Promise((r) => (resolveFirst = r)))
      .mockResolvedValueOnce(answer(false));
    const { result, rerender } = await renderHook(
      ({ name }: { name: string }) => useAvailability(name),
      {
        initialProps: { name: 'Ali' },
      },
    );
    await tick(DEBOUNCE_MS);
    await rerender({ name: 'Alix' });
    await tick(DEBOUNCE_MS);
    expect(result.current.status).toBe('taken');
    await act(async () => resolveFirst(answer(true)));
    expect(result.current.status).toBe('taken');
  });

  it('shows a failed request as an error, not as taken, and retry asks again (D-16)', async () => {
    get
      .mockRejectedValueOnce(new Error('Network request failed'))
      .mockResolvedValueOnce({ error: { error: 'x' }, response: { status: 400 } })
      .mockResolvedValueOnce(answer(true));
    const { result } = await renderHook(() => useAvailability('Ali'));
    await tick(DEBOUNCE_MS);
    expect(result.current.status).toBe('error');

    await act(async () => result.current.retry());
    expect(result.current.status).toBe('checking');
    await tick(DEBOUNCE_MS);
    expect(result.current.status).toBe('error'); // 400 is an error too

    await act(async () => result.current.retry());
    await tick(DEBOUNCE_MS);
    expect(result.current.status).toBe('available');
  });

  it('honors a custom delay (0 for the prefill, PROF-03)', async () => {
    get.mockResolvedValue(answer(true));
    const { result } = await renderHook(() => useAvailability('Ali', 0));
    await tick(0);
    expect(result.current.status).toBe('available');
  });
});
