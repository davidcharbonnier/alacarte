import type { ReactNode } from 'react';
import { Pressable, Text } from 'react-native';
import { radii, spacing, useTheme } from '../theme';

type Variant = 'primary' | 'destructive' | 'outline' | 'text';

export function Button({
  label,
  onPress,
  disabled,
  variant = 'primary',
  leading,
}: {
  label: string;
  onPress: () => void;
  disabled?: boolean;
  variant?: Variant;
  /** Icon or spinner shown before the label. */
  leading?: ReactNode;
}) {
  const theme = useTheme();
  const filled = variant === 'primary' || variant === 'destructive';
  const fill = variant === 'destructive' ? theme.destructive : theme.primary;
  const onFill = variant === 'destructive' ? theme.destructiveForeground : theme.primaryForeground;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityState={{ disabled: !!disabled }}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => ({
        backgroundColor: filled ? fill : 'transparent',
        borderColor: theme.input,
        borderWidth: variant === 'outline' ? 1 : 0,
        opacity: disabled ? 0.5 : pressed ? 0.8 : 1,
        borderRadius: radii.xl + radii.md,
        paddingHorizontal: spacing.lg,
        paddingVertical: spacing.sm + spacing.xs,
        flexDirection: 'row',
        alignItems: 'center',
        justifyContent: 'center',
        gap: spacing.sm,
      })}
    >
      {leading}
      <Text
        style={{
          color: filled ? onFill : variant === 'text' ? theme.primary : theme.foreground,
          fontWeight: '600',
        }}
      >
        {label}
      </Text>
    </Pressable>
  );
}
