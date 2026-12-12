import { type ItemSchema, localized, own, type SchemaField } from './engine';

/** Text, or a `boolean` for a checkbox (D-25): the app renders localized Yes/No with an icon. */
export type DisplayValue = string | boolean;

export type DisplayRow = { key: string; label: string; value: DisplayValue };

export type ItemDisplay = {
  /** Value of the field flagged `display.badge`. */
  badge?: DisplayValue;
  /** Value of `display.secondary`, else of `display.primary` unless that is `name`; `''` when none. */
  subtitle: DisplayValue;
  /** Detail rows in schema order: skips blank values, `name`, `description` and the badge field. */
  rows: DisplayRow[];
};

const flagged = (f: SchemaField, hint: 'badge' | 'primary' | 'secondary') =>
  (f.display as Record<string, unknown> | null)?.[hint] === true;

/** A stored value as text; `''` when blank. Checkboxes stay booleans, selects show their option label. */
export function displayValue(field: SchemaField, value: unknown, lng: string): DisplayValue {
  if (value == null) return '';
  if (field.field_type === 'checkbox' && typeof value === 'boolean') return value;
  if (typeof value === 'string') {
    const option = field.options.find((o) => o.value === value);
    return option ? localized(option.label, lng) : value;
  }
  return typeof value === 'object' ? JSON.stringify(value) : String(value);
}

/** Card and detail text of an item (`fields` = its dynamic values), as the Flutter client shows it. */
export function itemDisplay(
  schema: Pick<ItemSchema, 'fields'>,
  fields: Record<string, unknown>,
  lng: string,
): ItemDisplay {
  const sorted = [...schema.fields].sort((a, b) => a.order - b.order);
  const text = (f?: SchemaField): DisplayValue =>
    f ? displayValue(f, own(fields, f.key), lng) : '';
  const badge = sorted.find((f) => flagged(f, 'badge'));
  const primary = sorted.find((f) => flagged(f, 'primary'));
  const secondary = sorted.find((f) => flagged(f, 'secondary'));
  return {
    ...(text(badge) !== '' && { badge: text(badge) }),
    subtitle:
      text(secondary) !== '' ? text(secondary) : primary?.key === 'name' ? '' : text(primary),
    rows: sorted
      .filter((f) => f !== badge && f.key !== 'name' && f.key !== 'description' && text(f) !== '')
      .map((f) => ({ key: f.key, label: localized(f.label, lng), value: text(f) })),
  };
}
