import { useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { NotFound } from '../../../components/not-found';
import { Stub } from '../../../components/stub';

// Stub: edit rating (section 13).
export default function EditRating() {
  const { t } = useTranslation();
  const { ratingId } = useLocalSearchParams<{ ratingId: string }>();
  return /^\d+$/.test(ratingId) ? <Stub title={t('editRating')} /> : <NotFound />; // NAV-04
}
