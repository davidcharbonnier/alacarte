import Star from 'lucide-react-native/icons/star';
import { View } from 'react-native';
import { withUniwind } from 'uniwind';
import { cn } from '../lib/utils';

type Variant = 'personal' | 'recommendation' | 'community';

// Literal classes: Tailwind only sees whole class names.
export const VARIANT_TEXT: Record<Variant, string> = {
  personal: 'text-personal',
  recommendation: 'text-recommendation',
  community: 'text-community',
};

const StarGlyph = withUniwind(
  ({ size, color, filled }: { size: number; color?: string; filled: boolean }) => (
    <Star size={size} color={color} fill={filled ? color : 'none'} />
  ),
  { color: { fromClassName: 'className', styleProperty: 'color' } },
);

const MAX = 5;

/** Five stars for a 0-5 grade in 0.5 steps: outline, half and full. Decorative: print the grade next to it. */
export function StarRating({
  grade,
  size = 20,
  variant = 'personal',
  className,
}: {
  grade: number;
  size?: number;
  variant?: Variant;
  className?: string;
}) {
  return (
    <View
      className={cn('flex-row', className)}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {Array.from({ length: MAX }, (_, i) => {
        const fill = Math.max(0, Math.min(1, Math.round((grade - i) * 2) / 2));
        return (
          <View key={i} style={{ width: size, height: size }}>
            <StarGlyph size={size} filled={false} className="text-input" />
            {fill > 0 && (
              <View
                style={{
                  position: 'absolute',
                  width: size * fill,
                  height: size,
                  overflow: 'hidden',
                }}
              >
                <StarGlyph size={size} filled className={VARIANT_TEXT[variant]} />
              </View>
            )}
          </View>
        );
      })}
    </View>
  );
}
