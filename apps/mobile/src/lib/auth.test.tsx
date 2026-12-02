import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, renderHook, waitFor } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { client } from './api';
import { AuthProvider, useAuth } from './auth';
import { connection } from './connection';
import { signInWithGoogle, signOutOfGoogle } from './google';
import { SignInError } from './sign-in-error';
import { persister } from './storage';
import { deleteToken, getToken, setToken } from './token';

jest.mock('./api', () => ({
  client: { GET: jest.fn(), POST: jest.fn(), use: jest.fn(), eject: jest.fn() },
  $api: { queryOptions: () => ({ queryKey: ['me'] }) },
}));
let mockNet = 'online';
const mockNetListeners = new Set<() => void>();
jest.mock('./connection', () => ({
  connection: {
    getState: () => mockNet,
    subscribe: (l: () => void) => {
      mockNetListeners.add(l);
      return () => mockNetListeners.delete(l);
    },
    transportError: jest.fn(),
  },
}));
const setNet = (state: string) => {
  mockNet = state;
  for (const l of mockNetListeners) l();
};
jest.mock('./google', () => ({ signInWithGoogle: jest.fn(), signOutOfGoogle: jest.fn() }));
jest.mock('./token', () => ({ getToken: jest.fn(), setToken: jest.fn(), deleteToken: jest.fn() }));
jest.mock('./storage', () => ({ persister: { removeClient: jest.fn() } }));

const post = client.POST as unknown as jest.Mock;
const get = client.GET as unknown as jest.Mock;
const middleware = () => (client.use as jest.Mock).mock.calls.at(-1)?.[0];
const jwt = (exp: number) => `h.${btoa(JSON.stringify({ exp }))}.s`;
const VALID = jwt(Date.now() / 1000 + 3600);
const jsonResponse = (status: number, body: unknown) => ({
  status,
  clone: () => ({ json: () => Promise.resolve(body) }),
});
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
  mockNet = 'online';
  (signOutOfGoogle as jest.Mock).mockResolvedValue(undefined);
  get.mockResolvedValue({ data: { ID: 1 }, response: { status: 200 } });
});

afterAll(() => queryClient.clear()); // drops the gc timers that keep Jest alive

describe('AuthProvider', () => {
  it('restores a valid stored token and caches the validated user', async () => {
    const { result } = await setup(VALID);
    expect(result.current.token).toBe(VALID);
    expect(result.current.setupRequired).toBe(false);
    expect(queryClient.getQueryData(['me'])).toEqual({ ID: 1 });
  });

  it('treats an expired stored token as signed out without validating it (D-02)', async () => {
    const { result } = await setup(jwt(Date.now() / 1000 - 1));
    expect(result.current.token).toBeNull();
    expect(deleteToken).toHaveBeenCalled();
    expect(get).not.toHaveBeenCalled();
  });

  it('keeps the session when validation fails on the network (D-15)', async () => {
    get.mockRejectedValue(new TypeError('Network request failed'));
    const { result } = await setup(VALID);
    expect(result.current.token).toBe(VALID);
  });

  it('keeps the session when validation hangs past the timeout (D-15)', async () => {
    jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate'] });
    get.mockImplementation(
      (_path: string, init: { signal: AbortSignal }) =>
        new Promise((_resolve, reject) =>
          init.signal.addEventListener('abort', () => reject(new Error('aborted'))),
        ),
    );
    (getToken as jest.Mock).mockResolvedValue(VALID);
    const hook = await renderHook(useAuth, { wrapper });
    await act(async () => jest.advanceTimersByTimeAsync(30_000));
    jest.useRealTimers();
    await waitFor(() => expect(hook.result.current.token).toBe(VALID));
    expect(connection.transportError).toHaveBeenCalledTimes(1); // OFF-04
  });

  it('re-validates when connectivity returns while signed in (AUTH-10)', async () => {
    await act(async () => setNet('serverOffline'));
    const { result } = await setup(VALID);
    get.mockClear();
    await act(async () => setNet('online'));
    await waitFor(() => expect(get).toHaveBeenCalledTimes(1));
    expect(result.current.token).toBe(VALID);
  });

  it('signs out when the re-validation after reconnecting answers 401 (AUTH-10)', async () => {
    const { result } = await setup(VALID);
    await act(async () => setNet('networkOffline'));
    get.mockImplementation(async () => {
      await middleware().onResponse({ response: jsonResponse(401, null) });
      return { response: { status: 401 } };
    });
    await act(async () => setNet('online'));
    await waitFor(() => expect(result.current.token).toBeNull());
  });

  it('does not re-validate on the first online report or while signed out (AUTH-10)', async () => {
    await act(async () => setNet('checking'));
    await setup(VALID);
    get.mockClear();
    await act(async () => setNet('online'));
    expect(get).not.toHaveBeenCalled();
    await act(async () => setNet('serverOffline'));
    await act(async () => setNet('online'));
    await waitFor(() => expect(get).toHaveBeenCalledTimes(1));
  });

  it('signs out when validation answers 401', async () => {
    get.mockImplementation(async () => {
      await middleware().onResponse({ response: jsonResponse(401, null) });
      return { response: { status: 401 } };
    });
    const { result } = await setup(VALID);
    expect(result.current.token).toBeNull();
  });

  it('routes a setup 403 on validation to /setup, keeping the session', async () => {
    get.mockImplementation(async () => {
      await middleware().onResponse({
        response: jsonResponse(403, { error: 'Profile setup required' }),
      });
      return { response: { status: 403 } };
    });
    const { result } = await setup(VALID);
    expect(result.current.token).toBe(VALID);
    expect(result.current.setupRequired).toBe(true);
  });

  it('flags setup on a later setup 403 and clears it when the profile is completed', async () => {
    const { result } = await setup(VALID);
    await act(async () =>
      middleware().onResponse({ response: jsonResponse(403, { error: 'Profile setup required' }) }),
    );
    expect(result.current.setupRequired).toBe(true);
    await act(async () => result.current.profileCompleted());
    expect(result.current.setupRequired).toBe(false);
  });

  it('ignores other 403s', async () => {
    const { result } = await setup(VALID);
    await act(async () =>
      middleware().onResponse({ response: jsonResponse(403, { error: 'Admin access required' }) }),
    );
    expect(result.current.setupRequired).toBe(false);
    expect(result.current.token).toBe(VALID);
  });

  it('falls back to signed out when the stored token cannot be read', async () => {
    (getToken as jest.Mock).mockRejectedValue(new Error('keystore'));
    const hook = await renderHook(useAuth, { wrapper });
    await waitFor(() => expect(hook.result.current.token).toBeNull());
  });

  it('exchanges the Google tokens, stores the JWT and the user', async () => {
    (signInWithGoogle as jest.Mock).mockResolvedValue({ idToken: 'id', accessToken: 'access' });
    post.mockResolvedValue({
      data: { token: 'jwt', user: { ID: 1, display_name: 'A', profile_completed: true } },
    });
    const { result } = await setup();

    await act(() => result.current.signIn());

    expect(post).toHaveBeenCalledWith('/auth/google', {
      body: { id_token: 'id', access_token: 'access' },
    });
    expect(setToken).toHaveBeenCalledWith('jwt');
    expect(queryClient.getQueryData(['me'])).toMatchObject({ ID: 1 });
    expect(result.current.token).toBe('jwt');
    expect(result.current.setupRequired).toBe(false);
  });

  it('flags setup when the signed-in user has an incomplete profile', async () => {
    (signInWithGoogle as jest.Mock).mockResolvedValue({ idToken: 'id', accessToken: null });
    post.mockResolvedValue({
      data: { token: 'jwt', user: { ID: 1, display_name: '', profile_completed: false } },
    });
    const { result } = await setup();

    await act(() => result.current.signIn());

    expect(result.current.setupRequired).toBe(true);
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

    await expect(act(() => result.current.signIn())).rejects.toThrow(SignInError);
    expect(setToken).not.toHaveBeenCalled();
    expect(result.current.token).toBeNull();
  });

  it('signs out: clears token and caches, ignores a failing Google sign-out', async () => {
    (signOutOfGoogle as jest.Mock).mockRejectedValue(new Error('google down'));
    queryClient.setQueryData(['me'], { ID: 1 });
    const { result } = await setup(VALID);

    await act(() => result.current.signOut());

    expect(deleteToken).toHaveBeenCalled();
    expect(persister.removeClient).toHaveBeenCalled();
    expect(queryClient.getQueryData(['me'])).toBeUndefined();
    expect(result.current.token).toBeNull();
  });

  it('signs out on a 401 response', async () => {
    const { result } = await setup(VALID);

    await act(async () => middleware().onResponse({ response: jsonResponse(401, null) }));

    await waitFor(() => expect(result.current.token).toBeNull());
  });
});
