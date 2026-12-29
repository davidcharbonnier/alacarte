import type { components } from '@alacarte/api-client';
import {
  type FormField,
  failureKey,
  formFields,
  hasStaleSelect,
  localized,
  sameOptions,
  sentValues,
} from '@alacarte/domain';
import { Button } from '@alacarte/ui/components/button';
import { Checkbox } from '@alacarte/ui/components/checkbox';
import { Input } from '@alacarte/ui/components/input';
import { Label } from '@alacarte/ui/components/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from '@alacarte/ui/components/select';
import { Textarea } from '@alacarte/ui/components/textarea';
import { TypeIcon } from '@alacarte/ui/components/type-icon';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { Loader2 } from 'lucide-react';
import { type FormEvent, type ReactNode, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ItemImageField } from '../components/item-image-field';
import { Screen } from '../components/screen';
import { LoadError, Spinner } from '../components/status';
import { $api } from '../lib/api';
import {
  fieldErrors,
  formState,
  invalidateItems,
  refetchSchemaAndItem,
  SaveError,
  saveFailure,
  saveItemWithImage,
  startValues,
} from '../lib/item-form';
import type { ImageChange } from '../lib/item-image';
import { type ItemError, useItem } from '../lib/items';
import { useBack } from '../lib/navigation';
import { useSchemas } from '../lib/schemas';
import { notify } from '../lib/toast';

type Schema = components['schemas']['SchemaSummary'];
type Item = components['schemas']['ItemOut'];

// Radix Select rejects an empty item value, so "not specified" travels as this marker.
const NONE = '__none__';

function FieldInput({
  f,
  value,
  error,
  onChange,
}: {
  f: FormField;
  value: unknown;
  error?: string;
  onChange: (value: unknown) => void;
}) {
  const { t } = useTranslation();
  const id = `field-${f.key}`;
  const text = String(value ?? '');
  const aria = {
    id,
    'aria-required': f.required || undefined,
    'aria-invalid': !!error,
    'aria-describedby': error ? `${id}-error` : undefined,
  };
  let control: ReactNode;
  switch (f.input) {
    case 'select':
      control = (
        <Select
          value={text}
          onValueChange={(v) => onChange(v === NONE ? '' : v)}
          required={f.required}
        >
          <SelectTrigger {...aria}>
            <SelectValue placeholder={f.required ? undefined : t('notSpecified')} />
          </SelectTrigger>
          <SelectContent>
            {!f.required && <SelectItem value={NONE}>{t('notSpecified')}</SelectItem>}
            {f.options
              .filter((o) => o.value !== '') // Radix rejects an empty item value
              .map((o) => (
                <SelectItem key={o.value} value={o.value}>
                  {o.label}
                </SelectItem>
              ))}
          </SelectContent>
        </Select>
      );
      break;
    case 'textarea':
      control = (
        <Textarea {...aria} rows={4} value={text} onChange={(e) => onChange(e.target.value)} />
      );
      break;
    case 'number':
      control = (
        <Input
          {...aria}
          inputMode="decimal"
          value={text}
          onChange={(e) => onChange(e.target.value.replace(',', '.'))} // decimal comma of a French keyboard
        />
      );
      break;
    case 'checkbox':
      return (
        <div className="flex flex-col gap-1.5">
          <div className="flex items-center gap-2">
            <Checkbox
              {...aria}
              checked={value === true}
              onCheckedChange={(c) => onChange(c === true)}
            />
            <Label htmlFor={id}>{f.label}</Label>
          </div>
          {error && (
            <p id={`${id}-error`} role="alert" className="text-sm text-destructive">
              {error}
            </p>
          )}
        </div>
      );
    default:
      control = <Input {...aria} value={text} onChange={(e) => onChange(e.target.value)} />;
  }
  return (
    <div className="flex flex-col gap-1.5">
      <Label htmlFor={id}>
        {f.label}
        {f.required && <span aria-hidden> *</span>}
      </Label>
      {control}
      {error && (
        <p id={`${id}-error`} role="alert" className="text-sm text-destructive">
          {error}
        </p>
      )}
    </div>
  );
}

/**
 * Create (no `item`) or edit form of an item, built from the schema (FORM-01..14). Input survives a failed
 * save (D-21) and submit is blocked while an error shows (D-26),
 * except one of a select the API refused (`invalid_option`).
 */
export function ItemForm({
  schema,
  item,
  onDone,
}: {
  schema: Schema;
  item?: Item;
  /** After a save, and for Cancel. */
  onDone: () => void;
}) {
  const { t, i18n } = useTranslation();
  const queryClient = useQueryClient();
  const mode = item ? 'update' : 'create';
  const fields = formFields(schema, i18n.language);
  const label = localized(schema.display_name, i18n.language);
  // Only what the user changed is state: the rest follows the latest item and schema.
  const [edits, setEdits] = useState<Record<string, unknown>>({});
  const values: Record<string, unknown> = { ...startValues(schema, item), ...edits };
  const sent = sentValues(fields, values, item, edits);
  // Refetch both when the item and the schema disagree on an option slug.
  const stale = hasStaleSelect(fields, item);
  useEffect(() => {
    if (stale) refetchSchemaAndItem(queryClient);
  }, [stale, queryClient]);
  const [submitted, setSubmitted] = useState(false);
  // API errors by field, dropped when the field is edited; `banner` is one without a field.
  const [apiErrors, setApiErrors] = useState<Record<string, string>>({});
  const [banner, setBanner] = useState<string | null>(null);
  // Selects the API refused as `invalid_option`, as that save knew them.
  const [refused, setRefused] = useState<FormField[]>([]);
  // The last save was refused that way; an edit ends this only once the new options are in.
  const [unsaved, setUnsaved] = useState(false);

  // Image picked or removed, applied after the item is saved (D-22).
  const [image, setImage] = useState<ImageChange>();
  const [imageBusy, setImageBusy] = useState(false); // a file still being prepared would be lost on save

  const save = useMutation({
    // The variable is the form as sent: a refetch can change `fields` before the answer.
    mutationFn: (_sent: FormField[]) => saveItemWithImage(schema, sent, item?.id, image),
    onSuccess: async ({ imageFailed }) => {
      // IMG-07: after the upload or removal, so the refetched item carries the new image URL.
      await invalidateItems(queryClient);
      if (imageFailed)
        notify.warning(t(imageFailed === 'upload' ? 'imageUploadFailed' : 'imageRemoveFailed'));
      else notify.success(t(item ? 'itemUpdated' : 'itemCreated', { itemType: label }));
    },
    onError: (e, sentFields) => {
      const failure = saveFailure(
        e,
        fields,
        t,
        t(failureKey(e, item ? 'couldNotUpdateItem' : 'couldNotCreateItem'), { itemType: label }),
      );
      setApiErrors(failure.fields);
      setBanner(failure.banner);
      // Both cached copies can predate a slug rename, so nothing else would refetch them.
      const errors = e instanceof SaveError ? e.errors : [];
      const invalidOptions = errors.filter((x) => x.code === 'invalid_option');
      setRefused(sentFields.filter((f) => invalidOptions.some((x) => x.field === f.key)));
      setUnsaved(invalidOptions.length > 0);
      if (invalidOptions.length > 0) refetchSchemaAndItem(queryClient);
    },
  });

  const invalid = fieldErrors(schema, mode, sent, t, i18n.language);
  // A refused option's API error lists the old options: it ends once the schema has others.
  const outdated = (key: string) => {
    const current = fields.find((f) => f.key === key);
    return refused.some((r) => r.key === key && !sameOptions(r, current));
  };
  const shown = (key: string) =>
    (outdated(key) ? undefined : apiErrors[key]) ??
    (submitted || Object.hasOwn(edits, key) ? invalid[key] : undefined);
  // A refused option's error still standing does not block: saving again is what retries the refetch.
  const retryable = (key: string) => !invalid[key] && refused.some((r) => r.key === key);
  const blocked = fields.some((f) => shown(f.key) && !retryable(f.key));
  // Once the new options drop the error, nothing else would say the save failed.
  const recovered = refused.some((r) => outdated(r.key));
  const saveAgain = unsaved && recovered && !save.isPending && !fields.some((f) => shown(f.key));

  const change = (key: string, value: unknown) => {
    setEdits((v) => ({ ...v, [key]: value }));
    setApiErrors(({ [key]: _, ...rest }) => rest);
    setBanner(null);
    if (recovered) setUnsaved(false);
  };
  const submit = (e: FormEvent) => {
    e.preventDefault();
    setSubmitted(true);
    if (!blocked && !save.isPending && !imageBusy && Object.keys(invalid).length === 0)
      save.mutate(fields, { onSuccess: onDone }); // a save that ends after the user left must not navigate again
  };

  return (
    <form
      noValidate
      onSubmit={submit}
      className="flex flex-col gap-4 rounded-xl border bg-card p-4 sm:p-6"
    >
      <div className="flex items-center gap-3">
        <TypeIcon icon={schema.icon} color={schema.color} size={24} tile />
        <div className="min-w-0">
          <h2 className="truncate font-serif text-2xl">
            {t(item ? 'editItemType' : 'createItem', { itemType: label })}
          </h2>
          <p className="text-muted-foreground">
            {t(item ? 'updateInfoBelow' : 'fillDetailsToAdd')}
          </p>
        </div>
      </div>
      {fields.map((f) => (
        <FieldInput
          key={f.key}
          f={f}
          value={values[f.key]}
          error={shown(f.key)}
          onChange={(v) => change(f.key, v)}
        />
      ))}
      <ItemImageField
        schema={schema}
        current={item?.image_url}
        change={image}
        disabled={save.isPending}
        onChange={(next) => {
          setImage(next);
          if (recovered) setUnsaved(false);
        }}
        onBusy={setImageBusy}
      />
      {banner && (
        <p role="alert" className="whitespace-pre-line text-sm text-destructive">
          {banner}
        </p>
      )}
      {saveAgain && (
        <p role="alert" className="text-sm text-destructive">
          {t('optionsUpdatedSaveAgain')}
        </p>
      )}
      <div className="flex justify-end gap-2">
        <Button type="button" variant="outline" disabled={save.isPending} onClick={onDone}>
          {t('cancel')}
        </Button>
        <Button type="submit" disabled={blocked || save.isPending || imageBusy}>
          {save.isPending && <Loader2 className="animate-spin" aria-hidden />}
          {save.isPending ? t('saving') : t(item ? 'saveChanges' : 'create')}
        </Button>
      </div>
    </form>
  );
}

/**
 * Create (no `itemId`) or edit screen: loads schemas (and the item and the user on edit), then the form.
 * A missing or inactive schema, a missing item or one the viewer does not own (D-09) is not-found.
 */
export function ItemFormPage({ itemType, itemId }: { itemType: string; itemId?: string }) {
  const { t, i18n } = useTranslation();
  const editing = itemId !== undefined;
  const id = Number(itemId ?? 0);
  // NAV-06: create comes from the list, edit from the detail.
  const parent = editing
    ? ({ to: '/items/$itemType/$itemId', params: { itemType, itemId } } as const)
    : ({ to: '/items/$itemType', params: { itemType } } as const);
  const goBack = useBack(parent);
  const schemas = useSchemas();
  const item = useItem(itemType, id, editing);
  const me = $api.useQuery('get', '/api/user/me', {}, { enabled: editing });
  const schema = schemas.data?.schemas?.find((s) => s.name === itemType);
  const missing = (item.error as Partial<ItemError> | null)?.status === 404;

  const state = formState({
    schemasLoaded: !!schemas.data,
    schema,
    schemasFailed: schemas.isError,
    editing,
    item: item.data,
    itemMissing: missing,
    itemFailed: item.isError,
    me: me.data,
    meFailed: me.isError,
  });

  let body: ReactNode;
  if (state === 'notFound') {
    // D-05, D-09: unknown or inactive type, missing item, or not the owner.
    body = (
      <div className="flex flex-col items-center gap-4 py-16 text-center">
        <p className="text-lg font-semibold">{t('itemNotFound')}</p>
        <Button onClick={goBack}>{t('goBack')}</Button>
      </div>
    );
  } else if (state === 'failed') {
    body = (
      <>
        <LoadError
          message={t('failedToLoadItem')}
          onRetry={() => {
            schemas.refetch();
            if (editing) {
              item.refetch();
              me.refetch();
            }
          }}
        />
        <Button variant="ghost" className="mx-auto flex" onClick={goBack}>
          {t('goBack')}
        </Button>
      </>
    );
  } else if (state !== 'ready' || !schema) {
    body = <Spinner />;
  } else {
    body = <ItemForm schema={schema} item={item.data} onDone={goBack} />;
  }
  const title = schema
    ? localized(schema.display_name, i18n.language)
    : schemas.data
      ? ''
      : t('loading');

  return (
    <Screen title={title} back={parent}>
      {body}
    </Screen>
  );
}
