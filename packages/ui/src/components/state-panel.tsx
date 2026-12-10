import type { LucideIcon } from 'lucide-react';
import type { ReactNode } from 'react';

import { cn } from '../lib/utils';
import { Illustration, type IllustrationName } from './illustration';

/**
 * Centered illustration (or small icon), title, optional body and action: empty, coming-soon
 * and error states. `illustration` draws the picture, with the item type's `typeIcon` and
 * `typeColor` in its slot; without it `icon` is shown. `error` puts the icon in the destructive
 * colour and the title in plain weight.
 */
function StatePanel({
  illustration,
  typeIcon,
  typeColor,
  icon: Icon,
  title,
  body,
  action,
  error,
  className,
}: {
  illustration?: IllustrationName;
  typeIcon?: string | null;
  typeColor?: string | null;
  icon?: LucideIcon;
  title: string;
  body?: string;
  action?: ReactNode;
  error?: boolean;
  className?: string;
}) {
  return (
    <div className={cn('flex flex-col items-center gap-3 py-16 text-center', className)}>
      {illustration ? (
        <Illustration name={illustration} icon={typeIcon} color={typeColor} />
      ) : Icon ? (
        <Icon
          className={cn('size-12', error ? 'text-destructive' : 'text-muted-foreground')}
          aria-hidden
        />
      ) : null}
      <p className={error ? undefined : 'text-lg font-semibold'}>{title}</p>
      {body !== undefined && <p className="text-muted-foreground">{body}</p>}
      {action}
    </div>
  );
}

export { StatePanel };
