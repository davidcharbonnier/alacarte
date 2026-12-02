import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { I18nextProvider } from 'react-i18next';
import Setup from '../app/setup';
import { client } from '../lib/api';
import { useAuth } from '../lib/auth';
import { DEBOUNCE_MS } from '../lib/availability';
import { i18n } from '../lib/i18n';

const mockUser = {
  current: { full_name: 'Ada Lovelace Byron' } as { full_name: string } | undefined,
};
jest.mock('../lib/api', () => ({
  client: { GET: jest.fn(), POST: jest.fn() },
  $api: {
    useQuery: () => ({ data: mockUser.current }),
    queryOptions: () => ({ queryKey: ['me'] }),
  },
}));
jest.mock('../lib/auth', () => ({ useAuth: jest.fn() }));

const get = client.GET as unknown as jest.Mock;
const post = client.POST as unknown as jest.Mock;
const profileCompleted = jest.fn();
const t = (key: string, options: Record<string, string> = {}) => i18n.t(key, options);
const queryClient = new QueryClient();
const tick = (ms: number) => act(() => jest.advanceTimersByTimeAsync(ms));
const submit = () => screen.getByRole('button', { name: t('completeProfile') });
const disabled = (el: { props: { accessibilityState?: { disabled?: boolean } } }) =>
  !!el.props.accessibilityState?.disabled;

const checks = (available: boolean) =>
  get.mockImplementation(async (path: string) =>
    path === '/profile/check-display-name'
      ? { data: { available }, response: { status: 200 } }
      : { data: { ID: 1, profile_completed: true }, response: { status: 200 } },
  );

async function mount() {
  await render(
    <QueryClientProvider client={queryClient}>
      <I18nextProvider i18n={i18n}>
        <Setup />
      </I18nextProvider>
    </QueryClientProvider>,
  );
}

beforeEach(() => {
  jest.useFakeTimers();
  jest.clearAllMocks();
  get.mockReset();
  post.mockReset();
  mockUser.current = { full_name: 'Ada Lovelace Byron' };
  (useAuth as jest.Mock).mockReturnValue({ profileCompleted });
  post.mockResolvedValue({ response: { ok: true, status: 200 } });
});
afterEach(() => jest.useRealTimers());
afterAll(() => queryClient.clear());

describe('Setup', () => {
  it('greets the user and prefills the display name, checked without the 1 s wait (PROF-02/03)', async () => {
    checks(true);
    await mount();
    expect(screen.getByDisplayValue('Ada B.')).toBeTruthy();
    expect(screen.getByText(t('hiUserSetupProfile', { firstName: 'Ada' }))).toBeTruthy();
    expect(disabled(submit())).toBe(true); // check pending

    await tick(0);
    expect(get).toHaveBeenCalledWith('/profile/check-display-name', {
      params: { query: { display_name: 'Ada B.' } },
    });
    expect(screen.getByText(t('displayNameAvailable'))).toBeTruthy();
    expect(disabled(submit())).toBe(false);
  });

  it('shows validation messages and does not ask the API (PROF-04)', async () => {
    mockUser.current = undefined;
    await mount();
    const input = screen.getByLabelText(t('displayName'));
    await fireEvent.changeText(input, 'a');
    expect(screen.getByText(t('displayNameTooShort'))).toBeTruthy();
    await fireEvent.changeText(input, '   ');
    expect(screen.getByText(t('displayNameRequired'))).toBeTruthy();
    await fireEvent.changeText(input, 'x'.repeat(51));
    expect(screen.getByText(t('displayNameTooLong'))).toBeTruthy();
    await tick(DEBOUNCE_MS);
    expect(get).not.toHaveBeenCalled();
    expect(disabled(submit())).toBe(true);
  });

  it('keeps submit disabled when the name is taken', async () => {
    checks(false);
    await mount();
    await tick(0);
    expect(screen.getByText(t('displayNameTaken'))).toBeTruthy();
    expect(disabled(submit())).toBe(true);
  });

  it('shows the availability error, keeps submit disabled and retries (D-16)', async () => {
    checks(true);
    get.mockRejectedValueOnce(new Error('Network request failed'));
    await mount();
    await tick(0);
    expect(screen.getByText(t('couldNotCheckAvailability'))).toBeTruthy();
    expect(screen.queryByText(t('displayNameTaken'))).toBeNull();
    expect(disabled(submit())).toBe(true);

    await fireEvent.press(screen.getByRole('button', { name: t('retry') }));
    await tick(DEBOUNCE_MS);
    expect(screen.getByText(t('displayNameAvailable'))).toBeTruthy();
    expect(disabled(submit())).toBe(false);
  });

  it('completes the profile, refreshes the user and lets the gate through (PROF-08/09)', async () => {
    checks(true);
    await mount();
    await tick(0);
    await fireEvent(screen.getByLabelText(t('discoverableByOthers')), 'valueChange', false);
    await fireEvent.changeText(screen.getByLabelText(t('displayName')), ' Ada ');
    await tick(DEBOUNCE_MS);
    await fireEvent.press(submit());
    await tick(0);

    expect(post).toHaveBeenCalledWith('/profile/complete', {
      body: { display_name: 'Ada', discoverable: false },
    });
    expect(get).toHaveBeenCalledWith('/api/user/me');
    expect(queryClient.getQueryData(['me'])).toEqual({ ID: 1, profile_completed: true });
    expect(profileCompleted).toHaveBeenCalledTimes(1);
  });

  it('shows a banner and stays on the screen when the submit fails', async () => {
    checks(true);
    post
      .mockResolvedValueOnce({ response: { ok: false, status: 500 } })
      .mockRejectedValueOnce(new Error('Network request failed'));
    await mount();
    await tick(0);

    await fireEvent.press(submit());
    await tick(0);
    expect(screen.getByText(t('couldNotCompleteProfile'))).toBeTruthy();
    expect(disabled(submit())).toBe(false);

    await fireEvent.press(submit());
    await tick(0);
    expect(screen.getByText(t('couldNotCompleteProfile'))).toBeTruthy();
    expect(profileCompleted).not.toHaveBeenCalled();
  });

  it('re-checks the name after a 409 so the field turns red and submit locks', async () => {
    checks(true);
    await mount();
    await tick(0);
    post.mockResolvedValueOnce({ response: { ok: false, status: 409 } });
    checks(false);

    await fireEvent.press(submit());
    await tick(DEBOUNCE_MS);
    expect(screen.getAllByText(t('displayNameTaken')).length).toBeGreaterThan(0);
    expect(screen.queryByText(t('displayNameAvailable'))).toBeNull();
    expect(disabled(submit())).toBe(true);
  });

  it('counts characters like the API, not UTF-16 units', async () => {
    mockUser.current = undefined;
    checks(true);
    await mount();
    await fireEvent.changeText(screen.getByLabelText(t('displayName')), '😀');
    expect(screen.getByText(t('displayNameTooShort'))).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText(t('displayName')), '😀'.repeat(30));
    await tick(DEBOUNCE_MS);
    expect(screen.getByText(t('displayNameAvailable'))).toBeTruthy();
  });

  it('still completes when the user refresh fails', async () => {
    get.mockImplementation(async (path: string) => {
      if (path === '/profile/check-display-name')
        return { data: { available: true }, response: { status: 200 } };
      throw new Error('Network request failed');
    });
    await mount();
    await tick(0);
    await fireEvent.press(submit());
    await tick(0);
    expect(profileCompleted).toHaveBeenCalledTimes(1);
  });
});
