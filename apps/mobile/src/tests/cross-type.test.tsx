import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { I18nextProvider } from 'react-i18next';
import MyList from '../app/my-list';
import Search from '../app/search';
import { i18n } from '../lib/i18n';

const mockPush = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ push: mockPush, replace: jest.fn(), back: jest.fn(), canGoBack: () => true }),
}));

const mockList = jest.fn();
jest.mock('../lib/api', () => ({
  $api: {
    useQuery: (_m: string, path: string) =>
      path === '/api/schemas' ? { data: { schemas: [] } } : { data: undefined },
    useInfiniteQuery: (_m: string, path: string, init: unknown, options: unknown) =>
      mockList(path, init, options),
  },
}));

const t = (key: string) => i18n.t(key);
const entry = (id: number, name: string, type: string) => ({
  type: { name: type, display_name: { fr: type, en: type }, icon: 'pizza', color: 'butter' },
  item: { id, name, schema_type: type, image_url: null },
  rating: { id, grade: 4.5 },
});
const page = (items: unknown[], extra: object = {}) => ({
  data: { pages: [{ items, total: items.length, page: 1, total_pages: 1 }] },
  refetch: jest.fn(),
  ...extra,
});
const mount = (ui: React.ReactElement) =>
  render(
    <QueryClientProvider client={new QueryClient()}>
      <I18nextProvider i18n={i18n}>{ui}</I18nextProvider>
    </QueryClientProvider>,
  );

beforeEach(() => {
  jest.clearAllMocks();
  mockList.mockReturnValue(page([entry(1, 'Brie', 'Cheese'), entry(2, 'Brisk', 'Gin')]));
});

describe('my list', () => {
  it('lists rated items of every type from /api/me/items and opens one', async () => {
    await mount(<MyList />);
    expect(mockList.mock.calls[0][0]).toBe('/api/me/items');
    expect(screen.getByText('Cheese')).toBeTruthy();
    expect(screen.getByText('Gin')).toBeTruthy();
    expect(screen.getAllByText('4.5')).toHaveLength(2);
    await fireEvent.press(screen.getByText('Brisk'));
    expect(mockPush).toHaveBeenCalledWith({
      pathname: '/items/[itemType]/[itemId]',
      params: { itemType: 'Gin', itemId: '2' },
    });
  });

  it('fetches the next page at the end of the list, only while there is one', async () => {
    const fetchNextPage = jest.fn();
    mockList.mockReturnValue(
      page([entry(1, 'Brie', 'Cheese')], { hasNextPage: true, fetchNextPage }),
    );
    await mount(<MyList />);
    await act(() => screen.getByTestId('cross-type-list').props.onEndReached());
    expect(fetchNextPage).toHaveBeenCalledTimes(1);
    fetchNextPage.mockClear();
    mockList.mockReturnValue(page([entry(1, 'Brie', 'Cheese')], { fetchNextPage }));
    await mount(<MyList />);
    await act(() => screen.getAllByTestId('cross-type-list').at(-1)?.props.onEndReached());
    expect(fetchNextPage).not.toHaveBeenCalled();
  });

  it('invites to rate when the list is empty', async () => {
    mockList.mockReturnValue(page([]));
    await mount(<MyList />);
    expect(screen.getByText(t('myListEmpty'))).toBeTruthy();
  });

  it('offers a retry when nothing loaded', async () => {
    const refetch = jest.fn();
    mockList.mockReturnValue({ isError: true, refetch });
    await mount(<MyList />);
    await fireEvent.press(screen.getByRole('button', { name: t('retry') }));
    expect(refetch).toHaveBeenCalled();
  });
});

describe('search', () => {
  const lastQuery = () =>
    mockList.mock.calls.at(-1) as [string, { params: { query: object } }, object];

  it('asks for nothing while blank, then searches every type with the debounced text', async () => {
    jest.useFakeTimers();
    await mount(<Search />);
    expect(screen.getByText(t('searchPrompt'))).toBeTruthy();
    expect(lastQuery()[2]).toMatchObject({ enabled: false });
    await fireEvent.changeText(screen.getByLabelText(t('searchAllTypes')), ' bri ');
    await act(() => jest.advanceTimersByTime(300));
    const [path, init, options] = lastQuery();
    expect(path).toBe('/api/search');
    expect(init.params.query).toMatchObject({ q: 'bri' });
    expect(options).toMatchObject({ enabled: true });
    expect(screen.getByText('Brie')).toBeTruthy();
    expect(screen.getByText('Brisk')).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: t('clearSearch') }));
    expect(screen.getByText(t('searchPrompt'))).toBeTruthy();
    // Typing again before the debounce must not bring the old query back.
    await fireEvent.changeText(screen.getByLabelText(t('searchAllTypes')), 'gin');
    await act(() => jest.advanceTimersByTime(100));
    expect(screen.getByText(t('searchPrompt'))).toBeTruthy();
    expect(lastQuery()[2]).toMatchObject({ enabled: false });
    jest.useRealTimers();
  });

  it('shows the no-results panel', async () => {
    jest.useFakeTimers();
    mockList.mockReturnValue(page([]));
    await mount(<Search />);
    await fireEvent.changeText(screen.getByLabelText(t('searchAllTypes')), 'zz');
    await act(() => jest.advanceTimersByTime(300));
    expect(screen.getByText(t('noResultsFound'))).toBeTruthy();
    jest.useRealTimers();
  });
});
