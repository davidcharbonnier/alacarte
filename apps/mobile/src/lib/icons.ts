import MaterialIcons from '@expo/vector-icons/MaterialIcons';

export type MaterialName = keyof typeof MaterialIcons.glyphMap;

// Legacy Flutter schema names that are not the PascalCase form of the Material glyph (DSN-03).
const ALIASES: Record<string, MaterialName> = {
  Bakery: 'bakery-dining',
  Bio: 'biotech',
  Attach: 'attach-file',
  Grid: 'grid-view',
  Location: 'location-on',
  Success: 'check-circle',
};

/** API icon name (Material, PascalCase) to a MaterialIcons glyph; unknown names give `help-outline`. */
export function materialIconName(apiName: string): MaterialName {
  const kebab = apiName
    .replace(/([a-z])([A-Z])/g, '$1-$2')
    .replace(/([a-zA-Z])(\d)/g, '$1-$2')
    .toLowerCase();
  if (Object.hasOwn(MaterialIcons.glyphMap, kebab)) return kebab as MaterialName;
  return Object.hasOwn(ALIASES, apiName) ? ALIASES[apiName] : 'help-outline';
}
