import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';
import { radii, spacing, useTheme } from '../theme';

export function Card({
  children,
  onPress,
  accessibilityLabel,
  busy,
}: {
  children: ReactNode;
  onPress?: () => void;
  accessibilityLabel?: string;
  /** Keeps the button role while an action runs: disabled and announced as busy. */
  busy?: boolean;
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
      accessibilityState={{ disabled: !!busy, busy: !!busy }}
      disabled={busy}
      onPress={onPress}
      style={({ pressed }) => ({ ...style, opacity: busy ? 0.5 : pressed ? 0.8 : 1 })}
    >
      {children}
    </Pressable>
  );
}
