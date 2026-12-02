import { Button } from '@alacarte/ui/components/button';
import { Link } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';

/** NAV-05/NAV-04, D-12: unknown route, or a route with an invalid id (`data` is the message key). */
export function NotFoundPage({ data }: { data?: unknown }) {
  const { t } = useTranslation();
  const invalidId = data === 'invalidItemId' || data === 'invalidRatingId';
  return (
    <div className="flex min-h-full flex-col items-center justify-center gap-4 bg-background p-4 text-center">
      <h1 className="text-2xl font-semibold">{t(invalidId ? data : 'pageNotFound')}</h1>
      {!invalidId && <p className="text-muted-foreground">{t('pageNotFoundDescription')}</p>}
      <Button asChild>
        <Link to="/home">{t('home')}</Link>
      </Button>
    </div>
  );
}
