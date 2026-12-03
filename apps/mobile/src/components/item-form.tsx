import type { FormField } from '@alacarte/domain';
import { formFields } from '@alacarte/domain';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { useRouter } from 'expo-router';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Pressable, ScrollView, Text, View } from 'react-native';
import { materialIconName } from '../lib/icons';
import {
  errorMessage,
  fieldErrors,
  invalidateItems,
  SaveError,
  saveItemWithImage,
  startValues,
} from '../lib/item-form';
import type { ImageChange } from '../lib/item-image';
import type { Item } from '../lib/items';
import { type SchemaSummary, schemaColor } from '../lib/schemas';
import { spacing, useTheme } from '../theme';
import { Button } from './button';
import { Icon } from './icon';
import { ItemImageField } from './item-image-field';
import { SelectField } from './select-field';
import { TextField } from './text-field';
import { useToast } from './toast';

/**
 * Create (no `item`) or edit form of an item, built from the schema (section 11). Input survives a
 * failed save (D-21) and submit is blocked while an error shows (D-26).
 */
export function ItemForm({ schema, item }: { schema: SchemaSummary; item?: Item }) {
  const { t } = useTranslation();
  const theme = useTheme();
  const router = useRouter();
  const toast = useToast();
  const queryClient = useQueryClient();
  const mode = item ? 'update' : 'create';
  const fields = formFields(schema);
  const [values, setValues] = useState(() => startValues(schema, item));
  const [touched, setTouched] = useState<Set<string>>(new Set());
  const [submitted, setSubmitted] = useState(false);
  // API errors by field, dropped when the field is edited; `banner` is one without a field.
  const [apiErrors, setApiErrors] = useState<Record<string, string>>({});
  const [banner, setBanner] = useState<string | null>(null);
  // Image picked or removed, applied after the item is saved (D-22).
  const [image, setImage] = useState<ImageChange>();
  const [imageBusy, setImageBusy] = useState(false); // a photo still being prepared would be lost on save

  const save = useMutation({
    mutationFn: () => saveItemWithImage(schema, values, item?.id, image),
    onSuccess: async ({ imageFailed }) => {
      // IMG-07: after the upload or removal, so the refetched item carries the new image URL.
      await invalidateItems(queryClient);
      if (imageFailed)
        toast.error(t(imageFailed === 'upload' ? 'imageUploadFailed' : 'imageRemoveFailed'));
      else
        toast.success(t(item ? 'itemUpdated' : 'itemCreated', { itemType: schema.display_name }));
      goBack();
    },
    onError: (e) => {
      const errors = e instanceof SaveError ? e.errors : [];
      const onForm = errors.filter((x) => fields.some((f) => f.key === x.field));
      setApiErrors(Object.fromEntries(onForm.map((x) => [x.field, errorMessage(x, t)])));
      // Anything not under a field (an unknown schema, a field this form does not show) is the banner.
      const loose = errors.filter((x) => !onForm.includes(x)).map((x) => errorMessage(x, t));
      setBanner(
        loose.length > 0
          ? loose.join('\n')
          : onForm.length > 0
            ? null
            : e instanceof SaveError
              ? e.message
              : t(item ? 'couldNotUpdateItem' : 'couldNotCreateItem', {
                  itemType: schema.display_name,
                }),
      );
    },
  });

  const invalid = fieldErrors(schema, mode, values, t);
  const shown = (key: string) =>
    apiErrors[key] ?? (submitted || touched.has(key) ? invalid[key] : undefined);
  const blocked = fields.some((f) => shown(f.key));

  const change = (key: string, value: unknown) => {
    setValues((v) => ({ ...v, [key]: value }));
    setTouched((s) => new Set(s).add(key));
    setApiErrors(({ [key]: _, ...rest }) => rest);
    setBanner(null);
  };
  const submit = () => {
    setSubmitted(true);
    if (Object.keys(invalid).length === 0) save.mutate();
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
            style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.sm }}
          >
            <Icon
              name={value === true ? 'check-box' : 'check-box-outline-blank'}
              color={value === true ? theme.primary : theme.mutedForeground}
            />
            <Text style={{ color: error ? theme.destructive : theme.foreground }}>{f.label}</Text>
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
            style={f.input === 'textarea' ? { minHeight: 96, textAlignVertical: 'top' } : undefined}
          />
        );
    }
  };

  return (
    <View style={{ flex: 1 }}>
      <ScrollView
        contentContainerStyle={{ gap: spacing.md, paddingBottom: spacing.md }}
        keyboardShouldPersistTaps="handled"
      >
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: spacing.md }}>
          <Icon name={materialIconName(schema.icon)} size={40} color={schemaColor(schema.color)} />
          <View style={{ flex: 1 }}>
            <Text
              accessibilityRole="header"
              style={{ color: theme.foreground, fontSize: 24, fontWeight: '600' }}
            >
              {item
                ? t('editItemType', { itemType: schema.display_name })
                : t('createItem', { itemType: schema.display_name })}
            </Text>
            <Text style={{ color: theme.mutedForeground }}>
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
          onChange={(uri) => setImage(uri === null && !item?.image_url ? undefined : uri)}
        />
        {banner ? <Text style={{ color: theme.destructive }}>{banner}</Text> : null}
      </ScrollView>
      <View
        style={{
          flexDirection: 'row',
          justifyContent: 'flex-end',
          gap: spacing.sm,
          paddingTop: spacing.sm,
        }}
      >
        <Button variant="outline" label={t('cancel')} onPress={goBack} disabled={save.isPending} />
        <Button
          label={save.isPending ? t('saving') : item ? t('saveChanges') : t('create')}
          disabled={blocked || save.isPending || imageBusy}
          onPress={submit}
          leading={
            save.isPending ? <ActivityIndicator color={theme.primaryForeground} /> : undefined
          }
        />
      </View>
    </View>
  );
}
