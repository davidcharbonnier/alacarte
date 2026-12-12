import { describe, expect, it } from 'vitest';
import fixtures from '../../../apps/api/tests/fixtures/validation.json';
import {
  goFloat,
  goValue,
  type ItemSchema,
  parseGoFloat,
  type SchemaField,
  type ValidationError,
  validateCreate,
  validateUpdate,
  valueText,
} from './engine';

// The fixture is the DB form of a schema (`validation`/`options` as stored, `*_raw` as raw column
// text); the engine reads what `GET /schemas` serves, so convert it the way `rules::json_out` and
// `rules::options_out` do; the fixture's plain labels become `{fr, en}` maps (the engine reads English).
type FixtureField = {
  key: string;
  label: string;
  field_type: string;
  required?: boolean;
  validation?: unknown;
  validation_raw?: string;
  options?: { value: string; label: string }[];
  options_raw?: string;
};
type FixtureOption = { value: string; label: string };
type FixtureSchema = { is_active?: boolean; fields: FixtureField[] };
type Case = {
  name: string;
  mode: 'create' | 'update';
  schema: string;
  input: Record<string, unknown>;
  errors: ValidationError[];
};

const text = (en: string) => ({ fr: `${en} (fr)`, en });

const parse = (raw: string): unknown => {
  try {
    return JSON.parse(raw);
  } catch {
    return undefined;
  }
};

function apiField(f: FixtureField, order: number): SchemaField {
  const options = f.options_raw === undefined ? f.options : parse(f.options_raw);
  const validation = f.validation_raw === undefined ? f.validation : parse(f.validation_raw);
  return {
    key: f.key,
    label: text(f.label),
    field_type: f.field_type,
    required: f.required ?? false,
    order,
    options: (Array.isArray(options) ? (options as FixtureOption[]) : []).map((o) => ({
      value: o.value,
      label: text(o.label),
    })),
    validation: validation ?? [],
    display: {},
  };
}

const defs = fixtures.schemas as Record<string, FixtureSchema>;
const schemas = new Map<string, ItemSchema>(
  Object.entries(defs).map(([name, def]) => [
    name,
    { name, is_active: def.is_active ?? true, fields: def.fields.map(apiField) },
  ]),
);
// `GET /schemas` cannot say "options column unreadable": the server's message and details for that
// field degrade, so only its code is compared.
const lossy = (schema: string) =>
  new Set(defs[schema]?.fields.filter((f) => f.options_raw !== undefined).map((f) => f.key));

const sorted = (errors: ValidationError[]) =>
  [...errors].sort((a, b) => `${a.field}/${a.code}`.localeCompare(`${b.field}/${b.code}`));

describe('validation engine matches the shared fixtures', () => {
  it('has cases', () => expect((fixtures.cases as Case[]).length).toBeGreaterThan(60));

  it.each(fixtures.cases as Case[])('$mode $schema: $name', (c) => {
    const validate = c.mode === 'update' ? validateUpdate : validateCreate;
    const strip = lossy(c.schema);
    const relax = (e: ValidationError): Partial<ValidationError> =>
      strip.has(e.field) ? { field: e.field, code: e.code } : e;
    const got = sorted(validate(c.schema, schemas.get(c.schema), c.input)).map(relax);
    expect(got).toEqual(sorted(c.errors).map(relax));
  });
});

// Expected strings come from Go (`fmt.Sprintf("%v", f)`), same table as `engine.rs`.
describe('Go text conversions', () => {
  it('goFloat matches fmt %v', () => {
    for (const [f, want] of [
      [0, '0'],
      [-0, '-0'],
      [5, '5'],
      [-5, '-5'],
      [0.5, '0.5'],
      [100000, '100000'],
      [123456, '123456'],
      [1234567, '1.234567e+06'],
      [1e6, '1e+06'],
      [1e20, '1e+20'],
      [123456789, '1.23456789e+08'],
      [0.0001, '0.0001'],
      [0.00001, '1e-05'],
      [1.5e-7, '1.5e-07'],
      [2.5, '2.5'],
      [1e100, '1e+100'],
      [1.2345678901234567e19, '1.2345678901234567e+19'],
      [Number.NaN, 'NaN'],
      [Number.POSITIVE_INFINITY, '+Inf'],
    ] as [number, string][]) {
      expect(goFloat(f), String(f)).toBe(want);
    }
  });

  // Same table as `value_text` in `engine.rs`: a number is its plain text, not `%v`.
  it('valueText is the plain text of a number', () => {
    for (const [v, want] of [
      [1234567, '1234567'],
      [1e6, '1000000'],
      [4.5, '4.5'],
      [-0, '0'],
      [0.0001, '0.0001'],
      ['x', 'x'],
      [true, 'true'],
      [null, '<nil>'],
    ] as [unknown, string][]) {
      expect(valueText(v), String(v)).toBe(want);
    }
  });

  it('parseGoFloat matches strconv.ParseFloat', () => {
    for (const [s, want] of [
      ['12', 12],
      [' 12', undefined],
      ['1_000', 1000],
      ['1__0', undefined],
      ['_1', undefined],
      ['1_', undefined],
      ['+5', 5],
      ['.5', 0.5],
      ['5.', 5],
      ['1e5', 100000],
      ['1e999', undefined],
      ['-Inf', Number.NEGATIVE_INFINITY],
      ['infinity', Number.POSITIVE_INFINITY],
      ['', undefined],
      ['1,5', undefined],
      ['0x10', undefined],
      ['-nan', undefined],
      ['+NaN', undefined],
    ] as [string, number | undefined][]) {
      expect(parseGoFloat(s), JSON.stringify(s)).toBe(want);
    }
    expect(parseGoFloat('NaN')).toBeNaN();
  });

  it('pattern falls back to a flagless RegExp for escapes the u flag rejects', () => {
    const f: SchemaField = {
      key: 'p',
      label: { fr: 'P', en: 'P' },
      field_type: 'text',
      required: false,
      order: 0,
      options: [],
      validation: { pattern: '^\\d{3}\\-\\d{2}$' },
      display: {},
    };
    const schema: ItemSchema = { name: 't', is_active: true, fields: [f] };
    expect(validateCreate('t', schema, { p: '123-45' })).toEqual([]);
    expect(validateCreate('t', schema, { p: 'x' })[0].code).toBe('pattern');
  });

  it('goValue matches fmt %v', () => {
    expect(goValue([1, 'a', true, null, { b: 2, a: [] }])).toBe('[1 a true <nil> map[a:[] b:2]]');
    expect(goValue({})).toBe('map[]');
    expect(goValue([])).toBe('[]');
  });
});
