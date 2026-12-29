import type { FormField } from '@alacarte/domain';
import {
  failureKey,
  formFields,
  hasStaleSelect,
  localized,
  sameOptions,
  sentValues,
} from '@alacarte/domain';
import { Button } from '@alacarte/ui-native/components/button';
import { Icon } from '@alacarte/ui-native/components/icon';
import { Text } from '@alacarte/ui-native/components/text';
import { TypeIcon } from '@alacarte/ui-native/components/type-icon';
import { cn } from '@alacarte/ui-native/lib/utils';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import Square from 'lucide-react-native/icons/square';
import SquareCheck from 'lucide-react-native/icons/square-check';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, ScrollView, View } from 'react-native';
import {
  fieldErrors,
  invalidateItems,
  refetchSchemaAndItem,
  SaveError,
  saveFailure,
  saveItemWithImage,
  startValues,
} from '../lib/item-form';
import type { ImageChange } from '../lib/item-image';
import type { Item } from '../lib/items';
import { failureMessage } from '../lib/request-error';
import type { SchemaSummary } from '../lib/schemas';
import { ItemImageField } from './item-image-field';
import { SelectField } from './select-field';
import { TextField } from './text-field';
import { useToast } from './toast';

/**
 * Create (no `item`) or edit form of an item, built from the schema (section 11). Input survives a
 * failed save (D-21) and submit is blocked while an error shows (D-26),
 * except one of a select the API refused (`invalid_option`).
 */
export function ItemForm({ schema, item }: { schema: SchemaSummary; item?: Item }) {
  const { t, i18n } = useTranslation();
  const router = useRouter();
  const toast = useToast();
  const queryClient = useQueryClient();
  const mode = item ? 'update' : 'create';
  const itemType = localized(schema.display_name, i18n.language);
  const fields = formFields(schema, i18n.language);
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
  const [imageBusy, setImageBusy] = useState(false); // a photo still being prepared would be lost on save

  const save = useMutation({
    // The variable is the form as sent: a refetch can change `fields` before the answer.
    mutationFn: (_sent: FormField[]) => saveItemWithImage(schema, sent, item?.id, image),
    onSuccess: async ({ imageFailed }) => {
      // IMG-07: after the upload or removal, so the refetched item carries the new image URL.
      await invalidateItems(queryClient);
      if (imageFailed) {
        // The own key says the item is saved (D-22); a timeout, no network or a 5xx adds why.
        const own = imageFailed.step === 'upload' ? 'imageUploadFailed' : 'imageRemoveFailed';
        const key = failureKey(imageFailed.error, own);
        toast.warning(key === own ? t(own) : `${t(own)}. ${t(key)}`);
      } else toast.success(t(item ? 'itemUpdated' : 'itemCreated', { itemType }));
    },
    onError: (e, sentFields) => {
      const failure = saveFailure(
        e,
        fields,
        t,
        failureMessage(t, e, item ? 'couldNotUpdateItem' : 'couldNotCreateItem', { itemType }),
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
  const submit = () => {
    setSubmitted(true);
    if (Object.keys(invalid).length === 0) save.mutate(fields, { onSuccess: goBack }); // a save that ends after the user left must not navigate
  };
  const goBack = () =>
    router.canGoBack()
      ? router.back()
      : router.replace({ pathname: '/items/[itemType]', params: { itemType: schema.name } });

  const input = (f: FormField) => {
    const error = shown(f.key);
    const value = values[f.key];
    switch (f.input) {
      case 'select':
        return (
          <SelectField
            label={f.label}
            options={f.options}
            value={String(value ?? '')}
            required={f.required}
            error={error}
            onChange={(v) => change(f.key, v)}
          />
        );
      case 'checkbox':
        return (
          <Pressable
            accessibilityRole="checkbox"
            accessibilityLabel={f.label}
            accessibilityState={{ checked: value === true }}
            onPress={() => change(f.key, value !== true)}
            className="min-h-11 flex-row items-center gap-2"
          >
            <Icon
              as={value === true ? SquareCheck : Square}
              className={value === true ? 'text-primary' : 'text-muted-foreground'}
            />
            <Text className={cn(error && 'text-destructive')}>{f.label}</Text>
          </Pressable>
        );
      default:
        return (
          <TextField
            label={f.label}
            error={error}
            value={String(value ?? '')}
            onChangeText={(v) => change(f.key, f.input === 'number' ? v.replace(',', '.') : v)} // decimal comma of a French keyboard
            keyboardType={f.input === 'number' ? 'decimal-pad' : 'default'}
            multiline={f.input === 'textarea'}
            numberOfLines={f.input === 'textarea' ? 4 : 1}
            className={f.input === 'textarea' ? 'min-h-24' : undefined}
            textAlignVertical={f.input === 'textarea' ? 'top' : undefined}
          />
        );
    }
  };

  return (
    <View className="flex-1">
      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerClassName="gap-4 pb-4"
        keyboardShouldPersistTaps="handled"
      >
        <View className="flex-row items-center gap-4">
          <TypeIcon icon={schema.icon} color={schema.color} size={24} tile />
          <View className="flex-1">
            <Text variant="h3" role="heading">
              {item ? t('editItemType', { itemType }) : t('createItem', { itemType })}
            </Text>
            <Text className="text-muted-foreground">
              {item ? t('updateInfoBelow') : t('fillDetailsToAdd')}
            </Text>
          </View>
        </View>
        {fields.map((f) => (
          <View key={f.key}>{input(f)}</View>
        ))}
        <ItemImageField
          schema={schema}
          uri={image === undefined ? item?.image_url : image}
          disabled={save.isPending}
          onBusy={setImageBusy}
          // Removing a picked image of an item without one is no change (the API has nothing to delete).
          onChange={(uri) => {
            setImage(uri === null && !item?.image_url ? undefined : uri);
            if (recovered) setUnsaved(false);
          }}
        />
        {banner ? <Text className="text-destructive">{banner}</Text> : null}
      </ScrollView>
      {saveAgain ? (
        <Text role="alert" accessibilityLiveRegion="polite" className="pt-2 text-destructive">
          {t('optionsUpdatedSaveAgain')}
        </Text>
      ) : null}
      <View className="flex-row justify-end gap-2 pt-2">
        <Button variant="outline" onPress={goBack} disabled={save.isPending}>
          <Text>{t('cancel')}</Text>
        </Button>
        <Button disabled={blocked || save.isPending || imageBusy} onPress={submit}>
          {save.isPending ? <ActivityIndicator colorClassName="accent-primary-foreground" /> : null}
          <Text>{save.isPending ? t('saving') : item ? t('saveChanges') : t('create')}</Text>
        </Button>
      </View>
    </View>
  );
}
