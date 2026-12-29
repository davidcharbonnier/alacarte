import { failureKey } from '@alacarte/domain';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { useItem } from './use-item';

const mockGet = jest.fn();
jest.mock('./api', () => ({ client: { GET: (...a: unknown[]) => mockGet(...a) } }));

const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
afterEach(() => client.clear()); // empties the cache and its gc timers, which keep Jest alive
const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={client}>{children}</QueryClientProvider>
);

describe('useItem', () => {
  it('returns the item on 200', async () => {
    mockGet.mockResolvedValue({ data: { id: 7 }, response: { status: 200 } });
    const { result } = await renderHook(() => useItem('cheese', 7), { wrapper });
    await waitFor(() => expect(result.current.data).toEqual({ id: 7 }));
    expect(mockGet).toHaveBeenCalledWith(
      '/api/items/{type}/{id}',
      expect.objectContaining({ params: { path: { type: 'cheese', id: 7 } } }),
    );
  });

  it('returns null on 404 (not found)', async () => {
    mockGet.mockResolvedValue({ error: { error: 'item not found' }, response: { status: 404 } });
    const { result } = await renderHook(() => useItem('cheese', 7), { wrapper });
    await waitFor(() => expect(result.current.data).toBeNull());
  });

  it('errors on any other failure', async () => {
    mockGet.mockResolvedValue({ error: { error: 'boom' }, response: { status: 500 } });
    const { result } = await renderHook(() => useItem('cheese', 7), { wrapper });
    await waitFor(() => expect(result.current.isError).toBe(true));
    expect(failureKey(result.current.error, 'own')).toBe('serverError'); // CACHE-06: the cause line of the panels
  });
});
