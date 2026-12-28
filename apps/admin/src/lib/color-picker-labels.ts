import type { ColorPickerLabels } from '@alacarte/ui/components/color-picker';
import { useTranslation } from 'react-i18next';

export function useColorPickerLabels(): ColorPickerLabels {
  const { t } = useTranslation();
  return {
    color: (name) => t(`admin.color.${name}`),
    light: t('admin.colorPicker.light'),
    dark: t('admin.colorPicker.dark'),
  };
}
