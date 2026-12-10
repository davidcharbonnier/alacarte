import { cn } from '@alacarte/ui-native/lib/utils';
import type { ReactNode } from 'react';
import { Pressable, View } from 'react-native';

export function Card({
  children,
  onPress,
  accessibilityLabel,
  busy,
  className,
}: {
  children: ReactNode;
  onPress?: () => void;
  accessibilityLabel?: string;
  /** Keeps the button role while an action runs: disabled and announced as busy. */
  busy?: boolean;
  className?: string;
}) {
  const style = cn('bg-card border-border rounded-xl border p-4', className);
  if (!onPress) return <View className={style}>{children}</View>;
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel}
      accessibilityState={{ disabled: !!busy, busy: !!busy }}
      disabled={busy}
      onPress={onPress}
      className={cn(style, 'min-h-11 active:bg-secondary', busy && 'opacity-50')}
    >
      {children}
    </Pressable>
  );
}
