import { Pressable } from 'react-native';
import { cn } from '../lib/utils';
import { Text } from './text';

/** Pill toggle: a filter or a choice in a set. `pressed` is the selected state. 36 px high plus a 4 px `hitSlop` = 44 px target. */
export function Chip({
  label,
  pressed,
  onPress,
  className,
}: {
  label: string;
  pressed: boolean;
  onPress: () => void;
  className?: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ selected: pressed }}
      hitSlop={4}
      onPress={onPress}
      className={cn(
        'border-input h-9 flex-row items-center justify-center rounded-full border px-4 active:bg-secondary',
        pressed && 'border-primary bg-primary active:bg-primary/90',
        className,
      )}
    >
      <Text
        className={cn('text-sm font-medium', pressed && 'text-primary-foreground')}
        numberOfLines={1}
      >
        {label}
      </Text>
    </Pressable>
  );
}
