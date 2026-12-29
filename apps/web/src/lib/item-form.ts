import type { components } from '@alacarte/api-client';
import {
  type FormField,
  formFields,
  type ItemSchema,
  initialValues,
  type Mode,
  toPayload,
  type ValidationError,
  validateField,
} from '@alacarte/domain';
import type { QueryClient } from '@tanstack/react-query';
import type { TFunction } from 'i18next';
import { client } from './api';
import { applyImage, type ImageChange } from './item-image';
import { ITEM_KEY, ITEMS_KEY, MY_ITEMS_KEY, SEARCH_KEY, STATS_KEY } from './items';

type Item = components['schemas']['ItemOut'];
type Values = Record<string, unknown>;

/** Form state of an item (edit) or a blank one (create). A select value outside its options shows empty (FORM-03). */
export function startValues(schema: ItemSchema, item?: Item): Values {
  const fields = formFields(schema, 'en'); // only keys and option slugs are read
  const values = initialValues(fields, item);
  for (const f of fields) {
    const v = values[f.key];
    if (f.input === 'select' && !f.options.some((o) => o.value === v)) values[f.key] = '';
  }
  return values;
}

/** Localized message of a validation error, from the client engine or the API (FORM-05). */
export function errorMessage(e: ValidationError, t: TFunction, fields: FormField[]): string {
  const d = e.details ?? {};
  const field = fields.find((f) => f.key === e.field);
  switch (e.code) {
    case 'required':
      return field ? t('validationRequired', { label: field.label }) : e.message;
    case 'min_length':
      return t('validationMinLength', { count: Number(d.min) });
    case 'max_length':
      return t('validationMaxLength', { count: Number(d.max) });
    case 'min_value':
      return t('validationMinValue', { value: String(d.min) });
    case 'max_value':
      return t('validationMaxValue', { value: String(d.max) });
    case 'pattern':
      return t('validationPattern');
    case 'type_mismatch':
      if (d.expected === 'number') return t('validationNumber');
      return d.expected === 'boolean' ? t('validationBoolean') : e.message;
    case 'unknown_field':
      return t('validationUnknownField', { field: e.field });
    case 'invalid_option':
      return t('validationOptions', { options: field?.options.map((o) => o.label).join(', ') });
    default:
      return e.message;
  }
}

/** First error message per field key, with the engine the API runs (D-26: submit is blocked on any of them). */
export function fieldErrors(
  schema: ItemSchema,
  mode: Mode,
  values: Values,
  t: TFunction,
  lng: string,
): Record<string, string> {
  const fields = formFields(schema, lng);
  const payload = toPayload(fields, values);
  const errors: Record<string, string> = {};
  for (const f of schema.fields) {
    if (!Object.hasOwn(payload, f.key)) continue; // not sent, so the stored value stays
    const [e] = validateField(f, payload[f.key], mode);
    if (e) errors[f.key] = errorMessage(e, t, fields);
  }
  return errors;
}

/** A failed save: the API message, and its per-field errors for a `validation_failed` 400. */
export class SaveError extends Error {
  constructor(
    message: string,
    readonly errors: ValidationError[] = [],
    readonly status = 0,
  ) {
    super(message);
  }
}

/**
 * Where a failed save shows: API errors on a field the form has go under it (the first one of a field
 * wins, as in `fieldErrors`), the rest and a failure without errors go to `banner` (`fallback` when the API sent no text).
 */
export function saveFailure(
  e: unknown,
  fields: FormField[],
  t: TFunction,
  fallback: string,
): { fields: Record<string, string>; banner: string | null } {
  const errors = e instanceof SaveError ? e.errors : [];
  const shown: Record<string, string> = {};
  const loose: string[] = [];
  for (const x of errors) {
    if (!fields.some((f) => f.key === x.field)) loose.push(errorMessage(x, t, fields));
    else shown[x.field] ??= errorMessage(x, t, fields);
  }
  const banner =
    loose.length > 0
      ? loose.join('\n')
      : Object.keys(shown).length > 0
        ? null
        : e instanceof SaveError && e.message
          ? e.message
          : fallback;
  return { fields: shown, banner };
}

/** Create (`id` undefined, POST) or update (PUT) an item from the form values. */
export async function saveItem(schema: ItemSchema, values: Values, id?: number): Promise<Item> {
  const body = toPayload(formFields(schema, 'en'), values);
  const path = { type: schema.name };
  const { data, error, response } = id
    ? await client.PUT('/api/items/{type}/{id}', { params: { path: { ...path, id } }, body })
    : await client.POST('/api/items/{type}', { params: { path }, body });
  if (!data) {
    const e = error as { error?: string; errors?: ValidationError[] } | undefined;
    // A non-JSON error body (proxy page) has no text; a 5xx text is raw server text, so the banner shows `serverError` (CACHE-06).
    throw new SaveError(response.status >= 500 ? '' : (e?.error ?? ''), e?.errors, response.status);
  }
  return data;
}

/** D-22: saves the item first, then uploads or removes its image. `imageFailed` names the step that failed (the item is saved). */
export async function saveItemWithImage(
  schema: ItemSchema,
  values: Values,
  id: number | undefined,
  image: ImageChange,
) {
  const item = await saveItem(schema, values, id);
  return { item, imageFailed: await applyImage(schema.name, item.id, image) };
}

/** For cached copies that may hold old option slugs: reloads the schemas and the item. */
export function refetchSchemaAndItem(queryClient: QueryClient) {
  queryClient.invalidateQueries({ queryKey: ['get', '/api/schemas'] });
  queryClient.invalidateQueries({ queryKey: ITEM_KEY });
}

/** D-27: after a create or update the lists, the item detail and the hub counts reload. */
export function invalidateItems(queryClient: QueryClient) {
  return Promise.all(
    [ITEMS_KEY, ITEM_KEY, STATS_KEY, MY_ITEMS_KEY, SEARCH_KEY].map((queryKey) =>
      queryClient.invalidateQueries({ queryKey }),
    ),
  );
}

/** What the create/edit page shows (D-05, D-09): an edit needs the item and the viewer, and only the owner may open it. */
export function formState(o: {
  /** The schema list answered (an empty answer is `schemas: null`). */
  schemasLoaded: boolean;
  schema?: { is_active: boolean };
  schemasFailed: boolean;
  editing: boolean;
  item?: { user_id: number };
  itemMissing: boolean;
  itemFailed: boolean;
  me?: { ID: number };
  meFailed: boolean;
}): 'notFound' | 'failed' | 'loading' | 'ready' {
  const { editing, item, me } = o;
  if (
    (o.schemasLoaded && !o.schema?.is_active) ||
    (editing && (o.itemMissing || (item && me && item.user_id !== me.ID)))
  )
    return 'notFound';
  if (
    (o.schemasFailed && !o.schemasLoaded) ||
    (editing && ((o.itemFailed && !item) || (o.meFailed && !me)))
  )
    return 'failed';
  return !o.schema || (editing && (!item || !me)) ? 'loading' : 'ready';
}
