import { cn } from '@alacarte/ui/lib/utils';
import { Loader2 } from 'lucide-react';
import { useTranslation } from 'react-i18next';

export function Spinner({ className }: { className?: string }) {
  const { t } = useTranslation();
  return (
    <Loader2
      role="status"
      aria-label={t('loading')}
      className={cn('size-4 animate-spin', className)}
    />
  );
}

export function PageSpinner() {
  return (
    <div className="flex min-h-[400px] items-center justify-center">
      <Spinner className="size-8 text-primary" />
    </div>
  );
}
