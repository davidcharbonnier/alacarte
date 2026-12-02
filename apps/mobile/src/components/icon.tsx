import MaterialIcons from '@expo/vector-icons/MaterialIcons';
import type { ComponentProps } from 'react';
import { useTheme } from '../theme';

type Props = Omit<ComponentProps<typeof MaterialIcons>, 'color'> & { color?: string };

/** Material icon, foreground colored by default. For API names use `materialIconName`. */
export function Icon({ color, size = 24, ...props }: Props) {
  const theme = useTheme();
  return <MaterialIcons color={color ?? theme.foreground} size={size} {...props} />;
}
