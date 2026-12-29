// @vitest-environment jsdom
import '../test/dom';
import type { components } from '@alacarte/api-client';
import { createI18n } from '@alacarte/i18n';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { I18nextProvider } from 'react-i18next';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { useItem } from '../lib/items';
import { useSchemas } from '../lib/schemas';
import { ItemForm } from './item-form';

// Same as lib/item-form.test.ts: openapi-fetch captures `fetch` when ./api loads, so the mock goes first.
const fetchMock = vi.hoisted(() => {
  const mock = vi.fn();
  globalThis.fetch = mock;
  return mock;
});

vi.mock('../lib/item-image', async (original) => ({
  ...(await original<typeof import('../lib/item-image')>()),
  prepareImage: async () => new File(['jpeg'], 'image.jpg', { type: 'image/jpeg' }),
}));

type Schema = components['schemas']['SchemaSummary'];
const field = (key: string, order: number, field_type: string, extra: object = {}) => ({
  key,
  label: { fr: key.toUpperCase(), en: key.toUpperCase() },
  field_type,
  required: false,
  order,
  options: [],
  validation: [],
  display: {},
  ...extra,
});
const schema = {
  id: 1,
  name: 'wine',
  display_name: { fr: 'Wine', en: 'Wine' },
  groups: [],
  plural_name: { fr: 'Wines', en: 'Wines' },
  icon: 'wine',
  color: 'claret',
  is_active: true,
  unique_fields: [],
  fields: [
    field('name', 1, 'text', { required: true }),
    field('age', 2, 'number', { validation: { min: 1, max: 60 } }),
    field('kind', 3, 'select', {
      options: [
        { value: 'red', label: { fr: 'Red', en: 'Red' } },
        { value: 'white', label: { fr: 'White', en: 'White' } },
      ],
    }),
  ],
} as Schema;

const onDone = vi.fn();
const setup = (item?: components['schemas']['ItemOut'], shown: Schema = schema) => {
  const user = userEvent.setup();
  const client = new QueryClient();
  const invalidate = vi.spyOn(client, 'invalidateQueries');
  const form = (next: Schema) => (
    <I18nextProvider i18n={createI18n('en')}>
      <QueryClientProvider client={client}>
        <ItemForm schema={next} item={item} onDone={onDone} />
      </QueryClientProvider>
    </I18nextProvider>
  );
  const view = render(form(shown));
  return {
    user,
    invalidate,
    show: (next: Schema) => view.rerender(form(next)),
    name: screen.getByLabelText(/^NAME/),
    age: screen.getByLabelText('AGE'),
    kind: screen.getByRole('combobox'),
    save: screen.getByRole('button', { name: item ? 'Save changes' : 'Create' }),
  };
};
const reply = (status: number, body: unknown) =>
  fetchMock.mockImplementation(async () => Response.json(body, { status }));
const apiError = (field: string, message: string) => ({ field, code: 'unknown_schema', message });

beforeEach(() => {
  fetchMock.mockReset();
  onDone.mockReset();
});

describe('ItemForm typing and validation (FORM-04/05, D-26)', () => {
  it('shows no error before the user edits, and Save is enabled', () => {
    const { save } = setup();
    expect(screen.queryByRole('alert')).toBeNull();
    expect(save).toBeEnabled();
  });
  it('typing fills the field; the required error shows after it is emptied and disables Save', async () => {
    const { user, name, save } = setup();
    await user.type(name, 'Chianti');
    expect(name).toHaveValue('Chianti');
    expect(screen.queryByRole('alert')).toBeNull();
    await user.clear(name);
    expect(screen.getByRole('alert')).toHaveTextContent('NAME is required');
    expect(name).toBeInvalid();
    expect(save).toBeDisabled();
    await user.type(name, 'x');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(save).toBeEnabled();
  });
  it('a range error shows under the number and clears when fixed', async () => {
    const { user, name, age, save } = setup();
    await user.type(name, 'Chianti');
    await user.type(age, '99');
    expect(screen.getByRole('alert')).toHaveTextContent('Maximum value is 60');
    expect(save).toBeDisabled();
    await user.clear(age);
    await user.type(age, '0');
    expect(screen.getByRole('alert')).toHaveTextContent('Minimum value is 1');
    await user.clear(age);
    await user.type(age, '12,5'); // a decimal comma is a point
    expect(age).toHaveValue('12.5');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(save).toBeEnabled();
  });
  it('a number that is not a number is an error', async () => {
    const { user, name, age, save } = setup();
    await user.type(name, 'Chianti');
    await user.type(age, 'abc');
    expect(screen.getByRole('alert')).toHaveTextContent('Please enter a valid number');
    expect(save).toBeDisabled();
  });
  it('submitting an untouched form shows the required error and sends nothing', async () => {
    const { user, save } = setup();
    await user.click(save);
    expect(screen.getByRole('alert')).toHaveTextContent('NAME is required');
    expect(save).toBeDisabled();
    expect(fetchMock).not.toHaveBeenCalled();
  });
});

describe('ItemForm select popover (FORM-03)', () => {
  it('opens a listbox with Not specified and the options, picks one and clears it again', async () => {
    const { user, kind } = setup();
    expect(kind).toHaveTextContent('Not specified');
    await user.click(kind);
    const options = screen.getAllByRole('option').map((o) => o.textContent);
    expect(options).toEqual(['Not specified', 'Red', 'White']);
    await user.click(screen.getByRole('option', { name: 'White' }));
    expect(screen.queryByRole('listbox')).toBeNull();
    expect(kind).toHaveTextContent('White');
    await user.click(kind);
    await user.click(screen.getByRole('option', { name: 'Not specified' }));
    expect(kind).toHaveTextContent('Not specified');
  });
  it('sends the chosen option', async () => {
    reply(200, { id: 5 });
    const { user, name, kind, save } = setup();
    await user.type(name, 'Chianti');
    await user.click(kind);
    await user.click(screen.getByRole('option', { name: 'Red' }));
    await user.click(save);
    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
    const req = fetchMock.mock.calls.at(-1)?.[0] as Request;
    expect(await req.json()).toEqual({ name: 'Chianti', age: null, kind: 'red' });
  });
});

describe('ItemForm failed save (D-21, FORM-05)', () => {
  it('keeps every input and shows the localized banner when the body has no text', async () => {
    // A proxy error page: HTML, no JSON text to show.
    fetchMock.mockResolvedValue(new Response('<html>Bad gateway</html>', { status: 502 }));
    const { user, name, age, kind, save } = setup();
    await user.type(name, 'Chianti');
    await user.type(age, '12');
    await user.click(kind);
    await user.click(screen.getByRole('option', { name: 'Red' }));
    await user.click(save);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Server error occurred. Please try again later.',
    );
    expect(name).toHaveValue('Chianti');
    expect(age).toHaveValue('12');
    expect(kind).toHaveTextContent('Red');
    expect(onDone).not.toHaveBeenCalled();
    expect(save).toBeEnabled();
  });
  it('maps a failed request without a response to the network message (CACHE-06)', async () => {
    fetchMock.mockRejectedValue(new TypeError('Failed to fetch'));
    const { user, name, save } = setup();
    await user.type(name, 'Chianti');
    await user.click(save);
    expect(await screen.findByRole('alert')).toHaveTextContent(
      'Connection failed. Please check your network and try again.',
    );
    expect(name).toHaveValue('Chianti');
  });
  it('shows the first API error of a field under it and clears it when the field is edited', async () => {
    reply(400, { error: 'bad', errors: [apiError('name', 'first'), apiError('name', 'second')] });
    const { user, name, save } = setup();
    await user.type(name, 'Chianti');
    await user.click(save);
    const alert = await screen.findByRole('alert');
    expect(alert).toHaveTextContent('first');
    expect(alert).not.toHaveTextContent('second');
    expect(screen.getAllByRole('alert')).toHaveLength(1); // no banner besides the field error
    expect(name).toHaveValue('Chianti');
    expect(save).toBeDisabled();
    await user.type(name, '!');
    expect(screen.queryByRole('alert')).toBeNull();
    expect(save).toBeEnabled();
  });
  it('puts an error without a form field in the banner and drops it on the next edit', async () => {
    reply(400, { error: 'bad', errors: [apiError('ghost', 'unknown thing')] });
    const { user, name, save } = setup();
    await user.type(name, 'Chianti');
    await user.click(save);
    expect(await screen.findByRole('alert')).toHaveTextContent('unknown thing');
    expect(name).not.toBeInvalid();
    expect(save).toBeEnabled();
    await user.type(name, '!');
    expect(screen.queryByRole('alert')).toBeNull();
  });
  it('shows the API message in the banner when there are no field errors', async () => {
    reply(409, { error: 'Item already exists' });
    const { user, name, save } = setup();
    await user.type(name, 'Chianti');
    await user.click(save);
    expect(await screen.findByRole('alert')).toHaveTextContent('Item already exists');
  });
});

// #317: the cached item and schema can disagree on a renamed option slug.
describe('ItemForm edit with a select value the schema does not offer', () => {
  const item = { id: 7, name: 'Chianti', kind: 'rouge' } as never;
  const sentBody = async () => {
    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
    const req = fetchMock.mock.calls.at(-1)?.[0] as Request;
    return req.json();
  };
  it.each([false, true])('an unrelated edit leaves it alone (required: %s)', async (required) => {
    reply(200, { id: 7 });
    const fields = schema.fields.map((f) => (f.key === 'kind' ? { ...f, required } : f));
    const { user, name, save } = setup(item, { ...schema, fields });
    await user.type(name, ' Riserva');
    await user.click(save);
    expect(await sentBody()).toEqual({ name: 'Chianti Riserva', age: null });
  });
  it('refetches both and shows the value once they agree', async () => {
    const { user, invalidate, show, kind, save } = setup(item);
    expect(invalidate.mock.calls.map(([f]) => f?.queryKey)).toEqual([
      ['get', '/api/schemas'],
      ['get', '/api/items/{type}/{id}'],
    ]);
    const renamed = { value: 'rouge', label: { fr: 'Rouge', en: 'Rouge' } };
    show({
      ...schema,
      fields: schema.fields.map((f) => (f.key === 'kind' ? { ...f, options: [renamed] } : f)),
    });
    expect(kind).toHaveTextContent('Rouge');
    reply(200, { id: 7 });
    await user.click(save);
    expect(await sentBody()).toEqual({ name: 'Chianti', age: null, kind: 'rouge' });
  });
  // #333: Radix mirrors the value into a native <select>; reporting '' back would count as an edit.
  it.each([false, true])(
    'a rename while the form is open sends nothing for an untouched select (required: %s)',
    async (required) => {
      reply(200, { id: 7 });
      const withSlug = (value: string): Schema => ({
        ...schema,
        fields: schema.fields.map((f) =>
          f.key === 'kind'
            ? { ...f, required, options: [{ value, label: { fr: value, en: value } }] }
            : f,
        ),
      });
      const { user, show, name, kind, save } = setup(item, withSlug('rouge'));
      expect(kind).toHaveTextContent('rouge');
      show(withSlug('red'));
      await user.type(name, ' Riserva');
      await user.click(save);
      expect(await sentBody()).toEqual({ name: 'Chianti Riserva', age: null });
    },
  );
  it('an unrelated edit still sends a value the schema offers', async () => {
    reply(200, { id: 7 });
    const { user, name, save } = setup({ id: 7, name: 'Chianti', kind: 'red' } as never);
    await user.type(name, ' Riserva');
    await user.click(save);
    expect(await sentBody()).toEqual({ name: 'Chianti Riserva', age: null, kind: 'red' });
  });
  it('sends what the user chooses instead', async () => {
    reply(200, { id: 7 });
    const { user, kind, save } = setup(item);
    await user.click(kind);
    await user.click(screen.getByRole('option', { name: 'White' }));
    await user.click(save);
    expect(await sentBody()).toMatchObject({ kind: 'white' });
  });
});

// #331: both cached copies predate a slug rename, so the old slug is sent and the API refuses it.
describe('ItemForm edit after the API refuses a select option', () => {
  const option = (value: string) => ({ value, label: { fr: value, en: value } });
  // The API: its schema and item follow `rename`, and a PUT with a slug it does not offer is a 400.
  const server = (required = false) => {
    let slugs = ['rouge', 'white'];
    let kind = 'rouge';
    let down = false;
    let held = Promise.resolve();
    const puts: Record<string, unknown>[] = [];
    fetchMock.mockImplementation(async (req: Request) => {
      if (req.method === 'PUT') {
        const body = await req.json();
        puts.push(body);
        await held;
        if (body.kind === undefined || slugs.includes(body.kind)) return Response.json({ id: 7 });
        const errors = [{ field: 'kind', code: 'invalid_option', message: 'x' }];
        return Response.json({ error: 'validation_failed', errors }, { status: 400 });
      }
      if (down) return Response.json({}, { status: 500 });
      if (new URL(req.url).pathname !== '/api/schemas')
        return Response.json({ id: 7, user_id: 1, name: 'Chianti', kind });
      const fields = schema.fields.map((f) =>
        f.key === 'kind' ? { ...f, required, options: slugs.map(option) } : f,
      );
      return Response.json({ schemas: [{ ...schema, fields }] });
    });
    return {
      puts,
      rename: (from: string, to: string) => {
        slugs = slugs.map((s) => (s === from ? to : s));
        if (kind === from) kind = to;
      },
      fail: () => {
        down = true;
      },
      recover: () => {
        down = false;
      },
      /** The next answers to a PUT wait for the returned release. */
      hold: () => {
        let release = () => {};
        held = new Promise((r) => {
          release = r;
        });
        return release;
      },
    };
  };
  function Live() {
    const schemas = useSchemas();
    const item = useItem('wine', 7);
    const live = schemas.data?.schemas?.[0];
    return live && item.data ? <ItemForm schema={live} item={item.data} onDone={onDone} /> : null;
  }
  const open = async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    render(
      <I18nextProvider i18n={createI18n('en')}>
        <QueryClientProvider client={client}>
          <Live />
        </QueryClientProvider>
      </I18nextProvider>,
    );
    return {
      user: userEvent.setup(),
      client,
      name: await screen.findByLabelText(/^NAME/),
      kind: screen.getByRole('combobox'),
      save: screen.getByRole('button', { name: 'Save changes' }),
    };
  };

  const notSaved = 'Not saved yet: the options were updated. Save again.';

  const change = async (edit: string, user: ReturnType<typeof userEvent.setup>) => {
    if (edit === 'field') return user.type(screen.getByLabelText(/^NAME/), '!');
    if (edit === 'refused field') {
      await user.click(screen.getByRole('combobox'));
      return user.click(screen.getByRole('option', { name: 'white' }));
    }
    URL.createObjectURL = vi.fn(() => 'blob:preview');
    URL.revokeObjectURL = vi.fn();
    const file = new File(['png'], 'a.png', { type: 'image/png' });
    await user.upload(screen.getByTestId('image-input'), file);
  };

  it.each(['field', 'image', 'refused field'])(
    'still says so after an earlier %s edit',
    async (edit) => {
      const api = server();
      const { user, client, save } = await open();
      api.rename('rouge', 'red');
      api.fail();
      await user.click(save);
      await screen.findByRole('alert');
      await change(edit, user);
      api.recover();
      await act(() => client.invalidateQueries());
      expect(await screen.findByText(notSaved)).toBeInTheDocument();
    },
  );

  it.each(['field', 'image'])('drops the message on the next %s edit', async (edit) => {
    const api = server();
    const { user, save } = await open();
    api.rename('rouge', 'red');
    await user.click(save);
    expect(await screen.findByText(notSaved)).toBeInTheDocument();
    await change(edit, user);
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it.each([false, true])(
    'refetches, clears the error and saves without leaving the form (required: %s)',
    async (required) => {
      const api = server(required);
      const { user, name, kind, save } = await open();
      api.rename('rouge', 'red');
      await user.type(name, ' Riserva');
      await user.click(save);
      await waitFor(() => expect(kind).toHaveTextContent('red'));
      await waitFor(() => expect(save).toBeEnabled());
      expect(screen.getByRole('alert')).toHaveTextContent(notSaved);
      expect(name).toHaveValue('Chianti Riserva');
      await user.click(save);
      await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
      expect(api.puts).toEqual([
        { name: 'Chianti Riserva', age: null, kind: 'rouge' },
        { name: 'Chianti Riserva', age: null, kind: 'red' },
      ]);
    },
  );

  it('lists the new options when the refused one is the user’s choice', async () => {
    const api = server();
    const { user, kind, save } = await open();
    await user.click(kind);
    await user.click(screen.getByRole('option', { name: 'white' }));
    api.rename('white', 'blanc');
    await user.click(save);
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent('rouge, blanc'));
    expect(screen.queryByText(notSaved)).toBeNull();
    expect(save).toBeDisabled();
    await user.click(kind);
    await user.click(screen.getByRole('option', { name: 'blanc' }));
    expect(screen.queryByRole('alert')).toBeNull();
    await user.click(save);
    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
    expect(api.puts.at(-1)).toMatchObject({ kind: 'blanc' });
  });

  it('shows no old error when the schema changed while the save was on its way', async () => {
    const api = server();
    const { user, client, name, kind, save } = await open();
    api.rename('rouge', 'red');
    const release = api.hold();
    await user.type(name, ' Riserva');
    await user.click(save);
    await act(() => client.invalidateQueries());
    await waitFor(() => expect(kind).toHaveTextContent('red'));
    release();
    await waitFor(() => expect(save).toBeEnabled());
    expect(screen.getByRole('alert')).toHaveTextContent(notSaved);
  });

  it('keeps the error while the schema cannot be refetched, and saving again retries', async () => {
    const api = server();
    const { user, client, name, kind, save } = await open();
    api.rename('rouge', 'red');
    api.fail();
    await user.type(name, ' Riserva');
    await user.click(save);
    expect(await screen.findByRole('alert')).toHaveTextContent('rouge, white');
    expect(screen.queryByText(notSaved)).toBeNull();
    await waitFor(() =>
      expect(client.getQueryState(['get', '/api/schemas', {}])?.status).toBe('error'),
    );
    expect(screen.getByRole('alert')).toBeInTheDocument();
    expect(save).toBeEnabled();
    api.recover();
    await user.click(save); // refused again, and this time the refetch answers
    await waitFor(() => expect(kind).toHaveTextContent('red'));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(notSaved));
    await user.click(save);
    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
    expect(api.puts.map((b) => b.kind)).toEqual(['rouge', 'rouge', 'red']);
  });
});

describe('ItemForm success', () => {
  it('posts the payload, then leaves', async () => {
    reply(200, { id: 5 });
    const { user, name, age, save } = setup();
    await user.type(name, 'Chianti');
    await user.type(age, '12');
    await user.click(save);
    await waitFor(() => expect(onDone).toHaveBeenCalledTimes(1));
    const req = fetchMock.mock.calls.at(-1)?.[0] as Request;
    expect(`${req.method} ${new URL(req.url).pathname}`).toBe('POST /api/items/wine');
    expect(await req.json()).toEqual({ name: 'Chianti', age: 12, kind: null });
  });
  it('Cancel leaves without sending', async () => {
    const { user } = setup();
    await user.click(screen.getByRole('button', { name: 'Cancel' }));
    expect(onDone).toHaveBeenCalledTimes(1);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
