import { useState } from 'react';

import { cn } from '../lib/utils';
import { TypeIcon } from './type-icon';

/**
 * An item's photo with the item type's icon on a tinted tile as fallback: the tile sits under the
 * photo while it loads and stays when it fails. Square `size` px, or fills its parent without `size`.
 */
function ItemThumb({
  src,
  icon,
  color,
  size,
  className,
}: {
  src?: string | null;
  icon?: string | null;
  color?: string | null;
  /** side in px; omit to fill the parent */
  size?: number;
  className?: string;
}) {
  const [failed, setFailed] = useState<string>();
  return (
    <span
      style={size ? { width: size, height: size } : undefined}
      className={cn('relative block shrink-0 overflow-hidden', size ? '' : 'size-full', className)}
    >
      <TypeIcon
        icon={icon}
        color={color}
        size={size ? size / 2 : 40}
        className="size-full bg-[color-mix(in_srgb,currentColor_14%,transparent)]"
      />
      {src && failed !== src && (
        <img
          src={src}
          alt=""
          loading="lazy"
          className="absolute inset-0 size-full object-cover"
          onError={() => setFailed(src)}
        />
      )}
    </span>
  );
}

export { ItemThumb };
