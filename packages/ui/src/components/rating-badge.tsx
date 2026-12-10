import { User, Users } from 'lucide-react';

import { cn } from '../lib/utils';
import { Badge } from './badge';

const VARIANTS = {
  personal: { classes: 'border-personal text-personal', icon: User },
  recommendation: { classes: 'border-recommendation text-recommendation', icon: Users },
  community: { classes: 'border-community text-community', icon: null },
} as const;

/**
 * A rating figure in its role colour: `personal` (my grade), `recommendation` (ratings shared with
 * me, `value` is their count or one shared grade), `community` (`value` like `4,5 (12)`). `empty` greys it out.
 */
function RatingBadge({
  variant,
  value,
  label,
  empty,
  className,
}: {
  variant: keyof typeof VARIANTS;
  /** formatted text, e.g. `4,5` */
  value: string;
  /** what the figure means, read by screen readers and shown as a tooltip */
  label: string;
  empty?: boolean;
  className?: string;
}) {
  const { classes, icon: Icon } = VARIANTS[variant];
  return (
    <Badge
      variant="outline"
      title={label}
      className={cn(empty ? 'text-muted-foreground' : classes, className)}
    >
      {Icon && <Icon aria-hidden className="size-3" />}
      <span className="sr-only">{label}: </span>
      {value}
    </Badge>
  );
}

export { RatingBadge };
