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

/** The item's value of a select (`''` when it has none), and whether the schema offers it. */
function storedOption(f: FormField, item: Record<string, unknown>) {
  const value = own(item, f.key) ?? '';
  return { value, offered: f.options.some((o) => o.value === value) };
}

/**
 * The form values a save sends. On edit, a select the user did not change (no key in `edits`) is left
 * out, and the API keeps it, when the schema does not offer its stored value (the cached item and
 * schema can disagree on a renamed option slug) or when it is optional with no stored value (the
 * server may have one by now). An offered value is sent.
 */
export function sentValues(
  fields: FormField[],
  values: Record<string, unknown>,
  item: Record<string, unknown> | undefined,
  edits: Record<string, unknown>,
): Record<string, unknown> {
  const kept = fields.filter((f) => {
    if (!item || f.input !== 'select' || own(edits, f.key) !== undefined) return false;
    const { value, offered } = storedOption(f, item);
    return !offered && (value !== '' || !f.required);
  });
  return Object.fromEntries(
    Object.entries(values).filter(([key]) => !kept.some((f) => f.key === key)),
  );
}

/** A select of the item has a value the schema does not offer: one of the two cached copies is old. */
export function hasStaleSelect(fields: FormField[], item: Record<string, unknown> | undefined) {
  return fields.some((f) => {
    if (!item || f.input !== 'select') return false;
    const { value, offered } = storedOption(f, item);
    return value !== '' && !offered;
  });
}

/** Whether two copies of a select field offer the same option slugs, in the same order. */
export function sameOptions(a: FormField, b: FormField | undefined) {
  return (
    JSON.stringify(a.options.map((o) => o.value)) === JSON.stringify(b?.options.map((o) => o.value))
  );
}

/**
 * Form state to the `fields` payload: a blank input is `null` (what the engine reads as absent), a
 * number input is a number when it parses (else the raw text, so the engine reports it). A field
 * without a value is left out.
 */
export function toPayload(
  fields: FormField[],
  values: Record<string, unknown>,
): Record<string, unknown> {
  return Object.fromEntries(
    fields
      .filter((f) => own(values, f.key) !== undefined)
      .map((f) => {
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
