import { Button } from '@alacarte/ui-native/components/button';
import { Text } from '@alacarte/ui-native/components/text';
import { TypeIcon } from '@alacarte/ui-native/components/type-icon';
import { Image } from 'expo-image';
import * as ImagePicker from 'expo-image-picker';
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ActivityIndicator, View } from 'react-native';
import { prepareImage } from '../lib/item-image';
import type { SchemaSummary } from '../lib/schemas';
import { ConfirmDialog } from './confirm-dialog';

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
    <View className="gap-2">
      <View className="flex-row items-baseline gap-2">
        <Text className="font-semibold">{t('imageLabel')}</Text>
        <Text className="text-muted-foreground">{t('optional')}</Text>
      </View>
      <View
        className="bg-muted items-center justify-center self-center overflow-hidden rounded-2xl"
        style={{ width: PREVIEW_SIZE, height: PREVIEW_SIZE }}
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
          <TypeIcon icon={schema.icon} color={schema.color} size={64} />
        )}
        {busy ? (
          <ActivityIndicator className="absolute" size="large" colorClassName="accent-primary" />
        ) : null}
      </View>
      {notice ? <Text className="text-destructive">{notice}</Text> : null}
      <View className="flex-row flex-wrap justify-center gap-2">
        <Button variant="outline" disabled={disabled || busy} onPress={() => setChoosing(true)}>
          <Text>{uri ? t('changeImage') : t('addImage')}</Text>
        </Button>
        {uri ? (
          <Button variant="ghost" disabled={disabled || busy} onPress={() => setRemoving(true)}>
            <Text>{t('removeImage')}</Text>
          </Button>
        ) : null}
      </View>
      <ConfirmDialog
        visible={choosing}
        title={t('selectImageSource')}
        confirmLabel={t('gallery')}
        onConfirm={() => pick('gallery')}
        onCancel={() => setChoosing(false)}
      >
        <Button variant="outline" onPress={() => pick('camera')}>
          <Text>{t('camera')}</Text>
        </Button>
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
