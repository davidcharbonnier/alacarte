import type { components } from '@alacarte/api-client';

/**
 * Item validation engine: a port of `apps/api/src/schemas/engine.rs` (itself a port of Go's
 * `ValidationEngine`). Pure: no DOM, no Node APIs, so it runs in web, admin and React Native.
 * `apps/api/tests/fixtures/validation.json` pins the rules for Rust and this file
 * (`engine.test.ts`): change a rule only by changing the fixture and every engine.
 *
 * Known differences from the server:
 * - `pattern` is a JS `RegExp` (flag `u`), the server uses the Rust `regex` crate: `\d`/`\w` are ASCII
 *   here and Unicode there, lookaround and backreferences exist only here, `\pL` only there. An invalid pattern never
 *   matches, as on the server. The server stays authoritative.
 * - Inline flags such as `(?i)` are not JS syntax: that pattern never matches here.
 * - `GET /schemas` turns an unreadable `options` column into `[]`, so the server's
 *   "Invalid options configuration" message degrades to "must be one of: " (same code).
 * - Options are compared by slug (`value`); messages use the English texts (server messages stay
 *   English, clients render the active language from `code` + `details`).
 * - A number in a text, select or enum field is read as `String(n)`, the server's plain text only from 1e-4 to 9e15 in magnitude (from 9e15 the server adds `.0`).
 * - Rules beyond 2^53 or an object key order that differs between UTF-16 and UTF-8 are not mirrored.
 */

export type SchemaField = components['schemas']['FieldOut'];
export type LocalizedText = components['schemas']['LocalizedText'];

/** A localized text in `lng`, else its English text (the pivot language). */
export const localized = (text: LocalizedText, lng: string): string =>
  (Object.hasOwn(text, lng) ? (text as Record<string, string>)[lng] : '') || text.en;

export type ItemSchema = Pick<components['schemas']['SchemaSummary'], 'name' | 'is_active'> & {
  fields: SchemaField[];
};
export type Mode = 'create' | 'update';

export type ValidationError = {
  field: string;
  label?: string;
  code:
    | 'unknown_schema'
    | 'unknown_field'
    | 'required'
    | 'min_length'
    | 'max_length'
    | 'pattern'
    | 'type_mismatch'
    | 'min_value'
    | 'max_value'
    | 'invalid_option';
  message: string;
  details?: Record<string, unknown>;
};

type Rules = Record<string, unknown>;
type Input = Record<string, unknown>;

/** A value of `obj` only when it is the object's own: a field key may be `constructor` or `__proto__`. */
export const own = (obj: Record<string, unknown>, key: string): unknown =>
  Object.hasOwn(obj, key) ? obj[key] : undefined;

const isObject = (v: unknown): v is Record<string, unknown> =>
  typeof v === 'object' && v !== null && !Array.isArray(v);

const err = (
  f: SchemaField,
  code: ValidationError['code'],
  message: string,
  details: Record<string, unknown> = {},
): ValidationError => ({
  field: f.key,
  ...(f.label.en && { label: f.label.en }),
  code,
  message,
  ...(Object.keys(details).length > 0 && { details }),
});

const required = (f: SchemaField) => err(f, 'required', `${f.label.en} is required`);

const isText = (f: SchemaField) => f.field_type === 'text' || f.field_type === 'textarea';

/** Go `strings.TrimSpace` / Rust `str::trim` whitespace set (not JS `trim`: it lacks U+0085, adds U+FEFF). */
const BLANK = /^[\t-\r \u0085\u00a0\u1680\u2000-\u200a\u2028\u2029\u202f\u205f\u3000]*$/;

/** Rules as the server reads them: an object, none (`[]` is the API's "none"), or unreadable. */
function rulesOf(f: SchemaField): Rules | undefined {
  const v = f.validation;
  if (v == null || (Array.isArray(v) && v.length === 0)) return {};
  return isObject(v) ? v : undefined;
}

const ruleNum = (rules: Rules, key: string) =>
  typeof rules[key] === 'number' ? (rules[key] as number) : undefined;

/** Validates one field. Create: a missing/null value is only an error when required. Update: any blank value is. */
export function validateField(f: SchemaField, value: unknown, mode: Mode): ValidationError[] {
  const missing = value == null;
  if (mode === 'create') {
    if (missing) return f.required ? [required(f)] : [];
    if (f.required && isText(f) && BLANK.test(valueText(value))) return [required(f)];
  } else if (missing || (f.field_type !== 'checkbox' && BLANK.test(valueText(value)))) {
    return f.required ? [required(f)] : [];
  }
  return check(f, value);
}

/** Values for a new item. `schema` is what the registry found for `name` (`undefined` = unknown). */
export function validateCreate(
  name: string,
  schema: ItemSchema | undefined,
  input: Input,
): ValidationError[] {
  if (!schema?.is_active) return [unknownSchema(name)];
  const known = new Set(schema.fields.map((f) => f.key));
  return [
    ...schema.fields.flatMap((f) => validateField(f, own(input, f.key), 'create')),
    ...Object.keys(input)
      .filter((k) => !known.has(k) && input[k] !== undefined)
      .sort()
      .map((k) => unknownField(k, name)),
  ];
}

/** Values for a partial update: only the provided keys are checked. */
export function validateUpdate(
  name: string,
  schema: ItemSchema | undefined,
  input: Input,
): ValidationError[] {
  if (!schema?.is_active) return [unknownSchema(name)];
  return Object.keys(input)
    .filter((k) => input[k] !== undefined)
    .sort()
    .flatMap((k) => {
      const f = schema.fields.find((f) => f.key === k);
      return f ? validateField(f, input[k], 'update') : [unknownField(k, name)];
    });
}

function unknownSchema(name: string): ValidationError {
  return { field: '', code: 'unknown_schema', message: `Schema '${name}' not found` };
}

function unknownField(key: string, schema: string): ValidationError {
  return {
    field: key,
    code: 'unknown_field',
    message: `Field '${key}' is not defined in schema '${schema}'`,
  };
}

/** Type and constraint checks of one non-blank value. */
function check(f: SchemaField, value: unknown): ValidationError[] {
  const rules = rulesOf(f);
  if (!rules) return [];
  const text = goValue(value);
  switch (f.field_type) {
    case 'text':
    case 'textarea':
      return checkString(f, valueText(value), rules);
    case 'number':
      return checkNumber(f, value, text, rules);
    case 'select':
    case 'enum':
      return checkOptions(f, valueText(value));
    case 'checkbox':
      return checkCheckbox(f, value);
    default:
      return [];
  }
}

function checkString(f: SchemaField, text: string, rules: Rules): ValidationError[] {
  const errors: ValidationError[] = [];
  const len = utf8Length(text);
  const min = ruleNum(rules, 'minLength');
  if (min !== undefined && Math.trunc(min) > len) {
    const n = Math.trunc(min);
    errors.push(
      err(f, 'min_length', `${f.label.en} must be at least ${n} characters`, {
        min: n,
        actual: len,
      }),
    );
  }
  const max = ruleNum(rules, 'maxLength');
  if (max !== undefined && Math.trunc(max) < len) {
    const n = Math.trunc(max);
    errors.push(
      err(f, 'max_length', `${f.label.en} must be at most ${n} characters`, {
        max: n,
        actual: len,
      }),
    );
  }
  const pattern = rules.pattern;
  if (typeof pattern === 'string' && !matches(pattern, text)) {
    errors.push(err(f, 'pattern', `${f.label.en} must match pattern ${pattern}`, { pattern }));
  }
  return errors;
}

function checkNumber(
  f: SchemaField,
  value: unknown,
  text: string,
  rules: Rules,
): ValidationError[] {
  const n = parseGoFloat(text);
  if (n === undefined) {
    return [
      err(f, 'type_mismatch', `${f.label.en} must be a number`, {
        expected: 'number',
        actual: goType(value),
      }),
    ];
  }
  const errors: ValidationError[] = [];
  const min = ruleNum(rules, 'min');
  if (min !== undefined && n < min) {
    errors.push(
      err(f, 'min_value', `${f.label.en} must be at least ${goFloat(min)}`, {
        min: finite(min),
        actual: finite(n),
      }),
    );
  }
  const max = ruleNum(rules, 'max');
  if (max !== undefined && n > max) {
    errors.push(
      err(f, 'max_value', `${f.label.en} must be at most ${goFloat(max)}`, {
        max: finite(max),
        actual: finite(n),
      }),
    );
  }
  return errors;
}

function checkOptions(f: SchemaField, text: string): ValidationError[] {
  const allowed = f.options.map((o) => o.value);
  if (allowed.includes(text)) return [];
  const labels = f.options.map((o) => o.label.en);
  return [
    err(f, 'invalid_option', `${f.label.en} must be one of: ${labels.join(', ')}`, {
      allowed,
      actual: text,
    }),
  ];
}

function checkCheckbox(f: SchemaField, value: unknown): ValidationError[] {
  if (typeof value === 'boolean') return [];
  if (typeof value === 'string' && ['true', 'false', '1', '0'].includes(value)) return [];
  return [
    err(f, 'type_mismatch', `${f.label.en} must be a boolean`, {
      expected: 'boolean',
      actual: goType(value),
    }),
  ];
}

/**
 * Unreadable pattern = no match, like the server. Flag `u` (code point matching, like Rust) rejects
 * escapes such as `\-` or `\@` that the server accepts, so retry without it.
 */
function matches(pattern: string, text: string): boolean {
  for (const flags of ['u', '']) {
    try {
      return new RegExp(pattern, flags).test(text);
    } catch {}
  }
  return false;
}

/** Serializes like the server's JSON (NaN and infinities are `null`). */
const finite = (n: number) => (Number.isFinite(n) ? n : null);

/** Byte length in UTF-8 (the server counts bytes). No `TextEncoder`: not available everywhere. */
function utf8Length(s: string): number {
  let n = 0;
  for (const ch of s) {
    const c = ch.codePointAt(0) as number;
    n += c < 0x80 ? 1 : c < 0x800 ? 2 : c < 0x10000 ? 3 : 4;
  }
  return n;
}

// --- Go's `fmt` and `strconv`, the engine's observable text conversions ---

/** `fmt.Sprintf("%v", x)` of a JSON-decoded value. */
export function goValue(v: unknown): string {
  if (v == null) return '<nil>';
  if (typeof v === 'number') return goFloat(v);
  if (Array.isArray(v)) return `[${v.map(goValue).join(' ')}]`;
  if (isObject(v)) {
    const items = Object.keys(v)
      .sort()
      .map((k) => `${k}:${goValue(v[k])}`);
    return `map[${items.join(' ')}]`;
  }
  return String(v);
}

/**
 * The text of a value: Go `%v`, except a number, which is its plain form (`1000000`, not `1e+06`).
 * What a text, select or enum field stores, so its rules read it. Same as the Rust `value_text` for 1e-4 to 9e15
 * in magnitude; beyond, JS and Rust spell the number differently (`9000000000000000` and
 * `9000000000000000.0`, `1e+21` and `1e21`).
 */
export function valueText(v: unknown): string {
  return typeof v === 'number' ? String(v) : goValue(v);
}

/** `fmt.Sprintf("%T", x)` of a JSON-decoded value. */
function goType(v: unknown): string {
  if (v == null) return '<nil>';
  if (typeof v === 'boolean') return 'bool';
  if (typeof v === 'number') return 'float64';
  if (typeof v === 'string') return 'string';
  return Array.isArray(v) ? '[]interface {}' : 'map[string]interface {}';
}

/** `%v` of a `float64`: shortest round-trip digits, exponent form below 1e-4 and from 1e6 up. */
export function goFloat(f: number): string {
  if (Number.isNaN(f)) return 'NaN';
  if (!Number.isFinite(f)) return f > 0 ? '+Inf' : '-Inf';
  const sign = f < 0 || Object.is(f, -0) ? '-' : '';
  if (f === 0) return `${sign}0`;
  const [mantissa, e] = Math.abs(f).toExponential().split('e');
  const exp = Number(e);
  const digits = mantissa.replace('.', '');
  if (exp < -4 || exp >= 6) {
    const point = digits.length > 1 ? '.' : '';
    const expSign = exp < 0 ? '-' : '+';
    const expDigits = String(Math.abs(exp)).padStart(2, '0');
    return `${sign}${digits[0]}${point}${digits.slice(1)}e${expSign}${expDigits}`;
  }
  if (exp < 0) return `${sign}0.${'0'.repeat(-exp - 1)}${digits}`;
  const intLen = exp + 1;
  return digits.length > intLen
    ? `${sign}${digits.slice(0, intLen)}.${digits.slice(intLen)}`
    : `${sign}${digits}${'0'.repeat(intLen - digits.length)}`;
}

const DECIMAL = /^[+-]?(\d+\.?\d*|\.\d+)(e[+-]?\d+)?$/i;
const NON_FINITE = /^([+-]?)(inf(?:inity)?|nan)$/i;

/** `strconv.ParseFloat(s, 64)`: decimal, `inf`/`infinity`/`nan`, `_` between digits; overflow is an error. Hex floats are not supported. */
export function parseGoFloat(s: string): number | undefined {
  if (/(^|\D)_|_(\D|$)/.test(s)) return undefined;
  const clean = s.replace(/_/g, '');
  const word = NON_FINITE.exec(clean);
  if (word) {
    if (word[2].toLowerCase() === 'nan') return word[1] ? undefined : Number.NaN;
    return word[1] === '-' ? -Infinity : Infinity;
  }
  if (!DECIMAL.test(clean)) return undefined;
  const n = Number(clean);
  return Number.isFinite(n) ? n : undefined;
}
