import { useTranslation } from 'react-i18next';

export function HomePage() {
  const { t } = useTranslation();
  return (
    <div className="mx-auto max-w-xl py-16 text-center">
      <h1 className="mb-2 text-3xl font-semibold">{t('welcomeTitle')}</h1>
      <p className="text-muted-foreground">{t('welcomeSubtitle')}</p>
    </div>
  );
}
