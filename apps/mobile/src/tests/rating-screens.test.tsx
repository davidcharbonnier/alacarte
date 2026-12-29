import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { I18nextProvider } from 'react-i18next';
import CreateRating from '../app/rating/create/[itemType]/[itemId]';
import EditRating from '../app/rating/edit/[ratingId]';
import { ToastProvider } from '../components/toast';
import { i18n } from '../lib/i18n';

const mockBack = jest.fn();
const mockReplace = jest.fn();
let mockCanGoBack = true;
let mockParams: Record<string, string> = {};
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: mockBack, canGoBack: () => mockCanGoBack, replace: mockReplace }),
  useLocalSearchParams: () => mockParams,
}));

const mockQuery = jest.fn();
const mockItem = jest.fn();
const mockPost = jest.fn();
const mockPut = jest.fn();
jest.mock('../lib/api', () => ({
  client: {
    POST: (...a: unknown[]) => mockPost(...a),
    PUT: (...a: unknown[]) => mockPut(...a),
  },
  $api: { useQuery: (_m: string, path: string) => mockQuery(path) },
}));
jest.mock('../lib/use-item', () => ({ itemKey: () => ['item'], useItem: () => mockItem() }));

const t = (key: string, vars?: Record<string, unknown>) => i18n.t(key, vars ?? {});
const schema = {
  id: 3,
  name: 'cheese',
  display_name: { fr: 'Cheese', en: 'Cheese' },
  icon: 'utensils',
  color: 'pepper',
};
const rating = (extra: object = {}) => ({
  ID: 10,
  user_id: 1,
  item_id: 7,
  grade: 3,
  note: 'Nutty',
  item: { id: 7, name: 'Comté', schema_id: 3 },
  ...extra,
});

let data: Record<string, unknown>;
let queryClient: QueryClient;
afterEach(() => queryClient?.clear()); // else the gc timers keep Jest alive
beforeEach(() => {
  jest.clearAllMocks();
  mockCanGoBack = true;
  data = {
    '/api/schemas': { data: { schemas: [schema] } },
    '/api/user/me': { data: { ID: 1 } },
    '/api/rating/viewer/{id}': { data: [rating()] },
  };
  mockQuery.mockImplementation((path: string) => ({
    refetch: jest.fn(),
    ...(data[path] as object),
  }));
  mockItem.mockReturnValue({ data: { id: 7, name: 'Comté' }, refetch: jest.fn() });
  mockPost.mockResolvedValue({ response: { ok: true, status: 200 } });
  mockPut.mockResolvedValue({ response: { ok: true, status: 200 } });
});

const mount = (ui: React.ReactElement) => {
  queryClient = new QueryClient();
  return render(
    <QueryClientProvider client={queryClient}>
      <I18nextProvider i18n={i18n}>
        <ToastProvider>{ui}</ToastProvider>
      </I18nextProvider>
    </QueryClientProvider>,
  );
};
const rate = (grade: number) =>
  fireEvent(screen.getByLabelText(t('yourRating')), 'accessibilityAction', {
    nativeEvent: { actionName: grade > 0 ? 'increment' : 'decrement' },
  });

describe('create rating (RATE-03..06)', () => {
  beforeEach(() => {
    mockParams = { itemType: 'cheese', itemId: '7' };
  });

  it('keeps save disabled until a grade is picked', async () => {
    await mount(<CreateRating />);
    expect(screen.getByText(t('rateItemName', { itemName: 'Comté' }))).toBeTruthy();
    expect(
      screen.getByRole('button', { name: t('saveRating') }).props.accessibilityState.disabled,
    ).toBe(true);
    await rate(1);
    expect(screen.getByText('0.5/5')).toBeTruthy();
    expect(
      screen.getByRole('button', { name: t('saveRating') }).props.accessibilityState.disabled,
    ).toBe(false);
  });

  it('posts the grade and trimmed note, invalidates, toasts and goes back', async () => {
    await mount(<CreateRating />);
    const spy = jest.spyOn(queryClient, 'invalidateQueries');
    await rate(1);
    await fireEvent.changeText(screen.getByLabelText(t('addNotes')), '  tasty  ');
    await fireEvent.press(screen.getByText(t('saveRating')));
    await waitFor(() => expect(mockBack).toHaveBeenCalled());
    expect(mockPost).toHaveBeenCalledWith('/api/rating/new', {
      body: { grade: 0.5, note: 'tasty', item_id: 7 },
    });
    expect(spy).toHaveBeenCalled();
    expect(screen.getByText(t('ratingCreated'))).toBeTruthy();
  });

  it.each([
    [
      'a 400 shows the generic key',
      { response: { ok: false, status: 400 }, error: { error: 'boom' } },
      'couldNotSaveRating',
    ],
    [
      'a 500 shows serverError, not the server text',
      { response: { ok: false, status: 500 }, error: { error: 'boom' } },
      'serverError',
    ],
  ])('%s and stays on a failed save (CACHE-06, D-19)', async (_n, result, key) => {
    mockPost.mockResolvedValue(result);
    await mount(<CreateRating />);
    await rate(1);
    await fireEvent.press(screen.getByText(t('saveRating')));
    await waitFor(() => expect(screen.getByText(t(key))).toBeTruthy());
    expect(screen.queryByText('boom')).toBeNull();
    expect(mockBack).not.toHaveBeenCalled();
  });

  it('maps a network failure and a timeout (CACHE-06)', async () => {
    mockPost.mockRejectedValueOnce(new TypeError('Network request failed'));
    await mount(<CreateRating />);
    await rate(1);
    await fireEvent.press(screen.getByText(t('saveRating')));
    await waitFor(() => expect(screen.getByText(t('connectionFailedCheckNetwork'))).toBeTruthy());
    mockPost.mockRejectedValueOnce(Object.assign(new Error('x'), { name: 'TimeoutError' }));
    await fireEvent.press(screen.getByText(t('saveRating')));
    await waitFor(() => expect(screen.getByText(t('requestTimeout'))).toBeTruthy());
  });

  it('explains the duplicate-key 400 of a re-rate after delete', async () => {
    mockPost.mockResolvedValue({
      response: { ok: false, status: 400 },
      error: { error: 'ERROR: duplicate key value (SQLSTATE 23505)' },
    });
    await mount(<CreateRating />);
    await rate(1);
    await fireEvent.press(screen.getByText(t('saveRating')));
    await waitFor(() => expect(screen.getByText(t('ratingAlreadyExists'))).toBeTruthy());
    expect(mockBack).not.toHaveBeenCalled();
  });

  it('shows not found for a missing item with a way back (RATE-06)', async () => {
    mockItem.mockReturnValue({ data: null, refetch: jest.fn() });
    await mount(<CreateRating />);
    expect(screen.getByText(t('itemNotFound'))).toBeTruthy();
    await fireEvent.press(screen.getByText(t('goBack')));
    expect(mockBack).toHaveBeenCalled();
  });

  it('shows not found for a non-numeric id (NAV-04)', async () => {
    mockParams = { itemType: 'cheese', itemId: 'abc' };
    await mount(<CreateRating />);
    expect(screen.getByText(t('pageNotFound'))).toBeTruthy();
  });
});

describe('edit rating (RATE-07..09)', () => {
  beforeEach(() => {
    mockParams = { ratingId: '10' };
  });

  it('reads the item name from the rating and prefills grade and note', async () => {
    await mount(<EditRating />);
    expect(screen.getByText('Comté')).toBeTruthy();
    expect(screen.getByText(t('originalRating', { rating: '3.0' }))).toBeTruthy();
    expect(screen.getByDisplayValue('Nutty')).toBeTruthy();
    expect(screen.getByText('3.0/5')).toBeTruthy();
  });

  it('enables save only on a change and shows the unsaved banner', async () => {
    await mount(<EditRating />);
    const save = () =>
      screen.getByRole('button', { name: t('saveChanges') }).props.accessibilityState.disabled;
    expect(save()).toBe(true);
    expect(screen.queryByText(t('unsavedChanges'))).toBeNull();
    await fireEvent.changeText(screen.getByLabelText(t('addNotes')), 'Nutty and sweet');
    expect(save()).toBe(false);
    expect(screen.getByText(t('unsavedChanges'))).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText(t('addNotes')), ' Nutty ');
    expect(save()).toBe(true); // trimmed note unchanged
  });

  it('puts the change, invalidates, toasts and goes back', async () => {
    await mount(<EditRating />);
    const spy = jest.spyOn(queryClient, 'invalidateQueries');
    await rate(1);
    await fireEvent.press(screen.getByText(t('saveChanges')));
    await waitFor(() => expect(mockBack).toHaveBeenCalled());
    expect(mockPut).toHaveBeenCalledWith('/api/rating/{id}', {
      params: { path: { id: 10 } },
      body: { grade: 3.5, note: 'Nutty', item_id: 7 },
    });
    expect(spy).toHaveBeenCalled();
    expect(screen.getByText(t('ratingUpdated'))).toBeTruthy();
  });

  it('toasts the generic error on a failed save and serverError on a 5xx', async () => {
    mockPut.mockResolvedValue({ response: { ok: false, status: 400 } });
    await mount(<EditRating />);
    await rate(1);
    await fireEvent.press(screen.getByText(t('saveChanges')));
    await waitFor(() => expect(screen.getByText(t('couldNotUpdateRating'))).toBeTruthy());
    expect(mockBack).not.toHaveBeenCalled();
    mockPut.mockResolvedValue({ response: { ok: false, status: 503 } });
    await fireEvent.press(screen.getByText(t('saveChanges')));
    await waitFor(() => expect(screen.getByText(t('serverError'))).toBeTruthy());
  });

  it('refuses an unknown rating', async () => {
    mockParams = { ratingId: '99' };
    await mount(<EditRating />);
    expect(screen.getByText(t('ratingNotFoundOrNoPermission'))).toBeTruthy();
  });

  it("refuses someone else's shared rating", async () => {
    data['/api/rating/viewer/{id}'] = { data: [rating({ user_id: 2 })] };
    await mount(<EditRating />);
    expect(screen.getByText(t('noPermissionToEdit'))).toBeTruthy();
  });

  it('falls back to Item #id when the item name is blank', async () => {
    data['/api/rating/viewer/{id}'] = {
      data: [rating({ item: { id: 7, name: '', schema_id: 3 } })],
    };
    await mount(<EditRating />);
    expect(screen.getByText(`${t('item')} #7`)).toBeTruthy();
  });
});

describe('back without history (NAV-06)', () => {
  const detail = {
    pathname: '/items/[itemType]/[itemId]',
    params: { itemType: 'cheese', itemId: '7' },
  };
  beforeEach(() => {
    mockCanGoBack = false;
  });

  it('create goes to the item detail', async () => {
    mockParams = { itemType: 'cheese', itemId: '7' };
    await mount(<CreateRating />);
    await fireEvent.press(screen.getByText(t('cancel')));
    expect(mockReplace).toHaveBeenCalledWith(detail);
  });

  it('edit goes to the item detail', async () => {
    mockParams = { ratingId: '10' };
    await mount(<EditRating />);
    await fireEvent.press(screen.getByText(t('cancel')));
    expect(mockReplace).toHaveBeenCalledWith(detail);
  });

  it('edit goes to the hub when the rating is unknown', async () => {
    mockParams = { ratingId: '99' };
    await mount(<EditRating />);
    await fireEvent.press(screen.getByText(t('goBack')));
    expect(mockReplace).toHaveBeenCalledWith('/home');
  });
});
