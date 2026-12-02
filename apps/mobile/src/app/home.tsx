import { useTranslation } from 'react-i18next';
import { Stub } from '../components/stub';

// Stub: the item type hub (section 6). The header and avatar menu come from the root layout.
export default function Home() {
  const { t } = useTranslation();
  return <Stub title={t('yourPreferenceLists')} />;
}
