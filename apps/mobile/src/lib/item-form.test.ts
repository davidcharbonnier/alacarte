import { formFields } from '@alacarte/domain';
import type { QueryClient } from '@tanstack/react-query';
import type { TFunction } from 'i18next';
import { i18n } from './i18n';
import {
  errorMessage,
  fieldErrors,
  invalidateItems,
  SaveError,
  saveFailure,
  saveItem,
  startValues,
} from './item-form';
import { ITEM_KEY, ITEMS_KEY, STATS_KEY } from './items';

const mockPost = jest.fn();
const mockPut = jest.fn();
jest.mock('./api', () => ({
  client: { POST: (...a: unknown[]) => mockPost(...a), PUT: (...a: unknown[]) => mockPut(...a) },
}));

const t = i18n.t.bind(i18n) as TFunction;
const field = (key: string, field_type: string, extra: object = {}) => ({
  key,
  label: key.toUpperCase(),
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
    field('type', 'select', { options: [{ value: 'hard', label: 'Hard' }] }),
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
    expect(fieldErrors(schema, 'create', ok, t)).toEqual({});
  });

  it('reports required, min length, bad number and min/max, localized', () => {
    expect(fieldErrors(schema, 'create', { ...ok, name: ' ' }, t).name).toBe('NAME is required');
    expect(fieldErrors(schema, 'create', { ...ok, name: 'A' }, t).name).toBe(
      'Minimum length is 2 characters',
    );
    expect(fieldErrors(schema, 'create', { ...ok, age: 'x' }, t).age).toBe(
      'Please enter a valid number',
    );
    expect(fieldErrors(schema, 'create', { ...ok, age: '0' }, t).age).toBe('Minimum value is 1');
    expect(fieldErrors(schema, 'create', { ...ok, age: '61' }, t).age).toBe('Maximum value is 60');
  });

  it('treats a blank optional value as fine on update too', () => {
    expect(fieldErrors(schema, 'update', { ...ok, age: '', type: '' }, t)).toEqual({});
  });
});

describe('errorMessage', () => {
  it('maps API codes and falls back to the API text', () => {
    expect(errorMessage({ field: 'a', code: 'pattern', message: 'x' }, t)).toBe('Invalid format');
    expect(
      errorMessage(
        { field: 'a', code: 'invalid_option', message: 'x', details: { allowed: ['a', 'b'] } },
        t,
      ),
    ).toBe('Value must be one of: a, b');
    expect(errorMessage({ field: 'a', code: 'unknown_field', message: 'raw text' }, t)).toBe(
      'raw text',
    );
  });
});

describe('saveItem', () => {
  const values = { name: 'Brie', age: '12', raw: true, type: '' };

  it('POSTs the payload on create: number parsed, blank null', async () => {
    mockPost.mockResolvedValue({ data: { id: 3 }, response: { status: 200 } });
    await expect(saveItem(schema, values)).resolves.toEqual({ id: 3 });
    expect(mockPost).toHaveBeenCalledWith('/api/items/{type}', {
      params: { path: { type: 'cheese' } },
      body: { name: 'Brie', age: 12, raw: true, type: null },
    });
  });

  it('PUTs on update', async () => {
    mockPut.mockResolvedValue({ data: { id: 3 }, response: { status: 200 } });
    await saveItem(schema, values, 3);
    expect(mockPut).toHaveBeenCalledWith(
      '/api/items/{type}/{id}',
      expect.objectContaining({ params: { path: { type: 'cheese', id: 3 } } }),
    );
  });

  it('throws the API message and field errors', async () => {
    const errors = [{ field: 'name', code: 'required' as const, message: 'm' }];
    mockPost.mockResolvedValue({ error: { error: 'bad', errors }, response: { status: 400 } });
    await expect(saveItem(schema, values)).rejects.toEqual(new SaveError('bad', errors));
    mockPost.mockResolvedValue({ error: undefined, response: { status: 500 } });
    await expect(saveItem(schema, values)).rejects.toEqual(new SaveError(''));
  });
});

describe('saveFailure', () => {
  const fields = formFields(schema);
  const e = (field: string, message: string) => ({
    field,
    code: 'unknown_field' as const,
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

  it('uses the API message, then the localized fallback (also for an empty message)', () => {
    expect(saveFailure(new SaveError('boom'), fields, t, 'fb').banner).toBe('boom');
    expect(saveFailure(new SaveError(''), fields, t, 'fb').banner).toBe('fb');
    expect(saveFailure(new TypeError('network'), fields, t, 'fb').banner).toBe('fb');
  });
});

it('invalidateItems reloads lists, item and stats (D-27)', async () => {
  const invalidateQueries = jest.fn().mockResolvedValue(undefined);
  await invalidateItems({ invalidateQueries } as unknown as QueryClient);
  expect(invalidateQueries.mock.calls.map(([o]) => o.queryKey)).toEqual([
    ITEMS_KEY,
    ITEM_KEY,
    STATS_KEY,
  ]);
});
