import { materialIconName } from './icons';

// Every name in legacy/client-flutter/lib/utils/schema_icon_utils.dart (tag client-v2.2.1) except the fallback itself.
const FLUTTER_NAMES =
  `LocalPizza LocalBar WineBar LocalCafe Whatshot Egg Fastfood Restaurant LocalDining Cake Icecream
Bakery Liquor LocalFlorist Grass Spa Science Bio Help Star StarOutline Favorite FavoriteOutline Check CheckCircle
Add Edit Delete Search Filter Sort List Grid Settings Info Warning Error Success Category Tag Label Description
Image Photo Camera Place Location Public Business Factory Store ShoppingCart Person Group Home Work Build Code
Cloud Download Upload Share Link Attach Lock Visibility VisibilityOff`.split(/\s+/);

describe('materialIconName', () => {
  it('kebab-cases PascalCase names', () => {
    expect(materialIconName('LocalPizza')).toBe('local-pizza');
    expect(materialIconName('WineBar')).toBe('wine-bar');
    expect(materialIconName('Whatshot')).toBe('whatshot');
  });

  it('maps legacy names to their Material glyph', () => {
    expect(materialIconName('Bakery')).toBe('bakery-dining');
    expect(materialIconName('Bio')).toBe('biotech');
  });

  it('falls back to help-outline for unknown names', () => {
    expect(materialIconName('NoSuchIcon')).toBe('help-outline');
    expect(materialIconName('')).toBe('help-outline');
    expect(materialIconName('Constructor')).toBe('help-outline');
    expect(materialIconName('toString')).toBe('help-outline');
  });

  it.each(FLUTTER_NAMES)('resolves %s to a real glyph', (name) => {
    expect(materialIconName(name)).not.toBe('help-outline');
  });
});
