import { useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { NotFound } from '../../../../components/not-found';
import { Stub } from '../../../../components/stub';

// Stub: create rating (section 13).
export default function CreateRating() {
  const { t } = useTranslation();
  const { itemId } = useLocalSearchParams<{ itemId: string }>();
  return /^\d+$/.test(itemId) ? <Stub title={t('rating')} /> : <NotFound />; // NAV-04
}
