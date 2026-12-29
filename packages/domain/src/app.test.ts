import { describe, expect, it } from 'vitest';
import type { ItemSchema, SchemaField } from './index';
import {
  fieldSchema,
  formFields,
  hasStaleSelect,
  initialValues,
  issueParams,
  itemDisplay,
  itemSchema,
  sameOptions,
  sentValues,
  toPayload,
} from './index';

const field = (
  over: Partial<SchemaField> & Pick<SchemaField, 'key' | 'field_type'>,
): SchemaField => ({
  label: { fr: `${over.key}-fr`, en: over.key },
  required: false,
  order: 0,
  options: [],
  validation: [],
  display: {},
  ...over,
});

const schema: ItemSchema = {
  name: 'wine',
  is_active: true,
  fields: [
    field({ key: 'year', field_type: 'number', order: 3, validation: { min: 1900 } }),
    field({
      key: 'name',
      field_type: 'text',
      order: 1,
      required: true,
      display: { primary: true },
    }),
    field({
      key: 'color',
      field_type: 'enum',
      order: 2,
      options: [{ value: 'red', label: { fr: 'Rouge', en: 'Red' } }],
      display: { badge: true },
    }),
    field({ key: 'producer', field_type: 'text', order: 4, display: { secondary: true } }),
    field({ key: 'organic', field_type: 'checkbox', order: 5 }),
    field({ key: 'odd', field_type: 'colour', order: 6, group: 'x' }),
  ],
};

describe('zod schemas', () => {
  it('itemSchema reports server errors as issues', () => {
    const r = itemSchema(schema).safeParse({ year: 1800, nope: 1 });
    expect(r.success).toBe(false);
    expect(r.error?.issues.map((i) => [i.path.join('.'), issueParams(i)?.code])).toEqual([
      ['year', 'min_value'],
      ['name', 'required'],
      ['nope', 'unknown_field'],
    ]);
  });

  it('itemSchema update only checks the keys sent', () => {
    expect(itemSchema(schema, 'update').safeParse({ year: 1950 }).success).toBe(true);
    expect(itemSchema(schema, 'update').safeParse({ name: ' ' }).success).toBe(false);
  });

  it('fieldSchema validates one value', () => {
    const color = schema.fields[2];
    expect(fieldSchema(color).safeParse('red').success).toBe(true);
    const issue = fieldSchema(color).safeParse('blue').error?.issues[0];
    expect(issue && issueParams(issue)?.code).toBe('invalid_option');
  });
});

describe('form helpers', () => {
  const fields = formFields(schema, 'en');

  it('orders fields, maps types and keeps constraints', () => {
    expect(fields.map((f) => [f.key, f.input])).toEqual([
      ['name', 'text'],
      ['color', 'select'],
      ['year', 'number'],
      ['producer', 'text'],
      ['organic', 'checkbox'],
      ['odd', 'text'],
    ]);
    expect(fields[2].constraints).toEqual({ min: 1900 });
    expect(fields[5].group).toBe('x');
  });

  it('initialValues and toPayload round-trip a blank form to a valid payload', () => {
    const values = initialValues(fields, { name: 'Chinon' });
    expect(values).toMatchObject({ name: 'Chinon', year: '', organic: false });
    const payload = toPayload(fields, { ...values, year: '1999' });
    expect(payload).toMatchObject({ year: 1999, color: null, organic: false });
    expect(itemSchema(schema).safeParse(payload).success).toBe(true);
    expect(toPayload(fields, { year: 'abc' }).year).toBe('abc');
  });
});

describe('itemDisplay', () => {
  it('picks badge, subtitle and rows like the Flutter client', () => {
    expect(
      itemDisplay(schema, { name: 'Chinon', color: 'red', year: 1999, organic: false }, 'en'),
    ).toEqual({
      badge: 'Red',
      subtitle: '',
      rows: [
        { key: 'year', label: 'year', value: '1999' },
        { key: 'organic', label: 'organic', value: false },
      ],
    });
    expect(itemDisplay(schema, { name: 'Chinon', producer: 'Joguet' }, 'en').subtitle).toBe(
      'Joguet',
    );
  });
});

describe('edge cases', () => {
  const text = field({ key: 'constructor', field_type: 'text', required: true });
  const s: ItemSchema = { name: 't', is_active: true, fields: [text] };

  it('reads own keys only', () => {
    expect(itemSchema(s).safeParse({}).success).toBe(false);
    expect(initialValues(formFields(s, 'en'))).toEqual({ constructor: '' });
  });

  it('toPayload leaves inf/nan as text and reads "1" as checked', () => {
    const n = formFields({ fields: [field({ key: 'n', field_type: 'number' })] }, 'en');
    expect(toPayload(n, { n: 'inf' })).toEqual({ n: 'inf' });
    const c = formFields({ fields: [field({ key: 'c', field_type: 'checkbox' })] }, 'en');
    expect(toPayload(c, { c: '1' })).toEqual({ c: true });
  });
});

describe('selects on edit (#317)', () => {
  const fields = formFields(
    {
      fields: [
        {
          key: 'kind',
          label: { en: 'Kind', fr: 'Type' },
          field_type: 'select',
          required: true,
          order: 1,
          options: [{ value: 'red', label: { en: 'Red', fr: 'Rouge' } }],
          validation: [],
          display: {},
        },
      ],
    },
    'en',
  );
  const item = { kind: 'old' };
  const optional = fields.map((f) => ({ ...f, required: false }));

  it('leaves out an untouched stored value the schema does not offer', () => {
    for (const shown of [fields, optional]) {
      expect(sentValues(shown, { kind: '' }, item, {})).toEqual({});
    }
    expect(toPayload(fields, {})).toEqual({});
  });
  it('sends an untouched offered value', () => {
    expect(sentValues(fields, { kind: 'red' }, { kind: 'red' }, {})).toEqual({ kind: 'red' });
  });
  it('without a stored value, leaves out an optional select and sends a required one', () => {
    for (const stored of [{}, { kind: null }, { kind: '' }]) {
      expect(sentValues(optional, { kind: '' }, stored, {})).toEqual({});
      expect(sentValues(fields, { kind: '' }, stored, {})).toEqual({ kind: '' });
    }
  });
  it('sends a changed or cleared value, and everything on create', () => {
    for (const kind of ['red', ''])
      expect(sentValues(optional, { kind }, item, { kind })).toEqual({ kind });
    expect(sentValues(optional, { kind: '' }, undefined, {})).toEqual({ kind: '' });
  });
  it('tells when a stored value is not an option', () => {
    expect(hasStaleSelect(fields, item)).toBe(true);
    for (const stored of [undefined, {}, { kind: 'red' }])
      expect(hasStaleSelect(fields, stored)).toBe(false);
  });
  it('compares the option slugs of two copies of a select', () => {
    const [kind] = fields.filter((f) => f.input === 'select');
    const [first, ...rest] = kind.options;
    const relabeled = { ...kind, options: [{ ...first, label: 'x' }, ...rest] };
    expect(sameOptions(kind, relabeled)).toBe(true);
    expect(sameOptions(kind, { ...kind, options: [{ ...first, value: 'x' }, ...rest] })).toBe(
      false,
    );
    expect(sameOptions(kind, { ...kind, options: rest })).toBe(false);
    expect(sameOptions(kind, undefined)).toBe(false);
  });
});
