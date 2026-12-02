import { useTranslation } from 'react-i18next';
import { Screen } from '../components/screen';

export function HomePage() {
  const { t } = useTranslation();
  return (
    <Screen title={t('appTitle')} avatar>
      <div className="py-16 text-center">
        <h2 className="mb-2 text-3xl font-semibold">{t('welcomeTitle')}</h2>
        <p className="text-muted-foreground">{t('welcomeSubtitle')}</p>
      </div>
    </Screen>
  );
}
