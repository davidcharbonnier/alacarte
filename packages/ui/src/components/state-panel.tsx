import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

import { cn } from '../lib/utils';

/**
 * Centered icon, title, optional message and action: empty, coming-soon and error states.
 * `error` puts the icon in the destructive colour and the title in plain weight.
 */
function StatePanel({
  icon: Icon,
  title,
  message,
  action,
  error,
  className,
}: {
  icon: LucideIcon;
  title: string;
  message?: string;
  action?: ReactNode;
  error?: boolean;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-col items-center gap-3 py-16 text-center', className)}>
      <Icon
        className={cn('size-12', error ? 'text-destructive' : 'text-muted-foreground')}
        aria-hidden
      />
      <p className={error ? undefined : 'text-lg font-semibold'}>{title}</p>
      {message !== undefined && <p className="text-muted-foreground">{message}</p>}
      {action}
    </div>
  );
}

export { StatePanel };
