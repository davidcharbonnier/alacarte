import { cn } from '../lib/utils';
import { TYPE_COLOR_CLASS, TypeIcon, typeColorVars } from './type-icon';

/** Pill with an item type's icon and name, in the type's colour. */
function TypeBadge({
  icon,
  color,
  children,
  className,
}: {
  icon?: string | null;
  color?: string | null;
  children: React.ReactNode;
  className?: string;
}) {
  const vars = typeColorVars(color);
  return (
    <span
      style={vars}
      className={cn(
        'inline-flex items-center gap-1.5 rounded-full bg-[color-mix(in_srgb,currentColor_10%,transparent)] py-0.5 pr-2.5 pl-2 text-xs font-semibold',
        vars ? TYPE_COLOR_CLASS : 'text-muted-foreground',
        className,
      )}
    >
      <TypeIcon icon={icon} color={color} size={14} />
      {children}
    </span>
  );
}

export { TypeBadge };
