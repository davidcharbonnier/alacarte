import { useTranslation } from 'react-i18next';
import { Stub } from '../components/stub';

// Stub: settings (section 15).
export default function Settings() {
  const { t } = useTranslation();
  return <Stub title={t('settings')} />;
}
