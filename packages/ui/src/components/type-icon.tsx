import typeColors from '@alacarte/tokens/type-colors.json';
import {
  Apple,
  Beer,
  Cake,
  ChefHat,
  CircleHelp,
  Coffee,
  Cookie,
  CookingPot,
  Croissant,
  CupSoda,
  Droplet,
  Drumstick,
  Egg,
  EggFried,
  Fish,
  Flame,
  Flower2,
  GlassWater,
  Hamburger,
  IceCreamCone,
  Leaf,
  type LucideIcon,
  Martini,
  Pizza,
  Salad,
  Sandwich,
  Soup,
  TreePine,
  Utensils,
  UtensilsCrossed,
  Wheat,
  Wine,
} from 'lucide-react';
import type * as React from 'react';

import { cn } from '../lib/utils';

// One entry per name in packages/tokens/icons.json (type-icon.test.ts checks the two agree).
export const TYPE_ICONS: Record<string, LucideIcon> = {
  apple: Apple,
  beer: Beer,
  cake: Cake,
  'chef-hat': ChefHat,
  coffee: Coffee,
  cookie: Cookie,
  'cooking-pot': CookingPot,
  croissant: Croissant,
  'cup-soda': CupSoda,
  droplet: Droplet,
  drumstick: Drumstick,
  egg: Egg,
  'egg-fried': EggFried,
  fish: Fish,
  flame: Flame,
  'flower-2': Flower2,
  'glass-water': GlassWater,
  hamburger: Hamburger,
  'ice-cream-cone': IceCreamCone,
  leaf: Leaf,
  martini: Martini,
  pizza: Pizza,
  salad: Salad,
  sandwich: Sandwich,
  soup: Soup,
  'tree-pine': TreePine,
  utensils: Utensils,
  'utensils-crossed': UtensilsCrossed,
  wheat: Wheat,
  wine: Wine,
};

export const TYPE_COLORS: Record<string, { light: string; dark: string }> = typeColors;

/** `chef-hat` → `Chef hat`; the digit of `flower-2` is dropped (it only disambiguates the lucide name). */
export const iconLabel = (name: string) =>
  name
    .replace(/-\d+$/, '')
    .replace(/-/g, ' ')
    .replace(/^./, (c) => c.toUpperCase());

/** Strong value per theme as CSS variables; pair with `text-(color:--type-light) dark:text-(color:--type-dark)`. */
export const typeColorVars = (name?: string | null) => {
  const c = name ? TYPE_COLORS[name] : undefined;
  return c
    ? ({ '--type-light': c.light, '--type-dark': c.dark } as React.CSSProperties)
    : undefined;
};

export const TYPE_COLOR_CLASS = 'text-(color:--type-light) dark:text-(color:--type-dark)';

type TypeIconProps = Omit<React.ComponentProps<'span'>, 'children' | 'color'> & {
  /** lucide name from the allowlist; anything else shows the help icon */
  icon?: string | null;
  /** colour token name; anything else shows the muted foreground */
  color?: string | null;
  /** icon size in px */
  size?: number;
  /** icon on a tinted tile (twice the icon size) */
  tile?: boolean;
  /** render one theme's value whatever the page theme (previews) */
  theme?: 'light' | 'dark';
};

function TypeIcon({
  icon,
  color,
  size = 20,
  tile = false,
  theme,
  className,
  style,
  ...props
}: TypeIconProps) {
  const Icon = (icon && TYPE_ICONS[icon]) || CircleHelp;
  const vars = typeColorVars(color);
  const forced = theme && color ? TYPE_COLORS[color]?.[theme] : undefined;
  return (
    <span
      aria-hidden="true"
      className={cn(
        'inline-flex shrink-0 items-center justify-center',
        !forced && (vars ? TYPE_COLOR_CLASS : 'text-muted-foreground'),
        tile && 'rounded-xl bg-[color-mix(in_srgb,currentColor_14%,transparent)]',
        className,
      )}
      style={{
        ...vars,
        color: forced,
        ...(tile && { width: size * 2, height: size * 2 }),
        ...style,
      }}
      {...props}
    >
      <Icon size={size} />
    </span>
  );
}

export { TypeIcon };
