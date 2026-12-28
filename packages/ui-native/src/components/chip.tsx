import { Pressable } from 'react-native';
import { cn } from '../lib/utils';
import { Text } from './text';

/** Pill toggle: a filter or a choice in a set. `pressed` is the selected state. 36 px high plus a 4 px `hitSlop` = 44 px target. */
export function Chip({
  pressed,
  className,
  children,
  ...props
}: Omit<React.ComponentProps<typeof Pressable>, 'children'> & {
  pressed: boolean;
  /** The text, also the accessibility label. */
  children: string;
}) {
  return (
    <Pressable
      accessibilityRole="button"
      accessibilityLabel={children}
      accessibilityState={{ selected: pressed, disabled: !!props.disabled }}
      hitSlop={4}
      className={cn(
        'border-input h-9 flex-row items-center justify-center rounded-full border px-4 active:bg-secondary',
        pressed && 'border-primary bg-primary active:bg-primary/90',
        props.disabled && 'opacity-50',
        className,
      )}
      {...props}
    >
      <Text
        className={cn('text-sm font-medium', pressed && 'text-primary-foreground')}
        numberOfLines={1}
      >
        {children}
      </Text>
    </Pressable>
  );
}
