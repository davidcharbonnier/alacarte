import { useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { NotFound } from '../../../../components/not-found';
import { Stub } from '../../../../components/stub';

// Stub: edit item (section 11).
export default function EditItem() {
  const { t } = useTranslation();
  const { itemType, itemId } = useLocalSearchParams<{ itemType: string; itemId: string }>();
  return /^\d+$/.test(itemId) ? <Stub title={t('editItemType', { itemType })} /> : <NotFound />; // NAV-04
}
