import { Button } from '@alacarte/ui/components/button';
import { useRouter } from '@tanstack/react-router';
import { useTranslation } from 'react-i18next';

/** Fallback for a failed guard or loader (API down, 5xx): localized message and a retry. */
export function ErrorPage() {
  const { t } = useTranslation();
  const router = useRouter();
  return (
    <div className="flex min-h-full flex-col items-center justify-center gap-4 bg-background p-4 text-center">
      <h1 className="text-2xl font-semibold">{t('error')}</h1>
      <Button onClick={() => router.invalidate()}>{t('retry')}</Button>
    </div>
  );
}
