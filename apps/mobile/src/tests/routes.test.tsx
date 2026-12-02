import { act, screen } from '@testing-library/react-native';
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
  persister: {
    persistClient: jest.fn(),
    restoreClient: jest.fn().mockResolvedValue(undefined),
    removeClient: jest.fn(),
  },
}));
jest.mock('../lib/api', () => ({ $api: { useQuery: () => ({ data: undefined }) } }));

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
    await mount('/settings');
    expect(await screen.findByText(t('continueWithGoogle'))).toBeTruthy();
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
    await mount('/settings');
    expect(await screen.findByText(t('settings'))).toBeTruthy();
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
    expect(await screen.findByText(i18n.t('createItem', { itemType: 'cheese' }))).toBeTruthy();
  });
});
