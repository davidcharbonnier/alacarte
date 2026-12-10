import { ArrowLeft } from 'lucide-react';
import type { ReactNode } from 'react';

import { cn } from '../lib/utils';
import { Button } from './button';

/** Page title (the page's `h1`) with an optional back button and action buttons on the right. */
function PageHeader({
  title,
  onBack,
  backLabel,
  actions,
  className,
}: {
  title: ReactNode;
  /** shows the back button; `backLabel` is its accessible name */
  onBack?: () => void;
  backLabel?: string;
  actions?: ReactNode;
  className?: string;
}) {
  return (
    <div className={cn('flex min-h-10 items-center gap-2', className)}>
      {onBack && (
        <Button variant="ghost" size="icon" aria-label={backLabel} onClick={onBack}>
          <ArrowLeft />
        </Button>
      )}
      <h1 className="min-w-0 flex-1 truncate text-2xl font-semibold">{title}</h1>
      {actions}
    </div>
  );
}

export { PageHeader };
