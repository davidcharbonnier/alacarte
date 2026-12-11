import { act, fireEvent, screen } from '@testing-library/react-native';
import { renderRouter } from 'expo-router/testing-library';
import { i18n } from '../lib/i18n';

// A tiny external store, so a test can change the session under a mounted router.
type MockAuth = { token: string | null | undefined; setupRequired: boolean };
let mockAuth: MockAuth = { token: null, setupRequired: false };
const mockListeners = new Set<() => void>();
jest.mock('../lib/auth', () => {
  const { useSyncExternalStore } = require('react');
  return {
    AuthProvider: ({ children }: { children: unknown }) => children,
    useAuth: () =>
      useSyncExternalStore(
        (l: () => void) => {
          mockListeners.add(l);
          return () => mockListeners.delete(l);
        },
        () => mockAuth,
      ),
  };
});
jest.mock('../lib/config', () => ({ config: { apiBaseUrl: 'http://x', googleWebClientId: 'x' } }));
jest.mock('../lib/google', () => ({ configureGoogle: jest.fn() }));
jest.mock('../lib/storage', () => ({
  prefs: { getString: jest.fn(), set: jest.fn() },
  persister: {
    persistClient: jest.fn(),
    restoreClient: jest.fn().mockResolvedValue(undefined),
    removeClient: jest.fn(),
  },
}));
// Connectivity store the gate reads; tests flip it with `setNet`.
let mockNet = 'online';
const mockNetListeners = new Set<() => void>();
const mockRecheck = jest.fn().mockResolvedValue(undefined);
jest.mock('../lib/connection', () => ({
  connection: {
    getState: () => mockNet,
    subscribe: (l: () => void) => {
      mockNetListeners.add(l);
      return () => mockNetListeners.delete(l);
    },
    recheck: () => mockRecheck(),
  },
}));
const setNet = (state: string) => {
  mockNet = state;
  for (const l of mockNetListeners) l();
};
jest.mock('../lib/api', () => ({
  client: { GET: jest.fn(), POST: jest.fn() },
  $api: { useQuery: () => ({ data: undefined }), queryOptions: () => ({ queryKey: ['me'] }) },
}));

beforeEach(() => {
  mockNet = 'online';
  mockRecheck.mockClear();
});

const setAuth = (auth: Partial<MockAuth> & Pick<MockAuth, 'token'>) => {
  mockAuth = { setupRequired: false, ...auth };
  for (const l of mockListeners) l();
};
const mount = async (path = '/') => {
  await renderRouter('./src/app', { initialUrl: path });
};
const t = (key: string) => i18n.t(key);

describe('route guards (NAV-02)', () => {
  it('shows the startup screen while the session is restored', async () => {
    setAuth({ token: undefined });
    await mount();
    expect(await screen.findByText(t('restoringSession'))).toBeTruthy();
  });

  it('sends a signed-out user to sign-in, even from a protected deep link', async () => {
    setAuth({ token: null });
    await mount('/profile');
    expect(await screen.findByText(t('continueWithGoogle'))).toBeTruthy();
  });

  it('leaves /setup for /home when the profile is completed (PROF-09)', async () => {
    setAuth({ token: 't', setupRequired: true });
    await mount('/setup');
    expect(await screen.findByText(t('completeYourProfile'))).toBeTruthy();
    await act(async () => setAuth({ token: 't', setupRequired: false }));
    expect(await screen.findByText(t('yourPreferenceLists'))).toBeTruthy();
  });

  it('sends a signed-in user with an incomplete profile to /setup', async () => {
    setAuth({ token: 't', setupRequired: true });
    await mount('/home');
    expect(await screen.findByText(t('completeYourProfile'))).toBeTruthy();
  });

  it('sends a ready user to /home, and off /auth', async () => {
    setAuth({ token: 't' });
    await mount('/auth');
    expect(await screen.findByText(t('yourPreferenceLists'))).toBeTruthy();
  });

  it('re-routes when the session changes under a screen', async () => {
    setAuth({ token: 't' });
    await mount('/profile');
    expect(await screen.findByText(t('appPreferences'))).toBeTruthy();
    await act(async () => setAuth({ token: null }));
    expect(await screen.findByText(t('continueWithGoogle'))).toBeTruthy();
  });

  it('shows not-found for an unknown route (NAV-05)', async () => {
    setAuth({ token: 't' });
    await mount('/nope');
    expect(await screen.findByText(t('pageNotFound'))).toBeTruthy();
  });

  it('shows not-found for a non-numeric item id (NAV-04)', async () => {
    setAuth({ token: 't' });
    await mount('/items/cheese/abc');
    expect(await screen.findByText(t('pageNotFound'))).toBeTruthy();
  });

  it('matches create before the item id (NAV-03)', async () => {
    setAuth({ token: 't' });
    await mount('/items/cheese/create');
    // The form screen, not the detail (its spinner is `item-spinner`): schemas are still loading.
    expect(await screen.findByTestId('form-spinner')).toBeTruthy();
  });
});

describe('connectivity gate (OFF-05, D-03)', () => {
  it('covers sign-in while the network is down and restores the screen when it returns', async () => {
    setAuth({ token: null });
    setNet('networkOffline');
    await mount('/auth');
    expect(await screen.findByText(t('noInternetConnectionTitle'))).toBeTruthy();
    await act(async () => setNet('online'));
    expect(screen.queryByText(t('noInternetConnectionTitle'))).toBeNull();
    expect(await screen.findByText(t('continueWithGoogle'))).toBeTruthy();
  });

  it('shows the server-unavailable panel and retries on demand', async () => {
    setAuth({ token: 't' });
    setNet('serverOffline');
    await mount('/home');
    expect(await screen.findByText(t('serverUnavailableTitle'))).toBeTruthy();
    await act(async () => fireEvent.press(screen.getByText(t('retry'))));
    expect(mockRecheck).toHaveBeenCalledTimes(1);
  });

  it('shows no text, only a spinner, during the first check (START-03)', async () => {
    setAuth({ token: null });
    setNet('checking');
    await mount('/auth');
    expect(screen.queryByText(t('checkingConnection'))).toBeNull();
    expect(screen.queryByText(t('noInternetConnectionTitle'))).toBeNull();
    expect(screen.queryByText(t('serverUnavailableTitle'))).toBeNull();
  });
});
