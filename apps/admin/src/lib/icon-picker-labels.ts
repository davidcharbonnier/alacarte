import type { IconPickerLabels } from '@alacarte/ui/components/icon-picker';
import { useTranslation } from 'react-i18next';

export function useIconPickerLabels(): IconPickerLabels {
  const { t } = useTranslation();
  return {
    placeholder: t('admin.iconPicker.placeholder'),
    title: t('admin.iconPicker.title'),
    search: t('admin.iconPicker.search'),
    grid: t('admin.iconPicker.grid'),
    empty: (query) => t('admin.iconPicker.empty', { query }),
    icon: (name) => t(`admin.icon.${name}`),
  };
}
