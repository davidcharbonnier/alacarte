import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { I18nextProvider } from 'react-i18next';
import Privacy from '../app/privacy';
import { ToastProvider } from '../components/toast';
import { i18n } from '../lib/i18n';
import { ThemeProvider } from '../lib/theme';

const mockBack = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: mockBack, canGoBack: () => true, replace: jest.fn() }),
}));

const mockQuery = jest.fn();
const mockPut = jest.fn();
const mockPatch = jest.fn();
jest.mock('../lib/api', () => ({
  client: {
    PUT: (...a: unknown[]) => mockPut(...a),
    PATCH: (...a: unknown[]) => mockPatch(...a),
  },
  $api: {
    queryOptions: () => ({ queryKey: ['me'] }),
    useQuery: (_m: string, path: string, _p: unknown, o?: { select?: (d: unknown) => unknown }) => {
      const r = mockQuery(path);
      return o?.select && r.data ? { ...r, data: o.select(r.data) } : r;
    },
  },
}));

const t = (key: string, vars?: Record<string, unknown>) => i18n.t(key, vars ?? {});
const user = (ID: number, display_name: string) => ({
  ID,
  display_name,
  full_name: '',
  avatar: '',
});
const rating = (ID: number, name: string, schema_id: number, viewers: object[], user_id = 1) => ({
  ID,
  user_id,
  item_id: ID + 100,
  grade: 4.5,
  note: '',
  user: user(user_id, 'Me'),
  item: { id: ID + 100, name, schema_id },
  viewers,
});

const queryClient = new QueryClient();
let data: Record<string, unknown>;
beforeEach(async () => {
  jest.clearAllMocks();
  await i18n.changeLanguage('en');
  data = {
    '/api/user/me': { data: { ID: 1, discoverable: false } },
    '/api/rating/viewer/{id}': {
      data: [
        rating(1, 'Comté', 10, [user(1, 'Me'), user(2, 'Bob')]),
        rating(2, 'Aubrac', 10, [user(2, 'Bob'), user(3, 'amy')]),
        rating(3, 'Gin', 20, [user(3, 'amy')]),
        rating(4, 'Private', 10, [user(1, 'Me')]),
        rating(5, 'Theirs', 10, [user(1, 'Me')], 9),
      ],
    },
    '/api/schemas': {
      data: {
        schemas: [
          { id: 10, display_name: { fr: 'Cheese', en: 'Cheese' } },
          { id: 20, display_name: { fr: 'Gin', en: 'Gin' } },
        ],
      },
    },
    // Nobody is discoverable: the viewers must still be listed from the ratings.
    '/api/users/shareable': { data: { previous_connections: [], discoverable: [] } },
  };
  mockQuery.mockImplementation((path: string) => data[path] ?? { data: undefined });
  mockPut.mockResolvedValue({ response: { ok: true }, data: {} });
  mockPatch.mockResolvedValue({
    response: { ok: true },
    data: { user: { ID: 1, discoverable: true } },
  });
  await mount();
});
afterEach(() => queryClient.clear());
afterAll(() => i18n.changeLanguage('en'));

const mount = () =>
  render(
    <I18nextProvider i18n={i18n}>
      <QueryClientProvider client={queryClient}>
        <ThemeProvider>
          <ToastProvider>
            <Privacy />
          </ToastProvider>
        </ThemeProvider>
      </QueryClientProvider>
    </I18nextProvider>,
  );

const manage = (name: string) => screen.getByLabelText(`${t('manageSharingForRating')}: ${name}`);

describe('privacy screen (PRIV-01..10)', () => {
  it('summarises own shared ratings and recipients by id (PRIV-02)', () => {
    expect(screen.getByText(t('privacyOverview'))).toBeTruthy();
    expect(screen.getByText(t('sharedRatingsCount', { count: 3 }))).toBeTruthy();
    expect(screen.getByText(t('recipientsCount', { count: 2 }))).toBeTruthy();
  });

  it('goes back to the previous screen', async () => {
    await fireEvent.press(screen.getByRole('button', { name: t('back') }));
    expect(mockBack).toHaveBeenCalled();
  });

  it('switches discoverable on with a toast and caches the returned user (PRIV-03)', async () => {
    const spy = jest.spyOn(queryClient, 'setQueryData');
    await fireEvent.press(screen.getByRole('switch', { name: t('discoverableForSharing') }));
    await waitFor(() => expect(screen.getByText(t('discoverabilityEnabled'))).toBeTruthy());
    expect(mockPatch).toHaveBeenCalledWith('/api/user/me', { body: { discoverable: true } });
    expect(spy).toHaveBeenCalledWith(['me'], { ID: 1, discoverable: true });
  });

  it('shows the failure toast, never the server text (PRIV-03)', async () => {
    mockPatch.mockResolvedValue({ response: { ok: false }, error: { error: 'pq: boom' } });
    await fireEvent.press(screen.getByRole('switch', { name: t('discoverableForSharing') }));
    await waitFor(() => expect(screen.getByText(t('errorUpdatingSettings'))).toBeTruthy());
    expect(screen.queryByText(/boom/)).toBeNull();
  });

  it('makes all ratings private after a confirmation (PRIV-05)', async () => {
    const spy = jest.spyOn(queryClient, 'invalidateQueries');
    await fireEvent.press(screen.getByText(t('makeAllRatingsPrivate')));
    expect(screen.getByText(t('makeAllPrivateWarning', { count: 3 }))).toBeTruthy();
    expect(mockPut).not.toHaveBeenCalled();
    await fireEvent.press(screen.getAllByText(t('makeAllRatingsPrivate')).at(-1) as never);
    await waitFor(() => expect(screen.getByText(t('allRatingsMadePrivate'))).toBeTruthy());
    expect(mockPut).toHaveBeenCalledWith('/api/rating/bulk/private');
    expect(spy.mock.calls.map(([f]) => f?.queryKey?.[1])).toEqual(
      expect.arrayContaining(['/api/rating/viewer/{id}', '/api/users/shareable']),
    );
  });

  it('keeps the bulk rows as buttons, disabled and busy, while a bulk call runs', async () => {
    mockPut.mockReturnValue(new Promise(() => {})); // never settles; the press must not be awaited
    await fireEvent.press(screen.getByText(t('makeAllRatingsPrivate')));
    void fireEvent.press(screen.getAllByText(t('makeAllRatingsPrivate')).at(-1) as never);
    await waitFor(() => expect(manage('Comté').props.accessibilityState.disabled).toBe(true));
    const row = screen.getByRole('button', { name: new RegExp(t('removePersonFromAllShares')) });
    expect(row.props.accessibilityState).toEqual({ disabled: true, busy: true });
  });

  it('keeps the privacy failure toast generic (PRIV-05)', async () => {
    mockPut.mockResolvedValue({ response: { ok: false }, error: { error: 'pq: boom' } });
    await fireEvent.press(screen.getByText(t('makeAllRatingsPrivate')));
    await fireEvent.press(screen.getAllByText(t('makeAllRatingsPrivate')).at(-1) as never);
    await waitFor(() => expect(screen.getByText(t('errorMakingRatingsPrivate'))).toBeTruthy());
    expect(screen.queryByText(/boom/)).toBeNull();
  });

  it('removes a recipient from every share, listed from the ratings (PRIV-06)', async () => {
    await fireEvent.press(screen.getByText(t('removePersonFromAllShares')));
    const names = screen
      .getAllByRole('button')
      .map((b) => b.props.accessibilityLabel)
      .filter((l) => l === 'amy' || l === 'Bob');
    expect(names).toEqual(['amy', 'Bob']);
    expect(screen.getAllByText(t('sharedRatingsWithUser', { count: 2 }))).toHaveLength(2);
    await fireEvent.press(screen.getByRole('button', { name: 'Bob' }));
    expect(screen.getByText(t('removeUserWarning', { userName: 'Bob' }))).toBeTruthy();
    mockPut.mockResolvedValue({ response: { ok: true }, data: { ratings_affected: 2 } });
    await fireEvent.press(screen.getByText(t('removeUser')));
    await waitFor(() =>
      expect(
        screen.getByText(t('userRemovedFromShares', { userName: 'Bob', count: 2 })),
      ).toBeTruthy(),
    );
    expect(mockPut).toHaveBeenCalledWith('/api/rating/bulk/unshare/{user_id}', {
      params: { path: { user_id: 2 } },
    });
  });

  it('shows the failure toast when removing a person fails (PRIV-06)', async () => {
    mockPut.mockResolvedValue({ response: { ok: false } });
    await fireEvent.press(screen.getByText(t('removePersonFromAllShares')));
    await fireEvent.press(screen.getByRole('button', { name: 'Bob' }));
    await fireEvent.press(screen.getByText(t('removeUser')));
    await waitFor(() => expect(screen.getByText(t('errorRemovingUserFromShares'))).toBeTruthy());
  });

  it('lists shared ratings by item name with the rating item, no item fetch (PRIV-07/08)', () => {
    expect(screen.getByLabelText(`${t('manageSharingForRating')}: Aubrac`)).toBeTruthy();
    expect(screen.getByText(t('sharedWithCount', { count: 2 }))).toBeTruthy();
    expect(screen.queryByText('Private')).toBeNull();
    expect(screen.queryByText('Theirs')).toBeNull();
    expect(mockQuery.mock.calls.every(([p]) => !String(p).startsWith('/api/items'))).toBe(true);
  });

  it('filters by item type with counts (PRIV-07)', async () => {
    expect(screen.getByRole('button', { name: `${t('allFilterOption')} (3)` })).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: 'Gin (1)' }));
    expect(screen.queryByLabelText(`${t('manageSharingForRating')}: Comté`)).toBeNull();
    expect(manage('Gin')).toBeTruthy();
  });

  it('opens the share dialog with a viewer absent from the shareable users (#133 carry-over)', async () => {
    await fireEvent.press(manage('Comté'));
    expect(screen.getByText(t('shareRatingWith'))).toBeTruthy();
    expect(screen.getByRole('checkbox', { name: 'Bob' }).props.accessibilityState.checked).toBe(
      true,
    );
  });

  it('shows the empty state and hides bulk actions without shared ratings (PRIV-04/09)', async () => {
    data['/api/rating/viewer/{id}'] = { data: [rating(4, 'Private', 10, [user(1, 'Me')])] };
    await screen.unmount();
    await mount();
    expect(screen.getByText(t('noSharedRatingsYet'))).toBeTruthy();
    expect(screen.queryByText(t('makeAllRatingsPrivate'))).toBeNull();
  });

  it('shows a retryable error when the ratings fail to load', async () => {
    const refetch = jest.fn();
    data['/api/rating/viewer/{id}'] = { isError: true, refetch };
    await screen.unmount();
    await mount();
    await fireEvent.press(screen.getByText(t('tryAgain')));
    expect(refetch).toHaveBeenCalled();
  });
});
