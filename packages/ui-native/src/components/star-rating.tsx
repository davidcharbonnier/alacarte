import Star from 'lucide-react-native/icons/star';
import { View } from 'react-native';
import { withUniwind } from 'uniwind';
import { cn } from '../lib/utils';

type Variant = 'primary' | 'personal' | 'recommendation' | 'community';

// Literal classes: Tailwind only sees whole class names.
export const VARIANT_TEXT: Record<Variant, string> = {
  primary: 'text-primary',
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

export const MAX_GRADE = 5;

/** Five stars for a 0-5 grade in 0.5 steps: outline, half and full; `variant` is the role token. Read as one image. */
export function StarRating({
  grade,
  size = 20,
  variant = 'primary',
  label,
  className,
}: {
  grade: number;
  /** star size in dp */
  size?: number;
  variant?: Variant;
  /** accessible name, e.g. the localized `4,5/5`; default `4.5/5` */
  label?: string;
  className?: string;
}) {
  return (
    <View
      className={cn('flex-row', className)}
      accessible
      accessibilityRole="image"
      accessibilityLabel={label ?? `${grade.toFixed(1)}/${MAX_GRADE}`}
    >
      {Array.from({ length: MAX_GRADE }, (_, i) => {
        const fill = Math.max(0, Math.min(1, Math.floor((grade - i) * 2) / 2));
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
