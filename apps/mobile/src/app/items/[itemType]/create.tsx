import { useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { Stub } from '../../../components/stub';

// Stub: create item (section 11).
export default function CreateItem() {
  const { t } = useTranslation();
  const { itemType } = useLocalSearchParams<{ itemType: string }>();
  return <Stub title={t('createItem', { itemType })} />;
}
