import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { I18nextProvider } from 'react-i18next';
import ItemDetailScreen from '../app/items/[itemType]/[itemId]';
import { ToastProvider } from '../components/toast';
import { i18n } from '../lib/i18n';

import { starFills } from './star-fills';

const mockPush = jest.fn();
const mockBack = jest.fn();
const mockReplace = jest.fn();
let mockCanGoBack = true;
let mockParams = { itemType: 'cheese', itemId: '7' };
jest.mock('expo-router', () => ({
  useRouter: () => ({
    push: mockPush,
    back: mockBack,
    canGoBack: () => mockCanGoBack,
    replace: mockReplace,
  }),
  useLocalSearchParams: () => mockParams,
  Stack: { Screen: () => null },
}));

const mockQuery = jest.fn();
const mockItem = jest.fn();
const mockDelete = jest.fn();
const mockPut = jest.fn();
jest.mock('../lib/api', () => ({
  client: {
    GET: jest.fn(),
    DELETE: (...a: unknown[]) => mockDelete(...a),
    PUT: (...a: unknown[]) => mockPut(...a),
  },
  $api: {
    useQuery: (_m: string, path: string, _p: unknown, o?: { select?: (d: unknown) => unknown }) => {
      const r = mockQuery(path);
      return o?.select && r.data ? { ...r, data: o.select(r.data) } : r;
    },
  },
}));
jest.mock('../lib/use-item', () => ({
  itemKey: () => ['item'],
  useItem: () => mockItem(),
}));

const t = (key: string, vars?: Record<string, unknown>) => i18n.t(key, vars ?? {});
const field = (key: string, order: number, field_type: string, display: object | null = null) => ({
  key,
  label: { fr: key.toUpperCase(), en: key.toUpperCase() },
  field_type,
  order,
  options: [],
  display,
});
const schema = (extra: object = {}) => ({
  name: 'cheese',
  display_name: { fr: 'Cheese', en: 'Cheese' },
  is_active: true,
  fields: [
    field('name', 1, 'text', { primary: true }),
    field('type', 2, 'text', { badge: true }),
    field('origin', 3, 'text'),
    field('age', 4, 'number'),
    field('raw', 5, 'checkbox'),
    field('blank', 6, 'text'),
    field('description', 7, 'textarea'),
  ],
  ...extra,
});
const item = (extra: object = {}) => ({
  id: 7,
  user_id: 1,
  name: 'Comté',
  type: 'Hard',
  origin: 'France',
  age: 12,
  raw: true,
  blank: '',
  description: 'Nutty',
  image_url: null,
  ...extra,
});
const rating = (ID: number, user_id: number, extra: object = {}) => ({
  ID,
  user_id,
  item_id: 7,
  grade: 4.5,
  note: '',
  user: { display_name: `User ${user_id}`, avatar: '' },
  ...extra,
});

let data: Record<string, unknown>;
beforeEach(() => {
  mockCanGoBack = true;
  jest.clearAllMocks();
  mockParams = { itemType: 'cheese', itemId: '7' };
  data = {
    '/api/schemas': { data: { schemas: [schema()] } },
    '/api/user/me': { data: { ID: 1 } },
    '/api/rating/viewer/{id}': { data: [] },
    '/api/stats/community/{id}': { data: undefined },
  };
  mockQuery.mockImplementation((path: string) => ({
    refetch: jest.fn(),
    ...(data[path] as object),
  }));
  mockItem.mockReturnValue({ data: item(), refetch: jest.fn() });
});

let queryClient: QueryClient;
afterEach(() => queryClient?.clear()); // else the gc timers keep Jest alive
const mount = () => {
  queryClient = new QueryClient();
  return render(
    <QueryClientProvider client={queryClient}>
      <I18nextProvider i18n={i18n}>
        <ToastProvider>
          <ItemDetailScreen />
        </ToastProvider>
      </I18nextProvider>
    </QueryClientProvider>,
  );
};

describe('item detail', () => {
  it('renders schema rows in order, skipping blanks, name, description and the badge (DET-04/05)', async () => {
    await mount();
    expect(screen.getByText('Comté')).toBeTruthy();
    expect(screen.getByText('Hard')).toBeTruthy(); // badge
    expect(screen.getByLabelText('ORIGIN: France')).toBeTruthy();
    expect(screen.getByLabelText('AGE: 12')).toBeTruthy();
    expect(screen.queryByLabelText(/^BLANK/)).toBeNull();
    expect(screen.queryByLabelText(/^TYPE/)).toBeNull();
    expect(screen.getByText('Nutty')).toBeTruthy();
  });

  it('shows a checkbox as localized Yes/No, never true/false (D-25)', async () => {
    await mount();
    expect(screen.getByLabelText(`RAW: ${t('yes')}`)).toBeTruthy();
    expect(screen.queryByText('true')).toBeNull();
  });

  it('shows edit to the item owner, linking to the edit route (D-09)', async () => {
    await mount();
    await fireEvent.press(screen.getByLabelText(t('editItemTooltip')));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/items/[itemType]/edit/[itemId]',
      params: { itemType: 'cheese', itemId: '7' },
    });
  });

  it('hides edit from other users (D-09)', async () => {
    mockItem.mockReturnValue({ data: item({ user_id: 2 }), refetch: jest.fn() });
    await mount();
    expect(screen.queryByLabelText(t('editItemTooltip'))).toBeNull();
  });

  it('shows the community stats (DET-07)', async () => {
    data['/api/stats/community/{id}'] = { data: { average_rating: 4.25, total_ratings: 2 } };
    await mount();
    expect(screen.getByText(t('ratingsCount', { count: 2 }))).toBeTruthy();
    expect(screen.getByText(t('averageRating', { rating: '4.3' }))).toBeTruthy();
    // 4.25 rounds to the nearest half star before drawing, as web does.
    expect(starFills(screen.getByLabelText('4.3/5'))).toEqual([20, 20, 20, 20, 10]);
  });

  it('shows the empty community message without ratings (DET-07)', async () => {
    await mount();
    expect(screen.getByText(t('noRatingsYet'))).toBeTruthy();
  });

  it('prompts to rate when the viewer has no rating, linking to create (DET-08)', async () => {
    await mount();
    expect(screen.getByText(t('haventRatedYet', { itemName: 'Comté' }))).toBeTruthy();
    await fireEvent.press(screen.getByText(t('rateThisItem', { itemType: 'Cheese' })));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/rating/create/[itemType]/[itemId]',
      params: { itemType: 'cheese', itemId: '7' },
    });
  });

  it("shows the viewer's own rating and recommendations from others (DET-08/09)", async () => {
    data['/api/rating/viewer/{id}'] = {
      data: [
        rating(10, 1, { grade: 3, note: 'Mine' }),
        rating(11, 2, { note: 'Great' }),
        rating(12, 3, { user: { display_name: '', avatar: '' } }),
        rating(13, 4, { item_id: 99 }),
      ],
    };
    await mount();
    expect(screen.getByText('Mine')).toBeTruthy();
    expect(screen.getByText('User 2')).toBeTruthy();
    expect(screen.getByText('Great')).toBeTruthy();
    expect(screen.getByText(t('anonymousUser'))).toBeTruthy();
    expect(screen.queryByText('User 4')).toBeNull();
    await fireEvent.press(screen.getByLabelText(t('editRating')));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/rating/edit/[ratingId]',
      params: { ratingId: '10' },
    });
  });

  describe('my rating actions (DET-08, RATE-10)', () => {
    beforeEach(() => {
      data['/api/rating/viewer/{id}'] = { data: [rating(10, 1, { grade: 3, note: 'Mine' })] };
    });

    describe('share (SHARE-02..10, DET-10, D-23, D-28)', () => {
      const user = (ID: number, display_name: string) => ({
        ID,
        display_name,
        full_name: display_name,
        avatar: '',
      });
      beforeEach(() => {
        data['/api/rating/viewer/{id}'] = {
          data: [rating(10, 1, { viewers: [user(1, 'Me'), user(2, 'Bob')] })],
        };
        data['/api/users/shareable'] = {
          data: {
            previous_connections: [user(2, 'Bob')],
            discoverable: [user(3, 'amy'), user(4, 'Cat')],
          },
        };
        mockPut.mockResolvedValue({ response: { ok: true, status: 200 } });
      });
      const open = async () => {
        await mount();
        await fireEvent.press(screen.getByLabelText(t('shareRating')));
      };
      const calls = () => mockPut.mock.calls.map(([path, o]) => [path, o.body.user_ids]);

      it('lists merged, sorted users with the current viewers checked', async () => {
        await open();
        const boxes = screen.getAllByRole('checkbox');
        expect(boxes.map((b) => b.props.accessibilityLabel)).toEqual(['amy', 'Bob', 'Cat']);
        expect(boxes.map((b) => b.props.accessibilityState.checked)).toEqual([false, true, false]);
        expect(screen.getByText(t('noChanges'))).toBeTruthy();
      });

      it('shares new users and hides removed ones, share first, then toasts and invalidates', async () => {
        await open();
        const spy = jest.spyOn(queryClient, 'invalidateQueries');
        await fireEvent.press(screen.getByRole('checkbox', { name: 'amy' }));
        await fireEvent.press(screen.getByRole('checkbox', { name: 'Bob' }));
        await fireEvent.press(screen.getByText(t('saveChanges')));
        await waitFor(() => expect(screen.getByText(t('sharingPreferencesUpdated'))).toBeTruthy());
        expect(calls()).toEqual([
          ['/api/rating/{id}/share', [3]],
          ['/api/rating/{id}/hide', [2]],
        ]);
        const keys = spy.mock.calls.map(([f]) => f?.queryKey?.[1]);
        expect(keys).toEqual(
          expect.arrayContaining([
            '/api/rating/viewer/{id}',
            '/api/stats/community/{id}',
            '/api/rating/{id}',
            '/api/items/{type}',
          ]),
        );
        expect(screen.queryByText(t('shareRatingWith'))).toBeNull();
      });

      it('cannot be closed while a save runs', async () => {
        let finish: (v: unknown) => void = () => {};
        mockPut.mockReturnValue(new Promise((resolve) => (finish = resolve)));
        await open();
        await fireEvent.press(screen.getByRole('checkbox', { name: 'amy' }));
        await fireEvent.press(screen.getByText(t('saveChanges')));
        await waitFor(() =>
          expect(screen.getByRole('button', { name: t('cancel') })).toBeDisabled(),
        );
        await fireEvent.press(screen.getByLabelText(t('close')));
        expect(screen.getByText(t('shareRatingWith'))).toBeTruthy();
        finish({ response: { ok: true, status: 200 } });
        await waitFor(() => expect(screen.queryByText(t('shareRatingWith'))).toBeNull());
      });

      it('make private deselects everyone and hides them', async () => {
        await open();
        await fireEvent.press(screen.getByText(t('makePrivate')));
        await fireEvent.press(screen.getByText(t('saveChanges')));
        await waitFor(() =>
          expect(screen.getByText(t('ratingUnsharedFromUsers', { count: 1 }))).toBeTruthy(),
        );
        expect(calls()).toEqual([['/api/rating/{id}/hide', [2]]]);
      });

      it('aborts on a failed share: no hide, a clear error, no server text, dialog stays', async () => {
        mockPut.mockResolvedValue({
          response: { ok: false, status: 400 },
          error: { error: 'pq: boom' },
        });
        await open();
        await fireEvent.press(screen.getByRole('checkbox', { name: 'amy' }));
        await fireEvent.press(screen.getByRole('checkbox', { name: 'Bob' }));
        await fireEvent.press(screen.getByText(t('saveChanges')));
        await waitFor(() => expect(screen.getByText(t('shareRatingError'))).toBeTruthy());
        expect(calls()).toEqual([['/api/rating/{id}/share', [3]]]);
        expect(screen.queryByText(/boom/)).toBeNull();
        expect(screen.getByText(t('shareRatingWith'))).toBeTruthy();
      });

      it('lists a current viewer missing from the shareable users and can remove them', async () => {
        data['/api/users/shareable'] = {
          data: { previous_connections: [], discoverable: [user(3, 'amy')] },
        };
        await open();
        const boxes = screen.getAllByRole('checkbox');
        expect(boxes.map((b) => b.props.accessibilityLabel)).toEqual(['amy', 'Bob']);
        await fireEvent.press(screen.getByText(t('makePrivate')));
        await fireEvent.press(screen.getByText(t('saveChanges')));
        await waitFor(() => expect(calls()).toEqual([['/api/rating/{id}/hide', [2]]]));
      });

      it('shows the empty state when nobody can receive the rating', async () => {
        data['/api/rating/viewer/{id}'] = { data: [rating(10, 1, { viewers: [user(1, 'Me')] })] };
        data['/api/users/shareable'] = { data: { previous_connections: [], discoverable: [] } };
        await open();
        expect(screen.getByText(t('noUsersAvailable'))).toBeTruthy();
      });

      it('shows a retryable error when the users fail to load', async () => {
        const refetch = jest.fn();
        data['/api/users/shareable'] = { isError: true, refetch };
        await open();
        await fireEvent.press(screen.getByText(t('tryAgain')));
        expect(refetch).toHaveBeenCalled();
      });

      it('says why the users failed to load', async () => {
        data['/api/users/shareable'] = { isError: true, error: { status: 500 } };
        await open();
        expect(screen.getByText(t('serverError'))).toBeTruthy();
      });

      it('shows loading while the users load', async () => {
        data['/api/users/shareable'] = { data: undefined };
        await open();
        expect(screen.getByText(t('loadingUsers'))).toBeTruthy();
      });
    });

    it('deletes after confirming, refreshes ratings and shows the result (D-24)', async () => {
      mockDelete.mockResolvedValue({ response: { ok: true, status: 200 } });
      await mount();
      const spy = jest.spyOn(queryClient, 'invalidateQueries');
      await fireEvent.press(screen.getByLabelText(t('deleteRating')));
      expect(screen.getByText(t('deleteRatingConfirmation'))).toBeTruthy();
      await fireEvent.press(screen.getByText(t('delete')));
      await waitFor(() => expect(screen.getByText(t('ratingDeleted'))).toBeTruthy());
      expect(mockDelete).toHaveBeenCalledWith('/api/rating/{id}', {
        params: { path: { id: 10 } },
      });
      const keys = spy.mock.calls.map(([f]) => f?.queryKey?.[1]);
      expect(keys).toEqual(
        expect.arrayContaining([
          '/api/rating/viewer/{id}',
          '/api/stats/community/{id}',
          '/api/items/{type}',
          '/api/stats/type/{type}',
        ]),
      );
    });

    it('does not delete when cancelled', async () => {
      await mount();
      await fireEvent.press(screen.getByLabelText(t('deleteRating')));
      await fireEvent.press(screen.getByText(t('cancel')));
      expect(mockDelete).not.toHaveBeenCalled();
    });

    it('shows an error toast when the delete fails', async () => {
      mockDelete.mockResolvedValue({ response: { ok: false, status: 400 } });
      await mount();
      await fireEvent.press(screen.getByLabelText(t('deleteRating')));
      await fireEvent.press(screen.getByText(t('delete')));
      await waitFor(() => expect(screen.getByText(t('couldNotDeleteRating'))).toBeTruthy());
    });

    it('names a timeout or a server error when the delete fails (CACHE-06)', async () => {
      mockDelete.mockRejectedValue(Object.assign(new Error('x'), { name: 'TimeoutError' }));
      await mount();
      await fireEvent.press(screen.getByLabelText(t('deleteRating')));
      await fireEvent.press(screen.getByText(t('delete')));
      await waitFor(() => expect(screen.getByText(t('requestTimeout'))).toBeTruthy());
    });
  });

  it('opens and closes the full-screen image viewer (DET-06)', async () => {
    mockItem.mockReturnValue({ data: item({ image_url: 'https://x/i.jpg' }), refetch: jest.fn() });
    await mount();
    expect(screen.queryByTestId('viewer-image')).toBeNull();
    await fireEvent.press(screen.getByLabelText(t('imageLabel')));
    expect(screen.getByTestId('viewer-image')).toBeTruthy();
    await fireEvent.press(screen.getByLabelText(t('close')));
    expect(screen.queryByTestId('viewer-image')).toBeNull();
  });

  it('shows a spinner while loading', async () => {
    mockItem.mockReturnValue({ data: undefined, refetch: jest.fn() });
    await mount();
    expect(screen.getByTestId('item-spinner')).toBeTruthy();
  });

  it('shows not found for a missing item, with a way back (DET-01, DET-11)', async () => {
    mockItem.mockReturnValue({ data: null, refetch: jest.fn() });
    await mount();
    expect(screen.getByText(t('itemNotFound'))).toBeTruthy();
    await fireEvent.press(screen.getByText(t('goBack')));
    expect(mockBack).toHaveBeenCalled();
  });

  it('goes to the item list when there is nothing to go back to (NAV-06)', async () => {
    mockCanGoBack = false;
    mockItem.mockReturnValue({ data: null, refetch: jest.fn() });
    await mount();
    await fireEvent.press(screen.getByText(t('goBack')));
    expect(mockReplace).toHaveBeenCalledWith({
      pathname: '/items/[itemType]',
      params: { itemType: 'cheese' },
    });
  });

  it('shows not found for an unknown or inactive type (DET-11, D-05)', async () => {
    data['/api/schemas'] = { data: { schemas: [] } };
    await mount();
    expect(screen.getByText(t('itemNotFound'))).toBeTruthy();
  });

  it('keeps the page when a background refetch fails', async () => {
    mockItem.mockReturnValue({ data: item(), isError: true, refetch: jest.fn() });
    await mount();
    expect(screen.getByText('Comté')).toBeTruthy();
    expect(screen.queryByText(t('failedToLoadItem'))).toBeNull();
  });

  it('shows a retry on a failed load', async () => {
    const refetch = jest.fn();
    mockItem.mockReturnValue({ isError: true, refetch });
    await mount();
    expect(screen.getByText(t('failedToLoadItem'))).toBeTruthy();
    await fireEvent.press(screen.getByText(t('retry')));
    expect(refetch).toHaveBeenCalled();
  });

  it('shows not found for a non-numeric id (NAV-04)', async () => {
    mockParams = { itemType: 'cheese', itemId: 'abc' };
    await mount();
    expect(screen.getByText(t('pageNotFound'))).toBeTruthy();
  });
});
