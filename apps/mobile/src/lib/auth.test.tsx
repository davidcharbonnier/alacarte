import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { client } from './api';
import { AuthProvider, useAuth } from './auth';
import { signInWithGoogle, signOutOfGoogle } from './google';
import { persister } from './storage';
import { deleteToken, getToken, setToken } from './token';

jest.mock('./api', () => ({
  client: { POST: jest.fn(), use: jest.fn(), eject: jest.fn() },
  $api: { queryOptions: () => ({ queryKey: ['me'] }) },
}));
jest.mock('./google', () => ({ signInWithGoogle: jest.fn(), signOutOfGoogle: jest.fn() }));
jest.mock('./token', () => ({ getToken: jest.fn(), setToken: jest.fn(), deleteToken: jest.fn() }));
jest.mock('./storage', () => ({ persister: { removeClient: jest.fn() } }));

const post = client.POST as unknown as jest.Mock;
const queryClient = new QueryClient();
const wrapper = ({ children }: { children: ReactNode }) => (
  <QueryClientProvider client={queryClient}>
    <AuthProvider>{children}</AuthProvider>
  </QueryClientProvider>
);

async function setup(stored: string | null = null) {
  (getToken as jest.Mock).mockResolvedValue(stored);
  const hook = await renderHook(useAuth, { wrapper });
  await waitFor(() => expect(hook.result.current.token).not.toBeUndefined());
  return hook;
}

beforeEach(() => {
  jest.clearAllMocks();
  (signOutOfGoogle as jest.Mock).mockResolvedValue(undefined);
});

describe('AuthProvider', () => {
  it('restores the stored token', async () => {
    const { result } = await setup('stored');
    expect(result.current.token).toBe('stored');
  });

  it('falls back to signed out when the stored token cannot be read', async () => {
    (getToken as jest.Mock).mockRejectedValue(new Error('keystore'));
    const hook = await renderHook(useAuth, { wrapper });
    await waitFor(() => expect(hook.result.current.token).toBeNull());
  });

  it('exchanges the Google tokens, stores the JWT and the user', async () => {
    (signInWithGoogle as jest.Mock).mockResolvedValue({ idToken: 'id', accessToken: 'access' });
    post.mockResolvedValue({ data: { token: 'jwt', user: { ID: 1 } } });
    const { result } = await setup();

    await act(() => result.current.signIn());

    expect(post).toHaveBeenCalledWith('/auth/google', {
      body: { id_token: 'id', access_token: 'access' },
    });
    expect(setToken).toHaveBeenCalledWith('jwt');
    expect(queryClient.getQueryData(['me'])).toEqual({ ID: 1 });
    expect(result.current.token).toBe('jwt');
  });

  it('does nothing when the Google dialog is dismissed', async () => {
    (signInWithGoogle as jest.Mock).mockResolvedValue(null);
    const { result } = await setup();

    await act(() => result.current.signIn());

    expect(post).not.toHaveBeenCalled();
    expect(result.current.token).toBeNull();
  });

  it('throws the API error message and stores nothing', async () => {
    (signInWithGoogle as jest.Mock).mockResolvedValue({ idToken: 'id', accessToken: null });
    post.mockResolvedValue({ error: { error: 'Invalid Google token' } });
    const { result } = await setup();

    await expect(act(() => result.current.signIn())).rejects.toThrow('Invalid Google token');
    expect(setToken).not.toHaveBeenCalled();
    expect(result.current.token).toBeNull();
  });

  it('signs out: clears token and caches, ignores a failing Google sign-out', async () => {
    (signOutOfGoogle as jest.Mock).mockRejectedValue(new Error('google down'));
    queryClient.setQueryData(['me'], { ID: 1 });
    const { result } = await setup('stored');

    await act(() => result.current.signOut());

    expect(deleteToken).toHaveBeenCalled();
    expect(persister.removeClient).toHaveBeenCalled();
    expect(queryClient.getQueryData(['me'])).toBeUndefined();
    expect(result.current.token).toBeNull();
  });

  it('signs out on a 401 response', async () => {
    const { result } = await setup('stored');
    const middleware = (client.use as jest.Mock).mock.calls.at(-1)?.[0];

    await act(async () => middleware.onResponse({ response: { status: 401 } }));

    await waitFor(() => expect(result.current.token).toBeNull());
  });
});
