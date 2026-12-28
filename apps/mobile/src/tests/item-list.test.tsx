import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import type { ReactNode } from 'react';
import { I18nextProvider } from 'react-i18next';
import ItemList from '../app/items/[itemType]';
import { i18n } from '../lib/i18n';
import { NO_FILTERS, rememberFilters } from '../lib/item-filters';
import { rememberTab } from '../lib/items';

const mockReplace = jest.fn();
const mockPush = jest.fn();
let mockParams: { itemType: string } = { itemType: 'cheese' };
jest.mock('expo-router', () => ({
  useRouter: () => ({ replace: mockReplace, push: mockPush }),
  useLocalSearchParams: () => mockParams,
  Stack: {
    // Renders the header slots the screen declares.
    Screen: ({
      options,
    }: {
      options: { headerLeft: () => ReactNode; headerTitle: () => ReactNode };
    }) => (
      <>
        {options.headerLeft()}
        {options.headerTitle()}
      </>
    ),
  },
}));

const mockRefetch = jest.fn();
const mockFetchNext = jest.fn();
const mockSchemas = jest.fn();
const mockItems = jest.fn();
const mockStats = jest.fn();
const mockRatings = jest.fn();
const mockMe = jest.fn();
jest.mock('../lib/api', () => ({
  $api: {
    useQuery: (_m: string, path: string, init: unknown, opts: unknown) => {
      if (path === '/api/schemas') return mockSchemas();
      if (path === '/api/user/me') return mockMe();
      if (path === '/api/rating/viewer/{id}') return mockRatings(init, opts);
      return mockStats(init);
    },
    useInfiniteQuery: (_m: string, _p: string, init: unknown) => mockItems(init),
    queryOptions: () => ({ queryKey: ['get', '/api/items/{type}', 'k'] }),
  },
}));

const t = (key: string, vars?: Record<string, string>) => i18n.t(key, vars ?? {});
const schema = (name: string, extra: object = {}) => ({
  name,
  display_name: { fr: name.toUpperCase(), en: name.toUpperCase() },
  icon: 'pizza',
  color: 'butter',
  is_active: true,
  fields: [
    {
      key: 'name',
      label: { fr: 'Name', en: 'Name' },
      field_type: 'text',
      order: 1,
      options: [],
      display: { primary: true },
    },
    {
      key: 'type',
      label: { fr: 'Type', en: 'Type' },
      field_type: 'text',
      order: 2,
      options: [],
      display: { badge: true },
    },
    {
      key: 'origin',
      label: { fr: 'Origin', en: 'Origin' },
      field_type: 'text',
      order: 3,
      options: [],
      display: { secondary: true },
    },
  ],
  ...extra,
});
const item = (id: number, extra: object = {}) => ({
  id,
  name: `Item ${id}`,
  type: 'Hard',
  origin: 'France',
  image_url: null,
  ...extra,
});
const page = (items: object[], extra: object = {}) => ({
  items,
  page: 1,
  per_page: 20,
  total: items.length,
  total_pages: 1,
  ...extra,
});
const withItems = (pages: object[], extra: object = {}) =>
  mockItems.mockReturnValue({
    data: { pages, pageParams: pages.map((_, i) => i + 1) },
    hasNextPage: false,
    refetch: mockRefetch,
    fetchNextPage: mockFetchNext,
    ...extra,
  });

const queryClient = new QueryClient();
const invalidate = jest.spyOn(queryClient, 'invalidateQueries').mockResolvedValue();
const mount = () =>
  render(
    <QueryClientProvider client={queryClient}>
      <I18nextProvider i18n={i18n}>
        <ItemList />
      </I18nextProvider>
    </QueryClientProvider>,
  );

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = { itemType: 'cheese' };
  mockSchemas.mockReturnValue({
    data: { schemas: [schema('cheese'), schema('gin'), schema('beta', { is_active: false })] },
    refetch: jest.fn(),
  });
  mockStats.mockReturnValue({ data: undefined });
  mockMe.mockReturnValue({ data: { ID: 7 } });
  mockRatings.mockReturnValue({ data: [] });
  rememberTab('cheese', 'all');
  rememberTab('gin', 'all');
  rememberFilters('cheese', NO_FILTERS);
  rememberFilters('gin', NO_FILTERS);
  withItems([page([item(1), item(2, { type: '' })])]);
});

describe('item list', () => {
  it('shows cards with badge, subtitle and a grey 0 without stats (LIST-08/09)', async () => {
    await mount();
    expect(screen.getByText('Item 1')).toBeTruthy();
    expect(screen.getAllByText('Hard')).toHaveLength(1);
    expect(screen.getAllByText('France')).toHaveLength(2);
    expect(screen.getAllByText('0')).toHaveLength(2);
  });

  it('shows the community badge from the stats (LIST-09)', async () => {
    mockStats.mockImplementation((init: { params: { path: { id: number } } }) => ({
      data: init.params.path.id === 1 ? { average_rating: 4.25, total_ratings: 8 } : undefined,
    }));
    await mount();
    expect(screen.getByText('4.3 (8)')).toBeTruthy();
    expect(screen.getByLabelText(`${t('communityRatings')}: 4.3 (8)`)).toBeTruthy();
    expect(screen.getAllByText('0')).toHaveLength(1);
  });

  it('formats badge grades with the language decimal separator (I18N-09)', async () => {
    await act(() => i18n.changeLanguage('fr'));
    try {
      mockStats.mockReturnValue({ data: { average_rating: 4.5, total_ratings: 8 } });
      mockRatings.mockReturnValue({ data: [rating(1, 7, 3.5)] });
      await mount();
      expect(screen.getAllByText('4,5 (8)').length).toBeGreaterThan(0);
      await fireEvent.press(screen.getByRole('tab', { name: t('myItemsTab') }));
      expect(screen.getByText('3,5')).toBeTruthy();
    } finally {
      await act(() => i18n.changeLanguage('en'));
    }
  });

  it('asks for stats of the rendered items only (CACHE-03)', async () => {
    withItems([page(Array.from({ length: 60 }, (_, i) => item(i + 1)))]);
    await mount();
    const ids = mockStats.mock.calls.map(([init]) => init.params.path.id);
    expect(ids).toContain(1);
    expect(ids).not.toContain(60);
  });

  it('opens the item detail on a card tap', async () => {
    await mount();
    await fireEvent.press(screen.getByRole('button', { name: /Item 2/ }));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/items/[itemType]/[itemId]',
      params: { itemType: 'cheese', itemId: '2' },
    });
  });

  it('loads the next page near the end and shows the spinner row (LIST-06)', async () => {
    withItems([page([item(1)], { total_pages: 2 })], { hasNextPage: true });
    await mount();
    expect(screen.getByTestId('items-next-spinner')).toBeTruthy();
    await fireEvent(screen.getByTestId('items-list'), 'endReached');
    expect(mockFetchNext).toHaveBeenCalledTimes(1);
  });

  it('does not page after a page error, and Retry loads it', async () => {
    withItems([page([item(1)])], { hasNextPage: true, isFetchNextPageError: true });
    await mount();
    await fireEvent(screen.getByTestId('items-list'), 'endReached');
    expect(mockFetchNext).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByRole('button', { name: t('retry') }));
    expect(mockFetchNext).toHaveBeenCalledTimes(1);
  });

  it('does not page while a page is loading', async () => {
    withItems([page([item(1)])], { hasNextPage: true, isFetchingNextPage: true });
    await mount();
    await fireEvent(screen.getByTestId('items-list'), 'endReached');
    expect(mockFetchNext).not.toHaveBeenCalled();
  });

  it('waits for a background refetch of cached pages, then pages', async () => {
    let done: () => void = () => {};
    mockRefetch.mockReturnValueOnce(new Promise<void>((r) => (done = r)));
    withItems([page([item(1)])], { hasNextPage: true, isFetching: true });
    await mount();
    await act(async () => {
      screen.getByTestId('items-list').props.onEndReached();
    });
    expect(mockRefetch).toHaveBeenCalledWith({ cancelRefetch: false });
    expect(mockFetchNext).not.toHaveBeenCalled();
    await act(async () => done());
    expect(mockFetchNext).toHaveBeenCalledTimes(1);
  });

  it('does not page while a pull-to-refresh reloads page 1', async () => {
    mockRefetch.mockReturnValueOnce(new Promise(() => {}));
    withItems([page([item(1)])], { hasNextPage: true });
    await mount();
    await act(async () => {
      screen.getByTestId('items-list').props.refreshControl.props.onRefresh();
    });
    await fireEvent(screen.getByTestId('items-list'), 'endReached');
    expect(mockFetchNext).not.toHaveBeenCalled();
  });

  it('shows the end footer when everything is loaded (LIST-06)', async () => {
    await mount();
    expect(screen.getByText(t('allItemsLoaded'))).toBeTruthy();
  });

  it('pads the list 96 px under the last card and offers the add button (LIST-05/06)', async () => {
    await mount();
    expect(screen.getByTestId('items-list').props.contentContainerStyle.paddingBottom).toBe(96);
    await fireEvent.press(
      screen.getByRole('button', { name: t('addItem', { itemType: 'CHEESE' }) }),
    );
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/items/[itemType]/create',
      params: { itemType: 'cheese' },
    });
  });

  it('shows the empty state with a create button (LIST-11)', async () => {
    withItems([page([])]);
    await mount();
    expect(screen.getByText(t('noItemsAvailable', { itemType: 'CHEESE' }))).toBeTruthy();
    expect(screen.getByText(t('addFirstItem', { itemType: 'CHEESE' }))).toBeTruthy();
    await fireEvent.press(
      screen.getByRole('button', { name: t('addFirstItemButton', { itemType: 'CHEESE' }) }),
    );
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/items/[itemType]/create',
      params: { itemType: 'cheese' },
    });
  });

  it('shows a spinner while loading and an error with Retry when nothing loaded', async () => {
    mockItems.mockReturnValue({ data: undefined, refetch: mockRefetch });
    const { unmount } = await mount();
    expect(screen.getByTestId('items-spinner')).toBeTruthy();
    await unmount();
    mockItems.mockReturnValue({ data: undefined, isError: true, refetch: mockRefetch });
    await mount();
    expect(screen.getByText(t('failedToLoadItems'))).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: t('retry') }));
    expect(mockRefetch).toHaveBeenCalled();
  });

  it('names the cause under the load error (CACHE-06)', async () => {
    mockItems.mockReturnValue({
      data: undefined,
      isError: true,
      error: new TypeError('Network request failed'),
      refetch: mockRefetch,
    });
    await mount();
    expect(screen.getByText(t('connectionFailedCheckNetwork'))).toBeTruthy();
  });

  it('keeps the list when a refetch fails', async () => {
    withItems([page([item(1)])], { isError: true });
    await mount();
    expect(screen.getByText('Item 1')).toBeTruthy();
    expect(screen.queryByText(t('failedToLoadItems'))).toBeNull();
  });

  it('pull-to-refresh keeps page 1, refetches it and clears schemas and stats (LIST-13)', async () => {
    const setData = jest.spyOn(queryClient, 'setQueryData');
    await mount();
    await act(() => screen.getByTestId('items-list').props.refreshControl.props.onRefresh());
    const trim = setData.mock.calls[0][1] as (d: unknown) => unknown;
    expect(trim({ pages: ['p1', 'p2'], pageParams: [1, 2] })).toEqual({
      pages: ['p1'],
      pageParams: [1],
    });
    expect(trim(undefined)).toBeUndefined();
    expect(mockRefetch).toHaveBeenCalled();
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['get', '/api/schemas'] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['get', '/api/stats/community/{id}'] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['get', '/api/rating/viewer/{id}'] });
  });

  it('loads the viewer ratings of the signed-in user on open (LIST-14, D-28)', async () => {
    await mount();
    const [init, opts] = mockRatings.mock.calls[0];
    expect(init).toEqual({ params: { path: { id: 7 } } });
    expect(opts).toEqual({ enabled: true, staleTime: 5 * 60 * 1000 });
  });
});

describe('item list after an option rename (#313)', () => {
  const cheese = (...values: string[]) =>
    schema('cheese', {
      fields: [
        {
          key: 'type',
          label: { fr: 'Type', en: 'Type' },
          field_type: 'select',
          order: 1,
          options: values.map((value) => ({ value, label: { fr: value, en: value } })),
          display: {},
        },
      ],
    });
  const serve = (...values: string[]) =>
    mockSchemas.mockReturnValue({ data: { schemas: [cheese(...values)] }, refetch: jest.fn() });
  const requested = () => mockItems.mock.calls.map(([init]) => init.params.query['filter[type]']);
  const choose = (value: string) =>
    rememberFilters('cheese', { ...NO_FILTERS, categories: { type: value } });

  it('never requests a remembered slug the schema no longer offers', async () => {
    serve('soft_cheese');
    choose('Soft');
    await mount();
    expect(requested()).not.toContain('Soft');
  });

  it('refetches the schema on an empty category result, then drops the stale slug', async () => {
    serve('Soft');
    choose('Soft');
    withItems([page([])]);
    const view = await mount();
    expect(invalidate).toHaveBeenCalledTimes(1);
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['get', '/api/schemas'] });

    serve('soft_cheese');
    mockItems.mockClear();
    await view.rerender(
      <QueryClientProvider client={queryClient}>
        <I18nextProvider i18n={i18n}>
          <ItemList />
        </I18nextProvider>
      </QueryClientProvider>,
    );
    expect(requested().at(-1)).toBeUndefined();
    expect(mockItems).toHaveBeenCalled();
    expect(invalidate).toHaveBeenCalledTimes(1);
  });

  it('does not refetch the schema for an empty list without a category filter', async () => {
    withItems([page([])]);
    await mount();
    expect(invalidate).not.toHaveBeenCalled();
  });
});

const rating = (item_id: number, user_id: number, grade: number, viewers: object[] = []) => ({
  item_id,
  user_id,
  grade,
  viewers,
});
const openMine = async () => {
  await mount();
  mockStats.mockClear(); // the All tab mounted first
  await fireEvent.press(screen.getByRole('tab', { name: t('myItemsTab') }));
};

describe('my list tab', () => {
  it('shows both tabs with All selected by default (LIST-01)', async () => {
    await mount();
    expect(screen.getByRole('tab', { name: t('allItemsTab') }).props.accessibilityState).toEqual({
      selected: true,
    });
    expect(screen.getByRole('tab', { name: t('myItemsTab') }).props.accessibilityState).toEqual({
      selected: false,
    });
  });

  it('asks for the rated items only on My list (LIST-07)', async () => {
    await mount();
    expect(mockItems.mock.calls.at(-1)?.[0].params.query).toEqual({ per_page: 20 });
    await fireEvent.press(screen.getByRole('tab', { name: t('myItemsTab') }));
    expect(mockItems.mock.calls.at(-1)?.[0].params.query).toEqual({ per_page: 20, rated: true });
  });

  it('shows own and recommendation badges, no community stats or add button (LIST-10, 16)', async () => {
    withItems([page([item(1), item(2), item(3)])]);
    mockRatings.mockReturnValue({
      data: [
        rating(1, 7, 4.5),
        rating(1, 8, 3, [{ ID: 7 }]),
        rating(2, 8, 2, [{ ID: 7 }]),
        rating(2, 9, 5, [{ id: 7 }]),
        rating(3, 8, 1, [{ ID: 99 }]), // shared with someone else: not visible to me
      ],
    });
    await openMine();
    expect(screen.getByText('4.5')).toBeTruthy();
    expect(screen.getByLabelText(`${t('myRating')}: 4.5`)).toBeTruthy();
    expect(screen.getAllByText('1')).toHaveLength(1);
    expect(screen.getAllByText('2')).toHaveLength(1);
    expect(screen.queryByText('0')).toBeNull();
    expect(mockStats).not.toHaveBeenCalled();
    expect(screen.queryByRole('button', { name: t('addItem', { itemType: 'CHEESE' }) })).toBeNull();
  });

  it('lists the rated items before the shared-only ones (LIST-07)', async () => {
    withItems([page([item(1), item(2), item(3)])]);
    mockRatings.mockReturnValue({ data: [rating(3, 7, 4), rating(1, 8, 2, [{ ID: 7 }])] });
    await openMine();
    expect(screen.getByTestId('items-list').props.data.map((i: { id: number }) => i.id)).toEqual([
      3, 1, 2,
    ]);
  });

  it('shows the empty My list and Explore goes back to All (LIST-12)', async () => {
    withItems([page([])]);
    await openMine();
    expect(screen.getByText(t('yourListEmpty', { itemType: 'CHEESE' }))).toBeTruthy();
    expect(screen.getByText(t('rateItemsToBuild', { itemType: 'CHEESE' }))).toBeTruthy();
    await fireEvent.press(
      screen.getByRole('button', { name: t('exploreItems', { itemType: 'CHEESE' }) }),
    );
    expect(screen.getByText(t('noItemsAvailable', { itemType: 'CHEESE' }))).toBeTruthy();
  });

  it('refreshes schemas and ratings, not the community stats (LIST-13)', async () => {
    await openMine();
    await act(() => screen.getByTestId('items-list').props.refreshControl.props.onRefresh());
    expect(mockRefetch).toHaveBeenCalled();
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['get', '/api/schemas'] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['get', '/api/rating/viewer/{id}'] });
    expect(invalidate).not.toHaveBeenCalledWith({ queryKey: ['get', '/api/stats/community/{id}'] });
  });

  it('shows an error with Retry when the rated list fails (LIST-13)', async () => {
    mockItems.mockReturnValue({ data: undefined, isError: true, refetch: mockRefetch });
    await openMine();
    await fireEvent.press(screen.getByRole('button', { name: t('retry') }));
    expect(mockRefetch).toHaveBeenCalled();
  });

  it('remembers the tab per type for the session (NAV-08)', async () => {
    const { unmount } = await mount();
    await fireEvent.press(screen.getByRole('tab', { name: t('myItemsTab') }));
    await unmount();
    await mount();
    expect(screen.getByRole('tab', { name: t('myItemsTab') }).props.accessibilityState).toEqual({
      selected: true,
    });
    await unmount();
    mockParams = { itemType: 'gin' };
    await mount();
    expect(screen.getByRole('tab', { name: t('allItemsTab') }).props.accessibilityState).toEqual({
      selected: true,
    });
  });
});

const selectField = {
  key: 'type',
  label: { fr: 'Type', en: 'Type' },
  field_type: 'select',
  order: 2,
  options: [
    { value: 'soft', label: { fr: 'Soft', en: 'Soft' } },
    { value: 'blue', label: { fr: 'blue', en: 'blue' } },
    { value: 'Ébène', label: { fr: 'Ébène', en: 'Ébène' } },
    { value: 'hard', label: { fr: 'Hard', en: 'Hard' } },
  ],
  display: { badge: true },
};
const lastQuery = () => mockItems.mock.calls.at(-1)?.[0].params.query;

describe('search and filters', () => {
  beforeEach(() => {
    mockSchemas.mockReturnValue({
      data: {
        schemas: [
          schema('cheese', { fields: [...schema('cheese').fields.slice(0, 1), selectField] }),
        ],
      },
      refetch: jest.fn(),
    });
  });

  it('sends the search 300 ms after typing, on page requests of the active tab (FIL-01/06)', async () => {
    jest.useFakeTimers();
    try {
      await mount();
      const box = screen.getByLabelText(t('searchItemsByName', { itemType: 'cheese' }));
      await fireEvent.changeText(box, 'brie');
      expect(lastQuery()).toEqual({ per_page: 20 });
      await act(() => jest.advanceTimersByTimeAsync(300));
      expect(lastQuery()).toEqual({ per_page: 20, search: 'brie' });
      await fireEvent.press(screen.getByRole('button', { name: t('clearSearch') }));
      expect(lastQuery()).toEqual({ per_page: 20 });
    } finally {
      jest.useRealTimers();
    }
  });

  it('lists category options sorted ignoring case and diacritics, All clears (FIL-04/05)', async () => {
    await mount();
    expect(screen.queryByRole('button', { name: t('withPictureFilter') })).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: t('showFilters') }));
    await fireEvent.press(screen.getByRole('button', { name: t('type') }));
    expect(screen.getAllByRole('radio').map((r) => r.props.accessibilityLabel)).toEqual([
      t('allFilterOption'),
      'blue',
      'Ébène',
      'Hard',
      'Soft',
    ]);
    await fireEvent.press(screen.getByRole('radio', { name: 'Hard' }));
    expect(lastQuery()).toEqual({ per_page: 20, 'filter[type]': 'hard' });
    expect(screen.getByRole('button', { name: `${t('type')}: Hard` })).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: `${t('type')}: Hard` }));
    await fireEvent.press(screen.getByRole('radio', { name: t('allFilterOption') }));
    expect(lastQuery()).toEqual({ per_page: 20 });
  });

  it('filters by picture and keeps filters across tabs with a count badge (FIL-02/07/10)', async () => {
    await mount();
    await fireEvent.press(screen.getByRole('button', { name: t('showFilters') }));
    await fireEvent.press(screen.getByRole('button', { name: t('withPictureFilter') }));
    expect(lastQuery()).toEqual({ per_page: 20, 'filter[has_image]': true });
    expect(screen.getByRole('button', { name: `${t('hideFilters')} (1)` })).toBeTruthy();
    await fireEvent.press(screen.getByRole('tab', { name: t('myItemsTab') }));
    expect(lastQuery()).toEqual({ per_page: 20, rated: true, 'filter[has_image]': true });
  });

  it('shows the results summary while a filter is on (FIL-11)', async () => {
    withItems([page([item(1), item(2)], { total: 7 })]);
    await mount();
    expect(screen.queryByText(/Showing|Affichage/)).toBeNull();
    await fireEvent.press(screen.getByRole('button', { name: t('showFilters') }));
    await fireEvent.press(screen.getByRole('button', { name: t('withPictureFilter') }));
    expect(screen.getByText(t('showingResults', { filtered: '2', total: '7' }))).toBeTruthy();
  });

  it('shows no-results with Clear all on both tabs, not the empty-type screen (FIL-12, D-29)', async () => {
    withItems([page([])]);
    await mount();
    await fireEvent.press(screen.getByRole('button', { name: t('showFilters') }));
    await fireEvent.press(screen.getByRole('button', { name: t('withPictureFilter') }));
    expect(screen.getByText(t('noResultsFound'))).toBeTruthy();
    expect(screen.getByText(t('adjustSearchFilters'))).toBeTruthy();
    expect(screen.queryByText(t('noItemsAvailable', { itemType: 'CHEESE' }))).toBeNull();
    await fireEvent.press(screen.getByRole('tab', { name: t('myItemsTab') }));
    expect(screen.getByText(t('noResultsFound'))).toBeTruthy();
    expect(screen.queryByText(t('yourListEmpty', { itemType: 'CHEESE' }))).toBeNull();
    const clear = screen.getAllByRole('button', { name: t('clearAllFilters') });
    await fireEvent.press(clear[clear.length - 1]);
    expect(lastQuery()).toEqual({ per_page: 20, rated: true });
    expect(screen.queryByText(t('noResultsFound'))).toBeNull();
  });

  it('Clear all resets search, categories and picture (FIL-03)', async () => {
    await mount();
    await fireEvent.press(screen.getByRole('button', { name: t('showFilters') }));
    await fireEvent.press(screen.getByRole('button', { name: t('withPictureFilter') }));
    await fireEvent.press(screen.getByRole('button', { name: t('type') }));
    await fireEvent.press(screen.getByRole('radio', { name: 'Soft' }));
    await fireEvent.press(screen.getByRole('button', { name: t('clearAllFilters') }));
    expect(lastQuery()).toEqual({ per_page: 20 });
    expect(screen.queryByRole('button', { name: t('clearAllFilters') })).toBeNull();
  });
});

describe('failed viewer ratings', () => {
  it('retries the user request first when that is what failed', async () => {
    const retryMe = jest.fn();
    mockMe.mockReturnValue({ data: undefined, isError: true, refetch: retryMe });
    mockRatings.mockReturnValue({ data: undefined, refetch: jest.fn() });
    await mount();
    await fireEvent.press(screen.getByRole('tab', { name: t('myItemsTab') }));
    await fireEvent.press(screen.getByRole('button', { name: t('retry') }));
    expect(retryMe).toHaveBeenCalled();
  });

  it('shows a retryable error on My list only', async () => {
    const retry = jest.fn();
    mockRatings.mockReturnValue({ data: undefined, isError: true, refetch: retry });
    await mount();
    expect(screen.queryByText(t('failedToLoadRatings'))).toBeNull();
    await fireEvent.press(screen.getByRole('tab', { name: t('myItemsTab') }));
    expect(screen.getByText(t('failedToLoadRatings'))).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: t('retry') }));
    expect(retry).toHaveBeenCalled();
  });
});

describe('item list screen', () => {
  it('goes back to the hub (LIST-01)', async () => {
    await mount();
    await fireEvent.press(screen.getByRole('button', { name: t('backToHub') }));
    expect(mockReplace).toHaveBeenCalledWith('/home');
  });

  it('lists the active schemas in the switcher and replaces the route (LIST-02, D-04)', async () => {
    // measureInWindow has no layout under Jest: report a fixed anchor.
    jest
      .spyOn(require('react-native').View.prototype, 'measureInWindow' as never)
      .mockImplementation(((cb: (...n: number[]) => void) => cb(60, 20, 120, 40)) as never);
    await mount();
    await fireEvent.press(screen.getByRole('button', { name: 'CHEESE' }));
    expect(screen.getByRole('menuitem', { name: 'GIN' })).toBeTruthy();
    expect(screen.queryByRole('menuitem', { name: 'BETA' })).toBeNull();
    await fireEvent.press(screen.getByRole('menuitem', { name: 'GIN' }));
    expect(mockReplace).toHaveBeenCalledWith({
      pathname: '/items/[itemType]',
      params: { itemType: 'gin' },
    });
    mockReplace.mockClear();
    await fireEvent.press(screen.getByRole('button', { name: 'CHEESE' }));
    await fireEvent.press(screen.getByRole('menuitem', { name: 'CHEESE' }));
    expect(mockReplace).not.toHaveBeenCalled();
  });

  it('shows comingSoon for an inactive type and no list (LIST-03)', async () => {
    mockParams = { itemType: 'beta' };
    await mount();
    expect(screen.getByText(t('comingSoon', { itemType: 'BETA' }))).toBeTruthy();
    expect(screen.queryByTestId('items-list')).toBeNull();
  });

  it('shows comingSoon for an unknown type with the raw name', async () => {
    mockParams = { itemType: 'mead' };
    await mount();
    expect(screen.getByText(t('comingSoon', { itemType: 'mead' }))).toBeTruthy();
  });

  it('shows a spinner then the type error with Retry while schemas fail (HOME-05 style)', async () => {
    const refetch = jest.fn();
    mockSchemas.mockReturnValue({ data: undefined });
    const { unmount } = await mount();
    expect(screen.getByTestId('items-spinner')).toBeTruthy();
    await unmount();
    mockSchemas.mockReturnValue({ data: undefined, isError: true, refetch });
    await mount();
    await fireEvent.press(screen.getByRole('button', { name: t('retry') }));
    expect(refetch).toHaveBeenCalled();
    expect(screen.getByText(t('failedToLoadItemTypes'))).toBeTruthy();
  });
});
