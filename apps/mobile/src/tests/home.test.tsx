import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { I18nextProvider } from 'react-i18next';
import Home from '../app/(tabs)/home';
import { i18n } from '../lib/i18n';
import { rememberedTab, rememberTab } from '../lib/items';

const mockReplace = jest.fn();
const mockPush = jest.fn();
const mockNavigate = jest.fn();
jest.mock('expo-router', () => ({
  useRouter: () => ({ replace: mockReplace, push: mockPush, navigate: mockNavigate }),
}));

const mockRefetch = jest.fn();
const mockQuery = jest.fn();
jest.mock('../lib/api', () => ({ $api: { useQuery: (...args: unknown[]) => mockQuery(...args) } }));

const t = (key: string, count?: number) => i18n.t(key, { count });
const schema = (name: string, extra: object = {}) => ({
  name,
  display_name: { fr: `${name.toUpperCase()}-fr`, en: name.toUpperCase() },
  icon: 'pizza',
  color: 'butter',
  is_active: true,
  ...extra,
});

const stats = { total_items: 12, user_rated_count: 3 };
const me = { ID: 1, display_name: 'Ana', email: 'ana@example.com' };
const rating = (ID: number, user_id: number, grade: number, UpdatedAt: string) => ({
  ID,
  user_id,
  grade,
  UpdatedAt,
  CreatedAt: UpdatedAt,
  item_id: ID,
  item: { name: `Item ${ID}`, schema_id: 1 },
  user: { display_name: user_id === 1 ? 'Ana' : 'Bob', email: 'x@example.com' },
});
function mockApi(schemas: object, ratings: object[] = []) {
  mockQuery.mockImplementation((_m: string, path: string) => {
    if (path === '/api/schemas') return { ...schemas, refetch: mockRefetch };
    if (path === '/api/user/me') return { data: me };
    if (path === '/api/rating/viewer/{id}') return { data: ratings };
    return { data: stats };
  });
}

const queryClient = new QueryClient();
const invalidate = jest.spyOn(queryClient, 'invalidateQueries');
const mount = () =>
  render(
    <QueryClientProvider client={queryClient}>
      <I18nextProvider i18n={i18n}>
        <Home />
      </I18nextProvider>
    </QueryClientProvider>,
  );

beforeEach(() => jest.clearAllMocks());

describe('home hub', () => {
  it('shows a card per active schema with counts and navigates to its list (HOME-01..03)', async () => {
    mockApi({
      data: { schemas: [schema('cheese'), schema('hidden', { is_active: false }), schema('gin')] },
    });
    await mount();
    expect(screen.getByText(t('yourPreferenceLists'))).toBeTruthy();
    expect(screen.getByText('CHEESE')).toBeTruthy();
    expect(screen.getByText('GIN')).toBeTruthy();
    expect(screen.queryByText('HIDDEN')).toBeNull();
    expect(screen.getAllByText(i18n.t('ratedOfTotal', { rated: 3, total: 12 }))).toHaveLength(2);
    expect(mockQuery).toHaveBeenCalledWith('get', '/api/stats/type/{type}', {
      params: { path: { type: 'gin' } },
    });
    await fireEvent.press(screen.getByRole('button', { name: /GIN/ }));
    expect(mockReplace).toHaveBeenCalledWith({
      pathname: '/items/[itemType]',
      params: { itemType: 'gin' },
    });
    expect(rememberedTab('gin')).toBe('mine'); // 3 rated: land on My list
  });

  it('opens All instead when nothing is rated yet', async () => {
    mockApi({ data: { schemas: [schema('cider')] } });
    const base = mockQuery.getMockImplementation();
    mockQuery.mockImplementation((m: string, path: string, ...rest: unknown[]) =>
      path === '/api/stats/type/{type}'
        ? { data: { total_items: 5, user_rated_count: 0 } }
        : base?.(m, path, ...rest),
    );
    rememberTab('cider', 'mine');
    await mount();
    await fireEvent.press(screen.getByRole('button', { name: /CIDER/ }));
    expect(rememberedTab('cider')).toBe('all');
  });

  it('greets the user, lists the latest ratings newest first and links the shortcuts', async () => {
    mockApi({ data: { schemas: [schema('cheese', { id: 1 })] } }, [
      rating(1, 1, 3, '2026-01-01T10:00:00Z'),
      rating(2, 2, 4.5, '2026-02-01T10:00:00Z'),
    ]);
    await mount();
    expect(screen.getByText(t('greetingName').replace('{{name}}', 'Ana'))).toBeTruthy();
    const titles = screen.getAllByText(/^Item \d$/).map((n) => n.props.children);
    expect(titles).toEqual(['Item 2', 'Item 1']);
    expect(screen.getByText(i18n.t('sharedByUser', { userName: 'Bob' }))).toBeTruthy();
    expect(
      screen.getByRole('button', {
        name: `Item 2, ${i18n.t('sharedByUser', { userName: 'Bob' })}, 4.5`,
      }),
    ).toBeTruthy();
    expect(screen.getByRole('button', { name: `Item 1, ${t('yourRating')}, 3.0` })).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: t('rateSomethingNew') }));
    expect(mockNavigate).toHaveBeenCalledWith('/browse');
    await fireEvent.press(screen.getByRole('button', { name: t('seeAllMyList') }));
    expect(mockPush).toHaveBeenCalledWith('/my-list');
  });

  it('has no See all without an own rating', async () => {
    mockApi({ data: { schemas: [schema('cheese', { id: 1 })] } }, [
      rating(2, 2, 4.5, '2026-02-01T10:00:00Z'),
    ]);
    await mount();
    expect(screen.queryByText(t('seeAllMyList'))).toBeNull();
  });

  it('shows a retryable error instead of the empty invitation when the ratings fail', async () => {
    const refetch = jest.fn();
    mockQuery.mockImplementation((_m: string, path: string) => {
      if (path === '/api/schemas')
        return { data: { schemas: [schema('cheese', { id: 1 })] }, refetch: mockRefetch };
      if (path === '/api/user/me') return { data: me };
      if (path === '/api/rating/viewer/{id}') return { isError: true, refetch };
      return { data: stats };
    });
    await mount();
    expect(screen.getByText(t('failedToLoadRatings'))).toBeTruthy();
    expect(screen.queryByText(t('recentActivityEmpty'))).toBeNull();
    await fireEvent.press(screen.getAllByRole('button', { name: t('retry') }).at(-1) as never);
    expect(refetch).toHaveBeenCalled();
  });

  it('shows the heading and a spinner while loading (HOME-04)', async () => {
    mockApi({ data: undefined });
    await mount();
    expect(screen.getByText(t('yourPreferenceLists'))).toBeTruthy();
    expect(screen.getByTestId('home-spinner')).toBeTruthy();
    expect(screen.queryByText(t('failedToLoadItemTypes'))).toBeNull();
  });

  it('shows the error with Retry when nothing loaded (HOME-05)', async () => {
    mockApi({ data: undefined, isError: true });
    await mount();
    expect(screen.getByText(t('failedToLoadItemTypes'))).toBeTruthy();
    await fireEvent.press(screen.getByRole('button', { name: t('retry') }));
    expect(mockRefetch).toHaveBeenCalled();
  });

  it('keeps the cards when a refetch fails', async () => {
    mockApi({ data: { schemas: [schema('cheese')] }, isError: true });
    await mount();
    expect(screen.getByText('CHEESE')).toBeTruthy();
    expect(screen.queryByText(t('failedToLoadItemTypes'))).toBeNull();
  });

  it('shows the locked placeholder with no active schema (HOME-06)', async () => {
    mockApi({ data: { schemas: null } });
    await mount();
    expect(screen.getByText(t('moreCategoriesTitle'))).toBeTruthy();
    expect(screen.getByText(t('moreCategoriesSubtitle'))).toBeTruthy();
  });

  it('pull-to-refresh refetches schemas and invalidates the counts and the viewer ratings (HOME-07)', async () => {
    mockApi({ data: { schemas: [schema('cheese')] } });
    await mount();
    await act(() => screen.getByTestId('home-scroll').props.refreshControl.props.onRefresh());
    expect(mockRefetch).toHaveBeenCalled();
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['get', '/api/stats/type/{type}'] });
    expect(invalidate).toHaveBeenCalledWith({ queryKey: ['get', '/api/rating/viewer/{id}'] });
  });

  it('shows the schema name in the active language (I18N-05)', async () => {
    mockApi({ data: { schemas: [schema('chili-sauce'), schema('beer')] } });
    await mount();
    expect(screen.getByText('CHILI-SAUCE')).toBeTruthy();
    expect(screen.getByText('BEER')).toBeTruthy();
  });

  it('names the cause of a failed load (CACHE-06)', async () => {
    mockApi({
      data: undefined,
      isError: true,
      error: Object.assign(new Error('x'), { name: 'TimeoutError' }),
    });
    await mount();
    expect(screen.getByText(t('requestTimeout'))).toBeTruthy();
  });
});
