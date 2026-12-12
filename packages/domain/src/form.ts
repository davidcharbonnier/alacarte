import { localized, own, parseGoFloat, type SchemaField } from './engine';

export type InputType = 'text' | 'textarea' | 'number' | 'select' | 'checkbox';

/** Plain description of a form input: any UI (React DOM, React Native) renders it its own way. */
export type FormField = {
  key: string;
  label: string;
  input: InputType;
  required: boolean;
  group?: string;
  /** `select` only. */
  options: { value: string; label: string }[];
  /** Hints from the field's rules; the engine stays the judge. */
  constraints: {
    minLength?: number;
    maxLength?: number;
    pattern?: string;
    min?: number;
    max?: number;
  };
};

const INPUTS: Record<string, InputType> = {
  text: 'text',
  textarea: 'textarea',
  number: 'number',
  select: 'select',
  enum: 'select',
  checkbox: 'checkbox',
};

/** Fields in `order`, texts in `lng`; an unknown `field_type` falls back to a text input. */
export function formFields(schema: { fields: SchemaField[] }, lng: string): FormField[] {
  return [...schema.fields]
    .sort((a, b) => a.order - b.order)
    .map((f) => {
      const rules = (
        f.validation && typeof f.validation === 'object' ? f.validation : {}
      ) as Record<string, unknown>;
      const num = (k: string) => (typeof rules[k] === 'number' ? (rules[k] as number) : undefined);
      const constraints: FormField['constraints'] = {
        minLength: num('minLength'),
        maxLength: num('maxLength'),
        pattern: typeof rules.pattern === 'string' ? rules.pattern : undefined,
        min: num('min'),
        max: num('max'),
      };
      return {
        key: f.key,
        label: localized(f.label, lng),
        input: (own(INPUTS, f.field_type) as InputType | undefined) ?? 'text',
        required: f.required,
        ...(f.group && { group: f.group }),
        options: f.options.map((o) => ({ value: o.value, label: localized(o.label, lng) })),
        constraints,
      };
    });
}

/** Form state: the item's values, `''` for a blank input, `false` for a checkbox. */
export function initialValues(
  fields: FormField[],
  item: Record<string, unknown> = {},
): Record<string, unknown> {
  return Object.fromEntries(
    fields.map((f) => [f.key, own(item, f.key) ?? (f.input === 'checkbox' ? false : '')]),
  );
}

/**
 * Form state to the `fields` payload: a blank input is `null` (what the engine reads as absent), a
 * number input is a number when it parses (else the raw text, so the engine reports it).
 */
export function toPayload(
  fields: FormField[],
  values: Record<string, unknown>,
): Record<string, unknown> {
  return Object.fromEntries(
    fields.map((f) => {
      const v = own(values, f.key);
      if (f.input === 'checkbox') return [f.key, v === true || v === 'true' || v === '1'];
      if (v == null || (typeof v === 'string' && v.trim() === '')) return [f.key, null];
      return [f.key, f.input === 'number' && typeof v === 'string' ? toNumber(v) : v];
    }),
  );
}

/** The number when the text parses to a finite one; else the text, so the engine reports it (`Infinity` would serialize as `null`). */
function toNumber(text: string): number | string {
  const n = parseGoFloat(text);
  return n !== undefined && Number.isFinite(n) ? n : text;
}
