import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { I18nextProvider } from 'react-i18next';
import CreateItem from '../app/items/[itemType]/create';
import EditItem from '../app/items/[itemType]/edit/[itemId]';
import { i18n } from '../lib/i18n';

const mockBack = jest.fn();
const mockReplace = jest.fn();
let mockParams: Record<string, string> = { itemType: 'cheese' };
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: mockBack, canGoBack: () => true, replace: mockReplace }),
  useLocalSearchParams: () => mockParams,
}));

const mockSuccess = jest.fn();
jest.mock('../components/toast', () => ({
  useToast: () => ({ success: mockSuccess, error: jest.fn() }),
}));

const mockQuery = jest.fn();
const mockItem = jest.fn();
const mockPost = jest.fn();
const mockPut = jest.fn();
jest.mock('../lib/api', () => ({
  client: { POST: (...a: unknown[]) => mockPost(...a), PUT: (...a: unknown[]) => mockPut(...a) },
  $api: { useQuery: (_m: string, path: string) => mockQuery(path) },
}));
jest.mock('../lib/use-item', () => ({ itemKey: () => ['item'], useItem: () => mockItem() }));

const t = (key: string, vars?: Record<string, unknown>) => i18n.t(key, vars ?? {});
const field = (key: string, order: number, field_type: string, extra: object = {}) => ({
  key,
  label: key.toUpperCase(),
  field_type,
  order,
  required: false,
  options: [],
  validation: [],
  display: {},
  ...extra,
});
const schema = (extra: object = {}) => ({
  name: 'cheese',
  display_name: 'Cheese',
  icon: 'restaurant',
  color: '#ff0000',
  is_active: true,
  fields: [
    field('name', 1, 'text', { required: true }),
    field('age', 2, 'number', { validation: { min: 1 } }),
    field('type', 3, 'select', { options: [{ value: 'hard', label: 'Hard' }] }),
    field('raw', 4, 'checkbox'),
  ],
  ...extra,
});

let client: QueryClient;
const renderScreen = (ui: React.ReactElement) =>
  render(
    <QueryClientProvider client={client}>
      <I18nextProvider i18n={i18n}>{ui}</I18nextProvider>
    </QueryClientProvider>,
  );

beforeEach(() => {
  jest.clearAllMocks();
  client = new QueryClient();
  jest.spyOn(client, 'invalidateQueries').mockResolvedValue(undefined);
  mockParams = { itemType: 'cheese' };
  mockQuery.mockImplementation((path: string) =>
    path === '/api/schemas' ? { data: { schemas: [schema()] } } : { data: { ID: 1 } },
  );
  mockItem.mockReturnValue({ data: undefined });
});

describe('create', () => {
  it('shows inline errors, blocks submit, then saves, invalidates and goes back', async () => {
    mockPost.mockResolvedValue({ data: { id: 9 }, response: { status: 200 } });
    await renderScreen(<CreateItem />);
    expect(screen.getByText(t('createItem', { itemType: 'Cheese' }))).toBeTruthy();

    await fireEvent.press(screen.getByText(t('create')));
    expect(screen.getByText('NAME is required')).toBeTruthy();
    expect(mockPost).not.toHaveBeenCalled();
    expect(
      screen.getByRole('button', { name: t('create') }).props.accessibilityState.disabled,
    ).toBe(true);

    await fireEvent.changeText(screen.getByLabelText('AGE'), '0');
    expect(screen.getByText('Minimum value is 1')).toBeTruthy();
    await fireEvent.changeText(screen.getByLabelText('AGE'), '3');
    await fireEvent.changeText(screen.getByLabelText('NAME'), 'Brie');
    await fireEvent.press(screen.getByLabelText('RAW'));
    await fireEvent.press(screen.getByLabelText('TYPE'));
    await fireEvent.press(screen.getByLabelText('Hard'));

    await fireEvent.press(screen.getByText(t('create')));
    await waitFor(() => expect(mockBack).toHaveBeenCalled());
    expect(mockPost).toHaveBeenCalledWith('/api/items/{type}', {
      params: { path: { type: 'cheese' } },
      body: { name: 'Brie', age: 3, type: 'hard', raw: true },
    });
    expect(client.invalidateQueries).toHaveBeenCalledTimes(3);
    expect(mockSuccess).toHaveBeenCalledWith(t('itemCreated', { itemType: 'Cheese' }));
  });

  it('keeps the input and shows API errors on a failed save (D-21)', async () => {
    mockPost.mockResolvedValue({
      error: {
        error: 'x',
        errors: [{ field: 'name', label: 'NAME', code: 'required', message: 'm' }],
      },
      response: { status: 400 },
    });
    await renderScreen(<CreateItem />);
    await fireEvent.changeText(screen.getByLabelText('NAME'), 'Brie');
    await fireEvent.press(screen.getByText(t('create')));
    await screen.findByText('NAME is required');
    expect(screen.getByLabelText('NAME').props.value).toBe('Brie');
    expect(mockBack).not.toHaveBeenCalled();
    await fireEvent.changeText(screen.getByLabelText('NAME'), 'Bries');
    expect(screen.queryByText('NAME is required')).toBeNull();
  });

  it('shows the API message in a banner when it has no field', async () => {
    mockPost.mockResolvedValue({ error: { error: 'duplicate item' }, response: { status: 400 } });
    await renderScreen(<CreateItem />);
    await fireEvent.changeText(screen.getByLabelText('NAME'), 'Brie');
    await fireEvent.press(screen.getByText(t('create')));
    await screen.findByText('duplicate item');
    expect(screen.getByLabelText('NAME').props.value).toBe('Brie');
  });

  it('shows an error that has no field in the banner and a French decimal comma as a point', async () => {
    mockPost.mockResolvedValue({
      error: {
        error: 'x',
        errors: [{ field: '', code: 'unknown_schema', message: "Schema 'cheese' not found" }],
      },
      response: { status: 400 },
    });
    await renderScreen(<CreateItem />);
    await fireEvent.changeText(screen.getByLabelText('NAME'), 'Brie');
    await fireEvent.changeText(screen.getByLabelText('AGE'), '2,5');
    expect(screen.getByLabelText('AGE').props.value).toBe('2.5');
    await fireEvent.press(screen.getByText(t('create')));
    await screen.findByText("Schema 'cheese' not found");
  });

  it('shows not found for an inactive or unknown type', async () => {
    mockQuery.mockImplementation((path: string) =>
      path === '/api/schemas'
        ? { data: { schemas: [schema({ is_active: false })] } }
        : { data: { ID: 1 } },
    );
    await renderScreen(<CreateItem />);
    expect(screen.getByText(t('itemNotFound'))).toBeTruthy();
    expect(screen.queryByLabelText('NAME')).toBeNull();
  });
});

describe('edit', () => {
  beforeEach(() => {
    mockParams = { itemType: 'cheese', itemId: '7' };
  });

  it('loads the item and PUTs the update', async () => {
    mockItem.mockReturnValue({ data: { id: 7, user_id: 1, name: 'Comté', age: 12, raw: false } });
    mockPut.mockResolvedValue({ data: { id: 7 }, response: { status: 200 } });
    await renderScreen(<EditItem />);
    expect(screen.getByLabelText('NAME').props.value).toBe('Comté');
    await fireEvent.changeText(screen.getByLabelText('NAME'), 'Comté 24');
    await fireEvent.press(screen.getByText(t('saveChanges')));
    await waitFor(() => expect(mockBack).toHaveBeenCalled());
    expect(mockPut).toHaveBeenCalledWith(
      '/api/items/{type}/{id}',
      expect.objectContaining({
        params: { path: { type: 'cheese', id: 7 } },
        body: { name: 'Comté 24', age: 12, type: null, raw: false },
      }),
    );
    expect(mockSuccess).toHaveBeenCalledWith(t('itemUpdated', { itemType: 'Cheese' }));
  });

  it('is not found for a non-owner (D-09)', async () => {
    mockItem.mockReturnValue({ data: { id: 7, user_id: 2, name: 'Comté' } });
    await renderScreen(<EditItem />);
    expect(screen.getByText(t('itemNotFound'))).toBeTruthy();
    expect(screen.queryByLabelText('NAME')).toBeNull();
  });

  it('is not found for a missing item', async () => {
    mockItem.mockReturnValue({ data: null });
    await renderScreen(<EditItem />);
    expect(screen.getByText(t('itemNotFound'))).toBeTruthy();
  });

  it('shows an error with Retry and Go Back when the item fails to load (FORM-02)', async () => {
    mockItem.mockReturnValue({ isError: true, data: undefined, refetch: jest.fn() });
    await renderScreen(<EditItem />);
    expect(screen.getByText(t('failedToLoadItem'))).toBeTruthy();
    await fireEvent.press(screen.getByText(t('goBack')));
    expect(mockBack).toHaveBeenCalled();
  });

  it('shows a non-numeric id as not found (NAV-04)', async () => {
    mockParams = { itemType: 'cheese', itemId: 'abc' };
    await renderScreen(<EditItem />);
    expect(screen.getByText(t('pageNotFound'))).toBeTruthy();
    expect(screen.queryByLabelText('NAME')).toBeNull();
  });
});
