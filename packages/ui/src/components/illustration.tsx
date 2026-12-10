import drawings from '@alacarte/tokens/illustrations.json';
import { createElement } from 'react';

import { cn } from '../lib/utils';
import { TYPE_COLOR_CLASS, TypeIcon, typeColorVars } from './type-icon';

export type IllustrationName = keyof typeof drawings.illustrations;

export const ILLUSTRATIONS = Object.keys(drawings.illustrations) as IllustrationName[];

const [W, H] = drawings.viewBox;

type Shape = { e: string; fill?: string; stroke?: string; sw?: number } & Record<string, unknown>;

// 'type' is the colour slot (`currentColor`); any other name is a theme token.
const paint = (slot?: string) =>
  slot ? (slot === 'type' ? 'currentColor' : `var(--${slot})`) : 'none';

type Props = Omit<React.ComponentProps<'div'>, 'children' | 'color'> & {
  name: IllustrationName;
  /** type icon name (allowlist) drawn in the illustration's icon slot; none leaves the slot empty */
  icon?: string | null;
  /** colour token name of the item type; anything else shows terracotta */
  color?: string | null;
  /** width in px (the height follows) */
  size?: number;
};

/** Decorative drawing on theme tokens (plate, glass, notebook, search, offline, error): always hidden from screen readers, the text beside it carries the meaning. */
function Illustration({ name, icon, color, size = 176, className, style, ...props }: Props) {
  const { shapes, slot } = drawings.illustrations[name];
  const vars = typeColorVars(color);
  return (
    <div
      aria-hidden="true"
      className={cn('relative shrink-0', vars ? TYPE_COLOR_CLASS : 'text-accent', className)}
      style={{ width: size, ...vars, ...style }}
      {...props}
    >
      <svg
        aria-hidden="true"
        viewBox={`0 0 ${W} ${H}`}
        className="block h-auto w-full"
        strokeLinecap="round"
        strokeLinejoin="round"
      >
        {(shapes as Shape[]).map(({ e, fill, stroke, sw, ...geometry }, i) =>
          createElement(e, {
            key: i,
            ...geometry,
            strokeWidth: sw ?? 2,
            style: { fill: paint(fill), stroke: paint(stroke) },
          }),
        )}
      </svg>
      {icon ? (
        <div
          className="absolute -translate-x-1/2 -translate-y-1/2"
          style={{ left: `${(slot.x / W) * 100}%`, top: `${(slot.y / H) * 100}%` }}
        >
          <TypeIcon
            icon={icon}
            size={Math.round((size * slot.size) / W)}
            className="text-current"
          />
        </div>
      ) : null}
    </div>
  );
}

export { Illustration };
