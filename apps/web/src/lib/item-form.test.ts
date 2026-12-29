import { formFields } from '@alacarte/domain';
import { createI18n } from '@alacarte/i18n';
import { QueryClient } from '@tanstack/react-query';
import type { TFunction } from 'i18next';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import {
  errorMessage,
  fieldErrors,
  formState,
  invalidateItems,
  SaveError,
  saveFailure,
  saveItem,
  startValues,
} from './item-form';
import { ITEM_KEY, ITEMS_KEY, MY_ITEMS_KEY, SEARCH_KEY, STATS_KEY } from './items';

// openapi-fetch captures `fetch` when the client is created: install the mock before ./api loads.
const fetchMock = vi.hoisted(() => {
  const mock = vi.fn();
  globalThis.fetch = mock;
  return mock;
});

const t = createI18n('en').t.bind(createI18n('en')) as TFunction;
const field = (key: string, field_type: string, extra: object = {}) => ({
  key,
  label: { fr: `${key.toUpperCase()}-fr`, en: key.toUpperCase() },
  field_type,
  order: 1,
  required: false,
  options: [],
  validation: [],
  display: {},
  ...extra,
});
const schema = {
  name: 'cheese',
  is_active: true,
  fields: [
    field('name', 'text', { required: true, validation: { minLength: 2 } }),
    field('age', 'number', { validation: { min: 1, max: 60 } }),
    field('raw', 'checkbox'),
    field('type', 'select', { options: [{ value: 'hard', label: { fr: 'Dur', en: 'Hard' } }] }),
  ],
};

describe('startValues', () => {
  it('is blank on create', () => {
    expect(startValues(schema)).toEqual({ name: '', age: '', raw: false, type: '' });
  });

  it('loads the item: select outside its options empty (FORM-03)', () => {
    const item = { id: 1, name: 'Comté', age: 12, raw: true, type: 'gone' } as never;
    expect(startValues(schema, item)).toEqual({ name: 'Comté', age: 12, raw: true, type: '' });
  });
});

describe('fieldErrors (D-26)', () => {
  const ok = { name: 'Brie', age: '12', raw: false, type: 'hard' };

  it('has none for a valid form', () => {
    expect(fieldErrors(schema, 'create', ok, t, 'en')).toEqual({});
  });

  it('reports required, min length, bad number and min/max, localized', () => {
    expect(fieldErrors(schema, 'create', { ...ok, name: ' ' }, t, 'en').name).toBe(
      'NAME is required',
    );
    expect(fieldErrors(schema, 'create', { ...ok, name: 'A' }, t, 'en').name).toBe(
      'Minimum length is 2 characters',
    );
    expect(fieldErrors(schema, 'create', { ...ok, age: 'x' }, t, 'en').age).toBe(
      'Please enter a valid number',
    );
    expect(fieldErrors(schema, 'create', { ...ok, age: '0' }, t, 'en').age).toBe(
      'Minimum value is 1',
    );
    expect(fieldErrors(schema, 'create', { ...ok, age: '61' }, t, 'en').age).toBe(
      'Maximum value is 60',
    );
  });

  it('treats a blank optional value as fine on update too', () => {
    expect(fieldErrors(schema, 'update', { ...ok, age: '', type: '' }, t, 'en')).toEqual({});
  });

  it('accepts a negative or decimal number', () => {
    const open = { fields: [field('delta', 'number')], name: 'x', is_active: true };
    expect(fieldErrors(open, 'create', { delta: '-2.5' }, t, 'en')).toEqual({});
  });
});

describe('errorMessage', () => {
  const fields = formFields(
    {
      fields: [field('a', 'select', { options: [{ value: 'x', label: { fr: 'Ixe', en: 'Ex' } }] })],
    },
    'fr',
  );
  it('maps API codes and falls back to the API text', () => {
    const e = (code: string, extra = {}) => ({ field: 'a', code, message: 'raw text', ...extra });
    expect(errorMessage(e('pattern') as never, t, fields)).toBe('Invalid format');
    expect(errorMessage({ ...e('unknown_field'), field: 'zz' } as never, t, fields)).toBe(
      'Unknown field: zz',
    );
    expect(
      errorMessage(e('type_mismatch', { details: { expected: 'boolean' } }) as never, t, fields),
    ).toBe('Must be yes or no');
    expect(errorMessage(e('unknown_schema') as never, t, fields)).toBe('raw text');
  });

  it('shows the field label and option labels in the form language', () => {
    expect(errorMessage({ field: 'a', code: 'required', message: 'x' }, t, fields)).toBe(
      'A-fr is required',
    );
    expect(
      errorMessage(
        { field: 'a', code: 'invalid_option', message: 'x', details: { allowed: ['x'] } },
        t,
        fields,
      ),
    ).toBe('Value must be one of: Ixe');
    expect(errorMessage({ field: 'gone', code: 'required', message: 'raw text' }, t, fields)).toBe(
      'raw text',
    );
  });
});

describe('saveItem', () => {
  const values = { name: 'Brie', age: '12', raw: true, type: '' };
  const reply = (status: number, body: unknown) =>
    fetchMock.mockImplementation(async () => Response.json(body, { status }));
  const sent = async () => {
    const req = fetchMock.mock.calls.at(-1)?.[0] as Request;
    return { method: req.method, path: new URL(req.url).pathname, body: await req.json() };
  };
  beforeEach(() => fetchMock.mockReset());

  it('POSTs the payload on create: number parsed, blank null', async () => {
    reply(200, { id: 3 });
    await expect(saveItem(schema, values)).resolves.toEqual({ id: 3 });
    expect(await sent()).toEqual({
      method: 'POST',
      path: '/api/items/cheese',
      body: { name: 'Brie', age: 12, raw: true, type: null },
    });
  });

  it('PUTs on update', async () => {
    reply(200, { id: 3 });
    await saveItem(schema, values, 3);
    expect(await sent()).toMatchObject({ method: 'PUT', path: '/api/items/cheese/3' });
  });

  it('throws the API message and field errors', async () => {
    const errors = [{ field: 'name', code: 'required', message: 'm' }];
    reply(400, { error: 'bad', errors });
    await expect(saveItem(schema, values)).rejects.toEqual(
      new SaveError('bad', errors as never, 400),
    );
    reply(502, null);
    await expect(saveItem(schema, values)).rejects.toEqual(new SaveError('', [], 502));
    reply(500, { error: 'pq: syntax error' }); // raw server text of a 5xx is dropped (D-19)
    await expect(saveItem(schema, values)).rejects.toEqual(new SaveError('', undefined, 500));
  });
});

describe('saveFailure', () => {
  const fields = formFields(schema, 'en');
  const e = (field: string, message: string) => ({
    field,
    code: 'unknown_schema' as const,
    message,
  });

  it('keeps the first error of a field, like the client check', () => {
    const err = new SaveError('bad', [e('name', 'first'), e('name', 'second'), e('age', 'old')]);
    expect(saveFailure(err, fields, t, 'fb')).toEqual({
      fields: { name: 'first', age: 'old' },
      banner: null,
    });
  });

  it('sends errors without a form field to the banner', () => {
    const err = new SaveError('bad', [e('name', 'on field'), e('ghost', 'loose')]);
    expect(saveFailure(err, fields, t, 'fb')).toEqual({
      fields: { name: 'on field' },
      banner: 'loose',
    });
  });

  it('uses the API message, then the fallback (also for an empty message)', () => {
    expect(saveFailure(new SaveError('boom'), fields, t, 'fb').banner).toBe('boom');
    expect(saveFailure(new SaveError(''), fields, t, 'fb').banner).toBe('fb');
    expect(saveFailure(new TypeError('network'), fields, t, 'fb').banner).toBe('fb');
  });
});

it('invalidateItems reloads lists, item and stats (D-27)', async () => {
  const queryClient = new QueryClient();
  const spy = vi.spyOn(queryClient, 'invalidateQueries');
  await invalidateItems(queryClient);
  expect(spy.mock.calls.map(([o]) => o?.queryKey)).toEqual([
    ITEMS_KEY,
    ITEM_KEY,
    STATS_KEY,
    MY_ITEMS_KEY,
    SEARCH_KEY,
  ]);
});

describe('formState (D-05, D-09)', () => {
  const active = { is_active: true };
  const base = {
    schemasLoaded: true,
    schema: active,
    schemasFailed: false,
    editing: true,
    item: { user_id: 1 },
    itemMissing: false,
    itemFailed: false,
    me: { ID: 1 },
    meFailed: false,
  };
  it('opens the form for the owner, and create needs no item', () => {
    expect(formState(base)).toBe('ready');
    expect(formState({ ...base, editing: false, item: undefined, me: undefined })).toBe('ready');
  });
  it('is not-found for a non-owner, a missing item, an inactive or unknown schema', () => {
    expect(formState({ ...base, me: { ID: 2 } })).toBe('notFound');
    expect(formState({ ...base, item: undefined, itemMissing: true })).toBe('notFound');
    expect(formState({ ...base, schema: { is_active: false } })).toBe('notFound');
    expect(formState({ ...base, schema: undefined })).toBe('notFound');
  });
  it('waits for the data, and fails only without data', () => {
    expect(formState({ ...base, schemasLoaded: false, schema: undefined })).toBe('loading');
    expect(formState({ ...base, item: undefined })).toBe('loading');
    expect(formState({ ...base, item: undefined, itemFailed: true })).toBe('failed');
    expect(
      formState({ ...base, schemasLoaded: false, schema: undefined, schemasFailed: true }),
    ).toBe('failed');
    expect(formState({ ...base, me: undefined, meFailed: true })).toBe('failed');
    expect(formState({ ...base, itemFailed: true })).toBe('ready');
  });
});
