import { Loader2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';

/** START-01/02: shown while the router restores the session (`GET /api/user/me`); no timers, no polling. */
export function PendingPage() {
  const { t } = useTranslation();
  return (
    <div className="flex min-h-full flex-col items-center justify-center gap-4 bg-background text-muted-foreground">
      <Loader2 className="size-8 animate-spin" />
      <p className="text-sm">{t('restoringSession')}</p>
    </div>
  );
}
