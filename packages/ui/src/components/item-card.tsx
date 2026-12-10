import type { ReactNode } from 'react';

import type { LinkComponent } from '../lib/link';
import { cn } from '../lib/utils';
import { Badge } from './badge';
import { Card } from './card';
import { ItemThumb } from './item-thumb';

/**
 * An item in a catalogue. `list` is a row (60 px thumbnail, text, `aside` on the right: phones),
 * `grid` a photo-first card (desktop). The whole card is one link when `href` is set.
 */
function ItemCard({
  variant = 'list',
  name,
  badge,
  subtitle,
  image,
  icon,
  color,
  aside,
  href,
  linkComponent: Link = 'a',
  className,
}: {
  variant?: 'list' | 'grid';
  name: string;
  /** short text next to the name (a schema badge field) */
  badge?: string;
  subtitle?: string;
  image?: string | null;
  /** item type icon and colour names: the fallback when there is no photo */
  icon?: string | null;
  color?: string | null;
  /** right side of a row, bottom of a grid card: rating badges */
  aside?: ReactNode;
  href?: string;
  linkComponent?: LinkComponent;
  className?: string;
}) {
  const grid = variant === 'grid';
  const text = (
    <div className="min-w-0 flex-1">
      <div className="flex items-center gap-2">
        <p className="truncate font-semibold">{name}</p>
        {badge !== undefined && badge !== '' && <Badge variant="secondary">{badge}</Badge>}
      </div>
      {subtitle && <p className="truncate text-sm text-muted-foreground">{subtitle}</p>}
    </div>
  );
  const card = (
    <Card
      className={cn(
        'transition-colors',
        href && 'hover:bg-secondary',
        grid ? 'flex h-full flex-col overflow-hidden' : 'flex items-center gap-3 p-3',
        !href && className,
      )}
    >
      {grid ? (
        <>
          <ItemThumb src={image} icon={icon} color={color} className="aspect-[4/3] h-auto w-full" />
          <div className="flex flex-1 flex-col justify-between gap-3 p-3">
            {text}
            {aside && <div className="flex flex-wrap gap-1">{aside}</div>}
          </div>
        </>
      ) : (
        <>
          <ItemThumb src={image} icon={icon} color={color} size={60} className="rounded-lg" />
          {text}
          {aside}
        </>
      )}
    </Card>
  );
  return href ? (
    <Link
      href={href}
      className={cn(
        'block rounded-xl outline-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2 focus-visible:ring-offset-background',
        className,
      )}
    >
      {card}
    </Link>
  ) : (
    card
  );
}

export { ItemCard };
