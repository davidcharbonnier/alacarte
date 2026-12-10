import { View } from 'react-native';
import { cn } from '../lib/utils';
import { Text } from './text';

/** Placeholder brand mark until a logo design: lowercase "à" in Fraunces, cream on a sage tile (same as the app icon). */
export function LogoMark({ size = 64, className }: { size?: number; className?: string }) {
  return (
    <View
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
      className={cn('bg-primary items-center justify-center', className)}
      style={{ width: size, height: size, borderRadius: size * 0.25 }}
    >
      <Text
        className="font-serif text-primary-foreground font-bold"
        style={{ fontSize: size * 0.62, lineHeight: size * 0.8 }}
      >
        à
      </Text>
    </View>
  );
}
