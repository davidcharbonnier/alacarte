// Copied from apps/admin/src/lib/icons/icon-registry.ts (DSN-03): API icon names are Material names, mapped to lucide.
// Follow-up: move one copy into packages/ui and drop the duplicate. Keep both maps in step until then.

import {
  Apple,
  Beer,
  Bookmark,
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
  Heart,
  House,
  IceCreamCone,
  Leaf,
  type LucideIcon,
  Martini,
  Package,
  Pizza,
  Salad,
  Sandwich,
  Scale,
  Shapes,
  ShoppingBasket,
  ShoppingCart,
  Soup,
  Star,
  Store,
  Tag,
  Tractor,
  TreePine,
  Utensils,
  UtensilsCrossed,
  Warehouse,
  Wheat,
  Wine,
} from 'lucide-react';

const ICON_MAP: Record<string, LucideIcon> = {
  HelpOutline: CircleHelp,
  Restaurant: Salad,
  LocalPizza: Pizza,
  Cake: Cake,
  Cookie: Cookie,
  Icecream: IceCreamCone,
  BakeryDining: Croissant,
  SetMeal: Fish,
  LunchDining: Sandwich,
  DinnerDining: UtensilsCrossed,
  BreakfastDining: EggFried,
  LocalDining: Utensils,
  EmojiFoodBeverage: Coffee,
  LocalCafe: Coffee,
  LocalBar: Martini,
  WineBar: Wine,
  SportsBar: Beer,
  Liquor: GlassWater,
  LocalDrink: CupSoda,
  LocalFireDepartment: Flame,
  Whatshot: Flame,
  SoupKitchen: CookingPot,
  RamenDining: Soup,
  RiceBowl: Wheat,
  KebabDining: Drumstick,
  Fastfood: Hamburger,
  Egg: Egg,
  Scale: Scale,
  Park: TreePine,
  Spa: Flower2,
  EnergySavingsLeaf: Leaf,
  Star: Star,
  Favorite: Heart,
  Bookmark: Bookmark,
  Home: House,
  Inventory2: Package,
  Category: Shapes,
  Style: Tag,
  LocalGroceryStore: ShoppingCart,
  ShoppingBasket: ShoppingBasket,
  Storefront: Store,
  Agriculture: Tractor,
  LocalFlorist: Apple,
  FoodBank: Warehouse,
  OutdoorGrill: ChefHat,
  WaterDrop: Droplet,
};

export const FALLBACK_ICON: LucideIcon = CircleHelp;

export function resolveIcon(name?: string | null): LucideIcon {
  if (!name) return FALLBACK_ICON;
  return ICON_MAP[name] ?? FALLBACK_ICON;
}

/** Schema `color` (`#RRGGBB` or Flutter-style `#AARRGGBB`, `#` optional) as a CSS colour, else undefined (muted token; DSN-03). */
export function accentColor(hex?: string | null): string | undefined {
  const h = hex?.replace('#', '') ?? '';
  if (!/^[0-9a-f]+$/i.test(h)) return undefined;
  if (h.length === 6) return `#${h}`;
  if (h.length === 8) return `#${h.slice(2)}${h.slice(0, 2)}`; // CSS reads #RRGGBBAA
  return undefined;
}
