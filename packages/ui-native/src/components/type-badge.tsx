import { View } from 'react-native';
import { cn } from '../lib/utils';
import { Text } from './text';
import { TypeIcon } from './type-icon';

/** Item type chip: icon in its colour, then the type name. */
export function TypeBadge({
  icon,
  color,
  label,
  className,
}: {
  icon?: string | null;
  color?: string | null;
  label: string;
  className?: string;
}) {
  return (
    <View
      className={cn(
        'border-border bg-card flex-row items-center gap-1.5 self-start rounded-full border py-1 pl-2 pr-3',
        className,
      )}
    >
      <TypeIcon icon={icon} color={color} size={16} />
      <Text className="text-sm font-medium">{label}</Text>
    </View>
  );
}
