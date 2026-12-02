import { useTranslation } from 'react-i18next';
import { Stub } from '../components/stub';

// Stub: sharing and privacy (section 14).
export default function Privacy() {
  const { t } = useTranslation();
  return <Stub title={t('privacySettings')} />;
}
