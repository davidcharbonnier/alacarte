import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { I18nextProvider } from 'react-i18next';
import CreateItem from '../app/items/[itemType]/create';
import EditItem from '../app/items/[itemType]/edit/[itemId]';
import { i18n } from '../lib/i18n';

const mockBack = jest.fn();
const mockReplace = jest.fn();
let mockCanGoBack = true;
let mockParams: Record<string, string> = { itemType: 'cheese' };
jest.mock('expo-router', () => ({
  useRouter: () => ({ back: mockBack, canGoBack: () => mockCanGoBack, replace: mockReplace }),
  useLocalSearchParams: () => mockParams,
}));

const mockSuccess = jest.fn();
const mockError = jest.fn();
const mockWarning = jest.fn();
jest.mock('../components/toast', () => ({
  useToast: () => ({ success: mockSuccess, error: mockError, warning: mockWarning }),
}));

const mockQuery = jest.fn();
const mockItem = jest.fn();
const mockPost = jest.fn();
const mockPut = jest.fn();
const mockDelete = jest.fn();
jest.mock('../lib/api', () => ({
  client: {
    POST: (...a: unknown[]) => mockPost(...a),
    PUT: (...a: unknown[]) => mockPut(...a),
    DELETE: (...a: unknown[]) => mockDelete(...a),
  },
  $api: { useQuery: (_m: string, path: string) => mockQuery(path) },
}));
const mockLaunch = jest.fn();
const mockCameraPermission = jest.fn();
jest.mock('expo-image-picker', () => ({
  requestCameraPermissionsAsync: () => mockCameraPermission(),
  launchCameraAsync: (...a: unknown[]) => mockLaunch('camera', ...a),
  launchImageLibraryAsync: (...a: unknown[]) => mockLaunch('gallery', ...a),
}));
jest.mock('expo-image-manipulator', () => ({ ImageManipulator: {}, SaveFormat: { JPEG: 'jpeg' } }));
const mockPrepare = jest.fn();
jest.mock('../lib/item-image', () => ({
  ...jest.requireActual('../lib/item-image'),
  prepareImage: (...a: unknown[]) => mockPrepare(...a),
}));
jest.mock('../lib/use-item', () => ({ itemKey: () => ['item'], useItem: () => mockItem() }));

const t = (key: string, vars?: Record<string, unknown>) => i18n.t(key, vars ?? {});
const field = (key: string, order: number, field_type: string, extra: object = {}) => ({
  key,
  label: { fr: key.toUpperCase(), en: key.toUpperCase() },
  field_type,
  order,
  required: false,
  options: [] as { value: string; label: { fr: string; en: string } }[],
  validation: [],
  display: {},
  ...extra,
});
const schema = (extra: object = {}) => ({
  name: 'cheese',
  display_name: { fr: 'Cheese', en: 'Cheese' },
  icon: 'utensils',
  color: 'pepper',
  is_active: true,
  fields: [
    field('name', 1, 'text', { required: true }),
    field('age', 2, 'number', { validation: { min: 1 } }),
    field('type', 3, 'select', { options: [{ value: 'hard', label: { fr: 'Hard', en: 'Hard' } }] }),
    field('raw', 4, 'checkbox'),
  ],
  ...extra,
});

let client: QueryClient;
const wrap = (ui: React.ReactElement) => (
  <QueryClientProvider client={client}>
    <I18nextProvider i18n={i18n}>{ui}</I18nextProvider>
  </QueryClientProvider>
);
const renderScreen = (ui: React.ReactElement) => render(wrap(ui));

afterEach(() => client.clear()); // else the 5 min gc timers of mutations keep Jest alive

beforeEach(() => {
  mockCanGoBack = true;
  jest.clearAllMocks();
  client = new QueryClient();
  jest.spyOn(client, 'invalidateQueries').mockResolvedValue(undefined);
  mockParams = { itemType: 'cheese' };
  mockQuery.mockImplementation((path: string) =>
    path === '/api/schemas' ? { data: { schemas: [schema()] } } : { data: { ID: 1 } },
  );
  mockItem.mockReturnValue({ data: undefined });
  mockPrepare.mockResolvedValue('file:///prepared.jpg');
  mockCameraPermission.mockResolvedValue({ granted: true });
  mockLaunch.mockResolvedValue({
    canceled: false,
    assets: [{ uri: 'file:///picked.png', width: 4000, height: 3000 }],
  });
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
    expect(client.invalidateQueries).toHaveBeenCalledTimes(5);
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

  it('shows the localized message for a non-JSON error body', async () => {
    mockPost.mockResolvedValue({ error: undefined, response: { status: 400 } });
    await renderScreen(<CreateItem />);
    await fireEvent.changeText(screen.getByLabelText('NAME'), 'Brie');
    await fireEvent.press(screen.getByText(t('create')));
    await screen.findByText(t('couldNotCreateItem', { itemType: 'Cheese' }));
  });

  it('shows serverError for a 5xx, never its text (CACHE-06, D-19)', async () => {
    mockPost.mockResolvedValue({ error: { error: 'pq: boom' }, response: { status: 502 } });
    await renderScreen(<CreateItem />);
    await fireEvent.changeText(screen.getByLabelText('NAME'), 'Brie');
    await fireEvent.press(screen.getByText(t('create')));
    await screen.findByText(t('serverError'));
    expect(screen.queryByText(/boom/)).toBeNull();
  });

  it('shows the network message when the request gets no answer (CACHE-06)', async () => {
    mockPost.mockRejectedValue(new TypeError('Network request failed'));
    await renderScreen(<CreateItem />);
    await fireEvent.changeText(screen.getByLabelText('NAME'), 'Brie');
    await fireEvent.press(screen.getByText(t('create')));
    await screen.findByText(t('connectionFailedCheckNetwork'));
  });

  it('does not navigate when the form was left before the save ended', async () => {
    let finish: (v: unknown) => void = () => {};
    mockPost.mockReturnValue(new Promise((r) => (finish = r)));
    const view = await renderScreen(<CreateItem />);
    await fireEvent.changeText(screen.getByLabelText('NAME'), 'Brie');
    await fireEvent.press(screen.getByText(t('create')));
    await view.unmount();
    await act(async () => finish({ data: { id: 9 }, response: { status: 200 } }));
    await waitFor(() => expect(mockSuccess).toHaveBeenCalled());
    expect(mockBack).not.toHaveBeenCalled();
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
        body: { name: 'Comté 24', age: 12, raw: false },
      }),
    );
    expect(mockSuccess).toHaveBeenCalledWith(t('itemUpdated', { itemType: 'Cheese' }));
  });

  // #317: the cached item and schema can disagree on a renamed option slug.
  it.each([false, true])(
    'an unrelated edit leaves a select value the schema does not offer (required: %s)',
    async (required) => {
      const shown = schema();
      shown.fields[2] = { ...shown.fields[2], required };
      mockQuery.mockImplementation((path: string) =>
        path === '/api/schemas' ? { data: { schemas: [shown] } } : { data: { ID: 1 } },
      );
      mockItem.mockReturnValue({ data: { id: 7, user_id: 1, name: 'Comté', type: 'pressed' } });
      mockPut.mockResolvedValue({ data: { id: 7 }, response: { status: 200 } });
      await renderScreen(<EditItem />);
      await fireEvent.changeText(screen.getByLabelText('NAME'), 'Comté 24');
      await fireEvent.press(screen.getByText(t('saveChanges')));
      await waitFor(() => expect(mockBack).toHaveBeenCalled());
      expect(mockPut.mock.calls[0][1].body).toEqual({ name: 'Comté 24', age: null, raw: false });
      for (const queryKey of [
        ['get', '/api/schemas'],
        ['get', '/api/items/{type}/{id}'],
      ])
        expect(client.invalidateQueries).toHaveBeenCalledWith({ queryKey });
    },
  );

  it.each([
    ['sends an untouched value the schema offers', 'hard', false, 'hard'],
    ['sends what the user chooses over a value the schema does not offer', 'pressed', true, 'hard'],
  ])('%s', async (_, stored, choose, sent) => {
    mockItem.mockReturnValue({ data: { id: 7, user_id: 1, name: 'Comté', type: stored } });
    mockPut.mockResolvedValue({ data: { id: 7 }, response: { status: 200 } });
    await renderScreen(<EditItem />);
    if (choose) {
      await fireEvent.press(screen.getByLabelText('TYPE'));
      await fireEvent.press(screen.getByLabelText('Hard'));
    }
    await fireEvent.press(screen.getByText(t('saveChanges')));
    await waitFor(() => expect(mockBack).toHaveBeenCalled());
    expect(mockPut.mock.calls[0][1].body).toMatchObject({ type: sent });
  });

  // #333: a rename that arrives while the form is open.
  it.each([false, true])(
    'a rename while the form is open sends nothing for an untouched select (required: %s)',
    async (required) => {
      const withSlug = (value: string) => {
        const shown = schema();
        const options = [{ value, label: { fr: value, en: value } }];
        shown.fields[2] = { ...shown.fields[2], required, options };
        mockQuery.mockImplementation((path: string) =>
          path === '/api/schemas' ? { data: { schemas: [shown] } } : { data: { ID: 1 } },
        );
      };
      withSlug('pressed');
      mockItem.mockReturnValue({ data: { id: 7, user_id: 1, name: 'Comté', type: 'pressed' } });
      mockPut.mockResolvedValue({ data: { id: 7 }, response: { status: 200 } });
      const view = await renderScreen(<EditItem />);
      expect(screen.getByText('pressed')).toBeTruthy();
      withSlug('uncooked');
      await view.rerender(wrap(<EditItem />));
      await fireEvent.changeText(screen.getByLabelText('NAME'), 'Comté 24');
      await fireEvent.press(screen.getByText(t('saveChanges')));
      await waitFor(() => expect(mockBack).toHaveBeenCalled());
      expect(mockPut.mock.calls[0][1].body).toEqual({ name: 'Comté 24', age: null, raw: false });
    },
  );

  // #331: both cached copies predate a slug rename, so the old slug is sent and the API refuses it.
  describe('after the API refuses a select option', () => {
    const option = (value: string) => ({ value, label: { fr: value, en: value } });
    const cached = (slugs: string[], kind: string, required = false) => {
      const shown = schema();
      shown.fields[2] = { ...shown.fields[2], required, options: slugs.map(option) };
      mockQuery.mockImplementation((path: string) =>
        path === '/api/schemas' ? { data: { schemas: [shown] } } : { data: { ID: 1 } },
      );
      mockItem.mockReturnValue({ data: { id: 7, user_id: 1, name: 'Comté', type: kind } });
    };
    const refusal = {
      error: { error: 'x', errors: [{ field: 'type', code: 'invalid_option', message: 'm' }] },
      response: { status: 400 },
    };
    const saveDisabled = () =>
      screen.getByRole('button', { name: t('saveChanges') }).props.accessibilityState.disabled;
    const notSaved = () => screen.queryByText(t('optionsUpdatedSaveAgain'));

    it.each([false, true])(
      'refetches, clears the error and saves without leaving the form (required: %s)',
      async (required) => {
        cached(['pressed', 'soft'], 'pressed', required);
        mockPut
          .mockResolvedValueOnce(refusal)
          .mockResolvedValue({ data: { id: 7 }, response: { status: 200 } });
        const view = await renderScreen(<EditItem />);
        await fireEvent.changeText(screen.getByLabelText('NAME'), 'Comté 24');
        await fireEvent.press(screen.getByText(t('saveChanges')));
        await screen.findByText(t('validationOptions', { options: 'pressed, soft' }));
        for (const queryKey of [
          ['get', '/api/schemas'],
          ['get', '/api/items/{type}/{id}'],
        ])
          expect(client.invalidateQueries).toHaveBeenCalledWith({ queryKey });
        cached(['uncooked', 'soft'], 'uncooked', required); // what the refetch brings
        await view.rerender(wrap(<EditItem />));
        expect(screen.queryByText(/pressed/)).toBeNull();
        expect(notSaved()).toBeTruthy();
        expect(screen.getByText('uncooked')).toBeTruthy();
        expect(saveDisabled()).toBe(false);
        await fireEvent.press(screen.getByText(t('saveChanges')));
        await waitFor(() => expect(mockBack).toHaveBeenCalled());
        expect(mockPut.mock.calls[1][1].body).toEqual({
          name: 'Comté 24',
          age: null,
          type: 'uncooked',
          raw: false,
        });
      },
    );

    it('keeps the error while nothing new arrives, and saving again retries', async () => {
      cached(['pressed', 'soft'], 'pressed');
      mockPut.mockResolvedValue(refusal);
      await renderScreen(<EditItem />);
      await fireEvent.press(screen.getByText(t('saveChanges')));
      await screen.findByText(t('validationOptions', { options: 'pressed, soft' }));
      expect(saveDisabled()).toBe(false);
      jest.mocked(client.invalidateQueries).mockClear();
      await fireEvent.press(screen.getByText(t('saveChanges')));
      await waitFor(() => expect(mockPut).toHaveBeenCalledTimes(2));
      await waitFor(() => expect(client.invalidateQueries).toHaveBeenCalledTimes(2));
      expect(screen.getByText(t('validationOptions', { options: 'pressed, soft' }))).toBeTruthy();
      expect(notSaved()).toBeNull();
    });

    const change = async (edit: string) => {
      if (edit === 'field') return fireEvent.changeText(screen.getByLabelText('NAME'), 'Comté 24');
      if (edit === 'refused field') {
        await fireEvent.press(screen.getByLabelText('TYPE'));
        return fireEvent.press(screen.getByLabelText('soft'));
      }
      await fireEvent.press(screen.getByText(t('addImage')));
      await fireEvent.press(screen.getByText(t('gallery')));
      await screen.findByTestId('form-image');
    };

    it.each(['field', 'image', 'refused field'])(
      'still says so after an earlier %s edit',
      async (edit) => {
        cached(['pressed', 'soft'], 'pressed');
        mockPut.mockResolvedValue(refusal);
        const view = await renderScreen(<EditItem />);
        await fireEvent.press(screen.getByText(t('saveChanges')));
        await screen.findByText(t('validationOptions', { options: 'pressed, soft' }));
        await change(edit);
        cached(['uncooked', 'soft'], 'uncooked');
        await view.rerender(wrap(<EditItem />));
        expect(notSaved()).toBeTruthy();
      },
    );

    it.each(['field', 'image'])('drops the message on the next %s edit', async (edit) => {
      cached(['pressed', 'soft'], 'pressed');
      mockPut.mockResolvedValue(refusal);
      const view = await renderScreen(<EditItem />);
      await fireEvent.press(screen.getByText(t('saveChanges')));
      await screen.findByText(t('validationOptions', { options: 'pressed, soft' }));
      cached(['uncooked', 'soft'], 'uncooked');
      await view.rerender(wrap(<EditItem />));
      expect(notSaved()).toBeTruthy();
      await change(edit);
      expect(notSaved()).toBeNull();
    });

    it('shows no old error when the schema changed while the save was on its way', async () => {
      cached(['pressed', 'soft'], 'pressed');
      let answer: (v: unknown) => void = () => {};
      mockPut.mockReturnValue(new Promise((r) => (answer = r)));
      const view = await renderScreen(<EditItem />);
      await fireEvent.press(screen.getByText(t('saveChanges')));
      await waitFor(() => expect(mockPut).toHaveBeenCalled());
      cached(['uncooked', 'soft'], 'uncooked');
      await view.rerender(wrap(<EditItem />));
      await act(async () => answer(refusal));
      await waitFor(() => expect(client.invalidateQueries).toHaveBeenCalled());
      expect(screen.queryByText(/must be one of/)).toBeNull();
      expect(notSaved()).toBeTruthy();
      expect(saveDisabled()).toBe(false);
    });

    it('lists the new options when the refused one is the user’s choice', async () => {
      cached(['pressed', 'soft'], 'pressed');
      mockPut
        .mockResolvedValueOnce(refusal)
        .mockResolvedValue({ data: { id: 7 }, response: { status: 200 } });
      const view = await renderScreen(<EditItem />);
      await fireEvent.press(screen.getByLabelText('TYPE'));
      await fireEvent.press(screen.getByLabelText('soft'));
      await fireEvent.press(screen.getByText(t('saveChanges')));
      await screen.findByText(t('validationOptions', { options: 'pressed, soft' }));
      cached(['pressed', 'creamy'], 'pressed');
      await view.rerender(wrap(<EditItem />));
      expect(screen.getByText(t('validationOptions', { options: 'pressed, creamy' }))).toBeTruthy();
      expect(notSaved()).toBeNull();
      expect(saveDisabled()).toBe(true);
      await fireEvent.press(screen.getByLabelText('TYPE'));
      await fireEvent.press(screen.getByLabelText('creamy'));
      await fireEvent.press(screen.getByText(t('saveChanges')));
      await waitFor(() => expect(mockBack).toHaveBeenCalled());
      expect(mockPut.mock.calls[1][1].body).toMatchObject({ type: 'creamy' });
    });
  });

  it('shows the value once the item and the schema agree', async () => {
    mockItem.mockReturnValue({ data: { id: 7, user_id: 1, name: 'Comté', type: 'pressed' } });
    const view = await renderScreen(<EditItem />);
    expect(screen.queryByText('Pressed')).toBeNull();
    const options = [{ value: 'pressed', label: { fr: 'Pressed', en: 'Pressed' } }];
    const renamed = schema({
      fields: [field('name', 1, 'text'), field('type', 3, 'select', { options })],
    });
    mockQuery.mockImplementation((path: string) =>
      path === '/api/schemas' ? { data: { schemas: [renamed] } } : { data: { ID: 1 } },
    );
    await view.rerender(wrap(<EditItem />));
    expect(screen.getByText('Pressed')).toBeTruthy();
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

  it('shows an error with Retry and Go back when the item fails to load (FORM-02)', async () => {
    mockItem.mockReturnValue({ isError: true, data: undefined, refetch: jest.fn() });
    await renderScreen(<EditItem />);
    expect(screen.getByText(t('failedToLoadItem'))).toBeTruthy();
    await fireEvent.press(screen.getByText(t('goBack')));
    expect(mockBack).toHaveBeenCalled();
  });

  it('goes back to the item list when there is nothing to pop (NAV-06)', async () => {
    mockCanGoBack = false;
    mockItem.mockReturnValue({ isError: true, data: undefined, refetch: jest.fn() });
    await renderScreen(<EditItem />);
    await fireEvent.press(screen.getByText(t('goBack')));
    expect(mockReplace).toHaveBeenCalledWith({
      pathname: '/items/[itemType]',
      params: { itemType: 'cheese' },
    });
  });

  it('shows a non-numeric id as not found (NAV-04)', async () => {
    mockParams = { itemType: 'cheese', itemId: 'abc' };
    await renderScreen(<EditItem />);
    expect(screen.getByText(t('pageNotFound'))).toBeTruthy();
    expect(screen.queryByLabelText('NAME')).toBeNull();
  });
});

describe('image section (FORM-08, D-22)', () => {
  const pick = async (source: string) => {
    await fireEvent.press(screen.getByText(t('addImage')));
    await fireEvent.press(screen.getByText(t(source)));
    await screen.findByTestId('form-image');
  };
  const editItem = (extra: object = {}) => {
    mockParams = { itemType: 'cheese', itemId: '7' };
    mockItem.mockReturnValue({ data: { id: 7, user_id: 1, name: 'Comté', raw: false, ...extra } });
    mockPut.mockResolvedValue({ data: { id: 7 }, response: { status: 200 } });
  };

  it('saves the item first, then uploads the prepared photo, then invalidates', async () => {
    const order: string[] = [];
    mockPost.mockImplementation(async (path: string) => {
      order.push(path);
      return { data: path === '/api/items/{type}' ? { id: 9 } : { image_url: 'u' }, response: {} };
    });
    (client.invalidateQueries as jest.Mock).mockImplementation(async () =>
      order.push('invalidate'),
    );
    await renderScreen(<CreateItem />);
    await fireEvent.changeText(screen.getByLabelText('NAME'), 'Brie');
    await pick('gallery');
    expect(mockPrepare).toHaveBeenCalledWith('file:///picked.png', 4000, 3000);
    expect(screen.getByTestId('form-image').props.source).toEqual([
      { uri: 'file:///prepared.jpg' },
    ]);
    await fireEvent.press(screen.getByText(t('create')));
    await waitFor(() => expect(mockBack).toHaveBeenCalled());
    expect(order.slice(0, 2)).toEqual(['/api/items/{type}', '/api/items/{type}/{id}/image']);
    expect(order.slice(2)).toEqual(Array(5).fill('invalidate'));
    expect(mockPost.mock.calls[1][1].params).toEqual({ path: { type: 'cheese', id: 9 } });
    expect(mockSuccess).toHaveBeenCalledWith(t('itemCreated', { itemType: 'Cheese' }));
  });

  it('keeps the saved item and warns when the upload fails', async () => {
    mockPost
      .mockResolvedValueOnce({ data: { id: 9 }, response: {} })
      .mockResolvedValueOnce({ error: { error: 'too big' }, response: { status: 400 } });
    await renderScreen(<CreateItem />);
    await fireEvent.changeText(screen.getByLabelText('NAME'), 'Brie');
    await pick('camera');
    await fireEvent.press(screen.getByText(t('create')));
    await waitFor(() => expect(mockBack).toHaveBeenCalled());
    expect(mockWarning).toHaveBeenCalledWith(t('imageUploadFailed'));
    expect(mockSuccess).not.toHaveBeenCalled();
    expect(client.invalidateQueries).toHaveBeenCalledTimes(5);
  });

  it('removes the existing image after the update, once confirmed', async () => {
    editItem({ image_url: 'https://img/old.jpg' });
    mockDelete.mockResolvedValue({ data: { message: 'ok' }, response: {} });
    await renderScreen(<EditItem />);
    expect(screen.getByTestId('form-image').props.source).toEqual([{ uri: 'https://img/old.jpg' }]);
    await fireEvent.press(screen.getByText(t('removeImage')));
    await fireEvent.press(screen.getByText(t('remove')));
    expect(screen.queryByTestId('form-image')).toBeNull();
    expect(mockDelete).not.toHaveBeenCalled(); // applied on save (IMG-04)
    await fireEvent.press(screen.getByText(t('saveChanges')));
    await waitFor(() => expect(mockBack).toHaveBeenCalled());
    expect(mockPut.mock.invocationCallOrder[0]).toBeLessThan(
      mockDelete.mock.invocationCallOrder[0],
    );
    expect(mockDelete.mock.calls[0][1].params).toEqual({ path: { type: 'cheese', id: 7 } });
  });

  it('warns when the removal fails', async () => {
    editItem({ image_url: 'https://img/old.jpg' });
    mockDelete.mockResolvedValue({ error: { error: 'x' }, response: { status: 500 } });
    await renderScreen(<EditItem />);
    await fireEvent.press(screen.getByText(t('removeImage')));
    await fireEvent.press(screen.getByText(t('remove')));
    await fireEvent.press(screen.getByText(t('saveChanges')));
    await waitFor(() => expect(mockBack).toHaveBeenCalled());
    expect(mockWarning).toHaveBeenCalledWith(`${t('imageRemoveFailed')}. ${t('serverError')}`); // CACHE-06: the item is saved (D-22), the 5xx says why
  });

  it('adds the timeout to the saved-item warning when the upload does not answer', async () => {
    mockPost
      .mockResolvedValueOnce({ data: { id: 9 }, response: {} })
      .mockRejectedValueOnce(Object.assign(new Error('x'), { name: 'TimeoutError' }));
    await renderScreen(<CreateItem />);
    await fireEvent.changeText(screen.getByLabelText('NAME'), 'Brie');
    await pick('camera');
    await fireEvent.press(screen.getByText(t('create')));
    await waitFor(() => expect(mockBack).toHaveBeenCalled());
    expect(mockWarning).toHaveBeenCalledWith(`${t('imageUploadFailed')}. ${t('requestTimeout')}`);
  });

  it('drops a picked image of a new item without calling the API', async () => {
    mockPost.mockResolvedValue({ data: { id: 9 }, response: {} });
    await renderScreen(<CreateItem />);
    await fireEvent.changeText(screen.getByLabelText('NAME'), 'Brie');
    await pick('gallery');
    await fireEvent.press(screen.getByText(t('removeImage')));
    await fireEvent.press(screen.getByText(t('remove')));
    await fireEvent.press(screen.getByText(t('create')));
    await waitFor(() => expect(mockBack).toHaveBeenCalled());
    expect(mockPost).toHaveBeenCalledTimes(1);
    expect(mockDelete).not.toHaveBeenCalled();
  });

  it('explains a denied camera permission and does not open the camera', async () => {
    mockCameraPermission.mockResolvedValue({ granted: false, canAskAgain: false });
    await renderScreen(<CreateItem />);
    await fireEvent.press(screen.getByText(t('addImage')));
    await fireEvent.press(screen.getByText(t('camera')));
    await screen.findByText(t('cameraPermissionDenied'));
    expect(mockLaunch).not.toHaveBeenCalled();
    expect(screen.queryByTestId('form-image')).toBeNull();
  });

  it('ignores a cancelled pick and reports an image that cannot be processed', async () => {
    mockLaunch.mockResolvedValueOnce({ canceled: true, assets: null });
    await renderScreen(<CreateItem />);
    await fireEvent.press(screen.getByText(t('addImage')));
    await fireEvent.press(screen.getByText(t('gallery')));
    await waitFor(() => expect(mockLaunch).toHaveBeenCalled());
    expect(screen.queryByTestId('form-image')).toBeNull();
    mockPrepare.mockRejectedValueOnce(new Error('decode'));
    await fireEvent.press(screen.getByText(t('addImage')));
    await fireEvent.press(screen.getByText(t('gallery')));
    await screen.findByText(t('imageProcessFailed'));
  });

  it('keeps Save disabled while the photo is being prepared', async () => {
    let finish: (uri: string) => void = () => {};
    mockPrepare.mockReturnValue(new Promise((r) => (finish = r)));
    await renderScreen(<CreateItem />);
    await fireEvent.changeText(screen.getByLabelText('NAME'), 'Brie');
    await fireEvent.press(screen.getByText(t('addImage')));
    fireEvent.press(screen.getByText(t('gallery'))); // not awaited: it settles only when `finish` runs
    await waitFor(() => expect(mockPrepare).toHaveBeenCalled());
    const save = () => screen.getByRole('button', { name: t('create') }).props.accessibilityState;
    expect(save().disabled).toBe(true);
    await act(async () => finish('file:///prepared.jpg'));
    await screen.findByTestId('form-image');
    expect(save().disabled).toBe(false);
  });
});
