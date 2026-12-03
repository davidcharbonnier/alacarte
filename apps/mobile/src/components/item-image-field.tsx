import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, Text, View } from 'react-native';
import { materialIconName } from '../lib/icons';
import { prepareImage } from '../lib/item-image';
import { type SchemaSummary, schemaColor } from '../lib/schemas';
import { radii, spacing, useTheme } from '../theme';
import { Button } from './button';
import { ConfirmDialog } from './confirm-dialog';
import { Icon } from './icon';

const PREVIEW_SIZE = 200;

/**
 * Image section of the item form (section 12): 200 px preview (typed icon when empty), add or
 * change through a gallery/camera dialog, remove after a confirmation. `onChange` gets the prepared
 * local file (IMG-03) or `null` for a removal; both are applied on save (IMG-04, D-22).
 */
export function ItemImageField({
  schema,
  uri,
  disabled,
  onChange,
  onBusy,
}: {
  schema: SchemaSummary;
  uri?: string | null;
  disabled?: boolean;
  onChange: (uri: string | null) => void;
  /** True while a photo is being picked or prepared: the form must not save yet. */
  onBusy: (busy: boolean) => void;
}) {
  const { t } = useTranslation();
  const theme = useTheme();
  const [choosing, setChoosing] = useState(false);
  const [removing, setRemoving] = useState(false);
  const [busy, setBusyState] = useState(false);
  const setBusy = (b: boolean) => {
    setBusyState(b);
    onBusy(b);
  };
  const [notice, setNotice] = useState<string | null>(null);

  const pick = async (source: 'gallery' | 'camera') => {
    setChoosing(false);
    setNotice(null);
    setBusy(true);
    try {
      if (source === 'camera') {
        const permission = await ImagePicker.requestCameraPermissionsAsync();
        // Denied: say so; a later tap prompts again, or only the system settings help after "don't ask again".
        if (!permission.granted) return setNotice(t('cameraPermissionDenied'));
      }
      // quality 1: the only lossy step is `prepareImage`.
      const options: ImagePicker.ImagePickerOptions = { mediaTypes: ['images'], quality: 1 };
      const result = await (source === 'camera'
        ? ImagePicker.launchCameraAsync(options)
        : ImagePicker.launchImageLibraryAsync(options));
      const asset = result.canceled ? undefined : result.assets[0];
      if (asset) onChange(await prepareImage(asset.uri, asset.width, asset.height));
    } catch {
      setNotice(t('imageProcessFailed'));
    } finally {
      setBusy(false);
    }
  };

  return (
    <View style={{ gap: spacing.sm }}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: spacing.sm }}>
        <Text style={{ color: theme.foreground, fontWeight: '600' }}>{t('imageLabel')}</Text>
        <Text style={{ color: theme.mutedForeground }}>{t('optional')}</Text>
      </View>
      <View
        style={{
          width: PREVIEW_SIZE,
          height: PREVIEW_SIZE,
          alignSelf: 'center',
          borderRadius: radii.xl,
          overflow: 'hidden',
          alignItems: 'center',
          justifyContent: 'center',
          backgroundColor: theme.muted,
        }}
      >
        {uri ? (
          <Image
            testID="form-image"
            accessibilityLabel={t('imageLabel')}
            source={{ uri }}
            style={{ width: PREVIEW_SIZE, height: PREVIEW_SIZE }}
            contentFit="cover"
          />
        ) : (
          <Icon name={materialIconName(schema.icon)} size={64} color={schemaColor(schema.color)} />
        )}
        {busy ? (
          <ActivityIndicator style={{ position: 'absolute' }} size="large" color={theme.primary} />
        ) : null}
      </View>
      {notice ? <Text style={{ color: theme.destructive }}>{notice}</Text> : null}
      <View
        style={{
          flexDirection: 'row',
          flexWrap: 'wrap',
          justifyContent: 'center',
          gap: spacing.sm,
        }}
      >
        <Button
          variant="outline"
          label={uri ? t('changeImage') : t('addImage')}
          disabled={disabled || busy}
          onPress={() => setChoosing(true)}
        />
        {uri ? (
          <Button
            variant="text"
            label={t('removeImage')}
            disabled={disabled || busy}
            onPress={() => setRemoving(true)}
          />
        ) : null}
      </View>
      <ConfirmDialog
        visible={choosing}
        title={t('selectImageSource')}
        confirmLabel={t('gallery')}
        onConfirm={() => pick('gallery')}
        onCancel={() => setChoosing(false)}
      >
        <Button variant="outline" label={t('camera')} onPress={() => pick('camera')} />
      </ConfirmDialog>
      <ConfirmDialog
        destructive
        visible={removing}
        title={t('removeImage')}
        message={t('removeImageConfirmation')}
        confirmLabel={t('remove')}
        onConfirm={() => {
          setRemoving(false);
          onChange(null);
        }}
        onCancel={() => setRemoving(false)}
      />
    </View>
  );
}
