import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { I18nextProvider } from 'react-i18next';
import Settings from '../app/settings';
import { ToastProvider } from '../components/toast';
import { client } from '../lib/api';
import { useAuth } from '../lib/auth';
import { i18n } from '../lib/i18n';
import { readLanguage, readTheme } from '../lib/preferences';
import { ThemeProvider } from '../lib/theme';

const mockPush = jest.fn();
const mockBack = jest.fn();
const mockCanGoBack = jest.fn(() => true);
const mockReplace = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({
    push: mockPush,
    back: mockBack,
    canGoBack: mockCanGoBack,
    replace: mockReplace,
  }),
}));
jest.mock('../lib/auth', () => ({ useAuth: jest.fn() }));
jest.mock('../lib/api', () => ({
  client: { PATCH: jest.fn(), DELETE: jest.fn(), GET: jest.fn() },
  $api: {
    queryOptions: () => ({ queryKey: ['me'] }),
    useQuery: () => ({
      data: { display_name: 'Ada L.', full_name: 'Ada Lovelace', email: 'ada@x.io', avatar: '' },
    }),
  },
}));

const signOut = jest.fn();
const queryClient = new QueryClient();
const del = client.DELETE as unknown as jest.Mock;
const get = client.GET as unknown as jest.Mock;
const patch = client.PATCH as unknown as jest.Mock;
const t = (key: string, o: Record<string, string> = {}) => i18n.t(key, o);

beforeEach(async () => {
  jest.clearAllMocks();
  (useAuth as jest.Mock).mockReturnValue({ signOut });
  await i18n.changeLanguage('en');
  await render(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          <ToastProvider>
            <Settings />
          </ToastProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </I18nextProvider>,
  );
});
afterEach(() => queryClient.clear()); // else the gc timer of setQueryData keeps Jest alive
afterAll(() => i18n.changeLanguage('en'));

const button = (name: string | RegExp) =>
  screen.getAllByRole('button', { name }).at(-1) ?? screen.getByRole('button', { name });
const radio = (name: string) => screen.getByRole('radio', { name });

describe('preferences (SET-02/03)', () => {
  it('goes back to where it was opened from, else to the Profile tab (NAV-06)', async () => {
    await fireEvent.press(screen.getByRole('button', { name: t('back') }));
    expect(mockBack).toHaveBeenCalled();
    mockCanGoBack.mockReturnValueOnce(false);
    await fireEvent.press(screen.getByRole('button', { name: t('back') }));
    expect(mockReplace).toHaveBeenCalledWith('/profile');
  });

  it('persists the theme choice, default system', async () => {
    expect(radio(t('themeSystem')).props.accessibilityState.checked).toBe(true);
    await fireEvent.press(radio(t('themeDark')));
    expect(radio(t('themeDark')).props.accessibilityState.checked).toBe(true);
    expect(readTheme()).toBe('dark');
  });

  it('switches the language at once and persists it', async () => {
    await fireEvent.press(radio(t('french')));
    expect(readLanguage()).toBe('fr');
    expect(i18n.language).toBe('fr');
    expect(await screen.findByText(i18n.t('settings', { lng: 'fr' }))).toBeTruthy();
  });
});

describe('display name edit (SET-05, D-13)', () => {
  const edit = async () => fireEvent.press(button(t('editDisplayName')));
  const field = () => screen.getByLabelText(t('displayName'));

  it('saves only a name the availability check accepts', async () => {
    get.mockResolvedValue({ data: { available: true } });
    patch.mockResolvedValue({ data: { user: { display_name: 'Ada Byron' } } });
    await edit();
    await fireEvent.changeText(field(), 'Ada Byron');
    expect(button(t('save')).props.accessibilityState.disabled).toBe(true); // check pending
    expect(await screen.findByText(t('displayNameAvailable'), {}, { timeout: 3000 })).toBeTruthy();
    await fireEvent.press(button(t('save')));
    await waitFor(() =>
      expect(patch).toHaveBeenCalledWith('/api/user/me', { body: { display_name: 'Ada Byron' } }),
    );
    expect(await screen.findByText(t('displayNameUpdated'))).toBeTruthy();
  });

  it.each([
    [
      'a network failure',
      () => patch.mockRejectedValue(new TypeError('Network request failed')),
      'connectionFailedCheckNetwork',
    ],
    [
      'a 5xx',
      () => patch.mockResolvedValue({ response: { ok: false, status: 500 } }),
      'serverError',
    ],
    [
      'a 400',
      () => patch.mockResolvedValue({ response: { ok: false, status: 400 } }),
      'invalidDisplayName',
    ],
    [
      'a 403',
      () => patch.mockResolvedValue({ response: { ok: false, status: 403 } }),
      'errorUpdatingDisplayName',
    ],
  ])('shows the mapped toast for %s (CACHE-06)', async (_n, fail, key) => {
    get.mockResolvedValue({ data: { available: true } });
    fail();
    await edit();
    await fireEvent.changeText(field(), 'Ada Byron');
    await screen.findByText(t('displayNameAvailable'), {}, { timeout: 3000 });
    await fireEvent.press(button(t('save')));
    expect(await screen.findByText(t(key))).toBeTruthy();
  });

  it('blocks a taken name', async () => {
    get.mockResolvedValue({ data: { available: false } });
    await edit();
    await fireEvent.changeText(field(), 'Taken');
    expect(await screen.findByText(t('displayNameTaken'), {}, { timeout: 3000 })).toBeTruthy();
    expect(button(t('save')).props.accessibilityState.disabled).toBe(true);
  });

  it('closes silently when the name is unchanged', async () => {
    await edit();
    await fireEvent.press(button(t('save')));
    expect(patch).not.toHaveBeenCalled();
    expect(get).not.toHaveBeenCalled();
    expect(screen.queryByLabelText(t('displayName'))).toBeNull();
  });
});

describe('account', () => {
  it('opens privacy settings and the policy dialog, shows the version', async () => {
    await fireEvent.press(button(new RegExp(`^${t('privacySettings')}`)));
    expect(mockPush).toHaveBeenCalledWith('/privacy');
    expect(screen.getByText(t('appVersion'))).toBeTruthy();
    await fireEvent.press(button(new RegExp(`^${t('privacyPolicy')}`)));
    expect(screen.getByText(t('privacyPolicyContent'))).toBeTruthy();
  });

  it('deletes only after the exact display name is typed, then signs out', async () => {
    del.mockResolvedValue({ response: { ok: true } });
    await fireEvent.press(button(new RegExp(`^${t('deleteAccount')}`)));
    expect(screen.getByText(t('typeDisplayNameToConfirm', { displayName: 'Ada L.' }))).toBeTruthy();

    const field = () => screen.getByLabelText(t('displayName'));
    await fireEvent.changeText(field(), 'ada l.');
    expect(button(new RegExp(`^${t('deleteAccount')}`)).props.accessibilityState.disabled).toBe(
      true,
    );
    expect(del).not.toHaveBeenCalled();

    await fireEvent.changeText(field(), ' Ada L. ');
    await fireEvent.press(button(new RegExp(`^${t('deleteAccount')}`)));
    await waitFor(() => expect(del).toHaveBeenCalled());
    await waitFor(() => expect(signOut).toHaveBeenCalledTimes(1));
    expect(del).toHaveBeenCalledWith('/api/user/me', { signal: expect.any(AbortSignal) });
    expect(await screen.findByText(t('accountDeleted'))).toBeTruthy();
  });

  it('keeps the session and the dialog when deletion fails', async () => {
    del.mockResolvedValue({ response: { ok: false, status: 400 } });
    await fireEvent.press(button(new RegExp(`^${t('deleteAccount')}`)));
    await fireEvent.changeText(screen.getByLabelText(t('displayName')), 'Ada L.');
    await fireEvent.press(button(new RegExp(`^${t('deleteAccount')}`)));
    expect(await screen.findByText(t('errorDeletingAccount'))).toBeTruthy();
    expect(signOut).not.toHaveBeenCalled();
    expect(button(new RegExp(`^${t('deleteAccount')}`)).props.accessibilityState.disabled).toBe(
      false,
    ); // retry
  });

  it('names a timeout when the deletion request is aborted (CACHE-06)', async () => {
    del.mockRejectedValue(Object.assign(new Error('x'), { name: 'AbortError' }));
    await fireEvent.press(button(new RegExp(`^${t('deleteAccount')}`)));
    await fireEvent.changeText(screen.getByLabelText(t('displayName')), 'Ada L.');
    await fireEvent.press(button(new RegExp(`^${t('deleteAccount')}`)));
    expect(await screen.findByText(t('requestTimeout'))).toBeTruthy();
    expect(signOut).not.toHaveBeenCalled();
  });
});
