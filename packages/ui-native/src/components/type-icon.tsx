import typeColors from '@alacarte/tokens/type-colors.json';
import type { LucideIcon } from 'lucide-react-native';
import Apple from 'lucide-react-native/icons/apple';
import Beer from 'lucide-react-native/icons/beer';
import Cake from 'lucide-react-native/icons/cake';
import ChefHat from 'lucide-react-native/icons/chef-hat';
import CircleHelp from 'lucide-react-native/icons/circle-help';
import Coffee from 'lucide-react-native/icons/coffee';
import Cookie from 'lucide-react-native/icons/cookie';
import CookingPot from 'lucide-react-native/icons/cooking-pot';
import Croissant from 'lucide-react-native/icons/croissant';
import CupSoda from 'lucide-react-native/icons/cup-soda';
import Droplet from 'lucide-react-native/icons/droplet';
import Drumstick from 'lucide-react-native/icons/drumstick';
import Egg from 'lucide-react-native/icons/egg';
import EggFried from 'lucide-react-native/icons/egg-fried';
import Fish from 'lucide-react-native/icons/fish';
import Flame from 'lucide-react-native/icons/flame';
import Flower2 from 'lucide-react-native/icons/flower-2';
import GlassWater from 'lucide-react-native/icons/glass-water';
import Hamburger from 'lucide-react-native/icons/hamburger';
import IceCreamCone from 'lucide-react-native/icons/ice-cream-cone';
import Leaf from 'lucide-react-native/icons/leaf';
import Martini from 'lucide-react-native/icons/martini';
import Pizza from 'lucide-react-native/icons/pizza';
import Salad from 'lucide-react-native/icons/salad';
import Sandwich from 'lucide-react-native/icons/sandwich';
import Soup from 'lucide-react-native/icons/soup';
import TreePine from 'lucide-react-native/icons/tree-pine';
import Utensils from 'lucide-react-native/icons/utensils';
import UtensilsCrossed from 'lucide-react-native/icons/utensils-crossed';
import Wheat from 'lucide-react-native/icons/wheat';
import Wine from 'lucide-react-native/icons/wine';
import { View } from 'react-native';
import { useUniwind } from 'uniwind';
import { cn } from '../lib/utils';
import { Icon } from './icon';

// One entry per name in packages/tokens/icons.json (type-icon.test.ts checks the two agree).
// Each icon is imported on its own: the lucide barrel is bundled whole by Metro.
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

/** Strong value of a colour token name in a theme; `undefined` for an unknown name. */
export const typeColor = (name: string | null | undefined, theme: 'light' | 'dark') =>
  name && Object.hasOwn(TYPE_COLORS, name) ? TYPE_COLORS[name][theme] : undefined;

type TypeIconProps = {
  /** lucide name from the allowlist; anything else shows the help icon */
  icon?: string | null;
  /** colour token name; anything else shows the muted foreground */
  color?: string | null;
  /** icon size in px */
  size?: number;
  /** icon on a tinted tile (twice the icon size) */
  tile?: boolean;
  className?: string;
};

/** Decorative: always hidden from screen readers, the label sits next to it. */
export function TypeIcon({ icon, color, size = 20, tile = false, className }: TypeIconProps) {
  const { theme } = useUniwind();
  const Glyph = (icon && Object.hasOwn(TYPE_ICONS, icon) && TYPE_ICONS[icon]) || CircleHelp;
  const hex = typeColor(color, theme === 'dark' ? 'dark' : 'light');
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      className={cn(
        'shrink-0 items-center justify-center',
        tile && 'rounded-xl',
        tile && !hex && 'bg-muted',
        className,
      )}
      style={
        tile
          ? { width: size * 2, height: size * 2, backgroundColor: hex ? `${hex}24` : undefined }
          : undefined
      }
    >
      {hex ? (
        <Glyph size={size} color={hex} />
      ) : (
        <Icon as={Glyph} size={size} className="text-muted-foreground" />
      )}
    </View>
  );
}
