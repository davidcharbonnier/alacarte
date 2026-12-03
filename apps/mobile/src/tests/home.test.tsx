import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { I18nextProvider } from 'react-i18next';
import Home from '../app/home';
import { i18n } from '../lib/i18n';

const mockReplace = jest.fn();
jest.mock('expo-router', () => ({ useRouter: () => ({ replace: mockReplace }) }));

const mockRefetch = jest.fn();
const mockQuery = jest.fn();
jest.mock('../lib/api', () => ({ $api: { useQuery: (...args: unknown[]) => mockQuery(...args) } }));

const t = (key: string, count?: number) => i18n.t(key, { count });
const schema = (name: string, extra: object = {}) => ({
  name,
  display_name: name.toUpperCase(),
  icon: 'LocalPizza',
  color: '#ff9800',
  is_active: true,
  ...extra,
});

const stats = { total_items: 12, user_rated_count: 3 };
function mockApi(schemas: object) {
  mockQuery.mockImplementation((_m: string, path: string) =>
    path === '/api/schemas' ? { ...schemas, refetch: mockRefetch } : { data: stats },
  );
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
    expect(screen.getByText(t('cheese'))).toBeTruthy();
    expect(screen.getByText(t('gin'))).toBeTruthy();
    expect(screen.queryByText('HIDDEN')).toBeNull();
    expect(screen.getAllByText(t('itemsAvailable', 12))).toHaveLength(2);
    expect(screen.getAllByText(t('inYourList', 3))).toHaveLength(2);
    expect(mockQuery).toHaveBeenCalledWith('get', '/api/stats/type/{type}', {
      params: { path: { type: 'gin' } },
    });
    await fireEvent.press(screen.getByRole('button', { name: new RegExp(t('gin')) }));
    expect(mockReplace).toHaveBeenCalledWith({
      pathname: '/items/[itemType]',
      params: { itemType: 'gin' },
    });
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
    expect(screen.getByText(t('cheese'))).toBeTruthy();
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

  it('shows the localized name of a known type and display_name for any other (I18N-05, D-20)', async () => {
    mockApi({ data: { schemas: [schema('chili-sauce'), schema('beer')] } });
    await mount();
    expect(screen.getByText(t('chiliSauce'))).toBeTruthy();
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
