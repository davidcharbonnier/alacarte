import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { radii, spacing, useTheme } from '../theme';

export function Card({
  children,
  onPress,
  accessibilityLabel,
}: {
  children: ReactNode;
  onPress?: () => void;
  accessibilityLabel?: string;
}) {
  const theme = useTheme();
  const style = {
    backgroundColor: theme.card,
    borderColor: theme.border,
    borderWidth: 1,
    borderRadius: radii.lg,
    padding: spacing.md,
  };
  if (!onPress) return <View style={style}>{children}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      onPress={onPress}
      style={({ pressed }) => ({ ...style, opacity: pressed ? 0.8 : 1 })}
    >
      {children}
    </Pressable>
  );
}
