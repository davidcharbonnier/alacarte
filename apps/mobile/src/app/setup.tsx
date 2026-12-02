import { useTranslation } from 'react-i18next';
import { Stub } from '../components/stub';

// Stub: the display-name setup (section 5) comes with its own slice.
export default function Setup() {
  const { t } = useTranslation();
  return <Stub title={t('completeYourProfile')} />;
}
