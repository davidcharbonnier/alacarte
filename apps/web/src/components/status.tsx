import { Button } from '@alacarte/ui/components/button';
import { StatePanel } from '@alacarte/ui/components/state-panel';
import { CircleAlert, Loader2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export function Spinner({ className = 'my-16' }: { className?: string }) {
  const { t } = useTranslation();
  return (
    <Loader2
      role="status"
      aria-label={t('loading')}
      className={`mx-auto size-8 animate-spin text-muted-foreground ${className}`}
    />
  );
}

/** Error panel with a retry button; `message` is an i18n key's text. */
export function LoadError({ message, onRetry }: { message: string; onRetry: () => void }) {
  const { t } = useTranslation();
  return (
    <StatePanel
      error
      icon={CircleAlert}
      title={message}
      action={<Button onClick={onRetry}>{t('retry')}</Button>}
    />
  );
}

/** Not-found panel (item, rating, or a type that is unknown or inactive) with a go-back button. */
export function NotFoundPanel({ message, onBack }: { message: string; onBack: () => void }) {
  const { t } = useTranslation();
  return (
    <div className="flex flex-col items-center gap-4 py-16 text-center">
      <p className="text-lg font-semibold">{message}</p>
      <Button onClick={onBack}>{t('goBack')}</Button>
    </div>
  );
}
